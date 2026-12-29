import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgVoicesPanel } from './RpgVoicesPanel';
import { voiceAutoplay } from './rpgVoices';

const CAST = {
  ok: true, session_id: 'campaign:test',
  cast: [{ speaker_id: 'narrator', name: 'The narrator', voice_id: 'default', chosen_by: 'auto' },
    { speaker_id: 'npc:liora-fen', name: 'Liora Fen', voice_id: 'default', chosen_by: 'auto' }],
  voices: [{ voice_id: 'default', name: 'The narrator’s voice', description: 'clear', castable: true },
    { voice_id: 'calm', name: 'Calm', description: 'an adult man, calm', castable: true },
    { voice_id: 'my-clone', name: 'my-clone', description: '', castable: false }],
};

describe('RpgVoicesPanel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('lists everyone who speaks with any voice in the library to choose; auto-play is off until switched on', async () => {
    const puts: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const isRequest = typeof input === 'object' && 'method' in input;
      const method = (isRequest ? (input as Request).method : init?.method) ?? 'GET';
      const url = decodeURIComponent((isRequest ? (input as Request).url : String(input)).replace(/^https?:\/\/[^/]+/, ''));
      if (method === 'PUT') {
        const text = isRequest ? await (input as Request).clone().text() : String(init?.body ?? '');
        puts.push({ url, body: JSON.parse(text) });
        return new Response(JSON.stringify({ ...CAST, cast: [CAST.cast[0], { ...CAST.cast[1], voice_id: 'my-clone', chosen_by: 'player' }] }),
          { status: 200 });
      }
      return new Response(JSON.stringify(CAST), { status: 200 });
    }));

    render(<RpgVoicesPanel sessionId="campaign:test" />);
    const liora = await screen.findByLabelText('Liora Fen');
    expect(voiceAutoplay()).toBe(false);
    expect(screen.getByRole('button', { name: 'Read aloud' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: "Play Liora Fen's voice" })).toBeInTheDocument();
    // Both parts were given the same voice automatically: the panel says why, and how to tell them apart.
    expect(screen.getByText(/some parts\s+share one/)).toBeInTheDocument();
    // The castable voices, then the rest of the library: a clone of one's own may be chosen by hand.
    expect(within(liora).getByRole('group', { name: 'Cast automatically' })).toBeInTheDocument();
    expect(within(liora).getByRole('group', { name: 'Your library' })).toHaveTextContent('my-clone');
    expect(screen.getAllByText('Matched to the part')).toHaveLength(2);
    fireEvent.change(liora, { target: { value: 'my-clone' } });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent("Liora Fen's voice chosen."));
    expect(puts).toEqual([{ url: '/api/rpg/sessions/campaign:test/voices/npc:liora-fen', body: { voice_id: 'my-clone' } }]);
    expect(screen.getByText('Your choice')).toBeInTheDocument();
    expect(screen.getByLabelText('Liora Fen')).toHaveValue('my-clone');
    fireEvent.click(screen.getByRole('button', { name: 'Read aloud' }));
    expect(voiceAutoplay()).toBe(true);
  });

  it('generates a voice of their own for one person or everyone, and switches generating as people are met', async () => {
    const designs = {
      available: true, automatic: true, may_design: true,
      designs: [{ speaker_id: 'narrator', status: 'ready', description: 'a warm, unhurried storyteller', inferred: false,
        error: '', has_voice: true }],
    };
    const withDesigns = {
      ...CAST, designs,
      cast: [{ ...CAST.cast[0], voice_id: 'narrator-own', chosen_by: 'world' }, CAST.cast[1]],
      voices: [...CAST.voices, { voice_id: 'narrator-own', name: 'The narrator (Saltmarsh)', description: 'warm', castable: true }],
    };
    const sent: Array<{ method: string; url: string; body: unknown }> = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const isRequest = typeof input === 'object' && 'method' in input;
      const method = (isRequest ? (input as Request).method : init?.method) ?? 'GET';
      if (method === 'GET') return new Response(JSON.stringify(withDesigns), { status: 200 });
      const url = decodeURIComponent((isRequest ? (input as Request).url : String(input)).replace(/^https?:\/\/[^/]+/, ''));
      const text = isRequest ? await (input as Request).clone().text() : String(init?.body ?? '');
      if (url.startsWith('/api/rpg/')) sent.push({ method, url, body: JSON.parse(text) }); // not the live call's diagnostics
      if (url.endsWith('/automatic')) {
        return new Response(JSON.stringify({ ...withDesigns, designs: { ...designs, automatic: false } }), { status: 200 });
      }
      return new Response(JSON.stringify({ ...withDesigns, designs: { ...designs, designs: [...designs.designs,
        { speaker_id: 'npc:liora-fen', status: 'queued', description: '', inferred: false, error: '', has_voice: false }] } }),
      { status: 200 });
    }));

    render(<RpgVoicesPanel sessionId="campaign:test" />);
    expect(await screen.findByText('Voices of their own')).toBeInTheDocument();
    expect(screen.getByText('Their own voice')).toBeInTheDocument();
    expect(screen.getByText('Their own voice: a warm, unhurried storyteller')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'As people are met' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Generate a voice for Liora Fen' }));
    await waitFor(() => expect(screen.getByText('Generating a voice…', { selector: '.rpg-voices-tag' })).toBeInTheDocument());
    expect(sent).toEqual([{ method: 'POST', url: '/api/rpg/sessions/campaign:test/voice-designs',
      body: { speaker_ids: ['npc:liora-fen'] } }]);
    expect(screen.getByText('Generating a voice…', { selector: '.rpg-voice-designs-progress' })).toBeInTheDocument();
    expect(screen.getByText(/Generating Liora Fen's voice\. It is kept for this world/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate a voice for Liora Fen' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Generate again a voice for The narrator' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Generate for everyone' }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].body).toEqual({ speaker_ids: null });
    fireEvent.click(screen.getByRole('button', { name: 'As people are met' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'As people are met' })).toHaveAttribute('aria-pressed', 'false'));
    expect(sent[2]).toEqual({ method: 'PUT', url: '/api/rpg/sessions/campaign:test/voice-designs/automatic',
      body: { automatic: false } });
  });

  it('makes a voice again with what should change, and goes back to the previous voice', async () => {
    const designs = {
      available: true, automatic: true, may_design: true,
      designs: [{ speaker_id: 'narrator', status: 'ready', description: 'a warm storyteller', inferred: false,
        error: '', has_voice: true, directions: 'warmer', can_go_back: true }],
    };
    const withDesigns = { ...CAST, designs };
    const sent: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const isRequest = typeof input === 'object' && 'method' in input;
      const method = (isRequest ? (input as Request).method : init?.method) ?? 'GET';
      if (method === 'GET') return new Response(JSON.stringify(withDesigns), { status: 200 });
      const url = decodeURIComponent((isRequest ? (input as Request).url : String(input)).replace(/^https?:\/\/[^/]+/, ''));
      const text = isRequest ? await (input as Request).clone().text() : String(init?.body ?? '');
      if (url.startsWith('/api/rpg/')) sent.push({ url, body: JSON.parse(text) });
      return new Response(JSON.stringify({ ...withDesigns, designs: { ...designs,
        designs: [{ ...designs.designs[0], can_go_back: false }] } }), { status: 200 });
    }));

    render(<RpgVoicesPanel sessionId="campaign:test" />);
    fireEvent.click(await screen.findByRole('button', { name: "Use The narrator's previous voice" }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('The narrator has their previous voice again.'));
    expect(sent[0]).toEqual({ url: '/api/rpg/sessions/campaign:test/voice-designs/previous', body: { speaker_id: 'narrator' } });
    expect(screen.queryByRole('button', { name: "Use The narrator's previous voice" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Generate again a voice for The narrator' }));
    const field = screen.getByLabelText("What should change in The narrator's voice?");
    expect(field).toHaveValue('warmer');
    fireEvent.change(field, { target: { value: ' warmer, and slower ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toEqual({ url: '/api/rpg/sessions/campaign:test/voice-designs',
      body: { speaker_ids: ['narrator'], directions: 'warmer, and slower' } });
    expect(screen.queryByLabelText("What should change in The narrator's voice?")).not.toBeInTheDocument();
  });

  it('says why a voice could not be generated, and offers no button to one who may not make voices', async () => {
    const failed = { ...CAST, designs: { available: true, automatic: true, may_design: false, designs: [
      { speaker_id: 'npc:liora-fen', status: 'failed', description: '', inferred: false, error: 'no model to describe voices',
        has_voice: false }] } };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(failed), { status: 200 })));

    render(<RpgVoicesPanel sessionId="campaign:test" />);
    expect(await screen.findByText('Could not generate a voice: no model to describe voices')).toBeInTheDocument();
    expect(screen.queryByText('Voices of their own')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Generate/ })).not.toBeInTheDocument();
  });

  it('says when a choice could not be saved, and does not stay saving', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = (typeof input === 'object' && 'method' in input ? (input as Request).method : init?.method) ?? 'GET';
      if (method === 'PUT') throw new TypeError('the network went away');
      return new Response(JSON.stringify(CAST), { status: 200 });
    }));

    render(<RpgVoicesPanel sessionId="campaign:test" />);
    const liora = await screen.findByLabelText('Liora Fen');
    fireEvent.change(liora, { target: { value: 'calm' } });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('The voice could not be saved.'));
    expect(screen.queryByText('Saving…')).not.toBeInTheDocument();
    expect(liora).toBeEnabled();
  });
});
