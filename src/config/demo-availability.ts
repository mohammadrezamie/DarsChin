/** Synthetic QA stays available in static previews and development. Live production is opt-in. */
export function isPublicDemoEnabled(staticPreview:unknown,configured:unknown,development:boolean){
  return staticPreview==='true'||configured==='true'||(development&&configured!=='false');
}
export const publicDemoEnabled=isPublicDemoEnabled(import.meta.env.VITE_STATIC_PREVIEW,import.meta.env.VITE_PUBLIC_DEMO,import.meta.env.DEV);
