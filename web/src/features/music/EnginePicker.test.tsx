import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { engine, engines, renderMusic, stubGateway } from './testing';

const large = (standing: Record<string, unknown> = {}) => ({
  info: { ...engine().info, id: 'large', label: 'Large model' }, selected: false,
  standing: { id: 'large', missing: '', needs_gpu_gb: 17.3, gpu_total_gb: 24, gpu_free_gb: 16.8, ...standing },
});
const model = async () => await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Music model' });

it('makes songs with the model that is chosen, and says what it needs', async () => {
  let chosen = false;
  const now = () => {
    const both = engines([large()]);
    return { ...both, choices: both.choices.map((choice, place) => ({ ...choice, selected: chosen === (place === 1) })) };
  };
  const sent = stubGateway({ 'GET /api/music/engines': now, 'PUT /api/music/engine': () => { chosen = true; return now(); } });
  renderMusic();

  expect((await model()).value).toBe('fake');
  fireEvent.change(await model(), { target: { value: 'large' } });

  expect(await screen.findByText(/needs about 17.3 GB of free graphics memory, and 16.8 GB is free now\. Omnix makes room/)).toBeTruthy();
  await waitFor(async () => expect((await model()).disabled).toBe(false));
  expect((await model()).value).toBe('large');
  expect(sent).toMatchObject([{ method: 'PUT', path: '/api/music/engine', body: { engine: 'large' } }]);
});

it('offers no model that can’t be used, and says why', async () => {
  stubGateway({ 'GET /api/music/engines': () => engines([large({ missing: 'Large model isn’t installed. Install it in Models.' })]) });
  renderMusic();

  await model();
  expect(screen.getByRole<HTMLOptionElement>('option', { name: 'Large model (can’t be used yet)' }).disabled).toBe(true);
  expect(screen.getByText('Large model: Large model isn’t installed. Install it in Models.')).toBeTruthy();
});

it('goes back to the model in use when the choice is refused', async () => {
  stubGateway({
    'GET /api/music/engines': () => engines([large()]),
    'PUT /api/music/engine': () => Response.json({ detail: { code: 'music_engine_missing', message: 'Large model isn’t installed.' } }, { status: 409 }),
  });
  renderMusic();

  fireEvent.change(await model(), { target: { value: 'large' } });
  expect((await screen.findByRole('alert')).textContent).toContain('Large model isn’t installed.');
  expect((await model()).value).toBe('fake');
});

it('lets only the owner of the computer choose', async () => {
  stubGateway({ 'GET /api/music/engines': () => engines([large()], { may_choose: false }) });
  renderMusic();
  expect((await model()).disabled).toBe(true);
});

it('leaves the picker out where the gateway knows of no choice', async () => {
  stubGateway({ 'GET /api/music/engines': () => new Response('not found', { status: 404 }) });
  renderMusic();
  expect(await screen.findByText(/Test tones isn’t loaded/)).toBeTruthy();
  expect(screen.queryByRole('combobox', { name: 'Music model' })).toBeNull();
});
