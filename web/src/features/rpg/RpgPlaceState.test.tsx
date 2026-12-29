import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { RpgPlaceState } from './RpgPlaceState';
import { buildPlaceState } from './rpgPlaces';

describe('how the place the hero is in stands', () => {
  it('says what has become of it, since when and why', () => {
    const state = buildPlaceState({ place_state: {
      condition: 'shut', label: 'Out of use', line: 'The door is nailed over with planks.', since: 'for 4 days', why: 'a fire',
    } });
    renderWithProviders(<RpgPlaceState state={state!} />);
    const note = screen.getByRole('note', { name: 'How this place stands' });
    expect(note).toHaveTextContent('Out of use for 4 days, after a fire');
    expect(note).toHaveTextContent('The door is nailed over with planks.');
  });

  it('says how far the work on it is, also in a sound place', () => {
    const work = { what: 'building on', far: 'half done', waits: 'waiting for coin', pays: 'you' };
    renderWithProviders(<RpgPlaceState state={buildPlaceState({ place_state: { work } })!} />);
    const note = screen.getByRole('note', { name: 'How this place stands' });
    expect(note).toHaveTextContent('Work here: building on, half done, waiting for coin. Paid by you.');
  });

  it('says nothing of a sound place', () => {
    expect(buildPlaceState({})).toBeUndefined();
    expect(buildPlaceState(undefined)).toBeUndefined();
  });
});
