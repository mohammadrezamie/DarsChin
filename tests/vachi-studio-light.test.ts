import {describe,it,expect} from 'vitest';
import {vachiCameraPoint,VACHI_STUDIO_PITCH,vachiStageEmission,vachiStudioFinish} from '../src/brand/vachi-studio-light';
import {pashoHeroPose,type Vec3} from '../src/brand/pasho-model';
import {withVachiStage,VACHI_DECK_Y,isFixedVachiStagePart} from '../src/brand/vachi-stage';
import {vachiVertexColor} from '../src/brand/vachi-lighting';
import {readFileSync} from 'node:fs';
describe('VACHI reference studio lighting and camera',()=>{
  it('uses the same bounded rigid portrait camera at every orbit angle',()=>{
    for(const yaw of [-Math.PI,-1,0,1,Math.PI]){
      const p:Vec3=[.3,-.8,.7],q=vachiCameraPoint(p,yaw,true);
      expect(Math.hypot(...q)).toBeCloseTo(Math.hypot(...p),10);
      expect(q.every(Number.isFinite)).toBe(true);
    }
    expect(vachiCameraPoint([0,0,1],0,true)[1]).toBeCloseTo(-Math.sin(VACHI_STUDIO_PITCH));
    expect(vachiCameraPoint([0,0,1],0,false)).toEqual([0,0,1]);
  });
  it('adds directional rim and deck bounce without changing ordinary lighting',()=>{
    const lit:Vec3=[.3,.3,.3],base:Vec3=[.5,.5,.5];
    expect(vachiStudioFinish([0,0,1],base,lit,false,.62)).toBe(lit);
    const warm=vachiStudioFinish([-1,0,0],base,lit,true);
    const cool=vachiStudioFinish([1,0,0],base,lit,true);
    expect(warm[0]).toBeGreaterThan(warm[2]);
    expect(cool[2]).toBeGreaterThan(cool[0]);
    expect(vachiStudioFinish([0,-1,0],base,lit,true)[1]).toBeGreaterThan(.3);
    expect(vachiStudioFinish([0,0,1],base,lit,true,1)).toEqual(base);
    expect(vachiVertexColor([1,0,0],base,.7,'fur',[0,0,0],true).every(x=>Number.isFinite(x)&&x>=0&&x<=255)).toBe(true);
  });
  it('adds independent illuminated podium trim without moving the deck or shoes',()=>{
    const pose=pashoHeroPose('welcome',2,true),scene=withVachiStage(pose,true);
    for(const name of ['stage-light-trim','stage-gold-trim']){
      const part=scene.find(p=>p.name===name)!;
      expect(part.mesh).toBe('disc');expect(isFixedVachiStagePart(name)).toBe(true);
      expect(part.center[1]+part.scale[1]).toBeLessThan(VACHI_DECK_Y);
    }
    expect(vachiStageEmission('stage-light-trim',true)).toBeGreaterThan(vachiStageEmission('stage-ring',true));
    expect(vachiStageEmission('shoe1',true)).toBe(0);
    expect(vachiStageEmission('stage-light-trim',false)).toBe(0);
    expect(withVachiStage(pose,false)).toBe(pose);
    expect(scene.find(p=>p.name==='shoe-sole1')).toBe(pose.find(p=>p.name==='shoe-sole1'));
  });
  it('connects the same camera and light semantics to both render paths',()=>{
    const gpu=readFileSync('src/brand/pasho-renderer.ts','utf8'),cpu=readFileSync('src/brand/pasho-software-renderer.ts','utf8');
    for(const token of ['uniforms.uCameraPitch,camera.pitch','uniforms.uStudio,studio?1:0','uEmission','vachiStageEmission(part.name,studio)'])expect(gpu).toContain(token);
    for(const token of ['vachiCameraPointAtPitch([rx,ry,rz],yaw,camera.pitch)','vachiCameraPointAtPitch([nx,ny,nz],yaw,camera.pitch)','vachiStageEmission(p.name,studio)','studio,emission'])expect(cpu).toContain(token);
  });
});
