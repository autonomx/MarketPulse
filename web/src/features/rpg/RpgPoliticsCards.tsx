import { coins } from './rpgCoins';
import type { RpgCourtCardPreview, RpgPoliticsPreview, RpgPolityCardPreview, RpgPostPreview, RpgWarCardPreview } from './rpgPolitics';

const AUTHORITY_WORDS: Record<string, string> = {
  law: 'Law kept by', market: 'Market run by', customs: 'Customs taken by', occupier: 'Occupied by',
};

function PolityCard({ card }: { card: RpgPolityCardPreview }) {
  return (
    <section aria-label="Who governs here" className="rpg-card rpg-politics-card">
      <div className="rpg-section-heading">
        <p className="eyebrow">Governed by</p>
        {card.legitimacy ? <span>{card.legitimacy.word}: {card.legitimacy.tier}</span> : null}
      </div>
      <h3>{card.sovereign}</h3>
      {card.form ? <p>{card.form}</p> : null}
      {card.differs.length ? (
        <ul aria-label="Other authorities">
          {card.differs.map((row) => <li key={row.authority}>{AUTHORITY_WORDS[row.authority] ?? row.authority} {row.holder}</li>)}
        </ul>
      ) : null}
      {card.holders.length ? (
        <ul aria-label="Offices">
          {card.holders.map((row) => (
            <li key={row.office}><strong>{row.office}</strong> {row.vacant ? 'vacant' : row.name ?? 'someone you have not met'}
              {row.regent ? `, under the regent ${row.regent}` : ''}</li>
          ))}
        </ul>
      ) : null}
      {card.sitting ? (
        <p>
          Sits next on day {card.sitting.day}
          {card.sitting.matter ? `, on ${card.sitting.matter}` : ''}
          {card.sitting.proposals.length ? ` (${card.sitting.proposals.join(' or ')})` : ''}.
        </p>
      ) : null}
      {card.policies.length ? (
        <ul aria-label="Policies here">
          {card.policies.map((row) => <li key={row.policy}>{row.policy.replace(/_/g, ' ')}: {row.value.replace(/_/g, ' ')}</li>)}
        </ul>
      ) : null}
      {card.relations.length ? <p>{card.relations.map((row) => `${row.state} with ${row.with}`).join('; ')}.</p> : null}
      {card.vassalages.length ? <p>{card.vassalages.map((row) => `${row.vassal}, vassal of ${row.liege}`).join('; ')}.</p> : null}
      {card.wars.length ? <p>At war with {card.wars.join(', ')}.</p> : null}
    </section>
  );
}

function PostCard({ post }: { post: RpgPostPreview }) {
  return (
    <section aria-label={`Your post: ${post.office}`} className="rpg-card rpg-politics-card">
      <p className="eyebrow">Your post</p>
      <h3>{post.office}, {post.polity}</h3>
      <dl>
        <dt>Duties</dt><dd>{post.duties}</dd>
        <dt>What it lets you do</dt><dd>{post.lets}</dd>
        <dt>Pay</dt><dd>{post.pay}</dd>
      </dl>
    </section>
  );
}

function CourtCard({ card }: { card: RpgCourtCardPreview }) {
  return (
    <section aria-label={`Your court: ${card.polity}`} className="rpg-card rpg-politics-card">
      <div className="rpg-section-heading">
        <p className="eyebrow">Your court</p>
        <span>{card.office}</span>
      </div>
      <h3>{card.polity}</h3>
      <p>Treasury {coins(card.treasury)}{card.due ? `; ${card.due} payments due this week (${coins(card.dueTotal)})` : ''}.</p>
      {card.matter ? (
        <div aria-label="The matter before you" role="group">
          <p><strong>Day {card.matter.sitting}:</strong> {card.matter.issue}: {card.matter.proposals.join(' or ')}.</p>
          {card.matter.chosen ? <p>You have chosen {card.matter.chosen}.</p> : <p>Decide it at court, or your steward will.</p>}
          <ul aria-label="Where the blocs stand">
            {card.matter.blocs.map((bloc) => <li key={bloc.name}>{bloc.name}: {bloc.stance}</li>)}
          </ul>
        </div>
      ) : null}
      {card.forces.length ? (
        <ul aria-label="Your forces">
          {card.forces.map((force, index) => (
            <li key={`${force.at}-${index}`}>{force.strength} bands at {force.at}, {force.orders}{force.commanded ? ' (yours to command)' : ''}</li>
          ))}
        </ul>
      ) : null}
      {card.orders.length ? (
        <ul aria-label="Standing orders">
          {card.orders.map((order) => <li key={order.issue}>On {order.issue}: {order.proposal}</li>)}
        </ul>
      ) : null}
    </section>
  );
}

function WarCard({ card }: { card: RpgWarCardPreview }) {
  return (
    <section aria-label={`War: ${card.sides.join(' against ')}`} className="rpg-card rpg-politics-card">
      <div className="rpg-section-heading">
        <p className="eyebrow">War</p>
        <span>{card.aim}</span>
      </div>
      <h3>{card.sides[0]} against {card.sides[1]}</h3>
      <p>{card.sides[0]} {card.score[0]}, {card.sides[1]} {card.score[1]}.</p>
      {card.forces.length ? (
        <ul aria-label="Forces you know of">
          {card.forces.map((force, index) => <li key={`${force.side}-${index}`}>{force.side}: {force.strength} bands at {force.at}</li>)}
        </ul>
      ) : null}
      {card.sieges.length ? <p>Under siege: {card.sieges.join(', ')}.</p> : null}
      {card.occupied.length ? <p>Occupied: {card.occupied.join(', ')}.</p> : null}
      {card.captives.length ? <p>Captives: {card.captives.map((row) => `${row.name} (held by ${row.heldBy})`).join(', ')}.</p> : null}
    </section>
  );
}

/** The polity card, a ruler's court cards and the war cards (politics.md, section 21). */
export function RpgPoliticsCards({ politics }: { politics: RpgPoliticsPreview }) {
  return (
    <div className="rpg-politics-cards">
      {politics.here ? <PolityCard card={politics.here} /> : null}
      {politics.heard.length ? (
        <section aria-label="Heard in the street" className="rpg-card rpg-politics-card">
          <p className="eyebrow">Heard</p>
          {politics.heard.map((line) => <blockquote key={line}>{line}</blockquote>)}
        </section>
      ) : null}
      {politics.posts.map((post) => <PostCard key={`${post.polity}|${post.office}`} post={post} />)}
      {politics.courts.map((card) => <CourtCard card={card} key={card.polity} />)}
      {politics.wars.map((card) => <WarCard card={card} key={card.sides.join('|')} />)}
    </div>
  );
}
