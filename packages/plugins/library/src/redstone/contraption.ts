/**
 * One contraption of the Redstone showroom as a library example (ADR 0138; plan brief B905): a
 * `minecraft:structure_template` of vanilla blocks on a smooth stone floor, built from the B900
 * spike's block list (`docs/reference/spikes/b900/results/builds/`) with every block's states
 * written out as the game placed them, plus its `showroom` entry (plugin API 1.35.0).
 *
 * The template's layout: `y = 0` is the floor (the spike's grass, a block that carries a
 * signal like stone), with the few parts the spike set into the ground (a lamp under dust, a gold
 * block under a note block); everything above it inside the box is the build or air, so a piston
 * has room to move and **Put it in a building** clears the space it needs. Containers start
 * filled and a command block runs a function the example brings (`block_entities`).
 *
 * Every state is the state a block is placed in (a lamp unlit, a piston drawn in, dust at 0):
 * the host settles the build the way the game does after placing it (R7, RL13: observers fire
 * once) and runs {@link REDSTONE_SETTLE_TICKS} ticks before the first step, as the spike did.
 *
 * @packageDocumentation
 */

import type {
  BundleContext,
  ContentBundle,
  ContentBundleElement,
  ExampleProject,
  Json,
  ShowroomEntry,
  ShowroomExpectation,
  ShowroomGroupName,
  ShowroomPart,
  ShowroomPos,
  ShowroomStep,
} from '@msm/plugin-api';
import { eagerContraptionBlocks } from '#contraption-blocks';
import { element, KINDS, rl } from '../content/bundle';
import { BoxBuilder, type Pos } from '../content/structures';
import { defineExample } from '../examples/define';
import { REDSTONE_CONTRAPTION_KEYWORDS } from '../search/keywords';

/** The gallery category of every contraption. */
export const REDSTONE_CATEGORY = 'Redstone';

/** The block of every contraption's floor (a full block that carries a signal, as grass does). */
export const REDSTONE_FLOOR = 'minecraft:smooth_stone';

/**
 * How many ticks a host runs a contraption from placing it to its first step (tick 0): the
 * spike placed each build 20 ticks before its first step, and the expectations count from there.
 */
export const REDSTONE_SETTLE_TICKS = 20;

/** A block of a contraption: `[x, y, z, state]` in template coordinates. */
export type ContraptionBlock = readonly [x: number, y: number, z: number, state: string];

/** A container that starts filled: its items as `[item id, count]` by slot from 0. */
export interface ContraptionContainer {
  readonly pos: ShowroomPos;
  /** The block entity id (`minecraft:chest`, `minecraft:hopper`, ...). */
  readonly id: string;
  readonly items: readonly (readonly [item: string, count: number, slot: number])[];
}

/** Where a contraption came from in the B900 spike, for the parity checks (B905, B909). */
export interface ContraptionSource {
  /** The spike's case and build (`results/builds/<case>.json`, `results/traces/<case>.json`). */
  readonly spikeCase: string;
  /** Added to a spike position to give the template position. */
  readonly offset: ShowroomPos;
  /** The tick the spike placed the build at (its first step is tick 0). */
  readonly buildTick: number;
  /**
   * The template positions the spike's trace is compared at, when only some of them are (the
   * tripwire's hooks and dispenser, RL4); every position when absent.
   */
  readonly compareOnly?: readonly ShowroomPos[];
  /** Why the trace is not compared tick for tick, when it is not (the daylight lamp, RL2). */
  readonly notCompared?: string;
}

/** What one contraption is made of. */
export interface ContraptionInput {
  /** The contraption's name: the example id is `redstone_<name>`, its template `redstone/<name>`. */
  readonly name: string;
  readonly title: string;
  readonly group: ShowroomGroupName;
  /** How it works, in one to three plain sentences (the card's line and the description). */
  readonly sentence: string;
  /** The template's size. */
  readonly size: Pos;
  readonly containers?: readonly ContraptionContainer[];
  /** A command block's command, given the namespace; the example brings what it runs. */
  readonly commandBlock?: {
    readonly pos: ShowroomPos;
    readonly command: (namespace: string) => string;
  };
  /** More elements the contraption brings (the start button's function). */
  readonly extra?: (context: BundleContext) => ContentBundleElement[];
  readonly parts: readonly ShowroomPart[];
  readonly steps: readonly ShowroomStep[];
  readonly expect: readonly ShowroomExpectation[];
  readonly source: ContraptionSource;
}

/** A contraption: its example and where it came from. */
export interface Contraption {
  readonly example: ExampleProject;
  readonly source: ContraptionSource;
}

/** Quotes a string for SNBT. */
function snbtString(text: string): string {
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** The block entity of a filled container, as SNBT. */
function containerSnbt(container: ContraptionContainer): string {
  const items = container.items
    .map(([item, count, slot]) => `{Slot:${slot}b,count:${count},id:${snbtString(item)}}`)
    .join(',');
  return `{Items:[${items}],id:${snbtString(container.id)}}`;
}

/**
 * The block entity of a command block that needs redstone, from the target's
 * `command_block_entity` fragment (K29); `undefined` when the target has no command facts.
 */
function commandBlockSnbt(command: string, context: BundleContext): string | undefined {
  const fragment = context.target.commands?.fragments?.command_block_entity;
  if (fragment === undefined) return undefined;
  return fragment.replace('<command_string>', snbtString(command)).replace('<auto>', '0b');
}

/**
 * Every contraption's block list by name (`blocks/`), once loaded: in the browser the lists are
 * imported only when a contraption is first built, so they stay out of the app's first paint;
 * elsewhere (`#contraption-blocks`, as `#blockloom-core` does for the art) they are there from
 * the start and every build answers at once (B1081).
 */
let loadedBlocks: Readonly<Record<string, readonly ContraptionBlock[]>> | null =
  eagerContraptionBlocks;
let loadingBlocks: Promise<void> | null = null;

/** Loads the block lists (once). */
function loadBlocks(): Promise<void> {
  loadingBlocks ??= import('./blocks/index').then((module) => {
    loadedBlocks = module.CONTRAPTION_BLOCKS;
  });
  return loadingBlocks;
}

/** A contraption's block list; it must be loaded, but for the definition's probe. */
function blocksOf(name: string, probe: boolean): readonly ContraptionBlock[] {
  if (loadedBlocks === null) {
    if (probe) return [];
    throw new Error(`The block list of the contraption ${name} is not loaded.`);
  }
  const blocks = loadedBlocks[name];
  if (blocks === undefined) throw new Error(`The contraption ${name} has no block list.`);
  return blocks;
}

/** The template's element data. */
function templateData(
  input: ContraptionInput,
  blocks: readonly ContraptionBlock[],
  context: BundleContext,
): Json {
  const [sx, sy, sz] = input.size;
  const builder = new BoxBuilder([sx, sy, sz]);
  builder.fill([0, 0, 0], [sx - 1, 0, sz - 1], REDSTONE_FLOOR);
  if (sy > 1) builder.fill([0, 1, 0], [sx - 1, sy - 1, sz - 1], 'minecraft:air');
  for (const [x, y, z, state] of blocks) builder.set([x, y, z], state);
  const data = builder.build() as { [key: string]: Json };
  const entities: { pos: Json; nbt: string }[] = (input.containers ?? []).map((container) => ({
    pos: [...container.pos],
    nbt: containerSnbt(container),
  }));
  if (input.commandBlock !== undefined) {
    const nbt = commandBlockSnbt(input.commandBlock.command(context.namespace), context);
    if (nbt !== undefined) entities.push({ pos: [...input.commandBlock.pos], nbt });
  }
  if (entities.length > 0) {
    const order = (pos: Json): number[] => pos as number[];
    entities.sort((a, b) => {
      const [ax, ay, az] = order(a.pos);
      const [bx, by, bz] = order(b.pos);
      return (ay ?? 0) - (by ?? 0) || (az ?? 0) - (bz ?? 0) || (ax ?? 0) - (bx ?? 0);
    });
    data.block_entities = entities;
  }
  return data;
}

/**
 * Builds one contraption's example (id `redstone_<name>`, category Redstone). Its block list is in
 * `blocks/` under the contraption's name, loaded by the example's `build()` on first use; the
 * definition's own probe (which only reads the kinds) builds without it.
 */
export function defineContraption(input: ContraptionInput): Contraption {
  const words = REDSTONE_CONTRAPTION_KEYWORDS[input.name] ?? [];
  let probe = true;
  const defined = defineExample({
    id: `redstone_${input.name}`,
    title: input.title,
    description: input.sentence,
    kind: KINDS.structureTemplate,
    category: REDSTONE_CATEGORY,
    tags: ['redstone', 'contraption', ...words],
    build: (context): ContentBundle => {
      const id = rl(context.namespace, `redstone/${input.name}`);
      return {
        elements: [
          element(
            id,
            KINDS.structureTemplate,
            templateData(input, blocksOf(input.name, probe), context),
            `${input.title}, a contraption of the Redstone showroom built from vanilla blocks on a smooth stone floor: ${input.sentence} Place it with /place template ${id} ~ ~ ~ and use its levers, buttons and plates; in Try it it runs in the preview.`,
          ),
          ...(input.extra?.(context) ?? []),
        ],
        assets: [],
      };
    },
  });
  probe = false;
  const example: ExampleProject = {
    ...defined,
    // At once when the lists are loaded (as `withArt` does for the art), else after loading them.
    build: (context) =>
      loadedBlocks !== null
        ? defined.build(context)
        : loadBlocks().then(() => defined.build(context)),
  };
  const showroom: ShowroomEntry = {
    group: input.group,
    sentence: input.sentence,
    parts: input.parts.map((part) => Object.freeze({ ...part, pos: [...part.pos] as const })),
    steps: input.steps.map((step) => Object.freeze({ ...step })),
    expect: input.expect.map((one) =>
      Object.freeze({ ...one, pos: [...one.pos] as const, state: { ...one.state } }),
    ),
  };
  return Object.freeze({
    example: Object.freeze({ ...example, showroom: Object.freeze(showroom) }),
    source: Object.freeze({ ...input.source }),
  });
}
