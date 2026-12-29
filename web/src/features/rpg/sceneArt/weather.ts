import { createKit, num } from './kit';
import { lightOf } from './light';
import type { SceneView } from './sceneView';
import { growthOf } from './season';

export type Falling = 'rain' | 'snow' | 'dust' | 'leaves' | 'blossom';

/** What falls or blows through the picture. Under a roof (`none`) nothing does. */
export function fallingIn(view: SceneView): { kind: Falling; isHard: boolean } | null {
  switch (view.sky) {
    case 'none': return null;
    case 'rain': return { kind: 'rain', isHard: false };
    case 'storm': return { kind: 'rain', isHard: true };
    case 'snow': return { kind: 'snow', isHard: false };
    case 'blizzard': return { kind: 'snow', isHard: true };
    case 'dust': return { kind: 'dust', isHard: true };
    default: {
      const { falling } = growthOf(view);
      return falling && view.style !== 'cyber' ? { kind: falling, isHard: view.sky === 'windy' } : null;
    }
  }
}

export const TILE = { width: 880, height: 800 } as const;
const COUNTS: Record<Falling, number> = { rain: 90, snow: 80, dust: 46, leaves: 9, blossom: 16 };
const PETALS: Record<'leaves' | 'blossom', readonly string[]> = { leaves: ['#c0682a', '#e09a3c', '#8a3c1e'], blossom: ['#ffd0dc', '#ffb0c8', '#fff0f0'] };

/** A tile of it that joins itself on every side: the style sheet moves it by exactly one tile. */
export function fallingTile(kind: Falling): string {
  const kit = createKit(7, lightOf('night'));
  const marks = kit.repeat(COUNTS[kind], () => {
    const [x, y] = [kit.between(0, TILE.width), kit.between(0, TILE.height)];
    const mark = markOf(kind, kit);
    // Once more past the left and the upper edge, so nothing is cut off at the seam.
    return [0, TILE.width].flatMap((right) => [0, TILE.height].map((down) => `<g transform="translate(${num(x - right)} ${num(y - down)})">${mark}</g><g transform="translate(${num(x + right)} ${num(y + down)})">${right || down ? mark : ''}</g>`)).join('');
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE.width}" height="${TILE.height}" viewBox="0 0 ${TILE.width} ${TILE.height}">${marks}</svg>`;
}

function markOf(kind: Falling, kit: ReturnType<typeof createKit>): string {
  if (kind === 'rain') return `<path d="M0 0v${num(kit.between(22, 60))}" stroke="#dbe6ff" stroke-width="${num(kit.between(1, 2))}" opacity="${num(kit.between(.14, .5))}" stroke-linecap="round"/>`;
  if (kind === 'snow') return `<circle r="${num(kit.between(1.4, 5))}" fill="#ffffff" opacity="${num(kit.between(.35, .9))}"/>`;
  if (kind === 'dust') return `<ellipse rx="${num(kit.between(30, 120))}" ry="${num(kit.between(1, 4))}" fill="#e8c088" opacity="${num(kit.between(.1, .3))}"/>`;
  const size = kit.between(kind === 'leaves' ? 12 : 7, kind === 'leaves' ? 20 : 12);
  return `<path d="M0 0Q${num(size * .5)} ${num(-size * .5)} ${num(size)} 0Q${num(size * .5)} ${num(size * .4)} 0 0Z" transform="rotate(${num(kit.between(0, 360))})" fill="${kit.pick(PETALS[kind])}" opacity="${num(kit.between(.6, .95))}"/>`;
}
