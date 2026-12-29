import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProviderFacadePayload } from '../../api/client';
import { DEFAULT_SETTINGS_DOCUMENT } from './settingsDefaults';
import { parseVisionModel, VisionModelField } from './VisionModelField';

const dispatch = vi.fn();
let visionModelId = '';

vi.mock('./SettingsProfileContext', () => ({
  useSettingsProfileContext: () => ({
    state: {
      draft: {
        ...DEFAULT_SETTINGS_DOCUMENT,
        assistant: { ...DEFAULT_SETTINGS_DOCUMENT.assistant, desktopCompanionVisionModelId: visionModelId },
        providerConfigs: {
          ...DEFAULT_SETTINGS_DOCUMENT.providerConfigs,
          lmstudio: { ...DEFAULT_SETTINGS_DOCUMENT.providerConfigs.lmstudio, model: 'qwen3-vl-4b-instruct' },
        },
      },
    },
    dispatch,
  }),
}));

const basePayload = {
  providers: [
    { id: 'llm:claude_cli', family: 'llm', label: 'Claude (Claude Code CLI)', capabilities: ['chat'] },
    { id: 'llm:lmstudio', family: 'llm', label: 'LM Studio', capabilities: ['chat'] },
    { id: 'llm:openrouter', family: 'llm', label: 'OpenRouter', capabilities: ['chat'] },
  ],
  models: [
    { id: 'llm:claude_cli:claude-haiku-4-5-20251001', label: 'Haiku 4.5', provider_id: 'llm:claude_cli', capabilities: ['chat'], metadata: { source: 'catalog' } },
    { id: 'llm:claude_cli:claude-sonnet-5-5', label: 'Sonnet 5.5', provider_id: 'llm:claude_cli', capabilities: ['chat'], metadata: { source: 'catalog' } },
    { id: 'llm:lmstudio:qwen3-vl-4b-instruct', label: 'lmstudio: qwen3-vl-4b-instruct', provider_id: 'llm:lmstudio', capabilities: ['chat'], metadata: {} },
  ],
} as unknown as ProviderFacadePayload;
let payload = basePayload;

const lmStudio = (key: string, label: string, vision: boolean, loaded: boolean) => ({
  id: `llm:lmstudio:${key}`, label, provider_id: 'llm:lmstudio', capabilities: ['chat'],
  metadata: { source: 'lmstudio', model_id: key, vision, loaded },
});
const listedPayload = {
  ...basePayload,
  models: [
    ...basePayload.models.filter((model) => model.provider_id !== 'llm:lmstudio'),
    lmStudio('qwen3-vl-4b-instruct', 'Qwen3 VL 4B Instruct', true, false),
    lmStudio('qwen3-vl-2b-instruct', 'Qwen3 VL 2B Instruct', true, true),
    lmStudio('qwen3.8-27b', 'Qwen 3.8 27B', false, false),
  ],
} as unknown as ProviderFacadePayload;

vi.mock('../../api/client', () => ({
  omnixApiClient: { listProviders: () => Promise.resolve(payload) },
}));

beforeEach(() => {
  dispatch.mockClear();
  visionModelId = '';
  payload = basePayload;
});

const update = (value: string) => ({ type: 'update', path: 'assistant.desktopCompanionVisionModelId', value });

describe('Vision model', () => {
  it('reads every saved form as a provider and a model', () => {
    expect(parseVisionModel('')).toEqual({ providerId: '', modelId: '' });
    expect(parseVisionModel('llm:llamacpp:gemma')).toEqual({ providerId: 'llamacpp', modelId: 'llm:llamacpp:gemma' });
    expect(parseVisionModel('claude_cli:haiku')).toEqual({ providerId: 'claude_cli', modelId: 'llm:claude_cli:haiku' });
    expect(parseVisionModel('codex:gpt-5.6-sol')).toEqual({ providerId: 'chatgpt_codex', modelId: 'llm:chatgpt_codex:gpt-5.6-sol' });
    expect(parseVisionModel('qwen2.5-vl')).toEqual({ providerId: 'lmstudio', modelId: 'llm:lmstudio:qwen2.5-vl' });
  });

  it('follows the chat model until a provider is chosen, and offers only providers that can look', async () => {
    render(<VisionModelField />);

    const provider = screen.getByLabelText('Vision provider') as HTMLSelectElement;
    expect(provider.value).toBe('');
    expect(screen.queryByLabelText('Vision model')).toBeNull();
    await waitFor(() => expect(screen.getByRole('option', { name: 'LM Studio' })).toBeInTheDocument());
    expect(screen.queryByRole('option', { name: 'OpenRouter' })).toBeNull();
    // Codex is not running here, so it is not offered.
    expect(screen.queryByRole('option', { name: 'ChatGPT (Codex)' })).toBeNull();
  });

  it('picks a Claude model from the list, the newest first when Claude is chosen', async () => {
    render(<VisionModelField />);
    await waitFor(() => expect(screen.getByRole('option', { name: 'Claude (Claude Code CLI)' })).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText('Vision provider'), { target: { value: 'claude_cli' } });

    expect(dispatch).toHaveBeenLastCalledWith(update('llm:claude_cli:claude-haiku-4-5-20251001'));
  });

  it('shows a saved Claude model in its list and saves another', async () => {
    visionModelId = 'llm:claude_cli:claude-haiku-4-5-20251001';
    render(<VisionModelField />);
    await waitFor(() => expect(screen.getByRole('option', { name: 'Sonnet 5.5' })).toBeInTheDocument());

    expect((screen.getByLabelText('Vision model') as HTMLSelectElement).value).toBe('llm:claude_cli:claude-haiku-4-5-20251001');
    fireEvent.change(screen.getByLabelText('Vision model'), { target: { value: 'llm:claude_cli:claude-sonnet-5-5' } });

    expect(dispatch).toHaveBeenLastCalledWith(update('llm:claude_cli:claude-sonnet-5-5'));
  });

  it('starts a local provider at its configured model and takes a typed one', async () => {
    render(<VisionModelField />);
    await waitFor(() => expect(screen.getByRole('option', { name: 'LM Studio' })).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText('Vision provider'), { target: { value: 'lmstudio' } });
    expect(dispatch).toHaveBeenLastCalledWith(update('llm:lmstudio:qwen3-vl-4b-instruct'));
  });

  it('saves a typed local model under its provider, and an empty one as no vision model', async () => {
    visionModelId = 'llm:lmstudio:qwen3-vl-4b-instruct';
    render(<VisionModelField />);

    const model = screen.getByLabelText('Vision model') as HTMLInputElement;
    expect(model.value).toBe('qwen3-vl-4b-instruct');
    fireEvent.change(model, { target: { value: 'qwen3-vl-2b-instruct' } });
    expect(dispatch).toHaveBeenLastCalledWith(update('llm:lmstudio:qwen3-vl-2b-instruct'));

    fireEvent.change(model, { target: { value: '' } });
    expect(dispatch).toHaveBeenLastCalledWith(update(''));
    expect((screen.getByLabelText('Vision provider') as HTMLSelectElement).value).toBe('lmstudio');
  });

  it('goes back to the chat model', async () => {
    visionModelId = 'llm:claude_cli:claude-haiku-4-5-20251001';
    render(<VisionModelField />);

    fireEvent.change(screen.getByLabelText('Vision provider'), { target: { value: '' } });

    expect(dispatch).toHaveBeenLastCalledWith(update(''));
  });

  it('picks from the models LM Studio has that can see, the loaded one first', async () => {
    payload = listedPayload;
    render(<VisionModelField />);
    await waitFor(() => expect(screen.getByRole('option', { name: 'LM Studio' })).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText('Vision provider'), { target: { value: 'lmstudio' } });

    expect(dispatch).toHaveBeenLastCalledWith(update('llm:lmstudio:qwen3-vl-2b-instruct'));
  });

  it('lists only the LM Studio models that can see and saves the one picked', async () => {
    payload = listedPayload;
    visionModelId = 'llm:lmstudio:qwen3-vl-2b-instruct';
    render(<VisionModelField />);
    await waitFor(() => expect(screen.getByRole('option', { name: 'Qwen3 VL 2B Instruct (loaded)' })).toBeInTheDocument());

    const model = screen.getByLabelText('Vision model') as HTMLSelectElement;
    expect([...model.options].map((option) => option.text)).toEqual(['Qwen3 VL 2B Instruct (loaded)', 'Qwen3 VL 4B Instruct']);
    fireEvent.change(model, { target: { value: 'llm:lmstudio:qwen3-vl-4b-instruct' } });

    expect(dispatch).toHaveBeenLastCalledWith(update('llm:lmstudio:qwen3-vl-4b-instruct'));
  });

  it('keeps a saved LM Studio model that cannot see, and says so', async () => {
    payload = listedPayload;
    visionModelId = 'llm:lmstudio:qwen3.8-27b';
    render(<VisionModelField />);

    await waitFor(() => expect(screen.getByRole('option', { name: 'Qwen 3.8 27B (cannot see)' })).toBeInTheDocument());
    expect((screen.getByLabelText('Vision model') as HTMLSelectElement).value).toBe('llm:lmstudio:qwen3.8-27b');
  });
});
