import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { errorText, musicClient, type MusicVersion, type Region } from './api/musicClient';
import { replaceRegion, type Span } from './editing';
import { newFormKey } from './musicText';
import { useRefresh } from './useMusic';

/** Name the selected part as a section of the song, or correct the section that is picked. */
export function Sections({ version, span, picked, onPick }: { version: MusicVersion; span: Span | null; picked: Region | undefined; onPick: (id: string) => void }) {
  const refresh = useRefresh();
  const [name, setName] = useState('');
  const save = useMutation({ mutationFn: (regions: Region[]) => musicClient.changeVersion(version.id, { regions }), onSettled: refresh });
  if (!span && !picked) return null;
  const change = (values: Partial<Region>) => { if (picked) save.mutate(replaceRegion(version.regions, { ...picked, source: 'hand', confidence: null, ...values })); };
  const moved = picked && span && (span.start !== picked.start_sample || span.end !== picked.end_sample);
  const add = () => {
    if (!span || !name.trim()) return;
    const region: Region = { id: `region-${newFormKey()}`, label: name.trim(), start_sample: span.start, end_sample: span.end, source: 'hand', confidence: null };
    save.mutate(replaceRegion(version.regions, region), { onSuccess: () => { setName(''); onPick(region.id); } });
  };
  return (
    <div className="music-actions">
      {picked ? (
        <>
          <input key={`${picked.id}${picked.label}`} aria-label="Section name" defaultValue={picked.label} maxLength={80} onBlur={(event) => { const label = event.currentTarget.value.trim(); if (label && label !== picked.label) change({ label }); }} />
          {picked.source === 'suggested' ? <Button size="compact-sm" variant="light" onClick={() => change({ source: 'confirmed' })}>This is right</Button> : null}
          {moved && span ? <Button size="compact-sm" variant="light" onClick={() => change({ start_sample: span.start, end_sample: span.end })}>Move it to the selection</Button> : null}
          <Button size="compact-sm" variant="subtle" onClick={() => save.mutate(version.regions.filter((region) => region.id !== picked.id), { onSuccess: () => onPick('') })}>Remove the section</Button>
        </>
      ) : (
        <>
          <input aria-label="Name of the new section" placeholder="Verse 1" maxLength={80} value={name} onChange={(event) => setName(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === 'Enter') add(); }} />
          <Button size="compact-sm" variant="light" disabled={!name.trim()} loading={save.isPending} onClick={add}>Mark as a section</Button>
        </>
      )}
      {save.error ? <Text size="xs" role="alert">{errorText(save.error)}</Text> : null}
    </div>
  );
}
