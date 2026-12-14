/** Both flags must be explicit; never activates in a normal production build. */
export function isVahedchiLandingPreview(staticPreview:unknown,brandPreview:unknown):boolean{
  return staticPreview==='true'&&brandPreview==='true';
}
export const vahedchiLandingPreview=isVahedchiLandingPreview(import.meta.env.VITE_STATIC_PREVIEW,import.meta.env.VITE_VAHEDCHI_LANDING_PREVIEW);
/** Internal build-only regression mode; public Pages and Vercel builders never set it. */
export const vahedchiResearchLab=vahedchiLandingPreview&&import.meta.env.VITE_VAHEDCHI_RESEARCH_LAB==='true';
/** Real-service presentation is an explicit build choice, not a synthetic route or authentication switch. */
export function isVahedchiOperationalPhaseOne(staticPreview:unknown,phaseOne:unknown,demo:unknown,production:boolean):boolean{
 return production===true&&staticPreview!=='true'&&phaseOne==='true'&&demo!=='true';
}
export const vahedchiOperationalPhaseOne=isVahedchiOperationalPhaseOne(import.meta.env.VITE_STATIC_PREVIEW,import.meta.env.VITE_VAHEDCHI_PHASE_ONE,import.meta.env.VITE_PUBLIC_DEMO,import.meta.env.PROD);
export const vahedchiBrandActive=vahedchiLandingPreview||vahedchiOperationalPhaseOne;
export const vahedchiProduct=(vahedchiLandingPreview&&!vahedchiResearchLab)||vahedchiOperationalPhaseOne;

/** Private, build-only product composition review; never a route or customer setting. */
export function isVahedchiCharacterReview(staticPreview:unknown,brandPreview:unknown,research:unknown,review:unknown):boolean{
  return isVahedchiLandingPreview(staticPreview,brandPreview)&&research!=='true'&&review==='true';
}
export const vahedchiCharacterReview=isVahedchiCharacterReview(import.meta.env.VITE_STATIC_PREVIEW,import.meta.env.VITE_VAHEDCHI_LANDING_PREVIEW,import.meta.env.VITE_VAHEDCHI_RESEARCH_LAB,import.meta.env.VITE_VAHEDCHI_CHARACTER_REVIEW);

/** The owner can inspect the evolving character in a clearly labelled synthetic
 * redesign draft. Never enable it from a query parameter or an operational build. */
export function isVahedchiDraftActor(staticPreview:unknown,brand:unknown,research:unknown,draft:unknown):boolean{
 return isVahedchiLandingPreview(staticPreview,brand)&&research!=='true'&&draft==='true';
}
export const vahedchiDraftActor=isVahedchiDraftActor(import.meta.env.VITE_STATIC_PREVIEW,import.meta.env.VITE_VAHEDCHI_LANDING_PREVIEW,import.meta.env.VITE_VAHEDCHI_RESEARCH_LAB,import.meta.env.VITE_VAHEDCHI_PRODUCT_DRAFT);
