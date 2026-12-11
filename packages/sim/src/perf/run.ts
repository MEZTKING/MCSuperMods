/**
 * **Run it for ten seconds** (ADR 0154 D4, B1290): the mod's load functions, then
 * {@link PERF_RUN_TICKS} ticks of its tick functions and schedules, in Try it's function engine
 * (`FunctionEngine`, the commands of `commands/vanilla.ts`) with a meter (`meter.ts`), on a
 * scenario (`scenarios.ts`). The area is a small host of its own: the world, the project's block
 * and mob catalogues, the player standing still, the project's mobs walking and Minecraft's kinds
 * kept as things; none of Try it's other parts (redstone, light, sounds, screens) run, as the
 * check is about the functions alone.
 *
 * - **The limit:** for this run only, the preview's cap of 10,000 commands a tick is replaced by
 *   the game's `max_command_sequence_length` for each run the tick tag, a schedule or the load tag
 *   starts (B1288's S9), from the target's `GameRuleFacts.defaults`; a target without it keeps
 *   the preview's cap and the run says so (`limit.from`).
 * - **Counted, not run:** a line only the game runs is counted from its line (its command, and
 *   its blocks where its box is fixed), and named.
 * - **The time limit:** the run stops when {@link PERF_RUN_TIME_LIMIT_MS} have passed (read on a
 *   clock the caller may pass in), and says how many ticks it ran.
 *
 * Nothing here is drawn or kept: each run starts from the files and the scenario alone.
 */

import type { JsonObject } from '@msm/plugin-api';
import { buildCatalogue, type CatalogueTarget } from '../blocks/catalogue.js';
import { MAX_SEQUENCE_RULE } from '../command-blocks/engine.js';
import { FunctionEngine, type FunctionHost, TICK_COMMAND_CAP } from '../commands/functions.js';
import { buildEntityCatalogue, type EntityCatalogueTarget } from '../entities/catalogue.js';
import { EntityWorld } from '../entities/entity-world.js';
import { SimRandom } from '../entities/wander.js';
import { SimInventory } from '../events/actions.js';
import { groundState } from '../grounds/ground.js';
import type { BlockLookup } from '../player/collide.js';
import { PlayerController } from '../player/controller.js';
import type { EvalContext } from '../predicates/api.js';
import { testPredicate } from '../predicates/api.js';
import { unsupportedWords } from '../predicates/words.js';
import type { DataLookup } from '../tags/api.js';
import { filesLookup, layeredLookup } from '../tags/lookup.js';
import { createTagResolver } from '../tags/resolve.js';
import type { BlockShapes, SimFiles, SimLog, Vec3 } from '../types.js';
import { SimWorld } from '../world/sim-world.js';
import { PerfMeter, type PerfMeterReport } from './meter.js';
import type { PerfTarget } from './read.js';
import { busyWorldMobs, type PerfScenario, type PerfScenarioKind } from './scenarios.js';

/** Ticks a run plays: ten seconds at the game's 20 a second (ADR 0154 D4). */
export const PERF_RUN_TICKS = 200;

/** The most milliseconds a run may take in the worker (ADR 0154 D4 and D13). */
export const PERF_RUN_TIME_LIMIT_MS = 5_000;

/** The time of day the area starts at, as Try it's area does (its traders' start time). */
const START_TIME_OF_DAY = 1_000;

/** The most "Only in Minecraft" lines a run keeps (each once). */
const ONLY_LINES_KEPT = 200;

/** What a measuring run reads of the target: folders, game rules, blocks and mobs. */
export type PerfRunTarget = PerfTarget & CatalogueTarget & EntityCatalogueTarget;

/** How a run goes. */
export interface PerfRunOptions {
  /** Ticks after the load; {@link PERF_RUN_TICKS} by default. */
  readonly ticks?: number;
  /** The time limit; {@link PERF_RUN_TIME_LIMIT_MS} by default. */
  readonly timeLimitMs?: number;
  /** The clock the time limit reads, in milliseconds; `performance.now()` by default. */
  readonly now?: () => number;
  /** The seed of the mobs' walk and the commands' random draws; 1 by default. */
  readonly seed?: number;
  /** Vanilla's data files (function and block tags, predicates), when the app has them. */
  readonly vanillaData?: DataLookup;
  /** Vanilla block state definitions, for props. */
  readonly vanillaBlockstates?: ReadonlyMap<string, string>;
}

/** What a run did. */
export interface PerfRun {
  readonly scenario: PerfScenarioKind;
  /** Ticks asked for, and ticks run (fewer when the time limit stopped it). */
  readonly ticksAsked: number;
  readonly ticksRun: number;
  /** The commands each run could take, and where that number came from. */
  readonly limit: {
    readonly commands: number;
    /** `game`: the target's `max_command_sequence_length`; `preview`: Try it's own cap of a tick. */
    readonly from: 'game' | 'preview';
  };
  /** The mobs the world held: the project's (walking) and Minecraft's (kept as things). */
  readonly mobs: { readonly project: number; readonly minecraft: number };
  /** What the meter counted. */
  readonly meter: PerfMeterReport;
  /** Everything said to run only in Minecraft, once each (at most 200). */
  readonly onlyInMinecraft: readonly string[];
}

/** A log that keeps "Only in Minecraft" lines once each and drops the rest. */
function runLog(): SimLog & { readonly only: string[] } {
  const only: string[] = [];
  const seen = new Set<string>();
  return {
    only,
    info: () => {},
    onlyInMinecraft: (what) => {
      if (seen.has(what) || only.length >= ONLY_LINES_KEPT) return;
      seen.add(what);
      only.push(what);
    },
  };
}

const defaultClock = (): number => globalThis.performance.now();

/**
 * Runs the mod's functions for ten seconds on a scenario and counts what they did (see the module
 * comment). Pure but for the time limit's clock: the same files, target, scenario and seed give
 * the same counts.
 */
export function measureRun(
  files: SimFiles,
  target: PerfRunTarget,
  scenario: PerfScenario,
  options: PerfRunOptions = {},
): PerfRun {
  const ticks = Math.max(0, Math.floor(options.ticks ?? PERF_RUN_TICKS));
  const seed = options.seed ?? 1;
  const clock = options.now ?? defaultClock;
  const meter = new PerfMeter({
    now: clock,
    timeLimitMs: options.timeLimitMs ?? PERF_RUN_TIME_LIMIT_MS,
  });
  const log = runLog();
  const world = new SimWorld();
  const blocks = buildCatalogue(files, target, log, {
    ...(options.vanillaBlockstates === undefined
      ? {}
      : { vanillaBlockstates: options.vanillaBlockstates }),
    quietProps: () => true,
  });
  const shapes: BlockShapes = {
    collision: (state) => blocks.collision(state),
    outline: (state) => blocks.outline(state),
  };
  const lookup: BlockLookup = (x, y, z) => world.get({ x, y, z });
  const middle: Vec3 = { x: world.sizeX / 2 + 0.5, y: 0, z: world.sizeZ / 2 + 0.5 };
  const start = scenario.kind === 'area' ? (scenario.player ?? middle) : middle;
  const player = new PlayerController(lookup, shapes, start);
  const mobCatalogue = buildEntityCatalogue(files, target, log);
  const entities = new EntityWorld(world, shapes, mobCatalogue, log, { seed });
  const inventory = new SimInventory();
  const project = filesLookup(files);
  const data =
    options.vanillaData === undefined ? project : layeredLookup(project, options.vanillaData);
  const resolveTag = createTagResolver(data, { tagsFolder: target.folders.data.tags ?? 'tags' });
  const evalContext: EvalContext = {
    random: new SimRandom(0x51ed270b),
    lookup: data,
    resolveTag,
    types: { folders: target.folders } as unknown as EvalContext['types'],
  };
  const predicateFolder = (target.folders.data as { readonly predicate?: string }).predicate;
  let now = 0;
  let time = START_TIME_OF_DAY;
  const host: FunctionHost = {
    log,
    world,
    catalogue: () => blocks,
    player,
    entities,
    inventory: () => inventory,
    effect: () => {},
    itemName: (id) => id,
    random: new SimRandom((seed ^ 0x2c1b3c6d) >>> 0),
    now: () => now,
    timeOfDay: () => ((time % 24_000) + 24_000) % 24_000,
    passTime: (more) => {
      time += more;
    },
    predicate: (id, situation) => {
      const file = predicateFolder === undefined ? undefined : data(predicateFolder, id);
      if (file === undefined) return undefined;
      const result = testPredicate(file, situation, evalContext);
      return { answer: result.answer, why: result.unsupported.map(unsupportedWords) };
    },
    blockTag: (id) => {
      const tag = resolveTag('block', id);
      return tag.dropped ? undefined : tag.members.map((member) => member.id);
    },
    data: () => data,
  };
  const engine = new FunctionEngine(host, files, target);

  // The scenario's world, before the meter is given (nothing of it is counted).
  let projectMobs = 0;
  let minecraftMobs = 0;
  const place = (type: string, position: Vec3, data?: JsonObject): void => {
    if (entities.knows(type)) {
      const spawned = entities.spawn(type, {
        pos: {
          x: Math.floor(position.x),
          y: Math.floor(position.y) - 1,
          z: Math.floor(position.z),
        },
        face: 'up',
      });
      if (spawned.spawned) {
        projectMobs += 1;
        return;
      }
    }
    const games = engine.state.games;
    const id = games.newThingId();
    games.things.set(id, { id, type, pos: position, data: data ?? {} });
    minecraftMobs += 1;
  };
  if (scenario.kind === 'busy') {
    const kinds = mobCatalogue.ids();
    for (const mob of busyWorldMobs(kinds, start, { x: world.sizeX, z: world.sizeZ }, scenario)) {
      place(mob.type, mob.position);
    }
  } else if (scenario.kind === 'area') {
    const { ground } = scenario;
    const states = ground.palette.map((text, slot) =>
      slot === 0 ? null : blocks.normalise(groundState(text)),
    );
    const sizeX = Math.min(ground.size.x, world.sizeX);
    const sizeY = Math.min(ground.size.y, world.sizeY);
    const sizeZ = Math.min(ground.size.z, world.sizeZ);
    for (let y = 0; y < sizeY; y += 1) {
      for (let z = 0; z < sizeZ; z += 1) {
        for (let x = 0; x < sizeX; x += 1) {
          const state = states[ground.blocks[(y * ground.size.z + z) * ground.size.x + x] ?? 0];
          if (state !== null && state !== undefined) world.set({ x, y, z }, state);
        }
      }
    }
    for (const mob of scenario.mobs ?? []) place(mob.type, mob.position, mob.data);
  }

  const rules = target.gameRules?.defaults ?? {};
  const game = rules[MAX_SEQUENCE_RULE];
  const sequenceLimit = typeof game === 'number' && game > 0 ? game : undefined;
  engine.measureWith(meter, sequenceLimit === undefined ? {} : { sequenceLimit });
  meter.beginLoad();
  engine.loadNow();
  let ticksRun = 0;
  for (let tick = 1; tick <= ticks; tick += 1) {
    if (meter.checkTime()) break;
    now = tick;
    time += 1;
    meter.beginTick(tick);
    engine.tick();
    entities.step({ now, player: player.position, held: undefined });
    meter.endTick();
    ticksRun += 1;
    if (meter.stopped) break;
  }
  engine.measureWith(undefined);
  return {
    scenario: scenario.kind,
    ticksAsked: ticks,
    ticksRun,
    limit:
      sequenceLimit === undefined
        ? { commands: TICK_COMMAND_CAP, from: 'preview' }
        : { commands: sequenceLimit, from: 'game' },
    mobs: { project: projectMobs, minecraft: minecraftMobs },
    meter: meter.report(),
    onlyInMinecraft: [...log.only],
  };
}
