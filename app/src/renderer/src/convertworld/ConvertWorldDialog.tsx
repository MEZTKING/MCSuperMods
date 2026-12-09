/**
 * **Convert a world…** (ADR 0146 D1 as amended by A2, A3, A5 and A6; B1146): one dialog over
 * main's seven `convertWorld:*` channels. **From**, **To** (older versions under **More
 * options**), **Where**, **Which player is you?** when the plan asks, the space and memory, the
 * panel **What will not come along**, then **Convert**; the run's steps filling in as it goes
 * with the figure as given, the compaction sentence and a **still working** sign; **Cancel**; and
 * the report (`ReportView.tsx`). Its own lazy chunk; main does every step and words every
 * refusal. The dialog cannot be closed while a run goes on: **Cancel** stops it.
 *
 * Test ids: `convert-world-dialog`, `convert-world-from`, `convert-world-to`,
 * `convert-world-where`, `convert-world-player`, `convert-world-panel`, `convert-world-start`,
 * `convert-world-progress`, `convert-world-cancel`, `convert-world-report`.
 *
 * @packageDocumentation
 */

import { Dialog } from 'radix-ui';
import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  CONVERT_WORLD_PROJECT_BLOCKS_MAX,
  type ConvertWorldPlan,
  type ConvertWorldPlanRequest,
  type ConvertWorldPlatform,
  type ConvertWorldProgress,
  type ConvertWorldReport,
  type ConvertWorldRoute,
  type ConvertWorldSources,
  type ConvertWorldStep,
} from '../../../shared/convert-world';
import type { CopyBuildingPlatform } from '../../../shared/copy-building';
import { fieldClass } from '../components/NewElementDialog';
import { Button, primaryButtonClass } from '../components/ui/Button';
import { DialogContent, DialogRoot } from '../components/ui/DialogContent';
import { MoreOptions } from '../components/ui/MoreOptions';
import {
  asksForPlayer,
  CONVERT_A_WORLD,
  isEnd,
  orderRoutes,
  plannedRoute,
  playerLabel,
  progressView,
  projectBlocks,
  refusalTitle,
  sourceGroups,
  sourceLabel,
  spaceWords,
  stepsSeen,
  TOO_LARGE,
  type WhereChoice,
  whereChoices,
  willNotComeAlong,
} from './dialog-model';

const ReportView = lazy(() => import('./ReportView'));

/** Where the EULA is read (the address the server's own `eula.txt` names). */
const EULA_URL = 'https://aka.ms/MinecraftEULA';

export interface ConvertWorldDialogProps {
  platform: ConvertWorldPlatform;
  /** For the result's map (a Java result in a game folder); absent: no map. */
  copyBuilding?: CopyBuildingPlatform | undefined;
  /**
   * The window's session: the open project's target (the map's colours) and its blocks (the
   * mapping, A4). Without a project there is no map and no project block.
   */
  session?: {
    readonly snapshot: { readonly project: { readonly namespaces: Namespaces } | null };
    readonly target: { readonly id: string };
  };
  /** In place of the session's (tests). */
  targetId?: string | null;
  namespaces?: Namespaces;
  onClose(): void;
}

type Namespaces = readonly { name: string; elements: readonly { id: string; kind: string }[] }[];

/** The session's target id, or `null` without a project (its getter throws then). */
function targetOf(session: ConvertWorldDialogProps['session']): string | null {
  try {
    return session?.snapshot.project == null ? null : session.target.id;
  } catch {
    return null;
  }
}

type Phase =
  | { type: 'plan' }
  | { type: 'running'; run: string; plan: ConvertWorldPlan }
  | { type: 'ended'; run: string; plan: ConvertWorldPlan; report: ConvertWorldReport };

const errorText = (problem: unknown): string =>
  problem instanceof Error ? problem.message : String(problem);

const sectionTitle = 'm-0 font-semibold text-sm';

export default function ConvertWorldDialog(props: ConvertWorldDialogProps) {
  const { platform } = props;
  const ids = { from: useId(), where: useId(), player: useId(), eula: useId() };
  const [sources, setSources] = useState<ConvertWorldSources | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [route, setRoute] = useState<string | null>(null);
  const [where, setWhere] = useState<string | null>(null);
  const [player, setPlayer] = useState<string | null>(null);
  const [plan, setPlan] = useState<ConvertWorldPlan | null>(null);
  const [planning, setPlanning] = useState(false);
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const [eula, setEula] = useState(false);
  const [phase, setPhase] = useState<Phase>({ type: 'plan' });
  const [progress, setProgress] = useState<ConvertWorldProgress | null>(null);
  const [seen, setSeen] = useState<Set<ConvertWorldStep>>(new Set());
  const asked = useRef(0);
  const namespaces = props.namespaces ?? props.session?.snapshot.project?.namespaces ?? [];
  const targetId = props.targetId === undefined ? targetOf(props.session) : props.targetId;

  /** Plans again; `whereRequest` names a dialog for main to open. */
  const replan = useCallback(
    async (
      next: { source: string; route: string | null; where: string | null; player: string | null },
      whereRequest?: ConvertWorldPlanRequest['where'],
    ) => {
      const ask = ++asked.current;
      setPlanning(true);
      const blocks = projectBlocks(namespaces, CONVERT_WORLD_PROJECT_BLOCKS_MAX);
      const request: ConvertWorldPlanRequest = {
        source: next.source,
        ...(next.route === null ? {} : { route: next.route }),
        ...(whereRequest !== undefined
          ? { where: whereRequest }
          : next.where === null
            ? {}
            : { where: { kind: 'destination', destination: next.where } }),
        ...(next.player === null ? {} : { player: next.player }),
        ...(blocks.length > 0 ? { projectBlocks: blocks } : {}),
      };
      try {
        const answer = await platform.plan(request);
        if (ask !== asked.current) return;
        if (!answer.ok) {
          setPlan(null);
          setError({ title: refusalTitle(answer.code), message: answer.message });
          return;
        }
        setError(null);
        setPlan(answer.plan);
        setRoute(answer.plan.route);
        setWhere(answer.plan.where?.destination ?? null);
        setPlayer(answer.plan.player);
      } catch (problem) {
        if (ask === asked.current) {
          setError({ title: refusalTitle('failed'), message: errorText(problem) });
        }
      } finally {
        if (ask === asked.current) setPlanning(false);
      }
    },
    [platform, namespaces],
  );

  const list = async (choose?: 'folder' | 'mcworld'): Promise<void> => {
    try {
      const answer = await platform.listSources(choose === undefined ? {} : { choose });
      setSources(answer);
      setError(
        answer.chosenProblem === null
          ? null
          : { title: refusalTitle('not-a-world'), message: answer.chosenProblem },
      );
      if (answer.chosen !== null) pickSource(answer.chosen);
    } catch (problem) {
      setError({ title: refusalTitle('failed'), message: errorText(problem) });
    }
  };
  // The first listing only, once.
  const listed = useRef(false);
  useEffect(() => {
    if (listed.current) return;
    listed.current = true;
    void list();
  });

  // Progress: a plan's survey (by the source's id) and a run (by its id).
  const watching = phase.type === 'running' ? phase.run : planning ? source : null;
  useEffect(() => {
    if (watching === null) return undefined;
    setProgress(null);
    return platform.onProgress((next) => {
      if (next.id !== watching) return;
      setProgress(next);
      setSeen((before) => (before.has(next.step) ? before : new Set(before).add(next.step)));
    });
  }, [platform, watching]);

  // A run: its report when it ends, asked on its last event and every two seconds.
  const running = phase.type === 'running' ? phase : null;
  useEffect(() => {
    if (running === null) return undefined;
    let stopped = false;
    const ask = async (): Promise<void> => {
      try {
        const report = await platform.report({ run: running.run });
        if (stopped || report.state === 'running') return;
        stopped = true;
        setPhase({ type: 'ended', run: running.run, plan: running.plan, report });
      } catch {
        // Asked again on the next tick.
      }
    };
    const timer = setInterval(() => void ask(), 2000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [platform, running]);
  useEffect(() => {
    if (running === null || progress === null || !isEnd(progress.step)) return;
    void platform.report({ run: running.run }).then((report) => {
      if (report.state !== 'running') {
        setPhase({ type: 'ended', run: running.run, plan: running.plan, report });
      }
    });
  }, [platform, running, progress]);

  const pickSource = (id: string): void => {
    setSource(id);
    setRoute(null);
    setPlayer(null);
    setPlan(null);
    if (id !== '') void replan({ source: id, route: null, where, player: null });
  };
  const start = async (): Promise<void> => {
    if (plan === null) return;
    try {
      const answer = await platform.start({
        plan: plan.id,
        ...(plan.eulaNeeded ? { eula: { accepted: true, at: new Date().toISOString() } } : {}),
      });
      if (!answer.ok) {
        setError({ title: refusalTitle(answer.code), message: answer.message });
        return;
      }
      setError(null);
      setSeen(new Set());
      setPhase({ type: 'running', run: answer.run, plan });
    } catch (problem) {
      setError({ title: refusalTitle('failed'), message: errorText(problem) });
    }
  };

  const close = (): void => {
    if (phase.type === 'running') return;
    if (planning && source !== null) void platform.cancel({ id: source }).catch(() => {});
    props.onClose();
  };

  const target = plan === null ? undefined : plannedRoute(plan);
  const routes = plan === null ? null : orderRoutes(plan);
  const panel = plan === null ? null : willNotComeAlong(plan);
  const shown = progress === null ? null : progressView(progress, plan?.runs ?? 0);
  const canConvert =
    plan?.canStart === true && !planning && (!plan.eulaNeeded || eula) && phase.type === 'plan';

  const routeChoice = (choice: ConvertWorldRoute) => (
    <label key={choice.id} className="flex items-start gap-2 text-sm">
      <input
        type="radio"
        name="convert-world-to"
        className="mt-1"
        checked={route === choice.id}
        disabled={planning}
        data-testid={`convert-world-to-${choice.id}`}
        onChange={() => {
          if (source === null) return;
          setRoute(choice.id);
          void replan({ source, route: choice.id, where: null, player });
        }}
      />
      <span className="flex flex-col">
        <span>{choice.name}</span>
        {choice.note !== null && <span className="text-muted text-xs">{choice.note}</span>}
      </span>
    </label>
  );

  const chooseWhere = (choice: WhereChoice): void => {
    if (source === null) return;
    const next = { source, route, where: null, player };
    if (choice.kind === 'destination') void replan({ ...next, where: choice.id });
    else void replan(next, { kind: choice.kind });
  };

  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <DialogContent
          aria-describedby={undefined}
          data-testid="convert-world-dialog"
          size="medium"
          className="fixed top-1/2 left-1/2 z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="m-0 font-semibold text-base">{CONVERT_A_WORLD}</Dialog.Title>

          {phase.type === 'plan' && (
            <>
              <p className="m-0 text-sm">
                Make a copy of a world for Bedrock or another Java version. Your world is never
                changed: it is backed up first, and the new world goes beside it.
              </p>

              <div className="flex flex-col gap-1">
                <label htmlFor={ids.from} className={sectionTitle}>
                  From
                </label>
                <select
                  id={ids.from}
                  className={fieldClass}
                  value={source ?? ''}
                  disabled={sources === null || planning}
                  data-testid="convert-world-from"
                  onChange={(event) => pickSource(event.target.value)}
                >
                  <option value="">
                    {sources === null ? 'Looking for worlds…' : 'Choose a world'}
                  </option>
                  {sourceGroups(sources?.sources ?? []).map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.sources.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {sourceLabel(entry)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    disabled={planning}
                    data-testid="convert-world-choose-folder"
                    onClick={() => void list('folder')}
                  >
                    Choose a world folder…
                  </Button>
                  <Button
                    disabled={planning}
                    data-testid="convert-world-choose-mcworld"
                    onClick={() => void list('mcworld')}
                  >
                    Choose a .mcworld file…
                  </Button>
                </div>
                <p className="m-0 text-muted text-xs">
                  A Java world, a server’s world folder, a Bedrock world or a .mcworld file.
                </p>
              </div>

              {planning && (
                <p
                  className="m-0 text-muted text-sm"
                  role="status"
                  data-testid="convert-world-survey"
                >
                  {progress?.message ?? 'Looking at the world'}
                  {shown?.figure === null || shown === null ? '' : ` ${shown.figure}`}
                  {shown === null ? '…' : shown.dots}
                </p>
              )}

              {plan !== null && routes !== null && (
                <fieldset
                  className="m-0 flex flex-col gap-1 border-0 p-0"
                  data-testid="convert-world-to"
                >
                  <legend className={sectionTitle}>To</legend>
                  {routes.shown.map(routeChoice)}
                  {routes.older.length > 0 && (
                    <MoreOptions storageKey="convert-world-older" autoOpen={false}>
                      {routes.older.map(routeChoice)}
                    </MoreOptions>
                  )}
                </fieldset>
              )}

              {plan !== null && target !== undefined && (
                <div className="flex flex-col gap-1">
                  <label htmlFor={ids.where} className={sectionTitle}>
                    Where
                  </label>
                  <select
                    id={ids.where}
                    className={fieldClass}
                    value={where ?? ''}
                    disabled={planning}
                    data-testid="convert-world-where"
                    onChange={(event) => {
                      const choice = whereChoices(sources?.destinations ?? [], target.edition).find(
                        (entry) => entry.id === event.target.value,
                      );
                      if (choice !== undefined) chooseWhere(choice);
                    }}
                  >
                    <option value="">Choose where the new world goes</option>
                    {plan.where !== null &&
                      !(sources?.destinations ?? []).some(
                        (entry) => entry.id === plan.where?.destination,
                      ) && <option value={plan.where.destination}>{plan.where.name}</option>}
                    {whereChoices(sources?.destinations ?? [], target.edition).map((choice) => (
                      <option key={choice.id} value={choice.id}>
                        {choice.label}
                      </option>
                    ))}
                  </select>
                  <p className="m-0 text-muted text-xs">
                    The new world is called “{plan.resultName}”.
                  </p>
                </div>
              )}

              {plan !== null && asksForPlayer(plan, player) && (
                <div className="flex flex-col gap-1">
                  <label htmlFor={ids.player} className={sectionTitle}>
                    Which player is you?
                  </label>
                  <select
                    id={ids.player}
                    className={fieldClass}
                    value={player ?? ''}
                    disabled={planning}
                    data-testid="convert-world-player"
                    onChange={(event) => {
                      if (source === null || event.target.value === '') return;
                      setPlayer(event.target.value);
                      void replan({ source, route, where, player: event.target.value });
                    }}
                  >
                    <option value="">Choose a player</option>
                    {plan.players.map((entry) => (
                      <option key={entry.uuid} value={entry.uuid}>
                        {playerLabel(entry)}
                      </option>
                    ))}
                  </select>
                  <p className="m-0 text-muted text-xs">
                    The converter carries one player: the one you choose keeps their place and
                    inventory.
                  </p>
                </div>
              )}

              {plan !== null && (
                <div className="flex flex-col gap-1 text-sm">
                  <p className="m-0" data-testid="convert-world-space">
                    {spaceWords(plan.space)}
                  </p>
                  {plan.heap?.mayBeTooLarge === true && (
                    <p className="m-0 text-warning" data-testid="convert-world-too-large">
                      {TOO_LARGE}
                    </p>
                  )}
                  {plan.notes.map((note) => (
                    <p key={note} className="m-0 text-muted">
                      {note}
                    </p>
                  ))}
                </div>
              )}

              {panel !== null && (
                <section
                  className="flex flex-col gap-1 rounded border border-border bg-surface p-3"
                  aria-label={panel.title}
                  data-testid="convert-world-panel"
                >
                  <h3 className={sectionTitle}>{panel.title}</h3>
                  <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm">
                    {panel.lines.map((line) => (
                      <li key={line.key} data-testid={`convert-world-panel-${line.key}`}>
                        {line.text}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {plan !== null && plan.mapping.length > 0 && (
                <MoreOptions
                  storageKey="convert-world-mapping"
                  label="Blocks it replaces"
                  autoOpen={false}
                >
                  <ul className="m-0 flex list-disc flex-col gap-0.5 pl-5 text-sm">
                    {plan.mapping.map((row) => (
                      <li key={`${row.from}>${row.to}`}>
                        {row.from} becomes {row.to}
                        {row.count > 0 ? ` (${row.count.toLocaleString('en-GB')})` : ''}
                      </li>
                    ))}
                  </ul>
                </MoreOptions>
              )}

              {plan?.eulaNeeded === true && (
                <div className="flex flex-col gap-1 text-sm">
                  <p className="m-0">
                    Minecraft’s own server opens the new world once, and it starts only once you
                    have read and accepted the Minecraft End User Licence Agreement (EULA).{' '}
                    <a
                      href={EULA_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="text-accent underline"
                    >
                      Read the Minecraft EULA
                    </a>
                  </p>
                  <label htmlFor={ids.eula} className="flex items-center gap-2">
                    <input
                      id={ids.eula}
                      type="checkbox"
                      checked={eula}
                      data-testid="convert-world-eula"
                      onChange={(event) => setEula(event.target.checked)}
                    />
                    I have read the Minecraft EULA and I accept it
                  </label>
                </div>
              )}

              {plan !== null && plan.problems.length > 0 && (
                <ul
                  className="m-0 flex flex-col gap-1 pl-0 text-sm"
                  data-testid="convert-world-problems"
                >
                  {plan.problems.map((problem) => (
                    <li key={problem.code + problem.message} className="list-none">
                      <strong>{refusalTitle(problem.code)}.</strong> {problem.message}
                    </li>
                  ))}
                </ul>
              )}

              {sources?.converter != null && (
                <p className="m-0 text-muted text-xs" data-testid="convert-world-converter">
                  Uses {sources.converter.name} {sources.converter.tag} ({sources.converter.licence}{' '}
                  licence, {sources.converter.copyright})
                  {sources.converter.downloaded
                    ? '.'
                    : ', downloaded the first time you convert a world.'}
                </p>
              )}
            </>
          )}

          {phase.type === 'running' && (
            <section
              className="flex flex-col gap-2"
              data-testid="convert-world-progress"
              aria-live="polite"
            >
              <ol className="m-0 flex flex-col gap-0.5 pl-0 text-sm">
                {stepsSeen(seen, progress?.step ?? null).map((entry) => (
                  <li key={entry.step} className="list-none" data-state={entry.state}>
                    {entry.state === 'done' ? '✓ ' : '› '}
                    {entry.state === 'now' && shown !== null ? shown.step : stepName(entry.step)}
                    {entry.state === 'now' && shown?.figure != null ? `: ${shown.figure}` : ''}
                  </li>
                ))}
              </ol>
              {shown?.sentence != null && <p className="m-0 text-sm">{shown.sentence}</p>}
              <p className="m-0 text-muted text-sm" data-testid="convert-world-still-working">
                Still working{shown?.dots ?? '.'}
              </p>
              {shown?.quiet != null && <p className="m-0 text-muted text-xs">{shown.quiet}</p>}
            </section>
          )}

          {phase.type === 'ended' && (
            <Suspense fallback={null}>
              <ReportView
                platform={platform}
                copyBuilding={props.copyBuilding}
                targetId={targetId}
                run={phase.run}
                plan={phase.plan}
                report={phase.report}
              />
            </Suspense>
          )}

          {error !== null && (
            <p className="m-0 whitespace-pre-line text-error text-sm" role="alert">
              <strong>{error.title}.</strong> {error.message}
            </p>
          )}

          <div className="flex gap-1.5">
            {phase.type === 'plan' && (
              <button
                type="button"
                className={primaryButtonClass}
                disabled={!canConvert}
                data-testid="convert-world-start"
                onClick={() => void start()}
              >
                Convert
              </button>
            )}
            {phase.type === 'running' ? (
              <Button
                data-testid="convert-world-cancel"
                onClick={() => void platform.cancel({ id: phase.run }).catch(() => {})}
              >
                Cancel
              </Button>
            ) : (
              <Button data-testid="convert-world-close" onClick={close}>
                {phase.type === 'ended' ? 'Close' : 'Cancel'}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}

/** A step already passed, by name: main words the current one. */
function stepName(step: ConvertWorldStep): string {
  return STEP_NAMES[step] ?? step;
}

const STEP_NAMES: Partial<Record<ConvertWorldStep, string>> = {
  checking: 'Checked the world',
  downloading: 'Downloaded the world converter',
  'backing-up': 'Backed up the world',
  copying: 'Copied the world',
  converting: 'Converted',
  packing: 'Packed the Bedrock world',
  upgrading: 'Minecraft opened the new world once',
  counting: 'Counted what the new world holds',
  reporting: 'Wrote the report',
  placing: 'Put the new world in place',
};
