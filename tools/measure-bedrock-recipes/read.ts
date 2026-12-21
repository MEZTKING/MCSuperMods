/**
 * The pure half of `tools/measure-bedrock-recipes` (see README.md): reading a Bedrock Dedicated
 * Server's packed recipe archives, stacking the vanilla packs, and naming the Java items that
 * Minecraft's own furnace recipes cook at each station.
 *
 * Only erasable TypeScript syntax (run under plain `node` after `../shared/workspace-hooks.ts`).
 */

/** The first eight bytes of a `.brarchive`, read as a little-endian 64-bit number. */
export const BRARCHIVE_MAGIC = 0x267052a0b125277dn;

/** The size of one entry of the archive's table: a name of up to 247 bytes, offset, length. */
const ENTRY = 256;

/** The bytes of a name in an entry, after its length byte. */
const NAME = 247;

/** One file of an archive: its name and its text. */
export interface ArchiveFile {
  name: string;
  text: string;
}

/**
 * The files of a `.brarchive` (Bedrock's packed folder of JSON files): a 16-byte header (the
 * magic, the count of entries, a version), the table of 256-byte entries (the name's length, the
 * name, the offset and the length of its text from the end of the table), then the texts.
 */
export function readBrarchive(bytes: Uint8Array): ArchiveFile[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 16 || view.getBigUint64(0, true) !== BRARCHIVE_MAGIC) {
    throw new Error('not a .brarchive (its first eight bytes are not the magic)');
  }
  const count = view.getUint32(8, true);
  const base = 16 + count * ENTRY;
  if (base > bytes.byteLength) throw new Error('a .brarchive whose table runs past its end');
  const decoder = new TextDecoder();
  const files: ArchiveFile[] = [];
  for (let index = 0; index < count; index++) {
    const at = 16 + index * ENTRY;
    const length = view.getUint8(at);
    if (length > NAME) throw new Error(`a .brarchive entry ${index} with a name too long`);
    const name = decoder.decode(bytes.subarray(at + 1, at + 1 + length));
    const offset = view.getUint32(at + 1 + NAME, true);
    const size = view.getUint32(at + 1 + NAME + 4, true);
    if (base + offset + size > bytes.byteLength) {
      throw new Error(`a .brarchive entry ${name} that runs past its end`);
    }
    files.push({ name, text: decoder.decode(bytes.subarray(base + offset, base + offset + size)) });
  }
  return files;
}

/** `major.minor.patch` as numbers, missing parts as 0. */
function versionOf(text: string): number[] {
  return [...text.split('.').map(Number), 0, 0, 0].slice(0, 4);
}

function compareVersions(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < 4; i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * The vanilla behaviour packs a world of the given version stacks, in their order: `vanilla`
 * first, then each `vanilla_<version>` up to and including the version, oldest first. Other
 * packs (Education Edition's `chemistry`, the experiments, the editor's) are not Minecraft's
 * own recipes for every world and are left aside.
 */
export function vanillaPacks(names: readonly string[], upTo: readonly number[]): string[] {
  const limit = [...upTo, 0, 0, 0].slice(0, 4);
  const versioned = names
    .filter((name) => /^vanilla_\d+(\.\d+)*$/.test(name))
    .map((name) => ({ name, version: versionOf(name.slice('vanilla_'.length)) }))
    .filter((one) => compareVersions(one.version, limit) <= 0)
    .sort((a, b) => compareVersions(a.version, b.version))
    .map((one) => one.name);
  return [...(names.includes('vanilla') ? ['vanilla'] : []), ...versioned];
}

/** A furnace recipe of Minecraft's as the stacked packs leave it. */
export interface FurnaceRecipe {
  identifier: string;
  tags: string[];
  /** The input as the table's key (`name`, or `name:data` when data is not 0), or `#tag`. */
  input: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A furnace recipe's input as a key of the item tables' `toJava`, or `#` and a tag. */
export function inputKey(input: unknown): string | undefined {
  if (typeof input === 'string') {
    const parts = input.split(':');
    // `minecraft:name:0` is `minecraft:name`; another data value stays.
    if (parts.length === 3 && parts[2] === '0') return `${parts[0]}:${parts[1]}`;
    return input;
  }
  if (!isRecord(input)) return undefined;
  if (typeof input.tag === 'string') return `#${input.tag}`;
  if (typeof input.item !== 'string') return undefined;
  const data = typeof input.data === 'number' ? input.data : 0;
  return data === 0 ? input.item : `${input.item}:${data}`;
}

/**
 * The furnace recipes of the stacked packs: each pack's recipes in turn, a later pack's recipe
 * replacing an earlier one of the same identifier (as a later pack retags an old recipe
 * `deprecated`).
 */
export function stackedFurnaceRecipes(packs: readonly ArchiveFile[][]): FurnaceRecipe[] {
  const byId = new Map<string, FurnaceRecipe | null>();
  for (const files of packs) {
    for (const file of files) {
      let json: unknown;
      try {
        json = JSON.parse(file.text);
      } catch {
        throw new Error(`${file.name} is not JSON`);
      }
      if (!isRecord(json)) continue;
      const definition = Object.keys(json).find((key) => key.startsWith('minecraft:recipe'));
      if (definition === undefined) continue;
      const body = json[definition];
      if (!isRecord(body) || !isRecord(body.description)) continue;
      const identifier = body.description.identifier;
      if (typeof identifier !== 'string') continue;
      if (definition !== 'minecraft:recipe_furnace') {
        byId.set(identifier, null);
        continue;
      }
      const input = inputKey(body.input);
      const tags = Array.isArray(body.tags)
        ? body.tags.filter((tag): tag is string => typeof tag === 'string')
        : [];
      if (input === undefined) throw new Error(`${file.name}: a furnace recipe without an input`);
      byId.set(identifier, { identifier, tags, input });
    }
  }
  return [...byId.values()].filter((one): one is FurnaceRecipe => one !== null);
}

/**
 * Bedrock's older item names that Minecraft's own recipes still write, to the name the item
 * tables carry (Bedrock reads both). Each is checked against the recipe's output: raw fish to
 * cooked fish, raw mutton to cooked mutton, horse armour to nuggets. A name in neither the tables
 * nor this list stops the run, so a newer server's new name is looked at by hand.
 */
export const OLDER_NAMES: Readonly<Record<string, string>> = {
  'minecraft:fish': 'minecraft:cod',
  'minecraft:horsearmorgold': 'minecraft:golden_horse_armor',
  'minecraft:horsearmoriron': 'minecraft:iron_horse_armor',
  'minecraft:muttonRaw': 'minecraft:mutton',
};

/** What a measurement found: the stations' Java items, and what was not taken. */
export interface Cooked {
  /** Station tag to the Java items cooked there, sorted; every station asked for, even empty. */
  stations: Record<string, string[]>;
  /** The item tags Minecraft's recipes take as an input at a station (not expanded), sorted. */
  tags: string[];
  /** The older names read through {@link OLDER_NAMES}, sorted. */
  olderNames: string[];
}

/**
 * The Java items Minecraft's furnace recipes cook at each station, through the target's
 * measured `toJava` table (a Bedrock key to the Java item that came back for it).
 */
export function cookedByStation(
  recipes: readonly FurnaceRecipe[],
  stations: readonly string[],
  toJava: Readonly<Record<string, string>>,
): Cooked {
  const out = new Map(stations.map((station) => [station, new Set<string>()]));
  const tags = new Set<string>();
  const older = new Set<string>();
  const unknown = new Set<string>();
  for (const recipe of recipes) {
    const at = recipe.tags.filter((tag) => out.has(tag));
    if (at.length === 0) continue;
    if (recipe.input.startsWith('#')) {
      tags.add(recipe.input.slice(1));
      continue;
    }
    let key = recipe.input;
    const newer = OLDER_NAMES[key];
    if (toJava[key] === undefined && newer !== undefined) {
      older.add(key);
      key = newer;
    }
    const java = toJava[key];
    if (java === undefined) {
      unknown.add(`${recipe.identifier} (${recipe.input})`);
      continue;
    }
    for (const tag of at) out.get(tag)?.add(java);
  }
  if (unknown.size > 0) {
    throw new Error(
      `Bedrock items the item tables do not name: ${[...unknown].sort().join(', ')}. ` +
        'Add an older name to OLDER_NAMES only when the recipe shows which item it is.',
    );
  }
  const sorted = (values: Iterable<string>): string[] =>
    [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return {
    stations: Object.fromEntries(
      [...out.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([station, items]) => [station, sorted(items)]),
    ),
    tags: sorted(tags),
    olderNames: sorted(older),
  };
}

/** The file written into a target, as JSON with sorted keys and two spaces. */
export interface CookedFile {
  measured: {
    /** The server's version, as its log says. */
    server: string;
    /** The paired Bedrock version whose vanilla packs were stacked. */
    pairedVersion: string;
    /** The packs read, in order. */
    packs: string[];
    olderNames: string[];
    tagsNotExpanded: string[];
    note: string;
  };
  stations: Record<string, string[]>;
}

/** Every key of a JSON value sorted, for a stable file. */
function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sortKeys(value[key])]),
  );
}

/** The file's text. */
export function cookedFileText(file: CookedFile): string {
  return `${JSON.stringify(sortKeys(file), null, 2)}\n`;
}

/** The note every file carries. */
export const NOTE =
  "Written by tools/measure-bedrock-recipes from a Bedrock Dedicated Server's own vanilla " +
  "behaviour packs: the Java items whose Bedrock twin one of Minecraft's furnace recipes cooks " +
  'at each station, item names only. No file of the server is copied. Never run in CI.';

/** The server's version from its log (`Version: 1.2.3.4`), if the folder has one. */
export function serverVersionOf(log: string): string | undefined {
  const match = /\bVersion: (\d+(?:\.\d+)+)/.exec(log);
  return match?.[1];
}
