/** Search-only normalization. It never mutates displayed Persian text or identifiers. */
export function normalizeHelpSearch(value:string):string{
 return value.normalize('NFKC').toLocaleLowerCase('fa-IR')
  .replace(/[\u064A\u0649]/g,'ی').replace(/\u0643/g,'ک')
  .replace(/[\u064B-\u065F\u0670\u0640]/g,'')
  .replace(/[\u06F0-\u06F9\u0660-\u0669]/g,d=>String(d.charCodeAt(0)%16))
  .replace(/[\u200C\u200D\u200E\u200F]/g,' ')
  .replace(/[\s\-‐‑–—]+/g,' ').trim();
}
/** Multiple words can match separate fields; spacing and half-space variants
 * are equivalent, but no regular expressions or user strings are executed. */
export function matchesHelpSearch(query:string,fields:readonly string[]):boolean{
 const terms=normalizeHelpSearch(query).split(' ').filter(Boolean);
 if(!terms.length)return true;
 const haystack=normalizeHelpSearch(fields.join(' '));
 const compact=haystack.replace(/ /g,'');
 return terms.every(term=>haystack.includes(term)||compact.includes(term));
}
