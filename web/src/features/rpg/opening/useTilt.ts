import type { PointerEvent } from 'react';

function lean(event: PointerEvent<HTMLElement>, x: number, y: number) {
  event.currentTarget.style.setProperty('--tx', x.toFixed(3));
  event.currentTarget.style.setProperty('--ty', y.toFixed(3));
}

/** A card leans toward the mouse; a finger has no place over a card, so it doesn't lean for one. The style sheet
 * leaves the lean out for a player who asked for less motion. */
export const tiltHandlers = {
  onPointerMove: (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch') return;
    const box = event.currentTarget.getBoundingClientRect();
    if (!box.width || !box.height) return;
    lean(event, ((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1);
  },
  onPointerLeave: (event: PointerEvent<HTMLElement>) => lean(event, 0, 0),
};
