/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
  readonly VITE_VAPID_PUBLIC_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

// Pont exposé par Electron (electron/preload.ts). Absent dans le navigateur / la PWA.
interface Window {
  desktop?: { isDesktop: true; focus: () => void; setBadge?: (count: number, image: string | null) => void }
}
