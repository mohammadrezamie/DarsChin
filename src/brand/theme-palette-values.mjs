/** Shared by browser bootstrap, runtime chrome and packaging. CSS is independently checked. */
export const legacyCanvas=Object.freeze({light:'#f5f7fa',dark:'#171c24'});
export const vahedchiArchiveCanvas=Object.freeze({light:'#f2fafb',dark:'#081426'});
export const vahedchiProductCanvas=Object.freeze({light:'#f3f8fa',dark:'#101b2c',accent:'#006963',darkAccent:'#83e3d6'});

export function applyProductCanvasMetadata(html){
  const marker=({light,dark})=>`name="theme-color" content="${light}" data-dark="${dark}"`;
  const legacy=marker(legacyCanvas),product=marker(vahedchiProductCanvas);
  // Inspect generated markup, not occurrences inside comments or inline scripts.
  // An extra theme-color tag can take precedence over the intended palette.
  const entries=[...html.matchAll(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)];
  const themes=entries.filter(([tag])=>/^<meta\b/i.test(tag)
    && /\sname\s*=\s*(?:"theme-color"|'theme-color'|theme-color(?=[\s/>]))/i.test(tag));
  if(themes.length!==1)throw Error('Expected exactly one theme-color meta tag.');
  const [entry]=themes;
  const tag=entry[0];
  const canonical=(value)=>tag===`<meta ${value}>`||tag===`<meta ${value} />`;
  if(canonical(product))return html;
  if(!canonical(legacy))throw Error('Invalid theme-color meta bootstrap marker.');
  return html.slice(0,entry.index)+tag.replace(legacy,product)+html.slice(entry.index+tag.length);
}
