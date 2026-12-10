/**
 * The drawn still of a world card (ADR 0128 D3): a world example has no pictures of its own, so
 * its ordinary drawn still (`drawn-still.ts`) is only a plain tint, an empty grey frame. Instead
 * the card's land is made as its clip makes it (a silent {@link ClipPlayer} on the example's
 * generated ground) and drawn from the clip's camera at `stillAt` by `land-picture.ts`, without
 * WebGL, at the card's still size.
 *
 * - The land comes from a terrain worker of the stills' own, not the clips' (one clip at a time
 *   keeps its worker), made on first use and let go once no still is being drawn.
 * - One still is made at a time; each is cached as a promise by clip, target and size. A land
 *   that cannot be made rejects with the clip player's words, and is not kept, so a later look
 *   may try again.
 * - A still is made only while someone waits for it (map-rc): a caller passes a `signal`, aborted
 *   when its cards are gone (the gallery unmounted, or measured at another size). Once every
 *   caller of a still has stopped waiting (and none asked again in the same turn), it is not
 *   started, or stops at its next step (the example's files lowered, the land made), is not
 *   kept, and its worker is let go. Before this, Home's gallery went on making every world
 *   card's still for seconds after a project was opened, on the main thread (the clip's ground,
 *   the drawing, the PNG) and on a worker of its own, and the live world map's redraw after an
 *   edit waited behind it.
 * - Loaded lazily by the gallery, only for cards on a generated ground.
 *
 * @packageDocumentation
 */

import type { ExampleProject, Target } from '@msm/plugin-api';
import type { RgbaImage } from '../components/texture-editor/pixels';
import { imageDataUrl } from '../components/texture-editor/png-canvas';
import { TerrainClient } from '../terrain/client';
import type { CameraPose } from '../tryit/render/camera';
import { cameraAt } from './camera-path';
import type { PlayableClip, ShowcaseClip } from './clip';
import { ClipPlayer } from './clip-player';
import { CANVAS_CODEC, type StillCodec, type StillSize } from './drawn-still';
import { type ExampleFilesDeps, exampleFiles } from './example-files';
import { drawLand } from './land-picture';
import { playable } from './scripts';

/** How long a still waits for its land before giving up. */
export const LAND_STILL_WAIT_MS = 60_000;

/** What making a land still needs. */
export interface LandStillOptions {
  readonly deps: ExampleFilesDeps;
  readonly size: StillSize;
  readonly codec?: StillCodec;
  /** The terrain client (tests); default the stills' own worker. */
  readonly terrain?: TerrainClient;
  /** Draws the land (tests); default {@link drawLand}. */
  readonly draw?: (player: ClipPlayer, pose: CameraPose, size: StillSize) => RgbaImage;
  /**
   * Aborted when the caller no longer wants the still (its cards are gone). Without it the
   * caller waits for good, and the still is always made.
   */
  readonly signal?: AbortSignal;
}

/** The words a still no longer waited for rejects with (never shown: its cards are gone). */
export const LAND_STILL_STOPPED = 'The still is no longer wanted.';

/** One still being made or made: its promise, and the callers waiting for it. */
interface LandStillEntry {
  readonly made: Promise<string>;
  /** Aborted when the last caller stops waiting before the still is made. */
  readonly stop: AbortController;
  /** Callers waiting for it; one without a signal waits for good. */
  waiting: number;
  settled: boolean;
}

const cache = new Map<string, LandStillEntry>();
let queue: Promise<unknown> = Promise.resolve();
let shared: TerrainClient | null = null;
let busy = 0;

/** Forgets every land still (tests). */
export function clearLandStills(): void {
  cache.clear();
}

/** The camera of `clip` at its `stillAt` (its keys; the player's camera otherwise). */
export function stillPose(clip: PlayableClip, player: ClipPlayer): CameraPose {
  const camera = clip.camera;
  if (camera.type === 'keys' || camera.type === 'follow') {
    if (camera.keys.length > 0) return cameraAt(camera.keys, clip.stillAt);
  }
  return player.camera();
}

function stillsClient(): TerrainClient {
  shared ??= new TerrainClient();
  return shared;
}

/**
 * The land still of `clip` (a clip on a `generated` ground) as a PNG `data:` URL, `size.width`
 * by `size.height` pixels.
 */
export function landStill(
  clip: ShowcaseClip,
  example: ExampleProject,
  target: Target,
  options: LandStillOptions,
): Promise<string> {
  const { size, signal } = options;
  if (signal?.aborted === true) return Promise.reject(new Error(LAND_STILL_STOPPED));
  const key = `${clip.id}\u0000${target.id}\u0000${size.width}x${size.height}`;
  let entry = cache.get(key);
  if (entry === undefined) {
    const ownClient = options.terrain === undefined;
    if (ownClient) busy += 1;
    const stop = new AbortController();
    const made = queue
      .then(() => makeLandStill(clip, example, target, options, stop.signal))
      .finally(() => {
        if (!ownClient) return;
        busy -= 1;
        if (busy === 0) {
          shared?.dispose();
          shared = null;
        }
      });
    const fresh: LandStillEntry = { made, stop, waiting: 0, settled: false };
    queue = made.catch(() => undefined);
    cache.set(key, fresh);
    made.then(
      () => {
        fresh.settled = true;
      },
      () => {
        fresh.settled = true;
        if (cache.get(key) === fresh) cache.delete(key);
      },
    );
    entry = fresh;
  }
  return waitFor(key, entry, signal);
}

/** `entry`'s still for one caller, until its `signal` is aborted. */
function waitFor(
  key: string,
  entry: LandStillEntry,
  signal: AbortSignal | undefined,
): Promise<string> {
  entry.waiting += 1;
  if (signal === undefined) return entry.made;
  return new Promise<string>((resolve, reject) => {
    const stopWaiting = (): void => {
      entry.waiting -= 1;
      reject(new Error(LAND_STILL_STOPPED));
      // Looked at once the current work is done, so cards asking again at once (an effect run
      // again with the same cards) keep the still under way.
      setTimeout(() => {
        if (entry.waiting > 0 || entry.settled) return;
        // Nobody waits: not made, or stopped at its next step, and not kept.
        entry.stop.abort();
        if (cache.get(key) === entry) cache.delete(key);
      }, 0);
    };
    signal.addEventListener('abort', stopWaiting, { once: true });
    entry.made.then(
      (url) => {
        signal.removeEventListener('abort', stopWaiting);
        resolve(url);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', stopWaiting);
        reject(error);
      },
    );
  });
}

/** Throws when nobody waits for the still any more. */
function checkWanted(stop: AbortSignal): void {
  if (stop.aborted) throw new Error(LAND_STILL_STOPPED);
}

async function makeLandStill(
  line: ShowcaseClip,
  example: ExampleProject,
  target: Target,
  options: LandStillOptions,
  stop: AbortSignal,
): Promise<string> {
  checkWanted(stop);
  const clip = playable(line);
  if (clip.ground.kind !== 'generated') throw new Error('This card is not a world.');
  const files = await exampleFiles(example, target, options.deps);
  checkWanted(stop);
  const player = new ClipPlayer({
    clip,
    example: files,
    terrain: options.terrain ?? stillsClient(),
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped: (() => void) | undefined;
  try {
    await Promise.race([
      player.whenGround(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('The land took too long to make.')),
          LAND_STILL_WAIT_MS,
        );
        stopped = () => reject(new Error(LAND_STILL_STOPPED));
        stop.addEventListener('abort', stopped, { once: true });
      }),
    ]);
    checkWanted(stop);
    // The first tick puts the setup in place, as the clip's first frame has it.
    player.stepTick();
    const pose = stillPose(clip, player);
    const image =
      options.draw?.(player, pose, options.size) ??
      drawLand(player.area.source.world, pose, options.size.width, options.size.height);
    return imageDataUrl((options.codec ?? CANVAS_CODEC).encode(image));
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (stopped !== undefined) stop.removeEventListener('abort', stopped);
    player.dispose();
  }
}
