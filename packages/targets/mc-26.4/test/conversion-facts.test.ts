import { readFile } from 'node:fs/promises';
import type { ConversionFacts } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { target, vendored } from '../src/index';

/** mcmeta's block list: `[properties, defaults]` by block id without its namespace. */
type BlockList = Record<string, [Record<string, string[]>, Record<string, string>]>;

let facts: ConversionFacts;
let blocks: BlockList;
let biomes: string[];
/** The block list of the release Chunker's newest Java format is for. */
let formatBlocks: BlockList;

beforeAll(async () => {
  const load = target.loadConversionFacts;
  if (load === undefined) throw new Error('the target has no loadConversionFacts');
  facts = await load();
  blocks = JSON.parse(await readFile(vendored.mcmetaBlocks, 'utf8')) as BlockList;
  const registries = JSON.parse(await readFile(vendored.mcmetaRegistries, 'utf8')) as Record<
    string,
    string[]
  >;
  formatBlocks = JSON.parse(
    await readFile(new URL('../../mc-26.3/vendor/mcmeta/blocks.json', import.meta.url), 'utf8'),
  ) as BlockList;
  biomes = (registries['worldgen/biome'] as string[]).map((name) => `minecraft:${name}`);
});

const sorted = (list: readonly string[]): string[] => [...list].sort();
const isBlock = (id: string): boolean => blocks[id.replace(/^minecraft:/, '')] !== undefined;

describe('the conversion facts hook', () => {
  it('is not enumerable, so a copy of the target does not carry it', () => {
    expect(Object.keys(target)).not.toContain('loadConversionFacts');
    expect({ ...target }).not.toHaveProperty('loadConversionFacts');
  });

  it('resolves to the same facts every time, with every part', async () => {
    expect(await target.loadConversionFacts?.()).toBe(facts);
    expect(sorted(Object.keys(facts))).toEqual([
      'bedrock',
      'chunker',
      'formats',
      'leftOut',
      'run',
      'save',
      'standIns',
    ]);
  });
});

describe('the pinned release', () => {
  it('names one asset by its address, size and hash', () => {
    const { chunker } = facts;
    expect(chunker.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(chunker.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(chunker.size).toBe(31_883_497);
    const url = new URL(chunker.url);
    expect(url.protocol).toBe('https:');
    expect(chunker.hosts[0]).toBe(url.host);
    expect(chunker.hosts).toHaveLength(2);
    expect(url.pathname.endsWith(`/download/${chunker.tag}/${chunker.asset}`)).toBe(true);
    expect(chunker.asset).toContain(chunker.tag);
    expect(chunker.licence).toBe('MIT');
    expect(chunker.copyright).toMatch(/^Copyright \(c\) \d{4} /);
    expect(chunker.minJava).toBe(17);
    expect(chunker.mainClass).toMatch(/^[a-z]+(\.[A-Za-z]+)+$/);
  });
});

describe('the formats', () => {
  it('goes through the format before this target, with the fixes and the upgrade', () => {
    const { formats } = facts;
    expect(formats.java).toEqual({ format: 'JAVA_26_3', name: 'Java 26.3' });
    expect(formats.java.name).not.toBe(`Java ${target.mcVersion}`);
    expect(formats.javaIsOwn).toBe(false);
    expect(formats.copyFixes).toEqual(['prune_unfinished_chunks', 'stand_in_blocks']);
    expect(formats.upgradeAfterWrite).toBe(true);
    expect(formats.bedrock).toEqual({ format: 'BEDROCK_R26_60', name: 'Bedrock 1.26.60' });
    expect(formats.input).toBe('INPUT');
  });

  it('offers the older formats oldest first, each once and with a name', () => {
    const { olderJava, olderBedrock, java, bedrock } = facts.formats;
    expect(olderJava).toHaveLength(65);
    expect(olderBedrock).toHaveLength(57);
    expect(olderJava[0]).toEqual({ format: 'JAVA_1_8_8', name: 'Java 1.8.8' });
    expect(olderJava.at(-1)).toEqual({ format: 'JAVA_26_2', name: 'Java 26.2' });
    expect(olderJava).toContainEqual({ format: 'JAVA_1_21_11', name: 'Java 1.21.11' });
    expect(olderBedrock[0]).toEqual({ format: 'BEDROCK_R12', name: 'Bedrock 1.12' });
    expect(olderBedrock.at(-1)).toEqual({ format: 'BEDROCK_R26_50', name: 'Bedrock 1.26.50' });
    expect(olderBedrock).toContainEqual({ format: 'BEDROCK_R21_130', name: 'Bedrock 1.21.130' });
    const all = [...olderJava, ...olderBedrock, java, bedrock];
    expect(new Set(all.map((entry) => entry.format)).size).toBe(all.length);
    expect(new Set(all.map((entry) => entry.name)).size).toBe(all.length);
    for (const { format } of olderJava) expect(format).toMatch(/^JAVA_\d+(_\d+){1,2}$/);
    for (const { format } of olderBedrock) expect(format).toMatch(/^BEDROCK_R\d+(_\d+)?$/);
  });
});

describe('the run', () => {
  it('spells out every converter setting', () => {
    expect(facts.run.settings).toEqual({
      mapConversion: true,
      lootTableConversion: true,
      itemConversion: true,
      blockConnections: true,
      enableCompact: true,
      discardEmptyChunks: false,
      preventYBiomeBlending: false,
      customIdentifiers: false,
    });
    expect(facts.run.clearedEnvironment).toEqual(['JAVA_TOOL_OPTIONS', '_JAVA_OPTIONS']);
    expect(facts.run.settingsFileSuffix).toBe('.chunker.json');
    expect(facts.run.catchAll).toBe('$custom_block');
    expect(facts.run.everyState).toBe('*');
  });

  it('names the nine statuses Chunker skips, none of them a finished chunk', () => {
    expect(facts.run.skippedStatuses).toHaveLength(9);
    expect(new Set(facts.run.skippedStatuses).size).toBe(9);
    expect(facts.run.skippedStatuses).not.toContain('full');
    for (const status of facts.run.skippedStatuses) expect(status).toMatch(/^[a-z_]+$/);
  });

  it('reads the console lines the spike recorded', () => {
    const c = facts.run.console;
    const re = (source: string): RegExp => new RegExp(source);
    expect(re(c.progress).exec('62.40%')?.[1]).toBe('62.40');
    expect(re(c.progress).test('0.00%')).toBe(true);
    expect(re(c.progress).test('100.00%')).toBe(true);
    const warning = 'WARNING: A terminally deprecated method in sun.misc.Unsafe has been called';
    expect(re(c.progress).test(warning)).toBe(false);
    expect(re(c.progress).test('62.4%')).toBe(false);
    expect(re(c.progress).test('73.77%Missing block mapping for {id:"minecraft:x"}')).toBe(false);
    expect(re(c.ignored).test(warning)).toBe(true);
    expect(re(c.ignored).test('62.40%')).toBe(false);
    expect(
      re(c.firstLine).exec('Converting from Java 26.3.0 to Bedrock 1.26.60')?.slice(1),
    ).toEqual(['Java', '26.3.0', 'Bedrock', '1.26.60']);
    expect(re(c.firstLine).test('Converting from Bedrock 1.26.60 to Java 26.3.0')).toBe(true);
    expect(re(c.compactionStart).test('Compacting world, this may take a while...')).toBe(true);
    expect(re(c.compactionStart).test('Compacting world, this may take a while!!!')).toBe(false);
    expect(re(c.compactionEnd).test('Finished compacting world.')).toBe(true);
    expect(re(c.lastLine).exec('Conversion complete! Took 0h 0m 45s 835ms')?.slice(1)).toEqual([
      '0',
      '0',
      '45',
      '835',
    ]);
    expect(re(c.lastLine).test('Conversion complete!')).toBe(false);
    expect(re(c.failed).test('Failed with exception')).toBe(true);
    expect(re(c.outOfMemory).test('java.lang.OutOfMemoryError: Java heap space')).toBe(true);
    expect(
      re(c.outOfMemory).test(
        'java.util.concurrent.CompletionException: java.lang.OutOfMemoryError: Java heap space',
      ),
    ).toBe(true);
    expect(re(c.missing.block).exec('Missing block mapping for {id:"minecraft:x"}')?.[1]).toBe(
      '{id:"minecraft:x"}',
    );
    // A progress figure can come before one on the same line.
    expect(
      re(c.missing.block).exec('73.77%Missing block mapping for {id:"minecraft:x"}')?.[1],
    ).toBe('{id:"minecraft:x"}');
    expect(re(c.missing.entity).exec('Missing entity mapping for COW')?.[1]).toBe('COW');
    expect(
      re(c.missing.blockEntity).exec('Missing block entity mapping for minecraft:test_block')?.[1],
    ).toBe('minecraft:test_block');
    expect(re(c.missing.biome).exec('Missing biome mapping for DEEP_DARK')?.[1]).toBe('DEEP_DARK');
    // One line is one kind only.
    const line = 'Missing block entity mapping for minecraft:dummy';
    expect(re(c.missing.block).test(line)).toBe(false);
    expect(re(c.missing.entity).test(line)).toBe(false);
  });

  it('gives the exit statuses, the heap rule and the limits', () => {
    expect(facts.run.exit).toEqual({ done: 0, failed: 1, stopped: 143 });
    expect(facts.run.heap).toEqual({
      megabytes: 2048,
      worldBytes: 1024 ** 3,
      largeMegabytes: 4096,
      largeNeedsMemoryBytes: 8 * 1024 ** 3,
    });
    expect(facts.run.freeSpaceFactor).toBe(3);
    expect(facts.run.everyChunkLimit).toBe(100_000);
    expect(facts.run.sampleSize).toBe(100_000);
  });
});

describe('the handover facts', () => {
  it('match what the target and its building facts say of its saves', async () => {
    const building = await target.loadBuildingFacts?.();
    expect(facts.save).toEqual({
      statusKey: 'status',
      biomeStorage: 'blocks',
      remakesOlderBiomes: true,
      chunkerDataVersion: 5017,
      dataVersion: 5127,
    });
    expect(facts.save.statusKey).toBe(building?.save.statusKey);
    expect(facts.save.dataVersion).toBe(target.dataVersion);
    expect(facts.save.chunkerDataVersion).toBeLessThanOrEqual(facts.save.dataVersion);
  });
});

describe('the stand-ins', () => {
  it('names exactly the blocks this target has and the format lacks, 25 of them', () => {
    const lacking = Object.keys(blocks)
      .filter((name) => formatBlocks[name] === undefined)
      .map((name) => `minecraft:${name}`);
    expect(lacking).toHaveLength(25);
    expect(Object.keys(facts.standIns.blocks)).toEqual(sorted(lacking));
    // The format's release has no block this target lacks, so nothing goes missing forwards.
    expect(Object.keys(formatBlocks).filter((name) => blocks[name] === undefined)).toEqual([]);
  });

  it('stands each in with a block of the format, the shared states passing by name', () => {
    for (const [from, { to, states }] of Object.entries(facts.standIns.blocks)) {
      const [ownProperties, ownDefaults] = blocks[
        from.replace(/^minecraft:/, '')
      ] as BlockList[string];
      const standIn = formatBlocks[to.replace(/^minecraft:/, '')];
      expect(standIn, `${from} to ${to}`).toBeDefined();
      const [properties, defaults] = standIn as BlockList[string];
      // The stand-in has no property of its own, so no state is left to a default.
      expect(states, from).toEqual(Object.keys(properties).sort());
      for (const key of states) {
        expect(sorted(properties[key] as string[]), `${from} ${key}`).toEqual(
          sorted(ownProperties[key] ?? []),
        );
        expect(defaults[key], `${from} ${key}`).toBe(ownDefaults[key]);
      }
    }
  });

  it('keeps the shape where the format has one, and drops one property in all', () => {
    const { blocks: standIns } = facts.standIns;
    expect(standIns['minecraft:snow_bricks']?.to).toBe('minecraft:quartz_bricks');
    for (const [from, { to }] of Object.entries(standIns)) {
      for (const shape of ['_slab', '_stairs', '_wall', '_pillar']) {
        if (from.endsWith(shape)) expect(to.endsWith(shape), `${from} to ${to}`).toBe(true);
      }
    }
    const dropped = Object.entries(standIns).flatMap(([from, { states }]) =>
      Object.keys(blocks[from.replace(/^minecraft:/, '')]?.[0] ?? {})
        .filter((key) => !states.includes(key))
        .map((key) => `${from} ${key}`),
    );
    expect(dropped).toEqual(['minecraft:icicle attached']);
  });

  it('names real blocks for an unknown mod', () => {
    expect(facts.standIns.unknownBlock).toBe('minecraft:stone');
    expect(isBlock(facts.standIns.unknownBlock)).toBe(true);
    // A default state is stored as a bare name, so the stand-in has no states to get wrong.
    expect(blocks.stone?.[0]).toEqual({});
    expect(facts.standIns.unknownItem).toBe('minecraft:paper');
  });
});

describe('the Bedrock layout', () => {
  it('holds the paired version and the layout numbers', () => {
    const { bedrock } = facts;
    expect(bedrock.version).toEqual([1, 26, 60, 0, 0]);
    expect(`Bedrock ${bedrock.version.slice(0, 3).join('.')}`).toBe(facts.formats.bedrock.name);
    expect(bedrock.storageVersions).toEqual([10, 9, 8]);
    expect(bedrock.chunkVersions).toEqual([42, 40, 37]);
    expect(bedrock.subChunk).toEqual({
      versions: [9, 8, 1],
      withIndex: [9],
      withoutLayerCount: [1],
      shiftedChunkVersions: [37],
      shift: 4,
    });
    expect(bedrock.level).toEqual({
      name: 'LevelName',
      nameFile: 'levelname.txt',
      version: 'lastOpenedWithVersion',
      storageVersion: 'StorageVersion',
      seed: 'RandomSeed',
      spawn: ['SpawnX', 'SpawnY', 'SpawnZ'],
    });
    expect(bedrock.dimensions).toEqual({ 'minecraft:the_nether': 1, 'minecraft:the_end': 2 });
    expect(bedrock.sections['minecraft:overworld']).toEqual({ minIndex: -4, count: 24 });
    expect(sorted(Object.keys(bedrock.sections))).toEqual(
      sorted(['minecraft:overworld', ...Object.keys(bedrock.dimensions)]),
    );
    expect(bedrock.paletteVersion).toBe(18_496_512);
    expect(bedrock.paletteVersions[bedrock.version.slice(0, 3).join('.')]).toBe(
      bedrock.paletteVersion,
    );
  });

  it('gives every record tag once', () => {
    const { other, ...named } = facts.bedrock.tags;
    expect(named).toEqual({
      data3d: 43,
      version: 44,
      data2d: 45,
      subChunk: 47,
      blockEntity: 49,
      entity: 50,
      legacyVersion: 118,
    });
    const all = [...Object.values(named), ...other];
    expect(new Set(all).size).toBe(all.length);
    for (const tag of all) expect(tag).toBeGreaterThanOrEqual(43);
    for (const tag of all) expect(tag).toBeLessThanOrEqual(120);
  });

  it('gives the text keys, none the start of a chunk key by mistake', () => {
    const { keys } = facts.bedrock;
    expect(keys.actorDigest).toBe('digp');
    expect(keys.actor).toBe('actorprefix');
    expect(keys.localPlayer).toBe('~local_player');
    expect(keys.players).toEqual(['player_', 'player_server_']);
    expect(keys.map).toBe('map_');
    expect(keys.portals).toBe('portals');
    expect(keys.other).toEqual(sorted(keys.other));
    expect(keys.otherPrefixes).toEqual(sorted(keys.otherPrefixes));
    const whole = [keys.localPlayer, keys.portals, ...keys.other];
    expect(new Set(whole).size).toBe(whole.length);
    // A text key can be as long as a chunk key (9, 10, 13 or 14 bytes): these are why the
    // classifier tries text first.
    expect(whole.filter((key) => [9, 10, 13, 14].includes(key.length))).toEqual(
      expect.arrayContaining(['~local_player', 'Overworld']),
    );
  });

  it('numbers every biome of the target or names it as one without a Bedrock biome', () => {
    const { biomeIds, biomesWithoutId, fallbackBiome } = facts.bedrock;
    const numbered = Object.keys(biomeIds);
    expect(numbered).toHaveLength(62);
    expect(new Set(Object.values(biomeIds)).size).toBe(62);
    for (const biome of numbered) expect(biomes, biome).toContain(biome);
    expect(numbered).toEqual(sorted(numbered));
    expect(biomesWithoutId).toEqual([
      'minecraft:end_barrens',
      'minecraft:end_highlands',
      'minecraft:end_midlands',
      'minecraft:ice_caves',
      'minecraft:small_end_islands',
      'minecraft:the_void',
    ]);
    expect(sorted([...numbered, ...biomesWithoutId])).toEqual(sorted(biomes));
    expect(fallbackBiome).toEqual({ id: 1, java: 'minecraft:plains' });
    expect(biomeIds[fallbackBiome.java]).toBe(fallbackBiome.id);
    for (const id of Object.values(biomeIds)) {
      expect(Number.isInteger(id) && id >= 0 && id <= 0xffff).toBe(true);
    }
  });

  it('loads the measured block tables, the same object every time', async () => {
    const tables = await facts.bedrock.loadBlockTables();
    expect(Object.keys(tables.toBedrock).length).toBeGreaterThan(30000);
    expect(Object.keys(tables.toJava).length).toBeGreaterThan(30000);
    expect(tables.blockEntityKinds.length).toBeGreaterThan(0);
    expect(await facts.bedrock.loadBlockTables()).toBe(tables);
  });
});

describe('what is left out', () => {
  it('lists each thing once', () => {
    const { player, blockEntity, never } = facts.leftOut;
    // The lists are written as words in the facts, so the members are pinned here: each is a
    // member of the API's unions (`satisfies` checks that).
    expect(player).toEqual([
      'other_players',
      'ender_chest',
      'spawn_point',
      'experience',
      'effects',
      'health_and_hunger',
      'map_numbers',
    ] satisfies ConversionFacts['leftOut']['player']);
    expect(blockEntity).toEqual([
      'hive_bees',
      'vault_key_item',
      'spawner_weighted_list',
      'crossbow_loaded_arrow',
      'loot_table_seed',
      'furnace_recipes_used',
      'custom_data',
      'firework_star_colour',
      'commands_not_translated',
    ] satisfies ConversionFacts['leftOut']['blockEntity']);
    expect(never).toEqual([
      'entities',
      'scoreboard',
      'boss_bars',
      'scheduled_functions',
      'force_loaded_chunks',
      'raids',
      'dragon_fight',
      'advancements_and_statistics',
      'data_packs',
      'structure_knowledge',
      'pending_ticks',
      'inhabited_time',
      'map_scale',
      'map_marks',
    ] satisfies ConversionFacts['leftOut']['never']);
    for (const list of [player, blockEntity, never]) {
      expect(new Set<string>(list).size).toBe(list.length);
    }
    expect(never).toContain('entities');
    expect(player).toContain('ender_chest');
  });

  it('names real blocks and the three entities that are carried', () => {
    const { carriedEntities, countedAsAir, becomeAir } = facts.leftOut;
    expect(carriedEntities).toEqual([
      'minecraft:glow_item_frame',
      'minecraft:item_frame',
      'minecraft:painting',
    ]);
    expect(countedAsAir).toEqual(['minecraft:cave_air', 'minecraft:void_air']);
    expect(becomeAir).toHaveLength(5);
    expect(becomeAir).toEqual(sorted(becomeAir));
    for (const id of [...countedAsAir, ...becomeAir]) expect(isBlock(id), id).toBe(true);
    for (const id of countedAsAir) expect(becomeAir).toContain(id);
  });
});
