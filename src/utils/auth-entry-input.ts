/** Canonical digits for a six-digit SMS code; never normalize passwords. */
export function normalizeAuthOtp(value:string):string{
 return value.replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06F0))
  .replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x0660)).replace(/[^0-9]/g,'').slice(0,6);
}
export function createAuthSubmissionLock(){
 let pending=false;
 return {get pending(){return pending;},begin(){if(pending)return false;pending=true;return true;},finish(){pending=false;}};
}
