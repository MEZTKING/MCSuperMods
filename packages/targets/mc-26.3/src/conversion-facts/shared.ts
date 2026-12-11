/**
 * The conversion facts both built-in targets share (ADR 0146 A1, A5 to A9): the pinned Chunker
 * release, its formats and console, how it is run, the Bedrock layout and what a run leaves
 * out. Measured by the spikes B1138 and B1139 (`docs/reference/spikes/b1138/README.md` "The
 * facts B1140 needs", `b1139/README.md` WQ9 and WQ10).
 *
 * A target may not import another target, so this file is kept **byte for byte the same** in
 * `mc-26.3` and `mc-26.4` (`packages/targets/all/test/conversion-facts.test.ts` compares
 * them): change both. What differs between the targets is in each folder's `index.ts`.
 */
import type {
  BedrockBlockTables,
  BedrockFacts,
  ChunkerReleaseFacts,
  ChunkerRunFacts,
  ConversionFormat,
  ConversionFormatFacts,
  ConversionLeftOutFacts,
} from '@msm/plugin-api';

// Comments below the header are line comments on purpose: the bundle of the app's main process
// is not minified and keeps block comments, and these facts have a size budget (ADR 0146 A10).

// A list from its words.
const words = (text: string): string[] => text.split(' ');
const ids = (text: string): string[] => words(text).map((name) => `minecraft:${name}`);

const TAG = '1.21.0';
const ASSET = `chunker-cli-${TAG}.jar`;

// Chunker 1.21.0. The hash is the one measured twice on the downloaded asset (B1138 WQ1); the
// release page's own digest could not be read from a cloud session (verify at implementation).
export const CHUNKER: ChunkerReleaseFacts = {
  tag: TAG,
  commit: '50aaf6d82e8b68929279161b790d95fdddfe0a40',
  asset: ASSET,
  url: `https://github.com/HiveGamesOSS/Chunker/releases/download/${TAG}/${ASSET}`,
  hosts: ['github.com', 'release-assets.githubusercontent.com'],
  size: 31_883_497,
  sha256: '63148e587f5ee5a2ca7ebae1079b235c82ae4d1eff8f7a8a8a3398332513dda6',
  licence: 'MIT',
  copyright: 'Copyright (c) 2024 Hive Games',
  minJava: 17,
  mainClass: 'com.hivemc.chunker.cli.CLI',
};

// A format from the tail of its name: `1_21_11` is `JAVA_1_21_11`, shown as "Java 1.21.11".
function format(edition: 'Java' | 'Bedrock', tail: string): ConversionFormat {
  const version = tail.split('_').join('.');
  return edition === 'Java'
    ? { format: `JAVA_${tail}`, name: `Java ${version}` }
    : { format: `BEDROCK_R${tail}`, name: `Bedrock 1.${version}` };
}

// The newest Java format of the release, written at data version 5017.
export const JAVA_FORMAT: ConversionFormat = format('Java', '26_3');
// The data version Chunker writes for `JAVA_FORMAT`.
export const CHUNKER_DATA_VERSION = 5017;

// Every older format the release lists (`java -jar <asset> -f ?`, B1138's
// `results/formats.txt`), oldest first.
const OLDER_JAVA =
  '1_8_8 1_9 1_9_1 1_9_2 1_9_3 1_9_4 1_10 1_10_1 1_10_2 1_11 1_11_1 1_11_2 1_12 1_12_1 1_12_2 ' +
  '1_13 1_13_1 1_13_2 1_14 1_14_1 1_14_2 1_14_3 1_14_4 1_15 1_15_1 1_15_2 1_16 1_16_1 1_16_2 ' +
  '1_16_3 1_16_4 1_16_5 1_17 1_17_1 1_18 1_18_1 1_18_2 1_19 1_19_1 1_19_2 1_19_3 1_19_4 1_20 ' +
  '1_20_1 1_20_2 1_20_3 1_20_4 1_20_5 1_20_6 1_21 1_21_1 1_21_2 1_21_3 1_21_4 1_21_5 1_21_6 ' +
  '1_21_7 1_21_8 1_21_9 1_21_10 1_21_11 26_1 26_1_1 26_1_2 26_2';
const OLDER_BEDROCK =
  '12 13 14 14_20 14_30 14_60 16 16_20 16_40 16_100 16_200 16_210 16_220 17 17_10 17_30 17_40 ' +
  '18 18_10 18_30 19 19_10 19_20 19_30 19_40 19_50 19_60 19_70 19_80 20 20_10 20_30 20_40 ' +
  '20_50 20_60 20_70 20_80 21 21_20 21_30 21_40 21_50 21_60 21_70 21_80 21_90 21_93 21_100 ' +
  '21_110 21_120 21_130 26 26_10 26_20 26_30 26_40 26_50';

// The formats both targets share: everything of `formats` but the target's own route.
export const FORMATS: Pick<
  ConversionFormatFacts,
  'java' | 'bedrock' | 'olderJava' | 'olderBedrock' | 'input'
> = {
  java: JAVA_FORMAT,
  bedrock: format('Bedrock', '26_60'),
  olderJava: OLDER_JAVA.split(' ').map((tail) => format('Java', tail)),
  olderBedrock: OLDER_BEDROCK.split(' ').map((tail) => format('Bedrock', tail)),
  input: 'INPUT',
};

const GIB = 1024 ** 3;

// How the release is run (B1138 WQ8, WQ11, WQ12; ADR 0146 A5 and A6).
export const RUN: ChunkerRunFacts = {
  // Every key spelt out, so a run does not depend on a default. `customIdentifiers` off keeps
  // a block of another namespace from being written under its own name (A4).
  settings: {
    mapConversion: true,
    lootTableConversion: true,
    itemConversion: true,
    blockConnections: true,
    enableCompact: true,
    discardEmptyChunks: false,
    preventYBiomeBlending: false,
    customIdentifiers: false,
  },
  clearedEnvironment: ['JAVA_TOOL_OPTIONS', '_JAVA_OPTIONS'],
  settingsFileSuffix: '.chunker.json',
  catchAll: '$custom_block',
  everyState: '*',
  skippedStatuses: words(
    'empty structure_starts structure_references biomes noise surface carvers liquid_carvers terrain',
  ),
  console: {
    firstLine: '^Converting from (Java|Bedrock) (\\S+) to (Java|Bedrock) (\\S+)$',
    progress: '^(\\d+\\.\\d\\d)%$',
    compactionStart: '^Compacting world, this may take a while\\.\\.\\.$',
    compactionEnd: '^Finished compacting world\\.$',
    missing: {
      block: 'Missing block mapping for (.+)$',
      entity: 'Missing entity mapping for (.+)$',
      blockEntity: 'Missing block entity mapping for (.+)$',
      biome: 'Missing biome mapping for (.+)$',
    },
    lastLine: '^Conversion complete! Took (\\d+)h (\\d+)m (\\d+)s (\\d+)ms$',
    failed: '^Failed with exception$',
    outOfMemory: 'java\\.lang\\.OutOfMemoryError',
    ignored: '^WARNING: ',
  },
  exit: { done: 0, failed: 1, stopped: 143 },
  // 1 GB of heap failed on the 1 GB world after four minutes and 2 GB carried it; the size at
  // which 2 GB fails is not known (verify at implementation).
  heap: {
    megabytes: 2048,
    worldBytes: GIB,
    largeMegabytes: 4096,
    largeNeedsMemoryBytes: 8 * GIB,
  },
  freeSpaceFactor: 3,
  // To be moved once the counter is measured on the CI machine (verify at implementation).
  everyChunkLimit: 100_000,
  sampleSize: 100_000,
};

// Biome numbers from a line of `name=number` pairs.
function biomeIds(pairs: string): Record<string, number> {
  return Object.fromEntries(
    pairs.split(' ').map((pair) => {
      const [name, number] = pair.split('=') as [string, string];
      return [`minecraft:${name}`, Number(number)];
    }),
  );
}

// B1139's `results/every-biome.json`: 62 pairs, each the same biome after the way back.
const BIOME_IDS =
  'badlands=37 bamboo_jungle=48 basalt_deltas=181 beach=16 birch_forest=27 cherry_grove=192 ' +
  'cold_ocean=44 crimson_forest=179 dappled_forest=195 dark_forest=29 deep_cold_ocean=45 ' +
  'deep_dark=190 deep_frozen_ocean=47 deep_lukewarm_ocean=43 deep_ocean=24 desert=2 ' +
  'dripstone_caves=188 eroded_badlands=165 flower_forest=132 forest=4 frozen_ocean=46 ' +
  'frozen_peaks=183 frozen_river=11 grove=185 ice_spikes=140 jagged_peaks=182 jungle=21 ' +
  'lukewarm_ocean=42 lush_caves=187 mangrove_swamp=191 meadow=186 mushroom_fields=14 ' +
  'nether_wastes=8 ocean=0 old_growth_birch_forest=155 old_growth_pine_taiga=32 ' +
  'old_growth_spruce_taiga=160 pale_garden=193 plains=1 river=7 savanna=35 savanna_plateau=36 ' +
  'snowy_beach=26 snowy_plains=12 snowy_slopes=184 snowy_taiga=30 soul_sand_valley=178 ' +
  'sparse_jungle=23 stony_peaks=189 stony_shore=25 sulfur_caves=194 sunflower_plains=129 ' +
  'swamp=6 taiga=5 the_end=9 warm_ocean=40 warped_forest=180 windswept_forest=34 ' +
  'windswept_gravelly_hills=131 windswept_hills=3 windswept_savanna=163 wooded_badlands=38';

// The biomes of Java 26.3 that have no Bedrock biome: each becomes plains (WL19).
export const BIOMES_WITHOUT_ID: readonly string[] = ids(
  'end_barrens end_highlands end_midlands small_end_islands the_void',
);

// The Bedrock layout and biome numbers (B1139 WQ9 and WQ10; B1138 "What a Bedrock result
// holds"), with the target's own parts given by its `index.ts`. The forms only the game writes
// (sub-chunk version 1, the player and map keys, the keys of `other`) come from documentation
// and Chunker's source, not from a world read by the spikes (verify at implementation).
export function bedrockFacts(
  biomesWithoutId: readonly string[],
  loadBlockTables: () => Promise<BedrockBlockTables>,
): BedrockFacts {
  return {
    version: [1, 26, 60, 0, 0],
    storageVersions: [10, 9, 8],
    level: {
      name: 'LevelName',
      nameFile: 'levelname.txt',
      version: 'lastOpenedWithVersion',
      storageVersion: 'StorageVersion',
      seed: 'RandomSeed',
      spawn: ['SpawnX', 'SpawnY', 'SpawnZ'],
    },
    dimensions: { 'minecraft:the_nether': 1, 'minecraft:the_end': 2 },
    sections: {
      'minecraft:overworld': { minIndex: -4, count: 24 },
      'minecraft:the_nether': { minIndex: 0, count: 16 },
      'minecraft:the_end': { minIndex: 0, count: 16 },
    },
    tags: {
      data3d: 43,
      version: 44,
      data2d: 45,
      subChunk: 47,
      blockEntity: 49,
      entity: 50,
      legacyVersion: 118,
      other: words('46 48 51 52 53 54 55 56 57 58 59 60 61 62 63 64 65 119 120').map(Number),
    },
    chunkVersions: [42, 40, 37],
    subChunk: {
      versions: [9, 8, 1],
      withIndex: [9],
      withoutLayerCount: [1],
      // Chunker's own tall-world form of its oldest tall format (verify at implementation).
      shiftedChunkVersions: [37],
      shift: 4,
    },
    keys: {
      actorDigest: 'digp',
      actor: 'actorprefix',
      localPlayer: '~local_player',
      players: ['player_', 'player_server_'],
      map: 'map_',
      portals: 'portals',
      other: words(
        'AutonomousEntities BiomeData DynamicProperties LevelChunkMetaDataDictionary Nether ' +
          'Overworld PositionTrackDB-LastId TheEnd game_flatworldlayers mobevents schedulerWT ' +
          'scoreboard',
      ),
      otherPrefixes: words(
        'PosTrackDB-0x RealmsStoriesData_ VILLAGE_ structuretemplate_ tickingarea_',
      ),
    },
    paletteVersions: {
      '1.17.0': 17_891_328,
      '1.18.30': 17_964_544,
      '1.21.130': 18_186_752,
      '1.26.60': 18_496_512,
    },
    paletteVersion: 18_496_512,
    biomeIds: biomeIds(BIOME_IDS),
    biomesWithoutId,
    fallbackBiome: { id: 1, java: 'minecraft:plains' },
    loadBlockTables,
    // The item tables (ADR 0155 D7, plugin API 1.52.0): the same chunk as the block tables,
    // whose inflated pack they share.
    loadItemTables: () => import('./tables/index').then((module) => module.loadItemTables()),
  };
}

// What a run leaves out in every direction, a Java to Java run included (ADR 0146 A3).
export const LEFT_OUT = {
  player: words(
    'other_players ender_chest spawn_point experience effects health_and_hunger map_numbers',
  ),
  blockEntity: words(
    'hive_bees vault_key_item spawner_weighted_list crossbow_loaded_arrow loot_table_seed ' +
      'furnace_recipes_used custom_data firework_star_colour commands_not_translated',
  ),
  never: words(
    'entities scoreboard boss_bars scheduled_functions force_loaded_chunks raids dragon_fight ' +
      'advancements_and_statistics data_packs structure_knowledge pending_ticks inhabited_time ' +
      'map_scale map_marks',
  ),
  carriedEntities: ids('glow_item_frame item_frame painting'),
  countedAsAir: ids('cave_air void_air'),
  becomeAir: ids('cave_air moving_piston test_block test_instance_block void_air'),
} as ConversionLeftOutFacts;

// The stand-ins for a block and an item of a mod the host does not know (ADR 0146 A4).
export const UNKNOWN_BLOCK = 'minecraft:stone';
export const UNKNOWN_ITEM = 'minecraft:paper';
