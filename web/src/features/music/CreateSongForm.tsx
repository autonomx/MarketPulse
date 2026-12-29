import { Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { errorText, musicClient, type EngineView } from './api/musicClient';
import { formProblem, loadForm, measure, MOST_TAKES, settledStyle, songFrom, storeForm, typed, type CreateForm } from './createForm';
import { ResetForm } from './ResetForm';
import { DraftActions } from './DraftActions';
import { ChevronIcon, GearIcon, LinesIcon, NoteIcon, SparkleIcon, SpeechIcon } from './icons';
import { newFormKey } from './musicText';
import { NightScene } from './NightScene';
import { mayReplace, PRESETS, presetIn } from './presets';
import { KeyField, LanguageField, TempoField, TimeSignatureField } from './songFields';
import { SoundFields } from './SoundFields';
import { useItsVoice } from './ItsVoice';
import { recordingLeads } from './sound';
import { TakeCount, takesText } from './TakeCount';
import { useModel } from './useModel';
import { useHeard, useProjects, useRefresh } from './useMusic';
import { useSongDraft } from './useSongDraft';

const SECTIONS = ['Verse', 'Pre-Chorus', 'Chorus', 'Bridge', 'Outro'];

function Count({ text, limit }: { text: string; limit: number }) {
  return <small className={text.length > limit ? 'music-count over' : 'music-count'}>{text.length} / {limit}</small>;
}

/** A new song: described for the chat model to write, or written here. No take is made before the button that names how many. */
export function CreateSongForm({ engine, error }: { engine: EngineView | undefined; error: unknown }) {
  const refresh = useRefresh();
  const [form, setForm] = useState<CreateForm>(loadForm);
  const [note, setNote] = useState('');
  const lyricsBox = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { storeForm(form); }, [form]);

  const change = (values: Partial<CreateForm>) => { setNote(''); setForm((current) => ({ ...current, ...values, key: newFormKey() })); };
  const language = form.language || engine?.settings.language || 'en';
  const projects = useProjects();
  // The form is kept in the browser, where its project may outlive the one in the library.
  const projectId = projects.data && !projects.data.some((project) => project.id === form.projectId) ? '' : form.projectId;

  const model = useModel();
  const leads = recordingLeads(form);
  const heard = useHeard(leads ? form.likeVersion : '');
  const drafts = useSongDraft(form, setForm, language);

  const submit = useMutation({
    mutationFn: () => musicClient.submit(songFrom({ ...form, projectId }, language), form.takes),
    onSuccess: (request) => {
      // The same form again is the same request. A person who presses on wants the song once more.
      const again = request.id === form.sent;
      if (again) setNote('You already asked for this song. Press again to have it made once more.');
      setForm((current) => ({ ...current, sent: request.id, key: again ? newFormKey() : current.key }));
    },
    // Also after an error: the project may have been deleted elsewhere.
    onSettled: refresh,
  });
  const limits = { style: engine?.info.style_limit ?? 512, lyrics: engine?.info.lyrics_limit ?? 4_096, longest: engine?.info.longest_seconds ?? 240 };
  const voice = useItsVoice(form, engine, form.instrumental);
  const problem = formProblem(form, limits) || voice.problem;
  const blank = !form.style && !form.lyrics;

  const addSection = (name: string) => {
    const box = lyricsBox.current;
    const at = box?.selectionStart ?? form.lyrics.length;
    const head = form.lyrics.slice(0, at).replace(/\s+$/, '');
    const tag = `${head ? `${head}\n\n` : ''}[${name}]\n`;
    change({ lyrics: tag + form.lyrics.slice(at).replace(/^\n+/, '') });
    requestAnimationFrame(() => { box?.focus(); box?.setSelectionRange(tag.length, tag.length); });
  };

  const describing = form.mode === 'describe';
  // Which half is open doesn’t change the song that is asked for.
  const turnTo = (mode: CreateForm['mode']) => setForm((current) => ({ ...current, mode }));
  const preset = presetIn(form.style);
  // Only the write half shows the style’s text, so the other one says that it counts.
  const own = describing && !preset ? settledStyle(form) : '';
  const settled = leads || Boolean(preset ?? own);
  const suits = leads ? (heard.data?.style ? 'the recording' : '') : preset?.name ?? (own && 'your style');
  const likeWords = form.likeWords && form.likeVersion && !form.instrumental ? ', in the style of the recording’s words' : '';
  const known = leads ? 'As the recording' : 'Any';
  const count = takesText(form.takes);
  const canDraft = !drafts.busy && form.description.trim().length >= 3;

  return (
    <form className="music-form music-card" aria-label="New song"
      onSubmit={(event) => {
        event.preventDefault();
        if (describing) { if (canDraft) drafts.ask('song'); } else if (!problem) submit.mutate();
      }}>
      {error ? <Text size="sm" role="alert">{errorText(error)}</Text> : null}
      <ResetForm form={form} setForm={setForm} busy={drafts.asking('song') || drafts.asking('lyrics')}
        onReset={() => { drafts.drop(); submit.reset(); setNote(''); }} />
      <div className="music-switch" role="group" aria-label="How to begin">
        <button type="button" aria-pressed={describing} onClick={() => turnTo('describe')}><SpeechIcon />Describe</button>
        <button type="button" aria-pressed={!describing} onClick={() => turnTo('write')}><LinesIcon />Write Lyrics</button>
      </div>

      <div className="music-half" hidden={!describing}>
        <label className="music-question">What should the song be about?
          <span className="music-counted">
            <textarea aria-label="Describe the song" rows={7} maxLength={4_000} value={form.description} placeholder="A cheerful medieval tavern song about adventure and friendship..."
              onChange={(event) => { const description = event.currentTarget.value; setForm((current) => ({ ...current, description })); }} />
            <Count text={form.description} limit={4_000} />
          </span>
        </label>
        <p className="music-hint"><SparkleIcon />{settled ? `The chat model drafts the lyrics for you to review${suits ? `, to suit ${suits}` : ''}${likeWords}.` : `The chat model drafts the lyrics and style for you to review${likeWords}.`}</p>
      </div>

      <div className="music-half" hidden={describing}>
        <label>Title<input value={form.title} maxLength={200} placeholder="Untitled" onChange={(event) => change({ title: event.currentTarget.value })} /></label>
        {form.instrumental ? <p className="music-hint">Instrumental: the song has no lyrics. You can change that in the song settings.</p> : (
          <div className="music-lyrics">
            <label htmlFor="music-lyrics">Lyrics</label>
            <div className="music-idea">
              <input aria-label="What the lyrics are about" maxLength={4_000} value={form.lyricsIdea} placeholder="What are they about? The chat model can write them"
                onChange={(event) => { const lyricsIdea = event.currentTarget.value; setForm((current) => ({ ...current, lyricsIdea })); }}
                onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (!drafts.busy && form.lyricsIdea.trim().length >= 3) drafts.ask('lyrics'); } }} />
              <DraftActions part="lyrics" label="Write lyrics" idea={form.lyricsIdea} drafts={drafts} />
            </div>
            <div className="music-sections" role="group" aria-label="Add a section">
              {SECTIONS.map((name) => <button key={name} type="button" onClick={() => addSection(name)}>+ {name}</button>)}
            </div>
            <span className="music-counted">
              <textarea id="music-lyrics" ref={lyricsBox} rows={10} value={form.lyrics} placeholder={'[Verse 1]\nThe mill road is quiet tonight'} onChange={(event) => change({ lyrics: event.currentTarget.value })} />
              <Count text={form.lyrics} limit={limits.lyrics} />
            </span>
          </div>
        )}
      </div>

      {/* Everything that says how the song should sound, whichever half is open. */}
      <div className="music-half" role="group" aria-label="How it should sound">
        <strong className="music-question">How should it sound?</strong>
        <SoundFields value={form} onChange={change} engine={engine} instrumental={form.instrumental} drafts>
          <label>Built-in style<select value={preset?.id ?? (own && 'own')} disabled={drafts.drafting('song')} onChange={(event) => {
            const chosen = PRESETS.find((each) => each.id === event.currentTarget.value);
            // The owner’s own words stay until the chat model has written others.
            if (!chosen && own) change({ drafted: [...form.drafted, 'style'] });
            else if (!chosen || mayReplace(form.style, chosen)) change(typed(form, 'style', chosen?.style ?? ''));
          }}>
            {own ? <option value="own">{`My own words: ${own.length > 60 ? `${own.slice(0, 60).trimEnd()}…` : own}`}</option> : null}
            <option value="">{describing ? 'None: the chat model writes the style' : 'None: in my own words'}</option>
            {PRESETS.map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}
          </select></label>
          <label hidden={describing}>Style
            <span className="music-counted">
              <textarea aria-label="Style" rows={3} value={form.style} placeholder="Country ballad, warm acoustic guitar, brushed drums, female voice, close and dry" onChange={(event) => change(typed(form, 'style', event.currentTarget.value))} />
              <Count text={form.style} limit={limits.style} />
            </span>
          </label>
        </SoundFields>
      </div>

      <details className="music-settings">
        <summary><GearIcon /><span><b>Song settings (optional)</b><small>Language, length, tempo and more</small></span><ChevronIcon /></summary>
        <div className="music-settings-body">
          <label className="music-check"><input type="checkbox" checked={form.instrumental} onChange={(event) => change({ instrumental: event.currentTarget.checked })} />Instrumental</label>
          <div className="music-row">
            {form.instrumental ? null : <LanguageField value={language} onChange={(value) => change({ language: value })} engine={engine} />}
            <label>Length<input value={form.length} inputMode="numeric" placeholder={form.instrumental ? '2:00' : 'From the lyrics'} onChange={(event) => change({ length: event.currentTarget.value })} /></label>
            <TempoField value={measure(form, 'tempo')} placeholder={known} onChange={(value) => change(typed(form, 'tempo', value))} />
            <KeyField value={measure(form, 'musicalKey')} placeholder={known} onChange={(value) => change(typed(form, 'musicalKey', value))} />
            <TimeSignatureField value={measure(form, 'timeSignature')} unknown={known} onChange={(value) => change(typed(form, 'timeSignature', value))} />
            {projects.data?.length ? (
              <label>Project<select value={projectId} onChange={(event) => change({ projectId: event.currentTarget.value })}>
                <option value="">None</option>{projects.data.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </select></label>
            ) : null}
          </div>
          {engine?.info.may_end_early && form.length.trim() ? <Text size="xs">{engine.info.label} ends a song where its music ends, so it can be shorter than you ask.</Text> : null}
        </div>
      </details>

      <div className="music-how-many">
        <span>How many takes</span>
        <TakeCount value={form.takes} most={MOST_TAKES} onChange={(takes) => change({ takes })} />
      </div>

      {describing ? (
        <button type="submit" className="music-big-button" disabled={!canDraft} aria-label={settled ? 'Write the lyrics' : 'Write style and lyrics'}>
          <span><SparkleIcon />{settled ? 'Write the lyrics' : 'Write style and lyrics'}</span><small>You read them before {count === 'one take' ? 'the take is' : `the ${count} are`} made</small>
        </button>
      ) : (
        <button type="submit" className="music-big-button" disabled={Boolean(problem) || submit.isPending} aria-label={`Make ${count}`}>
          <span><NoteIcon />Make {count}</span><small>{form.takes === 1 ? 'One version of your song' : `${count.split(' ')[0]!.replace(/^./, (letter) => letter.toUpperCase())} different versions of your song`}</small>
        </button>
      )}
      {!describing && model.idle ? <p className="music-hint">{model.mayLoad ? 'The music model isn’t loaded. Songs wait until you load it with the button at the top.' : 'The music model isn’t loaded. Songs wait until the owner of this computer loads it.'}</p> : null}
      <DraftActions part="song" idea={form.description} drafts={drafts} />
      {!describing && problem && !blank ? <Text size="xs">{problem}</Text> : null}
      {note ? <Text size="xs" role="status">{note}</Text> : null}
      {submit.isError ? <Text size="xs" role="alert">{errorText(submit.error)}</Text> : null}
      <NightScene />
    </form>
  );
}
