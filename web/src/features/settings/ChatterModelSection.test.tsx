import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProviderFacadePayload } from '../../api/client';
import { CHATTER_ROUTE_KEY, ChatterModelSection } from './ChatterModelSection';
import { DEFAULT_SETTINGS_DOCUMENT } from './settingsDefaults';

const dispatch = vi.fn();
let taskOverrides: Record<string, { providerId: string; modelId: string }> = {};

vi.mock('./SettingsProfileContext', () => ({
  useSettingsProfileContext: () => ({
    state: {
      draft: {
        ...DEFAULT_SETTINGS_DOCUMENT,
        global: {
          ...DEFAULT_SETTINGS_DOCUMENT.global,
          providers: { ...DEFAULT_SETTINGS_DOCUMENT.global.providers, llm: 'claude_cli' },
          routing: { fallbackBehavior: 'next-available', taskOverrides },
        },
      },
    },
    dispatch,
  }),
}));

const payload = {
  providers: [
    { id: 'llm:claude_cli', family: 'llm', label: 'Claude (Claude Code CLI)', capabilities: ['chat'] },
    { id: 'llm:lmstudio', family: 'llm', label: 'LM Studio', capabilities: ['chat'] },
  ],
  models: [
    { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5', provider_id: 'llm:claude_cli', capabilities: ['chat'], metadata: {} },
    { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B', provider_id: 'llm:lmstudio', capabilities: ['chat'], metadata: {} },
  ],
} as unknown as ProviderFacadePayload;

beforeEach(() => {
  dispatch.mockClear();
  taskOverrides = { 'assistant-memory': { providerId: 'chatgpt_codex', modelId: '' } };
});

describe('RPG chatter model', () => {
  it('is the story\'s own until one is chosen', () => {
    render(<ChatterModelSection payload={payload} />);

    expect((screen.getByLabelText('Chatter provider') as HTMLSelectElement).value).toBe('');
  });

  it('is stored under the key the RPG reads, and leaves other overrides', () => {
    expect(CHATTER_ROUTE_KEY).toBe('rpg:chatter');
    render(<ChatterModelSection payload={payload} />);

    fireEvent.change(screen.getByLabelText('Chatter provider'), { target: { value: 'lmstudio' } });

    expect(dispatch).toHaveBeenLastCalledWith({
      type: 'update', path: 'global.routing.taskOverrides',
      value: { 'assistant-memory': { providerId: 'chatgpt_codex', modelId: '' }, 'rpg:chatter': { providerId: 'lmstudio', modelId: '' } },
    });
  });
});
