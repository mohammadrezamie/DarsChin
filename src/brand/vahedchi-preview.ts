/** Both flags must be explicit; never activates in a normal production build. */
export function isVahedchiLandingPreview(staticPreview:unknown,brandPreview:unknown):boolean{
  return staticPreview==='true'&&brandPreview==='true';
}
export const vahedchiLandingPreview=isVahedchiLandingPreview(import.meta.env.VITE_STATIC_PREVIEW,import.meta.env.VITE_VAHEDCHI_LANDING_PREVIEW);
