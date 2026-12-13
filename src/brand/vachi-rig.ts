import type {XYZ} from './vachi-spatial';
import {segmentPose} from './vachi-spatial';
import type {Part} from './pasho-model';

export const VACHI_ARM_LENGTHS={upper:.40,lower:.37} as const;
export const VACHI_LEG_LENGTHS={upper:.29,lower:.27} as const;
export const VACHI_PORTRAIT_ARM_LENGTHS={upper:.46,lower:.42} as const;
export const VACHI_PORTRAIT_LEG_LENGTHS={upper:.34,lower:.32} as const;
const add=(a:XYZ,b:XYZ):XYZ=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:XYZ,b:XYZ):XYZ=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:XYZ,s:number):XYZ=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a:XYZ,b:XYZ)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=(a:XYZ,fallback:XYZ):XYZ=>{const n=Math.hypot(...a);return n>1e-8?mul(a,1/n):fallback;};
/** Analytic two-bone IK in model space. Clamp unreachable goals, use a stable
 * bend hint, preserve segment lengths, and avoid singular fully straight arms. */
function solveTwoBone(root:XYZ,goal:XYZ,upper:number,lower:number,hint:XYZ,fallbackDirection:XYZ){
  const delta=sub(goal,root),rawDistance=Math.hypot(...delta);
  const direction=norm(delta,fallbackDirection);
  const distance=Math.max(Math.abs(upper-lower)+.015,Math.min(upper+lower-.015,rawDistance));
  // Preserve exact reachable targets (especially a planted sole) rather than
  // introducing floating-point drift by reconstructing them.
  const hand=distance===rawDistance?goal:add(root,mul(direction,distance));
  const projected=sub(hint,mul(direction,dot(hint,direction)));
  const axis:XYZ=Math.abs(direction[1])<.9?[0,1,0]:[0,0,1];
  const fallback=norm(sub(axis,mul(direction,dot(axis,direction))),[0,0,1]);
  const bend=norm(projected,fallback);
  const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
  const height=Math.sqrt(Math.max(0,upper*upper-along*along));
  return {root,elbow:add(add(root,mul(direction,along)),mul(bend,height)),hand};
}
export function solveVachiArm(root:XYZ,goal:XYZ,side:number){
  return solveTwoBone(root,goal,VACHI_ARM_LENGTHS.upper,VACHI_ARM_LENGTHS.lower,[side<0?-1:1,-.8,-.25],[side<0?-1:1,0,0]);
}
export function solveVachiLeg(root:XYZ,goal:XYZ,side:number){
  const p=solveTwoBone(root,goal,VACHI_LEG_LENGTHS.upper,VACHI_LEG_LENGTHS.lower,[side*.16,0,1],[0,-1,0]);
  return {hip:p.root,knee:p.elbow,ankle:p.hand};
}
function midpoint(a:XYZ,b:XYZ,w:number):XYZ{return add(a,mul(sub(b,a),w));}
function replaceSegment(part:Part,a:XYZ,b:XYZ,radius:number):Part{
  const p=segmentPose(a,b);
  return {...part,center:p.center,scale:[radius,p.length/2+radius*.55,radius],roll:p.roll,pitch:p.pitch};
}
/** Re-solve after pose blending, so interpolating independent mesh transforms
 * cannot shorten the arm or disconnect its shoulder/elbow/wrist. */
export function enforceVachiArmRig(parts:Part[],portrait=false):Part[]{
  const torso=parts.find(p=>p.name==='hoodie');
  if(!torso)return parts;
  const map=new Map(parts.map(p=>[p.name,p]));
  for(const side of [-1,1]){
    const hand=map.get('paw'+side),elbow=map.get('elbow'+side),upper=map.get('sleeve'+side),lower=map.get('forearm'+side),wrist=map.get('wrist'+side);
    if(!hand||!elbow||!upper||!lower||!wrist)continue;
    const root:XYZ=portrait?[side*.39,torso.center[1]+.20,.085]:[side*.43,torso.center[1]+.20,.01];
    const solved=portrait?solveTwoBone(root,hand.center,VACHI_PORTRAIT_ARM_LENGTHS.upper,VACHI_PORTRAIT_ARM_LENGTHS.lower,[side*.6,-.9,1.5],[side,0,0]):solveVachiArm(root,hand.center,side);
    const orient=segmentPose(solved.elbow,solved.hand);
    const shift=sub(solved.hand,hand.center);
    const sleeve=replaceSegment(upper,root,solved.elbow,portrait?.16:.145);
    const forearm=replaceSegment(lower,solved.elbow,solved.hand,portrait?.15:.125);
    map.set(upper.name,portrait?{...sleeve,mesh:'fabric-limb'}:sleeve);
    map.set(elbow.name,{...elbow,center:solved.elbow,scale:portrait?[.125,.125,.125]:elbow.scale});
    map.set(lower.name,portrait?{...forearm,mesh:'fabric-limb'}:forearm);
    map.set(wrist.name,{...wrist,center:midpoint(solved.elbow,solved.hand,.87),roll:orient.roll,pitch:orient.pitch});
    map.set(hand.name,{...hand,center:solved.hand,roll:orient.roll,pitch:orient.pitch});
    if(side===1){
      // These objects were authored relative to the right hand in the raw pose.
      for(const name of ['point-finger','coffee-cup','coffee-lid','coffee-sleeve','coffee-rim']){
        const prop=map.get(name);if(prop)map.set(name,{...prop,center:add(prop.center,shift)});
      }
    }
  }
  return parts.map(p=>map.get(p.name)??p);
}

/** Resolve legs after activity blending. Shoes are authored as contact targets;
 * the reachable gait envelope keeps their ankle goals within the rig range.
 * The fallback for an out-of-range goal translates the entire shoe assembly. */
export function enforceVachiLegRig(parts:Part[],portrait=false):Part[]{
  const torso=parts.find(p=>p.name==='hoodie');
  if(!torso)return parts;
  const map=new Map(parts.map(p=>[p.name,p]));
  for(const side of [-1,1]){
    const shoe=map.get('shoe'+side),knee=map.get('knee'+side),thigh=map.get('leg'+side),shin=map.get('shin'+side);
    if(!shoe||!knee||!thigh||!shin)continue;
    const hip:XYZ=[side*.23,torso.center[1]-(portrait?.35:.43),0];
    const goal:XYZ=[shoe.center[0],shoe.center[1]+.13,shoe.center[2]-.055];
    const solved=portrait?solveTwoBone(hip,goal,VACHI_PORTRAIT_LEG_LENGTHS.upper,VACHI_PORTRAIT_LEG_LENGTHS.lower,[side*.16,0,1],[0,-1,0]):null;
    const p=solved?{hip:solved.root,knee:solved.elbow,ankle:solved.hand}:solveVachiLeg(hip,goal,side);
    const shift=sub(p.ankle,goal);
    const upper=replaceSegment(thigh,hip,p.knee,portrait?.167:.152);
    const lower=replaceSegment(shin,p.knee,p.ankle,portrait?.146:.132);
    map.set(thigh.name,portrait?{...upper,mesh:'fabric-limb'}:upper);
    // Keep the solved joint as a compact connector, not an exposed ball.
    map.set(knee.name,{...knee,center:p.knee,scale:portrait?[.106,.108,.106]:knee.scale});
    map.set(shin.name,portrait?{...lower,mesh:'fabric-limb'}:lower);
    if(portrait){
      const waist=map.get('leg-waist');
      if(waist)map.set(waist.name,{...waist,center:[0,hip[1]+.025,0]});
    }
    const pocket=map.get('cargo-pocket'+side);
    if(pocket){
      const location=midpoint(hip,p.knee,.45),orient=segmentPose(hip,p.knee);
      map.set(pocket.name,{...pocket,center:add(location,[side*.08,0,.09]),roll:orient.roll,pitch:orient.pitch});
    }
    const cuff=map.get('ankle-cuff'+side);
    if(cuff)map.set(cuff.name,{...cuff,center:p.ankle});
    for(const name of ['shoe','shoe-sole','shoe-panel','shoe-lace','shoe-toecap','shoe-accent'].map(n=>n+side).concat([0,1,2].map(n=>'shoe-stitch'+side+'-'+n))){
      const part=map.get(name);if(part)map.set(name,{...part,center:add(part.center,shift)});
    }
  }
  return parts.map(p=>map.get(p.name)??p);
}
