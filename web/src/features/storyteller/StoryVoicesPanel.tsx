/**
 * The story's voices (ST-4.2, ST-4.3): the narrator and each character with the voice they are read in, cast
 * from their description on the server. The writer may choose any voice in the library for anyone, and the choice
 * is kept with the project; only the castable voices are ever given to a part automatically.
 *
 * Voices of their own (docs/rpg/design/designed-voices.md): a writer who may make voices can have one generated for a
 * character, or for everyone, from who they are; it is kept for the story and heard unless the writer picks another.
 * With the automatic setting on (the default), each character who joins the cast gets one.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  storyApiClient,
  type StoryCastVoice,
  type StoryProject,
  type StoryVoiceCast,
  type StoryVoiceDesign,
  type StoryVoiceDesigns,
  type StoryVoiceOption,
} from './api/storyClient';

const voicesKey = (project: StoryProject) => ['story', 'voices', project.id, project.characters.map((character) => character.id).join(',')];

/** The statuses of a voice still being generated (described by the model, then made by the design engine). */
const GENERATING: ReadonlySet<string> = new Set(['queued', 'describing', 'described', 'designing']);
/** How often the panel looks again while a voice is being generated. */
const REFRESH_MS = 5000;

type DesignAsk = { target: StoryProject; speakerIds: string[] | null; directions?: string };

export function StoryVoicesPanel({ project }: { project: StoryProject | null }) {
  const queryClient = useQueryClient();
  const castQuery = useQuery({
    enabled: Boolean(project),
    queryKey: project ? voicesKey(project) : ['story', 'voices', 'none'],
    queryFn: () => storyApiClient.voiceCast(project?.id ?? ''),
    refetchInterval: (query) => ((query.state.data?.designs?.designs ?? []).some((row) => GENERATING.has(row.status)) ? REFRESH_MS : false),
  });
  const choose = useMutation({
    // The choice carries its own project, so a reply that lands after another story opened updates the right cast.
    mutationFn: ({ target, speakerId, voiceId }: { target: StoryProject; speakerId: string; voiceId: string }) =>
      storyApiClient.chooseVoice(target.id, speakerId, voiceId),
    onSuccess: (cast, { target }) => queryClient.setQueryData(voicesKey(target), cast),
  });
  const generate = useMutation({
    mutationFn: ({ target, speakerIds, directions }: DesignAsk) => storyApiClient.designVoices(target.id, speakerIds, directions),
    onSuccess: (cast, { target }) => queryClient.setQueryData(voicesKey(target), cast),
  });
  const goBack = useMutation({
    mutationFn: ({ target, speakerId }: { target: StoryProject; speakerId: string }) =>
      storyApiClient.previousVoice(target.id, speakerId),
    onSuccess: (cast, { target }) => queryClient.setQueryData(voicesKey(target), cast),
  });
  const automatic = useMutation({
    mutationFn: ({ target, value }: { target: StoryProject; value: boolean }) =>
      storyApiClient.setVoiceDesignsAutomatic(target.id, value),
    onSuccess: (cast, { target }) => queryClient.setQueryData(voicesKey(target), cast),
  });
  const cast = castQuery.data;
  const designs = cast?.designs;
  const mayDesign = Boolean(designs?.available && designs.may_design);
  const designFor = new Map((designs?.designs ?? []).map((row) => [row.speaker_id, row]));
  const busy = choose.isPending || generate.isPending || automatic.isPending || goBack.isPending;

  return (
    <section className="storyteller-cast-panel" aria-label="Story voices">
      <div className="storyteller-cast-heading">
        <div><p className="eyebrow">Voices</p><h3>Who reads each part</h3></div>
      </div>
      {!project ? <p>Open a story to choose its voices.</p> : null}
      {project && castQuery.isError ? <p role="status">The voices could not be loaded.</p> : null}
      {project && designs && mayDesign ? (
        <VoiceDesignsBar
          busy={busy}
          designs={designs}
          onAutomatic={(value) => automatic.mutate({ target: project, value })}
          onGenerateAll={() => generate.mutate({ target: project, speakerIds: null })}
        />
      ) : null}
      {cast && !cast.voices.length ? <p>No cloned voices yet: add one in Voice to give the cast their own voices.</p> : null}
      {cast?.voices.length ? (
        <div className="storyteller-voice-cast-table">
          {cast.cast.map((row) => (
            <CastRow
              busy={busy}
              cast={cast}
              design={designFor.get(row.speaker_id)}
              key={row.speaker_id}
              mayDesign={mayDesign}
              onChoose={(voiceId) => project && choose.mutate({ target: project, speakerId: row.speaker_id, voiceId })}
              onGenerate={(directions) => project && generate.mutate({ target: project, speakerIds: [row.speaker_id], directions })}
              onGoBack={() => project && goBack.mutate({ target: project, speakerId: row.speaker_id })}
              row={row}
            />
          ))}
        </div>
      ) : null}
      {choose.isError && choose.variables?.target.id === project?.id ? <p role="status">That voice could not be chosen.</p> : null}
      {generate.isError && generate.variables?.target.id === project?.id ? (
        <p role="status">
          {generate.variables?.directions
            ? 'Those directions cannot be used: they may not name anyone or ask to sound like someone.'
            : 'The voices could not be asked for.'}
        </p>
      ) : null}
      {goBack.isError && goBack.variables?.target.id === project?.id ? <p role="status">There is no previous voice to go back to.</p> : null}
      {automatic.isError && automatic.variables?.target.id === project?.id ? <p role="status">The setting could not be saved.</p> : null}
    </section>
  );
}

function CastRow({ busy, cast, design, mayDesign, onChoose, onGenerate, onGoBack, row }: {
  busy: boolean;
  cast: StoryVoiceCast;
  design: StoryVoiceDesign | undefined;
  mayDesign: boolean;
  onChoose: (voiceId: string) => void;
  onGenerate: (directions?: string) => void;
  onGoBack: () => void;
  row: StoryCastVoice;
}) {
  const [steering, setSteering] = useState(false);
  // A part no castable voice suits is read in the default voice, which is not in the library: it is shown as such,
  // so the select does not seem to hold the first voice and that voice can still be picked.
  const known = cast.voices.some((voice) => voice.voice_id === row.voice_id);
  const generating = Boolean(design && GENERATING.has(design.status));
  const tag = generating ? 'Generating a voice…'
    : !known ? 'Not cast'
      : row.chosen_by === 'writer' ? 'Your choice'
        : row.chosen_by === 'designed' ? 'Their own voice' : 'Matched to the part';
  const again = Boolean(design?.has_voice);
  return (
    <article className="storyteller-voice-row">
      <div className="storyteller-voice-row-head">
        <strong>{row.name}</strong>
        <span className="storyteller-voice-tag">{tag}</span>
      </div>
      <div className="storyteller-voice-choice">
        <select
          aria-label={`${row.name}'s voice`}
          disabled={busy}
          onChange={(event) => onChoose(event.currentTarget.value)}
          value={row.voice_id}
        >
          {known ? null : <option disabled value={row.voice_id}>The default voice (not cast)</option>}
          <VoiceOptions voices={cast.voices} />
        </select>
        {mayDesign ? (
          <button
            aria-expanded={again ? steering : undefined}
            aria-label={`${again ? 'Generate again' : 'Generate'} a voice for ${row.name}`}
            className="storyteller-voice-generate"
            disabled={busy || generating}
            onClick={() => (again ? setSteering(!steering) : onGenerate())}
            type="button"
          >
            {again ? 'Generate again' : 'Generate voice'}
          </button>
        ) : null}
      </div>
      {mayDesign && steering && again ? (
        <form
          className="storyteller-voice-again"
          onSubmit={(event) => {
            event.preventDefault();
            const text = new FormData(event.currentTarget).get('directions');
            setSteering(false);
            onGenerate(typeof text === 'string' ? text.trim() : '');
          }}
        >
          <input
            aria-label={`What should change in ${row.name}'s voice?`}
            defaultValue={design?.directions ?? ''}
            maxLength={300}
            name="directions"
            placeholder="What should change? (optional) e.g. older, rougher, slower"
          />
          <button className="storyteller-voice-generate" disabled={busy || generating} type="submit">Generate</button>
          <button className="storyteller-voice-generate" onClick={() => setSteering(false)} type="button">Cancel</button>
        </form>
      ) : null}
      {describe(cast, row.voice_id) ? <p className="storyteller-voice-note">{describe(cast, row.voice_id)}</p> : null}
      <DesignNote design={design} />
      {mayDesign && design?.can_go_back && !generating ? (
        <button
          aria-label={`Use ${row.name}'s previous voice`}
          className="storyteller-voice-generate storyteller-voice-previous"
          disabled={busy}
          onClick={onGoBack}
          type="button"
        >
          Use the previous voice
        </button>
      ) : null}
    </article>
  );
}

/** Whether characters get voices of their own as they join, a button for everyone, and how many are on their way. */
function VoiceDesignsBar({ busy, designs, onAutomatic, onGenerateAll }: {
  busy: boolean;
  designs: StoryVoiceDesigns;
  onAutomatic: (automatic: boolean) => void;
  onGenerateAll: () => void;
}) {
  const generating = designs.designs.filter((row) => GENERATING.has(row.status)).length;
  return (
    <div className="storyteller-voice-designs">
      <div className="storyteller-voice-designs-about">
        <strong>Voices of their own</strong>
        <span>Generate a voice for each character from who they are. It is kept with this story.</span>
        {generating ? (
          <span className="storyteller-voice-designs-progress" role="status">
            Generating {generating === 1 ? 'a voice' : `${generating} voices`}…
          </span>
        ) : null}
      </div>
      <div className="storyteller-voice-designs-actions">
        <button
          aria-pressed={designs.automatic}
          className="storyteller-voice-designs-switch"
          disabled={busy}
          onClick={() => onAutomatic(!designs.automatic)}
          title={designs.automatic ? 'Each character gets a voice of their own once they join the cast'
            : 'Give each character a voice of their own once they join the cast'}
          type="button"
        >
          <span aria-hidden="true" className="storyteller-voice-designs-track"><span /></span>
          As characters join
        </button>
        <button className="storyteller-voice-designs-all" disabled={busy} onClick={onGenerateAll} type="button">
          Generate for everyone
        </button>
      </div>
    </div>
  );
}

function DesignNote({ design }: { design: StoryVoiceDesign | undefined }) {
  if (!design) return null;
  if (design.status === 'failed') {
    return <p className="storyteller-voice-note storyteller-voice-design-failed">Could not generate a voice: {design.error}</p>;
  }
  if (design.status !== 'ready' || !design.description) return null;
  return (
    <p className="storyteller-voice-note">
      Their own voice: {design.description}{design.inferred ? ' (age or gender guessed from who they are)' : ''}
    </p>
  );
}

/** The voices the server may give a part, then the rest of the library, which only the writer may pick. */
function VoiceOptions({ voices }: { voices: StoryVoiceOption[] }) {
  const groups: Array<[string, StoryVoiceOption[]]> = [
    ['Cast automatically', voices.filter((voice) => voice.castable)],
    ['Your library', voices.filter((voice) => !voice.castable)],
  ];
  return (
    <>
      {groups.filter(([, members]) => members.length).map(([label, members]) => (
        <optgroup key={label} label={label}>
          {members.map((voice) => <option key={voice.voice_id} title={voice.description} value={voice.voice_id}>{voice.name}</option>)}
        </optgroup>
      ))}
    </>
  );
}

function describe(cast: StoryVoiceCast, voiceId: string): string {
  return cast.voices.find((voice) => voice.voice_id === voiceId)?.description ?? '';
}
