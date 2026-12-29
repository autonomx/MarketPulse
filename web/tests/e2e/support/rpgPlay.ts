import type { Page } from '@playwright/test';

/** What the play-screen specs share: how to find things, send a turn, and see what moves. */
export const PANELS = ['Inventory', 'Character', 'Journal', 'World', 'Game master', 'Voices', 'Settings'];
/** The first-use notice already answered, so it is not in the way. */
export const SEEN = { 'omnix.rpg.tableThemeNoticeSeen': '1' };
export const OMNIX = { 'omnix.rpg.tableTheme': 'omnix' };

/** What may still change outside the motion gate (play-screen-look.md, 2.6). */
const ALLOWED = ['color', 'background-color', 'border-color', 'border-top-color', 'border-right-color', 'border-bottom-color',
  'border-left-color', 'outline-color', 'text-decoration-color', 'fill', 'stroke'];

export const workspace = (page: Page) => page.locator('.rpg-workstation');
export const log = (page: Page) => page.getByRole('log', { name: 'Conversation' });
export const composer = (page: Page) => page.locator('.rpg-command-field textarea');
export const panelButton = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Play panels' }).getByRole('button', { name, exact: true });

export async function send(page: Page, text: string): Promise<void> {
  await composer(page).fill(text);
  await page.getByRole('button', { name: 'Submit' }).click();
}

/** Every animation, and every transition of a property outside the allowlist, running under the play screen. */
export async function movement(page: Page): Promise<string[]> {
  return workspace(page).evaluate((root, allowed) => root.getAnimations({ subtree: true }).flatMap((animation) => {
    if (animation instanceof CSSTransition) {
      const on = (animation.effect as KeyframeEffect).target;
      return allowed.includes(animation.transitionProperty) ? [] : [`transition ${animation.transitionProperty} on ${on?.className}`];
    }
    return [`animation ${animation instanceof CSSAnimation ? animation.animationName : 'by script'}`];
  }), ALLOWED);
}

/** How many pixels of two screenshots differ by more than an antialiased hairline does. */
export async function pixelsApart(page: Page, first: Buffer, second: Buffer): Promise<number> {
  return page.evaluate(async (images) => {
    const [a, b] = await Promise.all(images.map(async (image) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${image}`)).blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    }));
    if (a.length !== b.length) return Number.POSITIVE_INFINITY;
    let apart = 0;
    for (let at = 0; at < a.length; at += 4) {
      if (Math.max(Math.abs(a[at] - b[at]), Math.abs(a[at + 1] - b[at + 1]), Math.abs(a[at + 2] - b[at + 2])) > 8) apart += 1;
    }
    return apart;
  }, [first.toString('base64'), second.toString('base64')]);
}

export async function sidewaysOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

/** Opens another module from the top bar and waits until it is drawn. */
export async function goTo(page: Page, name: string, path: string): Promise<void> {
  await page.getByRole('button', { name: `Open ${name} mode`, exact: true }).click();
  await page.waitForURL((url) => url.pathname === path);
  await page.getByText(/^Loading .* workspace…$/).waitFor({ state: 'detached', timeout: 20_000 });
}
