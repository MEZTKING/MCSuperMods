/**
 * Entities of a save's `entities/` region files (ADR 0145 D4, A1), read and written as bytes.
 * An entity chunk is `{ DataVersion, Position: [I; x, z], Entities: [...] }`; an entity carries
 * `id`, `Pos` (three doubles), `UUID` (four ints) and, when it hangs on a block (an item frame,
 * a painting), `block_pos` (three ints; `TileX`, `TileY`, `TileZ` before 1.21.5).
 *
 * Copy a building takes item frames, glow item frames, armour stands and paintings along and
 * leaves mobs, dropped items and everything else where they are (ADR 0145 D4).
 *
 * @packageDocumentation
 */

import {
  copyCompound,
  type EntryRule,
  type NbtBytes,
  NbtSink,
  NbtType,
  nbtBytes,
  ROOT_HEAD,
  rootPayload,
  skipPayload,
  stringAt,
  walkCompound,
  walkCompoundList,
} from './nbt-bytes';

/** The entity ids that come along with a box. */
export const WORLD_BOX_ENTITY_IDS: ReadonlySet<string> = new Set([
  'minecraft:item_frame',
  'minecraft:glow_item_frame',
  'minecraft:armor_stand',
  'minecraft:painting',
]);

/** The key of an entity chunk's list of entities, unless the target's save facts name another. */
const ENTITIES_KEY = 'Entities';

/** An entity of a box: its place in the box and its compound without `Pos` and `UUID`. */
export interface BoxEntity {
  pos: [number, number, number];
  nbt: Uint8Array;
}

/** An entity of an entity chunk: what it is, where it is and where its compound lies. */
interface ScannedEntity {
  id: string;
  /** `Pos`, or `null` when the entity saved none. */
  pos: [number, number, number] | null;
  /** The four ints of `UUID` joined by commas, or `null` when the entity saved none. */
  uuid: string | null;
  /** The compound's payload offset and the offset after it. */
  start: number;
  end: number;
}

/** An entity chunk's data version and entities, found without building a tree. */
function scanEntityChunk(
  nbt: NbtBytes,
  entitiesKey: string,
): {
  dataVersion: number;
  entities: ScannedEntity[];
} {
  let dataVersion = 0;
  const entities: ScannedEntity[] = [];
  walkCompound(nbt, rootPayload(nbt), (name, type, payload) => {
    if (name === 'DataVersion' && type === NbtType.int) dataVersion = nbt.view.getInt32(payload);
    if (name !== entitiesKey || type !== NbtType.list) return;
    return walkCompoundList(nbt, payload, (item) => {
      const entity: ScannedEntity = { id: '', pos: null, uuid: null, start: item, end: item };
      entity.end = walkCompound(nbt, item, (key, keyType, keyPayload) => {
        if (key === 'id' && keyType === NbtType.string) entity.id = stringAt(nbt, keyPayload);
        if (key === 'UUID' && keyType === NbtType.intArray) {
          if (nbt.view.getInt32(keyPayload) !== 4) return;
          entity.uuid = [4, 8, 12, 16].map((at) => nbt.view.getInt32(keyPayload + at)).join(',');
        }
        if (key !== 'Pos' || keyType !== NbtType.list) return;
        if (nbt.view.getUint8(keyPayload) !== NbtType.double) return;
        if (nbt.view.getInt32(keyPayload + 1) < 3) return;
        entity.pos = [
          nbt.view.getFloat64(keyPayload + 5),
          nbt.view.getFloat64(keyPayload + 13),
          nbt.view.getFloat64(keyPayload + 21),
        ];
      });
      entities.push(entity);
      return entity.end;
    });
  });
  return { dataVersion, entities };
}

function inside(
  pos: readonly [number, number, number],
  min: { x: number; y: number; z: number },
  size: readonly [number, number, number],
): boolean {
  return (
    pos[0] >= min.x &&
    pos[0] < min.x + size[0] &&
    pos[1] >= min.y &&
    pos[1] < min.y + size[1] &&
    pos[2] >= min.z &&
    pos[2] < min.z + size[2]
  );
}

/**
 * The entities of an entity chunk that lie in a box and are of the copied kinds, each with its
 * place in the box (fractions kept) and its compound as binary NBT with an unnamed root,
 * without `Pos` and `UUID`. A hanging entity's `block_pos` is given in the box as well.
 *
 * @param bytes - The entity chunk's uncompressed NBT.
 * @param entitiesKey - The key of the chunk's list of entities (the target's save facts name it).
 * @returns The chunk's data version, the entities, and how many others in the box were left.
 * @throws NbtBytesError or `RangeError` when the bytes are not NBT.
 */
export function boxEntities(
  bytes: Uint8Array,
  min: { x: number; y: number; z: number },
  size: readonly [number, number, number],
  ids: ReadonlySet<string>,
  entitiesKey = ENTITIES_KEY,
): { dataVersion: number; entities: BoxEntity[]; left: number } {
  const nbt = nbtBytes(bytes);
  const scanned = scanEntityChunk(nbt, entitiesKey);
  const shiftInt =
    (name: string, by: number): EntryRule =>
    (sink, type, payload, start, end) => {
      if (type === NbtType.int) sink.intEntry(name, nbt.view.getInt32(payload) - by);
      else sink.copy(nbt.bytes, start, end);
    };
  const rules = new Map<string, EntryRule>([
    ['Pos', 'drop'],
    ['UUID', 'drop'],
    ['TileX', shiftInt('TileX', min.x)],
    ['TileY', shiftInt('TileY', min.y)],
    ['TileZ', shiftInt('TileZ', min.z)],
    [
      'block_pos',
      (sink, type, payload, start, end) => {
        if (type !== NbtType.intArray || nbt.view.getInt32(payload) !== 3) {
          sink.copy(nbt.bytes, start, end);
          return;
        }
        sink.intArrayEntry('block_pos', [
          nbt.view.getInt32(payload + 4) - min.x,
          nbt.view.getInt32(payload + 8) - min.y,
          nbt.view.getInt32(payload + 12) - min.z,
        ]);
      },
    ],
  ]);
  const entities: BoxEntity[] = [];
  let left = 0;
  for (const entity of scanned.entities) {
    if (entity.pos === null || !inside(entity.pos, min, size)) continue;
    if (!ids.has(entity.id)) {
      left += 1;
      continue;
    }
    const sink = new NbtSink(256);
    sink.copy(ROOT_HEAD);
    copyCompound(nbt, entity.start, sink, rules);
    sink.u8(NbtType.end);
    entities.push({
      pos: [entity.pos[0] - min.x, entity.pos[1] - min.y, entity.pos[2] - min.z],
      nbt: sink.finish(),
    });
  }
  return { dataVersion: scanned.dataVersion, entities, left };
}

/** Random bytes for new UUIDs; the default asks Web Crypto (`globalThis.crypto`). */
export type RandomBytes = (count: number) => Uint8Array;

/** {@link RandomBytes} over Web Crypto, present in Node and Electron. */
export const webCryptoRandomBytes: RandomBytes = (count) => {
  const crypto = (globalThis as { crypto?: { getRandomValues(array: Uint8Array): Uint8Array } })
    .crypto;
  if (crypto === undefined) throw new Error('Web Crypto is not available.');
  return crypto.getRandomValues(new Uint8Array(count));
};

/** A new random (version 4) UUID as the four ints an entity saves. */
export function newEntityUuid(randomBytes: RandomBytes = webCryptoRandomBytes): Int32Array {
  const bytes = randomBytes(16);
  if (bytes.length < 16) throw new Error('Sixteen random bytes are needed for a UUID.');
  bytes[6] = ((bytes[6] as number) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] as number) & 0x3f) | 0x80;
  const view = new DataView(bytes.buffer, bytes.byteOffset, 16);
  return Int32Array.of(view.getInt32(0), view.getInt32(4), view.getInt32(8), view.getInt32(12));
}

/**
 * Writes one entity's compound payload (through its End byte) for an entity file: the copied
 * compound, `Pos` at its world place and a new `UUID`.
 *
 * A hanging entity's `block_pos` is taken as a place in the box, as {@link boxEntities} gives
 * it, when it lies within two blocks of the entity; a compound from another source, whose
 * `block_pos` may be anything, gets the block the entity is in, which is what the game itself
 * does when it places a structure.
 *
 * @param entity - The entity as a box holds it.
 * @param at - The world position of the box's cell (0, 0, 0).
 */
export function writeEntity(
  sink: NbtSink,
  entity: BoxEntity,
  at: { x: number; y: number; z: number },
  uuid: Int32Array,
): void {
  const nbt = nbtBytes(entity.nbt);
  const world: [number, number, number] = [
    at.x + entity.pos[0],
    at.y + entity.pos[1],
    at.z + entity.pos[2],
  ];
  const origin = [at.x, at.y, at.z] as const;
  const rules = new Map<string, EntryRule>([
    ['Pos', 'drop'],
    ['UUID', 'drop'],
    [
      'block_pos',
      (out, type, payload) => {
        const block = world.map(Math.floor);
        if (type === NbtType.intArray && nbt.view.getInt32(payload) === 3) {
          const given = [0, 1, 2].map((axis) => nbt.view.getInt32(payload + 4 + axis * 4));
          if (given.every((value, axis) => Math.abs(value - (entity.pos[axis] as number)) <= 2)) {
            for (let axis = 0; axis < 3; axis += 1) {
              block[axis] = (origin[axis] as number) + (given[axis] as number);
            }
          }
        }
        out.intArrayEntry('block_pos', block);
      },
    ],
  ]);
  copyCompound(nbt, rootPayload(nbt), sink, rules);
  sink.head(NbtType.list, 'Pos');
  sink.list(NbtType.double, 3);
  for (const value of world) sink.f64(value);
  sink.intArrayEntry('UUID', uuid);
  sink.u8(NbtType.end);
}

/** What {@link rebuildEntityChunk} changes. */
export interface EntityChunkEdit {
  chunkX: number;
  chunkZ: number;
  /** The data version a new entity chunk is stamped with (the target's). */
  dataVersion: number;
  /** Existing entities for which this answers `true` are taken out. */
  remove?: (entity: { id: string; uuid: string | null }) => boolean;
  /** Entity compound payloads to add, each through its End byte (see {@link writeEntity}). */
  add: readonly Uint8Array[];
  /** The key of the chunk's list of entities (the target's save facts name it). */
  entitiesKey?: string;
}

/**
 * An entity chunk's NBT with entities taken out and added. Everything else in an existing chunk
 * is copied unchanged; without one, a chunk is made as the game writes it.
 *
 * @param existing - The chunk's uncompressed NBT, or `null` when the save has none.
 * @returns The new NBT, or `null` when nothing changes.
 */
export function rebuildEntityChunk(
  existing: Uint8Array | null,
  edit: EntityChunkEdit,
): Uint8Array | null {
  const entitiesKey = edit.entitiesKey ?? ENTITIES_KEY;
  const sink = new NbtSink(Math.max(1024, existing?.length ?? 0));
  const entities = (kept: readonly Uint8Array[]): void => {
    sink.head(NbtType.list, entitiesKey);
    sink.list(NbtType.compound, kept.length + edit.add.length);
    for (const bytes of kept) sink.copy(bytes);
    for (const bytes of edit.add) sink.copy(bytes);
  };
  if (existing === null) {
    if (edit.add.length === 0) return null;
    sink.copy(ROOT_HEAD);
    sink.intEntry('DataVersion', edit.dataVersion);
    sink.intArrayEntry('Position', [edit.chunkX, edit.chunkZ]);
    entities([]);
    sink.u8(NbtType.end);
    return sink.finish();
  }
  const nbt = nbtBytes(existing);
  const scanned = scanEntityChunk(nbt, entitiesKey);
  const kept: Uint8Array[] = [];
  for (const entity of scanned.entities) {
    if (edit.remove?.(entity) === true) continue;
    kept.push(existing.subarray(entity.start, entity.end));
  }
  if (kept.length === scanned.entities.length && edit.add.length === 0) return null;
  const root = rootPayload(nbt);
  sink.copy(existing, 0, root);
  let written = false;
  walkCompound(nbt, root, (name, type, payload, start) => {
    const end = skipPayload(nbt, payload, type);
    if (name === entitiesKey) {
      entities(kept);
      written = true;
    } else sink.copy(existing, start, end);
    return end;
  });
  if (!written) entities(kept);
  sink.u8(NbtType.end);
  return sink.finish();
}

/** An entity chunk's data version, or 0 when it saved none. */
export function entityChunkDataVersion(bytes: Uint8Array): number {
  return scanEntityChunk(nbtBytes(bytes), ENTITIES_KEY).dataVersion;
}
