import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RpgMapDefinition } from './api/rpgMapClient';
import { RpgMapNatureLayer } from './RpgMapOverlayLayers';

describe('RpgMapNatureLayer', () => {
  it('marks the ground an event has, the roads it closes and ground that is burnt', () => {
    const definition = { bounds: { x: 0, y: 0, width: 1000, height: 1000 }, objects: [
      { location_id: 'town', x: 100, y: 100 }, { location_id: 'ford', x: 400, y: 100 }, { location_id: 'hill', x: 0, y: 900 },
    ] } as unknown as RpgMapDefinition;
    render(
      <svg>
        <RpgMapNatureLayer
          definition={definition}
          nature={{
            places: { ford: { kind: 'flood', stage: 'height', text: 'There is high water at the Ford.' } },
            roads: [
              { id: 'town~ford', from: 'town', to: 'ford', kind: 'flood', stage: 'height', text: 'The road is under water.' },
              { id: 'ford~hill', from: 'ford', to: 'hill', kind: 'flood', stage: 'after', text: 'The road is open again.' },
              { id: 'ford~away', from: 'ford', to: 'away', kind: 'flood', stage: 'height', text: 'Not on this map.' },
            ],
            burnt: { hill: 'This ground is burnt.' },
          }}
        />
      </svg>,
    );
    expect(screen.getByRole('img', { name: 'There is high water at the Ford.' })).toHaveClass('is-flood', 'is-height');
    expect(screen.getByRole('img', { name: 'The road is under water.' })).toHaveTextContent('✕');
    expect(screen.getByRole('img', { name: 'The road is open again.' })).not.toHaveTextContent('✕');
    expect(screen.getByRole('img', { name: 'This ground is burnt.' })).toHaveClass('is-burnt');
    expect(screen.queryByRole('img', { name: 'Not on this map.' })).not.toBeInTheDocument();
  });
});
