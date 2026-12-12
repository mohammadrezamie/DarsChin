import { buildMesh, pashoPose, meshKinds, type MeshKind } from './pasho-model';
import type { PashoMood } from './pasho-state';
import { centeredGaze, type Gaze } from './pasho-life';
import {withVachiStage,isFixedVachiStagePart} from './vachi-stage';
import { arrivalTravel } from './pasho-motion';
import { surfaceFor,surfaceRoughness } from './vachi-spatial';
import {vachiRenderSize} from './vachi-lighting';

const vertexSource = `
attribute vec3 aPosition; attribute vec3 aNormal;
uniform vec3 uCenter; uniform vec3 uScale; uniform float uRoll; uniform float uPitch; uniform float uYaw; uniform float uAspect; uniform float uTravel;
varying vec3 vNormal; varying vec3 vPoint; varying vec3 vLocal;
vec3 pitch(vec3 p,float a){return vec3(p.x,cos(a)*p.y-sin(a)*p.z,sin(a)*p.y+cos(a)*p.z);}
vec3 roll(vec3 p,float a){return vec3(cos(a)*p.x-sin(a)*p.y,sin(a)*p.x+cos(a)*p.y,p.z);}
vec3 yaw(vec3 p,float a){return vec3(cos(a)*p.x+sin(a)*p.z,p.y,-sin(a)*p.x+cos(a)*p.z);}
void main(){
 vec3 world=roll(pitch(aPosition*uScale,uPitch),uRoll)+uCenter;
 vec3 p=yaw(world,uYaw);
 vNormal=normalize(yaw(roll(pitch(aNormal/uScale,uPitch),uRoll),uYaw));
 vPoint=p; vLocal=aPosition;
 float perspective=1.0/(1.0-p.z*0.10);
 gl_Position=vec4((p.x*perspective+uTravel)/(1.65*max(1.0,uAspect)),(p.y*perspective-0.10)*min(1.0,uAspect)/1.82,-p.z*0.30,1.0);
}`;
const fragmentSource = `
precision mediump float;
uniform vec3 uColor; uniform float uRoughness; uniform float uTexture; varying vec3 vNormal; varying vec3 vPoint; varying vec3 vLocal;
void main(){
 vec3 n=normalize(vNormal); vec3 light=normalize(vec3(-0.55,0.8,1.0));
 float d=max(dot(n,light),0.0);
 float fill=max(dot(n,normalize(vec3(0.75,0.35,0.6))),0.0);
 float rim=pow(1.0-max(n.z,0.0),2.4)*0.11;
 float sky=0.08*(n.y*0.5+0.5);
 float spec=pow(max(dot(n,normalize(light+vec3(0.,0.,1.))),0.0),mix(85.0,12.0,uRoughness))*(1.0-uRoughness)*0.32;
 float weave=sin(vLocal.x*76.0)*sin(vLocal.y*78.0);
 float grain=sin(vLocal.x*43.0+vLocal.y*13.0)*sin(vLocal.z*46.0);
 float pattern=uTexture==1.0?weave:grain;
 float textureStrength=uTexture==1.0?0.022:0.012;
 vec3 illumination=vec3(0.39+sky)+d*0.43*vec3(1.,.96,.90)+fill*0.13*vec3(.78,.91,1.);
 vec3 c=uColor*illumination*(1.0+step(0.5,uTexture)*pattern*textureStrength)+vec3(0.65,0.88,1.0)*rim+vec3(spec);
 c=clamp(c,0.0,1.0);
 gl_FragColor=vec4(c,1.0);
}`;
export function createPashoRenderer(canvas: HTMLCanvasElement) {
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false});
  if(!gl) return null;
  const shaders: WebGLShader[]=[]; const buffers: WebGLBuffer[]=[];
  let program: WebGLProgram | null=null;
  function dispose(){for(const b of buffers)gl!.deleteBuffer(b);for(const s of shaders)gl!.deleteShader(s);if(program)gl!.deleteProgram(program);}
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
    const uniforms=Object.fromEntries(['uCenter','uScale','uRoll','uPitch','uYaw','uAspect','uTravel','uColor','uRoughness','uTexture'].map(n=>[n,gl.getUniformLocation(p,n)]));
    if(pos<0||normal<0||Object.values(uniforms).some(v=>v===null))throw Error('locations');
    const meshes={} as Record<MeshKind,{buffer:WebGLBuffer; count:number}>;
    for(const kind of meshKinds){
      const data=buildMesh(kind),buffer=gl.createBuffer();if(!buffer)throw Error('buffer');buffers.push(buffer);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);meshes[kind]={buffer,count:data.length/6};
    }
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
    function draw(mood:PashoMood,time:number,yaw:number,reduced:boolean,gaze:Gaze=centeredGaze,stage=false){
      const {width:w,height:h}=vachiRenderSize(canvas.clientWidth,canvas.clientHeight,devicePixelRatio||1,stage?720:360);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl!.viewport(0,0,w,h);gl!.clear(gl!.COLOR_BUFFER_BIT|gl!.DEPTH_BUFFER_BIT);
      gl!.uniform1f(uniforms.uYaw,yaw);gl!.uniform1f(uniforms.uAspect,w/h);
      const travel=arrivalTravel(time,reduced||mood==='idle'||mood==='celebrate');
      let active:MeshKind|undefined,previousTravel:number|undefined;
      for(const part of withVachiStage(pashoPose(mood,time,reduced,gaze),stage)){
        const offset=isFixedVachiStagePart(part.name)?0:travel;
        if(offset!==previousTravel){gl!.uniform1f(uniforms.uTravel,offset);previousTravel=offset;}
        if(active!==part.mesh){
          active=part.mesh;gl!.bindBuffer(gl!.ARRAY_BUFFER,meshes[active].buffer);
          gl!.enableVertexAttribArray(pos);gl!.vertexAttribPointer(pos,3,gl!.FLOAT,false,24,0);
          gl!.enableVertexAttribArray(normal);gl!.vertexAttribPointer(normal,3,gl!.FLOAT,false,24,12);
        }
        gl!.uniform3fv(uniforms.uCenter,part.center);gl!.uniform3fv(uniforms.uScale,part.scale);
        gl!.uniform1f(uniforms.uRoll,part.roll);gl!.uniform1f(uniforms.uPitch,part.pitch);gl!.uniform3fv(uniforms.uColor,part.color);const material=surfaceFor(part.name);gl!.uniform1f(uniforms.uRoughness,surfaceRoughness[material]);gl!.uniform1f(uniforms.uTexture,material==='cloth'?1:material==='fur'?2:0);
        gl!.drawArrays(gl!.TRIANGLES,0,meshes[part.mesh].count);
      }
    }
    return {draw,dispose};
  }catch{dispose();return null;}
}
