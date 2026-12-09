/**
 * **Put it in my world**, its pure part (ADR 0145 D11, A1, A3, A8; B1129): the turned box and
 * the building's mesh turned in the window, the land and the map to read around the spot, the
 * chunks to mark, the building's function and the line to type, how long the game takes, and
 * the choice of way by the world's state. No DOM, no platform, so it runs in Node tests.
 *
 * Turns are quarter turns clockwise seen from above, about the building's origin block, as
 * main's `placeInSave` and the `turned_90`, `_180` and `_270` functions turn (a point of the box
 * `(x, z)` goes to `(sz - z, x)` for one turn, `@msm/buildings`' `turnPoint`).
 *
 * @packageDocumentation
 */

import type {
  CopyBuildingChunkState,
  CopyBuildingMeshPiece,
  CopyBuildingPlaceAnswer,
  CopyBuildingVec3,
  CopyBuildingWorld,
} from '../../../../shared/copy-building';
import type { PlayStatus } from '../../../../shared/platform';
import { MESH_UNITS } from '../view/mesh-set';

export type Turns = 0 | 1 | 2 | 3;

/** How each turn reads beside **Turn**. */
export const TURN_WORDS = ['as it is', 'a quarter turn', 'half a turn', 'three quarters'] as const;

/** How far around the building the land is read and drawn (ADR 0145 A8). */
export const GROUND_MARGIN = 16;
/** How long the spot rests before the land is read again (D13). */
export const SPOT_REST_MS = 300;
/** Server time a part of a building takes in the game (A3: 0.3 to 0.5 s), rounded up. */
export const SECONDS_PER_PART = 0.5;
/**
 * Steps of a building's function besides its parts (A3 as built, B1130b): the entry only keeps
 * the spot and places nothing, and a last step tidies up; every step runs a tick after the one
 * before, so a building of `n` parts takes `n + 2` steps.
 */
export const STEPS_BESIDE_PARTS = 2;
/** A game tick in seconds. */
export const SECONDS_PER_TICK = 0.05;
/** The most blocks the land under the preview may hold (the world reader's 500,000, kept clear of). */
export const GROUND_BLOCKS_MAX = 400_000;
/** How deep below the lowest column the land is read (A8: the top 48 blocks of each column). */
export const GROUND_DEPTH = 48;

/** The box size after `turns`. */
export function turnedSize(size: CopyBuildingVec3, turns: Turns): CopyBuildingVec3 {
  return turns % 2 === 1 ? [size[2], size[1], size[0]] : [size[0], size[1], size[2]];
}

/** Where a block of a box of `size` is after `turns`, in the turned box. */
export function turnPos(
  pos: CopyBuildingVec3,
  size: CopyBuildingVec3,
  turns: Turns,
): CopyBuildingVec3 {
  const x = pos[0] + 0.5;
  const z = pos[2] + 0.5;
  const [tx, tz] =
    turns === 1
      ? [size[2] - z, x]
      : turns === 2
        ? [size[0] - x, size[2] - z]
        : turns === 3
          ? [z, size[0] - x]
          : [x, z];
  return [Math.floor(tx), pos[1], Math.floor(tz)];
}

/** The world box a building fills when its `origin` block lands on `spot` after `turns`. */
export function placedBox(
  spot: CopyBuildingVec3,
  origin: CopyBuildingVec3,
  size: CopyBuildingVec3,
  turns: Turns,
): { at: CopyBuildingVec3; size: CopyBuildingVec3 } {
  const landed = turnPos(origin, size, turns);
  return {
    at: [spot[0] - landed[0], spot[1] - landed[1], spot[2] - landed[2]],
    size: turnedSize(size, turns),
  };
}

/**
 * One meshed piece of a building of `size` after `turns`: its place in the turned box and its
 * corners turned with it. A turn about the up axis keeps every face's winding, so the view's
 * back-face culling still holds.
 */
export function turnPiece(
  piece: CopyBuildingMeshPiece,
  size: CopyBuildingVec3,
  turns: Turns,
): CopyBuildingMeshPiece {
  if (turns === 0) return piece;
  const [ox, oy, oz] = piece.offset;
  const [w, , d] = piece.size;
  const offset: CopyBuildingVec3 =
    turns === 1
      ? [size[2] - oz - d, oy, ox]
      : turns === 2
        ? [size[0] - ox - w, oy, size[2] - oz - d]
        : [oz, oy, size[0] - ox - w];
  const W = w * MESH_UNITS;
  const D = d * MESH_UNITS;
  const from = piece.positions;
  const positions = new Int16Array(from.length);
  for (let at = 0; at < from.length; at += 3) {
    const x = from[at] as number;
    const z = from[at + 2] as number;
    positions[at] = turns === 1 ? D - z : turns === 2 ? W - x : z;
    positions[at + 1] = from[at + 1] as number;
    positions[at + 2] = turns === 1 ? x : turns === 2 ? D - z : W - x;
  }
  return { ...piece, offset, size: turnedSize(piece.size, turns), positions };
}

/** `<ns>:build/<path>` and its turned forms (the kind's lowering, B1121). */
export function buildFunctionId(buildingId: string, turns: Turns): string {
  const colon = buildingId.indexOf(':');
  const turn = ['', '/turned_90', '/turned_180', '/turned_270'][turns];
  return `${buildingId.slice(0, colon)}:build/${buildingId.slice(colon + 1)}${turn}`;
}

/** The line to type in the game or a server's console (as main's `installForGame` writes it). */
export function gameLine(fn: string, dimension: string, spot: CopyBuildingVec3): string {
  return `execute in ${dimension} positioned ${spot[0]} ${spot[1]} ${spot[2]} run function ${fn}`;
}

/** The parts a building's function places over ticks (A3: pieces in order, entries to a budget). */
export function partsOf(entries: readonly number[], budget: number): number {
  let parts = 0;
  let sum = 0;
  for (const count of entries) {
    if (parts === 0 || sum + count > budget) {
      parts += 1;
      sum = 0;
    }
    sum += count;
  }
  return parts;
}

/** About how many seconds the game takes to place `parts` parts: `parts + 2` steps a tick apart. */
export function buildingSeconds(parts: number): number {
  return Math.max(
    1,
    Math.ceil(parts * SECONDS_PER_PART + (parts + STEPS_BESIDE_PARTS) * SECONDS_PER_TICK),
  );
}

/**
 * What the window says once the game has run the building's function. That function only keeps
 * the spot (B1130b): the blocks come from the next tick on, so nothing is built yet.
 */
export function buildingLine(parts: number, spot: CopyBuildingVec3): string {
  if (parts <= 1) return `Building at ${spot.join(' ')}: it appears in a moment.`;
  const seconds = buildingSeconds(parts);
  return `Building at ${spot.join(' ')}: about ${seconds} second${seconds === 1 ? '' : 's'}.`;
}

/** The area of the top-down map: the box and the margin around it, as main's `readHeights` takes it. */
export function heightsArea(
  box: { at: CopyBuildingVec3; size: CopyBuildingVec3 },
  maxRadius: number,
) {
  const centre = {
    x: Math.floor(box.at[0] + box.size[0] / 2),
    z: Math.floor(box.at[2] + box.size[2] / 2),
  };
  const radius = Math.min(
    maxRadius,
    Math.ceil(Math.max(box.size[0], box.size[2]) / 2) + GROUND_MARGIN,
  );
  return { centre, radius };
}

/** The lowest and highest column of a heights map, ignoring columns with no block. */
export function heightRange(
  heights: Int16Array,
  none = -32768,
): { min: number; max: number } | null {
  let min = Infinity;
  let max = -Infinity;
  for (const h of heights) {
    if (h === none) continue;
    if (h < min) min = h;
    if (h > max) max = h;
  }
  return min === Infinity ? null : { min, max };
}

/**
 * The land to read for the preview (A8): the building's box and {@link GROUND_MARGIN} blocks
 * around it, from {@link GROUND_DEPTH} below the lowest column (or the building's foot) to the
 * highest column or the building's top. Smaller for a wide box, so the land stays under
 * {@link GROUND_BLOCKS_MAX} blocks; `margin` and `depth` give a retry's smaller box.
 */
export function groundBox(
  box: { at: CopyBuildingVec3; size: CopyBuildingVec3 },
  range: { min: number; max: number } | null,
  margin = GROUND_MARGIN,
  depth = GROUND_DEPTH,
): { from: CopyBuildingVec3; to: CopyBuildingVec3 } {
  const columns = (box.size[0] + 2 * margin) * (box.size[2] + 2 * margin);
  const deep = Math.max(2, Math.min(depth, Math.floor(GROUND_BLOCKS_MAX / Math.max(1, columns))));
  const low = Math.min(range?.min ?? box.at[1], box.at[1]);
  const high = Math.max(range?.max ?? box.at[1], box.at[1] + box.size[1] - 1);
  return {
    from: [box.at[0] - margin, Math.max(low - deep, high - 383), box.at[2] - margin],
    to: [box.at[0] + box.size[0] - 1 + margin, high, box.at[2] + box.size[2] - 1 + margin],
  };
}

/** The chunks a box of the world covers, by chunk coordinates. */
export function chunksUnder(box: {
  at: CopyBuildingVec3;
  size: CopyBuildingVec3;
}): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  const x1 = Math.floor((box.at[0] + box.size[0] - 1) / 16);
  const z1 = Math.floor((box.at[2] + box.size[2] - 1) / 16);
  for (let z = Math.floor(box.at[2] / 16); z <= z1; z += 1)
    for (let x = Math.floor(box.at[0] / 16); x <= x1; x += 1) out.push({ x, z });
  return out;
}

/** A chunk the map marks: why a straight write would refuse it. */
export interface ChunkMark {
  x: number;
  z: number;
  reason: Exclude<CopyBuildingChunkState, 'ok'> | 'outside_height';
}

/**
 * The chunks under the building that would refuse a straight write (A1): those main's check
 * named, else those the map says are missing, not finished or from another version.
 */
export function chunkMarks(
  box: { at: CopyBuildingVec3; size: CopyBuildingVec3 },
  map: {
    chunks: {
      x: number;
      z: number;
      countX: number;
      countZ: number;
      states: CopyBuildingChunkState[];
    };
  } | null,
  check: CopyBuildingPlaceAnswer | null,
): ChunkMark[] {
  if (check !== null && !check.ok && check.chunks !== undefined) return check.chunks;
  if (map === null) return [];
  const out: ChunkMark[] = [];
  const { chunks } = map;
  for (const { x, z } of chunksUnder(box)) {
    const cx = x - chunks.x;
    const cz = z - chunks.z;
    if (cx < 0 || cz < 0 || cx >= chunks.countX || cz >= chunks.countZ) continue;
    const state = chunks.states[cz * chunks.countX + cx];
    if (state !== undefined && state !== 'ok') out.push({ x, z, reason: state });
  }
  return out;
}

/** Play's status as this dialog reads it: with the player's place and a run's answer (B1122). */
export type PlaySeen = PlayStatus & {
  player?: { dimension: string; x: number; y: number; z: number } | null;
  handled: (NonNullable<PlayStatus['handled']> & { result?: string }) | null;
};

/** The game folder id main gives the managed Play instance when discovery did not list it. */
export const PLAY_GAME_FOLDER = 'msm-play';

/** Whether Play has `world` open now, in the managed instance. */
export function isPlayWorld(world: CopyBuildingWorld | null, play: PlaySeen | null): boolean {
  if (world === null || play === null || play.world === null || world.folder !== play.world)
    return false;
  return world.gameFolder?.id === PLAY_GAME_FOLDER || world.gameFolder?.name === play.instanceName;
}

/** How **In the game** goes. */
export type GameVia =
  /** Play's `run_function`: the game builds it and answers. */
  | 'play'
  /** Play's world, whose mod already holds the function: the line only. */
  | 'line'
  /** Any other world: the data pack into `datapacks/`, then the line. */
  | 'pack';

export interface WayFacts {
  /** The world's state; `null` while it is asked. */
  open: 'open' | 'closed' | 'unknown' | null;
  /** Main's `placeInSave` check, `null` while it runs. */
  check: CopyBuildingPlaceAnswer | null;
  /** Whether the building is in the project (only then has it a function). */
  inProject: boolean;
  /** Whether Play has this world open. */
  playHere: boolean;
  /** Whether this app can ask Play to run a function. */
  canRun: boolean;
}

export interface Ways {
  game: { via: GameVia; sentence: string } | null;
  /** Why **In the game** is not offered. */
  gameRefused: string | null;
  save: { sentence: string } | null;
  /** Why **Straight into the save** is not offered (main's A1 sentence). */
  saveRefused: string | null;
  /** The way chosen for the user. */
  chosen: 'game' | 'save' | null;
}

const CHEATS =
  'It needs cheats on (or Open to LAN with cheats); on a server, an operator types it.';

/**
 * The ways the world's state allows (D11, A1), each said in one sentence: **In the game** for a
 * building in the project (by Play when Play has the world open and this app can ask it, else by
 * the line to type), and **Straight into the save** only when Minecraft is closed and main's
 * check passed every chunk. In the game is chosen whenever it is offered (vetoable default 2).
 */
export function chooseWays(facts: WayFacts): Ways {
  let game: Ways['game'] = null;
  let gameRefused: string | null = null;
  if (!facts.inProject) {
    gameRefused = 'Add it to your mod first: only a building in your mod has a function to run.';
  } else if (facts.playHere && facts.canRun) {
    game = {
      via: 'play',
      sentence: 'Play has this world open: MCSuperMods asks the game to build it.',
    };
  } else if (facts.playHere) {
    game = {
      via: 'line',
      sentence:
        'Your mod is in Play’s game: press Reload if the building is new, then type the line there.',
    };
  } else {
    game = {
      via: 'pack',
      sentence: `MCSuperMods puts your mod’s data pack into the world and gives you the line to type.${facts.open === 'open' ? ' The game has it open: type /reload first.' : ''} ${CHEATS}`,
    };
  }
  const { check } = facts;
  const passed = facts.open === 'closed' && check !== null && check.ok && check.checked;
  const save = passed
    ? {
        sentence:
          'Minecraft is closed and the land is finished: MCSuperMods backs the world up, then writes the building in. Take it back out undoes it.',
      }
    : null;
  const saveRefused = check !== null && !check.ok ? check.message : null;
  return {
    game,
    gameRefused,
    save,
    saveRefused,
    chosen: game !== null ? 'game' : save !== null ? 'save' : null,
  };
}

/** What a check found under the building, in plain sentences (Show what it replaces). */
export function replacesWords(check: CopyBuildingPlaceAnswer | null): string[] {
  if (check === null || !check.ok || !check.checked) return [];
  const { replaces } = check;
  const n = (value: number) => value.toLocaleString('en-GB');
  const out = [
    `It replaces ${n(replaces.blocks)} block${replaces.blocks === 1 ? '' : 's'} of the world.`,
  ];
  if (replaces.containersWithItems > 0)
    out.push(`Containers with items in, items and all: ${n(replaces.containersWithItems)}.`);
  else if (replaces.blockEntities > 0)
    out.push(`Signs, spawners and the like among them: ${n(replaces.blockEntities)}.`);
  return out;
}

/** CL11, said beside the preview. */
export const NO_CLEARING =
  'A building does not clear the space inside its box: where it has no block, the world’s block stays.';
