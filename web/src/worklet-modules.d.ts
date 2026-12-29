// Vite bundles `?worker&url` imports (audio worklet processors) and returns the emitted file's URL.
declare module '*?worker&url' {
  const url: string;
  export default url;
}

// Vite emits a `?url` import (an RPG table theme's kit file, a panel icon) and returns its URL.
declare module '*?url' {
  const url: string;
  export default url;
}
