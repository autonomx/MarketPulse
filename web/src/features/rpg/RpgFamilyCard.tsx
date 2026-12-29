import type { RpgFamilyCardPreview } from './rpgFamily';

const BRANCH_WORDS = { parents: 'Parents', siblings: 'Brothers and sisters', partner: 'Partner', children: 'Children' } as const;
const STAGE_WORDS: Record<string, string> = { infant: 'an infant', young_child: 'a young child', child: 'a child', youth: 'a youth' };

/** The hero's household (family.md, step 7): the home, the children, a small tree of kin, and the family acts. */
export function RpgFamilyCard({ family, onSelectCommand }: { family: RpgFamilyCardPreview; onSelectCommand: (command: string) => void }) {
  return (
    <section aria-label="Family" className="rpg-world-panel-section rpg-family-card">
      {family.home ? (
        <p><strong>Home</strong> {family.home.place}{family.home.keeper ? `, kept by ${family.home.keeper}` : ''}</p>
      ) : null}
      {family.bond ? <p>{family.bond.charAt(0).toUpperCase() + family.bond.slice(1)}</p> : null}
      {family.children.length ? (
        <ul className="rpg-family-children">
          {family.children.map((child, index) => (
            <li key={`${index}:${child.name}`}>
              <strong>{child.unnamed ? 'Your child, not yet named' : child.name}</strong>
              {STAGE_WORDS[child.stage] ? `, ${STAGE_WORDS[child.stage]}` : ''}{child.care ? `: ${child.care}` : ''}
            </li>
          ))}
        </ul>
      ) : null}
      {(Object.keys(family.tree) as Array<keyof typeof BRANCH_WORDS>).map((branch) => (
        <p className="rpg-family-branch" key={branch}><strong>{BRANCH_WORDS[branch]}</strong> {family.tree[branch]?.join(', ')}</p>
      ))}
      {family.carers.length ? <p><strong>Carers</strong> {family.carers.join(', ')}</p> : null}
      {[...family.requests, ...family.feuds].map((line) => <p className="rpg-family-trouble" key={line}>{line}</p>)}
      {family.acts.length ? (
        <div className="rpg-family-acts">
          {family.acts.map((act) => (
            <button className="rpg-secondary-button" key={act.label} onClick={() => onSelectCommand(act.command)} type="button">
              {act.label}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
