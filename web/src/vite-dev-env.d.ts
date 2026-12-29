// The parts of Vite's client types the app uses (the full `vite/client` types are not loaded).
interface ImportMetaEnv {
  readonly DEV: boolean;
}

interface ImportMeta {
  glob<T = unknown>(pattern: string | string[], options?: { eager?: boolean; import?: string; query?: string }): Record<string, T>;
}
