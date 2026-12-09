/**
 * The keys of a Bedrock world's database: what the reader is told about the layout, the
 * classifier that says what a key is, and the builders for the keys it reads (ADR 0146 A7).
 *
 * Every layout number (the record tags, the sub-chunk versions, the tall-world shift, the key
 * prefixes, each dimension's height) comes in as a {@link BedrockLayoutFacts} argument: they are
 * facts of a Bedrock version and live in `packages/targets` (`ConversionFacts.bedrock`), not
 * here. Tests pass made-up or measured values.
 *
 * @packageDocumentation
 */

/** The chunk record tags the reader decodes, by what the record holds. */
export interface BedrockChunkTags {
  /** Heights and one biome palette a sub-chunk (the newer biome store). */
  data3d: number;
  /** One byte: the chunk's format version. */
  version: number;
  /** Heights and one biome a column (the older biome store). */
  data2d: number;
  /** One sub-chunk's blocks; the key carries the sub-chunk's index after the tag. */
  subChunk: number;
  /** Block entities: compounds one after another. */
  blockEntity: number;
  /** The older actor storage: compounds one after another. */
  entity: number;
  /** A little-endian int: how far the game got with the chunk. */
  finalizedState: number;
  /** One byte: the chunk's format version as older versions wrote it. */
  legacyVersion: number;
}

/** One dimension's reach in sub-chunks of 16 blocks. */
export interface BedrockDimensionFacts {
  /** The number in a key: 0 has none in its keys, the others follow the coordinates. */
  id: number;
  /** The index of the lowest sub-chunk (negative under y = 0). */
  minSubChunk: number;
  /** How many sub-chunks the dimension is high. */
  subChunks: number;
}

/** A family of text keys the reader counts but does not decode. */
export interface BedrockTextKeyFamily {
  family: string;
  exact?: readonly string[];
  prefixes?: readonly string[];
}

/** The text keys and prefixes of a Bedrock world's database. */
export interface BedrockKeyFacts {
  /** Before an 8-byte actor id: one actor's compound. */
  actorPrefix: string;
  /** Before a chunk's coordinates: the ids of the actors in that chunk. */
  actorDigestPrefix: string;
  /** The player of a single-player world. */
  localPlayer: string;
  /** Before an id: the data of a player who joined (tried before `accountPrefixes`). */
  playerPrefixes: readonly string[];
  /** Before an account's id: a pointer to that player's data, not a player of its own. */
  accountPrefixes: readonly string[];
  /** Before a map's id. */
  mapPrefix: string;
  /** Everything else that is known by name, by the family it is counted under. */
  other: readonly BedrockTextKeyFamily[];
}

/**
 * What the reader needs to know about the layout: the shape of `ConversionFacts.bedrock`'s
 * layout part (plugin API, `packages/targets`).
 */
export interface BedrockLayoutFacts {
  /** The `level.dat` header's storage versions this reader has met; another one is a warning. */
  storageVersions: readonly number[];
  chunkTags: BedrockChunkTags;
  /** Every chunk record tag the game or a converter writes; a key with another is unknown. */
  knownChunkTags: readonly number[];
  subChunkVersions: {
    /** Palettes, with a layer count and the sub-chunk's own index after the version byte. */
    indexed: number;
    /** Palettes, with a layer count after the version byte. */
    layered: number;
    /** One paletted layer and nothing between the version byte and it. */
    single: number;
  };
  /**
   * A tall world written under an older chunk version numbers its lowest sub-chunk 0: when a
   * chunk's version is below `belowChunkVersion` and it holds an index above `aboveIndex`, each
   * key index is `amount` more than the sub-chunk's real index.
   */
  subChunkShift: { belowChunkVersion: number; aboveIndex: number; amount: number };
  /** The finalized-state value of a chunk the game has finished. */
  finalizedDone: number;
  dimensions: readonly BedrockDimensionFacts[];
  keys: BedrockKeyFacts;
  /** The block name of air. */
  air: string;
}

/** What a key of the database is. */
export type BedrockKey =
  | {
      kind: 'chunk';
      x: number;
      z: number;
      dimension: number;
      tag: number;
      /** The sub-chunk index in the key (signed), for a sub-chunk record. */
      subChunk?: number;
    }
  | { kind: 'actor'; id: Uint8Array }
  | { kind: 'digest'; x: number; z: number; dimension: number }
  | { kind: 'text'; family: string; name: string }
  | { kind: 'unknown' };

/** The families {@link classifyBedrockKey} gives the text keys it knows by role. */
export const BEDROCK_KEY_FAMILY = {
  localPlayer: 'local-player',
  player: 'player',
  account: 'account',
  map: 'map',
  /** Printable text that no fact names. */
  otherText: 'other-text',
} as const;

function startsWithText(key: Uint8Array, text: string): boolean {
  if (key.length < text.length) return false;
  for (let i = 0; i < text.length; i += 1) {
    if (key[i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

/** The key as text when every byte is printable ASCII, else `undefined`. */
function printable(key: Uint8Array): string | undefined {
  let out = '';
  for (let i = 0; i < key.length; i += 1) {
    const byte = key[i] as number;
    if (byte < 0x20 || byte > 0x7e) return undefined;
    out += String.fromCharCode(byte);
  }
  return out;
}

function int32(key: Uint8Array, at: number): number {
  return (
    (key[at] as number) |
    ((key[at + 1] as number) << 8) |
    ((key[at + 2] as number) << 16) |
    ((key[at + 3] as number) << 24)
  );
}

function textFamily(text: string, keys: BedrockKeyFacts): string | undefined {
  if (text === keys.localPlayer) return BEDROCK_KEY_FAMILY.localPlayer;
  if (keys.playerPrefixes.some((prefix) => text.startsWith(prefix))) {
    return BEDROCK_KEY_FAMILY.player;
  }
  if (keys.accountPrefixes.some((prefix) => text.startsWith(prefix))) {
    return BEDROCK_KEY_FAMILY.account;
  }
  if (text.startsWith(keys.mapPrefix)) return BEDROCK_KEY_FAMILY.map;
  for (const entry of keys.other) {
    if (entry.exact?.includes(text) === true) return entry.family;
    if (entry.prefixes?.some((prefix) => text.startsWith(prefix)) === true) return entry.family;
  }
  return undefined;
}

/**
 * Says what a key is. The order matters: a text key can have a chunk key's length and a byte
 * that happens to be a record tag where the tag would be, so the actor keys and the known text
 * keys are tried first, and a key is only taken for a chunk record when its length fits, its tag
 * is a known one and the dimension it names is one of the facts'. Anything else is `unknown`:
 * counted by the callers, never decoded.
 */
export function classifyBedrockKey(key: Uint8Array, facts: BedrockLayoutFacts): BedrockKey {
  const { keys } = facts;
  if (key.length === keys.actorPrefix.length + 8 && startsWithText(key, keys.actorPrefix)) {
    return { kind: 'actor', id: key.subarray(keys.actorPrefix.length) };
  }
  const digest = keys.actorDigestPrefix.length;
  if (
    (key.length === digest + 8 || key.length === digest + 12) &&
    startsWithText(key, keys.actorDigestPrefix)
  ) {
    const dimension = key.length === digest + 12 ? int32(key, digest + 8) : 0;
    if (dimension === 0 ? key.length === digest + 8 : knownDimension(dimension, facts)) {
      return { kind: 'digest', x: int32(key, digest), z: int32(key, digest + 4), dimension };
    }
  }
  const text = printable(key);
  if (text !== undefined) {
    const family = textFamily(text, keys);
    if (family !== undefined) return { kind: 'text', family, name: text };
  }
  const { length } = key;
  if (length === 9 || length === 10 || length === 13 || length === 14) {
    const withDimension = length >= 13;
    const dimension = withDimension ? int32(key, 8) : 0;
    const tagAt = withDimension ? 12 : 8;
    const tag = key[tagAt] as number;
    const withSubChunk = length === 10 || length === 14;
    if (
      (!withDimension || (dimension !== 0 && knownDimension(dimension, facts))) &&
      facts.knownChunkTags.includes(tag) &&
      withSubChunk === (tag === facts.chunkTags.subChunk)
    ) {
      const parsed: BedrockKey = {
        kind: 'chunk',
        x: int32(key, 0),
        z: int32(key, 4),
        dimension,
        tag,
      };
      if (withSubChunk) parsed.subChunk = ((key[tagAt + 1] as number) << 24) >> 24;
      return parsed;
    }
  }
  if (text !== undefined && text !== '') {
    return { kind: 'text', family: BEDROCK_KEY_FAMILY.otherText, name: text };
  }
  return { kind: 'unknown' };
}

function knownDimension(id: number, facts: BedrockLayoutFacts): boolean {
  return facts.dimensions.some((dimension) => dimension.id === id);
}

/** The facts of a dimension by the number in its keys, or `undefined`. */
export function bedrockDimension(
  facts: BedrockLayoutFacts,
  id: number,
): BedrockDimensionFacts | undefined {
  return facts.dimensions.find((dimension) => dimension.id === id);
}

/** The key of a chunk record: coordinates, the dimension unless it is 0, the tag, an index. */
export function bedrockChunkKey(
  x: number,
  z: number,
  dimension: number,
  tag: number,
  subChunk?: number,
): Uint8Array {
  const key = new Uint8Array(8 + (dimension === 0 ? 0 : 4) + 1 + (subChunk === undefined ? 0 : 1));
  const view = new DataView(key.buffer);
  view.setInt32(0, x, true);
  view.setInt32(4, z, true);
  let at = 8;
  if (dimension !== 0) {
    view.setInt32(8, dimension, true);
    at = 12;
  }
  key[at] = tag;
  if (subChunk !== undefined) view.setInt8(at + 1, subChunk);
  return key;
}

function textKey(text: string, tail: number): Uint8Array {
  const key = new Uint8Array(text.length + tail);
  for (let i = 0; i < text.length; i += 1) key[i] = text.charCodeAt(i);
  return key;
}

/** The key that lists the ids of a chunk's actors. */
export function bedrockDigestKey(
  facts: BedrockLayoutFacts,
  x: number,
  z: number,
  dimension: number,
): Uint8Array {
  const prefix = facts.keys.actorDigestPrefix;
  const key = textKey(prefix, dimension === 0 ? 8 : 12);
  const view = new DataView(key.buffer);
  view.setInt32(prefix.length, x, true);
  view.setInt32(prefix.length + 4, z, true);
  if (dimension !== 0) view.setInt32(prefix.length + 8, dimension, true);
  return key;
}

/** The key of one actor's compound, from its 8-byte id. */
export function bedrockActorKey(facts: BedrockLayoutFacts, id: Uint8Array): Uint8Array {
  const prefix = facts.keys.actorPrefix;
  const key = textKey(prefix, 8);
  key.set(id.subarray(0, 8), prefix.length);
  return key;
}

/** A plain text key. */
export function bedrockTextKey(text: string): Uint8Array {
  return textKey(text, 0);
}

/**
 * What to take from a key's sub-chunk index to get the sub-chunk's real index: the facts' shift
 * for a tall dimension's chunk of an older version that holds an index above the old height,
 * else 0.
 */
export function bedrockSubChunkShift(
  facts: BedrockLayoutFacts,
  dimension: BedrockDimensionFacts,
  chunkVersion: number | null,
  highestKeyIndex: number | null,
): number {
  const { belowChunkVersion, aboveIndex, amount } = facts.subChunkShift;
  return dimension.minSubChunk < 0 &&
    chunkVersion !== null &&
    chunkVersion < belowChunkVersion &&
    highestKeyIndex !== null &&
    highestKeyIndex > aboveIndex
    ? amount
    : 0;
}
