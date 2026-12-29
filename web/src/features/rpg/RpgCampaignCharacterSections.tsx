// The character step's sections, each over the same form (useRpgHeroForm.ts).
import type { RpgCampaignCharacterStepProps } from './RpgCampaignCharacterStep';
import { BasicSelect, OptionSelect, StatPointBuy, SummaryRow, SystemToggles } from './RpgCampaignCharacterParts';
import { RpgHeroFamilyField } from './RpgHeroFamilyField';
import {
  RpgBackstoryField, RpgHeroCreedField, RpgHeroPathField, RpgMainStoryPremiseField, RpgStartingItemsPicker,
} from './RpgStartingChoices';
import {
  STARTING_ITEM_PICKS, backgrounds, buildTemplates, capabilityLabels, genderLabel, genderOptions, openingPaces,
  relationshipPresets, statDefinitions, type Capability,
} from './rpgCreateCampaignState';
import type { RpgHeroForm, RpgHeroFormControls } from './useRpgHeroForm';

const MOTIVATION_OPTIONS = ['survival', 'knowledge', 'freedom', 'family', 'justice', 'renown'];

const PROFILE_CHALLENGE_OPTIONS = ['cautious', 'restless', 'proud', 'guarded', 'naive', 'impulsive'];

interface SectionProps {
  hero: RpgHeroFormControls;
  world: RpgCampaignCharacterStepProps['publishedWorld'];
}

type TextKey = { [Key in keyof RpgHeroForm]: RpgHeroForm[Key] extends string ? Key : never }[keyof RpgHeroForm];

/** The two sides of a text choice's field: what it holds and what changing it does. */
function bind(hero: RpgHeroFormControls, key: Exclude<TextKey, 'buildKey'>) {
  return { value: hero.form[key], onChange: (value: string) => hero.set(key, value) };
}

function TextField({ hero, label, name, placeholder }: {
  hero: RpgHeroFormControls; label: string; name: Exclude<TextKey, 'buildKey'>; placeholder: string;
}) {
  const { value, onChange } = bind(hero, name);
  return (
    <label>
      <span>{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </label>
  );
}

/** Where the hero comes from: one of the world's places (or elsewhere); free text for a world without places. */
function OriginField({ value, onChange, places }: { value: string; onChange: (value: string) => void; places?: string[] }) {
  if (!places?.length) {
    return <input value={value} onChange={(event) => onChange(event.target.value)} placeholder="Where you come from" />;
  }
  return (
    <select aria-label="Origin" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Elsewhere (not a place in this world)</option>
      {/* An origin chosen before the list arrived (or from another world) stays shown, not silently replaced. */}
      {value && !places.includes(value) ? <option value={value}>{value}</option> : null}
      {places.map((place) => <option key={place} value={place}>{place}</option>)}
    </select>
  );
}

export function IdentitySection({ hero, world }: SectionProps) {
  const { background } = hero.chosen;
  const backstory = hero.form.backstory.trim();
  return (
    <div className="rpg-create-section rpg-create-section-identity">
      <h4>Identity</h4>
      <div className="rpg-create-field-grid">
        <TextField hero={hero} label="Name" name="characterName" placeholder="Your hero's name" />
        <OptionSelect label="Gender" {...bind(hero, 'pronouns')} options={genderOptions} />
        <label>
          <span>Origin</span>
          <OriginField {...bind(hero, 'origin')} places={world.places} />
          <small>Where the character came from; different from the starting scene.</small>
        </label>
        <OptionSelect label="Background" {...bind(hero, 'background')} options={backgrounds} detail={background.detail} />
        <RpgBackstoryField className="rpg-create-field-wide" {...bind(hero, 'backstory')} />
        <RpgHeroFamilyField className="rpg-create-field-wide" value={hero.form.heroFamily}
          onChange={(family) => hero.set('heroFamily', family)}
          suggest={world.worldId
            ? { worldId: world.worldId, words: backstory ? `${background.label}. ${backstory}` : '' }
            : undefined} />
        <RpgHeroCreedField creeds={world.creeds} {...bind(hero, 'heroCreed')} />
      </div>
    </div>
  );
}

export function StartingItemsSection({ hero, world }: SectionProps) {
  if (!world.startingItems?.length) return null;
  const picked = hero.form.startingItems;
  return (
    <div className="rpg-create-section rpg-create-section-items">
      <h4>Starting items</h4>
      <p>Pick up to {STARTING_ITEM_PICKS} of this world's things to add to your starting pack ({picked.length}/{STARTING_ITEM_PICKS}).</p>
      <RpgStartingItemsPicker choices={world.startingItems} picked={picked} onChange={(items) => hero.set('startingItems', items)} />
    </div>
  );
}

export function ProfileSection({ hero }: Pick<SectionProps, 'hero'>) {
  return (
    <div className="rpg-create-section rpg-create-section-profile">
      <h4>Profile hooks</h4>
      <div className="rpg-create-field-grid">
        <BasicSelect label="Primary motivation" {...bind(hero, 'motivationPrimary')} options={MOTIVATION_OPTIONS} />
        <TextField hero={hero} label="Motivation target" name="motivationTarget" placeholder="family, guild, village..." />
        <BasicSelect label="Complication / flaw" {...bind(hero, 'flaw')} options={PROFILE_CHALLENGE_OPTIONS} />
        <TextField hero={hero} label="Values" name="values" placeholder="agency, loyalty" />
      </div>
    </div>
  );
}

export function BuildSection({ hero, world }: SectionProps) {
  const { buildKey, capabilities } = hero.form;
  return (
    <div className="rpg-create-section rpg-create-section-build">
      <h4>Build</h4>
      <div className="rpg-template-grid">
        {buildTemplates.map((template) => (
          <button key={template.key} className={template.key === buildKey ? 'rpg-template-card rpg-template-card-selected' : 'rpg-template-card'} type="button" onClick={() => hero.set('buildKey', template.key)}>
            <strong>{template.label}</strong>
            <small>{template.detail}</small>
          </button>
        ))}
      </div>
      <div className="rpg-create-field-grid">
        <RpgHeroPathField paths={world.paths} {...bind(hero, 'pathId')} />
      </div>
      <div role="group" className="rpg-capability-grid" aria-label="Secondary capabilities">
        {(Object.keys(capabilities) as Capability[]).map((capability) => (
          <label key={capability} className="rpg-create-check-row">
            <input type="checkbox" checked={capabilities[capability]} onChange={() => hero.toggleCapability(capability)} />
            <span>{capabilityLabels[capability]}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function StatsSection({ hero }: Pick<SectionProps, 'hero'>) {
  return (
    <div className="rpg-create-section rpg-create-section-stats">
      <h4>Point-buy stats</h4>
      <StatPointBuy stats={hero.form.stats} remainingPoints={hero.chosen.remainingPoints} onAdjust={hero.adjustStat} />
    </div>
  );
}

export function OpeningStorySection({ hero, world }: SectionProps) {
  return (
    <div className="rpg-create-section rpg-create-section-story">
      <h4>Opening story</h4>
      <div className="rpg-create-field-grid">
        <div>
          <strong>{world.scenarioTitle}</strong>
          <small>{world.scenarioDescription || `Published opening for ${world.worldTitle}.`}</small>
        </div>
        <OptionSelect label="Opening pace" {...bind(hero, 'openingPace')} options={openingPaces} detail={hero.chosen.openingPace.detail} />
        <OptionSelect label="Relationship preset" {...bind(hero, 'relationshipPreset')} options={relationshipPresets} detail={hero.chosen.relationship.detail} />
      </div>
    </div>
  );
}

export function MoreChoicesSection({ hero, world }: SectionProps) {
  return (
    <details className="rpg-create-section rpg-create-section-world rpg-create-more">
      <summary>More choices</summary>
      <div className="rpg-create-field-grid">
        <RpgMainStoryPremiseField className="rpg-create-field-wide" {...bind(hero, 'mainStoryPremise')} />
        <div>
          <strong>Starting location</strong>
          <small>{world.location}</small>
        </div>
        <BasicSelect label="Difficulty" {...bind(hero, 'difficulty')} options={['story', 'normal', 'hard']} />
        <BasicSelect label="World activity" {...bind(hero, 'worldActivity')} options={['quiet', 'standard', 'busy']} />
        <BasicSelect label="Economy pressure" {...bind(hero, 'economyPressure')} options={['low', 'normal', 'tight']} />
        <BasicSelect label="Combat lethality" {...bind(hero, 'combatLethality')} options={['forgiving', 'normal', 'deadly']} />
        <TextField hero={hero} label="Seed" name="seed" placeholder="Random visible seed" />
      </div>
      <h4>Supported systems</h4>
      <SystemToggles systems={hero.form.systems} onToggle={hero.toggleSystem} />
    </details>
  );
}

/** What the hero starts with: the opening's own kit, and the world's things picked for it. */
function StartingPack({ hero, world }: SectionProps) {
  const picked = (world.startingItems ?? []).filter((item) => hero.form.startingItems.includes(item.id));
  return (
    <div className="rpg-starter-kit">
      <strong>Starting pack</strong>
      <ul>
        <li>The opening's own kit</li>
        {picked.map((item) => (
          <li key={item.id}>{item.name}</li>
        ))}
      </ul>
    </div>
  );
}

export function LaunchPreview({ hero, world }: SectionProps) {
  const { form, chosen } = hero;
  return (
    <aside className="rpg-create-summary" aria-label="Campaign setup summary">
      <div>
        <p className="eyebrow">Launch preview</p>
        <h4>{form.characterName || 'Unnamed'} · {chosen.build.label}</h4>
        <p>{genderLabel(form.pronouns)} · {chosen.background.label}{chosen.path ? ` · ${chosen.path.name}` : ''}</p>
      </div>
      <dl>
        <SummaryRow label="Origin" value={form.origin || chosen.background.label} />
        <SummaryRow label="Driver" value={`${form.motivationPrimary}${form.motivationTarget ? ` → ${form.motivationTarget}` : ''} · ${form.flaw}`} />
        <SummaryRow label="Values" value={form.values || 'agency'} />
        <SummaryRow label="World" value={`${world.worldTitle} · ${world.genre} · ${world.tone}`} />
        <SummaryRow label="Location" value={world.location} />
        <SummaryRow label="Opening" value={`${world.scenarioTitle} · ${chosen.openingPace.label}`} />
        <SummaryRow label="Relationship" value={chosen.relationship.label} />
        {chosen.path ? <SummaryRow label="Path" value={chosen.path.name} /> : null}
        <SummaryRow label="Secondary" value={chosen.activeCapabilities.join(' + ') || 'None selected'} />
        <SummaryRow label="Rules" value={`${form.difficulty} · ${form.worldActivity} · ${form.economyPressure} economy · ${form.combatLethality} combat`} />
        <SummaryRow label="Seed" value={form.seed || 'Random visible seed'} />
      </dl>
      <StartingPack hero={hero} world={world} />
      <div role="group" className="rpg-derived-stats" aria-label="Derived stat preview">
        {statDefinitions.slice(0, 6).map((stat) => (
          <span key={stat.key}>{stat.label}: {chosen.derivedStats[stat.key]}</span>
        ))}
      </div>
    </aside>
  );
}
