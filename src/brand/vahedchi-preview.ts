/** Both flags must be explicit; never activates in a normal production build. */
export function isVahedchiLandingPreview(staticPreview:unknown,brandPreview:unknown):boolean{
  return staticPreview==='true'&&brandPreview==='true';
}
export const vahedchiLandingPreview=isVahedchiLandingPreview(import.meta.env.VITE_STATIC_PREVIEW,import.meta.env.VITE_VAHEDCHI_LANDING_PREVIEW);
/** Internal build-only regression mode; public Pages and Vercel builders never set it. */
export const vahedchiResearchLab=vahedchiLandingPreview&&import.meta.env.VITE_VAHEDCHI_RESEARCH_LAB==='true';
export const vahedchiProduct=vahedchiLandingPreview&&!vahedchiResearchLab;
