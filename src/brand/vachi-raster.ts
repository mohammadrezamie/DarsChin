/** Small deterministic software framebuffer with per-pixel depth and Gouraud shading.
 * Coordinates are screen pixels, with larger z closer to the camera. */
export type RasterVertex={x:number;y:number;z:number;r:number;g:number;b:number};
export function createVachiRaster(width:number,height:number){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>440||height>440)throw Error('Invalid VACHI framebuffer size.');
  const pixels=new Uint8ClampedArray(width*height*4),depth=new Float32Array(width*height);
  const clear=()=>{pixels.fill(0);depth.fill(-Infinity);};
  clear();
  function triangle(a:RasterVertex,b:RasterVertex,c:RasterVertex){
    const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    if(!Number.isFinite(area)||Math.abs(area)<1e-8)return;
    const minX=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),maxX=Math.min(width-1,Math.ceil(Math.max(a.x,b.x,c.x)));
    const minY=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),maxY=Math.min(height-1,Math.ceil(Math.max(a.y,b.y,c.y)));
    // Incremental edge functions; same rule for clockwise and anticlockwise input.
    const dx0=(b.y-c.y)/area,dy0=(c.x-b.x)/area;
    const dx1=(c.y-a.y)/area,dy1=(a.x-c.x)/area;
    const row0=((b.x-minX-.5)*(c.y-minY-.5)-(b.y-minY-.5)*(c.x-minX-.5))/area;
    const row1=((c.x-minX-.5)*(a.y-minY-.5)-(c.y-minY-.5)*(a.x-minX-.5))/area;
    for(let y=minY;y<=maxY;y++){
      let u=row0+(y-minY)*dy0,v=row1+(y-minY)*dy1;
      for(let x=minX;x<=maxX;x++,u+=dx0,v+=dx1){
        const w=1-u-v;
        if(u< -1e-6||v< -1e-6||w< -1e-6)continue;
        const z=u*a.z+v*b.z+w*c.z,index=y*width+x;
        if(!Number.isFinite(z)||z<depth[index])continue;
        depth[index]=z;
        const i=index*4;
        pixels[i]=u*a.r+v*b.r+w*c.r;
        pixels[i+1]=u*a.g+v*b.g+w*c.g;
        pixels[i+2]=u*a.b+v*b.b+w*c.b;
        pixels[i+3]=255;
      }
    }
  }
  return {pixels,depth,clear,triangle};
}
