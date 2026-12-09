/**
 * The card of a plan the AI helper read from photos (ADR 0145 D6 part 2; brief B1124), above
 * the AI helper's tray: **A building from your photos**, the plan in plain words, the helper's
 * note and **Open in the plan editor**. Until the building view shows a plan (B1127), the
 * card's words are its picture. Lazy with `photo-run.ts`, which mounts it.
 *
 * Test ids: `ai-building-plan` with `-lines`, `-note`, `-open` and `-discard`.
 *
 * @packageDocumentation
 */

import { Button, primaryButtonClass } from '../ui/Button';
import {
  BUILDING_PLAN_CARD_WORDS,
  buildingPlanLines,
  discardBuildingPlan,
  useBuildingPlanStore,
} from './building-plan-card';

/** The card; nothing while the project has no proposed plan. */
export function AiBuildingPlanCard({ root }: { root: string }) {
  const proposal = useBuildingPlanStore((state) => state.plans[root]);
  const editor = useBuildingPlanStore((state) => state.editor);
  if (proposal === undefined) return null;
  const words = BUILDING_PLAN_CARD_WORDS;
  return (
    <section
      className="flex flex-col gap-1.5 border-t border-border p-2 text-sm"
      aria-label={words.title}
      data-testid="ai-building-plan"
    >
      <h3 className="m-0 text-sm font-semibold">{words.title}</h3>
      <ul className="m-0 list-none p-0" data-testid="ai-building-plan-lines">
        {buildingPlanLines(proposal.plan).map((line, index) => (
          <li key={`${index}:${line}`} className={index === 0 ? 'font-medium' : 'text-muted'}>
            {line}
          </li>
        ))}
      </ul>
      {proposal.note !== '' && (
        <p className="m-0 text-xs [overflow-wrap:anywhere]" data-testid="ai-building-plan-note">
          <span className="text-muted">{words.noteLabel}</span> {proposal.note}
        </p>
      )}
      <p className="m-0 text-xs text-muted">{words.rough}</p>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          className={primaryButtonClass}
          data-testid="ai-building-plan-open"
          disabled={editor === null}
          onClick={() => editor?.(proposal, root)}
        >
          {words.open}
        </button>
        <Button data-testid="ai-building-plan-discard" onClick={() => discardBuildingPlan(root)}>
          {words.discard}
        </Button>
      </div>
    </section>
  );
}
