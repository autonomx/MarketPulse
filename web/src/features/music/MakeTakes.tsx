import { Button } from '@mantine/core';
import { MOST_TAKES } from './createForm';
import { TakeCount, takesText } from './TakeCount';
import type { useEdit } from './useEdit';

/** The button that sends an edit, beside how many takes to make of it. */
export function MakeTakes({ edit, disabled }: { edit: ReturnType<typeof useEdit>; disabled: boolean }) {
  return (
    <>
      <TakeCount value={edit.takes} most={MOST_TAKES} onChange={edit.setTakes} />
      <Button type="submit" size="compact-md" disabled={disabled} loading={edit.send.isPending}>Make {takesText(edit.takes)}</Button>
    </>
  );
}
