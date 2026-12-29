import { useEffect, useState } from 'react';
import { omnixApiClient, type ProviderFacadePayload } from '../../api/client';
import { modelOptions, optionsWithCurrent, providerOptions } from './providerOptions';
import { SettingsField } from './SettingsPrimitives';
import { useSettingsProfileContext } from './SettingsProfileContext';

/** The providers that can look at a picture: Claude and Codex through their CLIs, LM Studio and llama.cpp locally. */
const VISION_PROVIDERS: Record<string, string> = {
  claude_cli: 'Claude (Claude Code CLI)',
  chatgpt_codex: 'ChatGPT (Codex)',
  lmstudio: 'LM Studio',
  llamacpp: 'llama.cpp',
};
const LOCAL_PROVIDERS = new Set(['lmstudio', 'llamacpp']);
const PATH = 'assistant.desktopCompanionVisionModelId';

type VisionChoice = { providerId: string; modelId: string };

/**
 * The provider and model a saved vision model names: ``llm:<provider>:<model>`` as Settings saves it, the older
 * ``claude_cli:<model>`` and ``codex:<model>`` forms, or a bare name, which the backend asks the local server for.
 */
export function parseVisionModel(value: string): VisionChoice {
  const text = value.trim();
  if (!text) return { providerId: '', modelId: '' };
  const qualified = /^llm:([^:]+):(.+)$/.exec(text);
  if (qualified) return { providerId: qualified[1], modelId: text };
  const short = /^(claude|claude_cli|codex|chatgpt_codex):(.+)$/i.exec(text);
  const providerId = short
    ? (short[1].toLowerCase().startsWith('claude') ? 'claude_cli' : 'chatgpt_codex')
    : text.toLowerCase() === 'gpt-5.6-luna' ? 'chatgpt_codex' : 'lmstudio';
  return { providerId, modelId: `llm:${providerId}:${short ? short[2] : text}` };
}

function modelName(modelId: string): string {
  return modelId.replace(/^llm:[^:]+:/, '');
}

type LocalModel = { id: string; label: string; loaded: boolean };

/**
 * The models a local server says can see pictures, loaded ones first. Only LM Studio lists what it has downloaded;
 * for any other local server, or when LM Studio cannot be asked, this is empty and the model is typed.
 */
function seeingModels(payload: ProviderFacadePayload | undefined, providerId: string): LocalModel[] {
  return (payload?.models ?? [])
    .filter((model) => model.provider_id === `llm:${providerId}` && model.metadata?.source === 'lmstudio' && model.metadata?.vision === true)
    .map((model) => ({ id: model.id, label: model.label || model.id, loaded: model.metadata?.loaded === true }))
    .sort((left, right) => Number(right.loaded) - Number(left.loaded) || left.label.localeCompare(right.label));
}

/**
 * Which model looks at the shared screen or camera, chosen like the default chat model: a provider, then one of its
 * models. "Same as the chat model" leaves it to the chat's own model. LM Studio's models that can see are picked
 * from its list; a local server that does not list them takes a typed name.
 */
export function VisionModelField() {
  const { state, dispatch } = useSettingsProfileContext();
  const saved = parseVisionModel(state.draft.assistant.desktopCompanionVisionModelId);
  const [payload, setPayload] = useState<ProviderFacadePayload>();
  // A local provider picked before its model is typed; nothing is saved until a model is.
  const [pendingProvider, setPendingProvider] = useState('');
  const provider = pendingProvider || saved.providerId;

  useEffect(() => {
    let active = true;
    void omnixApiClient.listProviders().then((next) => { if (active) setPayload(next); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const listed = new Map(providerOptions(payload, 'chat').map((option) => [option.id, option.label]));
  const providers = Object.entries(VISION_PROVIDERS)
    .filter(([id]) => !payload || listed.has(id) || id === provider)
    .map(([id, label]) => ({ id, label: listed.get(id) ?? label }));
  const currentModel = pendingProvider ? '' : saved.modelId;
  const models = optionsWithCurrent(modelOptions(payload, provider), currentModel);
  const seeing = LOCAL_PROVIDERS.has(provider) ? seeingModels(payload, provider) : [];
  const seeingOptions = seeing.map((model) => ({ id: model.id, label: model.loaded ? `${model.label} (loaded)` : model.label }));
  if (seeing.length && currentModel && !seeing.some((model) => model.id === currentModel)) {
    // A saved model LM Studio has but does not say can see, or no longer has.
    const known = modelOptions(payload, provider).find((option) => option.id === currentModel);
    seeingOptions.unshift({ id: currentModel, label: known ? `${known.label} (cannot see)` : `${modelName(currentModel)} (not in LM Studio)` });
  }
  const save = (modelId: string) => dispatch({ type: 'update', path: PATH, value: modelId });

  const chooseProvider = (next: string) => {
    if (!next) {
      setPendingProvider('');
      save('');
      return;
    }
    const configured = LOCAL_PROVIDERS.has(next)
      ? state.draft.providerConfigs[next as 'lmstudio' | 'llamacpp'].model.trim()
      : '';
    // A listed model that can see, the loaded one first; else the provider's own model or the first in its list.
    const first = seeingModels(payload, next)[0]?.id
      ?? (configured ? `llm:${next}:${configured}` : modelOptions(payload, next)[0]?.id ?? '');
    if (first) {
      setPendingProvider('');
      save(first);
    } else {
      setPendingProvider(next);
    }
  };

  const typeLocalModel = (text: string) => {
    const name = text.trim();
    if (!name) {
      // No model is no vision model: the chat model looks until one is typed.
      setPendingProvider(provider);
      save('');
      return;
    }
    setPendingProvider('');
    save(`llm:${provider}:${name}`);
  };

  return (
    <>
      <SettingsField label="Vision provider" help={provider ? undefined : 'The chat model looks at the screen and camera.'}>
        <select aria-label="Vision provider" value={provider} onChange={(event) => chooseProvider(event.currentTarget.value)}>
          <option value="">Same as the chat model</option>
          {providers.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </SettingsField>
      {provider ? (
        <SettingsField
          label="Vision model"
          help={!LOCAL_PROVIDERS.has(provider)
            ? 'Pictures leave this machine: allow a remote vision provider below.'
            : seeing.length
              ? 'The models LM Studio has that can see. One not loaded is loaded when it is first asked.'
              : 'A vision model on that server, such as qwen3-vl-2b-instruct.'}
        >
          {seeing.length ? (
            <select aria-label="Vision model" value={currentModel} onChange={(event) => { setPendingProvider(''); save(event.currentTarget.value); }}>
              {currentModel ? null : <option value="">Choose a model</option>}
              {seeingOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          ) : LOCAL_PROVIDERS.has(provider) ? (
            <>
              <input
                aria-label="Vision model"
                list="vision-model-options"
                value={modelName(currentModel)}
                placeholder="Model name"
                onChange={(event) => typeLocalModel(event.currentTarget.value)}
              />
              <datalist id="vision-model-options">
                {models.map((option) => <option key={option.id} value={modelName(option.id)}>{option.label}</option>)}
              </datalist>
            </>
          ) : (
            <select aria-label="Vision model" value={currentModel} onChange={(event) => save(event.currentTarget.value)}>
              {models.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          )}
        </SettingsField>
      ) : null}
    </>
  );
}
