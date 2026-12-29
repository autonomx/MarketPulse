import { useEffect, type RefObject } from 'react';

/**
 * Lets a scene lean a little against the pointer: `--mx` and `--my`, from -1 to 1, on the element. The style sheet
 * says how far each layer goes. Somebody who asked for less motion gets none.
 */
export function useDepth(scene: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let frame = 0;
    const lean = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || frame || document.hidden || document.documentElement.classList.contains('omnix-reduce-motion')) return;
      const { clientX, clientY } = event;
      frame = requestAnimationFrame(() => {
        frame = 0;
        scene.current?.style.setProperty('--mx', (clientX / window.innerWidth * 2 - 1).toFixed(3));
        scene.current?.style.setProperty('--my', (clientY / window.innerHeight * 2 - 1).toFixed(3));
      });
    };
    window.addEventListener('pointermove', lean, { passive: true });
    return () => {
      window.removeEventListener('pointermove', lean);
      cancelAnimationFrame(frame);
    };
  }, [scene]);
}
