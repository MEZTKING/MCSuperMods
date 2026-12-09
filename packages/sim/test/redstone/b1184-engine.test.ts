/**
 * The B1184 probe's sensor cases played by the redstone engine (plan brief B1089; ADR 0138 Part
 * 3 with its "Amendment after the probe (B1184)", R46 to R56;
 * `docs/reference/spikes/b1184/results/<target>/`), one `it` a case on both targets' facts.
 *
 * - **The sensors' own rules** (distance, choice, occluding, the comparator, the calibrated
 *   sensor, resonance): the probe sent its events by hand, so they are sent here as the probe
 *   sent them (the sensors' own `sculk_sensor_tendrils_clicking` and `resonate_<f>` are left out:
 *   the engine makes those), and every watched block is compared tick for tick. The distance
 *   cases differ between turns (the floored block of a point off the grid changes when a case
 *   turns); each turn is played turned.
 * - **The engine's own changes** (the change table, R47): the build and its steps, the sensor
 *   compared tick for tick.
 * - **Things** (R50): summoned as the probe summoned them; cases that differ between runs are
 *   compared at what every run shares.
 * - **The player and mobs** (R48, R49): the cases the same in every run send the probe's events
 *   (the host's hooks send them in Try it) and the player's own movement is checked against the
 *   steps' source; the cases that differ (steps' phase, bounces) are checked for cadence and
 *   count only.
 * - **`stand-in.json`** (R56): the builds' own events before tick 0 through `preTick`.
 *
 * Cases the engine cannot play are named in {@link NOT_PLAYED} with their cause.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { PLAYER } from '../../src/events/actions.js';
import { RedstoneEngineImpl } from '../../src/redstone/index.js';
import { parseTraceState, traceState } from '../../src/redstone/trace.js';
import type {
  RedstoneChangeCause,
  RedstoneGameEventSource,
  RedstoneThingKind,
  RedstoneTimedGameEvent,
} from '../../src/redstone/types.js';
import { Vibrations } from '../../src/redstone/vibrations.js';
import { StepSounds } from '../../src/sounds/steps.js';
import type { BlockPos, BlockState, Vec3 } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { builtInTargets, REPO_ROOT } from '../lower-fixture.js';

const RESULTS = join(REPO_ROOT, 'docs/reference/spikes/b1184/results');

/** The probe's cases the engine does not play, with the cause (the exit criteria's names). */
const NOT_PLAYED: Readonly<Record<string, string>> = {
  calibrated_comparator_facing_south:
    "its input is a comparator reading a composter at level 5, a state the measured facts do not hold (`comparator.otherBlocks` has levels 4 and 8), so the preview's comparator reads 0 and the sensor hears every frequency",
  thing_minecart_detector_rail:
    "a minecart's steps: minecarts lie still in the preview (RL15), so they send none",
  change_dropper_item:
    'differs between runs; the item a dropper throws out flies only in Minecraft (RL1), so its landing is not sent',
  thing_tnt_lit_by_pat:
    "differs between runs; Pat lights the TNT with flint and steel, the host's use, not a redstone step",
  player_swim_creative:
    'differs between runs; the probe walks Pat down into the pool, a path the preview does not walk',
  player_swim_survival:
    'differs between runs; the probe walks Pat down into the pool, a path the preview does not walk',
  player_bow_creative: "differs between runs; the arrow's flight is not run (RL15)",
  player_bow_survival: "differs between runs; the arrow's flight is not run (RL15)",
  player_bucket_creative: 'differs between runs; the water the bucket places flows (fluid ticks)',
  player_bucket_survival: 'differs between runs; the water the bucket places flows (fluid ticks)',
  player_spawn_egg_creative: 'differs between runs; the pig the egg places walks',
  player_spawn_egg_survival: 'differs between runs; the pig the egg places walks',
  mob_pig_walk:
    "differs between runs; a mob's path and pace are its goals' (MobSteps' cadence is checked in vibrations.test.ts)",
  mob_zombie_walk:
    "differs between runs; a mob's path and pace are its goals' (MobSteps' cadence is checked in vibrations.test.ts)",
};

type ProbeEvent = [
  number,
  'step' | 'tick',
  string,
  [number, number, number],
  string,
  string | null,
];

interface ProbeVariant {
  readonly runs: readonly string[];
  readonly data: {
    readonly events: readonly ProbeEvent[];
    readonly watch: Readonly<Record<string, readonly [number, string][]>>;
    readonly pat?: readonly [number, string][];
  };
}

interface ProbeCase {
  readonly name: string;
  readonly about: string;
  readonly sameInEveryRun: boolean;
  readonly variants: readonly ProbeVariant[];
}

interface StandInRun {
  readonly case: string;
  readonly sensors: readonly [number, string, string][];
  readonly events: readonly [number, string, [number, number, number], string, string | null][];
}

const cache = new Map<string, unknown>();
function read<T>(target: string, file: string): T {
  const key = `${target}/${file}`;
  let value = cache.get(key);
  if (value === undefined) {
    value = JSON.parse(readFileSync(join(RESULTS, target, file), 'utf8'));
    cache.set(key, value);
  }
  return value as T;
}

function cases(target: string, file: string): readonly ProbeCase[] {
  return read<{ cases: ProbeCase[] }>(target, file).cases;
}

function probeCase(target: string, file: string, name: string): ProbeCase {
  const found = cases(target, file).find((one) => one.name === name);
  if (found === undefined) throw new Error(`${target} has no ${name} in ${file}`);
  return found;
}

/** The two targets' ids, as the results' folders name them. */
const TARGETS: readonly string[] = readdirSync(RESULTS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const factsOf = new Map<string, RedstoneFacts>();

beforeAll(async () => {
  for (const one of (await builtInTargets()) as Target[]) {
    factsOf.set(one.id, one.redstone as RedstoneFacts);
  }
});

function facts(target: string): RedstoneFacts {
  const found = factsOf.get(target);
  if (found === undefined) throw new Error(`no facts for ${target}`);
  return found;
}

// --- The lab: an area in the probe's coordinates ---------------------------------------------

const LO = { x: -14, y: -2, z: -16 };
const SENSOR_STATE = 'sculk_sensor[power=0,sculk_sensor_phase=inactive,waterlogged=false]';

type Action = () => void;

/** An engine over an area in the probe's coordinates, from tick -20 (the build). */
function lab(target: string, options: { maxZ?: number; floor?: string | null } = {}) {
  const f = facts(target);
  const world = new SimWorld(30, 16, (options.maxZ ?? 24) - LO.z + 18);
  const area = (p: readonly number[]): BlockPos => ({
    x: (p[0] as number) - LO.x,
    y: (p[1] as number) - LO.y,
    z: (p[2] as number) - LO.z,
  });
  const point = (p: readonly number[]): Vec3 => ({
    x: (p[0] as number) - LO.x,
    y: (p[1] as number) - LO.y,
    z: (p[2] as number) - LO.z,
  });
  const floor = options.floor === undefined ? 'stone' : options.floor;
  if (floor !== null) {
    const state = parseTraceState(floor);
    for (let x = 0; x < world.sizeX; x++) {
      for (let z = 0; z < world.sizeZ; z++) world.set({ x, y: -1 - LO.y, z }, state);
    }
  }
  let dayTime = 1000;
  const lines: string[] = [];
  const said: string[] = [];
  const engine = new RedstoneEngineImpl({
    facts: f,
    world,
    startTick: -20,
    timeOfDay: () => dayTime,
    log: { info: (text) => lines.push(text), onlyInMinecraft: (what) => said.push(what) },
  });
  const put = (
    p: readonly number[],
    text: string,
    cause: RedstoneChangeCause = 'set_without_event',
  ): void => {
    const pos = area(p);
    const state = parseTraceState(text);
    const before = world.get(pos);
    world.set(pos, state);
    engine.onBlockChanged(pos, before ?? undefined, state ?? undefined, cause);
    placed.push(pos);
  };
  const placed: BlockPos[] = [];
  const step = new Map<number, Action[]>();
  const tick = new Map<number, Action[]>();
  const at = (when: Map<number, Action[]>, t: number, action: Action): void => {
    const list = when.get(t) ?? [];
    list.push(action);
    when.set(t, list);
  };
  /** The state of a watched block as the probe wrote it. */
  const watched = (key: string): string => {
    const pos = area(key.split(',').map(Number));
    const state = world.get(pos);
    const text = traceState(state);
    const data = world.blockEntity(pos);
    if (state?.name.endsWith('sculk_sensor')) {
      return `${text} freq=${Vibrations.lastFrequency(data)}`;
    }
    if (state?.name === 'minecraft:comparator') {
      const out = data?.OutputSignal;
      return `${text} out=${typeof out === 'number' ? out : 0}`;
    }
    return text;
  };
  /**
   * Runs ticks -20 to `until`; step actions run in the player-actions phase (before the world's
   * time moves on), tick actions after it. Returns each watched block's state by tick.
   */
  const run = (until: number, keys: readonly string[]): Map<string, Map<number, string>> => {
    const seen = new Map<string, Map<number, string>>(keys.map((key) => [key, new Map()]));
    // The build settles as the harness's does (a comparator reads what is behind it).
    engine.settle(placed.splice(0, placed.length));
    for (let t = -20; t <= until; t++) {
      for (const phase of f.phases) {
        engine.tick(phase);
        if (phase === 'player_actions') for (const action of step.get(t) ?? []) action();
        if (phase === 'world_time') for (const action of tick.get(t) ?? []) action();
      }
      for (const key of keys) seen.get(key)?.set(t, watched(key));
    }
    return seen;
  };
  return {
    world,
    engine,
    lines,
    said,
    area,
    point,
    put,
    run,
    onStep: (t: number, action: Action) => at(step, t, action),
    onTick: (t: number, action: Action) => at(tick, t, action),
    setDayTime: (value: number) => {
      dayTime = value;
    },
  };
}

type Lab = ReturnType<typeof lab>;

/** The state the probe watched at `key` at tick `t` (its last change at or before `t`). */
function probeAt(watch: readonly [number, string][], t: number): string | undefined {
  let found: string | undefined;
  for (const [tick, state] of watch) {
    if (tick > t) break;
    found = state;
  }
  return found;
}

/**
 * The first tick at which each watched block differs from the probe, or nothing. `only`: the
 * ticks to compare (the entries every run shares, for a case that differs).
 */
function compare(
  watch: Readonly<Record<string, readonly [number, string][]>>,
  seen: Map<string, Map<number, string>>,
  turnBack: (key: string) => string = (key) => key,
): string[] {
  const out: string[] = [];
  for (const [key, ticks] of seen) {
    const game = watch[turnBack(key)] ?? [];
    for (const [t, engine] of ticks) {
      const expected = probeAt(game, t);
      if (expected !== undefined && expected !== engine) {
        out.push(`${turnBack(key)} at ${t}: game ${expected}, engine ${engine}`);
        break;
      }
    }
  }
  return out;
}

/**
 * The last tick a case was recorded at (`c.end` in the probe's `spike-src/java/B1184*.java`): the
 * comparison stops there.
 */
function caseEnd(one: ProbeCase): number {
  const name = one.name;
  const walk = /walks east .* at ([\d.]+) blocks a tick/.exec(one.about);
  if (walk !== null) return 10 + Math.ceil(12 / Number(walk[1])) + 50;
  const ends: [RegExp, number][] = [
    [/^distance_/, 60],
    [/^choice$/, 80],
    [/^occluding$/, 60],
    [/^comparator_reads_sensor$/, 420],
    [/^calibrated_/, 20 + 30 * 15],
    [/^(resonance|chain)_/, 100],
    [/^change_/, 110],
    [/^mob_.*_walk$/, 160],
    [/^mob_.*_hurt_and_die$/, 120],
    [/^thing_.*_on_/, 80],
    [/^thing_minecart/, 100],
    [/^thing_tnt_lit/, 120],
    [/^thing_tnt_summoned$/, 90],
    [/^thing_lightning$/, 70],
    [/^player_(fall|jump)_/, 60],
    [/^player_swim_/, 110],
    [/^player_(eat|drink)_/, 80],
    [/^player_bow_/, 120],
    [/^player_(bucket|chest)_/, 110],
    [/^player_(spawn_egg|teleport)_/, 60],
  ];
  for (const [pattern, end] of ends) if (pattern.test(name)) return end;
  throw new Error(`no end for ${name}`);
}

/** What sent an event, as the probe wrote it. */
function sourceOf(text: string, sneaking = false): RedstoneGameEventSource | undefined {
  if (text === '-') return undefined;
  if (text === 'Pat') return { kind: 'player', sneaking };
  const things: readonly RedstoneThingKind[] = [
    'item',
    'arrow',
    'tnt',
    'lightning_bolt',
    'minecart',
  ];
  const thing = things.find((one) => one === text);
  if (thing !== undefined) return { kind: 'thing', thing };
  // An experience orb is no thing the engine runs; it sends as a thing all the same.
  if (text === 'experience_orb') return { kind: 'thing' };
  return { kind: 'mob', type: `minecraft:${text}` };
}

function withSource(source: RedstoneGameEventSource | undefined) {
  return source === undefined ? {} : { source };
}

function withAffected(affected: BlockState | null | undefined) {
  return affected === undefined ? {} : { affected };
}

function affectedOf(text: string | null): BlockState | null | undefined {
  if (text === null || text === '-') return undefined;
  return parseTraceState(text);
}

/** The engine makes these itself: a sensor turning on, an amethyst block ringing. */
const MADE_BY_SENSORS = (name: string): boolean =>
  name === 'sculk_sensor_tendrils_clicking' || name.startsWith('resonate_');

/** Sends the probe's events at their ticks and phases, turned by `turn` about each lane. */
function sendEvents(
  l: Lab,
  events: readonly ProbeEvent[],
  turn: (p: readonly number[]) => readonly number[] = (p) => p,
  sneaking = false,
): void {
  for (const [t, phase, name, at, source, affected] of events) {
    if (MADE_BY_SENSORS(name)) continue;
    const send = () =>
      l.engine.gameEvent(name, l.point(turn(at)), sourceOf(source, sneaking), affectedOf(affected));
    if (phase === 'step') l.onStep(t, send);
    else l.onTick(t, send);
  }
}

// --- Turns (the distance cases) -----------------------------------------------------------------

/** The lane a probe position is in (lanes are 20 blocks apart along z). */
const laneZ = (z: number): number => 20 * Math.round(z / 20);

/** Turns a point by `degrees` about its lane's sensor centre column ((0.5, 20i + 0.5)). */
function turnPoint(degrees: number, p: readonly number[]): readonly number[] {
  const lane = laneZ(p[2] as number);
  const x = p[0] as number;
  const z = (p[2] as number) - lane;
  const [tx, tz] =
    degrees === 90
      ? [1 - z, x]
      : degrees === 180
        ? [1 - x, 1 - z]
        : degrees === 270
          ? [z, 1 - x]
          : [x, z];
  return [tx, p[1] as number, tz + lane];
}

/** Turns a block position the same way (its centre turned, floored). */
function turnBlock(degrees: number, p: readonly number[]): readonly number[] {
  const turned = turnPoint(degrees, [
    (p[0] as number) + 0.5,
    p[1] as number,
    (p[2] as number) + 0.5,
  ]);
  return [Math.floor(turned[0] as number), p[1] as number, Math.floor(turned[2] as number)];
}

const keyText = (p: readonly number[]): string => p.join(',');

// --- The sensors' own rules (R51 to R55) -------------------------------------------------------

/** Plays a sensors case: its watched blocks built, `extra` placed, its events sent as the probe sent them. */
function playSensors(
  target: string,
  one: ProbeCase,
  variant: ProbeVariant,
  extra: readonly [readonly number[], string][] = [],
  degrees = 0,
): string[] {
  const keys = Object.keys(variant.data.watch);
  const maxZ = Math.max(...keys.map((key) => Number(key.split(',')[2])), 0);
  const l = lab(target, { maxZ });
  const turnKey = (key: string) => keyText(turnBlock(degrees, key.split(',').map(Number)));
  const back = new Map<string, string>();
  for (const key of keys) back.set(turnKey(key), key);
  for (const [p, state] of extra) l.put(turnBlock(degrees, p), state);
  for (const key of keys) {
    const first = variant.data.watch[key]?.[0]?.[1] ?? 'air';
    const state = first.replace(/ (freq|out)=\d+$/, '');
    if (state.startsWith('redstone_wire')) continue;
    l.put(turnBlock(degrees, key.split(',').map(Number)), state);
  }
  sendEvents(l, variant.data.events, (p) => turnPoint(degrees, p));
  const seen = l.run(
    caseEnd(one),
    keys.map((key) => turnKey(key)),
  );
  return compare(variant.data.watch, seen, (key) => back.get(key) ?? key);
}

const turnOf = (variant: ProbeVariant): number => Number((variant.runs[0] ?? 'A0').slice(1));

describe('the probe: how far, which event, and what stops it (R51, R52)', () => {
  for (const target of TARGETS) {
    for (const name of ['distance_block_event', 'distance_entity_event']) {
      it(`${target} ${name}: every turn as the game turned it`, () => {
        const one = probeCase(target, 'cases-sensors-distance.json', name);
        expect(one.sameInEveryRun).toBe(false);
        const report: string[] = [];
        for (const variant of one.variants) {
          for (const line of playSensors(target, one, variant, [], turnOf(variant))) {
            report.push(`${variant.runs.join('/')}: ${line}`);
          }
        }
        expect(report).toEqual([]);
      });
    }
    it(`${target} choice`, () => {
      const one = probeCase(target, 'cases-sensors-distance.json', 'choice');
      expect(one.sameInEveryRun).toBe(true);
      expect(playSensors(target, one, one.variants[0] as ProbeVariant)).toEqual([]);
    });
    it(`${target} occluding`, () => {
      const one = probeCase(target, 'cases-sensors-distance.json', 'occluding');
      expect(one.sameInEveryRun).toBe(true);
      const extra: [number[], string][] = [];
      for (const m of one.about.matchAll(
        /(\d+): y [\d.]+, (\w+) at \((-?\d+),(-?\d+),(-?\d+)\)/g,
      )) {
        const lane = Number(m[1]);
        if (m[2] === 'air') continue;
        extra.push([[Number(m[3]), Number(m[4]), Number(m[5]) + 20 * lane], m[2] as string]);
      }
      expect(extra.length).toBe(16);
      expect(playSensors(target, one, one.variants[0] as ProbeVariant, extra)).toEqual([]);
    });
  }
});

describe('the probe: a comparator reading a sensor (R53)', () => {
  for (const target of TARGETS) {
    it(`${target} comparator_reads_sensor`, () => {
      const one = probeCase(target, 'cases-sensors-comparator.json', 'comparator_reads_sensor');
      expect(one.sameInEveryRun).toBe(true);
      const extra: [number[], string][] = [
        [[0, 0, 40], 'stone'],
        [[0, 0, 60], 'stone'],
      ];
      expect(playSensors(target, one, one.variants[0] as ProbeVariant, extra)).toEqual([]);
    });
  }
});

/** The calibrated cases' inputs at the sensor's back (south) or side, from their names. */
function calibratedInputs(name: string): [number[], string][] {
  const level = /^calibrated_input_(\d+)$/.exec(name);
  if (level !== null) {
    const k = Number(level[1]);
    if (k === 0) return [];
    if (k === 15) return [[[0, 0, 1], 'redstone_block']];
    const out: [number[], string][] = [];
    for (let z = 1; z <= 16 - k; z++) {
      out.push([[0, 0, z], 'redstone_wire[east=none,north=side,power=0,south=side,west=none]']);
    }
    out.push([[0, 0, 17 - k], 'redstone_block']);
    return out;
  }
  const facing = name.endsWith('north') ? 'north' : 'south';
  if (name.startsWith('calibrated_repeater')) {
    return [
      [[0, 0, 1], `repeater[delay=1,facing=${facing},locked=false,powered=false]`],
      [[0, 0, 2], 'redstone_block'],
    ];
  }
  if (name.startsWith('calibrated_comparator')) {
    return [
      [[0, 0, 2], 'composter[level=5]'],
      [[0, 0, 1], `comparator[facing=${facing},mode=compare,powered=false]`],
    ];
  }
  if (name === 'calibrated_side_input_15') return [[[1, 0, 0], 'redstone_block']];
  throw new Error(`no input for ${name}`);
}

describe("the probe: the calibrated sensor's frequencies (R54)", () => {
  for (const target of TARGETS) {
    for (const one of cases(target, 'cases-sensors-calibrated.json')) {
      const named = NOT_PLAYED[one.name];
      if (named !== undefined) {
        it(`${target} ${one.name} is named: ${named}`, () => {
          expect(one.sameInEveryRun).toBe(true);
        });
        continue;
      }
      it(`${target} ${one.name}`, () => {
        expect(one.sameInEveryRun).toBe(true);
        const extra = calibratedInputs(one.name);
        // Dust is placed without its power; the watched dust's own state is the game's.
        expect(playSensors(target, one, one.variants[0] as ProbeVariant, extra)).toEqual([]);
      });
    }
  }
});

describe('the probe: resonance and chains (R55)', () => {
  for (const target of TARGETS) {
    for (const one of cases(target, 'cases-sensors-resonance.json')) {
      it(`${target} ${one.name}`, () => {
        expect(one.sameInEveryRun).toBe(true);
        const extra: [number[], string][] = one.name.startsWith('resonance')
          ? [[[0, 0, 1], 'amethyst_block']]
          : [];
        expect(playSensors(target, one, one.variants[0] as ProbeVariant, extra)).toEqual([]);
      });
    }
  }
});

// --- The engine's own changes (R47) -------------------------------------------------------------

const SENSOR_AT = [0, 0, 3];

/** Each change case's build and steps, in the probe's words (`cases-events-changes.json`). */
const CHANGES: Readonly<Record<string, (l: Lab) => void>> = {
  change_break_by_player: (l) => {
    l.put([0, 0, 0], 'stone');
    l.onStep(20, () => l.put([0, 0, 0], 'air', 'player'));
  },
  change_break_by_level: (l) => {
    l.put([0, 0, 0], 'stone');
    l.onStep(20, () => l.put([0, 0, 0], 'air', 'block_destroy'));
  },
  change_place_by_player: (l) => l.onStep(20, () => l.put([0, 0, 0], 'stone', 'player')),
  change_place_set_block: (l) => l.onStep(20, () => l.put([0, 0, 0], 'stone')),
  change_setblock_command: (l) => {
    l.onStep(20, () => l.put([0, 0, 0], 'stone', 'command'));
    l.onStep(70, () => l.put([0, 0, 0], 'air', 'command'));
  },
  change_lever: (l) => {
    l.put([0, 0, 0], 'lever[face=floor,facing=north,powered=false]');
    for (const t of [20, 70]) l.onStep(t, () => l.engine.use(l.area([0, 0, 0]), PLAYER));
  },
  change_piston: (l) => {
    l.put([0, 0, 0], 'piston[extended=false,facing=north]');
    l.onStep(20, () => l.put([0, 0, 1], 'redstone_block', 'command'));
    l.onStep(70, () => l.put([0, 0, 1], 'air', 'command'));
  },
  change_sticky_piston_moves_block: (l) => {
    l.put([0, 0, 0], 'sticky_piston[extended=false,facing=north]');
    l.put([0, 0, -1], 'stone');
    l.onStep(20, () => l.put([0, 0, 1], 'redstone_block', 'command'));
    l.onStep(70, () => l.put([0, 0, 1], 'air', 'command'));
  },
  change_note_block_use: (l) => {
    l.put([0, -1, 0], 'stone');
    l.put([0, 0, 0], 'note_block[instrument=basedrum,note=0,powered=false]');
    l.onStep(20, () => l.engine.use(l.area([0, 0, 0]), PLAYER));
  },
  change_note_block_powered: (l) => {
    l.put([0, 0, 0], 'note_block[instrument=basedrum,note=0,powered=false]');
    l.onStep(20, () => l.put([-1, 0, 0], 'redstone_block', 'command'));
    l.onStep(70, () => l.put([-1, 0, 0], 'air', 'command'));
  },
  change_door_by_hand: (l) => {
    l.put([0, 0, 0], 'oak_door[facing=north,half=lower,hinge=left,open=false,powered=false]');
    l.put([0, 1, 0], 'oak_door[facing=north,half=upper,hinge=left,open=false,powered=false]');
    for (const t of [20, 70]) l.onStep(t, () => l.engine.use(l.area([0, 0, 0]), PLAYER));
  },
  change_iron_door_powered: (l) => {
    l.put([0, 0, 0], 'iron_door[facing=north,half=lower,hinge=left,open=false,powered=false]');
    l.put([0, 1, 0], 'iron_door[facing=north,half=upper,hinge=left,open=false,powered=false]');
    l.onStep(20, () => l.put([-1, 0, 0], 'redstone_block', 'command'));
    l.onStep(70, () => l.put([-1, 0, 0], 'air', 'command'));
  },
  change_trapdoor_by_hand: (l) => {
    l.put(
      [0, 0, 0],
      'oak_trapdoor[facing=north,half=bottom,open=false,powered=false,waterlogged=false]',
    );
    for (const t of [20, 70]) l.onStep(t, () => l.engine.use(l.area([0, 0, 0]), PLAYER));
  },
  change_fence_gate_by_hand: (l) => {
    l.put([0, 0, 0], 'oak_fence_gate[facing=north,in_wall=false,open=false,powered=false]');
    for (const t of [20, 70]) l.onStep(t, () => l.engine.use(l.area([0, 0, 0]), PLAYER));
  },
  change_dust: (l) => {
    l.put([0, 0, -1], 'redstone_wire[east=none,north=side,power=0,south=side,west=none]');
    l.put([0, 0, 0], 'redstone_wire[east=none,north=side,power=0,south=side,west=none]');
    l.onStep(20, () => l.put([-1, 0, 0], 'redstone_block', 'command'));
    l.onStep(70, () => l.put([-1, 0, 0], 'air', 'command'));
  },
  change_lamp: (l) => {
    l.put([0, 0, 0], 'redstone_lamp[lit=false]');
    l.onStep(20, () => l.put([-1, 0, 0], 'redstone_block', 'command'));
    l.onStep(70, () => l.put([-1, 0, 0], 'air', 'command'));
  },
  change_repeater: (l) => {
    l.put([0, 0, 0], 'repeater[delay=1,facing=west,locked=false,powered=false]');
    l.onStep(20, () => l.put([-1, 0, 0], 'redstone_block', 'command'));
    l.onStep(70, () => l.put([-1, 0, 0], 'air', 'command'));
  },
  change_comparator: (l) => {
    l.put([1, 0, 0], 'chest[facing=west,type=single,waterlogged=false]');
    l.put([0, 0, 0], 'comparator[facing=west,mode=compare,powered=false]');
    const chest = l.area([1, 0, 0]);
    const items = (list: { Slot: number; id: string; count: number }[]) => () => {
      l.world.setBlockEntity(chest, { Items: list });
      l.engine.dataChanged(chest);
    };
    l.onStep(20, items([{ Slot: 0, id: 'minecraft:stone', count: 1 }]));
    l.onStep(70, items([]));
  },
  change_dispenser_empty: (l) => {
    l.put([0, 0, 0], 'dispenser[facing=up,triggered=false]');
    l.onStep(20, () => l.put([-1, 0, 0], 'redstone_block', 'command'));
    l.onStep(70, () => l.put([-1, 0, 0], 'air', 'command'));
  },
  change_button: (l) => {
    l.put([0, 0, 0], 'stone_button[face=floor,facing=north,powered=false]');
    l.onStep(20, () => l.engine.use(l.area([0, 0, 0]), PLAYER));
  },
  change_pressure_plate_item: (l) => {
    l.put([0, 0, 0], 'oak_pressure_plate[powered=false]');
    let id: string | undefined;
    l.onStep(20, () => {
      id = l.engine.summon({ kind: 'item', pos: l.point([0.5, 1, 0.5]) });
    });
    l.onStep(70, () => {
      if (id !== undefined) l.engine.removeThing(id);
    });
  },
  change_observer: (l) => {
    l.put([0, 0, 0], 'observer[facing=west,powered=false]');
    l.onStep(20, () => l.put([-1, 0, 0], 'stone', 'command'));
    l.onStep(70, () => l.put([-1, 0, 0], 'air', 'command'));
  },
  change_chest_by_hand: (l) => {
    l.put([0, 0, 0], 'chest[facing=west,type=single,waterlogged=false]');
    // Opening and closing a chest is the host's (the player's screen), sent as the host sends it.
    const centre = l.point([0.5, 0.5, 0.5]);
    l.onStep(20, () => l.engine.gameEvent('container_open', centre, PAT));
    l.onStep(70, () => l.engine.gameEvent('container_close', centre, PAT));
  },
  change_daylight_detector: (l) => {
    l.put([0, 0, 0], 'daylight_detector[inverted=false,power=10]');
    l.onStep(20, () => l.setDayTime(13000));
    l.onStep(70, () => l.setDayTime(1000));
  },
  change_redstone_torch: (l) => {
    l.put([0, 0, 0], 'stone');
    l.put([0, 1, 0], 'redstone_torch[lit=true]');
    l.onStep(20, () => l.put([-1, 0, 0], 'redstone_block', 'command'));
    l.onStep(70, () => l.put([-1, 0, 0], 'air', 'command'));
  },
};

const PAT: RedstoneGameEventSource = { kind: 'player', sneaking: false };

describe("the probe: the engine's own changes as the game sends them (R47)", () => {
  for (const target of TARGETS) {
    for (const one of cases(target, 'cases-events-changes.json')) {
      const named = NOT_PLAYED[one.name];
      if (named !== undefined) {
        it(`${target} ${one.name} is named: ${named}`, () => {
          expect(one.sameInEveryRun).toBe(false);
        });
        continue;
      }
      it(`${target} ${one.name}${one.sameInEveryRun ? '' : ' (at what every run shares)'}`, () => {
        const build = CHANGES[one.name];
        expect(build, one.name).toBeDefined();
        const key = keyText(SENSOR_AT);
        const all = one.sameInEveryRun
          ? { ...(one.variants[0] as ProbeVariant).data.watch }
          : shared(one);
        const watch = { [key]: all[key] ?? [] };
        const until = one.sameInEveryRun
          ? caseEnd(one)
          : Math.min(caseEnd(one), sharedUntil(watch, one));
        const l = lab(target);
        build?.(l);
        l.put(SENSOR_AT, SENSOR_STATE);
        const seen = l.run(until, [key]);
        expect(compare(watch, seen)).toEqual([]);
      });
    }
  }
});

// --- Things (R50) ---------------------------------------------------------------------------

/**
 * The watched entries every run of a case shares (by tick and state): a case that differs is
 * compared at these only.
 */
function shared(one: ProbeCase): Record<string, [number, string][]> {
  const out: Record<string, [number, string][]> = {};
  const first = one.variants[0] as ProbeVariant;
  for (const [key, changes] of Object.entries(first.data.watch)) {
    const kept: [number, string][] = [];
    for (const [t, state] of changes) {
      const everywhere = one.variants.every((variant) => {
        const list = variant.data.watch[key] ?? [];
        // Up to this change, every run agrees.
        return list.some(([t2, s2]) => t2 === t && s2 === state);
      });
      if (!everywhere) break;
      kept.push([t, state]);
    }
    out[key] = kept;
  }
  return out;
}

/** The last tick of a shortened watch list (where a differing case's comparison stops). */
function sharedUntil(
  watch: Readonly<Record<string, readonly [number, string][]>>,
  one: ProbeCase,
): number {
  let until = Number.POSITIVE_INFINITY;
  for (const [key, kept] of Object.entries(watch)) {
    for (const variant of one.variants) {
      const list = variant.data.watch[key] ?? [];
      const next = list[kept.length];
      if (next !== undefined) until = Math.min(until, next[0] - 1);
    }
  }
  return until;
}

describe('the probe: things (R50)', () => {
  for (const target of TARGETS) {
    for (const one of cases(target, 'cases-things.json')) {
      const named = NOT_PLAYED[one.name];
      if (named !== undefined) {
        it(`${target} ${one.name} is named: ${named}`, () => {
          expect(one.about.length).toBeGreaterThan(0);
        });
        continue;
      }
      it(`${target} ${one.name}${one.sameInEveryRun ? '' : ' (at what every run shares)'}`, () => {
        const variant = one.variants[0] as ProbeVariant;
        const landing = /^thing_(item|arrow|wool_item)_on_(stone|white_wool)$/.exec(one.name);
        const l = lab(target);
        if (landing !== null) l.put([0, -1, 0], landing[2] as string);
        if (landing !== null) {
          const kind = landing[1] === 'arrow' ? 'arrow' : 'item';
          const item = landing[1] === 'wool_item' ? 'minecraft:white_wool' : undefined;
          const motion = kind === 'arrow' ? { x: 0, y: -0.1, z: 0 } : undefined;
          l.onStep(10, () => {
            l.engine.summon({
              kind,
              pos: l.point([0.5, 2, 0.5]),
              ...(motion === undefined ? {} : { motion }),
              ...(item === undefined ? {} : { item }),
            } as Parameters<RedstoneEngineImpl['summon']>[0]);
          });
        } else if (one.name === 'thing_tnt_summoned') {
          l.onStep(10, () =>
            l.engine.summon({ kind: 'tnt', pos: l.point([0.5, 0, 0.5]), fuse: 40 }),
          );
        } else if (one.name === 'thing_lightning') {
          l.onStep(10, () =>
            l.engine.summon({ kind: 'lightning_bolt', pos: l.point([0.5, 0, 0.5]) }),
          );
        } else throw new Error(`no build for ${one.name}`);
        const watch = one.sameInEveryRun ? { ...variant.data.watch } : shared(one);
        for (const [key, changes] of Object.entries(watch)) {
          l.put(
            key.split(',').map(Number),
            (changes[0]?.[1] ?? SENSOR_STATE).replace(/ freq=\d+$/, ''),
          );
        }
        const until = one.sameInEveryRun
          ? caseEnd(one)
          : Math.min(caseEnd(one), sharedUntil(watch, one));
        expect(until).toBeGreaterThan(20);
        const seen = l.run(until, Object.keys(watch));
        expect(compare(watch, seen)).toEqual([]);
      });
    }
  }
});

// --- The player and mobs (R48, R49) ---------------------------------------------------------

/** Pat's feet by tick, and whether Pat sneaked, from the probe's `pat` lines. */
function patTrace(variant: ProbeVariant): Map<number, { at: Vec3; sneaking: boolean }> {
  const out = new Map<number, { at: Vec3; sneaking: boolean }>();
  for (const [t, line] of variant.data.pat ?? []) {
    const m = /^\[(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\].*shift=(true|false)/.exec(line);
    if (m === null) continue;
    out.set(t, {
      at: { x: Number(m[1]), y: Number(m[2]), z: Number(m[3]) },
      sneaking: m[4] === 'true',
    });
  }
  return out;
}

/**
 * The movement events the steps' source sends for Pat's recorded path (one tick each, the
 * probe's ticks), on a stone floor at y -1.
 */
function stepEvents(target: string, variant: ProbeVariant): [number, string][] {
  const cadence = facts(target).vibrations?.stepCadence;
  const steps = new StepSounds();
  const out: [number, string][] = [];
  let now = 0;
  steps.setEvents(
    (name) => out.push([now, name]),
    cadence === undefined
      ? undefined
      : {
          walk: cadence.walk,
          swim: cadence.swim,
        },
  );
  const trace = patTrace(variant);
  const ticks = [...trace.keys()].sort((a, b) => a - b);
  let last: { at: Vec3; sneaking: boolean } | undefined;
  let previous: number | undefined;
  const end = Math.max(...ticks, 0) + 20;
  for (let t = ticks[0] ?? 0; t <= end; t++) {
    last = trace.get(t) ?? last;
    if (last === undefined) continue;
    now = t;
    // On the ground: at a floor's height (a block's top, or a carpet's, written to three places) and not rising.
    const height = last.at.y - Math.floor(last.at.y);
    const rising = previous !== undefined && last.at.y > previous + 1e-9;
    const onGround = !rising && (height < 1e-6 || Math.abs(height - 0.0625) < 1e-3);
    previous = last.at.y;
    steps.tick({
      position: last.at,
      onGround,
      under: parseTraceState('stone'),
      sneaking: last.sneaking,
    });
  }
  return out;
}

describe('the probe: the player (R48)', () => {
  for (const target of TARGETS) {
    for (const one of cases(target, 'cases-player.json')) {
      const named = NOT_PLAYED[one.name];
      if (named !== undefined) {
        it(`${target} ${one.name} is named: ${named}`, () => {
          expect(one.sameInEveryRun).toBe(false);
        });
        continue;
      }
      const walking = /^player_(walk|sprint|sneak|walk_on_wool|walk_on_carpet|sneak_on_wool)_/.test(
        one.name,
      );
      if (!one.sameInEveryRun) {
        // Steps' phase differs between runs (RL19: where the first step falls carries over from
        // before the case): checked for count and cadence only. The steps' source walks the
        // path of each run; its count lies among the runs' counts and every interval between
        // two of its steps among the runs' intervals.
        it(`${target} ${one.name}: the steps' count and cadence (differs between runs)`, () => {
          expect(walking).toBe(true);
          const counts = new Set<number>();
          const intervals = new Set<number>();
          for (const variant of one.variants) {
            const ticks = variant.data.events
              .filter(([, , name]) => name === 'step')
              .map(([t]) => t);
            counts.add(ticks.length);
            for (let i = 1; i < ticks.length; i++)
              intervals.add((ticks[i] as number) - (ticks[i - 1] as number));
          }
          for (const variant of one.variants) {
            const ticks = stepEvents(target, variant)
              .filter(([, name]) => name === 'step')
              .map(([t]) => t);
            const runs = variant.runs.join('/');
            expect([...counts], runs).toContain(ticks.length);
            for (let i = 1; i < ticks.length; i++) {
              expect([...intervals], `${runs} step ${i}`).toContain(
                (ticks[i] as number) - (ticks[i - 1] as number),
              );
            }
          }
        });
        continue;
      }
      it(`${target} ${one.name}`, () => {
        const variant = one.variants[0] as ProbeVariant;
        const sneaking = /sneak/.test(one.name);
        // What the steps' source sends for Pat's path, against what the game sent.
        if (walking || /^player_(jump|fall)/.test(one.name)) {
          const game = variant.data.events
            .filter(([, , name]) => ['step', 'hit_ground', 'swim', 'splash'].includes(name))
            .map(([t, , name]) => `${t} ${name}`);
          const engine = stepEvents(target, variant).map(([t, name]) => `${t} ${name}`);
          expect(engine).toEqual(game);
        }
        // What the sensors hear of the events the game sent.
        const l = lab(target);
        const keys = Object.keys(variant.data.watch);
        for (const key of keys) {
          l.put(
            key.split(',').map(Number),
            (variant.data.watch[key]?.[0]?.[1] ?? '').replace(/ freq=\d+$/, ''),
          );
        }
        if (/chest/.test(one.name))
          l.put([2, 0, 0], 'chest[facing=west,type=single,waterlogged=false]');
        sendEvents(l, variant.data.events, undefined, sneaking);
        const seen = l.run(caseEnd(one), keys);
        expect(compare(variant.data.watch, seen)).toEqual([]);
      });
    }
  }
});

describe('the probe: mobs (R49)', () => {
  for (const target of TARGETS) {
    for (const one of cases(target, 'cases-mobs.json')) {
      const named = NOT_PLAYED[one.name];
      if (named !== undefined) {
        it(`${target} ${one.name} is named: ${named}`, () => {
          expect(one.sameInEveryRun).toBe(false);
        });
        continue;
      }
      it(`${target} ${one.name}: hurt and death heard (at what every run shares)`, () => {
        const variant = one.variants[0] as ProbeVariant;
        // Every run sends the same hurt and death; the item dropped differs.
        const mobEvents = variant.data.events.filter(([, , name]) =>
          ['entity_damage', 'entity_die'].includes(name),
        );
        for (const other of one.variants) {
          expect(
            other.data.events.filter(([, , name]) =>
              ['entity_damage', 'entity_die'].includes(name),
            ),
          ).toEqual(mobEvents);
        }
        const watch = shared(one);
        const l = lab(target);
        for (const [key, changes] of Object.entries(watch)) {
          l.put(
            key.split(',').map(Number),
            (changes[0]?.[1] ?? SENSOR_STATE).replace(/ freq=\d+$/, ''),
          );
        }
        sendEvents(l, mobEvents);
        const seen = l.run(Math.min(caseEnd(one), sharedUntil(watch, one)), Object.keys(watch));
        expect(compare(watch, seen)).toEqual([]);
      });
    }
  }
});

// --- The builds' own events before tick 0 (R56) ---------------------------------------------

describe("the probe: the stand-in's sensors from the builds' own events (R56)", () => {
  for (const target of TARGETS) {
    for (const name of ['comparator_reads', 'piston_movers']) {
      it(`${target} ${name}: on at ${name === 'comparator_reads' ? -7 : -14}, cooling down at ${name === 'comparator_reads' ? 3 : 16}`, () => {
        const runs = read<{ runs: StandInRun[] }>(target, 'stand-in.json').runs.filter(
          (run) => run.case === name,
        );
        expect(runs.length).toBeGreaterThan(0);
        for (const run of runs) {
          const maxZ = Math.max(...run.sensors.map(([, key]) => Number(key.split(',')[2])));
          const l = lab(target, { maxZ, floor: null });
          const watch: Record<string, [number, string][]> = {};
          for (const [t, key, state] of run.sensors) {
            const list = watch[key] ?? [];
            list.push([t, state]);
            watch[key] = list;
          }
          for (const [key, changes] of Object.entries(watch)) {
            l.put(key.split(',').map(Number), (changes[0]?.[1] ?? '').replace(/ freq=\d+$/, ''));
          }
          // The builds' own events (D22 as replaced): the setup's changes at the build's tick
          // (-20) happen in the step before it, the rest in the world's tick (R56).
          const before: RedstoneTimedGameEvent[] = run.events
            .filter(([t, event]) => t < 0 && !MADE_BY_SENSORS(event))
            .map(([t, event, at, source, affected]) => ({
              name: event,
              at: l.point(at),
              tick: t,
              phase: name === 'comparator_reads' && t === -20 ? 'step' : 'tick',
              ...withSource(sourceOf(source)),
              ...withAffected(affectedOf(affected)),
            }));
          l.engine.vibrations.preTick(l.engine, before);
          const seen = l.run(30, Object.keys(watch));
          expect(compare(watch, seen), `${name} at ${run.sensors[0]?.[1]}`).toEqual([]);
        }
      });
    }
  }
});
