import { useEffect, useState, type ReactNode } from 'react';
import { api } from './api/gateway';
import type { components } from './api/generated';
import { MusicChoice } from './sceneMusic/MusicChoice';
import { ChatterSettings } from './RpgTalkSettings';
import { ChoiceRow } from './RpgSettingsRow';
import './RpgSettingsPanel.css';

type Settings = components['schemas']['RpgSettingsResponse'];
type Group = Settings['groups'][number];
type Setting = Group['settings'][number];
type Preset = Group['presets'][number];

const CUSTOM = 'custom';
/** The groups the player left open, kept in this browser. */
const OPEN_KEY = 'omnix.rpg.settingsOpenGroups';

function openGroups(): string[] | null {
  try {
    const kept: unknown = JSON.parse(window.localStorage.getItem(OPEN_KEY) ?? 'null');
    return Array.isArray(kept) ? kept.filter((id): id is string => typeof id === 'string') : null;
  } catch {
    return null;
  }
}

function keepOpenGroups(ids: string[]) {
  try {
    window.localStorage.setItem(OPEN_KEY, JSON.stringify(ids));
  } catch {
    // A browser that keeps nothing opens the first group next time.
  }
}

/** Whether choosing ``index`` would make ``setting`` easier than its saved value (refused in a hardcore campaign). */
function easier(setting: Setting, index: number): boolean {
  const saved = setting.options.findIndex((option) => option.value === setting.value);
  return setting.harder !== 0 && (index - saved) * setting.harder < 0;
}

function said(settings: Settings, changed: Record<string, string>): string {
  const rows = settings.groups.flatMap((group) => group.settings).filter((setting) => setting.key in changed);
  return rows.map((setting) => {
    const option = setting.options.find((candidate) => candidate.value === changed[setting.key]);
    return `${setting.label} ${option?.label ?? changed[setting.key]}`;
  }).join(', ');
}

/** The preset choice whose every row ``values`` holds, or Custom. */
function held(preset: Preset, values: Record<string, string>): string {
  return preset.options.find((option) => (
    Object.entries(option.settings).every(([key, value]) => values[key] === value)
  ))?.value ?? CUSTOM;
}

function presetLabel(preset: Preset, values: Record<string, string>): string {
  const choice = held(preset, values);
  return preset.options.find((option) => option.value === choice)?.label ?? 'Custom';
}

function optionLabel(setting: Setting, value: string): string {
  return setting.options.find((option) => option.value === value)?.label ?? value;
}

/** One group of settings, folded or open; its heading says what it is set to either way. */
function GroupFold({ label, now, waiting, open, onFold, children }: {
  label: string; now: string; waiting: boolean; open: boolean; onFold: (open: boolean) => void; children: ReactNode;
}) {
  return (
    <details aria-label={label} className="rpg-settings-group" open={open} onToggle={(event) => {
      if (event.target === event.currentTarget) onFold(event.currentTarget.open); // not its Advanced part's
    }}>
      <summary>
        <span className="rpg-settings-group-name">{label}</span>
        <span className="rpg-settings-group-now">{now}{waiting ? <em> Not applied yet</em> : null}</span>
      </summary>
      {children}
    </details>
  );
}

interface Status { text: string; tone: 'done' | 'error' }

/** What waits to be applied, and how the last try went; out of the way while there is neither. */
function ApplyBar({ changes, waiting, status, pending, onDiscard, onApply }: {
  changes: number; waiting: string; status: Status | null; pending: boolean; onDiscard: () => void; onApply: () => void;
}) {
  return (
    <div className="rpg-settings-actions" data-shown={changes || status ? 'true' : undefined}>
      <p className={`rpg-settings-status rpg-settings-status-${status?.tone ?? 'done'}`} role="status">{status?.text}</p>
      {changes && !status ? <p className="rpg-settings-waiting">{waiting}</p> : null}
      {changes ? (
        <div className="rpg-settings-buttons">
          <button disabled={pending} onClick={onDiscard} type="button">Discard</button>
          <button className="rpg-settings-apply" disabled={pending} onClick={onApply} type="button">
            {pending ? 'Applying…' : changes > 1 ? `Apply ${changes} changes` : 'Apply change'}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The Settings panel (docs/rpg/design/settings.md): how this campaign plays (needs, time, danger, prices, experience,
 * checks, the world's activity). A preset is one control over several settings, which its Custom opens; a tuning
 * setting waits under its group's Advanced. Each group folds, and says in its heading what it is set to. The choices
 * made here are applied together as one turn of the story, which takes no time and is undone like any other; a hardcore
 * campaign's settings only get harder.
 */
export function RpgSettingsPanel({ onApplied, sessionId }: { onApplied?: () => void; sessionId: string }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [opened, setOpened] = useState<Record<string, boolean>>({}); // the presets whose Custom was chosen
  const [unfolded, setUnfolded] = useState<string[] | null>(openGroups); // null: the first group alone
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  const load = async () => {
    const { data, error } = await api.GET('/api/rpg/sessions/{session_id}/settings', {
      params: { path: { session_id: sessionId } },
    });
    if (error || !data) throw new Error('settings_unavailable');
    setSettings(data as Settings);
  };

  useEffect(() => {
    if (!sessionId) return;
    load().catch(() => setStatus({ text: 'The settings could not be loaded.', tone: 'error' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loaded once per campaign
  }, [sessionId]);

  if (!sessionId) return <p className="rpg-settings-empty">Start a campaign to change how it plays.</p>;
  if (!settings) {
    return status
      ? <p className="rpg-settings-status rpg-settings-status-error" role="alert">{status.text}</p>
      : <p className="rpg-settings-empty">Loading the settings…</p>;
  }

  const changed = Object.fromEntries(Object.entries(draft).filter(([key, value]) => (
    settings.groups.some((group) => group.settings.some((setting) => setting.key === key && setting.value !== value))
  )));
  const changes = Object.keys(changed).length;
  const every = settings.groups.flatMap((group) => group.settings);
  const saved = Object.fromEntries(every.map((setting) => [setting.key, setting.value]));
  const usual = Object.fromEntries(every.map((setting) => [setting.key, setting.default]));
  const values = { ...saved, ...draft };
  /** What a row was before this choice, or usually is, in words; nothing when it is neither changed nor unusual. */
  const note = (now: string, was: string, usually: string) => (
    now !== was ? { note: `Was ${was}`, changed: true } : now !== usually ? { note: `Default: ${usually}` } : {}
  );
  const open = unfolded ?? settings.groups.slice(0, 1).map((group) => group.id);
  const fold = (id: string, isOpen: boolean) => {
    if (isOpen === open.includes(id)) return;
    const next = isOpen ? [...open, id] : open.filter((other) => other !== id);
    setUnfolded(next);
    keepOpenGroups(next);
  };

  const apply = async () => {
    setPending(true);
    setStatus(null);
    try {
      const { error } = await api.POST('/api/rpg/sessions/{session_id}/turn', {
        params: { path: { session_id: sessionId } },
        body: { command: `Settings: ${said(settings, changed)}.`, settings: changed },
      });
      if (error) {
        const detail = (error as { detail?: { detail?: unknown } }).detail?.detail;
        setStatus({ text: typeof detail === 'string' ? detail : 'The settings could not be changed.', tone: 'error' });
        return;
      }
      await load();
      setDraft({});
      setOpened({});
      setStatus({ text: `Settings changed: ${said(settings, changed)}.`, tone: 'done' });
      onApplied?.();
    } catch {
      setStatus({ text: 'The settings could not be changed. Try again.', tone: 'error' });
    } finally {
      setPending(false);
    }
  };

  const row = (setting: Setting) => (
    <ChoiceRow choices={setting.options.map((option, index) => ({
      value: option.value, label: option.label,
      locked: settings.hardcore && easier(setting, index) ? 'A hardcore campaign cannot make this easier.' : undefined,
    }))} description={setting.description} hint={setting.hint} id={`rpg-setting-${setting.key}`} key={setting.key}
      label={setting.label} onChoose={(value) => {
        setStatus(null);
        setDraft((current) => ({ ...current, [setting.key]: value }));
      }}
      pending={pending} value={values[setting.key]}
      {...note(optionLabel(setting, values[setting.key]), optionLabel(setting, setting.value), optionLabel(setting, setting.default))} />
  );

  const presetRows = (group: Group, preset: Preset) => {
    const choice = held(preset, values);
    const custom = choice === CUSTOM || opened[preset.key];
    return (
      <div className="rpg-settings-preset" key={preset.key}>
        <ChoiceRow choices={[
          ...preset.options.map((option) => ({ value: option.value, label: option.label, locked: option.refused })),
          { value: CUSTOM, label: 'Custom' },
        ]} description={preset.description} id={`rpg-preset-${preset.key}`} label={preset.label}
          onChoose={(value) => {
            setStatus(null);
            const chosen = preset.options.find((option) => option.value === value);
            setOpened((current) => ({ ...current, [preset.key]: !chosen }));
            if (chosen) setDraft((current) => ({ ...current, ...chosen.settings }));
          }} pending={pending} value={custom ? CUSTOM : choice}
          {...note(presetLabel(preset, values), presetLabel(preset, saved), presetLabel(preset, usual))} />
        {custom ? (
          <div className="rpg-settings-custom" role="group" aria-label={`${preset.label}: each setting`}>
            {group.settings.filter((setting) => preset.rows.includes(setting.key)).map(row)}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <section className="rpg-settings" aria-label="Settings">
      <MusicChoice />
      <p className="rpg-settings-intro">
        How this campaign plays. Changes apply from your next turn and appear in the story; Undo takes them back.
      </p>
      {settings.hardcore ? (
        <p className="rpg-settings-note">This is a hardcore campaign: its settings can only get harder.</p>
      ) : null}
      {settings.groups.map((group) => {
        const inPreset = new Set(group.presets.flatMap((preset) => preset.rows));
        const shown = group.settings.filter((setting) => (
          !inPreset.has(setting.key) && !(setting.while_on && values[setting.while_on] === 'off')
        ));
        const advanced = shown.filter((setting) => setting.advanced);
        const controls = [
          ...group.presets.map((preset) => ({
            label: preset.label, now: presetLabel(preset, values), usually: presetLabel(preset, usual),
          })),
          ...shown.map((setting) => ({
            label: setting.label, now: optionLabel(setting, values[setting.key]), usually: optionLabel(setting, setting.default),
          })),
        ];
        const unusual = controls.filter((control) => control.now !== control.usually);
        const alone = group.presets.length + group.settings.filter((setting) => !inPreset.has(setting.key)).length === 1;
        const now = alone ? controls[0].now
          : unusual.map((control) => `${control.label}: ${control.now}`).join(', ') || 'All default';
        return (
          <GroupFold key={group.id} label={group.label} now={now} onFold={(isOpen) => fold(group.id, isOpen)}
            open={open.includes(group.id)} waiting={group.settings.some((setting) => setting.key in changed)}>
            {group.id === 'talk' ? <ChatterSettings sessionId={sessionId} /> : null}
            {group.presets.map((preset) => presetRows(group, preset))}
            {shown.filter((setting) => !setting.advanced).map(row)}
            {advanced.length ? (
              <details className="rpg-settings-advanced">
                <summary>Advanced</summary>
                {advanced.map(row)}
              </details>
            ) : null}
          </GroupFold>
        );
      })}
      <ApplyBar changes={changes} onApply={() => void apply()}
        onDiscard={() => { setDraft({}); setOpened({}); setStatus(null); }} pending={pending} status={status}
        waiting={said(settings, changed)} />
    </section>
  );
}
