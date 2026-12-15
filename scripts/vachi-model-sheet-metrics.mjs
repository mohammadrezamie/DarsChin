/** Private QA only: normalized occupied alpha bounds from the actual
 * renderer framebuffer. WebGL readPixels rows start at the bottom;
 * ImageData rows start at the top. No runtime or user telemetry. */
export function vachiSilhouetteFromAlpha(pixels,width,height,bottomUp=false){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||pixels.length!==width*height*4)throw Error('Invalid silhouette framebuffer.');
 let left=width,top=height,right=-1,bottom=-1,occupied=0;
 for(let row=0;row<height;row++){
  const y=bottomUp?height-row-1:row;
  for(let x=0;x<width;x++){
   if(pixels[(row*width+x)*4+3]<64)continue;
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);occupied++;
  }
 }
 if(!occupied)return null;
 const bounds={left:left/width,top:top/height,right:(right+1)/width,bottom:(bottom+1)/height};
 return {bounds,coverage:occupied/(width*height),minMargin:Math.min(bounds.left,bounds.top,1-bounds.right,1-bounds.bottom)};
}
export function vachiSilhouetteEdgeDelta(a,b){
 return Math.max(...['left','top','right','bottom'].map(key=>Math.abs(a.bounds[key]-b.bounds[key])));
}
