/**
 * The Redstone showroom's contraptions play in the signal engine from their real lowered files
 * (plan brief B905): each example is built for the namespace `showcase` and lowered with the
 * built-in plugins as a showcase clip is (`showcase/example-files.ts`), its structure file is read
 * back with the structures plugin's NBT reader, placed on a floor in a `@msm/sim` area and
 * settled as the game settles a placed build, and its steps are played from tick 0 after
 * `REDSTONE_SETTLE_TICKS` ticks. On both targets every expectation holds, and where the B900
 * spike recorded a trace (`packages/sim/test/fixtures/redstone-spike-cases.json`, and for B1081's
 * contraptions the B1076 spike's `cases-contraptions.json` and `traces-contraptions.json`) the area's
 * blocks match it at the end of every tick (RL5: not the order inside a tick). The start button's
 * command block runs the function its example brings in Try it's own area.
 */

import { readFileSync } from 'node:fs';
import {
  createEmptyProject,
  ElementKindRegistry,
  lowerProjectAsync,
  registerPlugin,
} from '@msm/core';
import type {
  ExampleProject,
  JsonObject,
  RedstoneFacts,
  ShowroomPos,
  ShowroomStep,
  Target,
} from '@msm/plugin-api';
import {
  type ContraptionSource,
  REDSTONE_CONTRAPTIONS,
  REDSTONE_FLOOR,
  REDSTONE_SETTLE_TICKS,
} from '@msm/plugin-library';
import {
  readNbt,
  type StructureTemplateData,
  structureTemplateFromNbt,
} from '@msm/plugin-structures';
import {
  type BlockPos,
  type BlockState,
  createRedstoneEngine,
  LocalWorldSource,
  PLAYER,
  parseSnbt,
  parseTraceState,
  type RedstoneEngine,
  type RedstoneEntity,
  SimWorld,
  traceState,
} from '@msm/sim';
import { describe, expect, it } from 'vitest';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import { bundlePreviewProject } from '../../src/renderer/src/preview/bundle-source';
import { targetsWith } from '../helpers/target-with';

/** The targets with redstone facts, which the signal engine runs on (ADR 0158 D9: none on an older one). */
const TARGETS: readonly Target[] = targetsWith((target) => target.redstone).map(
  (bundle) => bundle.target,
);
const MARGIN = 4;

let registry: ElementKindRegistry | null = null;
function theRegistry(): ElementKindRegistry {
  if (registry === null) {
    registry = new ElementKindRegistry();
    for (const plugin of builtInPlugins) registerPlugin(registry, plugin);
  }
  return registry;
}

/** A spike's case with both targets' traces (B900's from B902's fixture, B1076's contraptions). */
interface SpikeCase {
  readonly name: string;
  readonly build: readonly (readonly [readonly [number, number, number], string])[];
  readonly targets: Readonly<
    Record<
      string,
      {
        readonly trace: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
        readonly end: number;
      }
    >
  >;
}
/** B900's cases (B902's fixture), with both targets' traces. */
const B900_CASES: readonly SpikeCase[] = (
  JSON.parse(
    readFileSync(
      new URL('../../../packages/sim/test/fixtures/redstone-spike-cases.json', import.meta.url),
      'utf8',
    ),
  ) as { cases: SpikeCase[] }
).cases;

/**
 * The B1076 spike's contraption cases (R32: B1081's contraptions), with both targets' traces from
 * `traces-contraptions.json` (keyed `mc-26.3` and `mc-26.4` there, `26.3` and `26.4` here).
 */
function b1076Cases(): SpikeCase[] {
  const base = new URL('../../../docs/reference/spikes/b1076/results/', import.meta.url);
  const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, base), 'utf8'));
  type Traces = { targets: Record<string, Record<string, SpikeCase['targets'][string]>> };
  const traces = new Map<string, Record<string, SpikeCase['targets'][string]>>();
  for (const version of ['26.3', '26.4']) {
    const file = read(`mc-${version}/traces-contraptions.json`) as Traces;
    traces.set(version, file.targets[`mc-${version}`] ?? {});
  }
  const cases = (read('mc-26.3/cases-contraptions.json') as { cases: SpikeCase[] }).cases;
  return cases.map((one) => ({
    name: one.name,
    build: one.build,
    targets: Object.fromEntries(
      [...traces].flatMap(([version, byCase]) => {
        const trace = byCase[one.name];
        return trace === undefined ? [] : [[version, trace]];
      }),
    ),
  }));
}

const SPIKE: ReadonlyMap<string, SpikeCase> = new Map(
  [...B900_CASES, ...b1076Cases()].map((one) => [one.name, one]),
);

/**
 * The lowered template of an example, read back from its `.nbt` file: built for the namespace
 * `showcase` and lowered in memory with the built-in plugins, as a showcase clip is
 * (`showcase/example-files.ts`, which this node test cannot import).
 */
async function loweredTemplate(
  example: ExampleProject,
  target: Target,
): Promise<{ template: StructureTemplateData; files: Map<string, string | Uint8Array> }> {
  const bundle = await example.build({
    namespace: 'showcase',
    projectName: 'showcase',
    target,
    values: {},
  });
  const project = bundlePreviewProject(createEmptyProject('showcase'), bundle);
  const lowered = await lowerProjectAsync(project, theRegistry(), target, {
    plugins: [...builtInPlugins],
  });
  expect(lowered.problems, example.id).toEqual([]);
  const files = new Map<string, string | Uint8Array>();
  for (const file of lowered.files) {
    files.set(
      file.path,
      typeof file.contents === 'string' || file.contents instanceof Uint8Array
        ? file.contents
        : JSON.stringify(file.contents),
    );
  }
  const name = example.id.replace(/^redstone_/, '');
  const path = [...files.keys()].find((one) => one.endsWith(`/redstone/${name}.nbt`));
  expect(path, example.id).toMatch(/^data\/showcase\/structures?\//);
  const bytes = files.get(path as string);
  if (!(bytes instanceof Uint8Array)) throw new Error(`${example.id}: no structure file`);
  const { data } = structureTemplateFromNbt(readNbt(bytes).root);
  return { template: data, files };
}

/** An item's stack size, for the comparator's fill rule (the contraptions hold these). */
const maxStackOf = (item: string): number => (/_sword$/.test(item) ? 1 : 64);

/** A block state string of the template as the area holds it; `null` for air. */
function stateOf(text: string): BlockState | null {
  const parsed = parseTraceState(text.replace(/^minecraft:/, ''));
  if (parsed === null || parsed.name === 'minecraft:air') return null;
  return parsed;
}

interface Run {
  readonly world: SimWorld;
  readonly engine: RedstoneEngine;
  /** Template position to area position. */
  readonly at: (pos: ShowroomPos) => BlockPos;
}

/**
 * Plays a contraption: places its template at `buildTick` (block by block in the template's
 * order, or with the blocks at `first` first and in that order, then settled once), then its
 * steps from tick 0 to `end`, calling `check` at the end of every tick.
 */
function play(
  template: StructureTemplateData,
  steps: readonly ShowroomStep[],
  facts: RedstoneFacts,
  buildTick: number,
  end: number,
  check: (tick: number, run: Run) => void,
  first: readonly ShowroomPos[] = [],
): Run {
  const [sx, sy, sz] = template.size;
  const world = new SimWorld(sx + 2 * MARGIN, sy + 4, sz + 2 * MARGIN);
  const at = (pos: ShowroomPos): BlockPos => ({
    x: pos[0] + MARGIN,
    y: pos[1],
    z: pos[2] + MARGIN,
  });
  for (let x = 0; x < world.sizeX; x++) {
    for (let z = 0; z < world.sizeZ; z++) world.set({ x, y: 0, z }, stateOf(REDSTONE_FLOOR));
  }
  const entities: RedstoneEntity[] = [];
  let player: RedstoneEntity | undefined;
  let dayTime = 1000;
  const engine = createRedstoneEngine({
    facts,
    world,
    startTick: buildTick,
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
  });
  const run: Run = { world, engine, at };
  // The steps by tick.
  const byTick = new Map<number, ShowroomStep[]>();
  let now = 0;
  for (const step of steps) {
    if (step.do === 'wait') {
      now += step.ticks;
      continue;
    }
    byTick.set(now, [...(byTick.get(now) ?? []), step]);
  }
  const act = (step: ShowroomStep): void => {
    switch (step.do) {
      case 'use':
        expect(engine.use(at(step.pos), PLAYER), `use ${step.pos.join(',')}`).toBe(true);
        break;
      case 'step_on': {
        const p = at(step.pos);
        if (player !== undefined) entities.splice(entities.indexOf(player), 1);
        player = {
          kind: 'player',
          box: [p.x + 0.2, p.y, p.z + 0.2, p.x + 0.8, p.y + 1.8, p.z + 0.8],
        };
        entities.push(player);
        break;
      }
      case 'step_off':
        if (player !== undefined) entities.splice(entities.indexOf(player), 1);
        player = undefined;
        break;
      case 'set_time':
        dayTime = step.time;
        break;
      default:
        break;
    }
  };
  for (let tick = buildTick; tick <= end; tick++) {
    for (const phase of facts.phases) {
      engine.tick(phase);
      if (phase !== 'player_actions') continue;
      if (tick === buildTick) {
        const placed: BlockPos[] = [];
        const rank = (block: readonly number[]): number => {
          const found = first.findIndex(
            (pos) => pos[0] === block[0] && pos[1] === block[1] && pos[2] === block[2],
          );
          return found < 0 ? first.length : found;
        };
        const blocks = [...template.blocks].sort((a, b) => rank(a) - rank(b));
        for (const [x, y, z, index] of blocks) {
          const pos = at([x, y, z]);
          const state = stateOf(template.palette[index] as string);
          const before = world.get(pos);
          if (world.set(pos, state)) {
            engine.onBlockChanged(pos, before ?? undefined, state ?? undefined);
          }
          if (state !== null) placed.push(pos);
        }
        for (const entity of template.block_entities ?? []) {
          const pos = at(entity.pos);
          world.setBlockEntity(pos, parseSnbt(entity.nbt) as JsonObject);
          const state = world.get(pos);
          if (state !== null) engine.onBlockChanged(pos, state, state);
        }
        engine.settle?.(placed);
      }
      for (const step of byTick.get(tick) ?? []) act(step);
    }
    check(tick, run);
  }
  return run;
}

/** The spike's game trace as the area's state at the end of each tick, compared block by block. */
function compareTrace(
  spike: SpikeCase,
  targetVersion: string,
  source: ContraptionSource,
  template: StructureTemplateData,
  steps: readonly ShowroomStep[],
  facts: RedstoneFacts,
): string[] {
  const game = spike.targets[targetVersion];
  if (game === undefined) throw new Error(`${spike.name}: no trace for ${targetVersion}`);
  const ticks = Object.keys(game.trace)
    .map(Number)
    .sort((a, b) => a - b);
  const toTemplate = (key: string): ShowroomPos => {
    const [x, y, z] = key.split(',').map(Number) as [number, number, number];
    return [x + source.offset[0], y + source.offset[1], z + source.offset[2]];
  };
  const only =
    source.compareOnly === undefined
      ? undefined
      : new Set(source.compareOnly.map((pos) => pos.join(',')));
  const gameNow = new Map<string, string>();
  const touched = new Set<string>();
  const mismatches: string[] = [];
  let compared = 0;
  let index = 0;
  // Placed in the spike's build order: the order hoppers move items in follows it (the item
  // sorter's phase), as the game's block entities tick in the order they were placed.
  const first = spike.build.map(([pos]) => toTemplate(pos.join(',')));
  play(
    template,
    steps,
    facts,
    source.buildTick,
    game.end,
    (tick, run) => {
      while (index < ticks.length && (ticks[index] as number) <= tick) {
        for (const [key, value] of Object.entries(game.trace[String(ticks[index])] ?? {})) {
          if (typeof value !== 'string' || !/^-?\d+,-?\d+,-?\d+$/.test(key)) continue;
          const pos = toTemplate(key).join(',');
          gameNow.set(pos, value);
          touched.add(pos);
        }
        index += 1;
      }
      for (const entry of run.engine.trace()) {
        if (entry.tick !== tick) continue;
        const pos = entry.pos;
        touched.add([pos.x - MARGIN, pos.y, pos.z - MARGIN].join(','));
      }
      if (mismatches.length > 0) return;
      for (const key of touched) {
        if (only !== undefined && !only.has(key)) continue;
        const pos = key.split(',').map(Number) as [number, number, number];
        const engineState = traceState(run.world.get(run.at(pos)));
        const gameState = gameNow.get(key) ?? (pos[1] === 0 ? 'floor' : 'air');
        if (gameState === 'floor') continue;
        compared += 1;
        if (engineState !== gameState) {
          mismatches.push(`tick ${tick} at ${key}: game ${gameState}, preview ${engineState}`);
        }
      }
    },
    first,
  );
  if (compared === 0) mismatches.push('nothing was compared');
  return mismatches;
}

describe("the Redstone showroom's contraptions play in the signal engine (B905)", () => {
  it.each(REDSTONE_CONTRAPTIONS.map((one) => [one.example.id, one] as const))(
    '%s plays its steps to its expectations, and the spike’s trace tick for tick, on both targets',
    async (_id, contraption) => {
      const { example, source } = contraption;
      const entry = example.showroom;
      if (entry === undefined) throw new Error(example.id);
      for (const target of TARGETS) {
        const facts = target.redstone as RedstoneFacts;
        const { template } = await loweredTemplate(example, target);
        // Every expectation, after the host's settling ticks.
        const expectations = entry.expect ?? [];
        const last = Math.max(0, ...expectations.map((one) => one.tick));
        const failed: string[] = [];
        play(template, entry.steps, facts, -REDSTONE_SETTLE_TICKS, last, (tick, run) => {
          for (const one of expectations) {
            if (one.tick !== tick) continue;
            const state = run.world.get(run.at(one.pos));
            for (const [key, value] of Object.entries(one.state)) {
              if (state?.properties[key] !== value) {
                failed.push(
                  `tick ${tick} at ${one.pos.join(',')}: ${key} should be ${value}, is ${state?.properties[key]}`,
                );
              }
            }
          }
        });
        expect(failed, `${example.id} on ${target.mcVersion}`).toEqual([]);
        // The spike's trace, tick for tick (blocks only, RL1), unless the source says why not.
        if (source.notCompared !== undefined) continue;
        const spike = SPIKE.get(source.spikeCase);
        if (spike === undefined) throw new Error(source.spikeCase);
        const version = target.mcVersion.startsWith('26.4') ? '26.4' : '26.3';
        expect(
          compareTrace(spike, version, source, template, entry.steps, facts),
          `${example.id} on ${target.mcVersion}`,
        ).toEqual([]);
      }
    },
    60_000,
  );

  it("runs the start button's function in Try it's area when the button is pressed", async () => {
    const contraption = REDSTONE_CONTRAPTIONS.find(
      (one) => one.example.id === 'redstone_start_button',
    );
    if (contraption === undefined) throw new Error('no start button');
    for (const target of TARGETS) {
      const { template, files } = await loweredTemplate(contraption.example, target);
      expect(files.has('data/showcase/function/redstone/start_round.mcfunction')).toBe(true);
      const area = new LocalWorldSource({ files, target, seed: 3 });
      const corner = { x: 10, y: 0, z: 10 };
      const at = (pos: readonly number[]): BlockPos => ({
        x: corner.x + (pos[0] as number),
        y: corner.y + (pos[1] as number),
        z: corner.z + (pos[2] as number),
      });
      for (const [x, y, z, index] of template.blocks) {
        const state = stateOf(template.palette[index] as string);
        if (state !== null) area.world.set(at([x, y, z]), state);
      }
      for (const entity of template.block_entities ?? []) {
        area.world.setBlockEntity(at(entity.pos), parseSnbt(entity.nbt) as JsonObject);
      }
      area.tick();
      const button = contraption.example.showroom?.steps[0];
      if (button?.do !== 'use') throw new Error('the first step presses the button');
      area.act({ type: 'use', pos: at(button.pos), face: 'up', hit: { x: 0.5, y: 0.1, z: 0.5 } });
      for (let i = 0; i < 3; i++) area.tick();
      expect(
        area.lines.some((line) => line.text.includes('The round starts!')),
        target.mcVersion,
      ).toBe(true);
    }
  });
});
