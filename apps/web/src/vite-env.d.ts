/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_VOICE_MODE?: 'mock' | 'live';
  readonly VITE_DEV_HTTPS?: '0' | '1';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
