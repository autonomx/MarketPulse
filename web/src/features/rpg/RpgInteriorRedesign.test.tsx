import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestQueryClient } from '../../test/renderWithProviders';
import type { RpgMapDefinition } from './api/rpgMapClient';
import fixture from './mapArt/drawnMaps.fixture.json';
import { isRedesignableInterior, RpgInteriorRedesign } from './RpgInteriorRedesign';

const interior = (fixture as unknown as Record<'interior' | 'region', RpgMapDefinition>).interior;
const BASE = `/api/rpg/sessions/session%3A1/maps/${encodeURIComponent(interior.map_id)}/interior-design`;

interface Call { body: unknown; url: string }

function serve(status = 200, error = '') {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request ? request.url : String(input), 'http://localhost');
    const text = request ? await request.text() : String(init?.body ?? '');
    calls.push({ body: text ? JSON.parse(text) : null, url: url.pathname });
    const body = status === 200
      ? { design: url.pathname.endsWith('/undo') ? 'designed' : 'redesigning', location_id: 'loc:inn', map_id: interior.map_id, ok: true }
      : { detail: { error, ok: false } };
    return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status });
  }));
  return calls;
}

function renderPanel(definition: RpgMapDefinition) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <RpgInteriorRedesign definition={definition} sessionId="session:1" />
    </QueryClientProvider>,
  );
}

describe('RpgInteriorRedesign', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('offers a redesign only for a designed building inside', () => {
    expect(isRedesignableInterior({ ...interior, design: 'designed' })).toBe(true);
    expect(isRedesignableInterior({ ...interior, design: 'redesigning' })).toBe(true);
    expect(isRedesignableInterior({ ...interior, design: 'pending' })).toBe(false);
    expect(isRedesignableInterior({ ...interior, design: undefined })).toBe(false);
  });

  it('sends the player note with the redesign and closes the form', async () => {
    const calls = serve();
    renderPanel({ ...interior, design: 'designed' });
    expect(screen.queryByRole('button', { name: 'Undo redesign' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Redesign…' }));
    fireEvent.change(screen.getByLabelText('What should change? (optional)'), { target: { value: '  A stage at the back  ' } });
    expect(screen.getByText('Only this campaign’s map changes.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Redesign' }));
    await waitFor(() => expect(calls).toEqual([{ body: { instructions: 'A stage at the back' }, url: `${BASE}/redesign` }]));
    await waitFor(() => expect(screen.queryByLabelText('What should change? (optional)')).toBeNull());
  });

  it('keeps the design shown while it is redesigned and offers to undo a redesign', async () => {
    const view = renderPanel({ ...interior, design: 'redesigning' });
    expect(screen.getByText(/the current design stays until the new one is ready/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Redesign…' })).toBeDisabled();
    view.unmount();

    const calls = serve();
    renderPanel({ ...interior, design: 'designed', design_undo: true });
    fireEvent.click(screen.getByRole('button', { name: 'Undo redesign' }));
    await waitFor(() => expect(calls.map((call) => call.url)).toEqual([`${BASE}/undo`]));
  });

  it('says why a redesign could not start', async () => {
    serve(503, 'no_design_model');
    renderPanel({ ...interior, design: 'designed' });
    fireEvent.click(screen.getByRole('button', { name: 'Redesign…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Redesign' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No model is set up to design places');
  });
});
