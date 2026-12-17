import type { Problem } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import type { ReactNode } from 'react';
import type { SessionSnapshot } from '../session/project-session';
import { plainWordsIn } from '../studios/plain-things';
import { fixCounts } from './fix-count';

/** "1 thing to fix", "3 things to fix", or `null` for none (plan B703). */
export function thingsToFixWords(count: number): string | null {
  if (count <= 0) return null;
  return count === 1 ? '1 thing to fix' : `${count} things to fix`;
}

/**
 * The mod's name, whether it is saved, the Minecraft it is for (ADR 0037 D4, plan B703: "For
 * Minecraft <version>" with a "snapshot" badge where it is one, and "(older version)" on an older
 * one, ADR 0158 D3), undo and redo in words and the
 * number of things to fix, all in plain words (the folder is reached by Show in folder on Home's
 * Your mods). Messages go to toasts. When a newer Minecraft is ready for the mod (ADR 0136 D5),
 * a small "X is ready" mark beside the version opens the report (`project-target-newer`).
 * The count is {@link fixCounts}'s (ADR 0143 D20), the same as Things to fix and the Problems
 * tab; with a mod open and nothing to fix it says "Nothing to fix". Beside the saved state, the
 * **History** link opens the mod's timeline (ADR 0153 D5; B1278) when the window keeps history.
 * In a Bedrock or Both project, the add-on's count follows the version (ADR 0160 D3; B1437).
 */
export function StatusBar({
  snapshot,
  target = null,
  newer = null,
  exportProblems = [],
  onHistory,
  bedrock = null,
  together = null,
}: {
  snapshot: SessionSnapshot;
  /** The last export's problems, counted with the live ones. */
  exportProblems?: readonly Problem[];
  /** The open project's target; shown only while a project is open. */
  target?: TargetFacts | null;
  /** A newer Minecraft the mod's report is ready for (its version, and opening the report). */
  newer?: { readonly mcVersion: string; readonly onOpen: () => void } | null;
  /** Opens the mod's timeline; without it the link is left out. */
  onHistory?: (() => void) | undefined;
  /** In a Bedrock or Both project, the add-on's count (`bedrock-project/StatusCount.tsx`). */
  bedrock?: ReactNode;
  /** Working together's line ("Working together with Ann and Ben", ADR 0162; B1481). */
  together?: string | null;
}) {
  const toFix = thingsToFixWords(fixCounts(snapshot.problems, exportProblems).toFix);
  const project = snapshot.project;
  return (
    <footer className="flex min-h-[28px] items-center gap-4 border-t border-border bg-panel px-2 py-0.5 text-xs text-muted">
      <span className="min-w-0 truncate" data-testid="status-mod-name" title={project?.name}>
        {project === null ? 'No mod is open' : project.name}
      </span>
      {project !== null && <span>{snapshot.dirty ? 'Not saved yet' : 'Saved'}</span>}
      {together !== null && <span data-testid="status-together">{together}</span>}
      {project !== null && onHistory !== undefined && (
        <button
          type="button"
          className="min-h-[24px] cursor-pointer text-accent hover:underline"
          data-testid="status-history"
          onClick={onHistory}
        >
          History
        </button>
      )}
      {project !== null && target !== null && (
        <span className="flex items-center gap-1" data-testid="project-target">
          For Minecraft {target.mcVersion}
          {target.support === 'older' && ' (older version)'}
          {target.channel === 'snapshot' && (
            <span
              className="rounded border border-border px-1 text-xs"
              data-testid="project-target-snapshot"
            >
              snapshot
            </span>
          )}
          {newer !== null && (
            <button
              type="button"
              className="inline-flex min-h-[24px] cursor-pointer items-center rounded border border-accent px-1.5 text-xs text-accent hover:underline"
              aria-label={`Minecraft ${newer.mcVersion} is ready for this mod: see what changes`}
              data-testid="project-target-newer"
              onClick={newer.onOpen}
            >
              {newer.mcVersion} is ready
            </button>
          )}
        </span>
      )}
      {project !== null && bedrock}
      {snapshot.undoLabel !== undefined && <span>Undo: {plainWordsIn(snapshot.undoLabel)}</span>}
      {snapshot.redoLabel !== undefined && <span>Redo: {plainWordsIn(snapshot.redoLabel)}</span>}
      {toFix !== null ? (
        <span className="ml-auto" data-testid="status-things-to-fix">
          {toFix}
        </span>
      ) : (
        project !== null && (
          <span className="ml-auto" data-testid="status-nothing-to-fix">
            Nothing to fix
          </span>
        )
      )}
    </footer>
  );
}
