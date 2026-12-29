import { HEIGHT, WIDTH } from './kit';

/** Whether this browser can turn drawings into pictures (a test's document can't). */
export const canRasterize = () => typeof URL.createObjectURL === 'function' && typeof document !== 'undefined';

export const markupUrl = (markup: string) => `data:image/svg+xml,${encodeURIComponent(markup)}`;

interface PictureSize {
  width: number;
  /** Left out: the drawing's own shape. Another shape is filled, and what hangs over is cut off evenly. */
  height?: number;
  type?: 'image/webp' | 'image/png';
}

/** Drawings laid over each other as one picture. */
export async function rasterize(drawings: readonly string[], { width, height, type = 'image/webp' }: PictureSize): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height ?? Math.round((width * HEIGHT) / WIDTH);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser has no canvas.');
  for (const drawing of drawings) {
    const url = URL.createObjectURL(new Blob([drawing], { type: 'image/svg+xml' }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
      const [across, down] = [image.width * scale, image.height * scale];
      context.drawImage(image, (canvas.width - across) / 2, (canvas.height - down) / 2, across, down);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The drawing could not be kept as a picture.'))), type, .92);
  });
}
