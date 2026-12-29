export interface RpgDossierRepairFailure {
  topic_id: string;
  entity_id: string;
  error?: string;
}

/** What stopped one entry's rewrite, in words an author can act on. */
export function dossierRepairReason(error: string | undefined): string {
  const text = error ?? '';
  if (text.includes('world_entity_dangling_reference')) return 'the entry points to something this world does not have';
  if (text.includes('dossier_paragraph_too_short')) return 'the model wrote paragraphs that were too short';
  if (text.includes('dossier_word_count')) return 'the model wrote too little text';
  if (text.includes('world_entity_dossier_requires_llm_authored_prose')) return 'the model’s text did not pass the quality check';
  if (text.includes('conflict')) return 'the world changed while the text was being written';
  return 'the text could not be written or saved';
}

/** The result of a repair run: how many were rewritten, and why each of the others was not. */
export function dossierRepairSummary(
  completed: number,
  failed: readonly RpgDossierRepairFailure[],
  titles: ReadonlyMap<string, string>,
): string {
  const saved = `Rewrote ${completed} dossier${completed === 1 ? '' : 's'}.`;
  if (!failed.length) return saved;
  const byReason = new Map<string, string[]>();
  for (const failure of failed) {
    const reason = dossierRepairReason(failure.error);
    byReason.set(reason, [...(byReason.get(reason) ?? []), titles.get(failure.entity_id) ?? failure.entity_id]);
  }
  const reasons = [...byReason].map(([reason, names]) => `${names.join(', ')}: ${reason}.`);
  return `${saved} ${failed.length} kept their current text. ${reasons.join(' ')}`;
}
