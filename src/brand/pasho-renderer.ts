import {withVachiFur} from './vachi-fur';
import {withVachiFace} from './vachi-face';
import {vachiFacialArcIndices} from './vachi-facial-arc';
import {vachiOpticalIndices} from './vachi-optical-surface';
import {withVachiGarments,vachiGarmentIndices} from './vachi-garment';
import {vachiCoatGLSL,vachiCoatMode} from './vachi-coat';
import {indexVachiMesh} from './vachi-indexed-mesh';
import {vachiRenderBudget,type VachiQuality} from './vachi-render-budget';
import { buildMesh, pashoPose,pashoHeroPose,pashoProductPose,vachiReviewPose, meshKinds, type MeshKind } from './pasho-model';
import type { PashoMood } from './pasho-state';
import { centeredGaze, type Gaze } from './pasho-life';
import {withVachiStage,isFixedVachiStagePart} from './vachi-stage';
import { surfaceFor,surfaceRoughness } from './vachi-spatial';
import {vachiRenderSize} from './vachi-lighting';
import {vachiStageEmission} from './vachi-studio-light';
import {resolveVachiDrawFrame,type VachiCameraPreset,type VachiModelSheetView} from './vachi-camera';
import {buildVachiTexture,VACHI_TILE_SIZE,vachiTextureKinds,vachiMaterials,type VachiTextureKind} from './vachi-materials';

const vertexSource = `
attribute vec3 aPosition; attribute vec3 aNormal;
uniform vec3 uCenter; uniform vec3 uScale; uniform float uRoll; uniform float uPitch; uniform float uYaw; uniform float uAspect; uniform float uTravel; uniform float uCameraPitch; uniform float uZoom; uniform float uFocusY; uniform float uOrthographic;
varying vec3 vNormal; varying vec3 vLocalX; varying vec3 vLocalZ; varying vec3 vLocal; varying vec3 vLocalNormal;
vec3 pitch(vec3 p,float a){return vec3(p.x,cos(a)*p.y-sin(a)*p.z,sin(a)*p.y+cos(a)*p.z);}
vec3 roll(vec3 p,float a){return vec3(cos(a)*p.x-sin(a)*p.y,sin(a)*p.x+cos(a)*p.y,p.z);}
vec3 yaw(vec3 p,float a){return vec3(cos(a)*p.x+sin(a)*p.z,p.y,-sin(a)*p.x+cos(a)*p.z);}
void main(){
 vec3 world=roll(pitch(aPosition*uScale,uPitch),uRoll)+uCenter;
 vec3 p=pitch(yaw(world,uYaw),uCameraPitch);
 vNormal=normalize(pitch(yaw(roll(pitch(aNormal/uScale,uPitch),uRoll),uYaw),uCameraPitch));
 vLocalX=pitch(yaw(roll(pitch(vec3(1.,0.,0.),uPitch),uRoll),uYaw),uCameraPitch);
 vLocalZ=pitch(yaw(roll(pitch(vec3(0.,0.,1.),uPitch),uRoll),uYaw),uCameraPitch);
 vLocal=aPosition; vLocalNormal=aNormal;
 float perspective=1.0/(1.0-p.z*0.10);
 if(uOrthographic>.5){gl_Position=vec4(p.x*uZoom/uAspect,(p.y-uFocusY)*uZoom,-p.z*.30,1.);return;}
 gl_Position=vec4((p.x*perspective+uTravel)*uZoom/(1.65*max(1.0,uAspect)),(p.y*perspective-0.10-uFocusY)*uZoom*min(1.0,uAspect)/1.82,-p.z*0.30,1.0);
}`;
const fragmentSource = `
precision mediump float;
uniform vec3 uColor; uniform float uRoughness; uniform sampler2D uMaterialTexture; uniform vec4 uMaterial; uniform float uBroadTone; uniform float uRelief; uniform float uCoatMode; uniform float uStudio; uniform float uEmission; varying vec3 vNormal; varying vec3 vLocalX; varying vec3 vLocalZ; varying vec3 vLocal; varying vec3 vLocalNormal;
struct MaterialSample { vec2 toneRoughness; vec2 slope; };
float decodeSlope(float b){return clamp((255.0*b-128.0)/127.0,-1.0,1.0);}
MaterialSample materialSample(){
 vec3 w=pow(abs(normalize(vLocalNormal)),vec3(4.0)); w/=max(0.001,w.x+w.y+w.z);
 vec3 p=vLocal*uMaterial.x;
 vec3 tx=texture2D(uMaterialTexture,p.zy).rgb,ty=texture2D(uMaterialTexture,p.xz).rgb,tz=texture2D(uMaterialTexture,p.xy).rgb;
 // U follows local Z on the YZ projection and local X on the others.
 return MaterialSample(tx.rg*w.x+ty.rg*w.y+tz.rg*w.z,
   vec2(decodeSlope(ty.b)*w.y+decodeSlope(tz.b)*w.z,decodeSlope(tx.b)*w.x));
}
vec3 softHighlight(vec3 color){
 float peak=max(color.r,max(color.g,color.b));
 if(peak<=.82)return color;
 float mapped=.82+.18*(1.0-exp(-(peak-.82)/.18));
 return color*(mapped/peak);
}
${vachiCoatGLSL}
void main(){
 vec3 base=coatColor(uColor,vLocal,uCoatMode);
 vec3 n=normalize(vNormal); vec3 light=normalize(vec3(-0.55,0.8,1.0));
 MaterialSample sampled=materialSample();
 vec3 grain=vLocalX*sampled.slope.x+vLocalZ*sampled.slope.y;
 // Tangent-plane perturbation, deliberately bounded and portrait-only.
 n=normalize(n-uStudio*uRelief*(grain-n*dot(n,grain)));
 float d=max(dot(n,light),0.0);
 float fill=max(dot(n,normalize(vec3(0.75,0.35,0.6))),0.0);
 float rim=pow(1.0-max(n.z,0.0),2.4)*0.11;
 float sky=0.08*(n.y*0.5+0.5);
 vec2 material=sampled.toneRoughness;
 float rough=clamp(uRoughness+(material.g-.5)*uMaterial.y*.5,.08,.98);
 float spec=pow(max(dot(n,normalize(light+vec3(0.,0.,1.))),0.0),mix(85.0,12.0,rough))*(1.0-rough)*0.32*uMaterial.w;
 float broad=1.0+clamp(vLocal.y,-1.0,1.0)*uBroadTone;
 float tone=1.0+(material.r-.5)*2.0*uMaterial.y;
 float sheen=pow(1.0-max(0.0,n.z),3.0)*uMaterial.z*(.5+.5*d);
 vec3 illumination=vec3(0.39+sky)+d*0.43*vec3(1.,.96,.90)+fill*0.13*vec3(.78,.91,1.);
 vec3 c=base*illumination*broad*tone+vec3(.65,.88,1.)*rim+mix(base,vec3(1.,.91,.80),.40)*sheen+vec3(spec);
 // Match the software portrait finish: directional edge light, subtle
 // deck bounce, and a brighter display-space ring. No postprocess pass.
 float edge=pow(1.0-max(0.0,n.z),2.0);
 float warm=edge*max(0.0,dot(n,normalize(vec3(-1.,.3,-.25))))*.20;
 float cool=edge*max(0.0,dot(n,normalize(vec3(1.,.25,-.35))))*.19;
 float bounce=max(0.0,-n.y)*.075;
 vec3 tint=vec3(1.,.52,.19)*warm+vec3(.25,.95,1.)*cool+vec3(.26,.70,.74)*bounce;
 c=mix(c,mix(softHighlight(c+tint*(.4+.6*base)),base,uEmission),uStudio);
 c=clamp(c,0.0,1.0);
 gl_FragColor=vec4(c,1.0);
}`;
export function createPashoRenderer(canvas: HTMLCanvasElement) {
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false});
  if(!gl) return null;
  const shaders: WebGLShader[]=[]; const buffers: WebGLBuffer[]=[]; const textures:WebGLTexture[]=[];
  let program: WebGLProgram | null=null;
  function dispose(){for(const t of textures)gl!.deleteTexture(t);for(const b of buffers)gl!.deleteBuffer(b);for(const s of shaders)gl!.deleteShader(s);if(program)gl!.deleteProgram(program);}
  try{
    function compile(type:number,source:string){
      const s=gl!.createShader(type);if(!s)throw Error('shader');shaders.push(s);
      gl!.shaderSource(s,source);gl!.compileShader(s);
      if(!gl!.getShaderParameter(s,gl!.COMPILE_STATUS))throw Error('compile');
      return s;
    }
    const p=gl.createProgram();if(!p)throw Error('program');program=p;
    gl.attachShader(p,compile(gl.VERTEX_SHADER,vertexSource));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fragmentSource));gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('link');
    gl.useProgram(p);
    const pos=gl.getAttribLocation(p,'aPosition'),normal=gl.getAttribLocation(p,'aNormal');
    const uniforms=Object.fromEntries(['uCenter','uScale','uRoll','uPitch','uYaw','uAspect','uTravel','uColor','uRoughness','uMaterialTexture','uMaterial','uBroadTone','uRelief','uCoatMode','uCameraPitch','uZoom','uFocusY','uOrthographic','uStudio','uEmission'].map(n=>[n,gl.getUniformLocation(p,n)]));
    if(pos<0||normal<0||Object.values(uniforms).some(v=>v===null))throw Error('locations');
    const meshes={} as Record<MeshKind,{buffer:WebGLBuffer; elements:WebGLBuffer; count:number}>;
    for(const kind of meshKinds){
      const {vertices,indices}=indexVachiMesh(buildMesh(kind));
      const buffer=gl.createBuffer();if(!buffer)throw Error('buffer');buffers.push(buffer);
      const elements=gl.createBuffer();if(!elements)throw Error('element buffer');buffers.push(elements);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      meshes[kind]={buffer,elements,count:indices.length};
    }
    const garmentBuffer=gl.createBuffer();if(!garmentBuffer)throw Error('garment buffer');buffers.push(garmentBuffer);
    const garmentElements=gl.createBuffer();if(!garmentElements)throw Error('garment elements');buffers.push(garmentElements);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,garmentElements);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,vachiGarmentIndices('full'),gl.STATIC_DRAW);
    const facialElements=gl.createBuffer();if(!facialElements)throw Error('facial arc elements');buffers.push(facialElements);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,facialElements);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,vachiFacialArcIndices(),gl.STATIC_DRAW);
    const opticalElements=gl.createBuffer();if(!opticalElements)throw Error('optical patch elements');buffers.push(opticalElements);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,opticalElements);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,vachiOpticalIndices(),gl.STATIC_DRAW);
    const materialTextures={} as Record<VachiTextureKind,WebGLTexture>;
    gl.activeTexture(gl.TEXTURE0);
    for(const kind of vachiTextureKinds){
      const texture=gl.createTexture();if(!texture)throw Error('texture');
      textures.push(texture);materialTextures[kind]=texture;
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,VACHI_TILE_SIZE,VACHI_TILE_SIZE,0,gl.RGBA,gl.UNSIGNED_BYTE,buildVachiTexture(kind));
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.uniform1i(uniforms.uMaterialTexture,0);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
    function draw(mood:PashoMood,time:number,yaw:number,reduced:boolean,gaze:Gaze=centeredGaze,stage=false,preset:VachiCameraPreset='full',quality:VachiQuality='balanced',productPresentation=false,review?:VachiModelSheetView){
      const budget=vachiRenderBudget('webgl',stage||Boolean(review),quality);
      const {width:w,height:h}=vachiRenderSize(canvas.clientWidth,canvas.clientHeight,Math.min(devicePixelRatio||1,budget.dprCap),budget.pixelCap);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl!.viewport(0,0,w,h);gl!.clear(gl!.COLOR_BUFFER_BIT|gl!.DEPTH_BUFFER_BIT);
      gl!.uniform1f(uniforms.uYaw,yaw);gl!.uniform1f(uniforms.uAspect,w/h);
      const {camera,studio,portrait,travel}=resolveVachiDrawFrame({mood,time,reduced,stage,preset,productPresentation,review});
      gl!.uniform1f(uniforms.uCameraPitch,camera.pitch);
      gl!.uniform1f(uniforms.uZoom,camera.zoom);
      gl!.uniform1f(uniforms.uFocusY,camera.focusY);
      gl!.uniform1f(uniforms.uOrthographic,camera.orthographic?1:0);
      gl!.uniform1f(uniforms.uStudio,studio?1:0);
      let active:MeshKind|undefined,previousTravel:number|undefined,activeTexture:VachiTextureKind|undefined;
      for(const part of withVachiFur(withVachiFace(withVachiGarments(withVachiStage(review?vachiReviewPose(review,mood,time,reduced,gaze):(productPresentation?pashoProductPose:studio?pashoHeroPose:pashoPose)(mood,time,reduced,gaze),studio),portrait,'full'),portrait),portrait)){
        const offset=isFixedVachiStagePart(part.name)?0:travel;
        if(offset!==previousTravel){gl!.uniform1f(uniforms.uTravel,offset);previousTravel=offset;}
        if(part.geometry){
          active=undefined;
          gl!.bindBuffer(gl!.ARRAY_BUFFER,garmentBuffer);gl!.bufferData(gl!.ARRAY_BUFFER,part.geometry.vertices,gl!.DYNAMIC_DRAW);
          gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER,part.geometry.indices===vachiOpticalIndices()?opticalElements:part.geometry.indices===vachiFacialArcIndices()?facialElements:garmentElements);
          gl!.enableVertexAttribArray(pos);gl!.vertexAttribPointer(pos,3,gl!.FLOAT,false,24,0);
          gl!.enableVertexAttribArray(normal);gl!.vertexAttribPointer(normal,3,gl!.FLOAT,false,24,12);
        }else if(active!==part.mesh){
          active=part.mesh;gl!.bindBuffer(gl!.ARRAY_BUFFER,meshes[active].buffer);
          gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER,meshes[active].elements);
          gl!.enableVertexAttribArray(pos);gl!.vertexAttribPointer(pos,3,gl!.FLOAT,false,24,0);
          gl!.enableVertexAttribArray(normal);gl!.vertexAttribPointer(normal,3,gl!.FLOAT,false,24,12);
        }
        gl!.uniform3fv(uniforms.uCenter,part.center);gl!.uniform3fv(uniforms.uScale,part.scale);
        gl!.uniform1f(uniforms.uRoll,part.roll);gl!.uniform1f(uniforms.uPitch,part.pitch);gl!.uniform3fv(uniforms.uColor,part.color);const material=surfaceFor(part.name),profile=vachiMaterials[material];
        if(activeTexture!==profile.texture){activeTexture=profile.texture;gl!.bindTexture(gl!.TEXTURE_2D,materialTextures[activeTexture]);}
        gl!.uniform1f(uniforms.uRoughness,surfaceRoughness[material]);
        gl!.uniform4f(uniforms.uMaterial,part.geometry?profile.repeat*3:profile.repeat,profile.strength,profile.sheen,profile.specular);
        gl!.uniform1f(uniforms.uRelief,profile.relief);
        gl!.uniform1f(uniforms.uCoatMode,vachiCoatMode(part.name,portrait));
        gl!.uniform1f(uniforms.uBroadTone,material==='fur'?.035:material==='cloth'?.025:0);
        gl!.uniform1f(uniforms.uEmission,vachiStageEmission(part.name,studio));
        gl!.drawElements(gl!.TRIANGLES,part.geometry?.indices.length??meshes[part.mesh].count,gl!.UNSIGNED_SHORT,0);
      }
    }
    return {draw,dispose};
  }catch{dispose();return null;}
}
