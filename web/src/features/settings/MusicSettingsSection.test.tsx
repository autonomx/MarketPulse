import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { MusicSettingsSection } from './MusicSettingsSection';
import { DEFAULT_SETTINGS_DOCUMENT } from './settingsDefaults';

const dispatch = vi.fn();
vi.mock('../music', () => ({ EngineAbout: () => null }));
vi.mock('./SettingsProfileContext', () => ({ useSettingsProfileContext: () => ({ state: { draft: DEFAULT_SETTINGS_DOCUMENT }, dispatch }) }));
vi.mock('../../api/client', () => ({
  omnixApiClient: { listProviders: () => Promise.resolve({ providers: [{ id: 'llm:lmstudio', family: 'llm', label: 'LM Studio', capabilities: ['chat'] }], models: [] }) },
}));

it('saves the writer under the name the backend knows, and the space in whole gigabytes', async () => {
  render(<MusicSettingsSection />);
  await screen.findByRole('option', { name: 'LM Studio' });
  fireEvent.change(screen.getByLabelText(/Lyrics written by/), { target: { value: 'lmstudio' } });
  expect(dispatch).toHaveBeenLastCalledWith({ type: 'update', path: 'music.writer', value: 'lmstudio' });
  fireEvent.change(screen.getByLabelText(/Warn when music/), { target: { value: '20.4' } });
  expect(dispatch).toHaveBeenLastCalledWith({ type: 'update', path: 'music.warn_at_gigabytes', value: 20 });
});
