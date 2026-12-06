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

/** Options of {@link chainTemplateData}. */
export interface ChainOptions {
  /** The first block runs every tick (a repeating block) instead of once. */
  readonly repeating?: boolean;
  /** The first block is always on instead of needing redstone. */
  readonly alwaysOn?: boolean;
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
  return {
    size: [commands.length, 1, 1],
    palette,
    blocks: commands.map((_, x) => [x, 0, 0, x === 0 ? 0 : 1]),
    block_entities: commands.map((command, x) => ({
      pos: [x, 0, 0],
      nbt: commandBlockEntitySnbt(
        command,
        x === 0 ? options.alwaysOn === true || options.repeating === true : true,
        facts,
      ),
    })),
  };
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
