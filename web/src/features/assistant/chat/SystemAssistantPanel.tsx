import { useState, type ReactNode } from 'react';
import type { CodingApprovalPolicy } from '../../../api/client';
import type { AssistantWorkspaceRuntimeConfig } from '../workspace';
import { AssistantAvatarPanel } from './AssistantAvatarPanel';
import { CharacterMemoryPanel, SYSTEM_ASSISTANT_MEMORY_OWNER } from './CharacterMemoryPanel';
import { OwnerAbilitiesPanel } from './OwnerAbilitiesPanel';
import { RichRepliesSetting } from './generative-ui/RichRepliesSetting';
import {
  clampLiveVoiceSensitivity,
  codingApprovalOptions,
  personalityOptions,
  voiceProfileId,
  voiceProfileLabel,
  type AssistantSettings,
  type AssistantSettingsSection,
  type PersonalityId,
  type VoiceProfileAsset,
} from './chatbotWorkspaceModel';

/** The System Assistant's settings and what the workspace knows about its runtime. */
export type SystemAssistantSettingsProps = {
  settings: AssistantSettings;
  status: string | null;
  onUpdate: (settings: AssistantSettings) => void;
  onReset: () => void;
  sessionId: string | null;
  sessionRichReplies?: 'on' | 'off' | null;
  runtimeConfig: AssistantWorkspaceRuntimeConfig;
  voiceProfiles: VoiceProfileAsset[];
  voiceProfilesLoading: boolean;
  ttsOutputLabel: string;
  speechInputLabel: string;
  providerLabel: string;
  modelLabel: string;
  chatProviderCount: number;
};

const SETTINGS_SECTIONS: [AssistantSettingsSection, string][] = [
  ['personality', 'Personality'], ['voice', 'Voice'], ['avatar', 'Live avatar'],
  ['memory', 'Memory'], ['agents', 'Agents & replies'], ['system', 'System'],
];
// Without the workspace's settings (the panel on its own) only the identity's own sections show.
const IDENTITY_SECTIONS = new Set<AssistantSettingsSection>(['avatar', 'memory']);

/** The System Assistant, set up in one place: personality, voice, avatar, memory, agent permissions and runtime. */
export function SystemAssistantPanel({ active, initialSection, settings, onOpenSection }: {
  active: boolean;
  initialSection?: AssistantSettingsSection;
  settings?: SystemAssistantSettingsProps;
  onOpenSection?: (section: AssistantSettingsSection) => void;
}) {
  const sections = settings ? SETTINGS_SECTIONS : SETTINGS_SECTIONS.filter(([section]) => IDENTITY_SECTIONS.has(section));
  const [activeSection, setActiveSection] = useState<AssistantSettingsSection>(() => (
    sections.find(([section]) => section === initialSection)?.[0] ?? sections[0][0]
  ));
  function open(section: AssistantSettingsSection): void {
    setActiveSection(section);
    onOpenSection?.(section);
  }
  return (
    <div className="system-assistant-panel">
      <div className="character-section-tabs" role="tablist" aria-label="System Assistant sections">
        {sections.map(([section, label]) => <button
          key={section}
          type="button"
          role="tab"
          id={`assistant-tab-${section}`}
          aria-controls={`assistant-section-${section}`}
          aria-selected={activeSection === section}
          className={activeSection === section ? 'is-active' : undefined}
          onClick={() => open(section)}
        >{label}</button>)}
      </div>
      {settings?.status ? <p className="character-management-status" role="status">{settings.status}</p> : null}
      <AssistantSectionPanel section="avatar" activeSection={activeSection}>
        <div className="character-dashboard-grid"><AssistantAvatarPanel /></div>
      </AssistantSectionPanel>
      <AssistantSectionPanel section="memory" activeSection={activeSection}>
        {active && activeSection === 'memory' ? (
          <div className="character-dashboard-grid">
            <OwnerAbilitiesPanel ownerId={SYSTEM_ASSISTANT_MEMORY_OWNER} ownerName="System Assistant" />
            <CharacterMemoryPanel ownerId={SYSTEM_ASSISTANT_MEMORY_OWNER} ownerName="System Assistant" />
          </div>
        ) : null}
      </AssistantSectionPanel>
      {settings ? <AssistantSettingsSections settings={settings} activeSection={activeSection} /> : null}
    </div>
  );
}

function AssistantSettingsSections({ settings, activeSection }: {
  settings: SystemAssistantSettingsProps;
  activeSection: AssistantSettingsSection;
}) {
  const { settings: values, onUpdate, runtimeConfig, voiceProfiles } = settings;
  const update = (patch: Partial<AssistantSettings>): void => onUpdate({ ...values, ...patch });
  return (
    <>
      <AssistantSectionPanel section="personality" activeSection={activeSection}>
        <SettingsGroup title="Personality" note="The personality is sent as the system prompt when a new chat starts.">
          <div>
            <label htmlFor="assistant-personality">Personality</label>
            <select id="assistant-personality" aria-label="Personality" value={values.personalityId} onChange={(event) => update({ personalityId: event.currentTarget.value as PersonalityId })}>
              {personalityOptions.map((personality) => <option key={personality.id} value={personality.id}>{personality.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="assistant-custom-personality">Custom personality</label>
            <textarea
              id="assistant-custom-personality"
              aria-label="Custom personality"
              rows={4}
              value={values.customPersonality}
              disabled={values.personalityId !== 'custom'}
              placeholder="Describe how the assistant should behave, speak, and prioritize responses."
              onChange={(event) => update({ customPersonality: event.currentTarget.value })}
            />
            <small>{values.personalityId === 'custom' ? 'Used in place of a preset.' : 'Choose “Custom” above to write your own.'}</small>
          </div>
        </SettingsGroup>
      </AssistantSectionPanel>

      <AssistantSectionPanel section="voice" activeSection={activeSection}>
        <SettingsGroup title="Voice" note="The voice speaks chat replies and Live Chat calls.">
          <div>
            <label htmlFor="assistant-voice">Cloned voice</label>
            <select id="assistant-voice" aria-label="Cloned voice" value={values.voiceId} onChange={(event) => update({ voiceId: event.currentTarget.value })}>
              <option value="">{runtimeConfig.ttsVoice ? `Default configured voice (${runtimeConfig.ttsVoice})` : 'Default voice'}</option>
              {voiceProfiles.map((asset) => <option key={asset.id} value={voiceProfileId(asset)}>{voiceProfileLabel(asset)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="assistant-live-sensitivity">Live mic sensitivity</label>
            <input
              id="assistant-live-sensitivity"
              aria-label="Live mic sensitivity"
              type="range"
              min="1"
              max="100"
              step="1"
              value={values.liveVoiceSensitivity}
              onChange={(event) => update({ liveVoiceSensitivity: clampLiveVoiceSensitivity(event.currentTarget.value) })}
            />
            <strong>{values.liveVoiceSensitivity}%</strong>
          </div>
          <div><span>Voice profiles</span><strong>{settings.voiceProfilesLoading ? 'Loading cloned voices…' : voiceProfiles.length ? `${voiceProfiles.length} cloned voices available` : 'No cloned voices indexed'}</strong></div>
          <div><span>TTS output</span><strong>{settings.ttsOutputLabel}</strong></div>
          <div><span>Speech input</span><strong>{settings.speechInputLabel}</strong></div>
        </SettingsGroup>
      </AssistantSectionPanel>

      <AssistantSectionPanel section="agents" activeSection={activeSection}>
        <SettingsGroup title="Agents & replies" note="Permissions apply to new coding Agent runs; runs already going keep their policy.">
          <div>
            <label htmlFor="coding-approval-policy">Coding agent permissions</label>
            <select id="coding-approval-policy" aria-label="Coding agent permissions" value={values.codingApprovalPolicy} onChange={(event) => update({ codingApprovalPolicy: event.currentTarget.value as CodingApprovalPolicy })}>
              {codingApprovalOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <small>{codingApprovalOptions.find((option) => option.value === values.codingApprovalPolicy)?.description}</small>
          </div>
          <RichRepliesSetting sessionId={settings.sessionId} value={settings.sessionRichReplies} />
        </SettingsGroup>
      </AssistantSectionPanel>

      <AssistantSectionPanel section="system" activeSection={activeSection}>
        <SettingsGroup title="System" note="What this workspace runs on. Provider and model are chosen per message in the composer.">
          <div><span>Provider</span><strong>{settings.providerLabel}</strong></div>
          <div><span>Model</span><strong>{settings.modelLabel}</strong></div>
          <div><span>Available chat providers</span><strong>{settings.chatProviderCount}</strong></div>
          <div><span>Event storage</span><strong>{runtimeConfig.features.persistedEvents ? runtimeConfig.eventStorageKey : 'In-memory only'}</strong></div>
          <div><span>Live assistant</span><strong>{runtimeConfig.features.liveAssistant ? 'Enabled' : 'Disabled'}</strong></div>
          <div><span>Tool execution</span><strong>{runtimeConfig.features.toolExecution ? 'Enabled' : 'Disabled'}</strong></div>
        </SettingsGroup>
        <div className="assistant-settings-actions">
          <button type="button" onClick={settings.onReset}>Reset assistant settings</button>
          <small>Restores personality, voice, mic sensitivity and permissions to their defaults.</small>
        </div>
      </AssistantSectionPanel>
    </>
  );
}

function SettingsGroup({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="character-dashboard-section system-assistant-settings">
      <header className="character-section-heading"><div><h4>{title}</h4></div></header>
      <div className="assistant-settings-list">{children}</div>
      <p className="character-section-note">{note}</p>
    </section>
  );
}

/** One tab's content. It stays mounted while hidden, like a character's: a chosen avatar file outlives a tab switch. */
function AssistantSectionPanel({ section, activeSection, children }: {
  section: AssistantSettingsSection;
  activeSection: AssistantSettingsSection;
  children: ReactNode;
}) {
  return <div
    role="tabpanel"
    className="character-section-panel"
    id={`assistant-section-${section}`}
    aria-labelledby={`assistant-tab-${section}`}
    hidden={activeSection !== section}
  >{children}</div>;
}
