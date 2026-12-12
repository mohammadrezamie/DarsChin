/// <reference types="vite/client" />

// متغیر مخصوص بیلد استاتیک؛ در نسخهٔ اصلی فعال نیست.
interface ImportMetaEnv {
  readonly VITE_STATIC_PREVIEW?: string;
  readonly VITE_TERMPA_COMPANION_PREVIEW?: string;
}
