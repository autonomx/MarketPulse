/**
 * The top of the World Forge's Images page: the image model (chosen, loaded and freed here, so nobody has to leave for
 * Image Generation first) and whether campaigns show drawn or painted pictures (looks.md, "Painted mode"; Q-284).
 */

import { useCampaignPictures, useSetPictureMode, type PictureMode } from './rpgWorldPictures';
import type { RpgImageModel } from './useRpgImageModel';
import './RpgWorldImageSetup.css';

interface RpgWorldImageSetupProps {
  worldId: string;
  model: RpgImageModel;
  /** Pictures wait or are being painted: the model stays until they are done. */
  isPainting: boolean;
}

const STATE_WORDS: Record<RpgImageModel['state'], string> = {
  checking: 'Looking…', unknown: 'State unknown', off: 'Turned off', stopped: 'Not running', 'not-downloaded': 'Not downloaded',
  downloading: 'Downloading…', loading: 'Loading…', unloaded: 'Not loaded', loaded: 'Ready',
};

function modelHelp(model: RpgImageModel, isPainting: boolean): string {
  switch (model.state) {
    case 'loaded': return isPainting
      ? 'Painting. The model stays loaded until you free it.'
      : 'Ready to paint. It holds video memory until you free it.';
    case 'loading': return 'Loading the image model. This can take a minute.';
    case 'unloaded': return 'Load the model before you generate: nothing can be painted without it.';
    case 'stopped': return 'The image service isn’t running. Start it and load the model before you generate.';
    case 'not-downloaded': return `${model.name} isn’t on this computer yet. Download it in Image Generation, or choose another model.`;
    case 'downloading': return `${model.name} is being downloaded.`;
    case 'off': return 'Image generation is turned off. Start Omnix with OMNIX_IMAGE_ENABLED=1 to turn it on.';
    default: return '';
  }
}

export function RpgWorldImageSetup({ worldId, model, isPainting }: RpgWorldImageSetupProps) {
  const help = modelHelp(model, isPainting);
  return (
    <section aria-label="Image setup" className="rpg-world-image-setup">
      <div className="rpg-world-image-setup-model" data-state={model.state}>
        <h3>Image model</h3>
        <div className="rpg-world-image-setup-row">
          {model.choices.length ? (
            <select aria-label="Image model" disabled={model.state === 'loading'} value={model.provider}
              onChange={(event) => model.choose(event.currentTarget.value)}>
              {model.choices.map((choice) => <option key={choice.provider} value={choice.provider}>{choice.name}</option>)}
            </select>
          ) : null}
          <span className="rpg-world-image-setup-state" role="status">{STATE_WORDS[model.state]}</span>
          {model.state === 'unloaded' || model.state === 'stopped' ? (
            <button className="rpg-primary-button" onClick={model.load} type="button">
              {model.state === 'stopped' ? 'Start and load' : 'Load model'}
            </button>
          ) : null}
          {model.state === 'not-downloaded' ? <a href="/image-generation">Go to Image Generation</a> : null}
          {model.state === 'loaded' ? (
            <button className="rpg-secondary-button" disabled={isPainting || model.isFreeing} onClick={model.free} type="button">
              {model.isFreeing ? 'Freeing…' : 'Free its memory'}
            </button>
          ) : null}
        </div>
        {help ? <p>{help}</p> : null}
        {model.problem ? <p className="rpg-world-catalog-error" role="alert">{model.problem}</p> : null}
      </div>
      <PicturesInPlay worldId={worldId} />
    </section>
  );
}

/** The world's choice of pictures: drawn (the default) or painted. */
function PicturesInPlay({ worldId }: { worldId: string }) {
  const { data } = useCampaignPictures(worldId);
  const mode = useSetPictureMode(worldId);
  const current: PictureMode = data?.mode ?? 'drawn';
  return (
    <div className="rpg-world-image-setup-mode">
      <h3>Pictures in play</h3>
      <div aria-label="Pictures in play" className="rpg-world-image-setup-row" role="radiogroup">
        {(['drawn', 'painted'] as const).map((choice) => (
          <label key={choice}>
            <input checked={current === choice} disabled={!data || mode.isPending} name={`pictures-${worldId}`}
              onChange={() => mode.mutate(choice)} type="radio" value={choice} />
            {choice === 'drawn' ? 'Drawn' : 'Painted'}
          </label>
        ))}
      </div>
      <p>
        {current === 'painted'
          ? 'Campaigns show each painted picture once it is ready, and its drawing until then.'
          : 'Campaigns draw every person, creature, item and map. Choose Painted to show the painted ones instead.'}
      </p>
      {mode.isError ? (
        <p className="rpg-world-catalog-error" role="alert">{mode.error instanceof Error ? mode.error.message : 'The choice could not be saved.'}</p>
      ) : null}
    </div>
  );
}
