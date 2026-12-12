import type { PashoMood } from './pasho-state';

export type Vec3 = [number, number, number];
export type MeshKind = 'sphere' | 'cone';
export type Part = { name: string; mesh: MeshKind; center: Vec3; scale: Vec3; roll: number; color: Vec3 };
const orange: Vec3 = [0.94, 0.47, 0.24], cream: Vec3 = [1, 0.85, 0.63], lime: Vec3 = [0.74, 0.88, 0.25], forest: Vec3 = [0.07, 0.23, 0.20], ivory: Vec3 = [0.98, 0.97, 0.9], ink: Vec3 = [0.035, 0.065, 0.06];
export function buildMesh(kind: MeshKind): Float32Array {
  const values: number[] = [];
  if (kind === 'sphere') {
    const point = (i: number, j: number): Vec3 => {
      const t = Math.PI * i / 12, p = 2 * Math.PI * j / 18;
      return [Math.sin(t)*Math.cos(p), Math.cos(t), Math.sin(t)*Math.sin(p)];
    };
    const add = (p: Vec3) => values.push(...p, ...p);
    for(let i=0;i<12;i++) for(let j=0;j<18;j++){
      const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
      add(a);add(b);add(c);add(a);add(c);add(d);
    }
  } else {
    for(let i=0;i<24;i++){
      const a=2*Math.PI*i/24,b=2*Math.PI*(i+1)/24,m=(a+b)/2;
      const p: Vec3=[Math.cos(a),-1,Math.sin(a)],q: Vec3=[Math.cos(b),-1,Math.sin(b)];
      const n: Vec3=[Math.cos(m)*0.8944,0.4472,Math.sin(m)*0.8944];
      values.push(...p,...n,...q,...n,0,1,0,...n);
      values.push(0,-1,0,0,-1,0,...q,0,-1,0,...p,0,-1,0);
    }
  }
  return new Float32Array(values);
}
export function pashoPose(mood: PashoMood, time: number, reduced = false): Part[] {
  const t = reduced ? 0 : Math.max(0, time);
  const walking = !reduced && t < 0.85;
  const walk = walking ? Math.sin(t*17)*0.12 : 0;
  const breath = reduced ? 0 : Math.sin(t*2.7)*0.025;
  const wave = mood === 'welcome' ? (reduced ? 0.35 : 0.35+Math.sin(t*7)*0.20) : 0;
  const blink = !reduced && t%5.3>5.05 ? 0.13 : 1;
  const parts: Part[]=[];
  const add=(name:string,center:Vec3,scale:Vec3,color:Vec3,roll=0,mesh:MeshKind='sphere')=>parts.push({name,mesh,center:[center[0],center[1]+breath,center[2]],scale,roll,color});
  const limb=(name:string,a:Vec3,b:Vec3,r:number,color:Vec3)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1];
    add(name,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],[r,Math.hypot(dx,dy)/2+r,r],color,Math.atan2(-dx,dy));
  };
  add('tail',[-0.60,-0.43,-0.38],[0.65,0.20,0.23],orange,0.53);
  add('tail-tip',[-1.02,-0.65,-0.39],[0.23,0.17,0.19],cream,0.53);
  add('backpack',[0,-0.31,-0.42],[0.45,0.53,0.25],orange);
  add('backpack-pocket',[0,-0.47,-0.59],[0.33,0.23,0.15],cream);
  for(const s of [-1,1]){
    add('leg'+s,[s*0.23,-0.95+s*walk,0],[0.14,0.35,0.14],forest,s*walk);
    add('shoe'+s,[s*0.24,-1.23+s*walk,0.12],[0.23,0.13,0.30],ivory);
  }
  add('hoodie',[0,-0.36,0],[0.52,0.61,0.37],lime);
  add('hood',[0,0.09,-0.14],[0.51,0.28,0.34],forest);
  add('pocket',[0,-0.54,0.33],[0.26,0.14,0.07],forest);
  for(const s of [-1,1]){
    add('strap'+s,[s*0.31,-0.21,0.29],[0.055,0.38,0.075],forest,-s*0.13);
  }
  const left:Vec3=mood==='thinking'?[-0.29,0.24,0.36]:[-0.65,-0.65,0.13];
  const right:Vec3=mood==='welcome'?[0.88,0.18+wave,0.10]:mood==='thinking'?[0.36,-0.43,0.46]:[0.63,-0.66,0.13];
  for(const [side,end] of [[-1,left],[1,right]] as const){
    const shoulder:Vec3=[side*0.43,-0.10,0.01];
    limb('sleeve'+side,shoulder,end,0.145,lime);
    add('paw'+side,end,[0.15,0.16,0.15],cream);
  }
  if(mood==='thinking'){
    add('notebook',[0.18,-0.43,0.48],[0.29,0.20,0.065],ivory,0.12);
    add('notebook-spine',[-0.08,-0.43,0.50],[0.035,0.20,0.065],orange,0.12);
  }
  add('head',[0,0.59,0.04],[0.69,0.57,0.48],orange);
  for(const s of [-1,1]){
    add('ear'+s,[s*0.48,1.08,-0.01],[0.28,0.53,0.20],orange,-s*0.32,'cone');
    add('inner-ear'+s,[s*0.49,1.10,0.12],[0.15,0.36,0.08],cream,-s*0.32,'cone');
    add('cheek'+s,[s*0.27,0.43,0.37],[0.38,0.28,0.23],cream,s*0.14);
    add('eye'+s,[s*0.24,0.66,0.475],[0.083,0.115*blink,0.047],ink);
    add('eye-glint'+s,[s*0.24-0.022,0.70,0.515],[0.024,0.027*blink,0.015],ivory);
    add('headphone'+s,[s*0.67,0.62,0],[0.115,0.24,0.21],forest);
    add('headphone-cap'+s,[s*0.75,0.62,0],[0.065,0.16,0.15],lime);
    add('blush'+s,[s*0.39,0.45,0.54],[0.07,0.035,0.016],[0.9,0.44,0.31]);
  }
  // An actual segmented 3D headband, not a painted line.
  for(let i=0;i<=12;i++){
    const a=Math.PI*i/12;
    add('band'+i,[Math.cos(a)*0.64,0.65+Math.sin(a)*0.54,-0.035],[0.085,0.075,0.085],forest);
  }
  add('muzzle',[0,0.43,0.52],[0.24,0.17,0.21],cream);
  add('nose',[0,0.48,0.705],[0.108,0.07,0.065],ink);
  for(let i=0;i<7;i++){
    const x=(i-3)*0.032;
    add('smile'+i,[x,0.342+Math.abs(x)*0.25,0.675-Math.abs(x)*0.2],[0.022,0.023,0.022],ink);
  }
  return parts;
}
