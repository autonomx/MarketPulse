import { describe, expect, it } from 'vitest';

import type { LiveCallDiagnosticsReporter } from './live-call-diagnostics-client';
import { appendDeliveryPhrase, createLiveVoiceDeliveryLedger } from './live-voice-delivery-ledger';
import { acceptedSpeculationEvents } from './live-speculation-controller';
import { deliveryTurnLink, recordDeliveryCheckpoint } from './live-voice-unified-audio-controller';

function recordingReporter(): { reporter: LiveCallDiagnosticsReporter; records: Array<[string, Record<string, unknown>]> } {
  const records: Array<[string, Record<string, unknown>]> = [];
  const reporter = {
    record: (event: string, details: Record<string, unknown> = {}) => { records.push([event, details]); },
  } as unknown as LiveCallDiagnosticsReporter;
  return { reporter, records };
}

function ledgerWithPhrases(delivered: number) {
  const ledger = createLiveVoiceDeliveryLedger();
  ['Nice shot.', 'Now watch the left.', 'They push there.'].forEach((text, index) => appendDeliveryPhrase(ledger, index, text));
  ledger.audioDeliveredPhraseCount = delivered;
  ledger.activePhraseIndex = delivered < 3 ? delivered : null;
  ledger.contextDeliveredTextEnd = 10;
  return ledger;
}

describe('delivery checkpoints of a call reply', () => {
  it('names the stopped reply by its chat and turn, and where it was cut, when its turn id never arrived', () => {
    const { reporter, records } = recordingReporter();
    recordDeliveryCheckpoint(reporter, ledgerWithPhrases(1), deliveryTurnLink('response', 'chat:1', 'turn-1'), true);

    expect(records).toHaveLength(1);
    const [event, details] = records[0];
    expect(event).toBe('delivery_checkpoint');
    expect(details).toMatchObject({
      assistant_turn_id: null,
      session_id: 'chat:1',
      user_turn_id: 'turn-1',
      audio_interrupted_phrase_index: 1,
      context_delivered_text_end: 10,
    });
  });

  it('does not mark a reply that played to the end, or one still playing, as cut', () => {
    const { reporter, records } = recordingReporter();
    const link = deliveryTurnLink('response', 'chat:1', 'turn-1');
    recordDeliveryCheckpoint(reporter, ledgerWithPhrases(3), link, true);
    recordDeliveryCheckpoint(reporter, ledgerWithPhrases(1), link);

    expect(records.map(([, details]) => 'audio_interrupted_phrase_index' in details)).toEqual([false, false]);
  });

  it('records nothing for a turn it cannot name', () => {
    const { reporter, records } = recordingReporter();
    recordDeliveryCheckpoint(reporter, ledgerWithPhrases(1), deliveryTurnLink('greeting', 'chat:1', 'turn-1'), true);
    recordDeliveryCheckpoint(reporter, ledgerWithPhrases(1), deliveryTurnLink('response', 'chat:1', null), true);

    expect(records).toEqual([]);
  });

  it('gives a reused speculation the person\'s message under the key the call reads its turn id from', () => {
    const message = { metadata: { assistant_turn_id: 'assistant-turn:1' } };
    const [first] = acceptedSpeculationEvents({ user_message: message, session: {} });

    expect(first).toEqual({ type: 'user_message', message });
  });
});
