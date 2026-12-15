/** Exact position + normal indexing. Never weld a hard edge merely because
 * its position matches. Preserve triangle order, winding and Float32 values.
 * WebGL 1 supports Uint16 indices without extensions. */
export type VachiIndexedMesh={vertices:Float32Array;indices:Uint16Array};
export function indexVachiMesh(source:Float32Array):VachiIndexedMesh{
  if(source.length%18!==0)throw Error('Invalid VACHI triangle buffer.');
  // Compare exact float bit patterns, including signed zero. This also avoids
  // tolerance-based merging and preserves the original mesh on expansion.
  const bits=new Uint32Array(source.buffer,source.byteOffset,source.length);
  const known=new Map<string,number>(),vertices:number[]=[],indices=new Uint16Array(source.length/6);
  for(let i=0;i<source.length;i+=6){
    if(!Number.isFinite(source[i])||!Number.isFinite(source[i+1])||!Number.isFinite(source[i+2])||!Number.isFinite(source[i+3])||!Number.isFinite(source[i+4])||!Number.isFinite(source[i+5]))throw Error('Non-finite VACHI vertex.');
    const key=bits[i]+','+bits[i+1]+','+bits[i+2]+','+bits[i+3]+','+bits[i+4]+','+bits[i+5];
    let index=known.get(key);
    if(index===undefined){
      index=vertices.length/6;
      if(index>65535)throw Error('VACHI mesh exceeds Uint16 capacity.');
      known.set(key,index);
      for(let j=0;j<6;j++)vertices.push(source[i+j]);
    }
    indices[i/6]=index;
  }
  return {vertices:new Float32Array(vertices),indices};
}

/** Renderer-owned lazy static geometry. Each key is constructed at most
 * once per live cache; failed builds do not poison a later retry. No
 * mutable geometry, user data or GPU handles are shared across scenes. */
export function createVachiMeshCache<Key>(build:(key:Key)=>VachiIndexedMesh){
 const meshes=new Map<Key,VachiIndexedMesh>();
 return {
  get(key:Key):VachiIndexedMesh{
   const existing=meshes.get(key);
   if(existing)return existing;
   const mesh=build(key);meshes.set(key,mesh);return mesh;
  },
  clear(){meshes.clear();},
 };
}
