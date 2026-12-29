import { Button, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { errorText } from './api/musicClient';
import { useRefresh } from './useMusic';

interface EditedTextProps { label: string; value: string; rows: number; maxLength: number; placeholder?: string; onSave: (text: string) => Promise<unknown> }

/** A text that is kept on the server and changed in place: what is typed counts once it is saved. */
export function EditedText({ label, value, rows, maxLength, placeholder, onSave }: EditedTextProps) {
  const refresh = useRefresh();
  const [typed, setTyped] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: onSave,
    // What was typed while it was being saved stays.
    onSuccess: (_, sent) => setTyped((current) => (current === sent ? null : current)),
    onSettled: refresh,
  });
  const changed = typed !== null && typed.trim() !== value.trim();
  return (
    <>
      <textarea aria-label={label} rows={rows} maxLength={maxLength} placeholder={placeholder} value={typed ?? value} onChange={(event) => setTyped(event.currentTarget.value)} />
      {changed ? (
        <div className="music-actions">
          <Button size="compact-sm" loading={save.isPending} onClick={() => save.mutate(typed)}>Save</Button>
          <Button size="compact-sm" variant="subtle" disabled={save.isPending} onClick={() => setTyped(null)}>Undo</Button>
          <Text size="xs">It counts once it is saved.</Text>
        </div>
      ) : null}
      {save.error ? <Text size="xs" role="alert">{errorText(save.error)}</Text> : null}
    </>
  );
}
