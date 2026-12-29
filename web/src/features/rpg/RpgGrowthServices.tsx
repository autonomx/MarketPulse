import type { GrowthTree } from './rpgGrowthModel';
import './RpgGrowthServices.css';
import { titleCase } from './rpgUiRecords';

export interface RpgGrowthServicesProps {
  tree: GrowthTree;
  disabled: boolean;
  /** Spends points or asks for a service, as a turn: the reading's choice and the words it is said in. */
  onGrow: (choice: string, words: string) => void;
}

function either(words: string[]): string {
  if (words.length <= 1) return words[0] ?? 'someone';
  return `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`;
}

/** Below the tree: attributes (+1 a point, at most +1 each a level), the world's augments and who installs them,
 * and retraining (ability-trees.md). Who can do a service is whoever of that role is here; the turn decides. */
export function RpgGrowthServices({ disabled, onGrow, tree }: RpgGrowthServicesProps) {
  const { services } = tree;
  const installed = services.augments.filter((augment) => augment.installed).length;
  return (
    <div className="rpg-growth-services">
      <section aria-label="Attributes">
        <p className="eyebrow">Attributes · 1 point for +1, once a level</p>
        <ul className="rpg-growth-attributes">
          {tree.attributes.map((row) => (
            <li className={`rpg-growth-attribute rpg-growth-attribute-${row.state}`} key={row.attribute}>
              <span>{titleCase(row.attribute)}</span>
              <strong>{row.score}</strong>
              <button
                aria-label={`Raise ${row.attribute} by 1`}
                className="rpg-mini-button"
                disabled={disabled || row.state !== 'buy'}
                onClick={() => onGrow(`attribute:${row.attribute}`, `raise ${row.attribute}`)}
                title={row.state === 'buy' ? 'Spend a point' : `Needs ${row.needs.map((need) => need.words).join(', ')}`}
                type="button"
              >
                +1
              </button>
            </li>
          ))}
        </ul>
      </section>

      {services.augments.length ? (
        <section aria-label="Augments">
          <p className="eyebrow">Augments · {installed} of {services.capacity} installed</p>
          <p className="rpg-growth-service-who">
            {services.installer
              ? `${services.installer} can install or remove them here.`
              : `A ${either(services.installerWords)} can install them; an install takes an hour.`}
          </p>
          <ul className="rpg-growth-augments">
            {services.augments.map((augment) => (
              <li className={augment.installed ? 'rpg-growth-augment-installed' : undefined} key={augment.id}>
                <span className="rpg-growth-augment-copy">
                  <strong>{augment.name}</strong>
                  <small>{augment.installed ? 'Installed' : augment.description}</small>
                </span>
                {augment.installed ? (
                  <button
                    className="rpg-mini-button"
                    disabled={disabled || !augment.canRemove}
                    onClick={() => onGrow(`remove:${augment.id}`, `remove my ${augment.name}`)}
                    type="button"
                  >
                    Remove · {augment.price}
                  </button>
                ) : (
                  <button
                    className="rpg-mini-button"
                    disabled={disabled || !augment.canInstall}
                    onClick={() => onGrow(`install:${augment.id}`, `install ${augment.name}`)}
                    type="button"
                  >
                    Install · {augment.price}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {services.teaches.length ? (
        <section aria-label="Lessons">
          <p className="eyebrow">Taught here</p>
          <ul className="rpg-growth-augments">
            {services.teaches.map((lesson) => (
              <li key={lesson.id}>
                <span className="rpg-growth-augment-copy">
                  <strong>{lesson.name}</strong>
                  <small>{lesson.teacher} teaches it in {lesson.hours} hour{lesson.hours === 1 ? '' : 's'}. Points make it yours after that.</small>
                </span>
                <button
                  className="rpg-mini-button"
                  disabled={disabled}
                  onClick={() => onGrow(lesson.choice, `teach me ${lesson.name}`)}
                  type="button"
                >
                  Learn · {lesson.price}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {tree.trail.length ? (
        <section aria-label="Traces">
          <p className="eyebrow">Traces left · three name whoever left them</p>
          <ul className="rpg-growth-augments">
            {tree.trail.map((trail) => (
              <li key={`${trail.who}:${trail.owner}`}>
                <span className="rpg-growth-augment-copy">
                  <strong>{trail.who} · with {trail.owner}</strong>
                  {trail.entries.map((entry, index) => (
                    <small key={index}>{entry.power}, {entry.place}: gone {entry.gone}</small>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label="Retraining">
        <p className="eyebrow">Retraining</p>
        <div className="rpg-growth-respec">
          <p className="rpg-growth-service-who">
            {services.respec.points
              ? `${services.trainer ?? `A ${either(services.trainerWords)}`} can give back all ${services.respec.points} points you spent, for ${services.respec.price} and an evening. Practice stays; augments stay installed.`
              : 'Nothing spent yet: retraining gives back the points you spend.'}
          </p>
          <button
            className="rpg-secondary-button"
            disabled={disabled || !services.respec.offered}
            onClick={() => onGrow('respec', 'retrain me')}
            type="button"
          >
            Retrain{services.respec.points ? ` · ${services.respec.price}` : ''}
          </button>
        </div>
      </section>
    </div>
  );
}
