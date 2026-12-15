import assert from 'node:assert/strict';
import {describe,it,expect} from 'vitest';
import {buildMesh,meshKinds,pashoPose} from '../src/brand/pasho-model';
import {rotateAroundSpatialAnchor} from '../src/brand/vachi-spatial';
import {normalizeOrbit,orbitFromDrag} from '../src/brand/vachi-orbit';
function assertMeshVertices(mesh:Float32Array,label:string){
  assert(mesh.length>0&&mesh.length%18===0,label+': expected complete triangles');
  // Match Vitest's strict four-decimal-place boundary without constructing
  // a matcher and an Array for every interleaved vertex/normal tuple.
  const normalTolerance=10**-4/2;
  for(let i=0;i<mesh.length;i+=6){
    for(let component=0;component<6;component++){
      if(!Number.isFinite(mesh[i+component]))assert.fail(label+': non-finite vertex component '+(i+component));
    }
    const magnitude=Math.hypot(mesh[i+3],mesh[i+4],mesh[i+5]);
    if(Math.abs(magnitude-1)>=normalTolerance)assert.fail(label+': non-unit normal at vertex '+i/6);
  }
}

describe('VACHI sculpted mesh and interaction',()=>{
  it('creates bounded, finite 3D vertex/normal buffers at both detail levels',()=>{
    for(const kind of meshKinds){
      const full=buildMesh(kind),low=buildMesh(kind,'low');
      expect(low.length).toBeLessThan(full.length);
      expect(full.length).toBeLessThan(30000);
      assertMeshVertices(full,kind+' full');
      assertMeshVertices(low,kind+' low');
    }
  });
  it('refuses incomplete triangles, non-finite coordinates and non-unit normals',()=>{
    const triangle=new Float32Array([0,0,0,0,0,1,1,0,0,0,0,1,0,1,0,0,0,1]);
    assertMeshVertices(triangle,'control');
    assert.throws(()=>assertMeshVertices(triangle.subarray(0,12),'truncated'),/expected complete triangles/);
    const invalid=triangle.slice();
    invalid[6]=NaN;
    assert.throws(()=>assertMeshVertices(invalid,'invalid'),/non-finite vertex component 6/);
    invalid[6]=1;
    invalid[11]=0.99;
    assert.throws(()=>assertMeshVertices(invalid,'invalid'),/non-unit normal at vertex 1/);
  });
  it('uses custom shapes for silhouette and props, preserving the attached layers',()=>{
    const pose=pashoPose('thinking',2);
    for(const [name,kind] of [['ear1','ear'],['forelock0','tuft'],['tail','tail'],['notebook','box'],['band0','arch']])expect(pose.find(p=>p.name===name)?.mesh).toBe(kind);
    expect(pose.filter(p=>p.name.startsWith('band'))).toHaveLength(1);
    const moving=pashoPose('welcome',1.4);
    for(const [a,b] of [['tail','tail-tip'],['ear1','inner-ear1']])expect(moving.find(x=>x.name===a)?.pitch).toBe(moving.find(x=>x.name===b)?.pitch);
    expect(rotateAroundSpatialAnchor([1,3,3],[1,2,3],Math.PI/2,0)[2]).toBeCloseTo(4);
  });
  it('bounds local orbit drag and handles malformed input',()=>{
    expect(orbitFromDrag(0,100,200)).toBeCloseTo(Math.PI/2);
    expect(orbitFromDrag(.2,NaN,0)).toBeCloseTo(.2);
    expect(normalizeOrbit(10000)).toBeGreaterThanOrEqual(-Math.PI);
    expect(normalizeOrbit(10000)).toBeLessThan(Math.PI);
    expect(normalizeOrbit(NaN)).toBe(.2);
  });
});
