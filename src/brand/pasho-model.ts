import type { PashoMood } from './pasho-state';
import { centeredGaze, clampGaze, type Gaze, type PashoActivity } from './pasho-life';
import {activityTransition,blendVachiParts,vachiEase} from './vachi-performance';
import {enforceVachiArmRig,enforceVachiLegRig} from './vachi-rig';
import { walkCycle } from './pasho-motion';
import { vachiHeadRoll,articulateVachiHead,vachiSignatureWink,vachiExpressionProfile } from './vachi-expression';
import { secondaryMotion } from './pasho-secondary-motion';
import { segmentPose, blinkOpenness, rotateAroundSpatialAnchor } from './vachi-spatial';
import {vachiFaceFrontDepth} from './vachi-face';
import {VACHI_PORTRAIT_EYE,vachiPortraitEyeFrame} from './vachi-eye-frame';
import {withVachiPortraitDetail} from './vachi-portrait-detail';
import { buildCustomMesh,customMeshKinds,type CustomMeshKind } from './vachi-mesh';

export type Vec3 = [number, number, number];
export type MeshKind = 'sphere' | 'cone' | CustomMeshKind;
export const meshKinds:readonly MeshKind[]=['sphere','cone',...customMeshKinds];
export type Part = { name: string; mesh: MeshKind; center: Vec3; scale: Vec3; roll: number; pitch: number; color: Vec3 };
const orange: Vec3 = [1, 0.43, 0.075], cream: Vec3 = [1, 0.89, 0.76], lime: Vec3 = [0, 0.70, 0.65], forest: Vec3 = [0.059, 0.122, 0.361], ivory: Vec3 = [0.98, 0.97, 0.9], ink: Vec3 = [0.035, 0.065, 0.06];
const portraitFaceDepth=(x:number,y:number)=>.025+.48*vachiFaceFrontDepth(x/.66,(y-.60)/.57);
const eyeSocket=portraitFaceDepth(VACHI_PORTRAIT_EYE.x,VACHI_PORTRAIT_EYE.y);
const signatureMouthSocket=portraitFaceDepth(0,.333);
export function buildMesh(kind: MeshKind, quality:'full'|'low'='full'): Float32Array {
  if(kind!=='sphere'&&kind!=='cone')return buildCustomMesh(kind,quality);
  const rings=quality==='full'?18:7,segments=quality==='full'?26:10,coneSegments=quality==='full'?32:12;
  const values: number[] = [];
  if (kind === 'sphere') {
    const point = (i: number, j: number): Vec3 => {
      const t = Math.PI * i / rings, p = 2 * Math.PI * j / segments;
      return [Math.sin(t)*Math.cos(p), Math.cos(t), Math.sin(t)*Math.sin(p)];
    };
    const add = (p: Vec3) => values.push(...p, ...p);
    for(let i=0;i<rings;i++) for(let j=0;j<segments;j++){
      const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
      add(a);add(b);add(c);add(a);add(c);add(d);
    }
  } else {
    for(let i=0;i<coneSegments;i++){
      const a=2*Math.PI*i/coneSegments,b=2*Math.PI*(i+1)/coneSegments,m=(a+b)/2;
      const p: Vec3=[Math.cos(a),-1,Math.sin(a)],q: Vec3=[Math.cos(b),-1,Math.sin(b)];
      const n: Vec3=[Math.cos(m)*0.8944,0.4472,Math.sin(m)*0.8944];
      values.push(...p,...n,...q,...n,0,1,0,...n);
      values.push(0,-1,0,0,-1,0,...q,0,-1,0,...p,0,-1,0);
    }
  }
  return new Float32Array(values);
}
function rawPashoPose(activity:PashoActivity,t:number,reduced:boolean,gaze:Gaze,productCue?:PashoMood):Part[]{
  const product=productCue!==undefined;
  const facialCue=productCue===undefined?null:vachiExpressionProfile(productCue);
  const portrait=activity==='signature';
  const [gx,gy]=reduced?centeredGaze:clampGaze(...gaze);
  const walking = activity==='arrival';
  const gait=walkCycle(t,reduced||!walking);
  const walk=gait.stride;
  const breath = reduced ? 0 : Math.sin(t*2.7)*0.025;
  const wave = activity === 'wave' ? (reduced ? 0.35 : 0.35+Math.sin(t*7)*0.20) : 0;
  const cheer=activity==='celebrate'?(reduced?0:Math.pow(Math.sin(Math.PI*Math.min(1,t/3.2)),2)*.10):0;
  const blink=blinkOpenness(t,activity==='rest',reduced);
  const secondary=secondaryMotion(t,activity,reduced);
  const parts: Part[]=[];
  const add=(name:string,center:Vec3,scale:Vec3,color:Vec3,roll=0,mesh:MeshKind='sphere',pitch=0)=>parts.push({name,mesh,center:[center[0],center[1]+(/^(leg|shin|knee|shoe|cargo-pocket)/.test(name)?0:breath+gait.bob)+cheer,center[2]],scale,roll,pitch,color});
  const attached=(name:string,center:Vec3,scale:Vec3,color:Vec3,baseRoll:number,anchor:Vec3,angle:number,mesh:MeshKind='sphere',pitch=0)=>add(name,rotateAroundSpatialAnchor(center,anchor,pitch,angle),scale,color,baseRoll+angle,mesh,pitch);
  const limb=(name:string,a:Vec3,b:Vec3,r:number,color:Vec3)=>{
    const p=segmentPose(a,b);
    add(name,p.center,[r,p.length/2+r*.55,r],color,p.roll,'sphere',p.pitch);
  };
  const tailRoot:Vec3=portrait?[-.84+.72*Math.cos(.48),-.16-.72*Math.sin(.48),-.40]:[-0.18,-0.14,-0.37];
  if(portrait){
    // One closed tail silhouette, with its cream marking shaded on the mesh.
    // The local positive-X endpoint stays fixed throughout idle motion.
    const roll=-.48+secondary.tail,pitch=secondary.tail*.3;
    add('tail',[tailRoot[0]-.72*Math.cos(roll),tailRoot[1]-.72*Math.sin(roll),tailRoot[2]],[.72,.37,.33],orange,roll,'plush-tail',pitch);
  }else{
    attached('tail',[-0.74,-0.45,-0.37],[0.73,0.29,0.29],orange,0.65,tailRoot,secondary.tail,'tail',secondary.tail*.3);
    attached('tail-tip',[-1.23,-0.81,-0.39],[0.30,0.24,0.24],cream,0.65,tailRoot,secondary.tail,'tail',secondary.tail*.3);
  }
  add('backpack',[0,-0.31,-0.42],[0.40,0.49,0.25],forest,0,portrait?'backpack-shell':'box');
  add('backpack-pocket',[0,-0.47,-0.65],[0.29,0.19,0.10],forest,0,portrait?'backpack-shell':'box');
  // Seat the zipper in the outside pocket rather than above its top edge.
  add('backpack-zip',portrait?[0,-.39,-.735]:[0,-0.27,-0.78],portrait?[.19,.016,.038]:[0.25,0.025,0.018],orange,0,portrait?'expression-arc':'sphere');
  for(const s of [-1,1]){
    const lift=Math.max(0,s*gait.lift),footY=-1.23+lift,footZ=.12+s*walk;
    const hip:Vec3=[s*.23,-.73,0],knee:Vec3=[s*.23,-.97+lift*.35,footZ*.55-.025],ankle:Vec3=[s*.24,footY+.13,footZ-.055];
    limb('leg'+s,hip,knee,.152,forest);
    add('knee'+s,knee,[.145,.145,.145],forest);
    limb('shin'+s,knee,ankle,.132,forest);
    add('cargo-pocket'+s,[s*.31,-.85+lift*.12,knee[2]*.5+.09],[.10,.12,.065],forest,0,'box');
    add('shoe'+s,[s*0.24,footY,footZ],portrait?[.204,.108,.274]:[.20,.11,.27],ivory,0,portrait?'sneaker':'box');
    add('shoe-sole'+s,[s*.24,footY-.09,footZ],[.21,.03,.28],forest,0,portrait?'sneaker-sole':'box');
    add('shoe-panel'+s,[s*0.24,footY+(portrait?.078:.07),footZ],portrait?[.174,.106,.207]:[0.18,0.10,0.22],lime,0,portrait?'sneaker-upper':'sphere');
    add('shoe-lace'+s,[s*.24,footY+(portrait?.173:.15),footZ+(portrait?.012:.08)],portrait?[.103,.012,.017]:[.12,.022,.065],ivory,0,portrait?'box':'sphere');
    add('ankle-cuff'+s,ankle,[.127,.035,.126],forest,0,'disc');
    if(activity==='signature'){
      add('shoe-toecap'+s,[s*.24,footY+.018,footZ+.185],[.181,.052,.098],ivory,0,'sneaker');
      add('shoe-accent'+s,[s*.24,footY+.055,footZ-.18],[.147,.052,.056],orange,0,'box');
    }
    for(let i=0;i<3;i++)add('shoe-stitch'+s+'-'+i,[s*.24,footY+(portrait?.169-i*.011:.112),footZ+(portrait?.045:.02)+i*.045],portrait?[.106-i*.008,.009,.012]:[.10,.012,.013],ivory,0,'box');
  }
  add('hoodie',[0,-0.30,0],portrait?[.46,.44,.34]:[0.51,0.54,0.37],lime,0,portrait?'hoodie-body':'sphere');
  if(portrait)add('leg-waist',[0,-.685,.015],[.345,.145,.225],forest,0,'box');
  add('hood',[0,0.09,-0.14],[0.51,0.28,0.34],lime);
  add('hoodie-badge',[0,-0.28,0.365],[0.11,0.10,0.03],ivory,0,'box');
  add('hoodie-badge-top',[0,-0.225,.395],[.082,.022,.012],forest,0,'box');
  for(const x of [-.04,.04])add('hoodie-badge-cell'+x,[x,-.29,.40],[.028,.027,.012],x<0?orange:lime,0,'box');
  for(const s of [-1,1]){
    const anchor:Vec3=[s*.105,.01,.355],angle=secondary.cord+s*secondary.hair*.25;
    attached('drawstring'+s,[s*.105,-.14,.355],[.018,.15,.018],ivory,s*.16,anchor,angle);
    attached('drawstring-tip'+s,[s*.105,-.285,.355],[.025,.045,.025],orange,0,anchor,angle);
  }
  add('pocket',[0,-0.51,0.33],portrait?[.255,.115,.052]:[.25,.115,.065],forest,0,'box');
  for(const s of [-1,1]){
    add('strap'+s,[s*0.31,-0.21,0.29],[0.055,0.38,0.075],forest,-s*0.13);
  }
  let left:Vec3=activity==='signature'?[.24,-.23,.52]:activity==='celebrate'?[-.77,.35+(reduced?0:Math.sin(t*5)*.11),.18]:activity==='inspect'?[-0.19,0.38,0.50]:activity==='study'?[-0.29,0.24,0.36]:activity==='laptop'?[-0.29,-0.46,0.61]:[-0.65,-0.65,0.13];
  let right:Vec3=activity==='signature'?[-.22,-.36,.55]:activity==='celebrate'?[.77,.35+(reduced?0:Math.sin(t*5)*.11),.18]:activity==='point'?[0.93,0.12+Math.sin(t*2)*0.035,0.19]:activity==='wave'?[0.88,0.18+wave,0.10]:activity==='study'?[0.36,-0.43,0.46]:activity==='coffee'?[0.41,0.12+Math.sin(t*2)*0.13,0.54]:activity==='laptop'?[0.30,-0.46,0.61]:[0.63,-0.66,0.13];
  if(productCue&&productCue!=='welcome'){
    // Same signature mesh and wardrobe for every cue. Only rig targets change.
    const rest:[Vec3,Vec3]=[[-.84,-.64,.08],[.84,-.64,.08]];
    const targets:Record<Exclude<PashoMood,'welcome'>,[Vec3,Vec3]>={
      idle:rest,thinking:[[-.72,-.57,.14],[.18,.24,.63]],
      guide:[[-.72,-.57,.14],[1.04,-.05,.34]],
      review:[[-.23,-.33,.53],[.78,-.46,.29]],
      celebrate:[[-.82,.38,.20],[.82,.38,.20]],
    };
    const weight=reduced?1:vachiEase(t/.55);
    const target=targets[productCue];
    const blend=(a:Vec3,b:Vec3):Vec3=>a.map((v,i)=>v+(b[i]-v)*weight) as Vec3;
    left=blend(rest[0],target[0]);right=blend(rest[1],target[1]);
  }
  for(const [side,end] of [[-1,left],[1,right]] as const){
    const shoulder:Vec3=[side*0.43,-0.10,0.01];
    const hand:Vec3=walking?[end[0],end[1],end[2]-side*walk]:end;
    const elbow:Vec3=[(shoulder[0]+hand[0])/2+side*.12,(shoulder[1]+hand[1])/2-.09,(shoulder[2]+hand[2])/2-.06];
    limb('sleeve'+side,shoulder,elbow,.145,lime);
    add('elbow'+side,elbow,[.145,.145,.145],lime);
    limb('forearm'+side,elbow,hand,.125,lime);
    const wrist=segmentPose(elbow,hand);
    add('wrist'+side,[hand[0]-(hand[0]-elbow[0])*.13,hand[1]-(hand[1]-elbow[1])*.13,hand[2]-(hand[2]-elbow[2])*.13],portrait?[.126,.052,.126]:[.138,.065,.138],forest,wrist.roll,portrait?'disc':'sphere',wrist.pitch);
    add('paw'+side,hand,portrait?[.124,.150,.100]:[0.15,0.16,0.15],cream,wrist.roll,portrait?'fox-paw':'sphere',wrist.pitch);
  }
  if(activity==='study'){
    add('notebook',[0.18,-0.43,0.48],[0.27,0.19,0.045],ivory,0.12,'box');
    add('notebook-spine',[-0.08,-0.43,0.50],[0.035,0.20,0.065],orange,0.12);
  }
  if(activity==='inspect'){
    add('review-card',[0.18,-0.43,0.53],[0.29,0.20,0.045],ivory,0.12,'box');
    for(let i=0;i<3;i++)add('review-line'+i,[0.20,-0.32-i*0.095,0.595],[0.19,0.018,0.013],forest);
  }
  if(activity==='point'){
    add('point-finger',[right[0]+0.12,right[1]+0.07,right[2]],[0.16,0.055,0.055],cream,0.30);
  }
  if(activity==='coffee'){
    add('coffee-cup',[right[0],right[1]+0.12,right[2]+0.06],[0.12,0.17,0.12],ivory);
    add('coffee-lid',[right[0],right[1]+.25,right[2]+.06],[.13,.027,.13],forest,0,'disc');
    add('coffee-sleeve',[right[0],right[1]+.105,right[2]+.06],[.111,.065,.111],lime,0,'disc');
    add('coffee-rim',[right[0],right[1]+.218,right[2]+.06],[.123,.012,.123],ivory,0,'disc');
  }
  if(activity==='laptop'){
    add('laptop-base',[0,-0.57,0.63],[0.37,0.035,0.25],forest,0,'box');
    add('laptop-screen',[0,-0.35,0.79],[0.37,0.21,0.035],forest,0,'box',-.12);
    add('laptop-badge',[0,-0.35,0.84],[0.055,0.055,0.015],lime);
  }
  // Reference-inspired neck headphones and folded arms are exclusive to the
  // landing portrait; ordinary companion activities retain the existing pose.
  if(activity==='signature'){
    add('band0',[0,.02,-.04],[.43,.17,.62],forest,Math.PI,'arch');
    for(const s of [-1,1]){
      add('headphone'+s,[s*.34,.065,.34],[.17,.18,.115],forest,0,'sphere');
      add('headphone-pad'+s,[s*.34,.065,.29],[.18,.19,.075],[.08,.12,.17]);
      add('headphone-cap'+s,[s*.34,.065,.429],[.135,.145,.035],lime);
      add('headphone-inlay'+s,[s*.34,.065,.459],[.086,.092,.019],forest);
      add('headphone-emblem'+s,[s*.34,.065,.478],[.04,.045,.009],ivory,0,'box');
      add('strap-buckle'+s,[s*.34,-.16,.378],[.064,.044,.019],orange,0,'box');
    }
  }
  const headStart=parts.length;
  add('head',[0,.60,.025],[.66,.57,.48],orange,0,'fox-head');
  for(let i=0;i<5;i++){
    const x=portrait?[-.285,-.168,-.032,.105,.227][i]:-.25+i*.105;
    const length=(portrait?[.164,.238,.322,.292,.195]:[.18,.24,.28,.23,.17])[i],y=portrait?1.025+length*.38:1.06+length*.42,angle=secondary.hair*(.8+i*.1);
    const depth=portrait?[.16,.225,.265,.245,.17][i]:.29;
    const anchor:Vec3=[x,y-length*.74,depth],lean=portrait?[-.92,-.78,-.60,-.48,-.27][i]:-.56+i*.13;
    const hairMesh=activity==='signature'?'swept-tuft':'tuft';
    attached('forelock'+i,[x,y,depth],[portrait?[.123,.143,.151,.139,.109][i]:.13,length,portrait?.119:.12],orange,lean,anchor,angle,hairMesh,angle*.65);
    attached('hair-highlight'+i,[x+.024,y+length*.22,depth+.087],[.036,length*.47,.025],[1,.56,.19],lean,anchor,angle,hairMesh,angle*.65);
  }
  for(const s of [-1,1]){
    const earAnchor:Vec3=[s*.43,.78,0], earAngle=s*secondary.ear;
    attached('ear'+s,[s*.48,1.08,-.01],[.28,.53,.20],orange,-s*.32,earAnchor,earAngle,'ear',secondary.ear*.65);
    attached('inner-ear'+s,[s*.49,1.10,.12],[.15,.36,.08],cream,-s*.32,earAnchor,earAngle,'ear',secondary.ear*.65);
    attached('ear-inset'+s,[s*.49,1.04,.179],[.089,.21,.028],[.91,.54,.39],-s*.32,earAnchor,earAngle,'ear',secondary.ear*.65);
    add('cheek'+s,[s*.235,.405,.345],portrait?[.325,.178,.177]:[.30,.202,.176],cream,s*.15,'cheek');
    add('cheek-tuft'+s,[s*(portrait?.450:.465),.405,portrait?.215:.255],portrait?[.120,.158,.068]:[.105,.157,.090],cream,-s*(portrait?1.12:.75),'tuft');
    const eyeOpen=activity==='signature'&&s===1&&(!product||productCue==='welcome')?Math.min(blink,vachiSignatureWink(t,reduced)):blink;
    if(portrait){
      const optical=vachiPortraitEyeFrame(s,eyeOpen*(facialCue?.eyeOpen??1),[gx,gy]),{open,roll,iris,lid,glint}=optical;
      const browY=.844+secondary.brow*.10+(s===-1?.010:0)+(facialCue?.browLift??0)+s*(facialCue?.browAsymmetry??0);
      const browDepth=portraitFaceDepth(s*.24,browY);
      add('eye-white'+s,[s*VACHI_PORTRAIT_EYE.x,VACHI_PORTRAIT_EYE.y,eyeSocket-.018],[VACHI_PORTRAIT_EYE.halfWidth,VACHI_PORTRAIT_EYE.halfHeight*open,.054],ivory,roll,'almond-eye');
      add('eye-iris'+s,[iris[0],iris[1],eyeSocket+.022],[.096,VACHI_PORTRAIT_EYE.irisHalfHeight*open,.028],[.55,.29,.09],roll);
      add('eye'+s,[iris[0],iris[1],eyeSocket+.037],[.050,.088*open,.019],ink,roll);
      add('brow'+s,[s*.24,browY,browDepth+.001],[facialCue?.143:.135,.018,.016],[.23,.12,.075],s*((facialCue?.browTilt??.08)+secondary.brow*.5),'expression-arc');
      add('eye-glint'+s,[glint[0],glint[1],eyeSocket+.051],[.019,.022*open,.005],ivory,roll);
      // The upper lid follows the same tilted aperture throughout blinking.
      // Keep its depth behind the forward iris and pupil.
      add('eye-lid'+s,[lid[0],lid[1],eyeSocket+.005+.013*(1-open)],[.174,.012,.012],ink,roll,'expression-arc');
    }else{
      add('eye-white'+s,[s*.226,.665,.461],[.137,.172*eyeOpen,.083],ivory);
      add('eye-iris'+s,[s*.226+gx*.022,.665+gy*.018*eyeOpen,.531],[.087,.119*eyeOpen,.038],[.48,.24,.085]);
      add('eye'+s,[s*.226+gx*.022,.665+gy*.018*eyeOpen,.560],[.052,.088*eyeOpen,.025],ink);
      add('brow'+s,[s*.24,.84+secondary.brow*.15,.445],[.12,.025,.035],ink,s*(.13+secondary.brow));
      add('eye-glint'+s,[s*.226-.022+gx*.022,.665+.04*eyeOpen+gy*.018*eyeOpen,.584],[.021,.024*eyeOpen,.012],ivory);
    }
    if(activity==='signature'){
      for(let j=0;j<2;j++)add('signature-cheek-tuft'+s+'-'+j,[s*(.463+j*.045),.432-j*.065,.224],[.100,.197-j*.039,.060],cream,-s*(1.20+j*.22),'swept-tuft');
    }
    if(activity!=='signature'){
    add('headphone'+s,[s*0.67,0.62,0],[0.115,0.24,0.21],forest);
    add('headphone-pad'+s,[s*.605,.62,0],[.075,.218,.193],[.08,.12,.17]);
    add('headphone-cap'+s,[s*0.75,0.62,0],[0.065,0.16,0.15],lime);
    add('headphone-inlay'+s,[s*.805,.62,0],[.022,.083,.08],ivory);
    }
    if(!portrait)add('blush'+s,[s*0.39,0.45+secondary.cheek,0.54],[0.07,0.035,0.016],[0.9,0.44,0.31]);
  }
  // One continuous rounded 3D headband replaces disconnected beads.
  if(activity!=='signature')add('band0',[0,.65,-.035],[.64,.54,.75],forest,0,'arch');
  add('muzzle',[0,.415,.51],[.225,.155,.20],cream,0,'muzzle');
  add('nose',[0,.465,.692],[.101,.062,.060],ink,0,'muzzle');
  add('nose-glint',[-.023,.486,.745],[.021,.011,.007],[.66,.72,.72]);
  if(activity==='signature'){
    // Before shared head articulation, use the actual portrait muzzle's
    // midline rather than the depth of the retired separate muzzle shell.
    add('signature-mouth',[0,.333,signatureMouthSocket-.013],[facialCue?.mouthWidth??.178,facialCue?.mouthHeight??.083,.045],product?[.21,.085,.057]:ink,0,'smile-arc');
    add('signature-tongue',[0,product?.321:.302,signatureMouthSocket+.010],[facialCue?.tongueWidth??.073,facialCue?.tongueHeight??.024,.012],[.85,.29,.26]);
    add('signature-teeth',[0,.346,signatureMouthSocket+.014],[facialCue?.teethWidth??.103,facialCue?.teethHeight??.017,.011],ivory,0,'smile-arc');
  }
  if(activity==='celebrate')add('cheer-smile',[0,.335,.674],[.12,.055,.022],ink);
  if(activity!=='signature')for(let i=0;i<7;i++){
    const x=(i-3)*0.032;
    add('smile'+i,[x,.335+Math.abs(x)*.25,.67-Math.abs(x)*.16],[.024,.018,.016],ink);
  }
  if(portrait){
    // Lift the waist, lengthen the visible legs and reduce the oversized head.
    // Transform every head attachment together before the shared articulation.
    for(let i=0;i<parts.length;i++){
      const part=parts[i];
      if(i>=headStart){
        const anchorY=.60+breath+gait.bob+cheer;
        part.center=[part.center[0]*.91,anchorY+(part.center[1]-anchorY)*.91+.08,.025+(part.center[2]-.025)*.91];
        // Preserve the eye-iris vertical convention used by the catchlight layer.
        part.scale=[part.scale[0]*.91,part.name.startsWith('eye-iris')?part.scale[1]:part.scale[1]*.91,part.scale[2]*.91];
      }else if(!/^(tail|leg|shin|knee|shoe|cargo-pocket|ankle-cuff)/.test(part.name)){
        part.center=[part.center[0],part.center[1]+.10,part.center[2]];
      }
    }
  }
  articulateVachiHead(parts,headStart,[0,.21+breath+gait.bob+cheer,.04],vachiHeadRoll(t,activity,[gx,gy],reduced));
  return parts;
}

/** Both renderers use the same deterministic, smoothly choreographed performance. */
export function pashoPose(mood:PashoMood,time:number,reduced=false,gaze:Gaze=centeredGaze):Part[]{
  const t=reduced||!Number.isFinite(time)?0:Math.max(0,time);
  const transition=activityTransition(mood,t,reduced);
  const current=rawPashoPose(transition.to,t,reduced,gaze);
  const pose=transition.from===transition.to||transition.weight>=1?current:blendVachiParts(rawPashoPose(transition.from,t,reduced,gaze),current,transition.weight);
  return enforceVachiLegRig(enforceVachiArmRig(pose));
}

/** The hero opens on the owner's confident folded-arm reference pose. The
 * other scene buttons and planner reactions keep their existing activities. */
export function pashoHeroPose(mood:PashoMood,time:number,reduced=false,gaze:Gaze=centeredGaze):Part[]{
  if(mood!=='welcome')return pashoPose(mood,time,reduced,gaze);
  const t=reduced||!Number.isFinite(time)?0:Math.max(0,time);
  return withVachiPortraitDetail(enforceVachiLegRig(enforceVachiArmRig(rawPashoPose('signature',t,reduced,gaze),true),true));
}

/** Product reactions never swap the portrait for a legacy research avatar. */
export function pashoProductPose(mood:PashoMood,time:number,reduced=false,gaze:Gaze=centeredGaze):Part[]{
 const t=reduced||!Number.isFinite(time)?0:Math.min(4,Math.max(0,time));
 return withVachiPortraitDetail(enforceVachiLegRig(enforceVachiArmRig(rawPashoPose('signature',t,reduced,gaze,mood),true),true));
}

/** Deterministic neutral construction pose of the actual product mesh. */
export function pashoModelSheetPose():Part[]{return pashoProductPose('idle',0,true,centeredGaze);}

/** Private QA only: fixed neutral construction views and separate expression captures. */
export function vachiReviewPose(view:'body'|'head'|'expression',mood:PashoMood,time:number,reduced:boolean,gaze:Gaze=centeredGaze):Part[]{
 return view==='expression'?pashoProductPose(mood,time,reduced,gaze):pashoModelSheetPose();
}
