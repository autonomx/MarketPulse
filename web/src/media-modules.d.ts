/** Pictures and sounds that a page brings with it: Vite answers the import with the file's address. */
declare module '*.webp' {
  const url: string;
  export default url;
}
declare module '*.mp3' {
  const url: string;
  export default url;
}
