import type { RpgPlaySectionsResponse } from './api/rpgWorldPlaySectionsClient';

/**
 * What a published world gives each game system (docs/rpg/design/world-forge.md, 4a): written by its author or World
 * Forge, inferred from its lore when a campaign starts, or missing, which the player will not meet.
 */

export type RpgWorldSystemRow = RpgPlaySectionsResponse['readiness']['systems'][number];

const SYSTEM_NAMES: Record<RpgWorldSystemRow['system'], string> = {
  people: 'People and who they are',
  companions: 'Companions who can join',
  economy: 'Sellers and prices',
  routines: 'Daily routines',
  knowledge: 'What people know',
  pressures: 'Pressures',
  consequences: 'Consequences',
  law: 'Who keeps the peace',
  politics: 'Who governs',
  belief: 'Creeds and cultures',
  brokers: 'Who gives paid work',
  illnesses: 'Illnesses',
  games: 'Games people play',
  professions: 'Trades and recipes',
  travel: 'Ways to travel',
  bestiary: 'Creatures',
  quests: 'Quests and their steps',
  main_story: 'Main story',
  ability_tree: 'Ability tree',
  atlas: 'Maps',
};

const SOURCE_NAMES: Record<RpgWorldSystemRow['source'], string> = {
  written: 'Written',
  inferred: 'From lore',
  missing: 'Missing',
};

function counted(row: RpgWorldSystemRow): string {
  return row.total ? ` (${row.written ?? 0} of ${row.total} written)` : '';
}

export function RpgWorldReadiness({ systems }: { systems: readonly RpgWorldSystemRow[] }) {
  if (!systems.length) return null;
  const missing = systems.filter((row) => row.source === 'missing').length;
  return (
    <section className="rpg-world-readiness" aria-label="What the world gives each system">
      <h3>What it plays</h3>
      <p>{missing ? `${missing} ${missing === 1 ? 'system has' : 'systems have'} nothing in this world yet; a campaign starts without them.` : 'Every system has something to play.'}</p>
      <ul>
        {systems.map((row) => (
          <li className={`is-${row.source}`} key={row.system}>
            <span>{SYSTEM_NAMES[row.system]}</span>
            <small>{SOURCE_NAMES[row.source]}{row.source === 'missing' ? '' : counted(row)}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}
