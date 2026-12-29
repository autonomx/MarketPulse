/** On the element around players that are meant to sound together: the old and the new part of a take. */
export const PLAYS_TOGETHER = { 'data-plays-together': '' } as const;

/** Stops every player on the page but this one and those that sound together with it. */
export function pauseOthers(page: Element, playing: HTMLMediaElement | null): void {
  const together = playing?.closest('[data-plays-together]');
  page.querySelectorAll<HTMLMediaElement>('audio').forEach((audio) => {
    if (audio !== playing && !audio.paused && !together?.contains(audio)) audio.pause();
  });
}
