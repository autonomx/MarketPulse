import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createTestQueryClient } from '../../test/renderWithProviders';
import { EngineAbout } from './EngineAbout';
import { engine, stubGateway } from './testing';

it('says what the engine’s licence asks for and links to its authors', async () => {
  const made = engine();
  stubGateway({
    'GET /api/music/engine': () => ({
      ...made, info: { ...made.info, label: 'ACE Music v1 Flash', licence: 'Community License', licence_notes: ['Only the owner can use it.'] },
      credits: [{ text: 'ACE Music', url: 'https://acemusic.ai' }],
    }),
  });
  render(<QueryClientProvider client={createTestQueryClient()}><EngineAbout /></QueryClientProvider>);

  expect((await screen.findByRole('link', { name: 'ACE Music' })).getAttribute('href')).toBe('https://acemusic.ai');
  expect(screen.getByText('Licence: Community License')).toBeTruthy();
  expect(screen.getByText('Only the owner can use it.')).toBeTruthy();
});
