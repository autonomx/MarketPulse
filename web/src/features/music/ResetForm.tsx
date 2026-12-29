import { useState, type Dispatch, type SetStateAction } from 'react';
import { emptyForm, isEmpty, type CreateForm } from './createForm';
import { ResetIcon } from './icons';
import { newFormKey } from './musicText';

/** Clears every field of the form, and can take that back until something new is filled in. */
export function ResetForm({ form, setForm, busy, onReset }: {
  form: CreateForm; setForm: Dispatch<SetStateAction<CreateForm>>; busy: boolean; onReset: () => void;
}) {
  const [cleared, setCleared] = useState<CreateForm | null>(null);
  const empty = isEmpty(form);
  const reset = () => {
    onReset();
    setCleared({ ...form, draftId: '' });
    setForm({ ...emptyForm(), mode: form.mode });
  };
  const undo = () => {
    if (cleared) setForm((current) => ({ ...cleared, mode: current.mode, key: newFormKey() }));
    setCleared(null);
  };
  return (
    <div className="music-form-top">
      <strong>New song</strong>
      {empty && cleared
        ? <button type="button" className="music-outline" onClick={undo}><ResetIcon />Undo reset</button>
        : <button type="button" className="music-outline" title="Clear all the fields of this form" disabled={empty || busy} onClick={reset}><ResetIcon />Reset</button>}
    </div>
  );
}
