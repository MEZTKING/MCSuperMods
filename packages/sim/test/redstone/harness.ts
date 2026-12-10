/**
 * Plays a case of the B900 spike (`spike-src/cases.py`) through the redstone engine and compares
 * the area with the game's trace at the end of every tick (plan brief B902; RL5: the order of
 * changes inside a tick is not compared).
 *
 * The case's area stands on the spike's floor: its `y = -1` layer is grass (a conductor) over the
 * drawn floor, everywhere (the spike's flat world) or, for B909's parity fixture, only under the
 * case's box and one block round it, as `RedstoneParityTest` clears it (`Placement.floor`; a
 * slime block pulling the grass under it pulls a line that ends there, `piston_sticking`). Only
 * the case's box is compared (the game's trace covers nothing else). The build is placed in its first tick from the states the game's trace shows for
 * that tick (so dust shapes and properties the case leaves out are the game's), its setup
 * commands fill containers, then each step runs at the start of its tick, as the spike's tracer
 * ran it.
 *
 * Every step kind the B900 and B1076 spikes and B909's fixture use is played here (`use`, with a
 * `face` and a held block placing it there; `place`, `break`, `cmd`, `items`, `frame`, `step_on`,
 * `step_off`, `close`, `probe`, `wait`), and the commands they run: containers filled, `time set`,
 * `summon` of a pig, an armour stand or an item frame, `summon` of an item, an arrow, a minecart,
 * lit TNT or a lightning bolt (the engine's things, B1084, with their `Motion` and `fuse`), `kill`
 * (a killed pig leaves its body for the engine's things), `data merge block`, `setblock` and
 * `fill` (with neighbour updates, as the game's), a structure block saving its region when a
 * redstone block powers it, and `place template` (blocks set with no neighbour update and frames
 * hung quietly, B1076 R35). A command left is `unplayable`: the case cannot match. Each command is
 * told to the engine one at a time (`commandDone`, as Try it does since B1095; Part 2's F12).
 *
 * B1186 (ADR 0138 D22 as replaced and D24 as amended) adds the stand-in's hand on item frames
 * (`hang_frame` sneaking, `use_frame` with what the step puts in the hand, `hit_frame`, through
 * the same `hangFrameByHand`, `useFrameByHand` and `hitFrameByHand` as Try it, with the target's
 * preview facts, `Placement.previewFacts`), `drop` (an item or an arrow straight down) and
 * `attack` (the stand-in hurting or killing a mob: `entity_damage`, and `entity_die` with its
 * body left, sent as Try it's host sends them), and the builds' own game events before tick 0
 * (the B1184 probe's R56): from the build's tick, the events the game sends for its setup lines
 * and for the blocks it breaks as the build is placed, as measured ({@link SETUP_SENDS},
 * {@link BUILD_DROP_SENDS}), given to the engine through `Vibrations.preTick`.
 */

import { readFileSync } from 'node:fs';
import type { JsonObject, PreviewFacts, RedstoneFacts } from '@msm/plugin-api';
import { parseSnbt } from '../../src/commands/vanilla.js';
import { PLAYER } from '../../src/events/actions.js';
import type { DispenseHost } from '../../src/redstone/dispense.js';
import {
  createRedstoneEngine,
  hangFrameByHand,
  hitFrameByHand,
  RedstoneEngineImpl,
  useFrameByHand,
} from '../../src/redstone/index.js';
import { DIR_NAMES, dirOf, step as stepTo } from '../../src/redstone/parts/part.js';
import { parseTraceState, traceState } from '../../src/redstone/trace.js';
import type {
  RedstoneChangeCause,
  RedstoneEngine,
  RedstoneEntity,
  RedstoneFrameFacing,
  RedstoneItemFrame,
  RedstoneProjectBlocks,
  RedstoneTimedGameEvent,
} from '../../src/redstone/types.js';
import type { BlockPos, BlockState } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';

type Pos3 = readonly [number, number, number];

export interface SpikeStep {
  readonly at: number;
  readonly do: string;
  readonly pos?: readonly number[];
  readonly block?: string;
  readonly cmd?: string;
  readonly n?: number;
  readonly face?: string;
  /** A `frame` step's facing (when it hangs a new frame), item and rotation. */
  readonly facing?: string;
  readonly item?: string;
  readonly rotation?: number;
  /** `use_frame`: what the stand-in holds (an empty hand when absent). */
  readonly hand?: string;
  /** `use_frame`, `hit_frame`: the stand-in sneaks. */
  readonly sneak?: boolean;
  /** `drop`: what falls (`item` or `arrow`). */
  readonly thing?: string;
  /** `attack`: a player's attack that kills the mob (the stand-in's own hit, which hurts it, when absent). */
  readonly kill?: boolean;
}

export interface SpikeTarget {
  readonly trace: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly end: number;
  readonly runs: number;
  readonly sameTrace: number;
}

export interface SpikeCase {
  readonly name: string;
  readonly group: string;
  readonly build: readonly (readonly [Pos3, string])[];
  readonly steps: readonly SpikeStep[];
  readonly lo: Pos3;
  readonly hi: Pos3;
  readonly setup?: readonly string[];
  readonly settle?: number;
  readonly sameOnBothTargets: boolean;
  readonly targets: Readonly<Record<string, SpikeTarget>>;
}

/** The spike's cases with both targets' traces. */
export function loadSpikeCases(): readonly SpikeCase[] {
  const url = new URL('../fixtures/redstone-spike-cases.json', import.meta.url);
  return (JSON.parse(readFileSync(url, 'utf8')) as { cases: SpikeCase[] }).cases;
}

/** One difference between the engine and the game. */
export interface Mismatch {
  readonly tick: number;
  readonly pos: string;
  readonly game: string;
  readonly engine: string;
}

export interface PlayResult {
  /** The first tick that differs with every block that differs in it, or none. */
  readonly mismatches: readonly Mismatch[];
  /** Steps the harness cannot play (a summoned arrow, lightning): the case cannot match. */
  readonly unplayable: readonly string[];
  /** The engine's trace, by tick, in case coordinates (for determinism checks). */
  readonly trace: string;
  /** The engine, for further checks. */
  readonly engine: RedstoneEngine;
  /** Each tick's time in milliseconds from the build on, when asked for. */
  readonly tickTimes: readonly number[];
  /** The lines it wrote, and what it said happens only in Minecraft. */
  readonly lines: readonly string[];
  readonly said: readonly string[];
}

const MARGIN = 4;

/** Where a case is moved to in the area, and how it is turned. */
export interface Placement {
  /** Added to the case's coordinates (after turning). */
  readonly shift?: BlockPos;
  /** Measure each tick (all its phases and steps), in milliseconds. */
  readonly timed?: boolean;
  /**
   * The world clock's lead over the case's ticks (the engine's tick is the case's plus this):
   * the spike's world clock is not in its traces, and a daylight detector looks only when it is
   * a multiple of `timing.daylightDetectorEvery` (B909's fixture fixes it at 0).
   */
  readonly phase?: number;
  /** Compare only these blocks (`x,y,z` in case coordinates; RL4's random arrow landing). */
  readonly compareOnly?: readonly string[];
  /**
   * The grass floor: `flat` everywhere (the B900 spike's flat world, the default) or `cleared`
   * under the box and one block round it only, air beyond (B909's `RedstoneParityTest`).
   */
  readonly floor?: 'flat' | 'cleared';
  /**
   * Blocks not compared (`x,y,z` in case coordinates): a lane whose game trace depends on what the
   * preview says rather than runs (a mob's drops, the stand-in player heard by a sensor, R37, R38).
   */
  readonly ignore?: readonly string[];
  /** Compare only up to this tick (lit TNT's crater after it is said, not run, R37). */
  readonly until?: number;
  /**
   * The target's preview facts (`Target.loadPreviewFacts`): item frames by hand and their check
   * (R41 to R45) need them; without them the frame steps of B1186 cannot be played.
   */
  readonly previewFacts?: PreviewFacts;
  /**
   * What dispensers and droppers do with an item (ADR 0149 D4, B1214's `builds/dispense.json`): the
   * fixture's project items and behaviours over the target's facts, as Try it reads them. Without
   * it the older preview plays (a target without dispense behaviours).
   */
  readonly dispense?: DispenseHost;
}

/** The things a `kill @e[type=…]` takes out of the engine (B1084). */
const THING_KINDS: ReadonlySet<string> = new Set([
  'item',
  'arrow',
  'minecart',
  'tnt',
  'lightning_bolt',
]);

const STACK_16 = new Set([
  'minecraft:ender_pearl',
  'minecraft:snowball',
  'minecraft:egg',
  'minecraft:honey_bottle',
  // An empty bucket stacks to 16 on both targets (the game's item components report, B1214).
  'minecraft:bucket',
]);
const STACK_1 =
  /_(sword|pickaxe|axe|shovel|hoe|helmet|chestplate|leggings|boots)$|^minecraft:(water_bucket|lava_bucket|potion|bow|crossbow|shears|totem_of_undying)$/;

export function maxStackOf(item: string): number {
  if (STACK_16.has(item)) return 16;
  if (STACK_1.test(item)) return 1;
  return 64;
}

/** A case's block string completed with the properties the game wrote for it later. */
function completeState(text: string, gameLater: string | undefined): BlockState | null {
  const own = parseTraceState(text);
  if (own === null) return null;
  const later = gameLater === undefined ? null : parseTraceState(gameLater);
  if (later === null || later.name !== own.name) return own;
  const properties: Record<string, string> = {};
  for (const key of Object.keys(later.properties)) {
    properties[key] = own.properties[key] ?? DEFAULTS[key] ?? (later.properties[key] as string);
  }
  return { name: own.name, properties };
}

/**
 * A build's block: the case's block with the properties the game's trace shows for it (its dust
 * shape, a note block's instrument), but the signal properties the game's own default (the game
 * placed the build in its default state and its parts reacted in that same tick).
 */
function buildState(
  text: string,
  game: string | undefined,
  existing: BlockState | null,
): BlockState | null {
  const own = parseTraceState(text);
  if (own === null) return null;
  if (
    existing !== null &&
    existing.name === own.name &&
    Object.keys(own.properties).length === 0 &&
    game === undefined
  ) {
    return existing;
  }
  const traced = game === undefined ? null : parseTraceState(game);
  if (traced === null || traced.name !== own.name) return completeState(text, undefined);
  const properties: Record<string, string> = {};
  for (const [key, value] of Object.entries(traced.properties)) {
    const signal = SIGNAL_DEFAULTS[key];
    properties[key] =
      own.properties[key] ??
      (signal === undefined
        ? value
        : typeof signal === 'string'
          ? signal
          : signal(own.name, value));
  }
  return { name: own.name, properties };
}

/** The signal properties of a block placed by a build, as the game places it. */
const SIGNAL_DEFAULTS: Readonly<
  Record<string, string | ((name: string, traced: string) => string)>
> = {
  powered: 'false',
  power: '0',
  extended: 'false',
  enabled: 'true',
  triggered: 'false',
  locked: 'false',
  attached: 'false',
  lit: (name, traced) =>
    name.endsWith('torch') ? 'true' : name.includes('copper_bulb') ? traced : 'false',
};

/** Defaults the game gives a placed block where the case names none. */
const DEFAULTS: Readonly<Record<string, string>> = {
  waterlogged: 'false',
  powered: 'false',
  power: '0',
  north: 'none',
  south: 'none',
  east: 'none',
  west: 'none',
};

/**
 * The spike's project blocks (`spike-src/r18/`): `b900:emitter` gives 7, `b900:listener` sets gold
 * above itself when powered and iron when unpowered (its `on_powered` and `on_unpowered` events,
 * which the host fires), `b900:crate` holds three rows and `b900:press` is a machine run by
 * redstone that holds one slot.
 */
function SPIKE_PROJECT(
  world: SimWorld,
  changed: (pos: BlockPos, before: BlockState | undefined, after: BlockState | undefined) => void,
): RedstoneProjectBlocks {
  return {
    emit: (state) => (state.name === 'b900:emitter' ? 7 : undefined),
    listens: (state) => state.name === 'b900:listener' || state.name === 'b900:press',
    machine: (state) => state.name === 'b900:press',
    containerSlots: (state) =>
      state.name === 'b900:crate' ? 27 : state.name === 'b900:press' ? 1 : undefined,
    conducts: (state) => (state.name.startsWith('b900:') ? true : undefined),
    powerChanged(pos, on) {
      const above = { x: pos.x, y: pos.y + 1, z: pos.z };
      if (world.get(pos)?.name !== 'b900:listener') return;
      const before = world.get(above);
      const after: BlockState = {
        name: on ? 'minecraft:gold_block' : 'minecraft:iron_block',
        properties: {},
      };
      if (world.set(above, after)) changed(above, before ?? undefined, after);
    },
  };
}

/**
 * The builds' own game events before tick 0 (ADR 0138 D22 as replaced, the B1184 probe's R56,
 * `docs/reference/spikes/b1184/results/<target>/stand-in.json`): what the game sends, by block,
 * for a setup line run on it as the build is placed (`item replace block` or `data merge block`),
 * as measured: a jukebox and a chiseled bookshelf change their state and send `block_change` (no
 * source, while the setup runs, before the world's tick); a chest, a crafter, a decorated pot, a
 * furnace, a brewing stand (`item replace`), a lectern and a command block (`data merge`) send
 * nothing. A setup line on any other block, in a case with a sculk sensor, is not guessed: the
 * case says it cannot be played (`unplayable`) and is named.
 */
const SETUP_SENDS: Readonly<Record<string, 'block_change' | null>> = {
  'minecraft:jukebox': 'block_change',
  'minecraft:chiseled_bookshelf': 'block_change',
  'minecraft:chest': null,
  'minecraft:crafter': null,
  'minecraft:decorated_pot': null,
  'minecraft:furnace': null,
  'minecraft:brewing_stand': null,
  'minecraft:lectern': null,
  'minecraft:command_block': null,
};

/**
 * A block of the build the game breaks as the build is placed (its trace's build tick shows it
 * as air: placed before what holds it, R2), as measured (R56): a cactus beside a block breaks in
 * the build tick's world tick and sends `block_destroy` (no source); a tripwire hook with nothing
 * behind it goes with no event. Any other such block, in a case with a sculk sensor, is not
 * guessed (`unplayable`, named).
 */
const BUILD_DROP_SENDS: Readonly<Record<string, 'block_destroy' | null>> = {
  'minecraft:cactus': 'block_destroy',
  'minecraft:tripwire_hook': null,
};

/** Plays one case on one target's facts. */
export function playCase(
  spike: SpikeCase,
  target: string,
  facts: RedstoneFacts,
  placement: Placement = {},
): PlayResult {
  const game = spike.targets[target] as SpikeTarget;
  const buildTick = spike.settle === 0 ? 0 : -20;
  const phase = placement.phase ?? 0;
  const compareOnly =
    placement.compareOnly === undefined ? undefined : new Set(placement.compareOnly);
  const ignored = new Set(placement.ignore ?? []);
  const shift = placement.shift ?? { x: 0, y: 0, z: 0 };
  const origin = {
    x: spike.lo[0] - MARGIN - shift.x,
    y: -1 - shift.y,
    z: spike.lo[2] - MARGIN - shift.z,
  };
  const world = new SimWorld(
    spike.hi[0] - spike.lo[0] + 2 * MARGIN + 1 + shift.x,
    spike.hi[1] + 6 + shift.y,
    spike.hi[2] - spike.lo[2] + 2 * MARGIN + 1 + shift.z,
  );
  const toArea = (p: readonly number[]): BlockPos => ({
    x: (p[0] as number) - origin.x,
    y: (p[1] as number) - origin.y,
    z: (p[2] as number) - origin.z,
  });
  const keyOf = (p: BlockPos): string => `${p.x + origin.x},${p.y + origin.y},${p.z + origin.z}`;
  const grass: BlockState = { name: 'minecraft:grass_block', properties: { snowy: 'false' } };
  const dirt: BlockState = { name: 'minecraft:dirt', properties: {} };
  const cleared = placement.floor === 'cleared';
  for (let x = 0; x < world.sizeX; x++) {
    for (let z = 0; z < world.sizeZ; z++) {
      const cx = x + origin.x;
      const cz = z + origin.z;
      const under =
        !cleared ||
        (cx >= spike.lo[0] - 1 &&
          cx <= spike.hi[0] + 1 &&
          cz >= spike.lo[2] - 1 &&
          cz <= spike.hi[2] + 1);
      if (!under) continue;
      world.set({ x, y: shift.y, z }, grass);
      // Ground under the floor when the case is shifted up (water on the floor must not fall).
      for (let y = 0; y < shift.y; y++) world.set({ x, y, z }, dirt);
    }
  }
  const inBox = (key: string): boolean => {
    const [x, y, z] = key.split(',').map(Number) as [number, number, number];
    return (
      x >= spike.lo[0] &&
      x <= spike.hi[0] &&
      y >= spike.lo[1] &&
      y <= spike.hi[1] &&
      z >= spike.lo[2] &&
      z <= spike.hi[2]
    );
  };
  const entities: RedstoneEntity[] = [];
  const mobs: { type: string; entity: RedstoneEntity }[] = [];
  let player: RedstoneEntity | undefined;
  let dayTime = 1000;
  const lines: string[] = [];
  const said: string[] = [];
  const engine = createRedstoneEngine({
    facts,
    world,
    startTick: buildTick + phase,
    entities: () => entities,
    timeOfDay: () => dayTime,
    maxStackOf,
    positionOf: () =>
      player === undefined
        ? undefined
        : {
            x: (player.box[0] + player.box[3]) / 2,
            y: player.box[1],
            z: (player.box[2] + player.box[5]) / 2,
          },
    log: { info: (text) => lines.push(text), onlyInMinecraft: (what) => said.push(what) },
    project: {
      ...SPIKE_PROJECT(world, (pos, before, after) => engine.onBlockChanged(pos, before, after)),
      ...(placement.dispense === undefined ? {} : { dispense: () => placement.dispense }),
    },
    ...(placement.previewFacts === undefined ? {} : { previewFacts: () => placement.previewFacts }),
  });
  const unplayable: string[] = [];
  const opened: BlockPos[] = [];
  /** Whether the case holds a sculk sensor (the builds' own events matter only then, R56). */
  const hearing = spike.build.some(([, text]) => /sculk_sensor/.test(text));

  // The game's states, tick by tick.
  const gameTicks = Object.keys(game.trace)
    .map(Number)
    .sort((a, b) => a - b);
  const laterState = (key: string, from: number): string | undefined => {
    for (const t of gameTicks) {
      if (t < from) continue;
      const value = game.trace[String(t)]?.[key];
      if (typeof value === 'string') return value;
    }
    return undefined;
  };

  // What changed a block, as the spike's steps made it (R39): a player's use, a command, a block
  // set with no event (`place`, the build) or broken (`break`).
  const setBlock = (
    pos: BlockPos,
    state: BlockState | null,
    cause: RedstoneChangeCause = 'set_without_event',
  ): void => {
    const before = world.get(pos);
    if (!world.set(pos, state)) return;
    engine.onBlockChanged(pos, before ?? undefined, state ?? undefined, cause);
  };

  // What the stand-in player holds (`item replace entity Pat weapon.mainhand`): using a face of a
  // block with a block in hand places it there.
  let held: string | undefined;
  // Structure blocks in save mode (their data by position) and the templates they saved.
  const structures = new Map<string, JsonObject>();
  const poweredStructures = new Set<string>();
  interface SavedTemplate {
    readonly cells: readonly {
      readonly at: BlockPos;
      readonly state: BlockState | null;
      readonly data: JsonObject | undefined;
    }[];
    readonly frames: readonly RedstoneItemFrame[];
  }
  const templates = new Map<string, SavedTemplate>();

  /** A command's block state, completed with the properties the game wrote for it later. */
  const commandState = (text: string, key: string, at: number): BlockState | null =>
    completeState(text, laterState(key, at));

  /**
   * A save-mode structure block saves its region when power first reaches it (a redstone block
   * set beside it): blocks with their data, and the item frames in it unless it ignores entities.
   */
  const structureBlocks = (): void => {
    for (const [key, data] of structures) {
      const [x, y, z] = key.split(',').map(Number) as [number, number, number];
      const pos = toArea([x, y, z]);
      if (world.get(pos)?.name !== 'minecraft:structure_block') {
        structures.delete(key);
        continue;
      }
      const powered = [0, 1, 2, 3, 4, 5].some(
        (d) => world.get(stepTo(pos, d as 0))?.name === 'minecraft:redstone_block',
      );
      if (!powered) {
        poweredStructures.delete(key);
        continue;
      }
      if (poweredStructures.has(key)) continue;
      poweredStructures.add(key);
      if (String(data.mode).toUpperCase() !== 'SAVE' || typeof data.name !== 'string') continue;
      const num = (name: string, fallback: number) =>
        typeof data[name] === 'number' ? (data[name] as number) : fallback;
      const from = {
        x: pos.x + num('posX', 0),
        y: pos.y + num('posY', 1),
        z: pos.z + num('posZ', 0),
      };
      const size = { x: num('sizeX', 0), y: num('sizeY', 0), z: num('sizeZ', 0) };
      const cells: SavedTemplate['cells'][number][] = [];
      for (let dy = 0; dy < size.y; dy++) {
        for (let dz = 0; dz < size.z; dz++) {
          for (let dx = 0; dx < size.x; dx++) {
            const at = { x: from.x + dx, y: from.y + dy, z: from.z + dz };
            const kept = world.blockEntity(at) as JsonObject | undefined;
            cells.push({
              at: { x: dx, y: dy, z: dz },
              state: world.get(at),
              data: kept === undefined ? undefined : structuredClone(kept),
            });
          }
        }
      }
      const inside = (p: BlockPos) =>
        p.x >= from.x &&
        p.y >= from.y &&
        p.z >= from.z &&
        p.x < from.x + size.x &&
        p.y < from.y + size.y &&
        p.z < from.z + size.z;
      const frames =
        data.ignoreEntities === 1 || data.ignoreEntities === true
          ? []
          : (engine.frames?.() ?? [])
              .filter((frame) => inside(frame.pos))
              .map((frame) => ({
                ...frame,
                pos: { x: frame.pos.x - from.x, y: frame.pos.y - from.y, z: frame.pos.z - from.z },
              }));
      templates.set(data.name, { cells, frames });
    }
  };

  const containerCommand = (text: string): boolean => {
    const m =
      /^item replace block \$\((-?\d+),(-?\d+),(-?\d+)\) container\.(\d+) with (\S+?)(?:\[[^\]]*\])?(?: (\d+))?$/.exec(
        text,
      );
    if (m === null) return false;
    const pos = toArea([Number(m[1]), Number(m[2]), Number(m[3])]);
    const data: JsonObject = { ...((world.blockEntity(pos) as JsonObject | undefined) ?? {}) };
    const items = Array.isArray(data.Items) ? [...(data.Items as JsonObject[])] : [];
    const slot = Number(m[4]);
    const kept = items.filter((one) => one.Slot !== slot);
    kept.push({ Slot: slot, id: m[5] as string, count: Number(m[6] ?? '1') });
    data.Items = kept;
    world.setBlockEntity(pos, data);
    const state = world.get(pos);
    if (state !== null) engine.onBlockChanged(pos, state, state);
    return true;
  };

  const entityBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
  ): RedstoneEntity['box'] => [x - w / 2, y, z - w / 2, x + w / 2, y + h, z + w / 2];
  /** A point in case coordinates (with its fractions) in the area's. */
  const exactly = (p: readonly number[]) => {
    const at = toArea(p.map(Math.floor));
    const frac = (n: number) => n - Math.floor(n);
    return {
      x: at.x + frac(p[0] as number),
      y: at.y + frac(p[1] as number),
      z: at.z + frac(p[2] as number),
    };
  };

  const command = (text: string, at: number): void => {
    if (containerCommand(text)) return;
    let m = /^time set (\d+)$/.exec(text);
    if (m !== null) {
      dayTime = Number(m[1]);
      return;
    }
    m =
      /^summon (item|arrow|minecart|tnt|lightning_bolt) \$f\(([-\d.]+),([-\d.]+),([-\d.]+)\)(?: (\{.*\}))?$/.exec(
        text,
      );
    if (m !== null && engine.summon !== undefined) {
      const xyz = [Number(m[2]), Number(m[3]), Number(m[4])];
      const nbt = m[5] === undefined ? {} : (parseSnbt(m[5]) as JsonObject);
      const motion = Array.isArray(nbt.Motion) ? (nbt.Motion as number[]).map(Number) : undefined;
      engine.summon({
        kind: m[1] as 'item' | 'arrow' | 'minecart' | 'tnt' | 'lightning_bolt',
        pos: exactly(xyz),
        ...(motion === undefined
          ? {}
          : { motion: { x: motion[0] ?? 0, y: motion[1] ?? 0, z: motion[2] ?? 0 } }),
        ...(typeof nbt.fuse === 'number' ? { fuse: nbt.fuse } : {}),
      });
      return;
    }
    m = /^summon (pig|armor_stand) \$f\(([-\d.]+),([-\d.]+),([-\d.]+)\)/.exec(text);
    if (m !== null) {
      const at = toArea([Number(m[2]), Number(m[3]), Number(m[4])].map(Math.floor));
      const fx = Number(m[2]) - Math.floor(Number(m[2]));
      const fz = Number(m[4]) - Math.floor(Number(m[4]));
      const type = m[1] as string;
      const size = type === 'pig' ? [0.9, 0.9] : [0.5, 1.975];
      const entity: RedstoneEntity = {
        kind: 'mob',
        box: entityBox(at.x + fx, at.y, at.z + fz, size[0] as number, size[1] as number),
      };
      entities.push(entity);
      mobs.push({ type, entity });
      return;
    }
    m = /^kill @e\[type=(\w+)\]$/.exec(text);
    if (m !== null) {
      const type = m[1] as string;
      for (const one of mobs.filter((x) => x.type === type)) {
        mobs.splice(mobs.indexOf(one), 1);
        const i = entities.indexOf(one.entity);
        if (i >= 0) entities.splice(i, 1);
        // A killed mob's body stays a while (R37); an armour stand breaks at once.
        if (type !== 'armor_stand') engine.bodyLeft?.(one.entity.box);
      }
      if (THING_KINDS.has(type)) engine.removeThings?.(type as 'item');
      return;
    }
    m = /^data merge block \$\((-?\d+),(-?\d+),(-?\d+)\) (\{.*\})$/.exec(text);
    if (m !== null) {
      const pos = toArea([Number(m[1]), Number(m[2]), Number(m[3])]);
      const merged = parseSnbt(m[4] as string) as JsonObject;
      world.setBlockEntity(pos, {
        ...((world.blockEntity(pos) as JsonObject | undefined) ?? {}),
        ...merged,
      });
      const state = world.get(pos);
      if (state !== null) engine.onBlockChanged(pos, state, state);
      return;
    }
    m = /^item replace entity Pat weapon\.mainhand with (\S+?)(?: \d+)?$/.exec(text);
    if (m !== null) {
      held = m[1] as string;
      return;
    }
    m =
      /^summon (?:minecraft:)?(?:glow_)?item_frame \$\((-?\d+),(-?\d+),(-?\d+)\)(?: (\{.*\}))?$/.exec(
        text,
      );
    if (m !== null) {
      const nbt = m[4] ?? '';
      const facing = DIR_NAMES[
        Number(/Facing:(\d)b?/.exec(nbt)?.[1] ?? '2')
      ] as RedstoneFrameFacing;
      const item = /Item:\{[^}]*id:"?([\w:]+)"?/.exec(nbt)?.[1];
      const rotation = Number(/ItemRotation:(\d)b?/.exec(nbt)?.[1] ?? '0');
      engine.hangFrame?.({
        pos: toArea([Number(m[1]), Number(m[2]), Number(m[3])]),
        facing,
        ...(item === undefined ? {} : { item }),
        rotation,
      });
      return;
    }
    m = /^setblock \$\((-?\d+),(-?\d+),(-?\d+)\) (\S+?)(\{.*\})?$/.exec(text);
    if (m !== null) {
      const pos = toArea([Number(m[1]), Number(m[2]), Number(m[3])]);
      const state = commandState(m[4] as string, keyOf(pos), at);
      if (m[5] !== undefined) {
        const data = parseSnbt(m[5]) as JsonObject;
        world.setBlockEntity(pos, data);
        if (state?.name === 'minecraft:structure_block') structures.set(keyOf(pos), data);
      }
      setBlock(pos, state, 'command');
      structureBlocks();
      return;
    }
    m = /^fill \$\((-?\d+),(-?\d+),(-?\d+)\) \$\((-?\d+),(-?\d+),(-?\d+)\) (\S+)$/.exec(text);
    if (m !== null) {
      const n = m.slice(1, 7).map(Number) as number[];
      for (
        let x = Math.min(n[0] as number, n[3] as number);
        x <= Math.max(n[0] as number, n[3] as number);
        x++
      ) {
        for (
          let y = Math.min(n[1] as number, n[4] as number);
          y <= Math.max(n[1] as number, n[4] as number);
          y++
        ) {
          for (
            let z = Math.min(n[2] as number, n[5] as number);
            z <= Math.max(n[2] as number, n[5] as number);
            z++
          ) {
            const pos = toArea([x, y, z]);
            const state = commandState(m[7] as string, keyOf(pos), at);
            if (traceState(world.get(pos)) !== traceState(state)) setBlock(pos, state, 'command');
          }
        }
      }
      structureBlocks();
      return;
    }
    m = /^place template (\S+) \$\((-?\d+),(-?\d+),(-?\d+)\)$/.exec(text);
    if (m !== null) {
      const template = templates.get(m[1] as string);
      if (template === undefined) {
        unplayable.push(text);
        return;
      }
      const corner = toArea([Number(m[2]), Number(m[3]), Number(m[4])]);
      for (const cell of template.cells) {
        const pos = { x: corner.x + cell.at.x, y: corner.y + cell.at.y, z: corner.z + cell.at.z };
        if (!world.inBounds(pos)) continue;
        const before = world.get(pos);
        const changed = world.set(pos, cell.state);
        world.setBlockEntity(pos, cell.data === undefined ? undefined : structuredClone(cell.data));
        if (changed) engine.placedQuietly?.(pos, before ?? undefined, cell.state ?? undefined);
      }
      for (const frame of template.frames) {
        engine.hangFrame?.(
          {
            ...frame,
            pos: {
              x: corner.x + frame.pos.x,
              y: corner.y + frame.pos.y,
              z: corner.z + frame.pos.z,
            },
          },
          { quiet: true },
        );
      }
      return;
    }
    unplayable.push(text);
  };

  const step = (one: SpikeStep): void => {
    switch (one.do) {
      case 'use': {
        const at = toArea(one.pos as number[]);
        if (world.get(at) === null) {
          // The spike's player holds redstone dust: using where a block dropped places dust (a
          // cross, as a player places it).
          setBlock(
            at,
            {
              name: 'minecraft:redstone_wire',
              properties: { east: 'side', north: 'side', power: '0', south: 'side', west: 'side' },
            },
            'player',
          );
          break;
        }
        if (engine.use(at, PLAYER)) {
          if (world.get(at)?.name === 'minecraft:trapped_chest') opened.push(at);
          break;
        }
        // A face used with a block in hand places it against that face.
        const face = dirOf(one.face);
        if (held !== undefined && face !== undefined) {
          const into = stepTo(at, face);
          if (world.get(into) === null) {
            setBlock(into, completeState(held, laterState(keyOf(into), one.at)), 'player');
          }
        }
        break;
      }
      case 'place': {
        const pos = toArea(one.pos as number[]);
        setBlock(pos, completeState(one.block as string, laterState(keyOf(pos), one.at)));
        break;
      }
      case 'break':
        setBlock(toArea(one.pos as number[]), null, 'block_destroy');
        break;
      case 'step_on': {
        const at = toArea(one.pos as number[]);
        if (player !== undefined) entities.splice(entities.indexOf(player), 1);
        player = { kind: 'player', box: entityBox(at.x + 0.5, at.y, at.z + 0.5, 0.6, 1.8) };
        entities.push(player);
        break;
      }
      case 'step_off':
        if (player !== undefined) entities.splice(entities.indexOf(player), 1);
        player = undefined;
        break;
      case 'items': {
        // Dropped with no motion (the spike's tracer summons them still), one by one.
        const pos = exactly(one.pos as number[]);
        for (let i = 0; i < (one.n ?? 1); i++) engine.summon?.({ kind: 'item', pos });
        break;
      }
      case 'cmd':
        command(one.cmd as string, one.at);
        // Each command is told to the engine one at a time, as Try it does (B1095; Part 2's F12).
        engine.commandDone?.();
        break;
      case 'close':
        for (const at of opened.splice(0)) engine.closed?.(at);
        break;
      case 'frame': {
        const pos = toArea(one.pos as number[]);
        const was = engine
          .frames?.()
          .find((frame) => frame.pos.x === pos.x && frame.pos.y === pos.y && frame.pos.z === pos.z);
        const facing = (one.facing ?? was?.facing) as RedstoneFrameFacing | undefined;
        if (facing === undefined || engine.hangFrame === undefined) {
          unplayable.push('frame');
          break;
        }
        const item = one.item ?? was?.item;
        engine.hangFrame({
          pos,
          facing,
          ...(item === undefined ? {} : { item }),
          rotation: one.rotation ?? was?.rotation ?? 0,
        });
        break;
      }
      case 'hang_frame':
      case 'use_frame':
      case 'hit_frame':
        frameByHand(one);
        break;
      case 'drop': {
        // Straight down from the point (R50): an item with no motion, an arrow moving 0.1 down.
        if (one.item !== undefined && one.item !== 'minecraft:stone') {
          unplayable.push(`drop ${one.item}`);
          break;
        }
        const thing = one.thing === 'arrow' ? 'arrow' : 'item';
        engine.summon?.({
          kind: thing,
          pos: exactly(one.pos as number[]),
          ...(thing === 'arrow' ? { motion: { x: 0, y: -0.1, z: 0 } } : {}),
        });
        break;
      }
      case 'attack': {
        // The stand-in hits the mob nearest the point (R49): `entity_damage` at its feet, and with
        // `kill` also `entity_die`, its body left (as `kill` leaves one).
        const at = exactly(one.pos as number[]);
        const found = mobs
          .map((mob) => ({
            mob,
            d: Math.hypot(
              (mob.entity.box[0] + mob.entity.box[3]) / 2 - at.x,
              mob.entity.box[1] - at.y,
              (mob.entity.box[2] + mob.entity.box[5]) / 2 - at.z,
            ),
          }))
          .filter((one) => one.d <= 1)
          .sort((a, b) => a.d - b.d)[0];
        if (found === undefined) {
          unplayable.push(`attack at ${(one.pos as number[]).join(',')}`);
          break;
        }
        const { box } = found.mob.entity;
        const feet = { x: (box[0] + box[3]) / 2, y: box[1], z: (box[2] + box[5]) / 2 };
        const source = { kind: 'mob' as const, type: found.mob.type };
        engine.gameEvent?.('entity_damage', feet, source);
        if (one.kill === true) {
          engine.gameEvent?.('entity_die', feet, source);
          mobs.splice(mobs.indexOf(found.mob), 1);
          const i = entities.indexOf(found.mob.entity);
          if (i >= 0) entities.splice(i, 1);
          engine.bodyLeft?.(box);
        }
        break;
      }
      case 'probe':
      case 'wait':
        break;
      default:
        unplayable.push(one.do);
    }
  };

  /**
   * The stand-in's hand on item frames (B1186; R41 to R44): `hang_frame` sneak-places a frame (or
   * a glow frame) on a block's face where R41's rule lets it hang, `use_frame` fills or turns the
   * frame in a cell with what the step puts in the hand, `hit_frame` empties or takes it down, each
   * with the game events the game sends, as Try it's hand does (`hangFrameByHand` and the rest).
   */
  const frameByHand = (one: SpikeStep): void => {
    const facts = engine instanceof RedstoneEngineImpl ? engine.frameHandFacts() : undefined;
    if (facts === undefined || !(engine instanceof RedstoneEngineImpl)) {
      unplayable.push(`${one.do} (no frame facts)`);
      return;
    }
    const actor = { sneaking: one.do === 'hang_frame' || one.sneak === true };
    if (one.do === 'hang_frame') {
      const block = toArea(one.pos as number[]);
      const face = one.face as RedstoneFrameFacing;
      const d = dirOf(face);
      const state = world.get(block);
      if (d === undefined || state === null) return;
      const hangs = engine.facts.frameHangs(state, face, placement.previewFacts);
      if (hangs === undefined) {
        unplayable.push(`hang_frame on ${state.name} (not measured)`);
        return;
      }
      if (!hangs) return;
      hangFrameByHand(
        engine,
        facts,
        stepTo(block, d),
        face,
        one.item === 'minecraft:glow_item_frame',
        actor,
      );
      return;
    }
    const cell = toArea(one.pos as number[]);
    const facing = one.facing as RedstoneFrameFacing;
    if (one.do === 'use_frame') useFrameByHand(engine, facts, cell, facing, one.hand, actor);
    else hitFrameByHand(engine, facts, cell, facing, actor);
  };

  // The build, from the game's states of its first tick.
  const buildStates = game.trace[String(buildTick)] ?? {};
  const phases = facts.phases;
  const mismatches: Mismatch[] = [];
  const gameNow = new Map<string, string>();
  const touched = new Set<string>();
  let gameIndex = 0;
  const end = game.end;
  const tickTimes: number[] = [];
  for (let tick = buildTick; tick <= end; tick++) {
    const started = placement.timed === true ? performance.now() : 0;
    for (const phase of phases) {
      engine.tick(phase);
      if (phase !== 'player_actions') continue;
      if (tick === buildTick) {
        const placed: BlockPos[] = [];
        const events: RedstoneTimedGameEvent[] = [];
        const centreOf = (pos: BlockPos) => ({ x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });
        for (const [p, text] of spike.build) {
          const pos = toArea(p);
          const key = keyOf(pos);
          const own = buildStates[key];
          // The game dropped it (placed before the block that holds it, R2): so does the case,
          // with the event the game's break sends (R56).
          if (own === 'air') {
            const name = parseTraceState(text)?.name ?? text;
            const sends = BUILD_DROP_SENDS[name];
            if (sends === undefined) {
              if (hearing) unplayable.push(`the build's ${name} breaking (not measured, R56)`);
            } else if (sends !== null) {
              events.push({ name: sends, at: centreOf(pos), tick: buildTick, phase: 'tick' });
            }
            continue;
          }
          const state = buildState(
            text,
            typeof own === 'string' ? own : laterState(key, buildTick),
            world.get(pos),
          );
          // One block after another, as the spike's tracer placed them.
          setBlock(pos, state);
          placed.push(pos);
        }
        for (const text of spike.setup ?? []) {
          const on = /^(?:item replace|data merge) block \$\((-?\d+),(-?\d+),(-?\d+)\)/.exec(text);
          if (on !== null) {
            const pos = toArea([Number(on[1]), Number(on[2]), Number(on[3])]);
            const name = world.get(pos)?.name ?? 'minecraft:air';
            const sends = SETUP_SENDS[name];
            if (sends === undefined) {
              if (hearing) unplayable.push(`a setup line on ${name} (not measured, R56): ${text}`);
            } else if (sends !== null) {
              events.push({ name: sends, at: centreOf(pos), tick: buildTick, phase: 'step' });
            }
          }
          command(text, buildTick);
          engine.commandDone?.();
        }
        engine.settle?.(placed);
        // The build's own events, heard from the build's tick on (D22 as replaced, R56).
        if (events.length > 0 && engine instanceof RedstoneEngineImpl) {
          engine.vibrations.preTick(engine, events);
        }
      }
      for (const one of spike.steps) if (one.at === tick) step(one);
    }
    if (placement.timed === true && tick > buildTick) tickTimes.push(performance.now() - started);
    // The game's state at the end of this tick.
    while (gameIndex < gameTicks.length && (gameTicks[gameIndex] as number) <= tick) {
      const changes = game.trace[String(gameTicks[gameIndex])] ?? {};
      for (const [key, value] of Object.entries(changes)) {
        if (typeof value === 'string') {
          gameNow.set(key, value);
          touched.add(key);
        }
      }
      gameIndex += 1;
    }
    for (const entry of engine.trace()) {
      if (entry.tick - phase === tick) touched.add(keyOf(entry.pos));
    }
    if (mismatches.length > 0) continue;
    if (placement.until !== undefined && tick > placement.until) continue;
    for (const key of touched) {
      if (compareOnly !== undefined && !compareOnly.has(key)) continue;
      if (ignored.has(key)) continue;
      if (!inBox(key)) continue;
      const [x, y, z] = key.split(',').map(Number) as [number, number, number];
      const pos = toArea([x, y, z]);
      const engineState = world.inBounds(pos) ? traceState(world.get(pos)) : '(outside)';
      const gameState = gameNow.get(key) ?? (y === -1 ? 'grass_block[snowy=false]' : 'air');
      if (engineState !== gameState)
        mismatches.push({ tick, pos: key, game: gameState, engine: engineState });
    }
  }
  const byTick: Record<string, Record<string, string>> = {};
  for (const entry of engine.trace()) {
    const t = String(entry.tick - phase);
    byTick[t] = byTick[t] ?? {};
    (byTick[t] as Record<string, string>)[keyOf(entry.pos)] = traceState(entry.state);
  }
  return { mismatches, unplayable, trace: JSON.stringify(byTick), engine, lines, said, tickTimes };
}

const TURN: Readonly<Record<string, string>> = {
  north: 'east',
  east: 'south',
  south: 'west',
  west: 'north',
};

/** A block state text turned a quarter clockwise (seen from above). */
export function turnStateText(text: string): string {
  const open = text.indexOf('[');
  if (open < 0) return text;
  const id = text.slice(0, open);
  const pairs = text
    .slice(open + 1, text.lastIndexOf(']'))
    .split(',')
    .map((pair) => {
      const [key, value] = pair.split('=') as [string, string];
      if (key in TURN) return `${TURN[key]}=${value}`;
      if (key === 'facing' || key === 'orientation' || key === 'shape' || key === 'axis') {
        if (key === 'axis') return `axis=${value === 'x' ? 'z' : value === 'z' ? 'x' : value}`;
        if (key === 'shape' && (value === 'north_south' || value === 'east_west')) {
          return `shape=${value === 'north_south' ? 'east_west' : 'north_south'}`;
        }
        return `${key}=${value
          .split('_')
          .map((word) => TURN[word] ?? word)
          .join('_')}`;
      }
      return `${key}=${value}`;
    });
  if (id.endsWith('redstone_wire') || id.endsWith('tripwire')) pairs.sort();
  return `${id}[${pairs.sort().join(',')}]`;
}

/** A position turned a quarter clockwise about the case's origin column. */
function turnPos(p: readonly number[]): [number, number, number] {
  return [-(p[2] as number), p[1] as number, p[0] as number];
}

/** A command turned a quarter clockwise (see {@link turnCase}'s `commands`). */
function turnCommand(line: string, zSizes: ReadonlyMap<string, number>): string {
  const at = (x: string, y: string, z: string) =>
    turnPos([Number(x), Number(y), Number(z)]).join(',');
  // A structure block's region turns about the block: its offsets and sizes swap.
  let out = line.replace(
    /posX:(-?\d+),posY:(-?\d+),posZ:(-?\d+),sizeX:(\d+),sizeY:(\d+),sizeZ:(\d+)/,
    (_all, px, py, pz, sx, sy, sz) =>
      `posX:${-(Number(pz) + Number(sz) - 1)},posY:${py},posZ:${px},sizeX:${sz},sizeY:${sy},sizeZ:${sx}`,
  );
  // A template's corner moves to its turned region's corner.
  const place = /^place template (\S+) \$\((-?\d+),(-?\d+),(-?\d+)\)$/.exec(out);
  if (place !== null) {
    const [x, y, z] = turnPos([Number(place[2]), Number(place[3]), Number(place[4])]);
    const back = (zSizes.get(place[1] as string) ?? 1) - 1;
    return `place template ${place[1]} $(${x - back},${y},${z})`;
  }
  out = out.replace(/Facing:(\d)b/, (_all, n) => `Facing:${FACING_TURN[Number(n)] ?? n}b`);
  out = out.replace(/ (minecraft:[\w]+\[[^\]]*\])/g, (_all, state) => ` ${turnStateText(state)}`);
  return out.replace(/\$\((-?\d+),(-?\d+),(-?\d+)\)/g, (_all, x, y, z) => `$(${at(x, y, z)})`);
}

/** A hanging thing's `Facing` byte turned a quarter clockwise. */
const FACING_TURN: readonly number[] = [0, 1, 5, 4, 2, 3];

/**
 * A case turned a quarter clockwise, with its game traces turned the same way: the determinism
 * check plays it there. Only cases whose steps name blocks, not points or commands; with
 * `commands`, also the commands the harness plays (`setblock`, `fill`, `summon` of an item
 * frame, a structure block's region and `place template`; B1076's `frames_template`).
 */
export function turnCase(
  spike: SpikeCase,
  options: { readonly commands?: boolean } = {},
): SpikeCase | undefined {
  const commands = options.commands === true;
  if (spike.steps.some((one) => (one.do === 'cmd' && !commands) || one.do === 'items')) {
    return undefined;
  }
  if ((spike.setup ?? []).some((line) => !line.startsWith('item replace'))) return undefined;
  const build = spike.build.map(([p, text]) => [turnPos(p), turnStateText(text)] as const);
  const xs = build.map(([p]) => p[0]);
  const zs = build.map(([p]) => p[2]);
  const targets: Record<string, SpikeTarget> = {};
  for (const [key, target] of Object.entries(spike.targets)) {
    const trace: Record<string, Record<string, unknown>> = {};
    for (const [tick, changes] of Object.entries(target.trace)) {
      const out: Record<string, unknown> = {};
      for (const [where, value] of Object.entries(changes)) {
        if (!/^-?\d+,-?\d+,-?\d+$/.test(where) || typeof value !== 'string') continue;
        out[turnPos(where.split(',').map(Number)).join(',')] = turnStateText(value);
      }
      trace[tick] = out;
    }
    targets[key] = { ...target, trace };
  }
  // The templates' sizes along z (before turning), by name, for `place template`.
  const zSizes = new Map<string, number>();
  for (const one of spike.steps) {
    const m = /name:"([^"]+)".*sizeZ:(\d+)/.exec(one.cmd ?? '');
    if (m !== null) zSizes.set(m[1] as string, Number(m[2]));
  }
  const turnName = (name: string | undefined) =>
    name === undefined ? undefined : (TURN[name] ?? name);
  return {
    ...spike,
    build,
    steps: spike.steps.map((one) => {
      const facing = turnName(one.facing);
      const face = turnName(one.face);
      return {
        ...one,
        ...(one.pos === undefined ? {} : { pos: turnPos(one.pos) }),
        ...(facing === undefined ? {} : { facing }),
        ...(face === undefined ? {} : { face }),
        ...(one.cmd === undefined ? {} : { cmd: turnCommand(one.cmd, zSizes) }),
      };
    }),
    ...(spike.setup === undefined
      ? {}
      : {
          setup: spike.setup.map((line) =>
            line.replace(
              /\$\((-?\d+),(-?\d+),(-?\d+)\)/,
              (_all, x, y, z) => `$(${turnPos([Number(x), Number(y), Number(z)]).join(',')})`,
            ),
          ),
        }),
    // With commands the whole box turns (they reach past the build); else the build's box.
    lo: commands
      ? [-spike.hi[2], spike.lo[1], spike.lo[0]]
      : [Math.min(...xs) - 2, spike.lo[1], Math.min(...zs) - 2],
    hi: commands
      ? [-spike.lo[2], spike.hi[1], spike.hi[0]]
      : [Math.max(...xs) + 2, spike.hi[1], Math.max(...zs) + 2],
    targets,
  };
}
