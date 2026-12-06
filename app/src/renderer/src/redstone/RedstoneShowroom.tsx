/**
 * The Redstone showroom (ADR 0138; plan `docs/PLAN-game-studio.md` section 6d, F4 to F6; brief
 * B907): a view of its own, loaded lazily like the Modpack Studio, where the user sees how
 * redstone works and takes a working contraption into a mod.
 *
 * - The cards: the library's contraptions (every example with a `showroom` entry, the built-in
 *   ones from `@msm/plugin-library` and any a plugin adds) in their seven groups, each with its
 *   clip or still, its name and its sentence; one clip plays at a time (`ShowroomGroups`).
 * - A card's detail: the contraption running large, pressed and stepped by the user
 *   (`ContraptionDetail`).
 * - **Put it in a building** (from a card or the detail): the picker of the mod's buildings and
 *   the place (`PutInBuilding`), one undo step; with no mod open, **Start a new mod with it**.
 * - **Use this in my map**, **Open in Try it** and **See it in Try it** are shown when the host
 *   passes their handlers (B911 wires them in `App.tsx`).
 * - **New here?**: what redstone is, once until dismissed (remembered on this computer).
 *
 * The live views are the cards' clips and the detail's run; no kind is added. B911 renders this
 * file's default export behind `showroom-store.ts`'s `open` (Help > **Redstone showroom**, Home's
 * **Learn** row, the palette and search).
 *
 * Test ids: `redstone-showroom`, `redstone-showroom-close`, `redstone-showroom-intro`,
 * `redstone-new-here` (`redstone-new-here-dismiss`), `redstone-showroom-empty`,
 * `redstone-showroom-message`, and those of `ShowroomGroups.tsx`, `ContraptionCard.tsx`,
 * `ContraptionDetail.tsx` and `PutInBuilding.tsx`.
 *
 * @packageDocumentation
 */

import type { ExampleProject, Target } from '@msm/plugin-api';
import { REDSTONE_PLACE_SENSITIVE_IDS } from '@msm/plugin-library';
import { X } from 'lucide-react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ChangeItem } from '../changeset/changeset';
import { iconButtonClass } from '../components/ui/Button';
import type { ApplyChangesetResult, ProjectSession } from '../session/project-session';
import type { LiveClipEnvironment } from '../showcase/live-clip';
import { newBuildingItems, ownNamespaceOf } from './actions';
import { ContraptionDetail } from './ContraptionDetail';
import { contraptionsOf } from './contraption-run';
import { PutInBuilding } from './PutInBuilding';
import { groupContraptions, ShowroomGroups } from './ShowroomGroups';
import { useShowroomStore } from './showroom-store';
import { buildContraption } from './use-contraption';

/** The showroom's title. */
export const SHOWROOM_TITLE = 'Redstone showroom';

/** The showroom's first line (ADR 0130 D2). */
export const SHOWROOM_INTRO =
  'See how redstone works. Every contraption here runs: press its levers, buttons and plates, watch the signal travel, then put it in one of your buildings.';

/** The **New here?** tip. */
export const SHOWROOM_NEW_HERE =
  'Redstone carries a signal, from 15 down to nothing, from a lever, button or plate to lamps, doors and pistons. Start with Basics, open a contraption and press its parts; the numbers on the dust are the signal’s strength.';

const NEW_HERE_KEY = 'msm.redstone-showroom.new-here.v1';

/** What the showroom needs of the session. */
export type ShowroomSession = Pick<
  ProjectSession,
  'library' | 'target' | 'snapshot' | 'subscribe' | 'applyChangeset' | 'newProject'
>;

/** What the app hands the showroom. */
export interface RedstoneShowroomProps {
  /** Closes the view. */
  readonly onClose: () => void;
  /** The session: its library's contraptions, its target and the open mod. */
  readonly session: ShowroomSession;
  /** The setting **Play showcase clips** (default on). */
  readonly playClips?: boolean;
  /** False while another view covers the showroom (default true). */
  readonly visible?: boolean;
  /**
   * **Use this in my map**: called once the contraption was added to the mod as a building of
   * its own (one undo step), with that building's id; the host opens the hub's Map tab on it
   * when the mod has a game. Hidden when absent.
   */
  readonly onUseInMap?: (buildingId: string) => void;
  /** **Open in Try it**: plays the contraption in Try it without changing the mod. Hidden when absent. */
  readonly onOpenInTryIt?: (example: ExampleProject) => void;
  /** **See it in Try it**, after it is put in a building: Try it on that building. Hidden when absent. */
  readonly onTryBuilding?: (buildingId: string) => void;
  /** **Start a new mod with it** (no mod open); by default a new mod made from the example. */
  readonly onStartNewMod?: (example: ExampleProject) => void;
  /** Test hook: the browser's media query, window and in-view observer. */
  readonly environment?: LiveClipEnvironment;
  /** Test hook: whether a detail plays by itself at first (default `true`). */
  readonly autoPlay?: boolean;
}

function readDismissed(): boolean {
  try {
    return globalThis.localStorage?.getItem(NEW_HERE_KEY) === 'true';
  } catch {
    return false;
  }
}

/** **New here?** once until dismissed. */
function NewHere() {
  const [dismissed, setDismissed] = useState(readDismissed);
  if (dismissed) return null;
  return (
    <aside
      aria-label="New here?"
      data-testid="redstone-new-here"
      className="flex items-start gap-2 rounded border border-accent/40 bg-accent/10 px-2 py-1.5 text-sm"
    >
      <b className="shrink-0">New here?</b>
      <span className="flex-1">{SHOWROOM_NEW_HERE}</span>
      <button
        type="button"
        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-muted text-xs hover:bg-bg hover:text-text"
        data-testid="redstone-new-here-dismiss"
        onClick={() => {
          setDismissed(true);
          try {
            globalThis.localStorage?.setItem(NEW_HERE_KEY, 'true');
          } catch {
            // Storage is unavailable: the tip comes back next time.
          }
        }}
      >
        <X size={12} aria-hidden />
        Got it
      </button>
    </aside>
  );
}

/** The Redstone showroom (see the file's comment). */
export default function RedstoneShowroom(props: RedstoneShowroomProps) {
  const { session } = props;
  const snapshot = useSyncExternalStore(
    (listener) => session.subscribe(listener),
    () => session.snapshot,
  );
  const project = snapshot.project;
  let target: Target | null;
  try {
    target = session.target;
  } catch {
    target = null;
  }
  const contraptions = useMemo(() => contraptionsOf(session.library.examples), [session.library]);
  const groups = useMemo(() => groupContraptions(contraptions), [contraptions]);
  const detailId = useShowroomStore((state) => state.detail);
  const slower = useShowroomStore((state) => state.slower);
  const [putting, setPutting] = useState<ExampleProject | null>(null);
  const [message, setMessage] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const placeSensitive = useMemo(() => new Set(REDSTONE_PLACE_SENSITIVE_IDS), []);
  const detail = contraptions.find((one) => one.example.id === detailId)?.example;

  // A detail that is no longer in the library goes back to the cards.
  useEffect(() => {
    if (detailId !== null && detail === undefined && contraptions.length > 0) {
      useShowroomStore.getState().openDetail(null);
    }
  }, [detailId, detail, contraptions.length]);

  const apply = (items: readonly ChangeItem[], label: string): Promise<ApplyChangesetResult> =>
    session.applyChangeset(items, label);

  const startNewMod = (example: ExampleProject): void => {
    setPutting(null);
    if (props.onStartNewMod !== undefined) {
      props.onStartNewMod(example);
      return;
    }
    session.newProject({ bundle: example }).then(
      (outcome) => {
        if (!outcome.ok && 'reason' in outcome) {
          setMessage({ kind: 'error', text: `The new mod was not made: ${outcome.reason}` });
        }
      },
      (failure: unknown) =>
        setMessage({
          kind: 'error',
          text: `The new mod was not made: ${failure instanceof Error ? failure.message : String(failure)}`,
        }),
    );
  };

  const useInMap = (example: ExampleProject): void => {
    const handler = props.onUseInMap;
    const namespace = ownNamespaceOf(project);
    if (handler === undefined || target === null) return;
    if (project === null || namespace === undefined) {
      startNewMod(example);
      return;
    }
    buildContraption(example, target, namespace)
      .then((built) => {
        const made = newBuildingItems(project, built.bundle);
        return apply(made.items, `Add ${example.title} as a building`).then(() => made.id);
      })
      .then(
        (id) => {
          setMessage({ kind: 'info', text: `${example.title} is now a building in your mod.` });
          handler(id);
        },
        (failure: unknown) =>
          setMessage({
            kind: 'error',
            text: `${example.title} was not added: ${failure instanceof Error ? failure.message : String(failure)}`,
          }),
      );
  };

  return (
    <section
      aria-label={SHOWROOM_TITLE}
      className="flex size-full flex-col overflow-hidden bg-bg"
      data-testid="redstone-showroom"
    >
      <header className="flex items-center gap-2 border-border border-b px-4 py-2">
        <h1 className="font-semibold text-lg">{SHOWROOM_TITLE}</h1>
        <button
          type="button"
          aria-label="Close the Redstone showroom"
          className={`${iconButtonClass} ml-auto`}
          data-testid="redstone-showroom-close"
          onClick={props.onClose}
        >
          <X size={16} aria-hidden />
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
        <p className="text-sm" data-testid="redstone-showroom-intro">
          {SHOWROOM_INTRO}
        </p>
        <NewHere />
        {message !== null && (
          <p
            role={message.kind === 'error' ? 'alert' : 'status'}
            className={message.kind === 'error' ? 'text-danger text-sm' : 'text-sm'}
            data-testid="redstone-showroom-message"
          >
            {message.text}
          </p>
        )}
        {/* Keys apart from the detail's: both name the same contraption, and siblings with one
            key leave the old panel in place beside new ones. */}
        {putting !== null && target !== null && (
          <PutInBuilding
            key={`put:${putting.id}`}
            example={putting}
            target={target}
            project={project}
            apply={apply}
            onStartNewMod={() => startNewMod(putting)}
            {...(props.onTryBuilding === undefined ? {} : { onTryBuilding: props.onTryBuilding })}
            onClose={() => setPutting(null)}
          />
        )}
        {target === null || contraptions.length === 0 ? (
          <p className="text-muted text-sm" data-testid="redstone-showroom-empty">
            No contraptions are here yet: they come with the library once Minecraft versions are set
            up.
          </p>
        ) : detail !== undefined ? (
          <ContraptionDetail
            key={`detail:${detail.id}`}
            example={detail}
            target={target}
            placeSensitive={placeSensitive.has(detail.id)}
            slower={slower}
            onSlower={(next) => useShowroomStore.getState().setSlower(next)}
            onBack={() => useShowroomStore.getState().openDetail(null)}
            onPut={() => setPutting(detail)}
            {...(props.onUseInMap === undefined ? {} : { onUseInMap: () => useInMap(detail) })}
            {...(props.onOpenInTryIt === undefined
              ? {}
              : { onOpenInTryIt: () => props.onOpenInTryIt?.(detail) })}
            {...(props.autoPlay === undefined ? {} : { autoPlay: props.autoPlay })}
          />
        ) : (
          <ShowroomGroups
            groups={groups}
            target={target}
            {...(props.playClips === undefined ? {} : { playClips: props.playClips })}
            visible={(props.visible ?? true) && putting === null}
            onSee={(example) => useShowroomStore.getState().openDetail(example.id)}
            onPut={(example) => setPutting(example)}
            {...(props.environment === undefined ? {} : { environment: props.environment })}
          />
        )}
      </div>
    </section>
  );
}
