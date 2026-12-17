/**
 * The status bar's Bedrock count (ADR 0160 D3; B1437): in a Bedrock or Both project, "Bedrock:
 * 41 things go, 3 with changes, 2 left out" from the project's plan (the export's own `plan` in
 * main, counted as the card **What Bedrock gets** counts them), or "Bedrock: counting…" until the
 * first answer; pressing it opens Export for Bedrock, where What Bedrock gets is. Nothing in a
 * Java project (`off`).
 *
 * A lazy chunk, loaded by `start.ts` when a Bedrock or Both project opens, with the plan's store
 * and the element list's badges ({@link javaOnlyBadges}), so a Java project's first paint carries
 * none of it.
 *
 * @packageDocumentation
 */

import type { BedrockPlanState } from './plan-store';

export { bedrockDoor } from '../components/bedrock-test/door';
export { bedrockPlanStore } from './plan-store';

/** The count's words, or `null` when there is nothing to say (a Java project). */
export function statusCountWords(state: BedrockPlanState): string | null {
  if (state.kind === 'off') return null;
  if (state.kind === 'counting') return 'Bedrock: counting…';
  if (state.kind === 'failed') return 'Bedrock: could not count';
  const { goes, changes, leftOut } = state.plan.counts;
  return `Bedrock: ${goes === 1 ? '1 thing goes' : `${goes} things go`}, ${changes} with changes, ${leftOut} left out`;
}

/** The count, a button that opens What Bedrock gets. */
export function StatusCount({
  state,
  onOpen,
}: {
  state: BedrockPlanState;
  /** Opens Export for Bedrock; without it the count is words only. */
  onOpen?: (() => void) | undefined;
}) {
  const words = statusCountWords(state);
  if (words === null) return null;
  const title = state.kind === 'failed' ? state.message : 'See what Bedrock gets';
  return onOpen === undefined ? (
    <span data-testid="status-bedrock" title={title}>
      {words}
    </span>
  ) : (
    <button
      type="button"
      className="min-h-[24px] cursor-pointer text-accent hover:underline"
      data-testid="status-bedrock"
      title={title}
      onClick={onOpen}
    >
      {words}
    </button>
  );
}

/**
 * The element list's badges: each element Bedrock leaves out whole, by `kind|id`, with its reason
 * in words (its first line without a part, else its first line).
 */
export function javaOnlyBadges(state: BedrockPlanState): ReadonlyMap<string, string> {
  const badges = new Map<string, string>();
  if (state.kind !== 'ready') return badges;
  for (const element of state.plan.elements) {
    if (element.status !== 'left-out') continue;
    const line = element.lines.find((entry) => entry.part === undefined) ?? element.lines[0];
    badges.set(`${element.kind}|${element.id}`, line?.words ?? 'Bedrock leaves this out.');
  }
  return badges;
}
