/**
 * "Things to fix" (ADR 0083 D5): Very easy mode's strip in place of the Problems panel. One line
 * per error in plain words (`session/plain-problems.ts`), naming the thing by its display name,
 * with "Show me" (opens the thing at the field) and "Fix it" where one step fixes it; codes the
 * table lacks read "Something in <thing> needs fixing" with "Show details" for the original
 * message. Errors and warnings are things to fix, counted by `fix-count.ts` as the status bar and
 * the Problems tab count them (ADR 0143 D20); the rest is folded under "Tips". With nothing to
 * fix and nothing else to say the band is not drawn: only a status line for screen readers
 * stays (the status bar says "Nothing to fix"). With the AI helper, each row also offers
 * "Ask the helper" (ADR 0125 D11), which opens the helper with the problem attached and sends
 * nothing. Presentational: the host opens things, runs the fixes and asks the helper.
 *
 * After a move to another Minecraft version (ADR 0136 D6, B818) a group **After moving to
 * Minecraft X** lists what the move's report said the user must change and is still open
 * (`session.openUpgradeItems()`): each item checks itself, so it leaves the group when fixed; an
 * item with no check of its own has a **Done** box. **What changed when I moved** reopens the
 * saved report. Problems the group shows are not repeated in the lists below it. One `note` may
 * sit above everything (the notice that a newer Minecraft is ready, ADR 0136 D5, B817); it is
 * never an error.
 *
 * Plugins (ADR 0137 D2 `fixes` and `hooks`, D5, D14; B847): a problem whose code a running
 * plugin explains (`pluginFixes`) reads as the plugin's own sentence, says which plugin it comes
 * from, and has Show me and the plugin's Fix it (`onPluginFix`). What plugins' hooks suggest
 * (`suggestions`) is listed as "<plugin> suggests …" with **Do it** and **No thanks**; it is never
 * applied by itself and is not counted as something to fix.
 *
 * In a mod made for Bedrock or for both (ADR 0160 D3, B1436), a lazy feed (`bedrock-project/`)
 * adds a warning for each part Bedrock leaves out or changes (`bedrock.left-out`, **Show me** to
 * its field) and the names Bedrock does not take (`bedrock.identifier`, with **Fix it** through
 * the rename with references where a name Bedrock takes is free). A Java mod loads nothing.
 *
 * @packageDocumentation
 */

import { type Problem, type Project, problemKey, type UpgradeTodoItem } from '@msm/core';
import { CircleAlert, CircleArrowUp, Lightbulb } from 'lucide-react';
import { type ReactNode, Suspense, useState } from 'react';
import type { BedrockFix } from '../bedrock-project/FieldNote';
import type { BedrockNotesSession } from '../bedrock-project/notes';
import {
  PLAIN_FIX_LABELS,
  type PlainFix,
  type PlainProblem,
  plainProblem,
} from '../session/plain-problems';
import { BedrockNotes, bedrockOf } from './EditorArea';
import { fixCounts, isToFix, uniqueProblems } from './fix-count';
import { problemThingWords } from './kind-words';
import { todoItemHint, todoItemText } from './upgrade/sentences';

export { uniqueProblems };

/** A plugin's words and Fix it for one of its own problem codes (`collectPluginFixes`). */
export interface PluginFixRow {
  readonly pluginName: string;
  /** What is wrong, in one plain sentence. */
  readonly sentence: string;
  /** The Fix it button's label. */
  readonly button: string;
}

/** A suggestion of a plugin's hook waiting for the user. */
export interface PluginSuggestionRow {
  readonly id: string;
  /** "<plugin> suggests …" (`suggestionLine`). */
  readonly line: string;
}

/**
 * The After moving group (ADR 0136 D6): the open items of the newest saved move, as
 * `session.openUpgradeItems()` gives them.
 */
export interface AfterMovingGroup {
  /** The saved move's folder (`SavedUpgrade.folder`), for ticks and for reopening its report. */
  folder: string;
  /** The Minecraft version the mod moved to. */
  mcVersion: string;
  /** The items still open, in the report's order. */
  items: readonly UpgradeTodoItem[];
}

/** Props of {@link ThingsToFix}. */
export interface ThingsToFixProps {
  project: Project | null;
  /** The live problems and the last Play or Share problems; duplicates are shown once. */
  problems: readonly Problem[];
  /** Opens the thing a problem is on, at its field. */
  onShow(problem: Problem): void;
  /** Runs a one-step fix; without it no "Fix it" buttons are shown. */
  onFix?(problem: Problem, fix: PlainFix): void;
  /** Opens the AI helper with the problem attached (sends nothing); without it no "Ask the helper". */
  onAsk?(problem: Problem): void;
  /** The After moving group; absent or `null` (or with no items) shows none. */
  afterMoving?: AfterMovingGroup | null;
  /** Ticks or unticks an item that has no check of its own (`session.setUpgradeItemTicked`). */
  onTickUpgradeItem?(folder: string, itemId: string, ticked: boolean): void;
  /** Reopens the saved report of a move (**What changed when I moved**). */
  onOpenMoveReport?(folder: string): void;
  /** One note above the list (ADR 0136 D5: a newer Minecraft is ready); never an error. */
  note?: ReactNode;
  /** Plugins' words for their own problem codes, by code (B847). */
  pluginFixes?: ReadonlyMap<string, PluginFixRow>;
  /** Fix it on a plugin's problem; without it a plugin's problem has no Fix it. */
  onPluginFix?(problem: Problem): void;
  /** What plugins' hooks suggest, oldest first (B847). */
  suggestions?: readonly PluginSuggestionRow[];
  /** **Do it** (`true`) or **No thanks** (`false`) on a suggestion. */
  onSuggestion?(id: string, doIt: boolean): void;
  /**
   * The project session, for Bedrock's lines in a mod made for Bedrock or for both (ADR 0160 D3);
   * absent, or in a Java mod, there are none.
   */
  bedrock?: BedrockNotesSession | undefined;
  /** Bedrock names' **Fix it**, by problem (given by the Bedrock lines' chunk). */
  bedrockFixes?: ReadonlyMap<Problem, BedrockFix>;
}

/**
 * The After moving group of `session.openUpgradeItems()`'s answer (the newest saved move and its
 * open items), or `null` when there is none.
 */
export function afterMovingGroup(
  open: {
    upgrade: { folder: string; to: { mcVersion: string } };
    items: readonly UpgradeTodoItem[];
  } | null,
): AfterMovingGroup | null {
  if (open === null || open.items.length === 0) return null;
  return { folder: open.upgrade.folder, mcVersion: open.upgrade.to.mcVersion, items: open.items };
}

/** The label of the After moving group's button that reopens the saved report. */
export const WHAT_CHANGED_WHEN_I_MOVED = 'What changed when I moved';

/** The label of the row's button that asks the AI helper about the problem. */
export const ASK_THE_HELPER = 'Ask the helper';

const linkClass =
  'inline-flex min-h-7 cursor-pointer items-center rounded px-1.5 text-xs text-accent underline-offset-2 hover:underline';

function Row(props: {
  project: Project | null;
  problem: Problem;
  testId: string;
  onShow(problem: Problem): void;
  onFix?: ((problem: Problem, fix: PlainFix) => void) | undefined;
  onAsk?: ((problem: Problem) => void) | undefined;
  /** The plugin's words and Fix it, when a plugin explains this problem's code. */
  pluginFix?: PluginFixRow | undefined;
  onPluginFix?: ((problem: Problem) => void) | undefined;
  /** Words in place of the problem table's (the After moving group's own). */
  text?: string;
  /** A Bedrock name's **Fix it** (ADR 0160 D3). */
  bedrockFix?: BedrockFix | undefined;
  /** More under the row's line (a hint, a Done box). */
  children?: ReactNode;
}) {
  const { problem, testId } = props;
  const [details, setDetails] = useState(false);
  const table = plainProblem(problem, problemThingWords(props.project, problem));
  const pluginFix = props.text === undefined ? props.pluginFix : undefined;
  const plain: PlainProblem =
    props.text !== undefined
      ? { ...table, text: props.text }
      : pluginFix !== undefined
        ? { text: `${pluginFix.sentence} (from ${pluginFix.pluginName})`, known: true }
        : table;
  // One Fix it: a Bedrock name's (ADR 0160 D3), else the table's one step.
  const plainFix = pluginFix === undefined && props.onFix ? plain.fix : undefined;
  const fix: BedrockFix | undefined =
    props.bedrockFix ??
    (plainFix && {
      label: PLAIN_FIX_LABELS[plainFix],
      run: () => props.onFix?.(problem, plainFix),
    });
  return (
    <li className="flex flex-col gap-0.5" data-testid={testId} data-code={problem.code}>
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-sm" data-testid={`${testId}-text`}>
          {plain.text}
        </span>
        {problem.elementId !== undefined && (
          <button
            type="button"
            className={linkClass}
            data-testid={`${testId}-show`}
            onClick={() => props.onShow(problem)}
          >
            Show me
          </button>
        )}
        {pluginFix !== undefined && props.onPluginFix !== undefined && (
          <button
            type="button"
            className={linkClass}
            data-testid={`${testId}-fix`}
            data-plugin-fix="true"
            onClick={() => props.onPluginFix?.(problem)}
          >
            Fix it: {pluginFix.button}
          </button>
        )}
        {fix !== undefined && (
          <button
            type="button"
            className={linkClass}
            data-testid={`${testId}-fix`}
            title={fix.title}
            onClick={fix.run}
          >
            Fix it: {fix.label}
          </button>
        )}
        {!plain.known && (
          <button
            type="button"
            className={linkClass}
            aria-expanded={details}
            data-testid={`${testId}-details`}
            onClick={() => setDetails((open) => !open)}
          >
            {details ? 'Hide details' : 'Show details'}
          </button>
        )}
        {props.onAsk !== undefined && (
          <button
            type="button"
            className={linkClass}
            data-testid={`${testId}-ask`}
            onClick={() => props.onAsk?.(problem)}
          >
            {ASK_THE_HELPER}
          </button>
        )}
      </div>
      {props.children}
      {details && (
        <p className="pl-2 text-muted text-xs" data-testid={`${testId}-message`}>
          {problem.message}
        </p>
      )}
    </li>
  );
}

/** The After moving group: one row per open item, with its hint and, when it needs one, Done. */
function AfterMoving(props: {
  group: AfterMovingGroup;
  project: Project | null;
  onShow(problem: Problem): void;
  onFix?: ((problem: Problem, fix: PlainFix) => void) | undefined;
  onAsk?: ((problem: Problem) => void) | undefined;
  onTick?: ((folder: string, itemId: string, ticked: boolean) => void) | undefined;
  onOpenReport?: ((folder: string) => void) | undefined;
}) {
  const { group } = props;
  return (
    <section
      aria-label={`After moving to Minecraft ${group.mcVersion}`}
      className="flex flex-col gap-1"
      data-testid="things-to-fix-after-moving"
    >
      <h3 className="flex flex-wrap items-center gap-1 text-sm">
        <CircleArrowUp size={12} aria-hidden />
        <span data-testid="things-to-fix-after-moving-title">
          {`After moving to Minecraft ${group.mcVersion} (${group.items.length})`}
        </span>
        {props.onOpenReport !== undefined && (
          <button
            type="button"
            className={linkClass}
            data-testid="things-to-fix-after-moving-report"
            onClick={() => props.onOpenReport?.(group.folder)}
          >
            {WHAT_CHANGED_WHEN_I_MOVED}
          </button>
        )}
      </h3>
      <ul className="flex flex-col gap-1">
        {group.items.map((item, index) => {
          const testId = `things-to-fix-after-moving-${index}`;
          const hint = todoItemHint(item, group.items[index - 1]);
          return (
            <Row
              key={item.id}
              project={props.project}
              problem={item.problem}
              testId={testId}
              text={todoItemText(item, props.project, group.mcVersion)}
              onShow={props.onShow}
              onFix={props.onFix}
              onAsk={props.onAsk}
            >
              {hint !== null && (
                <p className="pl-2 text-muted text-xs" data-testid={`${testId}-hint`}>
                  {hint}
                </p>
              )}
              {item.check === 'manual' && props.onTick !== undefined && (
                <label className="flex items-center gap-1 pl-2 text-xs">
                  <input
                    type="checkbox"
                    data-testid={`${testId}-done`}
                    onChange={(event) =>
                      props.onTick?.(group.folder, item.id, event.currentTarget.checked)
                    }
                  />
                  Done
                </label>
              )}
            </Row>
          );
        })}
      </ul>
    </section>
  );
}

/** The "Things to fix" strip; in a mod made for Bedrock, with Bedrock's lines. */
export function ThingsToFix(props: ThingsToFixProps) {
  // A mod made for Bedrock or for both (ADR 0160 D3): the band with Bedrock's lines, lazily.
  const session = bedrockOf(props.bedrock, props.project);
  const band = <ThingsToFixBand {...props} />;
  return session ? (
    <Suspense fallback={band}>
      <BedrockNotes slot="things" session={session} band={ThingsToFixBand} props={props} />
    </Suspense>
  ) : (
    band
  );
}

/** The band itself, over the problems it is given. */
export function ThingsToFixBand(props: ThingsToFixProps) {
  const group =
    props.afterMoving !== undefined &&
    props.afterMoving !== null &&
    props.afterMoving.items.length > 0
      ? props.afterMoving
      : null;
  // The group's problems are shown once, in the group.
  const inGroup = new Set(group?.items.map((item) => problemKey(item.problem)) ?? []);
  const unique = uniqueProblems(props.problems).filter(
    (problem) => !inGroup.has(problemKey(problem)),
  );
  const errors = unique.filter(isToFix);
  const tips = unique.filter((problem) => !isToFix(problem));
  const count = fixCounts(props.problems).toFix;
  const note = props.note !== undefined && props.note !== null;
  const suggestions = props.suggestions ?? [];
  if (count === 0 && group === null && !note && suggestions.length === 0) {
    return (
      <section aria-label="Things to fix" data-testid="things-to-fix" className="sr-only">
        <h2>Nothing to fix</h2>
        <p data-testid="things-to-fix-none">Everything is ready to play.</p>
      </section>
    );
  }
  return (
    <section
      aria-label="Things to fix"
      data-testid="things-to-fix"
      className="flex max-h-48 flex-col gap-1 overflow-auto border-t border-border bg-panel px-3 py-2"
    >
      <h2 className="flex items-center gap-1 font-medium text-sm">
        <CircleAlert size={14} aria-hidden />
        {count === 0 ? 'Nothing to fix' : `Things to fix (${count})`}
      </h2>
      {note && <div data-testid="things-to-fix-note">{props.note}</div>}
      {group !== null && (
        <AfterMoving
          group={group}
          project={props.project}
          onShow={props.onShow}
          onFix={props.onFix}
          onAsk={props.onAsk}
          onTick={props.onTickUpgradeItem}
          onOpenReport={props.onOpenMoveReport}
        />
      )}
      {count === 0 && group === null ? (
        <p className="text-muted text-xs" data-testid="things-to-fix-none">
          Everything is ready to play.
        </p>
      ) : errors.length === 0 ? null : (
        <ul className="flex flex-col gap-1">
          {errors.map((problem, index) => (
            <Row
              key={`${problem.code}-${problem.elementKind ?? ''}${problem.elementId ?? ''}-${problem.path ?? ''}-${index}`}
              project={props.project}
              problem={problem}
              testId={`things-to-fix-${index}`}
              onShow={props.onShow}
              onFix={props.onFix}
              onAsk={props.onAsk}
              pluginFix={props.pluginFixes?.get(problem.code)}
              onPluginFix={props.onPluginFix}
              bedrockFix={props.bedrockFixes?.get(problem)}
            />
          ))}
        </ul>
      )}
      {suggestions.length > 0 && (
        <section
          aria-label="Suggestions"
          className="flex flex-col gap-1"
          data-testid="things-to-fix-suggestions"
        >
          <ul className="flex flex-col gap-1">
            {suggestions.map((suggestion, index) => (
              <li
                key={suggestion.id}
                className="flex flex-wrap items-center gap-1"
                data-testid={`things-to-fix-suggestion-${index}`}
              >
                <Lightbulb size={12} aria-hidden />
                <span className="text-sm" data-testid={`things-to-fix-suggestion-${index}-text`}>
                  {suggestion.line}
                </span>
                {props.onSuggestion !== undefined && (
                  <>
                    <button
                      type="button"
                      className={linkClass}
                      data-testid={`things-to-fix-suggestion-${index}-do`}
                      onClick={() => props.onSuggestion?.(suggestion.id, true)}
                    >
                      Do it
                    </button>
                    <button
                      type="button"
                      className={linkClass}
                      data-testid={`things-to-fix-suggestion-${index}-no`}
                      onClick={() => props.onSuggestion?.(suggestion.id, false)}
                    >
                      No thanks
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {tips.length > 0 && (
        <details data-testid="things-to-fix-tips">
          <summary className="flex min-h-7 cursor-pointer items-center gap-1 text-muted text-xs">
            <Lightbulb size={12} aria-hidden />
            Tips ({tips.length})
          </summary>
          <ul className="mt-1 flex flex-col gap-1">
            {tips.map((problem, index) => (
              <Row
                key={`${problem.code}-${problem.elementKind ?? ''}${problem.elementId ?? ''}-${problem.path ?? ''}-${index}`}
                project={props.project}
                problem={problem}
                testId={`things-to-fix-tip-${index}`}
                onShow={props.onShow}
                onFix={props.onFix}
                onAsk={props.onAsk}
                pluginFix={props.pluginFixes?.get(problem.code)}
                onPluginFix={props.onPluginFix}
              />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
