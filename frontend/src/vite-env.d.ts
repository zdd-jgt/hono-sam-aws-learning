interface ImportMetaEnv {
  readonly VITE_PERFORMANCE_LOG_URL?: string
  readonly VITE_PERFORMANCE_RELEASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare const __PERFORMANCE_RELEASE__: string
