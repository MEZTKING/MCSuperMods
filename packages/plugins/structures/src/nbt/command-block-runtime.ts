/**
 * The runtime fields of a command block's block entity (B740, K29): what the game keeps while a
 * world runs and writes into a structure it saves (`LastExecution`, `SuccessCount`,
 * `conditionMet`, `powered`). MSM never writes them; a structure read from a file loses them, so
 * a building saved by the game places its command blocks as fresh ones.
 *
 * Kept apart from `../command-blocks.ts` (the full model, loaded on demand by the app) because the
 * importers need it at start-up.
 */
import type { NbtCompound } from 'deepslate/nbt';
import type { StructureTemplateData } from './structure-template';

/** The block entity id of all three command blocks (K29). */
export const COMMAND_BLOCK_ENTITY_ID = 'minecraft:command_block';

/** The fields the game keeps while running, never written by MSM (K29). */
export const COMMAND_BLOCK_RUNTIME_FIELDS: readonly string[] = Object.freeze([
  'LastExecution',
  'SuccessCount',
  'conditionMet',
  'powered',
]);

/** The three command block ids. */
const COMMAND_BLOCK_IDS: ReadonlySet<string> = new Set([
  'minecraft:command_block',
  'minecraft:chain_command_block',
  'minecraft:repeating_command_block',
]);

const named = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

/** Whether `block` (a block id, with or without its namespace) is one of the three command blocks. */
export function isCommandBlock(block: string): boolean {
  return COMMAND_BLOCK_IDS.has(named(block.replace(/\[.*$/, '')));
}

/**
 * `nbt` without the runtime fields, when it is a command block's (its `id`, or the block it
 * belongs to, says so). Changes `nbt` in place.
 *
 * @returns Whether a field was removed.
 */
export function stripCommandBlockRuntime(nbt: NbtCompound, block?: string): boolean {
  const id = nbt.hasString('id') ? named(nbt.getString('id')) : undefined;
  const commandBlock =
    id === COMMAND_BLOCK_ENTITY_ID ||
    (id === undefined && block !== undefined && isCommandBlock(block));
  if (!commandBlock) return false;
  let removed = false;
  for (const field of COMMAND_BLOCK_RUNTIME_FIELDS) {
    if (nbt.has(field)) {
      nbt.delete(field);
      removed = true;
    }
  }
  return removed;
}

/**
 * `data` with the runtime fields taken out of every command block's block entity (a structure
 * saved by the game keeps them, K29), each block entity re-printed through `print` only when a
 * field was removed. Returns `data` itself when nothing changed.
 *
 * @param data - The template data.
 * @param parse - SNBT to a compound (the plugin's `parseSnbt`).
 * @param print - A compound to SNBT (the plugin's `printSnbt`).
 */
export function withoutCommandBlockRuntime(
  data: StructureTemplateData,
  parse: (text: string) => NbtCompound,
  print: (nbt: NbtCompound) => string,
): StructureTemplateData {
  const entities = data.block_entities;
  if (entities === undefined || entities.length === 0) return data;
  const blockAt = new Map<string, string>();
  for (const [x, y, z, state] of data.blocks) {
    const entry = data.palette[state];
    if (entry !== undefined) blockAt.set(`${x},${y},${z}`, entry);
  }
  let changed = false;
  const next = entities.map((entity) => {
    const block = blockAt.get(entity.pos.join(','));
    if (block === undefined || !isCommandBlock(block)) return entity;
    let nbt: NbtCompound;
    try {
      nbt = parse(entity.nbt);
    } catch {
      return entity;
    }
    if (!stripCommandBlockRuntime(nbt, block)) return entity;
    changed = true;
    return { pos: entity.pos, nbt: print(nbt) };
  });
  return changed ? { ...data, block_entities: next } : data;
}
