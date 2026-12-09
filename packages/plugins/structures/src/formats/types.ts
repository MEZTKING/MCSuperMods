/**
 * The types of `@msm/plugin-structures/formats` (ADR 0145 D3, A5): the one shape every source of
 * Copy a building ends in, what a reader and a writer answer, and the parts of a target's building
 * facts the readers of old files take.
 */
import type { Problem } from '@msm/plugin-api';

export interface CopiedBlocks {
  /** Box size in blocks: x, y, z. */
  size: [number, number, number];
  /** Block states as strings (`minecraft:oak_stairs[facing=east,half=bottom]`), properties sorted by name; no air entry. */
  palette: string[];
  /** Four ints a block: x, y, z, palette index. Air is left out. Sorted by y, then z, then x. */
  blocks: Int32Array;
  /** Block entities: position in the box and the compound as binary NBT (uncompressed, unnamed root), without x, y, z. */
  blockEntities: { pos: [number, number, number]; nbt: Uint8Array }[];
  /** Entities: position in the box (fractions kept) and the compound as binary NBT, without `Pos` and `UUID`. */
  entities: { pos: [number, number, number]; nbt: Uint8Array }[];
  /** The source's data version, when it carries one. */
  dataVersion?: number;
  name?: string;
  author?: string;
}

/** Unpacks a gzip file. The default is `fflate`'s; main may pass Node's zlib. */
export type Gunzip = (data: Uint8Array) => Uint8Array;

/** Packs bytes as a gzip file. The default is `fflate`'s (level 6, no time stamp), which gives the same bytes on every machine. */
export type Gzip = (data: Uint8Array) => Uint8Array;

/** The most positions a reader takes by default: a little over ADR 0145 D9's box of 512 by 384 by 512. */
export const MAX_READ_VOLUME = 512 * 512 * 512;

/** The most blocks that are not air a reader keeps by default (64 MB of `blocks`), well over D9's 500,000. */
export const MAX_READ_BLOCKS = 4_000_000;

/** What every reader takes. */
export interface FormatReadOptions {
  /** The target's data version; a newer file gets the `structures.newer-data-version` info. */
  targetDataVersion?: number;
  /**
   * The target's table of 1.12 named states (`BuildingFacts.legacyNamedStates`): a state as a file
   * from before the flattening names it (`minecraft:log[axis=x,variant=birch]`, properties sorted)
   * to the target's state. Used for a Sponge or Litematica file whose data version is missing or
   * below 1451.
   */
  legacyNamedStates?: Readonly<Record<string, string>>;
  /** The most positions the file's box may hold; {@link MAX_READ_VOLUME} by default. */
  maxVolume?: number;
  /** The most blocks that are not air; {@link MAX_READ_BLOCKS} by default. */
  maxBlocks?: number;
  /** Unpacks gzip; `fflate`'s by default. */
  gunzip?: Gunzip;
}

/** What a reader answers. It never throws: a file it cannot read gives an error problem and no blocks. */
export interface FormatReadResult {
  /** The file's blocks, absent when an error problem says why. */
  blocks?: CopiedBlocks;
  /** The format's own version number (Sponge 1 to 3, Litematica 1 to 7), when the format has one. */
  version?: number;
  /** Problems with codes `structures.format-*` (and `structures.newer-data-version`). */
  problems: Problem[];
}

/** What every writer takes. */
export interface FormatWriteOptions {
  /** The data version written into the file: the target's, whose block states the palette holds. */
  dataVersion: number;
  /** Packs gzip; `fflate`'s by default. */
  gzip?: Gzip;
}

/** What a writer answers. It never throws: blocks it cannot write give an error problem and no bytes. */
export interface FormatWriteResult {
  /** The file's bytes (gzip), absent when an error problem says why. */
  bytes?: Uint8Array;
  problems: Problem[];
}

/**
 * A legacy block whose state its block entity decides (ADR 0145 A4): a bed's colour, a skull's type
 * and rotation, a flower pot's contents, a banner's base, a note block's note.
 */
export interface LegacyBlockEntityCase {
  /** The numeric block ids the case covers. */
  ids: readonly number[];
  /** The block entity's fields that decide, in order. */
  fields: readonly string[];
  /**
   * The state for each value. A key is the block's data value, `|`, and the fields' values joined
   * by `,` (numbers in decimal, strings as they are, a missing field empty); `*` in place of the
   * data value matches any. A value with no key keeps the table's state.
   */
  states: Readonly<Record<string, string>>;
  /**
   * Fields whose number becomes the value of a property of the state, by field name, when the
   * state has that property (a skull's rotation on the floor, a note block's note).
   */
  properties?: Readonly<Record<string, string>>;
}

/** What an old block entity id is today. */
export interface LegacyBlockEntityId {
  /** Today's id, or `null` when the block has no block entity today. */
  id: string | null;
  /** Old field names to today's; `null` drops the field. A field not named stays as it is. */
  fields?: Readonly<Record<string, string | null>>;
}

/**
 * The part of a target's building facts a legacy `.schematic` is read through
 * (`BuildingFacts.legacyBlocks`, measured on the target's own game).
 */
export interface LegacyBlockFacts {
  /** `"<id>:<data>"` to the target's block state, for the pairs the game knows. */
  table: Readonly<Record<string, string>>;
  /** The blocks whose state the block entity decides. */
  blockEntityCases: readonly LegacyBlockEntityCase[];
  /** Old block entity ids (`Chest`, `minecraft:noteblock`) to today's. */
  blockEntityIds: Readonly<Record<string, LegacyBlockEntityId>>;
}
