/**
 * The hero's stage (ADR 0143 D6; plan brief B1059): Home's hero without a mod plays a Featured
 * clip (the Showcase's own, ADR 0118) at 16:9, with the card's title, the **Preview** tag while it
 * plays and **Make this** on a scrim bar over its top edge, the clip's captions at its foot, and five thumbnails under it (the first
 * five Featured cards) that switch the clip. Every 12 seconds the stage moves to the next of the
 * five, unless the pointer or the keyboard focus is on it.
 *
 * - **One clip on Home** (ADR 0118's rule): the stage claims the clip through `home-live.ts` as
 *   the `stage`, the lowest spot that plays on purpose. A card the user hovers, focuses or
 *   presses takes the clip; the stage then shows its clip's still (the frame the clip took at its
 *   still time, else its drawn still) until the card lets go, and no timer runs.
 * - **Stills, never motion,** with **Play showcase clips** off, under `prefers-reduced-motion`,
 *   while the window is covered, hidden or out of focus, while the stage is scrolled away, and
 *   without WebGL: the still is the taken frame (`still-cache.ts`) or the drawn still, and no
 *   timer runs.
 * - The thumbnails are a `tablist` with one Tab stop (the current one): Left, Right, Home and End
 *   move and switch at once.
 *
 * A lazy chunk of its own, as `ClipView` is, so Home's first paint carries neither.
 *
 * Test ids: `home-stage` (`data-live`, `data-clip`), `home-stage-picture`, `home-stage-still`,
 * `home-stage-title`, `home-stage-make`, `home-stage-tabs`, `home-stage-tab-<clip id>`.
 *
 * @packageDocumentation
 */

import type { ExampleProject, Target } from '@msm/plugin-api';
import {
  type ComponentType,
  type KeyboardEvent,
  lazy,
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { VanillaAssetReader } from '../../../preview/model-chain';
import { hasWebGL } from '../../../preview/webgl';
import type { ClipViewProps } from '../../../showcase/ClipView';
import type { ShowcaseClip } from '../../../showcase/clip';
import {
  drawnStill,
  type StillCodec,
  type StillSize,
  stillSizeFor,
} from '../../../showcase/drawn-still';
import type { ExampleFilesDeps } from '../../../showcase/example-files';
import { type HomeLive, useActiveHomeLive, useHomeLive } from '../../../showcase/home-live';
import { browserLiveEnvironment, type LiveClipEnvironment } from '../../../showcase/live-clip';
import {
  stillKey,
  stillsVersion,
  subscribeStills,
  takenStill,
} from '../../../showcase/still-cache';
import { primaryButtonClass, secondaryButtonClass } from '../../ui/Button';
import { pixelImageClass } from './card-style';

const LazyClipView = lazy(() => import('../../../showcase/ClipView'));

/** How many Featured cards the stage turns through. */
export const STAGE_CLIPS = 5;
/** How long a clip stays on the stage before the next one, in milliseconds. */
export const STAGE_TURN_MS = 12_000;
/** A thumbnail's size in CSS pixels (16:9). */
export const THUMB_WIDTH = 96;
export const THUMB_HEIGHT = 54;

/** The stage's words. */
export const STAGE_WORDS = {
  tabs: 'Featured clips',
  make: 'Make this',
  see: 'See the example',
} as const;

/** Props of {@link HeroStage}. */
export interface HeroStageProps {
  /** Featured's clips, in order; the stage uses the first {@link STAGE_CLIPS}. */
  readonly clips: readonly ShowcaseClip[];
  readonly examples: readonly ExampleProject[];
  readonly target: Target;
  readonly deps: ExampleFilesDeps;
  readonly vanilla?: VanillaAssetReader | null;
  /** The setting **Play showcase clips** (default on). */
  readonly playClips?: boolean;
  /** Whether nothing covers Home (a dialog, a view over it). */
  readonly visible?: boolean;
  readonly onMake: (clip: ShowcaseClip) => void;
  readonly onSeeExample: (clip: ShowcaseClip) => void;
  /** Test hooks. */
  readonly environment?: LiveClipEnvironment;
  readonly webgl?: boolean;
  readonly codec?: StillCodec;
  readonly clipView?: ComponentType<ClipViewProps>;
  /** The shared choice to join; default the one in use on Home. */
  readonly live?: HomeLive | null;
  /** Test hook: the turn's length. */
  readonly turnMs?: number;
}

/** Whether the stage may play by itself now: pure. */
export function stagePlays(state: {
  readonly setting: boolean;
  readonly reducedMotion: boolean;
  readonly windowShown: boolean;
  readonly webgl: boolean;
  readonly visible: boolean;
  readonly inView: boolean;
}): boolean {
  return (
    state.setting &&
    !state.reducedMotion &&
    state.windowShown &&
    state.webgl &&
    state.visible &&
    state.inView
  );
}

/** The index after a key on the thumbnails, or `null` for a key they do not take: pure. */
export function stageKeyIndex(key: string, index: number, count: number): number | null {
  if (count === 0) return null;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (index + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

/** Measures an element's box in device pixels for a still (`null` until it has a size). */
function useStillSize(element: HTMLElement | null): StillSize | null {
  const [size, setSize] = useState<StillSize | null>(null);
  useEffect(() => {
    if (element === null) return;
    const measure = (): void => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (!(width > 0) || !(height > 0)) return;
      const next = stillSizeFor(width, height, window.devicePixelRatio || 1);
      setSize((before) =>
        before !== null && before.width === next.width && before.height === next.height
          ? before
          : next,
      );
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [element]);
  return size;
}

/** The drawn stills of `examples` at `size`, by example id. */
function useDrawnStills(
  examples: readonly ExampleProject[],
  target: Target,
  size: StillSize | null,
  codec: StillCodec | undefined,
): ReadonlyMap<string, string> {
  const [drawn, setDrawn] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    if (size === null) return;
    let live = true;
    for (const example of examples) {
      drawnStill(example, target, codec, size).then(
        (url) => {
          if (!live) return;
          setDrawn((before) => {
            if (before.get(example.id) === url) return before;
            const next = new Map(before);
            next.set(example.id, url);
            return next;
          });
        },
        () => {
          // No picture: the plain ground stays.
        },
      );
    }
    return () => {
      live = false;
    };
  }, [examples, target, size, codec]);
  return drawn;
}

/** The stage (see the file's comment). */
export function HeroStage(props: HeroStageProps) {
  const { target, codec } = props;
  const environment = useMemo(
    () => props.environment ?? browserLiveEnvironment(),
    [props.environment],
  );
  const byId = useMemo(() => new Map(props.examples.map((one) => [one.id, one])), [props.examples]);
  const cards = useMemo(
    () =>
      props.clips
        .flatMap((clip) => {
          const example = byId.get(clip.exampleId);
          return example === undefined ? [] : [{ clip, example }];
        })
        .slice(0, STAGE_CLIPS),
    [props.clips, byId],
  );
  const examples = useMemo(() => cards.map((card) => card.example), [cards]);

  const [index, setIndex] = useState(0);
  const current = cards[Math.min(index, cards.length - 1)];
  const [held, setHeld] = useState({ pointer: false, focus: false });
  const [inView, setInView] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(() => environment.reducedMotion());
  const [windowShown, setWindowShown] = useState(() => environment.windowShown());
  const [webglLost, setWebglLost] = useState(false);
  const webgl = (props.webgl ?? hasWebGL()) && !webglLost;

  useEffect(() => {
    setReducedMotion(environment.reducedMotion());
    setWindowShown(environment.windowShown());
    const stopMotion = environment.onReducedMotion(() =>
      setReducedMotion(environment.reducedMotion()),
    );
    const stopShown = environment.onWindowShown(() => setWindowShown(environment.windowShown()));
    return () => {
      stopMotion();
      stopShown();
    };
  }, [environment]);

  const [picture, setPicture] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (picture === null) return;
    return environment.watchInView(new Map([['stage', picture]]), (seen) =>
      setInView(seen.has('stage')),
    );
  }, [environment, picture]);

  const plays = stagePlays({
    setting: props.playClips ?? true,
    reducedMotion,
    windowShown,
    webgl,
    visible: props.visible ?? true,
    inView,
  });
  const fromHome = useActiveHomeLive();
  const live = props.live === undefined ? fromHome : props.live;
  const mayPlay = useHomeLive(
    plays && current !== undefined ? { id: `stage-${current.clip.id}`, by: 'stage' } : null,
    live,
  );
  const liveNow = plays && mayPlay && current !== undefined;

  // The 12-second turn, only while the stage plays and nothing holds it.
  const turnMs = props.turnMs ?? STAGE_TURN_MS;
  const holding = held.pointer || held.focus;
  const count = cards.length;
  useEffect(() => {
    if (!liveNow || holding || count < 2) return;
    const timer = setTimeout(() => setIndex((before) => (before + 1) % count), turnMs);
    return () => clearTimeout(timer);
  }, [liveNow, holding, count, turnMs, index]);

  const stageSize = useStillSize(picture);
  const stageStills = useDrawnStills(examples, target, stageSize, codec);
  const thumbSize = useMemo(
    () =>
      stillSizeFor(
        THUMB_WIDTH,
        THUMB_HEIGHT,
        typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1,
      ),
    [],
  );
  const thumbStills = useDrawnStills(examples, target, thumbSize, codec);
  useSyncExternalStore(subscribeStills, stillsVersion);
  const withJar = props.vanilla !== null && props.vanilla !== undefined;
  const stillOf = (clip: ShowcaseClip): string | null =>
    takenStill(stillKey(clip.id, target.id, withJar)) ?? stageStills.get(clip.exampleId) ?? null;

  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const panelId = useId();
  const tabId = useId();
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>): void => {
    const next = stageKeyIndex(event.key, index, count);
    if (next === null) return;
    event.preventDefault();
    setIndex(next);
    tabs.current[next]?.focus();
  };

  if (current === undefined) return null;
  const { clip, example } = current;
  const still = stillOf(clip);
  const View = props.clipView ?? LazyClipView;
  const stillImage =
    still === null ? (
      <span aria-hidden className="block size-full animate-pulse bg-border/40" />
    ) : (
      <img src={still} alt="" className={pixelImageClass} data-testid="home-stage-still" />
    );
  const make = clip.make.type !== 'example';
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the pointer only holds the turn.
    <div
      className="flex min-w-0 flex-col gap-2"
      data-testid="home-stage"
      data-live={liveNow}
      data-clip={clip.id}
      onPointerEnter={() => setHeld((before) => ({ ...before, pointer: true }))}
      onPointerLeave={() => setHeld((before) => ({ ...before, pointer: false }))}
      onFocus={() => setHeld((before) => ({ ...before, focus: true }))}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        setHeld((before) => ({ ...before, focus: false }));
      }}
    >
      <div
        ref={setPicture}
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${tabId}-${index}`}
        className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-bg"
        data-testid="home-stage-picture"
      >
        {liveNow ? (
          <Suspense fallback={stillImage}>
            <View
              key={clip.id}
              clip={clip}
              example={example}
              target={target}
              deps={props.deps}
              vanilla={props.vanilla ?? null}
              stillKey={stillKey(clip.id, target.id, withJar)}
              still={still}
              onWebGLUnavailable={() => setWebglLost(true)}
            />
          </Suspense>
        ) : (
          stillImage
        )}
        <div className="absolute inset-x-0 top-0 flex items-center gap-3 bg-scrim px-3 py-2">
          {liveNow && (
            <span className="shrink-0 rounded-control border border-border-strong px-1.5 py-0.5 font-semibold text-text text-xs">
              Preview
            </span>
          )}
          <h2
            className="min-w-0 flex-1 break-words font-semibold text-lg"
            data-testid="home-stage-title"
          >
            {clip.title}
          </h2>
          <button
            type="button"
            className={make ? primaryButtonClass : secondaryButtonClass}
            data-testid="home-stage-make"
            onClick={() => (make ? props.onMake(clip) : props.onSeeExample(clip))}
          >
            {make ? STAGE_WORDS.make : STAGE_WORDS.see}
          </button>
        </div>
      </div>
      <div
        role="tablist"
        aria-label={STAGE_WORDS.tabs}
        className="flex flex-wrap gap-2"
        data-testid="home-stage-tabs"
      >
        {cards.map((card, at) => {
          const selected = at === index;
          const thumb = thumbStills.get(card.example.id);
          return (
            <button
              key={card.clip.id}
              ref={(element) => {
                tabs.current[at] = element;
              }}
              type="button"
              role="tab"
              id={`${tabId}-${at}`}
              aria-selected={selected}
              aria-controls={panelId}
              aria-label={card.clip.title}
              title={card.clip.title}
              tabIndex={selected ? 0 : -1}
              className={`relative cursor-pointer overflow-hidden rounded-control border-2 p-0 ${
                selected
                  ? 'border-accent ring-2 ring-accent ring-offset-2 ring-offset-panel'
                  : 'border-border-strong hover:border-accent'
              }`}
              style={{ width: THUMB_WIDTH, height: THUMB_HEIGHT }}
              data-testid={`home-stage-tab-${card.clip.id}`}
              onClick={() => setIndex(at)}
              onKeyDown={onTabKey}
            >
              {thumb === undefined ? (
                <span aria-hidden className="block size-full bg-border/40" />
              ) : (
                <img src={thumb} alt="" className={pixelImageClass} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default HeroStage;
