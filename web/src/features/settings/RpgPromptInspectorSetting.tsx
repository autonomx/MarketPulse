import { useEffect, useState } from 'react';
import { api } from './api/gateway';
import { SettingsSection } from './SettingsPrimitives';

/**
 * The RPG prompt inspector's switch, for the workspace's operator alone (docs/rpg/design/
 * takes-inspector-pacing-settings.md, 2.2). It is not one of the profile's settings: it takes effect at once, is
 * audited, and is offered to no one else.
 */
export function RpgPromptInspectorSetting() {
  const [state, setState] = useState<{ enabled: boolean; operator: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let live = true;
    api.GET('/api/rpg/prompt-inspector').then(({ data }) => {
      if (live && data) setState({ enabled: data.enabled, operator: data.operator });
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  if (!state?.operator) return null;

  const change = async (enabled: boolean) => {
    setPending(true);
    setFailed(false);
    try {
      const { data } = await api.PUT('/api/rpg/prompt-inspector', { body: { enabled } });
      if (data) setState({ enabled: data.enabled, operator: data.operator });
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <SettingsSection title="Prompt inspector" scope="module"
      description="Keeps what each RPG model call was sent and answered, for the last 30 turns of a campaign and at most 7 days. It shows secrets of the story the player has not met, so leave it off for ordinary play.">
      <label>
        <input type="checkbox" checked={state.enabled} disabled={pending} onChange={(event) => void change(event.currentTarget.checked)} />
        Record the RPG's prompts (More → Prompts in a campaign)
      </label>
      {failed ? <p role="alert">The switch could not be changed. Try again.</p> : null}
    </SettingsSection>
  );
}
