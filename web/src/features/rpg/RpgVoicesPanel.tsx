import { useCallback, useEffect, useState } from 'react';
import { api } from './api/gateway';
import type { components } from './api/generated';
import { speakResponse } from './rpgVoices';
import { RpgAutoplaySwitch, RpgSpeakButton } from './RpgSpeakButton';
import { GENERATING, RpgVoiceDesigns, type VoiceDesign } from './RpgVoiceDesigns';
import './RpgVoicesPanel.css';

type Cast = components['schemas']['RpgVoiceCastResponse'];
type CastRow = Cast['cast'][number];
type Status = { text: string; tone: 'done' | 'error' };

const REFRESH_MS = 5000;

/**
 * The Voices panel (evolution roadmap EV-13): the narrator and everyone who has spoken, each with their voice, a
 * preview and a choice of any voice offered (the library for one who may clone voices, as a story's writer has); and
 * whether new lines are read by themselves. Only the castable voices are ever given to someone automatically. One who
 * may make voices can generate a voice of their own for anyone, kept for the world (designed-voices.md).
 */
export function RpgVoicesPanel({ sessionId }: { sessionId: string }) {
  const [cast, setCast] = useState<Cast | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());

  const load = useCallback(async () => {
    const { data } = await api.GET('/api/rpg/sessions/{session_id}/voices', { params: { path: { session_id: sessionId } } });
    if (data) setCast(data as Cast);
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    load().catch(() => setStatus({ text: 'The voices could not be loaded.', tone: 'error' }));
  }, [sessionId, load]);

  // While voices are being generated, the panel looks again now and then, so each shows once it is ready.
  const generating = (cast?.designs?.designs ?? []).some((row) => GENERATING.has(row.status));
  useEffect(() => {
    if (!generating) return undefined;
    const timer = window.setInterval(() => void load().catch(() => undefined), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [generating, load]);

  const busyWith = async (key: string, request: () => Promise<{ data?: unknown; error?: unknown }>,
    done: string, failed: string, lost = failed) => {
    setSaving((current) => new Set(current).add(key));
    try {
      const { data, error } = await request();
      if (error || !data) {
        setStatus({ text: failed, tone: 'error' });
        return;
      }
      setCast(data as Cast);
      setStatus({ text: done, tone: 'done' });
    } catch {
      setStatus({ text: `${lost} Try again.`, tone: 'error' });
    } finally {
      setSaving((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  };

  const choose = (speakerId: string, name: string, voiceId: string) => busyWith(speakerId,
    () => api.PUT('/api/rpg/sessions/{session_id}/voices/{speaker_id}', {
      params: { path: { session_id: sessionId, speaker_id: speakerId } }, body: { voice_id: voiceId },
    }), `${name}'s voice chosen.`, 'That voice cannot be chosen.', 'The voice could not be saved.');

  const generate = (speakerIds: string[] | null, who: string, directions?: string) => busyWith(speakerIds?.[0] ?? '*',
    () => api.POST('/api/rpg/sessions/{session_id}/voice-designs', {
      params: { path: { session_id: sessionId } },
      body: directions === undefined ? { speaker_ids: speakerIds } : { speaker_ids: speakerIds, directions },
    }), `Generating ${who}. It is kept for this world, and heard here once it is ready.`,
    directions ? 'Those directions cannot be used: they may not name anyone or ask to sound like someone.'
      : 'The voices could not be asked for.');

  const goBack = (speakerId: string, name: string) => busyWith(speakerId,
    () => api.POST('/api/rpg/sessions/{session_id}/voice-designs/previous', {
      params: { path: { session_id: sessionId } }, body: { speaker_id: speakerId },
    }), `${name} has their previous voice again.`, 'There is no previous voice to go back to.');

  const setAutomatic = (automatic: boolean) => busyWith('automatic',
    () => api.PUT('/api/rpg/sessions/{session_id}/voice-designs/automatic', {
      params: { path: { session_id: sessionId } }, body: { automatic },
    }), automatic ? 'People get a voice of their own as you meet them.' : 'Voices are no longer generated as you meet people.',
    'The setting could not be saved.');

  if (!sessionId) return <p className="rpg-voices-empty">Start a campaign to hear its voices.</p>;
  const voices = cast?.voices ?? [];
  const rows = cast?.cast ?? [];
  const designs = cast?.designs;
  const mayDesign = Boolean(designs?.available && designs.may_design);
  const designOf = new Map((designs?.designs ?? []).map((row) => [row.speaker_id, row]));
  // Parts given a voice automatically that share one (a part with no voice yet shares nothing).
  const given = rows.filter((row) => row.chosen_by !== 'player' && voices.some((voice) => voice.voice_id === row.voice_id));
  const sharing = given.length > new Set(given.map((row) => row.voice_id)).size;
  return (
    <section className="rpg-voices" aria-label="Voices">
      <div className="rpg-voices-reading">
        <div>
          <strong>Read the story aloud</strong>
          <span>Each new line in its speaker&apos;s voice, as it arrives.</span>
        </div>
        <RpgAutoplaySwitch />
      </div>
      {designs ? (
        <RpgVoiceDesigns busy={saving.has('*')} designs={designs} onAutomatic={(on) => void setAutomatic(on)}
          onGenerateAll={() => void generate(null, 'voices for everyone here')} />
      ) : null}
      <p className="rpg-voices-intro">
        Everyone who has spoken in this campaign, and the voice they speak in. Pick another voice to change it.
      </p>
      {sharing ? (
        <p className="rpg-voices-note">
          Only {voices.filter((voice) => voice.castable).length} voices are given out automatically, so some parts
          share one. Choose a voice to tell them apart{mayDesign ? ', or generate one of their own' : ''}.
        </p>
      ) : null}
      {status ? <p className={`rpg-voices-status rpg-voices-status-${status.tone}`} role="status">{status.text}</p> : null}
      {cast || status ? null : <p className="rpg-voices-empty">Loading the cast…</p>}
      <ul className="rpg-voices-cast">
        {rows.map((row) => (
          <CastMember key={row.speaker_id} design={designOf.get(row.speaker_id)} mayDesign={mayDesign}
            onChoose={(voiceId) => void choose(row.speaker_id, row.name, voiceId)}
            onGenerate={(directions) => void generate([row.speaker_id], `${row.name.replace(/^The\s+/, 'the ')}'s voice`, directions)}
            onGoBack={() => void goBack(row.speaker_id, row.name)}
            row={row} saving={saving.has(row.speaker_id)} sessionId={sessionId} voices={voices} />
        ))}
      </ul>
    </section>
  );
}

const TAGS = {
  auto: { label: 'Matched to the part', tone: 'auto' },
  none: { label: 'Not cast', tone: 'none' },
  player: { label: 'Your choice', tone: 'player' },
  world: { label: 'Their own voice', tone: 'world' },
} as const;

function CastMember({ design, mayDesign, onChoose, onGenerate, onGoBack, row, saving, sessionId, voices }: {
  design: VoiceDesign | undefined; mayDesign: boolean; onChoose: (voiceId: string) => void;
  onGenerate: (directions?: string) => void; onGoBack: () => void;
  row: CastRow; saving: boolean; sessionId: string; voices: Cast['voices'];
}) {
  const [steering, setSteering] = useState(false);
  const known = voices.some((voice) => voice.voice_id === row.voice_id);
  const tag = TAGS[!known ? 'none' : row.chosen_by === 'player' ? 'player' : row.chosen_by === 'world' ? 'world' : 'auto'];
  const id = `rpg-voice-${row.speaker_id}`;
  const preview = `voice-preview:${row.speaker_id}`;
  const generating = Boolean(design && GENERATING.has(design.status));
  return (
    <li aria-busy={saving || generating} className="rpg-voices-member"
      data-narrator={row.speaker_id === 'narrator' ? 'true' : undefined}>
      <span aria-hidden="true" className="rpg-voices-badge">{row.name.replace(/^The\s+/i, '').charAt(0).toUpperCase()}</span>
      <div className="rpg-voices-who">
        <label htmlFor={id}>{row.name}</label>
        <span className={`rpg-voices-tag rpg-voices-tag-${generating ? 'generating' : tag.tone}`}>
          {saving ? 'Saving…' : generating ? 'Generating a voice…' : tag.label}
        </span>
      </div>
      <div className="rpg-voices-choice">
        <select id={id} value={known ? row.voice_id : ''} onChange={(event) => onChoose(event.currentTarget.value)}>
          {known ? null : <option disabled value="">Choose a voice</option>}
          <VoiceOptions label="Cast automatically" voices={voices.filter((voice) => voice.castable)} />
          <VoiceOptions label="Your library" voices={voices.filter((voice) => !voice.castable)} />
        </select>
        <RpgSpeakButton lineKey={preview} speaker={row.name} what="voice"
          onPlay={() => void speakResponse(sessionId, [{ speakerId: row.speaker_id, text: `This is the voice of ${row.name}.` }],
            [preview])} />
        {mayDesign ? (
          <button aria-expanded={design?.has_voice ? steering : undefined}
            aria-label={`${design?.has_voice ? 'Generate again' : 'Generate'} a voice for ${row.name}`}
            className="rpg-voices-generate" disabled={saving || generating} type="button"
            onClick={() => (design?.has_voice ? setSteering(!steering) : onGenerate())}>
            {design?.has_voice ? 'Generate again' : 'Generate voice'}
          </button>
        ) : null}
      </div>
      {mayDesign && steering && design?.has_voice ? (
        <form className="rpg-voices-again" onSubmit={(event) => {
          event.preventDefault();
          const text = new FormData(event.currentTarget).get('directions');
          setSteering(false);
          onGenerate(typeof text === 'string' ? text.trim() : '');
        }}>
          <input aria-label={`What should change in ${row.name}'s voice?`} defaultValue={design.directions}
            maxLength={300} name="directions" placeholder="What should change? (optional) e.g. older, rougher, slower" />
          <button disabled={saving || generating} type="submit">Generate</button>
          <button onClick={() => setSteering(false)} type="button">Cancel</button>
        </form>
      ) : null}
      <DesignNote design={design} />
      {mayDesign && design?.can_go_back && !generating ? (
        <button aria-label={`Use ${row.name}'s previous voice`} className="rpg-voices-previous" disabled={saving}
          onClick={onGoBack} type="button">
          Use the previous voice
        </button>
      ) : null}
    </li>
  );
}

/** What was generated for the person: the line their voice is cast by, or why it could not be made. */
function DesignNote({ design }: { design: VoiceDesign | undefined }) {
  if (!design) return null;
  if (design.status === 'failed') {
    return <p className="rpg-voices-design rpg-voices-design-failed">Could not generate a voice: {design.error}</p>;
  }
  if (design.status !== 'ready' || !design.description) return null;
  return (
    <p className="rpg-voices-design">
      Their own voice: {design.description}{design.inferred ? ' (age or gender guessed from who they are)' : ''}
    </p>
  );
}

function VoiceOptions({ label, voices }: { label: string; voices: Cast['voices'] }) {
  if (!voices.length) return null;
  return (
    <optgroup label={label}>
      {voices.map((voice) => (
        <option key={voice.voice_id} value={voice.voice_id}>{voice.name}{voice.description ? ` — ${voice.description}` : ''}</option>
      ))}
    </optgroup>
  );
}
