/**
 * The sim side of the parity test (ADR 0085 D10, B399): lowers `fixtures/sim-parity/project` on
 * every built-in target and plays each scenario of `fixtures/sim-parity/scenarios.json` through
 * `@msm/sim`, checking blocks, shapes, events and actions against what the runtime recorded
 * (`MsmSimParityGameTest` plays the same file in the game). Any mismatch fails with the
 * scenario's name, the step and both values.
 *
 * Steps map onto the simulation as Try it's own `LocalWorldSource` runs them, with the look of
 * each step passed straight in (the scenarios set it per click, without ticks in between):
 *
 * - `place`: `placeBlock` with the step's face, hit, yaw and pitch, then `msm:on_place`.
 * - `use`: a door, trapdoor, gate or button is used by hand (`useBlock`, then
 *   `BlockTimers.afterUse`), then `msm:on_interact`. With `item` (vanilla parity 3, B519, B520):
 *   `minecraft:bone_meal` is the Grow tool; any other item, or none, first tries the uses of the
 *   five types of ADR 0103 (`useType3`: pots, berries).
 * - `wait`: each tick runs the timers with no one in the area, then the tick triggers.
 * - `break`: `msm:on_break`, then `breakBlock`.
 *
 * The scenarios of vanilla parity 3, batch 1 (B519: strands, columns, lichen, dripleaves, the pot
 * and the double chest) were recorded in the game by B520 and are in the same file.
 *
 * Batch 2's (B540: fluid cauldrons by bucket and bottle and a fluid source mixing with lava)
 * were recorded in the game by B541 and are in the same file. In them a `place` holding a bucket
 * pours its liquid (`bucketPours`), then the mixing it starts runs, and a `use` with an item
 * first tries the cauldrons (`useCauldron`).
 *
 * Live views 2 (B614): a `use` with an item first asks the project's vanilla block rules and block
 * transformers (`VanillaBlockRules`, as `Types3Area.use` does): an axe, shovel, hoe or honeycomb
 * on a prop. Those five scenarios await their recording in the game.
 *
 * - `step_on`: on a pressure plate, one timers tick with the player's box standing on it; on any
 *   other block, its `msm:on_step` fires for the player (`TriggerEngine.blockSteppedOn`) with no
 *   tick, as in the GameTest.
 *
 * Command blocks (B744, ADR 0132 K29): a scenario with a `command` step plays in Try it's own
 * `LocalWorldSource` over the lowered fixture (its tick function included), with the game's
 * block state files of the three command blocks given as the user's jar would: `command` runs
 * one of the game's commands as the server at scenario position 0, 0, 0 (the GameTest runs it
 * at the same place), and `wait` runs whole ticks of the source (functions, then command
 * blocks). Such a scenario has only `command` and `wait` steps.
 *
 * B882 (batch 3's lines): a `command` step with `"as": "player"` runs as the player (Try it's own,
 * at the GameTest's parked place; the GameTest's mock player there) at the same position, so
 * `@s` is that player: `clear`'s stored count and the head slot.
 *
 * Older targets (B1383c, ADR 0158 D9): a scenario that stands on a fact a target leaves out by
 * design (the redstone facts, the preview facts) is compared with the game only on the targets
 * that have the fact, chosen by its presence ({@link STANDS_ON}). On a target without it the
 * scenario still plays and must differ from the game, so a scenario that stops needing the fact
 * fails until it leaves the table; every other scenario must match on every target.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PreviewFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  addFluidBlocks,
  type BlockCatalogue,
  type BlockPos,
  BlockTimers,
  type Box,
  breakBlock,
  bucketPours,
  buildCatalogue,
  buildEntityCatalogue,
  EntityWorld,
  type Face,
  type FluidCatalogue,
  growBlock,
  LocalWorldSource,
  mixingAt,
  mixingCandidates,
  PLAYER,
  PlayerController,
  placeBlock,
  readEventDefinitions,
  readFluids,
  type SimFiles,
  type SimLog,
  SimTrace,
  SimWorld,
  type TraceEntry,
  TriggerEngine,
  updateNeighbours,
  useBlock,
  useCauldron,
  useType3,
  VanillaBlockRules,
} from '../src/index.js';
import { builtInTargets, lowerFixture, REPO_ROOT } from './lower-fixture.js';
import { vanillaFromJar } from './screens/helpers.js';
import {
  type AnyStep,
  firedEvents,
  SourceArea,
  type SourceExpectations,
  type SourceSetup,
  type SourceStep,
} from './sim-parity-source.js';
import { previewFactsOf, redstoneOf } from './targets-with.js';

type Triple = readonly [number, number, number];

interface BlockExpectation {
  readonly pos: Triple;
  readonly state: string;
}

interface ShapeExpectation {
  readonly pos: Triple;
  readonly outline: readonly number[] | null;
  readonly collision: readonly number[] | null;
}

interface Expectations extends SourceExpectations {
  readonly blocks?: readonly BlockExpectation[];
  readonly shapes?: readonly ShapeExpectation[];
}

type Step = { readonly expect?: Expectations } & (
  | {
      readonly step: 'place';
      readonly block: string;
      readonly pos: Triple;
      readonly face: Face;
      readonly hit: Triple;
      readonly yaw: number;
      readonly pitch: number;
    }
  | {
      readonly step: 'use';
      readonly pos: Triple;
      readonly yaw: number;
      readonly face?: Face;
      readonly item?: string;
    }
  | { readonly step: 'step_on'; readonly pos: Triple }
  | { readonly step: 'wait'; readonly ticks: number }
  | { readonly step: 'break'; readonly pos: Triple }
  | { readonly step: 'command'; readonly command: string; readonly as?: 'player' }
  | SourceStep
);

interface EventRecord {
  readonly owner: string;
  readonly event: string;
  readonly depth: number;
  readonly pos: Triple;
}

interface ActionRecord {
  readonly event: string;
  readonly type: string;
}

interface Scenario {
  readonly name: string;
  readonly description: string;
  /** Played in Try it's own `LocalWorldSource` with the measured facts (B1175). */
  readonly source?: boolean;
  /** Needs vanilla's recipes and tags from the Loom cache's jar; skipped without one (B1175). */
  readonly vanilla_data?: boolean;
  /** A survival player in the game (the portal wait); Try it always waits the survival time. */
  readonly survival?: boolean;
  readonly steps: readonly Step[];
  readonly events: readonly EventRecord[];
  readonly actions: readonly ActionRecord[];
}

/** A scenario the preview does not match yet, by target or on every one, with the reason (B1175). */
interface KnownDifference {
  readonly scenario: string;
  readonly target?: string;
  readonly reason: string;
}

interface ScenarioFile {
  readonly format: number;
  readonly namespace: string;
  readonly scenarios: readonly Scenario[];
  readonly known?: readonly KnownDifference[];
}

const FILE = JSON.parse(
  readFileSync(join(REPO_ROOT, 'fixtures/sim-parity/scenarios.json'), 'utf8'),
) as ScenarioFile;

const TARGETS = await builtInTargets();

/** The facts an older target may leave out by design (ADR 0158 D9) that scenarios stand on. */
const LEFT_OUT_FACTS = {
  redstone: redstoneOf,
  previewFacts: previewFactsOf,
} as const satisfies Record<string, (target: Target) => unknown>;

type LeftOutFact = keyof typeof LEFT_OUT_FACTS;

/**
 * The scenarios that stand on a fact an older target leaves out (B1383c): the redstone engine
 * runs only with `Target.redstone`, and measured light, mob life and fuel only with
 * `Target.loadPreviewFacts`. Found by playing every scenario on the older target, which has
 * neither, with the oldest current target's facts lent to it: with both all 163 match; with the
 * preview facts alone the fifteen marked `redstone` differ, with the redstone facts alone the
 * eighteen marked `previewFacts` (B1383c).
 */
const STANDS_ON: Readonly<Record<string, readonly LeftOutFact[]>> = {
  furnace_smelts_raw_iron_with_coal: ['previewFacts'],
  light_flows_out_of_a_broken_wall: ['previewFacts'],
  light_from_the_light_block: ['previewFacts'],
  light_goes_when_the_torch_is_broken: ['previewFacts'],
  light_lamp_switched_on_and_off: ['previewFacts', 'redstone'],
  light_sky_through_a_glass_roof: ['previewFacts'],
  light_sky_through_thin_blocks: ['previewFacts'],
  light_sky_under_leaves: ['previewFacts'],
  light_through_a_bottom_slab_in_a_wall: ['previewFacts'],
  light_through_stairs_in_a_tunnel: ['previewFacts'],
  light_torch_in_a_closed_room: ['previewFacts'],
  light_torch_in_the_open: ['previewFacts'],
  light_two_sources_meet: ['previewFacts'],
  machine_grinds_cobblestone_with_coal: ['previewFacts'],
  mob_dies_and_is_removed_twenty_ticks_later: ['previewFacts'],
  mob_hand_hits_inside_and_after_the_hurt_window: ['previewFacts'],
  mob_project_blade_and_the_attack_cooldown: ['previewFacts'],
  mob_stronger_hit_while_hurt_deals_the_difference: ['previewFacts'],
  redstone_comparator_reads_a_container: ['redstone'],
  redstone_comparator_subtracts_its_side: ['redstone'],
  redstone_dropper_fires_into_a_chest: ['redstone'],
  redstone_dust_loses_one_a_block: ['redstone'],
  redstone_hopper_locked_while_powered: ['redstone'],
  redstone_lamp_goes_out_after_its_off_delay: ['redstone'],
  redstone_observer_gives_a_short_pulse: ['redstone'],
  redstone_piston_powered_from_above_moves_on_a_neighbour_change: ['redstone'],
  redstone_piston_pushes_and_pulls_back: ['redstone'],
  redstone_plate_lets_go_after_its_time: ['redstone'],
  redstone_repeater_locked_from_the_side: ['redstone'],
  redstone_repeater_waits_its_delay: ['redstone'],
  redstone_sticky_piston_moves_a_slime_structure: ['redstone'],
  redstone_torch_turns_off_two_ticks_after_its_block_is_powered: ['redstone'],
};

/** The facts of {@link STANDS_ON} a scenario stands on that `target` leaves out. */
function factsLeftOut(scenario: string, target: Target): LeftOutFact[] {
  return (STANDS_ON[scenario] ?? []).filter((fact) => LEFT_OUT_FACTS[fact](target) === undefined);
}

/** The item the `use` step treats as the Grow tool (B519). */
const BONE_MEAL = 'minecraft:bone_meal';

/** Block types the player uses by hand, as `LocalWorldSource.use` does. */
const USED_BY_HAND = new Set(['door', 'trapdoor', 'fence_gate', 'button']);

/** Where the player stands: the middle of the area, far from the scenarios. */
const AWAY = { x: 24.5, y: 0, z: 24.5 };

const QUIET: SimLog = { info: () => {}, onlyInMinecraft: () => {} };

const toPos = ([x, y, z]: Triple): BlockPos => ({ x, y, z });
const toVec = ([x, y, z]: Triple) => ({ x, y, z });

/** The block state as the scenarios write it (`ns:path[a=1,b=2]`), or `null` for air. */
function parseExpected(text: string): { name: string; properties: Record<string, string> } | null {
  const open = text.indexOf('[');
  const name = open < 0 ? text : text.slice(0, open);
  if (name === 'minecraft:air') return null;
  const properties: Record<string, string> = {};
  if (open >= 0) {
    for (const pair of text.slice(open + 1, -1).split(',')) {
      if (pair === '') continue;
      const [key, value] = pair.split('=');
      properties[key as string] = value as string;
    }
  }
  return { name, properties };
}

/** A state written as the scenarios write it, with all its properties. */
function stateText(state: { name: string; properties: Readonly<Record<string, string>> } | null) {
  if (state === null) return 'minecraft:air';
  const props = Object.entries(state.properties)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`);
  return props.length === 0 ? state.name : `${state.name}[${props.join(',')}]`;
}

/** The bounds of a shape's boxes in pixels, or `null` for none. */
function boundsInPixels(boxes: readonly Box[]): number[] | null {
  if (boxes.length === 0) return null;
  const out = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const box of boxes) {
    for (let i = 0; i < 3; i++) out[i] = Math.min(out[i] as number, box[i] as number);
    for (let i = 3; i < 6; i++) out[i] = Math.max(out[i] as number, box[i] as number);
  }
  return out.map((value) => Math.round(value * 16 * 1e6) / 1e6);
}

/** One scenario's area: the world and the parts of `LocalWorldSource` the steps drive. */
class ParityArea {
  readonly world = new SimWorld();
  readonly trace: SimTrace;
  private readonly timers: BlockTimers;
  private readonly triggers: TriggerEngine;
  private readonly player: PlayerController;
  private ticks = 0;

  readonly catalogue: BlockCatalogue;
  private readonly fluids: FluidCatalogue;
  private readonly rules: VanillaBlockRules;

  constructor(files: SimFiles, target: Target, catalogue: BlockCatalogue) {
    this.catalogue = catalogue;
    this.fluids = readFluids(files, target);
    this.rules = new VanillaBlockRules({
      world: this.world,
      catalogue: () => catalogue,
      log: QUIET,
      sayOnce: () => {},
      effect: () => {},
      give: () => {},
    });
    this.rules.setFiles(files);
    const shapes = catalogue;
    this.player = new PlayerController((x, y, z) => this.world.get({ x, y, z }), shapes, AWAY);
    const entities = new EntityWorld(
      this.world,
      shapes,
      buildEntityCatalogue(files, target, QUIET),
      QUIET,
    );
    this.timers = new BlockTimers(this.world, catalogue);
    this.trace = new SimTrace(QUIET, () => this.ticks);
    this.triggers = new TriggerEngine(readEventDefinitions(files, target), {
      world: this.world,
      catalogue: () => catalogue,
      player: this.player,
      entities,
      trace: this.trace,
      now: () => this.ticks,
      effect: () => {},
      chance: 'always',
    });
  }

  /** Plays one step; a line on what it did when that helps a failure message. */
  play(step: Step): string {
    switch (step.step) {
      case 'place': {
        // A bucket pours its liquid where a block would go (B540).
        const poured = bucketPours(this.fluids, step.block);
        const result = placeBlock(this.world, this.catalogue, {
          pos: toPos(step.pos),
          face: step.face,
          hit: toVec(step.hit),
          block: poured ?? step.block,
          yaw: step.yaw,
          pitch: step.pitch,
        });
        if (!result.placed) return `not placed: ${result.reason}`;
        if (poured !== undefined) {
          for (const cell of mixingCandidates(result.pos)) {
            mixingAt(this.world, this.fluids, cell, (id) => ({ name: id, properties: {} }));
          }
          return `poured at ${result.pos.x}, ${result.pos.y}, ${result.pos.z}`;
        }
        this.triggers.blockPlaced(result.pos);
        return `placed at ${result.pos.x}, ${result.pos.y}, ${result.pos.z}`;
      }
      case 'use': {
        const pos = toPos(step.pos);
        const state = this.world.get(pos);
        const block = state === null ? undefined : this.catalogue.blockFor(state.name);
        if (useCauldron(this.world, this.fluids, pos, step.item).handled) return 'used (cauldron)';
        if (step.item === BONE_MEAL) {
          growBlock(this.world, this.catalogue, QUIET, pos, () => 0);
          return 'bone meal';
        }
        if (state !== null && block !== undefined) {
          if (this.rules.use(pos, state, block, step.item)) return 'used (block rules)';
          const used = useType3(this.world, this.catalogue, block, state, pos, step.item);
          for (const change of used.changes)
            updateNeighbours(this.world, this.catalogue, change.pos);
          if (used.handled) return 'used (vanilla parity 3)';
        }
        if (block !== undefined && USED_BY_HAND.has(block.type)) {
          const result = useBlock(this.world, this.catalogue, { pos, yaw: step.yaw });
          this.timers.afterUse(pos, result);
        }
        this.triggers.blockUsed(pos);
        return 'used';
      }
      case 'wait':
        for (let i = 0; i < step.ticks; i++) {
          this.ticks += 1;
          this.timers.tick([]);
          this.triggers.tick();
        }
        return `waited ${step.ticks} ticks`;
      case 'break': {
        const pos = toPos(step.pos);
        if (this.world.get(pos) !== null) this.triggers.blockBreaking(pos);
        breakBlock(this.world, this.catalogue, pos);
        return 'broken';
      }
      case 'command':
        throw new Error('A command step plays in a command scenario (playCommandScenario).');
      case 'hit':
      case 'hold':
      case 'wear':
      case 'stand':
      case 'give':
      case 'click':
      case 'close':
      case 'age':
        throw new Error(`A ${step.step} step plays in a source scenario ("source": true).`);
      case 'step_on': {
        const [x, y, z] = step.pos;
        const state = this.world.get(toPos(step.pos));
        const block = state === null ? undefined : this.catalogue.blockFor(state.name);
        if (block?.type === 'pressure_plate') {
          this.timers.tick([[x + 0.2, y, z + 0.2, x + 0.8, y + 1.8, z + 0.8]]);
          return 'stood on the plate';
        }
        this.triggers.blockSteppedOn(toPos(step.pos));
        return 'stood on the block';
      }
    }
  }
}

/** The events of a trace as the runtime records them: each trigger and each `trigger_event`. */
function eventsOf(trace: readonly TraceEntry[], namespace: string): EventRecord[] {
  const out: EventRecord[] = [];
  for (const entry of trace) {
    const owner = entry.origin.elementId;
    if (owner === undefined || !owner.startsWith(`${namespace}:`) || entry.pos === undefined) {
      continue;
    }
    const pos: Triple = [entry.pos.x, entry.pos.y, entry.pos.z];
    if (entry.kind === 'trigger' && entry.origin.eventId !== undefined) {
      out.push({ owner, event: entry.origin.eventId, depth: entry.depth ?? 1, pos });
    } else if (entry.ranEvent !== undefined) {
      out.push({ owner, event: entry.ranEvent, depth: (entry.depth ?? 1) + 1, pos });
    }
  }
  return out;
}

/**
 * The actions of a trace in run order; an action that wrote several entries counts once. A new
 * trigger starts a new run, so the same event fired twice in one tick counts its actions twice
 * (two slices of cake eaten in a tick, B1175).
 */
function actionsOf(trace: readonly TraceEntry[], namespace: string): ActionRecord[] {
  const out: ActionRecord[] = [];
  let last: TraceEntry | undefined;
  for (const entry of trace) {
    if (entry.kind === 'trigger') {
      last = undefined;
      continue;
    }
    if (entry.action === undefined) continue;
    if (entry.actionIndex === undefined || entry.origin.eventId === undefined) continue;
    if (!entry.origin.elementId?.startsWith(`${namespace}:`)) continue;
    const same =
      last !== undefined &&
      last.origin.elementId === entry.origin.elementId &&
      last.origin.eventId === entry.origin.eventId &&
      last.actionIndex === entry.actionIndex &&
      last.depth === entry.depth &&
      last.tick === entry.tick;
    last = entry;
    if (same) continue;
    out.push({ event: entry.origin.eventId, type: entry.action });
  }
  return out;
}

/** What {@link checkStep} reads of an area. */
interface CheckedArea {
  readonly world: SimWorld;
  readonly catalogue: BlockCatalogue;
}

/** Every mismatch of one step's expectations, in words. */
function checkStep(area: CheckedArea, expectations: Expectations): string[] {
  const problems: string[] = [];
  for (const wanted of expectations.blocks ?? []) {
    const actual = area.world.get(toPos(wanted.pos));
    const expected = parseExpected(wanted.state);
    let ok: boolean;
    if (expected === null) ok = actual === null;
    else
      ok =
        actual !== null &&
        actual.name === expected.name &&
        Object.entries(expected.properties).every(
          ([key, value]) => actual.properties[key] === value,
        );
    if (!ok) {
      problems.push(
        `block at ${wanted.pos.join(', ')}: expected ${wanted.state}, got ${stateText(actual)}`,
      );
    }
  }
  for (const wanted of expectations.shapes ?? []) {
    const state = area.world.get(toPos(wanted.pos));
    const outline = state === null ? null : boundsInPixels(area.catalogue.outline(state));
    const collision = state === null ? null : boundsInPixels(area.catalogue.collision(state));
    for (const [what, want, got] of [
      ['outline', wanted.outline, outline],
      ['collision', wanted.collision, collision],
    ] as const) {
      if (JSON.stringify(want) !== JSON.stringify(got)) {
        problems.push(
          `${what} shape at ${wanted.pos.join(', ')} (${stateText(state)}): expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`,
        );
      }
    }
  }
  return problems;
}

/**
 * The game's block state files of the command blocks, as Try it reads them from the user's jar
 * (only their property names and values matter here).
 */
function commandBlockStates(): Map<string, string> {
  const variants: Record<string, { model: string }> = {};
  for (const conditional of ['false', 'true']) {
    for (const facing of ['north', 'east', 'south', 'west', 'up', 'down']) {
      variants[`conditional=${conditional},facing=${facing}`] = { model: 'block/command_block' };
    }
  }
  const text = JSON.stringify({ variants });
  return new Map(
    ['command_block', 'chain_command_block', 'repeating_command_block'].map((id) => [
      `minecraft:${id}`,
      text,
    ]),
  );
}

/** Plays a scenario of `command` and `wait` steps in a `LocalWorldSource` (B744). */
function playCommandScenario(scenario: Scenario, files: SimFiles, target: Target): string[] {
  const source = new LocalWorldSource({
    files,
    target: target as never,
    vanillaBlockstates: commandBlockStates(),
    seed: 1,
    logLimit: 10_000,
  });
  // The GameTest's mock player stands parked above the area (scenario 4, 8, 4).
  source.player.teleport({ x: 4.5, y: 8, z: 4.5 });
  const problems: string[] = [];
  scenario.steps.forEach((step, index) => {
    let did: string;
    if (step.step === 'command') {
      const done = source.functions.runLine(step.command, {
        as: step.as === 'player' ? PLAYER : null,
        at: { x: 0, y: 0, z: 0 },
        quiet: true,
      });
      did = `${done.result}${done.answer.length === 0 ? '' : `: ${done.answer.join(' ')}`}`;
      if (done.result !== 'ran') {
        problems.push(`${scenario.name}, step ${index + 1} (command): ${did} [${target.id}]`);
      }
    } else if (step.step === 'wait') {
      for (let i = 0; i < step.ticks; i++) source.tick();
      did = `waited ${step.ticks} ticks`;
    } else {
      throw new Error(`${scenario.name}: a command scenario has only command and wait steps`);
    }
    if (step.expect === undefined) return;
    for (const problem of checkStep(source, step.expect)) {
      problems.push(
        `${scenario.name}, step ${index + 1} (${step.step}; ${did}): ${problem} [${target.id}]`,
      );
    }
  });
  return problems;
}

/** Plays a scenario with `"source": true` in a `LocalWorldSource` (B1175). */
function playSourceScenario(scenario: Scenario, setup: SourceSetup): string[] {
  const steps = scenario.steps as readonly AnyStep[];
  const area = new SourceArea(setup, firedEvents(steps));
  const problems: string[] = [];
  steps.forEach((step, index) => {
    const from = area.source.trace.length;
    const did = area.play(step);
    if (step.expect === undefined) return;
    const found = [
      ...checkStep(area.source, step.expect as Expectations),
      ...area.check(step, from),
    ];
    for (const problem of found) {
      problems.push(
        `${scenario.name}, step ${index + 1} (${step.step}; ${did}): ${problem} [${setup.target.id}]`,
      );
    }
  });
  const events = eventsOf(area.traced(), FILE.namespace);
  if (JSON.stringify(events) !== JSON.stringify(scenario.events)) {
    problems.push(
      `${scenario.name}, events: expected ${JSON.stringify(scenario.events)}, got ${JSON.stringify(events)} [${setup.target.id}]`,
    );
  }
  const actions = actionsOf(area.traced(), FILE.namespace);
  if (JSON.stringify(actions) !== JSON.stringify(scenario.actions)) {
    problems.push(
      `${scenario.name}, actions: expected ${JSON.stringify(scenario.actions)}, got ${JSON.stringify(actions)} [${setup.target.id}]`,
    );
  }
  return problems;
}

/** Plays a scenario; every mismatch in words, each naming the scenario and the step. */
function playScenario(
  scenario: Scenario,
  files: SimFiles,
  target: Target,
  catalogue: BlockCatalogue,
  setup: SourceSetup,
): string[] {
  if (scenario.source === true) return playSourceScenario(scenario, setup);
  if (scenario.steps.some((step) => step.step === 'command')) {
    return playCommandScenario(scenario, files, target);
  }
  const area = new ParityArea(files, target, catalogue);
  const problems: string[] = [];
  scenario.steps.forEach((step, index) => {
    const did = area.play(step);
    if (step.expect === undefined) return;
    for (const problem of checkStep(area, step.expect)) {
      problems.push(
        `${scenario.name}, step ${index + 1} (${step.step}; ${did}): ${problem} [${target.id}]`,
      );
    }
  });
  const events = eventsOf(area.trace.entries, FILE.namespace);
  if (JSON.stringify(events) !== JSON.stringify(scenario.events)) {
    problems.push(
      `${scenario.name}, events: expected ${JSON.stringify(scenario.events)}, got ${JSON.stringify(events)} [${target.id}]`,
    );
  }
  const actions = actionsOf(area.trace.entries, FILE.namespace);
  if (JSON.stringify(actions) !== JSON.stringify(scenario.actions)) {
    problems.push(
      `${scenario.name}, actions: expected ${JSON.stringify(scenario.actions)}, got ${JSON.stringify(actions)} [${target.id}]`,
    );
  }
  return problems;
}

it('reads format 1 of the sim_parity scenarios', () => {
  expect(FILE.format).toBe(1);
  expect(FILE.namespace).toBe('sim_parity');
  expect(FILE.scenarios.length).toBeGreaterThanOrEqual(30);
  expect(new Set(FILE.scenarios.map((one) => one.name)).size).toBe(FILE.scenarios.length);
  // Every known difference names a scenario of the file and says why (B1175).
  const names = new Set(FILE.scenarios.map((one) => one.name));
  for (const known of FILE.known ?? []) {
    expect(names.has(known.scenario), known.scenario).toBe(true);
    expect(known.reason.length).toBeGreaterThan(10);
  }
  // Every scenario said to stand on a left-out fact is a scenario of the file (B1383c).
  for (const name of Object.keys(STANDS_ON)) expect(names.has(name), name).toBe(true);
});

it('compares the scenarios of a left-out fact on some built-in target that has it', () => {
  for (const fact of Object.keys(LEFT_OUT_FACTS) as LeftOutFact[]) {
    expect(
      TARGETS.some((target) => LEFT_OUT_FACTS[fact](target) !== undefined),
      fact,
    ).toBe(true);
  }
});

describe.each(TARGETS.map((target) => [target.id, target] as const))(
  'sim parity on %s',
  (_id, target) => {
    let files: SimFiles;
    let catalogue: BlockCatalogue;
    let setup: SourceSetup;

    beforeAll(async () => {
      const lowered = await lowerFixture('sim-parity/project', target);
      expect(lowered.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
      files = lowered.files;
      catalogue = buildCatalogue(files, target, QUIET);
      // Project fluids' liquid blocks and cauldrons, as `LocalWorldSource` adds them (B540).
      addFluidBlocks(catalogue, readFluids(files, target));
      // The source scenarios' measured facts and, with a Loom jar, vanilla's recipes (B1175).
      const facts = (await target.loadPreviewFacts?.()) as PreviewFacts;
      const vanilla = vanillaFromJar(target);
      setup = { files, target, facts, ...(vanilla === undefined ? {} : { vanilla }) };
    }, 60_000);

    it.each(FILE.scenarios.map((scenario) => [scenario.name, scenario] as const))(
      '%s',
      (_name, scenario) => {
        // Without the Loom cache's jar a scenario of vanilla's recipes cannot be played here.
        if (scenario.vanilla_data === true && setup.vanilla === undefined) return;
        const problems = playScenario(scenario, files, target, catalogue, setup);
        const leftOut = factsLeftOut(scenario.name, target);
        if (leftOut.length > 0) {
          // Without the fact Try it plays the scenario its own way (B1383c); one that matches
          // the game anyway does not stand on the fact and leaves STANDS_ON.
          expect(
            problems,
            `${scenario.name} matches on ${target.id} without ${leftOut.join(' and ')}: take it off STANDS_ON`,
          ).not.toEqual([]);
          return;
        }
        const known = (FILE.known ?? []).find(
          (one) =>
            one.scenario === scenario.name &&
            (one.target === undefined || one.target === target.id),
        );
        if (known === undefined) {
          expect(problems).toEqual([]);
          return;
        }
        // A known difference that starts to match fails, so the list stays true.
        expect(
          problems,
          `${scenario.name} matches now on ${target.id}: take it off the known list (${known.reason})`,
        ).not.toEqual([]);
      },
    );
  },
);
