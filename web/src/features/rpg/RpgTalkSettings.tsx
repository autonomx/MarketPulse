import type { RpgChatterView } from './api/rpgChatterClient';
import {
  CHATTER_CHOICES, chatterEvery, setRpgChatterAloud, setRpgChatterAnnounce, setRpgChatterEvery, useRpgChatterSettings,
  type RpgChatterEvery,
} from './rpgChatterSettings';
import { ChoiceRow } from './RpgSettingsRow';
import { chatterTrouble, useRpgChatterView } from './rpgChatterView';

const ON_OFF = [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }];

/** What a choice costs, in words, and where a guest's hour ends. */
export function chatterCost(every: RpgChatterEvery, view: RpgChatterView | undefined): string {
  const perHour = CHATTER_CHOICES.find((choice) => choice.value === every)?.perHour ?? 0;
  if (!perHour) return '';
  const limit = view?.ceiling?.limit;
  if (limit !== undefined && perHour > limit) return `You will reach your ${limit} an hour, and then it rests.`;
  return `About ${perHour} short requests an hour while you play${limit !== undefined ? `, of your ${limit}` : ''}.`;
}

/** What chatter used in the last hour; nothing while it used nothing. */
export function chatterUsed(view: RpgChatterView | undefined): string {
  if (!view?.hour.calls) return '';
  const { calls, tokens, estimated } = view.hour;
  return `In the last hour: ${calls} ${calls === 1 ? 'request' : 'requests'}, ${estimated ? 'about ' : ''}${tokens.toLocaleString('en')} tokens.`;
}

/**
 * Chatter's own settings (docs/rpg/design/npc-chatter.md, 9), at the top of "People talking". They are kept on this
 * device and hold at once: no turn is taken, so none waits to be applied.
 */
export function ChatterSettings({ sessionId }: { sessionId: string }) {
  const settings = useRpgChatterSettings();
  const view = useRpgChatterView(sessionId);
  const every = chatterEvery(settings.every, Boolean(view?.ceiling));
  const told = [chatterTrouble(view), chatterCost(every, view), chatterUsed(view)].filter(Boolean).join(' ');
  return (
    <>
      <ChoiceRow choices={CHATTER_CHOICES.map(({ value, label }) => ({ value, label }))}
        description="Small talk between the people near you, in passing. It gives you nothing and changes nothing. This is how long they are quiet between two conversations. Kept on this device."
        hint={told || undefined} id="rpg-chatter-every" label="Chatter" onChoose={(value) => setRpgChatterEvery(value as RpgChatterEvery)}
        pending={false} value={every} />
      {every === 'off' ? null : (
        <ChoiceRow choices={ON_OFF} description="Each speaks in the voice they have in this campaign, a little quieter than the story, and only while the voices are ready and nothing else is heard. Otherwise the lines are only shown."
          id="rpg-chatter-aloud" label="Speak chatter aloud" onChoose={(value) => setRpgChatterAloud(value === 'on')}
          pending={false} value={settings.aloud ? 'on' : 'off'} />
      )}
      {every === 'off' ? null : (
        <ChoiceRow choices={ON_OFF} description="A screen reader says once that two people are talking nearby. Their lines are there to be read."
          id="rpg-chatter-announce" label="Tell a screen reader when chatter begins"
          onChoose={(value) => setRpgChatterAnnounce(value === 'on')} pending={false} value={settings.announce ? 'on' : 'off'} />
      )}
    </>
  );
}
