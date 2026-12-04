/**
 * What a command block is (B744, ADR 0132 K29, measured by B740 on both targets): three blocks,
 * `minecraft:command_block` (impulse), `minecraft:chain_command_block` and
 * `minecraft:repeating_command_block`, each with the block states `facing` (six ways) and
 * `conditional`, and one block entity whose `id` is `minecraft:command_block` for all three, with
 * `Command` (no leading `/`), `auto` (1: always active, 0: needs redstone) and the fields the game
 * keeps while it runs (`powered`, `conditionMet`, `SuccessCount`, `LastExecution`).
 *
 * These ids are the game's own block and block entity ids, the same on every target MSM supports
 * (K29 read them on 26.3 and 26.4); they name blocks, not a registry list of a version.
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import type { BlockPos, BlockState } from '../types.js';
import type { BlockEntityData } from '../world/sim-world.js';

/** The kinds of command block, as the game's three blocks. */
export type CommandBlockKind = 'impulse' | 'chain' | 'repeating';

/** Each kind's block id. */
export const COMMAND_BLOCK_IDS: Readonly<Record<CommandBlockKind, string>> = Object.freeze({
  impulse: 'minecraft:command_block',
  chain: 'minecraft:chain_command_block',
  repeating: 'minecraft:repeating_command_block',
});

/** The block entity id of all three (K29). */
export const COMMAND_BLOCK_ENTITY_ID = 'minecraft:command_block';

/** The kind of a block id, or `undefined` when it is not a command block. */
export function commandBlockKind(name: string): CommandBlockKind | undefined {
  if (name === COMMAND_BLOCK_IDS.impulse) return 'impulse';
  if (name === COMMAND_BLOCK_IDS.chain) return 'chain';
  if (name === COMMAND_BLOCK_IDS.repeating) return 'repeating';
  return undefined;
}

/** The six facings and the step each one takes. */
export const FACING_STEPS: Readonly<Record<string, BlockPos>> = Object.freeze({
  north: { x: 0, y: 0, z: -1 },
  south: { x: 0, y: 0, z: 1 },
  west: { x: -1, y: 0, z: 0 },
  east: { x: 1, y: 0, z: 0 },
  up: { x: 0, y: 1, z: 0 },
  down: { x: 0, y: -1, z: 0 },
});

/** A command block as Try it reads it from its block and block entity. */
export interface CommandBlockInfo {
  readonly pos: BlockPos;
  readonly kind: CommandBlockKind;
  /** `north`, `south`, `east`, `west`, `up` or `down` (`north` when the state has none). */
  readonly facing: string;
  readonly conditional: boolean;
  /** The command without a leading `/` (empty when the block has none). */
  readonly command: string;
  /** Always active (`auto:1b`) rather than needing redstone. */
  readonly auto: boolean;
  /** The last run's result, which a conditional block in front of it reads. */
  readonly successCount: number;
}

/** A byte or boolean field read as a truth (`1b`, `true`). */
export function flag(value: Json | undefined): boolean {
  return value === true || (typeof value === 'number' && value !== 0);
}

/** A number field, or `fallback`. */
export function numberField(value: Json | undefined, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Reads a command block at `pos`; `undefined` when the block is not one. */
export function readCommandBlock(
  pos: BlockPos,
  state: BlockState | null,
  data: BlockEntityData | undefined,
): CommandBlockInfo | undefined {
  if (state === null) return undefined;
  const kind = commandBlockKind(state.name);
  if (kind === undefined) return undefined;
  const facing = state.properties.facing ?? 'north';
  const raw = typeof data?.Command === 'string' ? data.Command : '';
  return {
    pos,
    kind,
    facing: FACING_STEPS[facing] === undefined ? 'north' : facing,
    conditional: state.properties.conditional === 'true',
    command: raw.trim().replace(/^\//, ''),
    auto: flag(data?.auto),
    successCount: numberField(data?.SuccessCount),
  };
}

/** The position one step along a facing. */
export function stepAlong(pos: BlockPos, facing: string, by = 1): BlockPos {
  const step = FACING_STEPS[facing] ?? FACING_STEPS.north;
  return {
    x: pos.x + (step?.x ?? 0) * by,
    y: pos.y + (step?.y ?? 0) * by,
    z: pos.z + (step?.z ?? 0) * by,
  };
}

/**
 * A template's block entities (the `minecraft:structure_template` element's `block_entities`:
 * `{ pos: [x, y, z], nbt: '<SNBT>' }`, as MSM's structure lowering writes them, K29), each with
 * its SNBT read by `parse`. Entries it cannot read are left out.
 */
export function readTemplateBlockEntities(
  data: unknown,
  parse: (snbt: string) => Json,
): { readonly pos: BlockPos; readonly data: JsonObject }[] {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return [];
  const list = (data as Record<string, unknown>).block_entities;
  if (!Array.isArray(list)) return [];
  const out: { pos: BlockPos; data: JsonObject }[] = [];
  for (const entry of list) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue;
    const { pos, nbt } = entry as Record<string, unknown>;
    if (!Array.isArray(pos) || pos.length !== 3 || !pos.every((n) => Number.isInteger(n))) {
      continue;
    }
    let read: Json;
    try {
      read = typeof nbt === 'string' ? parse(nbt) : (nbt as Json);
    } catch {
      continue;
    }
    if (typeof read !== 'object' || read === null || Array.isArray(read)) continue;
    out.push({ pos: { x: pos[0], y: pos[1], z: pos[2] }, data: read });
  }
  return out;
}

/**
 * The fields a command block's data starts with, as the game writes them (K29: `Command`, `auto`,
 * `powered`, `conditionMet`, `SuccessCount`, `LastExecution`, and `UpdateLastExecution`, which
 * lets a block run once a tick), so `data get block` reads what the game would.
 */
export function commandBlockDefaults(): JsonObject {
  return {
    id: COMMAND_BLOCK_ENTITY_ID,
    Command: '',
    auto: 0,
    powered: 0,
    conditionMet: 0,
    SuccessCount: 0,
    TrackOutput: 1,
    UpdateLastExecution: 1,
  };
}
