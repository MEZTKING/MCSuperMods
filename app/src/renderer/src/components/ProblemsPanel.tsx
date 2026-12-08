import type { Problem, Project } from '@msm/core';
import { CircleAlert, FolderSearch, Info, Sparkles, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { problemThingName } from '../session/plain-problems';
import { plainWordsIn } from '../studios/plain-things';
import { isToFix } from './fix-count';
import { iconButtonClass } from './ui/Button';
import { MoreOptions, rememberedMoreOptions } from './ui/MoreOptions';

function SeverityIcon({ severity }: { severity: Problem['severity'] }) {
  if (severity === 'error') return <CircleAlert size={14} aria-hidden className="text-error" />;
  if (severity === 'warning') {
    return <TriangleAlert size={14} aria-hidden className="text-warning" />;
  }
  return <Info size={14} aria-hidden className="text-muted" />;
}

/** Props of {@link ProblemsPanel}. */
export interface ProblemsPanelProps {
  /** The open mod, to name the thing each problem is on (ADR 0143 D16). */
  project?: Project | null;
  /** Live project problems (load, schema and session problems). */
  problems: readonly Problem[];
  /** Problems of the last export or install. Their `file` is an output path. */
  exportProblems?: readonly Problem[];
  /**
   * Called for a problem that belongs to an element: select it and focus the field (for a
   * function line, the caret goes to the start of the problem's `range` within the line).
   */
  onNavigate?(problem: Problem & { elementId: NonNullable<Problem['elementId']> }): void;
  /** Reveals a project file (`file` is project-relative) in the OS file manager. */
  onReveal?(file: string): void;
  /**
   * Asks the AI helper to explain a live problem (ADR 0041 D8); each row then has an "Explain"
   * button (`problem-explain-<n>`, `n` the row's index). Hidden when absent.
   */
  onExplain?(problem: Problem): void;
}

const LINE_PATH = /^\/lines\/(\d+)$/;

/**
 * A problem's location as shown: `line <n>` (1-based, with the column of `range` when
 * present) for a function line (`/lines/<n>`), else the pointer itself.
 */
export function problemLocation(problem: Problem): string | undefined {
  const path = problem.path;
  if (path === undefined) return undefined;
  const match = LINE_PATH.exec(path);
  if (match === null) return path;
  const line = `line ${Number(match[1]) + 1}`;
  return problem.range === undefined ? line : `${line}:${problem.range.start + 1}`;
}

/**
 * One row (ADR 0143 D16): the thing's name, then the sentence with every id in words and a
 * function's line; the id, file and place in the row's title; with **Show ids and files** open,
 * the id, file, place and the exact message in the row.
 */
function ProblemRow(props: {
  problem: Problem;
  project: Project | null;
  ids: boolean;
  onDisk: boolean;
  onNavigate: ProblemsPanelProps['onNavigate'];
  onReveal: ProblemsPanelProps['onReveal'];
  /** Explains this problem with the AI helper; no button when absent. */
  onExplain?: (() => void) | undefined;
  /** The `problem-explain-<n>` test id of the Explain button. */
  explainTestId?: string;
}) {
  const { problem, onNavigate, onReveal, onExplain, ids } = props;
  const { elementId, file } = problem;
  const location = problemLocation(problem);
  const where = [elementId ?? file, location].filter(Boolean).join(' ');
  const shown = ids ? [elementId, file, location] : [location?.startsWith('line ') && location];
  const text = (
    <>
      <span className="sr-only">{problem.severity}: </span>
      {elementId !== undefined && (
        <b className="mr-1">{problemThingName(props.project, problem)}</b>
      )}
      {shown.map(
        (part) =>
          part && (
            <code key={part} className="mr-1 font-mono text-xs">
              {part}
            </code>
          ),
      )}
      {ids ? problem.message : plainWordsIn(problem.message)}
    </>
  );
  return (
    <li
      className="flex items-start gap-1.5"
      data-testid="problem-row"
      data-severity={problem.severity}
      data-code={problem.code}
    >
      <span className="mt-0.5 shrink-0">
        <SeverityIcon severity={problem.severity} />
      </span>
      {elementId !== undefined && onNavigate !== undefined ? (
        <button
          type="button"
          className="min-h-7 min-w-0 flex-1 cursor-pointer rounded text-left break-words hover:bg-bg"
          title={`Go to the ${location?.startsWith('line ') ? 'line' : 'field'} (${where})`}
          onClick={() => onNavigate({ ...problem, elementId })}
        >
          {text}
        </button>
      ) : (
        <span className="min-w-0 flex-1 break-words" title={where}>
          {text}
        </span>
      )}
      {props.onDisk && file !== undefined && onReveal !== undefined && (
        <button
          type="button"
          className={iconButtonClass}
          aria-label={`Reveal ${file} in folder`}
          title="Reveal in folder"
          onClick={() => onReveal(file)}
        >
          <FolderSearch size={14} aria-hidden />
        </button>
      )}
      {onExplain !== undefined && (
        <button
          type="button"
          className="inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1 rounded px-1 text-xs text-muted hover:bg-bg hover:text-text"
          data-testid={props.explainTestId}
          aria-label={`Explain: ${problem.message}`}
          title="Explain this problem with the AI helper"
          onClick={onExplain}
        >
          <Sparkles size={12} aria-hidden />
          Explain
        </button>
      )}
    </li>
  );
}

/** The More options key of the Problems panel's ids. */
const IDS_KEY = 'problems-ids';

/**
 * The project's problems, plus those of the last export: things to fix (errors and warnings)
 * first, then the tips (ADR 0143 D20); with none, one sentence (D22). The ids, files and exact
 * messages are under **Show ids and files** (D16).
 */
export function ProblemsPanel({
  project = null,
  problems,
  exportProblems = [],
  onNavigate,
  onReveal,
  onExplain,
}: ProblemsPanelProps) {
  const [ids, setIds] = useState(
    () => rememberedMoreOptions(IDS_KEY) ?? window.msmMoreOptionsOpen === true,
  );
  const total = problems.length + exportProblems.length;
  // Rows keep their index in `problems`, so `problem-explain-<n>` names the same problem.
  const list = (fix: boolean | null) => (
    <ul className="flex flex-col gap-1">
      {(fix === null ? exportProblems : problems).map(
        (problem, index) =>
          (fix === null || isToFix(problem) === fix) && (
            <ProblemRow
              key={index}
              problem={problem}
              project={project}
              ids={ids}
              onDisk={fix !== null && problem.elementId === undefined}
              onNavigate={onNavigate}
              onReveal={onReveal}
              {...(fix !== null && onExplain !== undefined
                ? { onExplain: () => onExplain(problem), explainTestId: `problem-explain-${index}` }
                : {})}
            />
          ),
      )}
    </ul>
  );
  const tips = problems.filter((problem) => !isToFix(problem)).length;
  return (
    <section
      aria-label="Problems"
      className="flex flex-col gap-2 p-2"
      data-testid="problems-panel"
      data-ids-ok={ids ? '' : undefined}
    >
      <h2 className="sr-only">Problems ({total})</h2>
      {total === 0 ? (
        <p className="mx-auto max-w-xs p-4 text-center text-base text-muted">
          No problems. Your mod is ready to play.
        </p>
      ) : (
        <>
          {problems.length > tips ? list(true) : <p className="text-muted">Nothing to fix.</p>}
          {tips > 0 && (
            <section aria-label="Tips">
              <h3 className="mb-1 text-xs font-semibold text-muted">Tips ({tips})</h3>
              {list(false)}
            </section>
          )}
          {exportProblems.length > 0 && (
            <section aria-label="Last export" data-testid="export-problems">
              <h3 className="mb-1 text-xs font-semibold text-muted">Last export</h3>
              {list(null)}
            </section>
          )}
          <MoreOptions storageKey={IDS_KEY} label="Show ids and files" onOpenChange={setIds} />
        </>
      )}
    </section>
  );
}
