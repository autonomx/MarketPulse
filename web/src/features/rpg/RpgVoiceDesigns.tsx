import type { components } from './api/generated';
import './RpgVoiceDesigns.css';

export type VoiceDesigns = components['schemas']['RpgVoiceDesigns'];
export type VoiceDesign = components['schemas']['RpgVoiceDesignEntry'];

/** The statuses of a voice still being generated (described by the model, then made by the design engine). */
export const GENERATING: ReadonlySet<string> = new Set(['queued', 'describing', 'described', 'designing']);

/**
 * Voices of their own (docs/rpg/design/designed-voices.md): a voice generated for each person from who they are, kept
 * for the world, so every campaign of it hears them. Whether the world's people get one as they are met (on unless
 * switched off), and a button for everyone listed. Shown only to a player who may make voices.
 */
export function RpgVoiceDesigns({ busy, designs, onAutomatic, onGenerateAll }: {
  busy: boolean;
  designs: VoiceDesigns;
  onAutomatic: (automatic: boolean) => void;
  onGenerateAll: () => void;
}) {
  if (!designs.available || !designs.may_design) return null;
  const generating = designs.designs.filter((row) => GENERATING.has(row.status)).length;
  return (
    <div className="rpg-voice-designs">
      <div className="rpg-voice-designs-about">
        <strong>Voices of their own</strong>
        <span>
          Generate a voice for each person from who they are. It is kept for this world, so every campaign of it hears
          them.
        </span>
        {generating ? (
          <span className="rpg-voice-designs-progress" role="status">
            Generating {generating === 1 ? 'a voice' : `${generating} voices`}…
          </span>
        ) : null}
      </div>
      <div className="rpg-voice-designs-actions">
        <button aria-pressed={designs.automatic} className="rpg-voice-designs-switch"
          onClick={() => onAutomatic(!designs.automatic)} type="button"
          title={designs.automatic ? 'Each person gets a voice of their own once you meet them'
            : 'Give each person a voice of their own once you meet them'}>
          <span aria-hidden="true" className="rpg-voice-designs-track"><span /></span>
          As people are met
        </button>
        <button className="rpg-voice-designs-all" disabled={busy} onClick={onGenerateAll} type="button">
          Generate for everyone
        </button>
      </div>
    </div>
  );
}
