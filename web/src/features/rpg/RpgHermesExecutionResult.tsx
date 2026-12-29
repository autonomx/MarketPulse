import type { HermesRpgApprovedFlowResponse } from './api/hermesRpgApprovedFlowClient';
import { asRecord, asTexts, textOrNothing } from './rpgValues';

interface RpgHermesExecutionResultProps {
  result?: HermesRpgApprovedFlowResponse | null;
}

export function RpgHermesExecutionResult({ result }: RpgHermesExecutionResultProps) {
  if (!result) return null;
  const readout = asRecord(result.readout);
  const flow = asRecord(result.flow);
  const flowResult = asRecord(flow.result);
  const rpgResult = asRecord(flowResult.rpg_result);
  const ledgerEntry = asRecord(result.ledger_entry);
  const command = textOrNothing(readout.command_text) ?? textOrNothing(ledgerEntry.command_text) ?? 'No command recorded';
  const turn = rpgResult.turn ?? readout.turn ?? ledgerEntry.turn ?? 'not reported';
  const narration = textOrNothing(rpgResult.narration) ?? textOrNothing(rpgResult.summary) ?? textOrNothing(rpgResult.response) ?? textOrNothing(result.error) ?? 'No result text reported.';
  const systems = asTexts(readout.systems).concat(asTexts(rpgResult.affected_systems));
  const status = result.ok ? 'success' : result.error ? 'failure' : 'blocked';

  return (
    <section className="rpg-card" aria-label="Hermes execution result">
      <div className="rpg-section-heading">
        <p className="eyebrow">Hermes result</p>
        <span>{status}</span>
      </div>
      <div className="rpg-resource-grid">
        <div>
          <span>Command</span>
          <strong>{command}</strong>
        </div>
        <div>
          <span>Turn</span>
          <strong>{String(turn)}</strong>
        </div>
        <div>
          <span>State</span>
          <strong>{result.state_changed ? 'changed' : 'unchanged'}</strong>
        </div>
        <div>
          <span>Ledger</span>
          <strong>{textOrNothing(ledgerEntry.execution_id) ?? 'pending'}</strong>
        </div>
      </div>
      <p className="rpg-scene-copy">{narration}</p>
      <small>{systems.length ? systems.join(', ') : 'Affected systems not reported.'}</small>
    </section>
  );
}
