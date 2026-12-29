import { describe, expect, it } from 'vitest';
import { createRpgWorkspaceState } from './rpgUiState';

describe('RPG environment UI state', () => {
  it('uses environment_snapshot values for the live world rail', () => {
    const state = createRpgWorkspaceState({
      inventory: {
        sessions: [
          {
            session_id: 'snapshot-session',
            state: {
              environment_snapshot: {
                region_id: 'market_road',
                calendar: { season_label: 'Early Spring', time_label: 'Day 1' },
                display: {
                  season: 'Early Spring',
                  day_time: 'Day 1',
                  weather: 'Rain',
                  temperature: '7C',
                  wind: 'Light',
                  visibility: 'Interior',
                  light: 'Lamp Lit',
                  terrain: 'Interior Floor',
                  context: 'Indoor',
                },
                context: { location_label: 'Rusty Flagon Tavern' },
                weather_doing: ['Roads take longer (×1.25): the ground is mud.', 'You tire faster (×1.25): you are soaked by the storm.'],
              },
            },
          },
        ],
      },
    });
    const rows = Object.fromEntries(state.worldStateRows.map((row) => [row.label, row.value]));

    expect(rows['Calendar / Season']).toBe('Early Spring');
    expect(rows.Region).toBe('market_road');
    expect(rows.Weather).toBe('Rain');
    expect(rows.Temperature).toBe('7C');
    expect(rows.Hazards).toBeUndefined(); // what the campaign does not know is left out
    expect(rows.Reputation).toBeUndefined();
    expect(state.selectedSessionSummary.location).toBe('Rusty Flagon Tavern');
    // Hovering the weather says what it does, and why (weather-and-seasons.md, 1); no other row has a hint.
    const hints = Object.fromEntries(state.worldStateRows.map((row) => [row.label, row.hint]));
    expect(hints.Weather).toBe('Roads take longer (×1.25): the ground is mud. You tire faster (×1.25): you are soaked by the storm.');
    expect(hints.Temperature).toBeUndefined();
  });
});
