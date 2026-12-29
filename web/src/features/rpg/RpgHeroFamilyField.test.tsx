import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgHeroFamilyField } from './RpgHeroFamilyField';
import type { HeroFamily } from './rpgHeroFamily';

function Field({ words }: { words: string }) {
  const [family, setFamily] = useState<HeroFamily>({ band: 'adult', relatives: [] });
  return <RpgHeroFamilyField className="x" value={family} onChange={setFamily} suggest={{ worldId: 'world:a', words }} />;
}

function answering(body: unknown, seen: unknown[]) {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const isRequest = typeof input === 'object' && 'method' in input;
    seen.push(JSON.parse(isRequest ? await (input as Request).clone().text() : String(init?.body ?? '{}')));
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
}

describe('RpgHeroFamilyField suggestions', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fills the form with the family proposed from the background, for the player to edit', async () => {
    const seen: unknown[] = [];
    answering({ ok: true, refused: '', family: { band: 'adult', parents: 'separated', relatives: [
      { who: 'parent', name: 'Maren' }, { who: 'parent', name: 'Tobin' }, { who: 'sibling', name: 'Ilse', line: 'Keeps the mill.' },
    ] } }, seen);
    render(<QueryClientProvider client={new QueryClient()}><Field words="Wanderer. Left the mill after my parents split." /></QueryClientProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Suggest from my background' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Suggested from your background.'));
    expect(seen[0]).toEqual({ words: 'Wanderer. Left the mill after my parents split.' });
    expect(screen.getByLabelText('Relative 3 name')).toHaveValue('Ilse');
    expect(screen.getByDisplayValue('separated')).toBeInTheDocument();
  });

  it('says why when no family fit, and keeps the form as it was', async () => {
    answering({ ok: true, family: null, refused: 'a relative that is not one: cousin' }, []);
    render(<QueryClientProvider client={new QueryClient()}><Field words="Raised by my cousin." /></QueryClientProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Suggest from my background' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('No family fit your background: a relative that is not one: cousin.'));
    expect(screen.queryByLabelText('Relative 1 name')).toBeNull();
  });

  it('waits for the player to write about their hero', () => {
    render(<QueryClientProvider client={new QueryClient()}><Field words="" /></QueryClientProvider>);
    expect(screen.getByRole('button', { name: 'Suggest from my background' })).toBeDisabled();
  });
});
