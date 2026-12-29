import type { AssistantWorkspaceRuntimeConfig } from '../workspace';
import { AssistantToolSettingsPanel } from './AssistantToolSettingsPanel';
import { CharacterManagementPanel } from './CharacterManagementPanel';
import { VoiceSessionEvaluationPanel } from './VoiceSessionEvaluationPanel';
import { MemoryManagementPanel } from './MemoryManagementPanel';
import type { SystemAssistantSettingsProps } from './SystemAssistantPanel';
import { AssistantSettings, AssistantView, VoiceProfileAsset, chatCapableProviders, voiceLabelForId } from './chatbotWorkspaceModel';

/** The non-chat views of the assistant workspace: voice, tools, characters (System Assistant settings included) and memory. */
export function AssistantWorkspaceView({ activeView, assistantSettings, selectedSessionId, selectedSessionRichReplies, chatProviders, enabledToolCount, initialToolConnectionMessage, initialToolId, modelLabel, onResetAssistantSettings, onSessionResolved, onShowTools, onStartLiveCall, onUpdateAssistantSettings, providerLabel, runtimeConfig, settingsStatus, speechInputLabel, toolExecutionRows, ttsOutputLabel, voiceProfiles, voiceProfilesLoading }: { activeView: Exclude<AssistantView, 'chats' | 'live'>; assistantSettings: AssistantSettings; selectedSessionId: string | null; selectedSessionRichReplies?: 'on' | 'off' | null; chatProviders: ReturnType<typeof chatCapableProviders>; enabledToolCount: number; initialToolConnectionMessage: string | null; initialToolId: string | null; modelLabel: string; onResetAssistantSettings: () => void; onSessionResolved: (sessionId: string) => void; onShowTools: () => void; onStartLiveCall: () => void | Promise<void>; onUpdateAssistantSettings: (settings: AssistantSettings) => void; providerLabel: string; runtimeConfig: AssistantWorkspaceRuntimeConfig; settingsStatus: string | null; speechInputLabel: string; toolExecutionRows: number; ttsOutputLabel: string; voiceProfiles: VoiceProfileAsset[]; voiceProfilesLoading: boolean }) {
  if (activeView === 'voice') return <section className="assistant-view-panel" aria-label="Voice Sessions view"><p className="eyebrow">Omnix Assistant</p><h2>Voice Sessions</h2><p>Use browser speech-to-text or the configured STT service to draft messages, then play assistant replies through the TTS service or local Voice Studio jobs.</p><div className="platform-grid"><article><h3>Live call</h3><p>Input: {speechInputLabel}. Output: {ttsOutputLabel}.</p><button type="button" onClick={() => void onStartLiveCall()}>Start Call</button></article><article><h3>Response playback</h3><p>{assistantSettings.voiceId ? `Active cloned voice: ${voiceLabelForId(assistantSettings.voiceId, voiceProfiles) || assistantSettings.voiceId}` : runtimeConfig.ttsVoice ? `Configured voice: ${runtimeConfig.ttsVoice}` : 'Chatbot will synthesize assistant replies with the default configured voice.'}</p></article></div><VoiceSessionEvaluationPanel /></section>;
  if (activeView === 'tools') return <AssistantToolSettingsPanel enabledToolCount={enabledToolCount} initialConnectionMessage={initialToolConnectionMessage} initialToolId={initialToolId} toolExecutionRows={toolExecutionRows} onShowExecutionPanel={onShowTools} />;
  if (activeView === 'characters') {
    const systemAssistant: SystemAssistantSettingsProps = {
      settings: assistantSettings, status: settingsStatus, onUpdate: onUpdateAssistantSettings, onReset: onResetAssistantSettings,
      sessionId: selectedSessionId, sessionRichReplies: selectedSessionRichReplies, runtimeConfig, voiceProfiles, voiceProfilesLoading,
      ttsOutputLabel, speechInputLabel, providerLabel, modelLabel, chatProviderCount: chatProviders.length,
    };
    return <section className="assistant-view-panel" aria-label="Characters view"><header><p className="eyebrow">Omnix Assistant</p><h2>Characters</h2><p>Set up the System Assistant and your characters: personality, voice, live avatar and memory.</p></header><CharacterManagementPanel sessionId={selectedSessionId} onSessionResolved={onSessionResolved} assistantSettings={systemAssistant} /></section>;
  }
  return <MemoryManagementPanel sessionId={selectedSessionId} />;
}
