import { StatPointBuy } from './RpgCampaignCharacterParts';
import { RpgHeroFamilyField } from './RpgHeroFamilyField';
import { RpgSetupCards } from './RpgSetupCards';
import { RpgBackstoryField, RpgHeroCreedField, RpgStartingItemsPicker } from './RpgStartingChoices';
import { STARTING_ITEM_PICKS, genderOptions } from './rpgCreateCampaignState';
import { asText } from './rpgValues';
import { SETUP_BUILDS, UNSAID_BACKGROUND, type SetupHero, type SetupHeroWorld } from './useRpgSetupHero';

interface HeroProps { hero: SetupHero; world: SetupHeroWorld }

const readyMadeName = (option: Record<string, unknown>, index: number) => (
  asText(option.name) || asText(option.title) || asText(option.label) || `Hero ${index + 1}`
);

/** Who the hero is: their name, what they did before, and their people. */
export function RpgSetupHero({ hero, world, worldId }: HeroProps & { worldId: string }) {
  const { form, change } = hero;
  const backstory = form.backstory.trim();
  return (
    <div className="rpg-campaign-form-grid">
      {world.readyMade.length ? (
        <label className="rpg-campaign-field-wide">
          <span>Start from</span>
          <select value={form.readyMade} onChange={(event) => hero.takeReadyMade(event.currentTarget.value)}>
            <option value="">A hero of my own</option>
            {world.readyMade.map((option, index) => (
              <option key={`${readyMadeName(option, index)}:${index}`} value={String(index)}>{readyMadeName(option, index)}</option>
            ))}
          </select>
        </label>
      ) : null}
      <label>
        <span>Name</span>
        <input required value={form.name} placeholder="Your hero's name" onChange={(event) => change({ name: event.currentTarget.value })} />
      </label>
      <label>
        <span>Gender</span>
        <select value={form.pronouns} onChange={(event) => change({ pronouns: event.currentTarget.value })}>
          {genderOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label className="rpg-campaign-field-wide">
        <span>Background</span>
        <input
          aria-label="Background"
          value={form.background}
          placeholder={UNSAID_BACKGROUND}
          onChange={(event) => change({ background: event.currentTarget.value })}
        />
        <small>A few words for what your hero did before: a grave digger, a disgraced guard, a ferry hand.</small>
      </label>
      <RpgBackstoryField className="rpg-campaign-field-wide" value={form.backstory} onChange={(value) => change({ backstory: value })} />
      <RpgHeroCreedField creeds={world.creeds} value={form.creed} onChange={(creed) => change({ creed })} />
      <RpgHeroFamilyField
        className="rpg-campaign-field-wide rpg-setup-family"
        value={form.family}
        onChange={(family) => change({ family })}
        suggest={{ worldId, words: backstory ? [form.background.trim(), backstory].filter(Boolean).join('. ') : '' }}
      />
    </div>
  );
}

/** What the hero is good at. */
export function RpgSetupStats({ hero, world }: HeroProps) {
  const { form, change } = hero;
  return (
    <>
      <RpgSetupCards cards={SETUP_BUILDS} legend="Build" name="rpg-setup-build" value={form.build} onChange={(build) => change({ build })} />
      {hero.path ? (
        <RpgSetupCards
          cards={(world.paths ?? []).map((path) => ({
            id: path.id, title: path.name, about: path.summary, more: path.skills.length ? `Skills: ${path.skills.join(', ')}` : '',
          }))}
          legend="Path"
          name="rpg-setup-path"
          value={hero.path.id}
          onChange={(pathId) => change({ pathId })}
        />
      ) : null}
      <section className="rpg-setup-stats" aria-label="Starting stats">
        <h4>Starting stats</h4>
        <p>These come from your build. Move points between them, or spend what is left.</p>
        <StatPointBuy stats={hero.stats.stats} remainingPoints={hero.stats.remainingPoints} onAdjust={hero.stats.adjust} />
      </section>
    </>
  );
}

/** The world's things the hero may take along. */
export function RpgSetupPack({ hero, world }: HeroProps) {
  return (
    <>
      <p>Choose up to {STARTING_ITEM_PICKS} things from this world to add to your pack ({hero.items.length}/{STARTING_ITEM_PICKS}).</p>
      <RpgStartingItemsPicker choices={world.items} picked={hero.form.items} onChange={(items) => hero.change({ items })} />
    </>
  );
}
