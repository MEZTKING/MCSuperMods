/**
 * Command blocks inside a structure template (B743; ADR 0132, the B740 spike's K29): reading each
 * command block of a template with its kind, facing, `conditional`, command and `auto`; writing
 * them back the way the game reads them; the chains they make; a new chain from a list of
 * commands; the `/give` line of a filled command block.
 *
 * What K29 measured on both targets, and this module writes:
 *
 * - the block entity's `id` is `minecraft:command_block` for **all three** blocks (impulse, chain,
 *   repeating), with `Command` (no leading `/`) and `auto` (`1b` always active, `0b` needs
 *   redstone), filled through the target's `command_block_entity` fragment;
 * - `facing` and `conditional` are block states of the block, never block entity fields;
 * - the runtime fields (`LastExecution`, `SuccessCount`, `conditionMet`, `powered`) are never
 *   written, and are dropped when a structure saved by the game is read
 *   (`nbt/command-block-runtime.ts`);
 * - a chain runs block by block in the direction each block faces; a conditional block reads the
 *   block **behind** it, opposite its own facing, whatever block reached it.
 *
 * Pure: no app, no session. The app loads it on demand through the subpath
 * `@msm/plugin-structures/command-blocks`, so it stays out of the app's first paint; the plugin's
 * own validator loads it lazily too.
 *
 * @packageDocumentation
 */
import type { Json, TargetFacts } from '@msm/plugin-api';
import { parseSnbt, printSnbt } from './nbt/binary';
import { type BlockState, parseBlockState, printBlockState } from './nbt/block-state';
import {
  COMMAND_BLOCK_ENTITY_ID,
  COMMAND_BLOCK_RUNTIME_FIELDS,
  isCommandBlock,
  stripCommandBlockRuntime,
  withoutCommandBlockRuntime,
} from './nbt/command-block-runtime';
import type { BlockEntityData, StructureTemplateData, Vec3i } from './nbt/structure-template';

export type { StructureTemplateData, Vec3i };

export {
  COMMAND_BLOCK_ENTITY_ID,
  COMMAND_BLOCK_RUNTIME_FIELDS,
  isCommandBlock,
  stripCommandBlockRuntime,
  withoutCommandBlockRuntime,
};

/** The three kinds of command block. */
export const COMMAND_BLOCK_KINDS = Object.freeze(['impulse', 'chain', 'repeating'] as const);

/** A kind of command block: runs once, runs after the block before it, or runs every tick. */
export type CommandBlockKind = (typeof COMMAND_BLOCK_KINDS)[number];

/** The block of each kind. */
export const COMMAND_BLOCK_IDS: Readonly<Record<CommandBlockKind, string>> = Object.freeze({
  impulse: 'minecraft:command_block',
  chain: 'minecraft:chain_command_block',
  repeating: 'minecraft:repeating_command_block',
});

/** The six ways a command block can face. */
export const COMMAND_BLOCK_FACINGS = Object.freeze([
  'north',
  'east',
  'south',
  'west',
  'up',
  'down',
] as const);

/** Where a command block faces: the next block of its chain is in front of it. */
export type CommandBlockFacing = (typeof COMMAND_BLOCK_FACINGS)[number];

/** One block towards each facing. */
const STEP: Readonly<Record<CommandBlockFacing, Vec3i>> = Object.freeze({
  north: [0, 0, -1],
  south: [0, 0, 1],
  east: [1, 0, 0],
  west: [-1, 0, 0],
  up: [0, 1, 0],
  down: [0, -1, 0],
});

/** The kind and its words, for the Studios: what each kind does, in plain words. */
export const COMMAND_BLOCK_KIND_WORDS: Readonly<Record<CommandBlockKind, string>> = Object.freeze({
  impulse: 'Runs once',
  chain: 'Runs after the block before it',
  repeating: 'Runs every tick',
});

/** Thrown when a command block cannot be written for a target. */
export class CommandBlockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CommandBlockError';
  }
}

/** One command block of a template. */
export interface CommandBlock {
  /** Its index in `blocks`. */
  readonly block: number;
  /** Its index in `block_entities`, or `-1` when it has none (it then has no command). */
  readonly entity: number;
  readonly pos: Vec3i;
  readonly kind: CommandBlockKind;
  readonly facing: CommandBlockFacing;
  /** Runs only if the block behind it succeeded. */
  readonly conditional: boolean;
  /** The command, without a leading `/`; `''` when none. */
  readonly command: string;
  /** Always on (`true`) or needs redstone (`false`). */
  readonly auto: boolean;
  /** Why its block entity cannot be read, or `null`. */
  readonly error: string | null;
}

type Obj = Record<string, unknown>;

const isObj = (value: unknown): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const posKey = (pos: readonly number[]): string => `${pos[0]},${pos[1]},${pos[2]}`;

/** The kind of a command block id (with or without its namespace), or `undefined`. */
export function commandBlockKindOf(block: string): CommandBlockKind | undefined {
  const name = block.includes(':') ? block : `minecraft:${block}`;
  return COMMAND_BLOCK_KINDS.find((kind) => COMMAND_BLOCK_IDS[kind] === name);
}

const facingOf = (value: string | undefined): CommandBlockFacing =>
  (COMMAND_BLOCK_FACINGS as readonly string[]).includes(value ?? '')
    ? (value as CommandBlockFacing)
    : 'north';

/** The data as a template, or `null` when it is not one. */
function templateOf(data: Json | StructureTemplateData): StructureTemplateData | null {
  if (!isObj(data)) return null;
  const { size, palette, blocks } = data as Obj;
  if (!Array.isArray(size) || !Array.isArray(palette) || !Array.isArray(blocks)) return null;
  return data as unknown as StructureTemplateData;
}

/** A block entity's command and `auto`, read from its SNBT. */
export function readCommandBlockEntity(snbt: string): { command: string; auto: boolean } {
  const nbt = parseSnbt(snbt);
  const command = nbt.hasString('Command') ? nbt.getString('Command') : '';
  const auto = nbt.hasNumber('auto') ? nbt.getNumber('auto') !== 0 : false;
  return { command, auto };
}

/**
 * The command blocks of a template, in its block order (y, then z, then x as saved).
 *
 * @param data - A structure template's data; anything else has none.
 */
export function commandBlocksOf(data: Json | StructureTemplateData): CommandBlock[] {
  const template = templateOf(data);
  if (template === null) return [];
  const entities = new Map<string, number>();
  (template.block_entities ?? []).forEach((entity, index) => {
    if (isObj(entity) && Array.isArray(entity.pos)) entities.set(posKey(entity.pos), index);
  });
  const out: CommandBlock[] = [];
  template.blocks.forEach((tuple, block) => {
    if (!Array.isArray(tuple)) return;
    const entry = template.palette[tuple[3]];
    if (typeof entry !== 'string' || !isCommandBlock(entry)) return;
    let state: BlockState;
    try {
      state = parseBlockState(entry);
    } catch {
      return;
    }
    const kind = commandBlockKindOf(state.name);
    if (kind === undefined) return;
    const pos: Vec3i = [tuple[0], tuple[1], tuple[2]];
    const entity = entities.get(posKey(pos)) ?? -1;
    let command = '';
    let auto = false;
    let error: string | null = null;
    if (entity >= 0) {
      const raw = template.block_entities?.[entity];
      try {
        ({ command, auto } = readCommandBlockEntity(typeof raw?.nbt === 'string' ? raw.nbt : '{}'));
      } catch (caught) {
        error = caught instanceof Error ? caught.message : String(caught);
      }
    }
    out.push({
      block,
      entity,
      pos,
      kind,
      facing: facingOf(state.properties.facing),
      conditional: state.properties.conditional === 'true',
      command,
      auto,
      error,
    });
  });
  return out;
}

/** The position one block towards `facing` from `pos`. */
export function stepTowards(pos: readonly number[], facing: CommandBlockFacing): Vec3i {
  const step = STEP[facing];
  return [(pos[0] ?? 0) + step[0], (pos[1] ?? 0) + step[1], (pos[2] ?? 0) + step[2]];
}

/** The position behind a block (opposite its facing): what a conditional block reads (K29). */
export function behindOf(block: Pick<CommandBlock, 'pos' | 'facing'>): Vec3i {
  const step = STEP[block.facing];
  return [block.pos[0] - step[0], block.pos[1] - step[1], block.pos[2] - step[2]];
}

/** The command block behind `block`, or `undefined` when there is none. */
export function commandBlockBehind(
  blocks: readonly CommandBlock[],
  block: Pick<CommandBlock, 'pos' | 'facing'>,
): CommandBlock | undefined {
  const key = posKey(behindOf(block));
  return blocks.find((other) => posKey(other.pos) === key);
}

/** One chain: the blocks in the order they run. */
export interface CommandChain {
  /** The blocks in running order: the first is the one that starts it. */
  readonly blocks: readonly CommandBlock[];
  /**
   * Whether it starts on its own: its first block runs once (with redstone or always on) or every
   * tick. A chain of chain blocks only that no block leads into never runs.
   */
  readonly starts: boolean;
}

/**
 * The chains of a template's command blocks (K29): from each impulse or repeating block, the
 * chain blocks in front of it, one after another along each block's facing, until the block in
 * front is not a chain block or was already reached. Chain blocks no chain reaches make chains
 * of their own that never start. Every command block is in exactly one chain.
 */
export function commandChainsOf(blocks: readonly CommandBlock[]): CommandChain[] {
  const at = new Map(blocks.map((block) => [posKey(block.pos), block]));
  const used = new Set<CommandBlock>();
  const follow = (first: CommandBlock): CommandBlock[] => {
    const run: CommandBlock[] = [first];
    used.add(first);
    let current = first;
    for (;;) {
      const next = at.get(posKey(stepTowards(current.pos, current.facing)));
      if (next === undefined || next.kind !== 'chain' || used.has(next)) return run;
      used.add(next);
      run.push(next);
      current = next;
    }
  };
  const chains: CommandChain[] = [];
  for (const block of blocks) {
    if (block.kind !== 'chain' && !used.has(block)) {
      chains.push({ blocks: follow(block), starts: true });
    }
  }
  // Chain blocks nothing reaches: start from one that no other leftover points into.
  const leftover = () => blocks.filter((block) => !used.has(block));
  for (let rest = leftover(); rest.length > 0; rest = leftover()) {
    const pointedAt = new Set(rest.map((block) => posKey(stepTowards(block.pos, block.facing))));
    const first =
      rest.find((block) => !pointedAt.has(posKey(block.pos))) ?? (rest[0] as CommandBlock);
    chains.push({ blocks: follow(first), starts: false });
  }
  return chains;
}

/** A command without its leading `/` and outer spaces, as a command block keeps it. */
export function normaliseCommand(command: string): string {
  return command.trim().replace(/^\/+/, '');
}

/** Text as an SNBT string (double quoted, `\` and `"` escaped), as the game prints it. */
export function snbtString(text: string): string {
  return `"${text.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

/**
 * A command form or fragment filled with ready text: `<name>` and `[name]` replaced by
 * `values[name]` (the forms' own convention, `TargetFacts.commands.forms`).
 *
 * @throws {@link CommandBlockError} When a placeholder has no value.
 */
export function fillCommandForm(form: string, values: Readonly<Record<string, string>>): string {
  return form.replace(/[<[]([a-z0-9_]+)[>\]]/g, (_whole, name: string) => {
    const value = values[name];
    if (value === undefined) throw new CommandBlockError(`No value for <${name}>.`);
    return value;
  });
}

function fragment(
  facts: TargetFacts,
  name: 'command_block_entity' | 'command_block_item' | 'command_block_item_conditional',
): string {
  const text = facts.commands?.fragments?.[name];
  if (text === undefined) {
    throw new CommandBlockError(
      `Minecraft ${facts.mcVersion} has no command block facts in MSM, so its command blocks cannot be written.`,
    );
  }
  return text;
}

/**
 * The block entity of a command block (K29), from the target's `command_block_entity` fragment:
 * `id` `minecraft:command_block` for all three blocks, `Command` and `auto`. The other fields of
 * `kept` (a block entity already there: its custom name, its output setting) stay as they were;
 * its runtime fields are dropped.
 *
 * @param command - The command; a leading `/` is dropped.
 * @param auto - Always on (`true`) or needs redstone (`false`).
 * @param facts - The target's facts.
 * @param kept - The SNBT of the block entity it replaces, if any.
 * @returns The block entity as SNBT.
 */
export function commandBlockEntitySnbt(
  command: string,
  auto: boolean,
  facts: TargetFacts,
  kept?: string,
): string {
  const filled = parseSnbt(
    fillCommandForm(fragment(facts, 'command_block_entity'), {
      command_string: snbtString(normaliseCommand(command)),
      auto: auto ? '1b' : '0b',
    }),
  );
  if (kept === undefined) return printSnbt(filled);
  let before: ReturnType<typeof parseSnbt>;
  try {
    before = parseSnbt(kept);
  } catch {
    return printSnbt(filled);
  }
  stripCommandBlockRuntime(before, COMMAND_BLOCK_IDS.impulse);
  for (const key of before.keys()) {
    if (!filled.has(key))
      filled.set(key, before.get(key) as NonNullable<ReturnType<typeof before.get>>);
  }
  return printSnbt(filled);
}

/** What to change on one command block. */
export interface CommandBlockChange {
  readonly kind?: CommandBlockKind;
  readonly facing?: CommandBlockFacing;
  readonly conditional?: boolean;
  readonly command?: string;
  readonly auto?: boolean;
}

/** The palette entry of a command block: its block with `conditional` and `facing`. */
function stateFor(
  kind: CommandBlockKind,
  facing: CommandBlockFacing,
  conditional: boolean,
): string {
  return printBlockState({
    name: COMMAND_BLOCK_IDS[kind],
    properties: { conditional: conditional ? 'true' : 'false', facing },
  });
}

/** `data` with palette entries no block uses taken out, and the blocks' indexes moved down. */
function withoutUnusedPalette(data: StructureTemplateData): StructureTemplateData {
  const used = new Set(data.blocks.map((tuple) => tuple[3]));
  if (used.size === data.palette.length) return data;
  const moved = new Map<number, number>();
  const palette: string[] = [];
  data.palette.forEach((entry, index) => {
    if (!used.has(index)) return;
    moved.set(index, palette.length);
    palette.push(entry);
  });
  return {
    ...data,
    palette,
    blocks: data.blocks.map(([x, y, z, state]) => [x, y, z, moved.get(state) ?? state]),
  };
}

/**
 * `data` with the command block at `pos` changed (its block, its block state, its block entity),
 * a new value made, the old one never changed: one edit of the Studio, one undo step. The block
 * entity is written through {@link commandBlockEntitySnbt}; a palette entry left unused is
 * taken out.
 *
 * @throws {@link CommandBlockError} When there is no command block at `pos`, or the target has no
 *   command block facts.
 */
export function withCommandBlock(
  data: StructureTemplateData,
  pos: readonly number[],
  change: CommandBlockChange,
  facts: TargetFacts,
): StructureTemplateData {
  const blocks = commandBlocksOf(data);
  const found = blocks.find((block) => posKey(block.pos) === posKey(pos));
  if (found === undefined) {
    throw new CommandBlockError(`There is no command block at ${posKey(pos)}.`);
  }
  const kind = change.kind ?? found.kind;
  const facing = change.facing ?? found.facing;
  const conditional = change.conditional ?? found.conditional;
  const command = change.command ?? found.command;
  const auto = change.auto ?? found.auto;
  const state = stateFor(kind, facing, conditional);
  let palette = data.palette;
  let index = palette.indexOf(state);
  if (index < 0) {
    palette = [...palette, state];
    index = palette.length - 1;
  }
  const tuples = data.blocks.map((tuple, at) =>
    at === found.block
      ? ([tuple[0], tuple[1], tuple[2], index] as [number, number, number, number])
      : tuple,
  );
  const entities: BlockEntityData[] = [...(data.block_entities ?? [])];
  const kept = found.entity >= 0 ? entities[found.entity]?.nbt : undefined;
  const nbt = commandBlockEntitySnbt(command, auto, facts, found.error === null ? kept : undefined);
  const entity: BlockEntityData = { pos: [...found.pos], nbt };
  if (found.entity >= 0) entities[found.entity] = entity;
  else entities.push(entity);
  return withoutUnusedPalette({ ...data, palette, blocks: tuples, block_entities: entities });
}

// -----------------------------------------------------------------------------------------------
// How a chain starts (plan brief B908, ADR 0132 D14 draft, F9): a button, a lever, a pressure
// plate or a clock built from vanilla blocks beside the chain's first block, which then needs
// redstone. Every block is a vanilla block in the state the game places it in (as the Redstone
// showroom's contraptions are written, B905); the clocks are the showroom's two (the comparator
// and observer clocks) and the B900 spike's repeater loop (R17).

/** How a chain starts: always on, or from a part built beside its first block. */
export const CHAIN_STARTS = Object.freeze(['always', 'button', 'lever', 'plate', 'clock'] as const);

/** How a chain starts. */
export type ChainStart = (typeof CHAIN_STARTS)[number];

/** The clocks a chain can be started by (the B900 spike's R17). */
export const CHAIN_CLOCKS = Object.freeze(['comparator', 'observer', 'repeater_loop'] as const);

/** A clock a chain can be started by. */
export type ChainClock = (typeof CHAIN_CLOCKS)[number];

/** The words of each start, for the Studios. */
export const CHAIN_START_WORDS: Readonly<Record<ChainStart, string>> = Object.freeze({
  always: 'Always on',
  button: 'A button',
  lever: 'A lever',
  plate: 'A pressure plate',
  clock: 'A clock',
});

/** One sentence on each start: what is built and how it is used. */
export const CHAIN_START_SENTENCES: Readonly<Record<ChainStart, string>> = Object.freeze({
  always: 'The chain runs once as soon as it is placed, with nothing to press.',
  button: 'A stone button on top of the first block: each press runs the chain once.',
  lever: 'A lever on top of the first block: switching it on runs the chain once.',
  plate: 'A stone pressure plate on top of the first block: stepping on it runs the chain once.',
  clock: 'A clock of vanilla redstone beside the first block runs the chain again and again.',
});

/** The words of each clock, without its period. */
export const CHAIN_CLOCK_WORDS: Readonly<Record<ChainClock, string>> = Object.freeze({
  comparator: 'Comparator clock',
  observer: 'Observer clock',
  repeater_loop: 'Repeater loop',
});

/** One sentence on each clock: how it is switched. */
export const CHAIN_CLOCK_SENTENCES: Readonly<Record<ChainClock, string>> = Object.freeze({
  comparator: 'Switch its lever on to start it and off to stop it.',
  observer: 'Two observers watching each other: it runs from the moment it is placed.',
  repeater_loop: 'Switch its lever once to send a signal round the loop of four repeaters.',
});

/**
 * How many game ticks one turn of a clock takes, from the target's redstone timing (the B900
 * spike's R17: comparator 4, observer 6, repeater loop 16 on both targets): a comparator clock
 * switches every comparator delay, an observer clock pulses for `observerPulse` ticks and each
 * observer waits `observerDelay` before it sees the other, and the loop's four repeaters wait
 * their delay at 2 each. `undefined` when the target has no redstone facts.
 */
export function clockPeriodTicks(clock: ChainClock, facts: TargetFacts): number | undefined {
  const timing = facts.redstone?.timing;
  if (timing === undefined) return undefined;
  switch (clock) {
    case 'comparator':
      return 2 * timing.comparator;
    case 'observer':
      return 2 * timing.observerDelay + timing.observerPulse;
    case 'repeater_loop':
      return 4 * timing.repeater[2];
  }
}

/** "every 0.3 seconds": a period of game ticks in seconds (20 ticks a second). */
export function everyWords(ticks: number): string {
  const seconds = Math.round((ticks / 20) * 100) / 100;
  return `every ${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
}

/** What a start builds beside the chain: its blocks, where the chain's first block goes, what is used. */
export interface ChainStarter {
  /** Where the chain's first block goes; the chain runs east (+x) from there. */
  readonly first: Vec3i;
  /** The starter's own blocks (vanilla block states), in template positions. */
  readonly blocks: readonly (readonly [pos: Vec3i, state: string])[];
  /** The block the player uses (presses, switches, stands on), or `null` (the observer clock). */
  readonly use: Vec3i | null;
}

const FLOOR = 'minecraft:smooth_stone';
const dust = (sides: { north?: boolean; east?: boolean; south?: boolean; west?: boolean }) =>
  `minecraft:redstone_wire[east=${sides.east === true ? 'side' : 'none'},north=${sides.north === true ? 'side' : 'none'},power=0,south=${sides.south === true ? 'side' : 'none'},west=${sides.west === true ? 'side' : 'none'}]`;
const repeater = (facing: string) =>
  `minecraft:repeater[delay=2,facing=${facing},locked=false,powered=false]`;
const floorLever = 'minecraft:lever[face=floor,facing=north,powered=false]';

/**
 * The blocks a start builds (see {@link ChainStarter}); `always` builds none. The button, lever
 * and plate stand on top of the first block (which they power); the clocks stand on a smooth
 * stone floor with the first block set into it under the dust that switches off and on (the
 * comparator clock and the repeater loop), or behind the observer that flashes (the observer
 * clock), and the chain runs east from it under nothing that stays powered.
 */
export function chainStarter(start: ChainStart, clock: ChainClock = 'comparator'): ChainStarter {
  switch (start) {
    case 'always':
      return { first: [0, 0, 0], blocks: [], use: null };
    case 'button':
      return {
        first: [0, 0, 0],
        blocks: [[[0, 1, 0], 'minecraft:stone_button[face=floor,facing=north,powered=false]']],
        use: [0, 1, 0],
      };
    case 'lever':
      return { first: [0, 0, 0], blocks: [[[0, 1, 0], floorLever]], use: [0, 1, 0] };
    case 'plate':
      return {
        first: [0, 0, 0],
        blocks: [[[0, 1, 0], 'minecraft:stone_pressure_plate[powered=false]']],
        use: [0, 1, 0],
      };
    case 'clock':
      break;
  }
  if (clock === 'observer') {
    // The showroom's observer clock: each observer watches the other; the second one's back
    // flashes into the chain's first block.
    return {
      first: [2, 0, 0],
      blocks: [
        [[0, 0, 0], 'minecraft:observer[facing=east,powered=false]'],
        [[1, 0, 0], 'minecraft:observer[facing=west,powered=false]'],
      ],
      use: null,
    };
  }
  if (clock === 'repeater_loop') {
    // The spike's loop of four delay-2 repeaters (R17), started by an observer that flashes when
    // the lever beside it is switched (a 2-tick pulse the first repeater lengthens to 4); the
    // dust over the chain's first block carries the pulse once a turn.
    return {
      first: [2, 0, 2],
      blocks: [
        [[0, 0, 0], FLOOR],
        [[1, 0, 0], FLOOR],
        [[2, 0, 0], FLOOR],
        [[3, 0, 0], FLOOR],
        [[4, 0, 0], FLOOR],
        [[2, 0, 1], FLOOR],
        [[4, 0, 1], FLOOR],
        [[3, 0, 2], FLOOR],
        [[4, 0, 2], FLOOR],
        [[0, 1, 0], floorLever],
        [[1, 1, 0], 'minecraft:observer[facing=west,powered=false]'],
        [[2, 1, 0], dust({ east: true, south: true, west: true })],
        [[3, 1, 0], repeater('west')],
        [[4, 1, 0], dust({ south: true, west: true })],
        [[2, 1, 1], repeater('south')],
        [[4, 1, 1], repeater('north')],
        [[2, 1, 2], dust({ east: true, north: true })],
        [[3, 1, 2], repeater('east')],
        [[4, 1, 2], dust({ north: true, west: true })],
      ],
      use: [0, 1, 0],
    };
  }
  // The showroom's comparator clock, turned to face the other way: a comparator set to subtract
  // feeds its output back round to its side; the dust beside its side switches off and on, over
  // the chain's first block. The dust that never goes off stands on glass beside the first block,
  // so the glass (no conductor) does not power it.
  return {
    first: [1, 0, 1],
    blocks: [
      [[0, 0, 0], FLOOR],
      [[1, 0, 0], FLOOR],
      [[2, 0, 0], FLOOR],
      [[0, 0, 1], 'minecraft:glass'],
      [[2, 1, 0], floorLever],
      [[1, 1, 0], 'minecraft:comparator[facing=east,mode=subtract,powered=false]'],
      [[0, 1, 0], dust({ east: true, south: true })],
      [[0, 1, 1], dust({ east: true, north: true })],
      [[1, 1, 1], dust({ north: true, west: true })],
    ],
    use: [2, 1, 0],
  };
}

/** Options of {@link chainTemplateData}. */
export interface ChainOptions {
  /** The first block runs every tick (a repeating block) instead of once. */
  readonly repeating?: boolean;
  /** The first block is always on instead of needing redstone. */
  readonly alwaysOn?: boolean;
  /**
   * How the chain starts (B908): `always` is {@link alwaysOn}; the others build their part beside
   * the first block, which then needs redstone. Absent: by {@link alwaysOn} and nothing built.
   */
  readonly start?: ChainStart;
  /** The clock of `start: 'clock'`; the comparator clock by default. */
  readonly clock?: ChainClock;
}

/**
 * A new structure template of command blocks in a row along x, all facing east, one per command:
 * the first an impulse block that needs redstone (or a repeating one, or always on, by
 * `options`), the rest chain blocks that are always on (a chain block that needs redstone does
 * not run in a chain, K29). Each block entity through {@link commandBlockEntitySnbt}.
 *
 * @param commands - At least one command; empty commands are kept as empty blocks.
 * @throws {@link CommandBlockError} When `commands` is empty or the target has no command block
 *   facts.
 */
export function chainTemplateData(
  commands: readonly string[],
  facts: TargetFacts,
  options: ChainOptions = {},
): StructureTemplateData {
  if (commands.length === 0) throw new CommandBlockError('A chain needs at least one command.');
  const firstKind: CommandBlockKind = options.repeating === true ? 'repeating' : 'impulse';
  const palette: string[] = [stateFor(firstKind, 'east', false)];
  if (commands.length > 1) palette.push(stateFor('chain', 'east', false));
  const start = options.start;
  const firstOn =
    start === undefined
      ? options.alwaysOn === true || options.repeating === true
      : start === 'always';
  const starter = chainStarter(start ?? 'always', options.clock);
  const [fx, fy, fz] = starter.first;
  const chain: [number, number, number, number][] = commands.map((_, x) => [
    fx + x,
    fy,
    fz,
    x === 0 ? 0 : 1,
  ]);
  const entities: BlockEntityData[] = commands.map((command, x) => ({
    pos: [fx + x, fy, fz],
    nbt: commandBlockEntitySnbt(command, x === 0 ? firstOn : true, facts),
  }));
  if (starter.blocks.length === 0) {
    return { size: [commands.length, 1, 1], palette, blocks: chain, block_entities: entities };
  }
  const tuples: [number, number, number, number][] = [...chain];
  const taken = new Set(chain.map((tuple) => posKey(tuple)));
  for (const [pos, state] of starter.blocks) {
    // A floor block where the chain runs: the chain's own block holds up what stands on it.
    if (taken.has(posKey(pos))) continue;
    let index = palette.indexOf(state);
    if (index < 0) {
      palette.push(state);
      index = palette.length - 1;
    }
    tuples.push([pos[0], pos[1], pos[2], index]);
  }
  const size: Vec3i = [1, 1, 1];
  for (const [x, y, z] of tuples) {
    size[0] = Math.max(size[0], x + 1);
    size[1] = Math.max(size[1], y + 1);
    size[2] = Math.max(size[2], z + 1);
  }
  tuples.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
  return { size, palette, blocks: tuples, block_entities: entities };
}

/** How a template's chain starting at `first` (its first command block) starts, read back. */
export function chainStartOf(
  data: Json | StructureTemplateData,
  first: Pick<CommandBlock, 'pos' | 'auto'>,
): ChainStart | 'redstone' {
  if (first.auto) return 'always';
  const template = templateOf(data);
  if (template === null) return 'redstone';
  const names = new Map<string, string>();
  for (const tuple of template.blocks) {
    const entry = template.palette[tuple[3]];
    if (typeof entry === 'string') names.set(posKey(tuple), entry.replace(/\[.*$/, ''));
  }
  const above = names.get(posKey([first.pos[0], first.pos[1] + 1, first.pos[2]]));
  if (above === 'minecraft:stone_button') return 'button';
  if (above === 'minecraft:lever') return 'lever';
  if (above === 'minecraft:stone_pressure_plate') return 'plate';
  const behind = names.get(posKey([first.pos[0] - 1, first.pos[1], first.pos[2]]));
  if (above === 'minecraft:redstone_wire' || behind === 'minecraft:observer') return 'clock';
  return 'redstone';
}

/** Where a chain turned into a function keeps the last line's result (B890). */
export interface ChainFunctionOptions {
  /** The target's facts: their command forms keep "only if the one before worked". */
  readonly facts?: TargetFacts;
  /** The storage that holds the result, such as `demo:msm_chain`. */
  readonly storage?: string;
}

/** The comment a conditional line keeps when the target's forms cannot say it in commands. */
export const CONDITIONAL_COMMENT = '# In the chain, this ran only if the line before worked.';

/**
 * A chain's commands as a function's lines, in running order. A conditional block keeps "only
 * if the one before worked" (B890): the line before stores its result in `storage` (`ok`), and
 * the conditional line runs unless that result is 0 (a command block's `SuccessCount`), storing
 * its own when another conditional line follows; a line that did not run leaves 0, so the next
 * one does not run either. Built from the target's forms `store_result_storage_run` and
 * `unless_storage_run`; without them (or without `storage`), the command is kept as it is with
 * a comment above it, as before.
 */
export function chainFunctionLines(
  chain: CommandChain,
  options: ChainFunctionOptions = {},
): string[] {
  const forms = options.facts?.commands?.forms;
  const store = forms?.store_result_storage_run;
  const unless = forms?.unless_storage_run;
  const storage = options.storage;
  const inCommands = store !== undefined && unless !== undefined && storage !== undefined;
  const blocks = chain.blocks
    .map((block) => ({ conditional: block.conditional, command: normaliseCommand(block.command) }))
    .filter((block) => block.command !== '');
  const lines: string[] = [];
  blocks.forEach((block, i) => {
    if (!inCommands) {
      if (block.conditional) lines.push(CONDITIONAL_COMMENT);
      lines.push(block.command);
      return;
    }
    const keep = blocks[i + 1]?.conditional === true;
    let line = keep
      ? fillCommandForm(store, {
          storage,
          nbt_path: 'ok',
          scale: '1',
          command: block.command,
        })
      : block.command;
    if (block.conditional && i > 0) {
      line = fillCommandForm(unless, { storage, nbt_path: '{ok:0}', command: line });
    } else if (block.conditional) {
      // Nothing comes before the first line: said, as before.
      lines.push(CONDITIONAL_COMMENT);
    }
    lines.push(line);
  });
  return lines;
}

/**
 * The `/give` line of a filled command block (K29's exact lines): the target's `give` form
 * without a count, its item from `command_block_item` (or `command_block_item_conditional`) with
 * the block entity of {@link commandBlockEntitySnbt}. The facing comes from how the player places
 * it. Only an operator in creative can place it (GL22).
 *
 * @param block - The kind, command, `auto` and `conditional` of the block to give.
 * @param facts - The target's facts.
 * @param players - Who gets it; `@p` (the nearest player) by default.
 * @throws {@link CommandBlockError} When the target lacks the `give` form or the fragments.
 */
export function commandBlockGiveLine(
  block: Pick<CommandBlock, 'kind' | 'command' | 'auto' | 'conditional'>,
  facts: TargetFacts,
  players = '@p',
): string {
  const give = facts.commands?.forms?.give;
  if (give === undefined) {
    throw new CommandBlockError(`Minecraft ${facts.mcVersion} has no give command in MSM.`);
  }
  const item = fillCommandForm(
    fragment(facts, block.conditional ? 'command_block_item_conditional' : 'command_block_item'),
    {
      block: COMMAND_BLOCK_IDS[block.kind],
      block_entity: commandBlockEntitySnbt(block.command, block.auto, facts),
    },
  );
  return fillCommandForm(give.replace(' <count>', ''), { players, item });
}

// -----------------------------------------------------------------------------------------------
// A button that starts the round (plan brief B908, F9): the Redstone showroom's Start button
// (B905: a stone button, two pieces of dust and a command block in a row along x, built from the
// B900 spike's `start_button`) placed into a building, its command block running a command.

/** The Start button's blocks from its button, in a row along x: button, dust, dust, command block. */
export const START_BUTTON_BLOCKS: readonly (readonly [dx: number, state: string])[] = Object.freeze(
  [
    [0, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [3, 'minecraft:command_block[conditional=false,facing=east]'],
  ],
);

/** How many blocks long the Start button is (along x). */
export const START_BUTTON_LENGTH = START_BUTTON_BLOCKS.length;

/** The block names that leave the space they stand in free for the button. */
const FREE = new Set(['minecraft:air', 'minecraft:cave_air', 'minecraft:structure_void']);

/** The block name at each position of a template. */
function namesAt(template: StructureTemplateData): Map<string, string> {
  const out = new Map<string, string>();
  for (const tuple of template.blocks) {
    const entry = template.palette[tuple[3]];
    if (typeof entry === 'string') out.set(posKey(tuple), entry.replace(/\[.*$/, ''));
  }
  return out;
}

/**
 * Whether the Start button fits at `at` (its button's place) in a template: the four places in a
 * row along x are inside the template and free (air or nothing), and each stands on a block that
 * is neither free nor a command block's own row (the floor under the button and the dust).
 */
export function startButtonFits(
  data: Json | StructureTemplateData,
  at: readonly number[],
): boolean {
  const template = templateOf(data);
  if (template === null) return false;
  const [x, y, z] = [at[0] ?? 0, at[1] ?? 0, at[2] ?? 0];
  const [sx, sy, sz] = template.size;
  if (x < 0 || y < 1 || z < 0 || x + START_BUTTON_LENGTH > sx || y >= sy || z >= sz) return false;
  const names = namesAt(template);
  for (let dx = 0; dx < START_BUTTON_LENGTH; dx++) {
    const here = names.get(posKey([x + dx, y, z]));
    if (here !== undefined && !FREE.has(here)) return false;
    const below = names.get(posKey([x + dx, y - 1, z]));
    if (below === undefined || FREE.has(below)) return false;
  }
  return true;
}

/**
 * The places the Start button fits in a template ({@link startButtonFits}), bottom up, then by z
 * and x: at most `limit` of them.
 */
export function startButtonPlaces(data: Json | StructureTemplateData, limit = 64): Vec3i[] {
  const template = templateOf(data);
  if (template === null) return [];
  const out: Vec3i[] = [];
  const [sx, sy, sz] = template.size;
  for (let y = 1; y < sy; y++) {
    for (let z = 0; z < sz; z++) {
      for (let x = 0; x + START_BUTTON_LENGTH <= sx; x++) {
        if (startButtonFits(template, [x, y, z])) {
          out.push([x, y, z]);
          if (out.length >= limit) return out;
        }
      }
    }
  }
  return out;
}

/**
 * `data` with the Start button placed at `at` (its button's place; the row runs along +x), its
 * command block running `command` when the signal reaches it (`auto:0b`, from the target's
 * `command_block_entity` fragment, K29): a new value, the old one never changed. Air written at
 * those places is replaced; a palette entry left unused is taken out.
 *
 * @throws {@link CommandBlockError} When it does not fit there or the target has no command block
 *   facts.
 */
export function withStartButton(
  data: StructureTemplateData,
  at: readonly number[],
  command: string,
  facts: TargetFacts,
): StructureTemplateData {
  if (!startButtonFits(data, at)) {
    throw new CommandBlockError(`The start button does not fit at ${posKey(at)}.`);
  }
  const [x, y, z] = [at[0] ?? 0, at[1] ?? 0, at[2] ?? 0];
  const nbt = commandBlockEntitySnbt(command, false, facts);
  const row = new Set(START_BUTTON_BLOCKS.map(([dx]) => posKey([x + dx, y, z])));
  const palette = [...data.palette];
  const blocks = data.blocks.filter((tuple) => !row.has(posKey(tuple)));
  for (const [dx, state] of START_BUTTON_BLOCKS) {
    let index = palette.indexOf(state);
    if (index < 0) {
      palette.push(state);
      index = palette.length - 1;
    }
    blocks.push([x + dx, y, z, index]);
  }
  const entities = (data.block_entities ?? []).filter((entity) => !row.has(posKey(entity.pos)));
  entities.push({ pos: [x + START_BUTTON_LENGTH - 1, y, z], nbt });
  return withoutUnusedPalette({ ...data, palette, blocks, block_entities: entities });
}

/**
 * A building of its own holding the Start button on a smooth stone floor (the showroom's Start
 * button as it is, 4 by 2 by 1), its command block running `command`.
 */
export function startButtonTemplateData(
  command: string,
  facts: TargetFacts,
): StructureTemplateData {
  const floor: StructureTemplateData = {
    size: [START_BUTTON_LENGTH, 2, 1],
    palette: ['minecraft:smooth_stone'],
    blocks: START_BUTTON_BLOCKS.map(([dx]) => [dx, 0, 0, 0]),
  };
  return withStartButton(floor, [0, 1, 0], command, facts);
}
