import { Button, Text } from '@mantine/core';
import { useEffect, useState } from 'react';
import type { DraftPart } from './createForm';
import type { SongDrafting } from './useSongDraft';

// A song is usually written in 15 to 30 seconds.
const USUAL_MS = 18_000;

/** The chat model doesn't say how far it is, so the bar goes by the time: ever slower, and never full. */
function WritingBar() {
  const [passed, setPassed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => setPassed(Date.now() - start), 500);
    return () => window.clearInterval(timer);
  }, []);
  return <progress aria-label="Writing, estimated progress" max={1} value={0.95 * (1 - Math.exp(-passed / USUAL_MS))} />;
}

/** How the chat model's writing of one part is going, with the button that starts it unless the page has its own. */
export function DraftActions({ part, label, idea, drafts }: { part: DraftPart; label?: string; idea: string; drafts: SongDrafting }) {
  const problem = drafts.problem(part);
  if (!label && !drafts.drafting(part) && !drafts.canPutBack(part) && !problem) return null;
  return (
    <>
      <div className="music-actions">
        {drafts.drafting(part) ? (
          <>
            <Text size="sm" role="status">{!drafts.making ? 'Waiting for the chat model…' : part === 'lyrics' ? 'Writing the lyrics…' : 'Writing the song…'}</Text>
            <Button size="compact-sm" variant="subtle" onClick={drafts.cancel}>Cancel</Button>
          </>
        ) : !label ? null : <Button size="compact-sm" variant="light" loading={drafts.asking(part)} disabled={drafts.busy || idea.trim().length < 3} onClick={() => drafts.ask(part)}>{label}</Button>}
        {drafts.canPutBack(part) ? <Button size="compact-sm" variant="subtle" onClick={drafts.putBack}>Put back what I had</Button> : null}
      </div>
      {!drafts.drafting(part) ? null : drafts.making ? <WritingBar /> : <progress aria-label="Writing, estimated progress" max={1} value={0} />}
      {problem ? <Text size="xs" role="alert">{problem}</Text> : null}
    </>
  );
}
