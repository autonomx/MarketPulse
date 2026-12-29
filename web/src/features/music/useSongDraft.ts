import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { errorText, musicClient, musicKeys } from './api/musicClient';
import { settledStyle, withDraft, type CreateForm, type DraftPart } from './createForm';
import { newFormKey } from './musicText';
import { recordingLeads } from './sound';

/** Has the chat model write the song or its lyrics into the form, one at a time, and can put back what stood there. */
export function useSongDraft(form: CreateForm, setForm: Dispatch<SetStateAction<CreateForm>>, language: string) {
  const [before, setBefore] = useState<{ form: CreateForm; part: DraftPart } | null>(null);
  const draft = useQuery({
    queryKey: musicKeys.draft(form.draftId),
    queryFn: () => musicClient.draft(form.draftId),
    enabled: Boolean(form.draftId),
    refetchInterval: (query) => (query.state.status !== 'error' && ['waiting', 'making'].includes(query.state.data?.state ?? 'waiting') ? 1_000 : false),
  });
  const keep = (part: DraftPart) => setBefore(form.lyrics || (part === 'song' && form.style) ? { form: { ...form, draftId: '' }, part } : null);
  const written = form.draftId && draft.data?.state === 'ready' ? draft.data.draft : null;
  if (written) {
    // Taken into the form as soon as it is there; the form as it was can be put back.
    keep(form.draftPart);
    setForm(withDraft(form, written));
  }
  const ask = useMutation({
    mutationFn: (part: DraftPart) => {
      // The words suit what leads the sound: the recording, or else the style.
      const leads = recordingLeads(form);
      const sound = (style: string) => (leads ? { style: '', sounds_like: form.likeVersion } : { style, sounds_like: '' });
      const words = form.likeWords && !form.instrumental ? form.likeVersion : '';
      return musicClient.startDraft(part === 'lyrics'
        ? { form_key: newFormKey(), part, description: form.lyricsIdea.trim(), ...sound(form.style.trim()), words_like: words, language, instrumental: false }
        : { form_key: newFormKey(), part, description: form.description.trim(), ...sound(settledStyle(form)), words_like: words, language: form.instrumental ? '' : language, instrumental: form.instrumental });
    },
    onSuccess: (started, part) => setForm((current) => ({ ...current, draftId: started.id, draftPart: part })),
  });
  const drafting = Boolean(form.draftId) && !draft.isError && ['waiting', 'making'].includes(draft.data?.state ?? 'waiting');
  const problem = (part: DraftPart): string => {
    if (ask.isError) return ask.variables === part ? errorText(ask.error) : '';
    if (!form.draftId || form.draftPart !== part) return '';
    return draft.isError ? errorText(draft.error) : draft.data?.state === 'failed' ? draft.data.message : '';
  };
  return {
    /** Stops the writing and forgets what stood there before it, for a form that starts over. */
    drop: () => {
      if (drafting) musicClient.cancelDraft(form.draftId).catch(() => undefined);
      setBefore(null);
      ask.reset();
    },
    ask: (part: DraftPart) => ask.mutate(part),
    cancel: () => { musicClient.cancelDraft(form.draftId).catch(() => undefined); setForm((current) => ({ ...current, draftId: '' })); },
    putBack: () => {
      if (!before) return;
      setForm((current) => ({ ...(before.part === 'lyrics' ? { ...current, lyrics: before.form.lyrics } : before.form), key: newFormKey() }));
      setBefore(null);
    },
    busy: drafting || ask.isPending,
    asking: (part: DraftPart) => ask.isPending && ask.variables === part,
    drafting: (part: DraftPart) => drafting && form.draftPart === part,
    making: draft.data?.state === 'making',
    canPutBack: (part: DraftPart) => before?.part === part,
    problem,
  };
}

export type SongDrafting = ReturnType<typeof useSongDraft>;
