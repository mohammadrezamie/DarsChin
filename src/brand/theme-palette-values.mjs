/** Shared by browser bootstrap, runtime chrome and packaging. CSS is independently checked. */
export const legacyCanvas=Object.freeze({light:'#f5f7fa',dark:'#171c24'});
export const vahedchiArchiveCanvas=Object.freeze({light:'#f2fafb',dark:'#081426'});
export const vahedchiProductCanvas=Object.freeze({light:'#f3f8fa',dark:'#101b2c',accent:'#006963',darkAccent:'#83e3d6'});

export function applyProductCanvasMetadata(html){
  const marker=({light,dark})=>`name="theme-color" content="${light}" data-dark="${dark}"`;
  const legacy=marker(legacyCanvas),product=marker(vahedchiProductCanvas);
  if(html.includes(product))return html;
  if(!html.includes(legacy))throw Error('Missing product theme bootstrap marker.');
  return html.replace(legacy,product);
}
