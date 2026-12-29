import { useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { loadSettingsProfile } from '../settings';
import {
  rpgWorldLibraryClient, type RpgScenarioSummary, type RpgWorldRevision,
} from './api/rpgWorldLibraryClient';
import { CampaignRules, ruleWords } from './opening/CampaignRules';
import { choicesFrom, choicesSent, type CampaignChoices } from './opening/campaignChoices';
import { RpgSetupHero, RpgSetupPack, RpgSetupStats } from './RpgSetupHero';
import { RpgSetupTabs } from './RpgSetupTabs';
import { SETUP_BUILDS, useRpgSetupHero, type SetupHeroWorld } from './useRpgSetupHero';
import { RpgMainStoryPremiseField, creedChoicesFor, startingItemChoicesFor } from './RpgStartingChoices';
import { RpgWorldOpeningPicker, openingCards } from './RpgWorldOpeningPicker';
import { asList, asRecord, asText, humanizeIdTail } from './rpgValues';
import { setupRefusal } from './rpgWorldNextStep';
import { latestScenarioRevision, matchingRelease } from './rpgWorldAuthoringData';

type WorldDetail = Awaited<ReturnType<typeof rpgWorldLibraryClient.detail>>;

/** A new campaign in a world with openings to play: where it begins, who the hero is, and how it is played. */
export function RpgSetupForm({ detail, onEditWorld, onSessionLaunched, scenarios }: {
  detail: WorldDetail;
  onEditWorld: () => void;
  onSessionLaunched: (sessionId: string) => void;
  scenarios: RpgScenarioSummary[];
}) {
  const { world } = detail;
  const [pickedId, setPickedId] = useState('');
  const scenario = scenarios.find((one) => one.id === pickedId) ?? scenarios[0];
  const revisionOf = (id: string) => latestScenarioRevision(detail.scenario_revisions[id] ?? []);
  const revision = revisionOf(scenario.id);
  const release = matchingRelease(detail.releases ?? [], revision);
  const certification = asRecord(asRecord(release?.document).certification);
  const isReady = Boolean(revision && release && certification.launch_ready);
  const opening = asRecord(revision?.document);

  const heroWorld: SetupHeroWorld = {
    readyMade: asList(opening.protagonist_options).map(asRecord),
    paths: detail.hero_paths,
    items: startingItemChoicesFor(detail.revisions, revision?.world_revision),
    creeds: creedChoicesFor(detail.revisions, revision?.world_revision, asText(opening.starting_location_id)),
  };
  const hero = useRpgSetupHero(heroWorld);

  // The player's own defaults from Settings, until something is changed here.
  const saved = useQuery({
    queryKey: ['feature', 'rpg', 'new-campaign-defaults'],
    queryFn: () => loadSettingsProfile().then((answer) => choicesFrom(answer.profile), () => choicesFrom()),
  });
  const [changed, setChanged] = useState<CampaignChoices | null>(null);
  const choices = changed ?? saved.data ?? choicesFrom();
  const { rules } = choices;

  const launch = useMutation({
    mutationFn: async () => {
      if (!revision || !release) throw new Error('This opening is not ready to be played.');
      const { gameplay, features, ...story } = choicesSent(choices);
      const result = await rpgWorldLibraryClient.launchScenario(scenario.id, revision.revision, {
        world_id: world.id,
        world_revision: revision.world_revision,
        world_release: release.release,
        player: hero.player,
        gameplay: {
          campaign_template: asText(world.metadata.campaign_template, world.genre),
          genre: world.genre,
          tone: world.tone,
          ...gameplay,
          ...story,
          ...hero.gameplay,
        },
        features: { ...features },
      });
      if (!result.ok || !result.session_id) throw new Error(result.error ?? 'Campaign launch did not return a session.');
      return result.session_id;
    },
    onSuccess: (sessionId) => onSessionLaunched(sessionId),
  });

  const pickOpening = (id: string) => {
    setPickedId(id);
    hero.takeReadyMade(''); // another opening's ready-made heroes are not this one's
  };
  const hasPack = heroWorld.items.length > 0;
  const heroWords = [
    hero.form.name.trim() || 'No name yet',
    SETUP_BUILDS.find((build) => build.id === hero.form.build)?.title ?? humanizeIdTail(hero.form.build),
    hero.path?.name,
  ].filter(Boolean).join(' · ');

  const [step, setStep] = useState('opening');
  const start = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // The browser can't point at a field in a tab that isn't shown, so its tab is opened first.
    const wrong = Array.from(event.currentTarget.elements)
      .find((one): one is HTMLInputElement => one instanceof HTMLInputElement && !one.validity.valid);
    if (!wrong) return launch.mutate();
    flushSync(() => setStep(wrong.closest<HTMLElement>('[data-step]')?.dataset.step ?? step));
    wrong.reportValidity();
  };

  return (
    <form className="rpg-setup-form" noValidate onSubmit={start}>
      <RpgSetupTabs
        shown={step}
        onShow={setStep}
        steps={[
          {
            id: 'opening',
            title: 'The opening',
            content: <RpgWorldOpeningPicker cards={openingCards(scenarios, revisionOf, detail.topics ?? [])} value={scenario.id} onChange={pickOpening} />,
          },
          { id: 'hero', title: 'Your hero', content: <RpgSetupHero hero={hero} world={heroWorld} worldId={world.id} /> },
          { id: 'stats', title: 'Build and stats', content: <RpgSetupStats hero={hero} world={heroWorld} /> },
          ...(hasPack ? [{ id: 'pack', title: 'Your pack', content: <RpgSetupPack hero={hero} world={heroWorld} /> }] : []),
          {
            id: 'play',
            title: 'How it is played',
            content: (
              <>
                <p>These begin as your own defaults from Settings.</p>
                <div className="rpg-campaign-form-grid">
                  <CampaignRules isExplained rules={rules} onChange={(change) => setChanged({ ...choices, rules: { ...rules, ...change } })} />
                  <RpgMainStoryPremiseField
                    className="rpg-campaign-field-wide"
                    value={choices.premise}
                    onChange={(premise) => setChanged({ ...choices, premise })}
                  />
                </div>
              </>
            ),
          },
        ]}
      />
      <aside className="rpg-setup-summary">
        <section className="rpg-campaign-launch-review" aria-label="Your campaign">
          <h3>Your campaign</h3>
          <dl>
            <SummaryRow label="Opening" value={scenario.title} />
            <SummaryRow label="Hero" value={heroWords} />
            <SummaryRow label="Stats" value={hero.stats.summary} />
            {hasPack ? <SummaryRow label="Added to the pack" value={hero.items.map((item) => item.name).join(', ') || 'Nothing yet'} /> : null}
            <SummaryRow label="Main story" value={choices.premise.trim() ? 'Your own' : "The world's own"} />
            <SummaryRow
              label="Play"
              value={[`${ruleWords(rules, 'difficulty')} difficulty`, `${ruleWords(rules, 'worldActivity').toLowerCase()} world`,
                rules.permadeath ? 'death ends the campaign' : ''].filter(Boolean).join(', ')}
            />
          </dl>
          <details>
            <summary>World version</summary>
            <p>{release && revision ? `Revision ${revision.world_revision}, release ${release.release}. ` : ''}{howItPlays(detail.revisions ?? [], revision?.world_revision)}</p>
          </details>
        </section>
        <div className="rpg-setup-launch">
          {isReady ? null : <NotReady missing={asList(certification.missing_requirements)} onEditWorld={onEditWorld} />}
          {launch.error ? <p className="rpg-setup-launch-error" role="alert">{launchErrorText(launch.error)}</p> : null}
          <button className="rpg-primary-button" type="submit" disabled={!isReady || launch.isPending}>
            {launch.isPending ? 'Starting…' : 'Start the campaign'}
          </button>
        </div>
      </aside>
    </form>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}

/** Why the chosen opening can't be started, and the way to the world it is about. */
function NotReady({ missing, onEditWorld }: { missing: unknown[]; onEditWorld: () => void }) {
  const names = missing.map((one) => humanizeIdTail(asText(one))).filter(Boolean);
  return (
    <div role="status">
      <p>This opening can't be started yet.{names.length ? ` Its world still needs: ${names.join(', ')}.` : ''}</p>
      <button className="rpg-secondary-button" type="button" onClick={onEditWorld}>Open this world</button>
    </div>
  );
}

/** How the world plays (RQ-4.1): the sections its author wrote, and those taken from its lore. */
function howItPlays(revisions: RpgWorldRevision[], worldRevision: number | undefined): string {
  const readiness = revisions.find((row) => row.revision === worldRevision)?.play_sections;
  if (!readiness) return '';
  const words = (sections: string[]) => sections.map((section) => section.replace(/_/g, ' ')).join(', ');
  const written = Object.entries(readiness).filter(([, source]) => source === 'authored').map(([section]) => section);
  if (!written.length) return "How it plays comes from the world's lore.";
  const derived = Object.keys(readiness).filter((section) => !written.includes(section));
  return `Its author wrote ${words(written)}.${derived.length ? ` From its lore: ${words(derived)}.` : ''}`;
}

/** Why a launch was refused, in words. */
function launchErrorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes('world_revision_authorship_untrusted')) {
    return 'This world was made in another Omnix. Review and adopt it first: in Worlds, choose Review & adopt on its card.';
  }
  const refusal = setupRefusal(error, 'The campaign could not be started.');
  return [refusal.text, ...refusal.problems.map((problem) => problem.text)].join(' ');
}
