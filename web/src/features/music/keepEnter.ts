import type { KeyboardEvent } from 'react';

/** For fields that can stand inside another form: Enter in one of them doesn't send that form. */
export function keepEnter(event: KeyboardEvent): void {
  if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target.type !== 'file') event.preventDefault();
}
