import { useEffect, useState } from 'react';
import { omnixApiClient, type ProviderFacadePayload } from '../../api/client';
import { EngineAbout } from '../music';
import { optionsWithCurrent, providerOptions } from './providerOptions';
import { SettingsField, SettingsSection } from './SettingsPrimitives';
import { useSettingsProfileContext } from './SettingsProfileContext';

/** What a new song and an export start with, who drafts lyrics, and when to warn about the space music uses. */
export function MusicSettingsSection() {
  const { state, dispatch } = useSettingsProfileContext();
  const value = state.draft.music;
  const [providers, setProviders] = useState<ProviderFacadePayload>();
  useEffect(() => {
    let left = false;
    omnixApiClient.listProviders().then((payload) => { if (!left) setProviders(payload); }, () => undefined);
    return () => { left = true; };
  }, []);
  const set = (key: keyof typeof value, next: string | number) => dispatch({ type: 'update', path: `music.${key}`, value: next });
  return (
    <SettingsSection title="Music" scope="module" description="What the Music Studio starts with.">
      <div className="settings-form-grid">
        <SettingsField label="Language of new songs" help="A language code, such as en or de.">
          <input value={value.language} maxLength={8} onChange={(event) => set('language', event.currentTarget.value.trim().toLowerCase())} />
        </SettingsField>
        <SettingsField label="Lyrics written by" help="The chat model that drafts a style and lyrics when you ask for them.">
          <select value={value.writer} onChange={(event) => set('writer', event.currentTarget.value)}>
            <option value="">The chat’s own model</option>
            {optionsWithCurrent(providerOptions(providers, 'chat'), value.writer).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </SettingsField>
        <SettingsField label="Export format">
          <select value={value.export_format} onChange={(event) => set('export_format', event.currentTarget.value)}>
            <option value="wav">WAV</option><option value="flac">FLAC</option><option value="mp3">MP3</option>
          </select>
        </SettingsField>
        <SettingsField label="Export loudness">
          <select value={value.export_loudness} onChange={(event) => set('export_loudness', event.currentTarget.value)}>
            <option value="none">As it is</option><option value="streaming">Streaming services</option><option value="podcast">Podcasts</option><option value="broadcast">Broadcast</option>
          </select>
        </SettingsField>
        <SettingsField label="Warn when music uses more than (GB)">
          <input type="number" min="1" value={value.warn_at_gigabytes} onChange={(event) => set('warn_at_gigabytes', Math.max(1, Math.round(Number(event.currentTarget.value) || 1)))} />
        </SettingsField>
      </div>
      <EngineAbout />
    </SettingsSection>
  );
}
