/**
 * **From one of my worlds**, its pure part (ADR 0145 D4, D9; B1126): the box by two corners or
 * around a spot, its size and chunks, D9's limits said before the read, what the top-down map
 * says of the chunks in the box, and what the step remembers for a project. No DOM and no
 * platform, so it runs in Node tests.
 *
 * @packageDocumentation
 */

import type {
  CopyBuildingChunkState,
  CopyBuildingReadHeightsAnswer,
  CopyBuildingVec3,
  CopyBuildingWorld,
} from '../../../../shared/copy-building';

/**
 * D9's limits as the step says them before a read. The same numbers as `@msm/buildings`'
 * `BUILDING_LIMITS` (the window may not import its values; a test holds them equal).
 */
export const BOX_LIMITS = { size: [512, 384, 512] as const, blocks: 500_000 };
/** The widest map main reads, in blocks from its centre (`COPY_BUILDING_HEIGHTS_MAX_RADIUS`). */
export const MAP_MAX_RADIUS = 256;
/** The narrowest map, in blocks from its centre. */
export const MAP_MIN_RADIUS = 64;
/** How much land the map shows around the box. */
export const MAP_MARGIN = 32;
/** D4's sentence for a world last saved before data version 2844 (ADR 0145 A4, CL3); main marks those not readable. */
export const TOO_OLD = 'Open this world in Minecraft 1.18 or newer once, then copy from it.';

/** A box of blocks, both corners inside it. */
export interface Box {
  min: CopyBuildingVec3;
  max: CopyBuildingVec3;
}

/** A box around a spot: centred across, `below` blocks under the spot to the bottom. */
export interface AroundSpot {
  spot: CopyBuildingVec3;
  size: CopyBuildingVec3;
  below: number;
}

const ax = [0, 1, 2] as const;
const vec = (f: (axis: 0 | 1 | 2) => number): CopyBuildingVec3 => [f(0), f(1), f(2)];

/** The box with these two corners; either may be the larger on any axis. */
export function boxFromCorners(from: CopyBuildingVec3, to: CopyBuildingVec3): Box {
  return {
    min: vec((a) => Math.min(from[a], to[a])),
    max: vec((a) => Math.max(from[a], to[a])),
  };
}

/** The box around a spot; a side below 1 counts as 1. */
export function boxAround(around: AroundSpot): Box {
  const size = vec((a) => Math.max(1, Math.floor(around.size[a])));
  const min: CopyBuildingVec3 = [
    around.spot[0] - Math.floor(size[0] / 2),
    around.spot[1] - Math.max(0, Math.floor(around.below)),
    around.spot[2] - Math.floor(size[2] / 2),
  ];
  return { min, max: vec((a) => min[a] + size[a] - 1) };
}

/** The spot and size a box is around (to switch from corners to a spot). */
export function aroundOf(box: Box, below: number): AroundSpot {
  const size = sizeOf(box);
  const keep = Math.min(Math.max(0, Math.floor(below)), size[1] - 1);
  return {
    spot: [
      box.min[0] + Math.floor(size[0] / 2),
      box.min[1] + keep,
      box.min[2] + Math.floor(size[2] / 2),
    ],
    size,
    below: keep,
  };
}

/** Blocks along each axis. */
export function sizeOf(box: Box): CopyBuildingVec3 {
  return vec((a) => box.max[a] - box.min[a] + 1);
}

/** Places in the box. */
export function volumeOf(box: Box): number {
  const [x, y, z] = sizeOf(box);
  return x * y * z;
}

/** The chunks the box touches, as chunk coordinates (inclusive). */
export function chunkRange(box: Box): { x0: number; z0: number; x1: number; z1: number } {
  return {
    x0: box.min[0] >> 4,
    z0: box.min[2] >> 4,
    x1: box.max[0] >> 4,
    z1: box.max[2] >> 4,
  };
}

/** How many chunks the box touches. */
export function chunkCount(box: Box): number {
  const r = chunkRange(box);
  return (r.x1 - r.x0 + 1) * (r.z1 - r.z0 + 1);
}

/** The box moved across by `dx`, `dz`. */
export function moveBox(box: Box, dx: number, dz: number): Box {
  return {
    min: [box.min[0] + dx, box.min[1], box.min[2] + dz],
    max: [box.max[0] + dx, box.max[1], box.max[2] + dz],
  };
}

/** The box's middle column. */
export function centreOf(box: Box): { x: number; z: number } {
  return {
    x: box.min[0] + Math.floor((box.max[0] - box.min[0] + 1) / 2),
    z: box.min[2] + Math.floor((box.max[2] - box.min[2] + 1) / 2),
  };
}

/** A whole number as typed, or `null`. */
export function parseWhole(text: string): number | null {
  const trimmed = text.trim();
  if (!/^-?\d{1,9}$/.test(trimmed)) return null;
  return Number(trimmed);
}

const whole = (n: number): string => n.toLocaleString('en-GB');

/** The size line said before the read. */
export function sizeLine(box: Box): string {
  const [w, h, d] = sizeOf(box);
  const chunks = chunkCount(box);
  return `${w} × ${h} × ${d} blocks (wide, high, deep): ${whole(volumeOf(box))} places in ${whole(chunks)} ${chunks === 1 ? 'chunk' : 'chunks'}.`;
}

/**
 * D9's limits, said before the read: a refusal when a side is too long (the read is not
 * offered), and the block limit, which only the read can count.
 */
export function limitLines(box: Box): { refusal: string | null; note: string } {
  const size = sizeOf(box);
  const [mx, my, mz] = BOX_LIMITS.size;
  const refusal = ax.some((a) => size[a] > BOX_LIMITS.size[a])
    ? `This box is ${size[0]} by ${size[1]} by ${size[2]} blocks. A copy can be at most ${mx} by ${my} by ${mz} blocks: make the box smaller.`
    : null;
  const note = `A copy has at most ${whole(BOX_LIMITS.blocks)} blocks that are not air${volumeOf(box) > BOX_LIMITS.blocks ? ': the read stops if this box holds more.' : '; this box fits.'}`;
  return { refusal, note };
}

/** A map main answered. */
export type HeightsMap = Extract<CopyBuildingReadHeightsAnswer, { ok: true }>;

/** The radius of the map for a box: its half width with a margin, within main's limits. */
export function mapRadiusFor(box: Box): number {
  const [w, , d] = sizeOf(box);
  const half = Math.ceil(Math.max(w, d) / 2) + MAP_MARGIN;
  return Math.min(MAP_MAX_RADIUS, Math.max(MAP_MIN_RADIUS, half));
}

/** Whether the map shows the whole box across, so it need not be read again. */
export function mapCovers(map: HeightsMap | null, box: Box): boolean {
  if (map === null) return false;
  return (
    box.min[0] >= map.origin.x &&
    box.min[2] >= map.origin.z &&
    box.max[0] < map.origin.x + map.size.x &&
    box.max[2] < map.origin.z + map.size.z
  );
}

/** The state of the chunk at chunk coordinates `cx`, `cz` on the map; `null` off the map. */
export function chunkStateAt(
  map: HeightsMap,
  cx: number,
  cz: number,
): CopyBuildingChunkState | null {
  const { chunks } = map;
  const x = cx - chunks.x;
  const z = cz - chunks.z;
  if (x < 0 || z < 0 || x >= chunks.countX || z >= chunks.countZ) return null;
  return chunks.states[z * chunks.countX + x] ?? null;
}

/** The chunks of the box by their state on the map; `unseen` for those off the map. */
export function chunksInBox(
  map: HeightsMap,
  box: Box,
): Partial<Record<CopyBuildingChunkState | 'unseen', number>> {
  const r = chunkRange(box);
  const out: Partial<Record<CopyBuildingChunkState | 'unseen', number>> = {};
  for (let cz = r.z0; cz <= r.z1; cz += 1) {
    for (let cx = r.x0; cx <= r.x1; cx += 1) {
      const state = chunkStateAt(map, cx, cz) ?? 'unseen';
      out[state] = (out[state] ?? 0) + 1;
    }
  }
  return out;
}

/** What the map's chunks mean for a read of the box, one sentence a kind. */
export function chunkLines(map: HeightsMap, box: Box): string[] {
  const found = chunksInBox(map, box);
  return CHUNK_LINES.flatMap(([state, past, rest]) => {
    const n = found[state] ?? 0;
    if (n === 0) return [];
    const verb = past ? (n === 1 ? 'was' : 'were') : n === 1 ? 'is' : 'are';
    return [`${chunksWord(n)} of the box ${verb} ${rest}`];
  });
}

/** "1 chunk", "2 chunks". */
export const chunksWord = (n: number): string => (n === 1 ? '1 chunk' : `${whole(n)} chunks`);

/** A state, whether its sentence is in the past, and the rest of the sentence. */
const CHUNK_LINES: [CopyBuildingChunkState, boolean, string][] = [
  ['missing', true, 'never made: there is nothing to copy there.'],
  ['not_full', false, 'not finished yet: what is there is copied as it is.'],
  [
    'old_version',
    true,
    'last saved by an older Minecraft: copied as saved, or refused if older than 1.18.',
  ],
  [
    'newer_version',
    true,
    'saved by a newer Minecraft than this mod is made for, so the read stops there.',
  ],
  ['unreadable', false, 'not readable, so the read stops there.'],
];

/** A dimension's plain name. */
export function dimensionName(id: string): string {
  if (id === 'minecraft:overworld') return 'The Overworld';
  if (id === 'minecraft:the_nether') return 'The Nether';
  if (id === 'minecraft:the_end') return 'The End';
  return id;
}

// ---------------------------------------------------------------------------------------------
// What the step remembers for a project
// ---------------------------------------------------------------------------------------------

/** What the step keeps for a project: the world, the dimension and the box. */
export interface WorldMemory {
  world: string | null;
  /** The folder name of a chosen world folder, to ask for it again after the app restarts. */
  chosenName: string | null;
  dimension: string;
  mode: 'around' | 'corners';
  around: AroundSpot;
  corners: { from: CopyBuildingVec3; to: CopyBuildingVec3 };
}

/** A new step's start. */
export function defaultMemory(): WorldMemory {
  return {
    world: null,
    chosenName: null,
    dimension: 'minecraft:overworld',
    mode: 'around',
    around: { spot: [0, 64, 0], size: [32, 32, 32], below: 1 },
    corners: { from: [-16, 63, -16], to: [15, 94, 15] },
  };
}

const isVec = (value: unknown): value is CopyBuildingVec3 =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((n) => typeof n === 'number' && Number.isInteger(n) && Math.abs(n) < 1e9);

/** A memory read back; anything broken gives the defaults. */
export function parseMemory(text: string | null): WorldMemory {
  const base = defaultMemory();
  try {
    const m = { ...base, ...JSON.parse(text ?? '{}') } as WorldMemory;
    const ok =
      typeof m.dimension === 'string' &&
      [m.world, m.chosenName].every((v) => v === null || typeof v === 'string') &&
      (m.mode === 'around' || m.mode === 'corners') &&
      isVec(m.around?.spot) &&
      isVec(m.around.size) &&
      typeof m.around.below === 'number' &&
      isVec(m.corners?.from) &&
      isVec(m.corners.to);
    return ok ? m : base;
  } catch {
    return base;
  }
}

/** The storage key of a project's memory. */
export const memoryKey = (project: string): string => `msm.copy-building.world.v1:${project}`;

/** The world folders chosen in each project during this run (main's ids last one run). */
const chosenThisRun = new Map<string, Set<string>>();

/** Notes a world folder chosen in `project`. */
export function noteChosen(project: string, id: string): void {
  let ids = chosenThisRun.get(project);
  if (ids === undefined) {
    ids = new Set();
    chosenThisRun.set(project, ids);
  }
  ids.add(id);
}

/**
 * The worlds `project` sees: every world of a game folder, and only the world folders chosen in
 * it (a chosen folder is remembered for its project only).
 */
export function worldsFor(
  project: string,
  worlds: readonly CopyBuildingWorld[],
): CopyBuildingWorld[] {
  const mine = chosenThisRun.get(project);
  return worlds.filter((world) => world.gameFolder !== null || (mine?.has(world.id) ?? false));
}
