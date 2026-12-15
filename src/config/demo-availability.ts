/** Synthetic QA stays available in static previews and development. Live production is opt-in. */
export function isPublicDemoEnabled(staticPreview:unknown,configured:unknown,development:boolean){
  return staticPreview==='true'||configured==='true'||(development&&configured!=='false');
}
// Keep build inputs visible to the bundler so a demo-disabled bundle can
// discard fixture imports instead of only hiding their routes.
export const publicDemoEnabled=import.meta.env.VITE_STATIC_PREVIEW==='true'
  ||import.meta.env.VITE_PUBLIC_DEMO==='true'
  ||(import.meta.env.DEV&&import.meta.env.VITE_PUBLIC_DEMO!=='false');
