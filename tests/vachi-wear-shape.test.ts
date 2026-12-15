import {describe,it,expect} from 'vitest';
import {vachiWearPoint,vachiWearVertex,vachiSoleVertex} from '../src/brand/vachi-wear-shape';
import {buildMesh,pashoProductPose,pashoPose,pashoHeroPose} from '../src/brand/pasho-model';
import {VACHI_DECK_Y} from '../src/brand/vachi-stage';
describe('VACHI coherent hand, sneaker and apparel shapes',()=>{
 it('preserves finite outward unit normals on every sculpted closed surface',()=>{
  for(const kind of ['fox-paw','sneaker','hoodie-body','sneaker-upper','backpack-shell'] as const)for(let i=0;i<=24;i++)for(let j=0;j<=32;j++){
   const a=i*Math.PI/24,b=j*Math.PI/16,x=Math.sin(a)*Math.cos(b),y=Math.cos(a),z=Math.sin(a)*Math.sin(b);
   const {p,n}=vachiWearVertex(kind,x,y,z);
   expect([...p,...n].every(Number.isFinite)).toBe(true);
   expect(Math.hypot(...n)).toBeCloseTo(1,6);
   expect(p[0]*n[0]+p[1]*n[1]+p[2]*n[2]).toBeGreaterThan(0);
  }
 });
 it('shapes a broader palm, shallow distal grooves and a lower toe without extra floating geometry',()=>{
  expect(vachiWearPoint('fox-paw',.5,.25,0)[0]).toBeGreaterThan(vachiWearPoint('fox-paw',.5,-.75,0)[0]);
  expect(vachiWearPoint('fox-paw',.29,.8,.4)[1]).toBeLessThan(vachiWearPoint('fox-paw',0,.8,.4)[1]);
  expect(vachiWearPoint('sneaker',0,.6,.7)[1]).toBeLessThan(vachiWearPoint('sneaker',0,.6,-.7)[1]);
  expect(vachiWearPoint('sneaker',.7,0,.32)[0]).toBeGreaterThan(vachiWearPoint('sneaker',.7,0,-.7)[0]);
 });
 it('builds a flat planted outsole with a bounded rounded footprint and real bevel normals',()=>{
  for(const q of ['full','low'] as const){
   const m=buildMesh('sneaker-sole',q);
   expect(m.length%18).toBe(0);expect(m.length).toBeLessThan(30000);
   const ys=Array.from(m).filter((_,i)=>i%6===1);
   expect(Math.min(...ys)).toBe(-1);expect(Math.max(...ys)).toBe(1);
   expect(ys.filter(y=>y===-1).length).toBeGreaterThan(16);
   for(let i=0;i<m.length;i+=6)expect(Math.hypot(m[i+3],m[i+4],m[i+5])).toBeCloseTo(1,5);
  }
  expect(vachiSoleVertex(1,-1,0,-1,.4).n).toEqual([0,-1,0]);
 });
 it('retains the solved planted foot, wardrobe and all cue names without changing the ordinary companion',()=>{
  const ordinary=pashoPose('welcome',0,true);
  expect(ordinary.find(p=>p.name==='shoe-sole1')?.mesh).toBe('box');
  expect(ordinary.find(p=>p.name==='wrist1')?.mesh).toBe('sphere');
  for(const mood of ['idle','welcome','guide','thinking','review','celebrate'] as const)for(const t of [0,.5,2,4]){
   const pose=pashoProductPose(mood,t),names=new Set(pose.map(p=>p.name));
   expect(names.size).toBe(pose.length);
   for(const side of [-1,1]){
    const get=(name:string)=>pose.find(p=>p.name===name+side)!;
    expect(get('shoe-sole').mesh).toBe('sneaker-sole');
    expect(get('shoe-welt').mesh).toBe('sneaker-sole');
    expect(get('shoe-sole').center[1]-get('shoe-sole').scale[1]).toBeCloseTo(VACHI_DECK_Y,7);
    expect(get('wrist').mesh).toBe('disc');expect(get('paw').mesh).toBe('fox-paw');
    expect(get('shoe-lace').scale[1]).toBeLessThan(.02);
   }
  }
  expect(pashoHeroPose('welcome',0,true)).toEqual(pashoHeroPose('welcome',120,true));
 });
});

it('sculpts the higher collar and rounded backpack without increasing per-part topology',()=>{
 expect(vachiWearPoint('sneaker-upper',0,.6,-.6)[1]).toBeGreaterThan(vachiWearPoint('sneaker-upper',0,.6,.6)[1]+.3);
 expect(vachiWearPoint('backpack-shell',.7,-.3,0)[0]).toBeGreaterThan(vachiWearPoint('backpack-shell',.7,.8,0)[0]);
 for(const q of ['full','low'] as const){
  expect(buildMesh('sneaker-upper',q).length).toBe(buildMesh('sneaker',q).length);
  expect(buildMesh('backpack-shell',q).length).toBe(buildMesh('box',q).length);
 }
 const ordinary=pashoPose('welcome',0,true);
 expect(ordinary.find(p=>p.name==='backpack')?.mesh).toBe('box');
 expect(ordinary.find(p=>p.name==='shoe-panel1')?.mesh).toBe('sphere');
 for(const mood of ['idle','welcome','guide','thinking','review','celebrate'] as const)for(const t of [0,.5,2,4]){
  const pose=pashoProductPose(mood,t),get=(name:string)=>pose.find(p=>p.name===name)!;
  expect(get('backpack').mesh).toBe('backpack-shell');
  expect(get('backpack-pocket').mesh).toBe('backpack-shell');
  const pocket=get('backpack-pocket'),zip=get('backpack-zip');
  expect(zip.center[1]-pocket.center[1]).toBeCloseTo(.08);
  expect(zip.center[2]-pocket.center[2]).toBeCloseTo(-.085);
  expect(zip.center[2]+zip.scale[2]).toBeGreaterThan(pocket.center[2]-pocket.scale[2]);
  for(const s of [-1,1]){
   const upper=get('shoe-panel'+s),shoe=get('shoe'+s),sole=get('shoe-sole'+s);
   expect(upper.mesh).toBe('sneaker-upper');
   expect(upper.center[1]-shoe.center[1]).toBeCloseTo(.078);
   expect(get('shoe-lace'+s).center[1]-shoe.center[1]).toBeCloseTo(.173);
   expect(sole.center[1]-sole.scale[1]).toBeCloseTo(VACHI_DECK_Y,7);
  }
 }
});
