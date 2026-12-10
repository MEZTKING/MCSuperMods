/**
 * The facts for copying a building (ADR 0145 D8, plugin API `BuildingFacts`), loaded on first
 * use through `Target.loadBuildingFacts` so the tables stay out of every start-up bundle.
 *
 * `measured.generated.ts` holds what `tools/measure-building-facts` measured on this target's
 * dedicated server, packed and deflated; this module unpacks it and adds the facts the B1112
 * spike measured by hand (`docs/reference/spikes/b1112/`: the folders, the fields a write
 * changes and `place template`). Never edit the generated file: run the tool.
 *
 * Minecraft 26.4, the release: measured again by B1215 on 2026-12-10 on the release's dedicated
 * server, and the packed facts came out byte for byte as on snapshot-7; the hand facts are held
 * on the release by `SampleBuildingsParityTest` (`place template`) and
 * `tools/run-fabric-server/vanilla-buildings.ts` (the folders and the region writer).
 */
import type {
  BlockRename,
  BuildingBlockLeftOutReason,
  BuildingFacts,
  LegacyBlockEntityFacts,
  SaveFolderLayout,
} from '@msm/plugin-api';
import { MEASURED } from './measured.generated';

/** A list of keys and, for each, the index of its state. */
type PackedMap = readonly [keys: string, states: readonly number[]];

/**
 * The packed form of the measured facts, written by the tool's `encode.ts`. Names are without
 * `minecraft:`; a list of numbers holds each number's difference from the one before it.
 */
export interface PackedBuildingFacts {
  /**
   * Every state the tables name, numbered block by block: the blocks split by spaces, the
   * distinct sets of property texts (split by `|`; a text names only the properties that are
   * not at the block's default) and each block's set; then the distinct texts of a block's
   * default properties and each block's.
   */
  stateBlocks: string;
  stateSets: readonly string[];
  stateSetOf: readonly number[];
  stateDefaults: readonly string[];
  stateDefaultOf: readonly number[];
  /** The states of the 4,096 id and data pairs, in the order `id * 16 + data`. */
  table: readonly number[];
  /**
   * The block entity cases as they were asked, by group: the keys, one a line (`bed`: the
   * colour; `skull`: `<data>:<SkullType>:<Rot>`; `flowerPot`: `<Item>:<Data>`; `banner`:
   * `standing:<Base>` or `wall:<Base>`; `note`: `<note>:<powered>`), and their states.
   */
  cases: Readonly<Record<'bed' | 'skull' | 'flowerPot' | 'banner' | 'note', PackedMap>>;
  /**
   * The old named states: each old block with its properties (the key, then its values). A
   * block's states are every combination of them, the last property changing fastest.
   */
  named: readonly (readonly [block: string, properties: readonly (readonly string[])[]])[];
  /** The states of `named`, in that order. */
  namedStates: readonly number[];
  renames: readonly (readonly [from: string, to: string | null, lastDataVersion: number])[];
  blockEntityIds: Readonly<Record<string, LegacyBlockEntityFacts>>;
  /** The last member is the folder of the Overworld's region files in a world the game made. */
  save: readonly [
    statusKey: string,
    fullStatus: string,
    heightmaps: readonly string[],
    regionFolder: string,
  ];
  /** The building blocks, and the blocks left out by reason, each list split by spaces. */
  blocks: string;
  leftOut: Readonly<Partial<Record<BuildingBlockLeftOutReason, string>>>;
}

const id = (name: string): string => `minecraft:${name}`;

const AIR = 'minecraft:air';
// The numeric ids of the blocks a block entity decided, as the tool's probes place them.
const NOTE_BLOCK = 25;
const BED = 26;
const FLOWER_POT = 140;
const SKULL = 144;
const STANDING_BANNER = 176;
const WALL_BANNER = 177;

/** The numbers of a list of differences. */
function sums(differences: readonly number[]): number[] {
  let last = 0;
  return differences.map((difference) => {
    last += difference;
    return last;
  });
}

/** The keys and values of `key=value,key=value`. */
function pairs(text: string): [string, string][] {
  return text === '' ? [] : text.split(',').map((pair) => pair.split('=') as [string, string]);
}

/** Every combination of the properties, as the text between the brackets of a state. */
function combinations(properties: readonly (readonly string[])[]): string[] {
  let found = [''];
  for (const [key, ...values] of properties) {
    found = found.flatMap((before) =>
      values.map((value) => `${before === '' ? '' : `${before},`}${key}=${value}`),
    );
  }
  return found;
}

/** Unpacks the measured part of the facts. */
export function unpackBuildingFacts(packed: PackedBuildingFacts): Pick<
  BuildingFacts,
  'legacyBlocks' | 'legacyNamedStates' | 'renames' | 'buildingBlocks'
> & {
  save: Pick<BuildingFacts['save'], 'statusKey' | 'fullStatus' | 'heightmaps'>;
  /** The folder of the Overworld's region files, as the game made it. */
  regionFolder: string;
} {
  const sets = packed.stateSets.map((set) => set.split('|'));
  const defaults = packed.stateDefaults.map(pairs);
  const states = packed.stateBlocks.split(' ').flatMap((block, at) => {
    const ofBlock = defaults[packed.stateDefaultOf[at] as number] as [string, string][];
    return (sets[packed.stateSetOf[at] as number] as string[]).map((text) => {
      if (ofBlock.length === 0) return id(block);
      const own = new Map(pairs(text));
      return `${id(block)}[${ofBlock.map(([key, value]) => `${key}=${own.get(key) ?? value}`).join(',')}]`;
    });
  });
  const state = (index: number): string => states[index] as string;
  const table: Record<string, string> = {};
  sums(packed.table).forEach((index, pair) => {
    table[`${pair >> 4}:${pair & 15}`] = state(index);
  });
  const cases = (group: keyof PackedBuildingFacts['cases']): [string, string][] => {
    const [keys, indices] = packed.cases[group];
    if (keys === '') return [];
    const values = sums(indices);
    return keys.split('\n').map((key, at) => [key, state(values[at] as number)]);
  };
  // A bed's or a banner's colour changes the block's name and nothing else (the tool checks
  // that), so each data value's state is the table's with the colour's name.
  const coloured = (blockId: number, colours: [string, string][]): Record<string, string> => {
    const found: Record<string, string> = {};
    for (let data = 0; data < 16; data++) {
      const plain = table[`${blockId}:${data}`];
      if (plain === undefined || plain === AIR) continue;
      const cut = plain.indexOf('[');
      for (const [colour, named] of colours) {
        found[`${data}|${colour}`] = named.split('[')[0] + (cut < 0 ? '' : plain.slice(cut));
      }
    }
    return found;
  };
  const banners = cases('banner');
  const banner = (kind: string): [string, string][] =>
    banners
      .filter(([key]) => key.startsWith(`${kind}:`))
      .map(([key, named]) => [key.slice(kind.length + 1), named]);
  const skulls: Record<string, string> = {};
  for (const [key, named] of cases('skull')) {
    // `<data>:<SkullType>:<Rot>`; a rotation is the state's `rotation` (the tool checks that).
    const [data, type, rotation] = key.split(':');
    if (rotation === '0') skulls[`${data}|${type}`] = named;
  }
  const pots: Record<string, string> = {};
  for (const [key, named] of cases('flowerPot')) {
    const cut = key.lastIndexOf(':');
    pots[`*|${key.slice(0, cut)},${key.slice(cut + 1)}`] = named;
  }
  const notes: Record<string, string> = {};
  for (const [key, named] of cases('note')) {
    const [note, powered] = key.split(':');
    notes[`*|${note},${powered}`] = named;
    // A block entity without `powered` is an unpowered note block.
    if (powered === '0') notes[`*|${note},`] = named;
  }
  const legacyNamedStates: Record<string, string> = {};
  const named = sums(packed.namedStates);
  let at = 0;
  for (const [block, properties] of packed.named) {
    for (const text of combinations(properties)) {
      legacyNamedStates[text === '' ? id(block) : `${id(block)}[${text}]`] = state(
        named[at++] as number,
      );
    }
  }
  const leftOut: Record<string, BuildingBlockLeftOutReason> = {};
  for (const [reason, names] of Object.entries(packed.leftOut)) {
    for (const name of names.split(' ')) leftOut[id(name)] = reason as BuildingBlockLeftOutReason;
  }
  return {
    legacyBlocks: {
      table,
      blockEntityCases: [
        { ids: [BED], fields: ['color'], states: coloured(BED, cases('bed')) },
        { ids: [SKULL], fields: ['SkullType'], states: skulls, properties: { Rot: 'rotation' } },
        { ids: [FLOWER_POT], fields: ['Item', 'Data'], states: pots },
        {
          ids: [STANDING_BANNER],
          fields: ['Base'],
          states: coloured(STANDING_BANNER, banner('standing')),
        },
        { ids: [WALL_BANNER], fields: ['Base'], states: coloured(WALL_BANNER, banner('wall')) },
        { ids: [NOTE_BLOCK], fields: ['note', 'powered'], states: notes },
      ],
      blockEntityIds: packed.blockEntityIds,
    },
    legacyNamedStates,
    renames: packed.renames.map(
      ([from, to, lastDataVersion]): BlockRename => ({
        from: id(from),
        to: to === null ? null : id(to),
        lastDataVersion,
      }),
    ),
    save: { statusKey: packed.save[0], fullStatus: packed.save[1], heightmaps: packed.save[2] },
    regionFolder: packed.save[3],
    buildingBlocks: { blocks: packed.blocks.split(' ').map(id), leftOut },
  };
}

/** Base64 of a raw deflate stream of JSON text, back to the value. */
async function inflateJson(base64: string): Promise<unknown> {
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  const text = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(text).text());
}

/** The folders of a dimension under `root` (`''` for the world folder itself). */
function dimensionFolders(root: string, worldSuffix?: string): SaveFolderLayout[string] {
  const under = (folder: string): string => (root === '' ? folder : `${root}/${folder}`);
  return {
    ...(worldSuffix === undefined ? {} : { worldSuffix }),
    region: under('region'),
    entities: under('entities'),
    poi: under('poi'),
  };
}

const OVERWORLD = 'minecraft:overworld';
const NETHER = 'minecraft:the_nether';
const END = 'minecraft:the_end';

const OVERWORLD_REGION = 'overworld/region';

/**
 * The folder layouts. The game's own layout is read from where the measured server put the
 * Overworld's region files; the other two dimensions lie beside it and the older layouts are
 * B1112's (CQ11), where the server-style one was not run.
 */
function folders(regionFolder: string): BuildingFacts['save']['folders'] {
  if (!regionFolder.endsWith(OVERWORLD_REGION)) {
    throw new Error(`building facts: the region folder ${regionFolder} is not understood`);
  }
  const root = regionFolder.slice(0, -OVERWORLD_REGION.length);
  return {
    current: {
      [OVERWORLD]: dimensionFolders(`${root}overworld`),
      [NETHER]: dimensionFolders(`${root}the_nether`),
      [END]: dimensionFolders(`${root}the_end`),
    },
    older: {
      [OVERWORLD]: dimensionFolders(''),
      [NETHER]: dimensionFolders('DIM-1'),
      [END]: dimensionFolders('DIM1'),
    },
    bukkit: {
      [OVERWORLD]: dimensionFolders(''),
      [NETHER]: dimensionFolders('DIM-1', '_nether'),
      [END]: dimensionFolders('DIM1', '_the_end'),
    },
  };
}

let loaded: Promise<BuildingFacts> | undefined;

/** The target's building facts; unpacked once, the same object on every call. */
export function loadBuildingFacts(): Promise<BuildingFacts> {
  loaded ??= inflateJson(MEASURED).then((packed): BuildingFacts => {
    const { regionFolder, ...measured } = unpackBuildingFacts(packed as PackedBuildingFacts);
    return {
      ...measured,
      save: {
        folders: folders(regionFolder),
        // 21w43a, where the chunk format read here starts (B1112 CQ11).
        oldestDataVersion: 2844,
        ...measured.save,
        // ADR 0145 A1, measured by B1112 (CQ4 to CQ7).
        write: {
          removedFromEverySection: ['BlockLight', 'SkyLight'],
          removedFromChunk: ['Heightmaps'],
          chunkBytes: { isLightOn: 0 },
          poiSectionsKey: 'Sections',
          poiSectionBytes: { Valid: 0 },
          blockEntitiesKey: 'block_entities',
          entitiesKey: 'Entities',
          blockEntity: { emptyCompounds: ['components'], bytes: { keepPacked: 0 } },
        },
      },
      // ADR 0145 A3, measured by B1112 (CQ8 and CQ9).
      placeTemplate: {
        maxChunksPerForceload: 256,
        entriesPerPart: 50_000,
        needsLoadedChunks: true,
        rotations: {
          clockwise_90: { x: [0, -1], z: [1, 0] },
          '180': { x: [-1, 0], z: [0, -1] },
          counterclockwise_90: { x: [0, 1], z: [-1, 0] },
        },
        mirrors: {
          left_right: { x: [1, 0], z: [0, -1] },
          front_back: { x: [-1, 0], z: [0, 1] },
        },
      },
    };
  });
  return loaded;
}
