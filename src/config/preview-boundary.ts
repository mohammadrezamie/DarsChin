/** Deployment mode is independent of route format. Pages uses hash routing;
 * Vercel is a frontend-only root preview. The Express build uses neither flag.
 * These are public build flags, never security credentials or server authority.
 */
export function isFrontendOnlyPreview(): boolean {
  return import.meta.env.VITE_FRONTEND_ONLY_PREVIEW === 'true';
}
export function isOfflinePreview(): boolean {
  return import.meta.env.VITE_STATIC_PREVIEW === 'true' || isFrontendOnlyPreview();
}
