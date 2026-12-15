/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the API. Empty means "same address", which the dev proxy handles. */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
