/// <reference types="vite/client" />

// متغیر مخصوص بیلد استاتیک؛ در نسخهٔ اصلی فعال نیست.
interface ImportMetaEnv {
  readonly VITE_STATIC_PREVIEW?: string;
  readonly VITE_VAHEDCHI_LANDING_PREVIEW?: string;
  readonly VITE_PASHO_COMPANION_PREVIEW?: string;
  readonly VITE_VAHEDCHI_RESEARCH_LAB?: string;
  readonly VITE_VAHEDCHI_CHARACTER_REVIEW?: string;
  /** Deprecated compatibility alias; remove after preview migration. */
  readonly VITE_TERMPA_COMPANION_PREVIEW?: string;
}
