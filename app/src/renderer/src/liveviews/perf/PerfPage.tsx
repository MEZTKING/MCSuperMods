/**
 * **Will it slow the game?** (ADR 0154 D1, D4, D5, D8, D10; B1291): one page that reads the whole
 * mod's functions, a lazy chunk over the editor area (as What this mod does), opened from the
 * palette, the Function editor's **How heavy it is** line and What this mod does.
 *
 * - **What runs every tick**, **The heaviest** (by commands and, after a run, by mobs and things
 *   looked at), **Findings** with their suggestions: each line opens in the Function editor (a
 *   function the Rules made opens its rule book), and the three safe rewrites show their changes
 *   before **Fix it** applies them as one undo step (B1292's `fix-it.ts`).
 * - **Run it for ten seconds** with the scenario picker (an empty world, a busy world, the Try it
 *   area as it is), the chart, and **Keep it up to date**, which runs again 1 s after an edit
 *   (on by default for mods with fewer than 200 functions, D8).
 * - The findings follow edits: the lane `perf` reads each lowering (`reading.ts`).
 * - The rule of thumb (D5) and what is not checked (D10); the preview never says milliseconds.
 * - **Measure in Minecraft**: a slot B1294 fills.
 *
 * Test ids: `perf-page` (with `data-count`, the readings seen), `perf-close`, `perf-mod-level`,
 * `perf-every-tick`, `perf-heaviest`, `perf-findings`, `perf-finding` (with `data-id` and
 * `data-line`), `perf-finding-open`, `perf-fix`, `perf-fix-changes`, `perf-fix-apply`,
 * `perf-run`, `perf-run-button`, `perf-scenario-<kind>`, `perf-keep`, `perf-run-result`,
 * `perf-measure`.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { OutputFile } from '@msm/plugin-api';
import type { PerfFinding, PerfLevel, PerfScenario, PerfScenarioKind } from '@msm/sim';
import { X } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Button, iconButtonClass, primaryButtonClass } from '../../components/ui/Button';
import { MoreOptions } from '../../components/ui/MoreOptions';
import type { SelectedElement } from '../../store/ui-store';
import type { TryItArea } from '../../tryit/session-source';
import { useTryItStore } from '../../tryit/tryit-store';
import { functionWords } from '../functions/starters';
import { applyPerfFix, type PerfFix, type PerfFixSession, perfFixFor } from './fix-it';
import { PERF_PAGE, usePerfPage } from './open';
import {
  commandsWords,
  findingWords,
  LEVEL_WORDS,
  limitWords,
  NOT_CHECKED,
  NOT_RUN_WORDS,
  RATE_WORDS,
  RULE_OF_THUMB,
  stoppedWords,
  suggestionWords,
} from './perf-words';
import { canRunPerfCheck, readPerfNow, runPerfCheck, usePerfReading } from './reading';
import { modLevelOf, type PerfRun, type PerfSummary, perfFindingKey } from './summary';
import { TickChart } from './TickChart';

/** Mods with fewer functions keep their run up to date by default (D8). */
export const PERF_KEEP_UP_TO_DATE_BELOW = 200;
/** The run runs again this long after an edit while Keep it up to date is on (D8). */
export const PERF_RERUN_MS = 1_000;
/** How many functions each heaviest list shows. */
const HEAVIEST = 5;

/** The scenarios' words. */
const SCENARIOS: readonly { kind: PerfScenarioKind; label: string }[] = [
  { kind: 'empty', label: 'An empty world' },
  { kind: 'busy', label: 'A busy world (40 mobs around you)' },
  { kind: 'area', label: 'My Try it area as it is' },
];

/** Where a finding points (Things to fix's `perfOwnerOf`, B1292): kept out of this view's imports. */
export type PerfOwnerOf = (
  project: Project,
  functionId: string,
) =>
  | { readonly kind: 'function'; readonly element: Element }
  | { readonly kind: 'rule'; readonly element: Element | undefined }
  | { readonly kind: 'made' };

/** What the page reads of the window's session (`ProjectSession` has it). */
export interface PerfPageSession extends PerfFixSession {
  readonly snapshot: { readonly project: Project | null };
  subscribe(listener: (snapshot: { readonly project: Project | null }) => void): () => void;
  lowerExpandedProject(): Promise<{ readonly files: readonly OutputFile[] }>;
}

/** Props of the page. */
export interface PerfPageProps {
  readonly session: PerfPageSession;
  /** Where a finding points (`session/perf-checks.ts` `perfOwnerOf`). */
  readonly ownerOf: PerfOwnerOf;
  /** Opens an element (a function on its line: `pointer` `/lines/<n>`). */
  onOpen(ref: SelectedElement, pointer: string | null): void;
  onClose(): void;
  /** Measure in Minecraft (B1294); a sentence until then. */
  readonly measure?: ReactNode;
  /** The Try it area for its scenario (default: the Try it store's). */
  readonly area?: TryItArea | null;
}

/** The Try it area as a run's scenario: its blocks and its mobs where they stand. */
export function areaScenario(area: TryItArea): PerfScenario {
  const world = area.source.world;
  const palette = ['minecraft:air'];
  const slots = new Map<string, number>([['minecraft:air', 0]]);
  const blocks = new Uint16Array(world.sizeX * world.sizeY * world.sizeZ);
  for (let y = 0; y < world.sizeY; y += 1) {
    for (let z = 0; z < world.sizeZ; z += 1) {
      for (let x = 0; x < world.sizeX; x += 1) {
        const state = world.get({ x, y, z });
        if (state === null) continue;
        const props = Object.entries(state.properties);
        const text =
          props.length === 0
            ? state.name
            : `${state.name}[${props.map(([key, value]) => `${key}=${value}`).join(',')}]`;
        let slot = slots.get(text);
        if (slot === undefined) {
          slot = palette.length;
          palette.push(text);
          slots.set(text, slot);
        }
        blocks[(y * world.sizeZ + z) * world.sizeX + x] = slot;
      }
    }
  }
  return {
    kind: 'area',
    ground: { size: { x: world.sizeX, y: world.sizeY, z: world.sizeZ }, palette, blocks },
    mobs: area.source.entities
      .snapshots()
      .map((mob) => ({ type: mob.type, position: mob.position })),
    player: area.source.player.position,
  };
}

const levelClass = (level: PerfLevel): string =>
  level === 'heavy' ? 'text-error' : level === 'busy' ? 'text-warning' : 'text-accent';

function Level({ level }: { level: PerfLevel }) {
  return <span className={`font-semibold ${levelClass(level)}`}>{LEVEL_WORDS[level]}</span>;
}

/** One finding with its line, suggestion, Open and Fix it. */
function FindingRow(props: {
  finding: PerfFinding;
  project: Project | null;
  ownerOf: PerfOwnerOf;
  open(finding: PerfFinding): void;
  fix(fixed: PerfFix): Promise<void>;
}) {
  const { finding, project } = props;
  const [shown, setShown] = useState(false);
  const fixed = useMemo(
    () => (project === null ? null : perfFixFor(project, finding)),
    [project, finding],
  );
  const owner = project === null ? null : props.ownerOf(project, finding.function);
  return (
    <li
      data-testid="perf-finding"
      data-id={finding.id}
      data-line={finding.line}
      className="flex flex-col gap-1 rounded border border-border bg-panel px-2 py-1"
    >
      <span className="text-sm">
        <Level level={finding.level} /> {functionWords(finding.function)}, line {finding.line}:{' '}
        <code className="font-mono text-xs">{finding.text.trim()}</code>
      </span>
      <span className="text-sm">{findingWords(finding)}</span>
      <span className="text-muted text-sm">{suggestionWords(finding)}</span>
      <span className="flex flex-wrap gap-2">
        {owner !== null &&
          owner.kind !== 'made' &&
          (owner.kind === 'function' || owner.element) && (
            <Button data-testid="perf-finding-open" onClick={() => props.open(finding)}>
              {owner.kind === 'rule' ? 'Open its rule' : 'Open the line'}
            </Button>
          )}
        {fixed !== null && (
          <Button data-testid="perf-fix" aria-expanded={shown} onClick={() => setShown(!shown)}>
            {fixed.label}…
          </Button>
        )}
      </span>
      {fixed !== null && shown && (
        <div data-testid="perf-fix-changes" className="flex flex-col gap-1">
          <p className="m-0 text-sm">{fixed.summary}</p>
          {fixed.changes.map((change) => (
            <div key={`${change.kind} ${change.elementId}`} className="flex flex-col gap-0.5">
              <span className="font-medium text-xs">
                {change.before === null ? 'New: ' : ''}
                {functionWords(change.elementId)}
              </span>
              <pre className="m-0 overflow-auto rounded bg-surface p-1 font-mono text-xs">
                {change.after.join('\n')}
              </pre>
            </div>
          ))}
          <button
            type="button"
            data-testid="perf-fix-apply"
            className={`${primaryButtonClass} self-start`}
            onClick={() => void props.fix(fixed)}
          >
            Fix it
          </button>
        </div>
      )}
      <MoreOptions storageKey="perf-finding-id">
        <span className="text-muted text-xs">Finding: {finding.id}</span>
      </MoreOptions>
    </li>
  );
}

/** The run's results. */
function RunResult({ run }: { run: PerfRun }) {
  const meter = run.meter;
  const named = meter.functions.filter((fn) => fn.id !== '');
  const byCommands = [...named]
    .sort((a, b) => b.counts.commands - a.counts.commands)
    .slice(0, HEAVIEST);
  const byLooks = named
    .filter((fn) => fn.counts.looks > 0)
    .sort((a, b) => b.counts.looks - a.counts.looks)
    .slice(0, HEAVIEST);
  const notRun = [...new Set(named.flatMap((fn) => fn.notRunCommands))];
  return (
    <div data-testid="perf-run-result" data-level={meter.mod.level} className="flex flex-col gap-2">
      <p className="m-0 text-sm">
        After ten seconds: <Level level={meter.mod.level} />. The mod ran{' '}
        {commandsWords(meter.mod.counts.commands)} in {run.ticksRun.toLocaleString('en-GB')} ticks,
        with {run.mobs.project + run.mobs.minecraft} mobs around.
      </p>
      <TickChart ticks={meter.ticks} />
      {meter.stoppedByTime && (
        <p className="m-0 text-sm">{stoppedWords(run.ticksRun, run.ticksAsked)}</p>
      )}
      <p className="m-0 text-muted text-sm">{limitWords(run.limit)}</p>
      {byCommands.length > 0 && (
        <ul className="m-0 flex list-disc flex-col pl-5 text-sm" aria-label="Most commands">
          {byCommands.map((fn) => (
            <li key={fn.id}>
              {functionWords(fn.id)}: {commandsWords(fn.counts.commands)} (
              <Level level={fn.level} />)
            </li>
          ))}
        </ul>
      )}
      {byLooks.length > 0 && (
        <ul
          className="m-0 flex list-disc flex-col pl-5 text-sm"
          aria-label="Most mobs and things looked at"
        >
          {byLooks.map((fn) => (
            <li key={fn.id}>
              {functionWords(fn.id)}: looked at {fn.counts.looks.toLocaleString('en-GB')} mobs and
              things
            </li>
          ))}
        </ul>
      )}
      {notRun.length > 0 && (
        <p className="m-0 text-muted text-sm">
          {NOT_RUN_WORDS} {notRun.join(', ')}
        </p>
      )}
    </div>
  );
}

/** The page. */
export default function PerfPage(props: PerfPageProps) {
  const { session } = props;
  const [project, setProject] = useState<Project | null>(session.snapshot.project);
  useEffect(() => session.subscribe((next) => setProject(next.project)), [session]);
  const summary = usePerfReading((state) => state.summary);
  const count = usePerfReading((state) => state.count);
  const storeArea = useTryItStore((state) => state.area);
  const area = props.area === undefined ? storeArea : props.area;
  const asked = usePerfPage((state) => state.run);

  // Read at once when nothing is read yet.
  useEffect(() => {
    if (usePerfReading.getState().summary !== null || project === null) return;
    void readPerfNow({
      project,
      lower: () => session.lowerExpandedProject(),
    });
  }, [session, project]);

  const [scenario, setScenario] = useState<PerfScenarioKind>('empty');
  const [run, setRun] = useState<PerfRun | null>(null);
  const [running, setRunning] = useState(false);
  const [keep, setKeep] = useState<boolean | null>(null);
  const keepOn = keep ?? (summary?.functions.length ?? 0) < PERF_KEEP_UP_TO_DATE_BELOW;
  const latest = useRef({ scenario, area });
  latest.current = { scenario, area };

  /** The reading the last run started from. */
  const ranAt = useRef(-1);
  const start = async (): Promise<void> => {
    const { scenario: kind, area: now } = latest.current;
    if (!canRunPerfCheck()) return;
    const chosen: PerfScenario =
      kind === 'area' && now !== null
        ? areaScenario(now)
        : { kind: kind === 'busy' ? 'busy' : 'empty' };
    setRunning(true);
    ranAt.current = usePerfReading.getState().count;
    try {
      const done = await runPerfCheck(chosen);
      if (done !== null) setRun(done);
    } finally {
      setRunning(false);
    }
  };
  const startRef = useRef(start);
  startRef.current = start;

  // The palette's Run it for ten seconds, once a lowering is held.
  const handled = useRef(0);
  useEffect(() => {
    if (asked === handled.current || summary === null) return;
    handled.current = asked;
    void startRef.current();
  }, [asked, summary]);

  // Keep it up to date: again 1 s after each new reading (an edit), once a run was made.
  const ran = run !== null;
  useEffect(() => {
    if (!keepOn || !ran || ranAt.current === count) return;
    const timer = setTimeout(() => void startRef.current(), PERF_RERUN_MS);
    return () => clearTimeout(timer);
  }, [count, keepOn, ran]);

  const open = (finding: PerfFinding): void => {
    if (project === null) return;
    const owner = props.ownerOf(project, finding.function);
    const element: Element | undefined = owner.kind === 'made' ? undefined : owner.element;
    if (element === undefined) return;
    props.onOpen(
      { id: element.id, kind: element.kind } as SelectedElement,
      owner.kind === 'function' ? `/lines/${finding.line - 1}` : null,
    );
    props.onClose();
  };

  const level = summary === null ? null : modLevelOf(summary);
  const everyTick = summary?.functions.filter((fn) => fn.rate === 'every-tick') ?? [];
  const heaviest = summary === null ? [] : heaviestOf(summary);

  return (
    <section
      aria-label={PERF_PAGE}
      data-testid="perf-page"
      data-count={count}
      className="flex min-h-0 flex-col overflow-auto pb-10"
    >
      <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4 px-4 pt-4">
        <header className="flex flex-wrap items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="font-semibold text-xl">{PERF_PAGE}</h2>
            {project !== null && <p className="text-muted text-sm">{project.name}</p>}
            {level !== null && (
              <p className="m-0 text-base" data-testid="perf-mod-level" data-level={level}>
                Your mod: <Level level={level} />
              </p>
            )}
            <p className="m-0 text-muted text-sm">{RULE_OF_THUMB}</p>
          </div>
          <button
            type="button"
            className={iconButtonClass}
            aria-label="Close"
            data-testid="perf-close"
            onClick={props.onClose}
          >
            <X size={16} aria-hidden />
          </button>
        </header>
        {summary === null ? (
          <p className="text-muted text-sm" data-testid="perf-loading">
            Reading the mod’s functions…
          </p>
        ) : summary.functions.length === 0 ? (
          <p className="text-sm" data-testid="perf-none">
            This mod has no functions, so nothing in it runs by itself.
          </p>
        ) : (
          <>
            <section data-testid="perf-every-tick" className="flex flex-col gap-1">
              <h3 className="font-semibold text-lg">What runs every tick</h3>
              {everyTick.length === 0 ? (
                <p className="m-0 text-sm">Nothing runs 20 times a second.</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {everyTick.map((fn) => (
                    <li key={fn.id} className="text-sm" data-function={fn.id}>
                      <Level level={fn.level} /> {functionWords(fn.id)}: up to{' '}
                      {commandsWords(fn.commands)} each time
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section data-testid="perf-heaviest" className="flex flex-col gap-1">
              <h3 className="font-semibold text-lg">The heaviest</h3>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {heaviest.map((fn) => (
                  <li key={fn.id} className="text-sm" data-function={fn.id}>
                    {functionWords(fn.id)} ({RATE_WORDS[fn.rate]}): up to{' '}
                    {commandsWords(fn.commands)} each time
                    {fn.biggestLine !== undefined && fn.biggestText !== undefined && (
                      <>
                        , most of them from line {fn.biggestLine}:{' '}
                        <code className="font-mono text-xs">{fn.biggestText.trim()}</code>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
            <section data-testid="perf-findings" className="flex flex-col gap-1">
              <h3 className="font-semibold text-lg">Findings</h3>
              {summary.findings.length === 0 ? (
                <p className="m-0 text-sm">Nothing heavy found in the lines.</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {summary.findings.map((finding) => (
                    <FindingRow
                      key={perfFindingKey(finding)}
                      finding={finding}
                      project={project}
                      ownerOf={props.ownerOf}
                      open={open}
                      fix={(fixed) => applyPerfFix(session, fixed)}
                    />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
        <section data-testid="perf-run" className="flex flex-col gap-2">
          <h3 className="font-semibold text-lg">Run it for ten seconds</h3>
          <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
            <legend className="text-sm">Where it runs</legend>
            {SCENARIOS.map((one) => (
              <label key={one.kind} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="perf-scenario"
                  data-testid={`perf-scenario-${one.kind}`}
                  checked={scenario === one.kind}
                  disabled={one.kind === 'area' && area === null}
                  onChange={() => setScenario(one.kind)}
                />
                {one.label}
              </label>
            ))}
          </fieldset>
          <span className="flex flex-wrap items-center gap-3">
            <Button
              data-testid="perf-run-button"
              disabled={running || summary === null}
              onClick={() => void start()}
            >
              {running ? 'Running…' : 'Run it for ten seconds'}
            </Button>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                data-testid="perf-keep"
                checked={keepOn}
                onChange={(event) => setKeep(event.target.checked)}
              />
              Keep it up to date
            </label>
          </span>
          {run !== null && <RunResult run={run} />}
        </section>
        <section data-testid="perf-measure" className="flex flex-col gap-1">
          <h3 className="font-semibold text-lg">Measure in Minecraft</h3>
          {props.measure ?? (
            <p className="m-0 text-muted text-sm">
              Real times come from the game itself, with your mod running in Play.
            </p>
          )}
        </section>
        <p className="m-0 text-muted text-sm">{NOT_CHECKED}</p>
      </div>
    </section>
  );
}

/** The functions that something starts, most commands first. */
function heaviestOf(summary: PerfSummary) {
  return summary.functions
    .filter((fn) => fn.rate !== 'nothing' && fn.commands > 0)
    .sort((a, b) => b.commands - a.commands || (a.id < b.id ? -1 : 1))
    .slice(0, HEAVIEST);
}
