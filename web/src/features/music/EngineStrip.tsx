import { useMutation } from '@tanstack/react-query';
import { errorText, musicClient } from './api/musicClient';
import { EnginePicker } from './EnginePicker';
import { GearIcon } from './icons';
import { useModel } from './useModel';
import { useRefresh } from './useMusic';

const COMING_BACK = new Set(['leaving', 'restoring']);
const SHORT: Record<string, string> = { making: 'Making a song', ready: 'Model loaded', loading: 'Loading the model', holding: 'Loading the model', off: 'Music service off' };

/** Where the engine stands, the model that is used, and the buttons that load and unload it. */
export function EngineStrip() {
  const refresh = useRefresh();
  const { engine, mayLoad, held, waiting, load, unload, busy, error } = useModel();
  const stop = useMutation({ mutationFn: () => musicClient.stopTheSong(), onSettled: refresh });
  if (!engine) return null;
  const { state, message, note } = engine.health;
  const back = COMING_BACK.has(state);
  const off = state === 'off';
  const short = held || off ? SHORT[state] : waiting ? 'Waiting to load' : back ? 'Voice coming back' : 'Model not loaded';
  const standing = held ? '' : off ? message || 'The music service is off.'
    : `${engine.info.label} isn’t loaded. ${mayLoad ? 'Load it before you make songs, and unload it when you are done: it takes much of the computer’s memory.' : 'Only the owner of this computer can load it.'}`;
  const problem = error ?? stop.error;
  return (
    <div className="music-standing">
      <div className="music-standing-row">
        <span className={`music-state ${held || waiting ? 'busy' : off ? 'off' : 'idle'}`}><span className="music-dot" aria-hidden="true" />{short}</span>
        <EnginePicker loaded={held} standing={standing} />
        {!mayLoad ? null : held || waiting ? <button type="button" className="music-outline" disabled={busy} onClick={unload} title={state === 'making' ? 'Stops the song. It is made when the model is loaded again' : undefined}>{waiting ? 'Don’t load' : 'Unload model'}</button>
          : <button type="button" className="music-load" disabled={busy || off} onClick={load}>Load model</button>}
        <a className="music-outline icon round" href="/settings?category=voice-audio&tab=Music" aria-label="Music settings" title="Music settings"><GearIcon /></a>
      </div>
      {held ? (
        <div className="music-engine" role="status">
          <span>{state === 'making' ? 'A song is being made.' : state === 'ready' ? 'The music model is loaded.' : 'The music model is being loaded.'} Until it is unloaded, a chat reply may appear as text only.</span>
          {mayLoad ? null : <button type="button" className="music-outline" disabled={stop.isPending} onClick={() => stop.mutate()}>Stop the song</button>}
        </div>
      ) : waiting ? <div className="music-engine" role="status"><span>{note || 'The model is loaded as soon as the graphics card is free.'}</span></div>
        : note ? <div className="music-engine" role="status"><span>{note}</span></div> : null}
      {problem ? <span role="alert">{errorText(problem)}</span> : null}
    </div>
  );
}
