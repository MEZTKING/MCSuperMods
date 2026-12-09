import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WorldCounts } from '../../src/convert/counts';
import {
  type ConversionReportInput,
  conversionReport,
  REPORT_FILE,
  type ReportPlan,
  shownName,
  whatWillNotComeAlong,
} from '../../src/convert/report';
import {
  bedrockTown,
  javaFromBedrock,
  javaTown,
  newerJava,
  olderJava,
  REPORT_FACTS,
} from './report-fixtures';

/** Set `UPDATE_GOLDENS=1` to rewrite the expected reports from the current output. */
const update = process.env.UPDATE_GOLDENS === '1';

function golden(name: string, text: string): void {
  const file = new URL(`./golden/${name}.txt`, import.meta.url);
  if (update || !existsSync(file)) writeFileSync(file, text);
  // A checkout may have turned the line ends.
  expect(text).toBe(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
}

const JAVA = { edition: 'java', version: 'Java 99.1' } as const;
const BEDROCK = { edition: 'bedrock', version: 'Bedrock 1.99.10' } as const;
const RUN = { edition: 'bedrock', format: 'BEDROCK_R99_10' };

async function javaToBedrock(): Promise<ConversionReportInput> {
  return {
    source: { name: 'Old Town', ...JAVA },
    result: { name: 'Old Town (Bedrock)', ...BEDROCK },
    backup: 'Old Town 2026-12-09 10.15.zip',
    sourceCounts: await javaTown(),
    resultCounts: await bedrockTown(),
    // A world with blocks of a mod goes through the Java format first: two runs.
    runs: [{ edition: 'java', format: 'JAVA_99_1' }, RUN],
    carriesPlayer: true,
    mappingRows: { blocks: [{ from: 'my_mod:ruby_bricks', to: 'minecraft:bricks' }] },
    missingKinds: {
      block: ['other_mod:widget[data=0]'],
      entity: ['ARMADILLO', 'COW', 'HORSE', 'ZOMBIE'],
      blockEntity: [],
      biome: [],
    },
    facts: REPORT_FACTS,
  };
}

async function bedrockToJava(): Promise<ConversionReportInput> {
  return {
    source: { name: 'Island', ...BEDROCK },
    result: { name: 'Island (Java 99.1)', ...JAVA },
    backup: 'Island 2026-12-09 10.15.zip',
    sourceCounts: await bedrockTown(3),
    resultCounts: await javaFromBedrock(),
    runs: [{ edition: 'java', format: 'JAVA_99_1' }],
    carriesPlayer: true,
    missingKinds: { block: [], entity: ['COW', 'ARMADILLO'], blockEntity: [], biome: [] },
    facts: REPORT_FACTS,
  };
}

async function newerToOlder(): Promise<ConversionReportInput> {
  return {
    source: { name: 'Snow Camp', edition: 'java', version: 'Java 99.2', biomesApproximate: true },
    result: { name: 'Snow Camp (Java 99.1)', ...JAVA },
    backup: 'Snow Camp 2026-12-09 10.15.zip',
    sourceCounts: await newerJava(),
    resultCounts: await olderJava(),
    runs: [{ edition: 'java', format: 'JAVA_99_1' }],
    carriesPlayer: true,
    copiesDatapacks: true,
    mappingRows: { blocks: [{ from: 'minecraft:snow_bricks', to: 'minecraft:quartz_bricks' }] },
    missingKinds: {
      block: [],
      entity: ['VILLAGER', 'ARMOR_STAND', 'ARMADILLO'],
      blockEntity: ['TEST_INSTANCE_BLOCK', 'CONDUIT'],
      biome: ['minecraft:ice_caves'],
    },
    facts: REPORT_FACTS,
  };
}

function lines(group: { text: string; count?: number }[]): string[] {
  return group.map((line) =>
    line.count === undefined ? line.text : `${line.text}: ${line.count}`,
  );
}

describe('conversionReport', () => {
  it('Java to Bedrock: the golden report', async () => {
    const { text, summary } = conversionReport(await javaToBedrock());
    golden('java-to-bedrock', text);
    expect(lines(summary.sameBlock)).toEqual([
      'Bricks is called Brick Block in Bedrock: 32',
      'Repeater is called Unpowered Repeater in Bedrock: 4',
    ]);
    expect(lines(summary.becameAnother)).toEqual([
      'Gizmo (from Other Mod) became Stone: 8',
      'Kelp Plant became Kelp: 10',
      'Ruby Bricks (from My Mod) became Bricks: 32',
      'TNT: fewer in the new world (MSM cannot tell what took their place): 4',
      'Test Block became Air: 2',
    ]);
    expect(lines(summary.biomes)).toEqual(['The Void has no Bedrock biome and became Plains']);
    expect(summary.leftOut[0]).toEqual({
      text: 'Mobs and other entities',
      count: 4,
      detail: [
        { text: 'Cow', count: 2 },
        { text: 'Horse', count: 1 },
        { text: 'Zombie', count: 1 },
      ],
    });
  });

  it('Bedrock to Java: the golden report', async () => {
    const { text, summary } = conversionReport(await bedrockToJava());
    golden('bedrock-to-java', text);
    expect(lines(summary.becameAnother)).toEqual([
      'Kelp became Kelp Plant: 10',
      'TNT: more in the new world: 4',
    ]);
    expect(lines(summary.sameBlock)).toHaveLength(2);
    expect(summary.leftOut[0]?.detail).toEqual([{ text: 'Cow', count: 3 }]);
  });

  it('the newer target to the older one: the golden report', async () => {
    const { text, summary } = conversionReport(await newerToOlder());
    golden('newer-java-to-older', text);
    expect(summary.sameBlock).toEqual([]);
    expect(lines(summary.becameAnother)).toEqual(['Snow Bricks became Quartz Bricks: 40']);
    expect(lines(summary.biomes)).toEqual(['Ice Caves is not in the new world']);
    // Within an edition a kind of block entity that is short is named.
    expect(summary.leftOut[1]).toEqual({
      text: 'Blocks that hold something (chests, signs and the like)',
      count: 2,
      detail: [{ text: 'Test Instance Block', count: 2 }],
    });
    expect(summary.notes.some((note) => note.startsWith('The data packs are copied across'))).toBe(
      true,
    );
    expect(summary.notes.some((note) => note.includes('biome borders are approximate'))).toBe(true);
  });

  it('writes no id into the plain text', async () => {
    for (const input of [await javaToBedrock(), await bedrockToJava(), await newerToOlder()]) {
      const { text } = conversionReport(input);
      expect(text).not.toMatch(/minecraft:|[a-z0-9]_[a-z0-9]|[A-Z]{2,}_[A-Z]/);
      expect(text).not.toMatch(/\b(?:ARMADILLO|bedrock:|undefined|NaN)\b/);
      // The game's own name where the facts give one, not the id's words.
      expect(text).not.toContain('Tnt');
    }
    expect(conversionReport(await javaToBedrock()).text).toContain('  TNT: fewer');
  });

  it('does not count a kind the console named when the world holds none', async () => {
    const input = await javaToBedrock();
    const { text, summary } = conversionReport(input);
    expect(text).not.toContain('Armadillo');
    // Without the console's names every number is the same: they are MSM's own.
    const quiet = conversionReport({ ...input, missingKinds: {} });
    expect(quiet.summary.leftOut[0]).toEqual(summary.leftOut[0]);
    expect(quiet.summary.dimensions).toEqual(summary.dimensions);
    // A block the console names that the source's blocks do not have is an item.
    expect(lines(summary.leftOut)).toContain(
      'Items with no counterpart in Bedrock, left out of chests and inventories: Widget (from Other Mod)',
    );
    expect(lines(quiet.summary.leftOut).join('\n')).not.toContain('Widget');
  });

  it('says a block the console named has no counterpart, and a block it cannot explain', async () => {
    const input = await javaToBedrock();
    const source: WorldCounts = structuredClone(input.sourceCounts);
    const [overworld] = source.dimensions;
    if (overworld === undefined) throw new Error('no overworld');
    overworld.blocks['minecraft:lodestone'] = 3;
    overworld.blocks['minecraft:barrier'] = 5;
    const { summary } = conversionReport({
      ...input,
      sourceCounts: source,
      missingKinds: { block: ['minecraft:lodestone[facing=up]'] },
    });
    expect(lines(summary.becameAnother)).toContain(
      'Lodestone has no counterpart in Bedrock and was left out: 3',
    );
    expect(lines(summary.becameAnother)).toContain(
      'Barrier: fewer in the new world (MSM cannot tell what took their place): 5',
    );
    const result: WorldCounts = structuredClone(input.resultCounts);
    (result.dimensions[0] as WorldCounts['dimensions'][number]).blocks['minecraft:sponge'] = 9;
    expect(
      lines(conversionReport({ ...input, resultCounts: result }).summary.becameAnother),
    ).toContain('Sponge: more in the new world: 9');
  });

  it('says over how many chunks a large world was compared', async () => {
    const input = await javaToBedrock();
    const { text } = conversionReport({ ...input, sampled: { chunks: 100_000, of: 250_000 } });
    expect(text).toContain('compared over 100,000 of 250,000 chunks');
    expect(text).toContain('Blocks or items with no counterpart in Bedrock');
    expect(conversionReport(input).text).toContain(
      'MSM counted every finished chunk of both worlds with its own readers.',
    );
    // The source's own sample when none is given.
    const sampledSource = { ...input.sourceCounts, sampled: { chunks: 7, of: 9 } };
    expect(conversionReport({ ...input, sourceCounts: sampledSource }).text).toContain(
      'over 7 of 9 chunks',
    );
  });

  it('compares no biomes on a route whose game makes them again', async () => {
    const input = await bedrockToJava();
    const result: WorldCounts = structuredClone(input.resultCounts);
    for (const one of result.dimensions) one.biomes = { 'minecraft:desert': 1 };
    const kept = conversionReport({ ...input, resultCounts: result });
    expect(lines(kept.summary.biomes)).toEqual(['Plains is not in the new world']);
    const remade = conversionReport({
      ...input,
      resultCounts: result,
      result: { ...input.result, version: 'Java 99.2', remakesBiomes: true },
    });
    expect(remade.summary.biomes).toEqual([]);
    expect(remade.text).not.toContain('Biomes that changed');
    expect(remade.summary.notes).toContain(
      'Java 99.2 makes every biome again from the world’s seed when it loads a chunk, so biomes that were edited or came from another edition are not kept. MSM does not compare biomes here.',
    );
  });

  it('leaves nothing out of a world the game upgraded by itself', async () => {
    const counts = await newerJava();
    const { text, summary } = conversionReport({
      source: { name: 'Camp', ...JAVA },
      result: { name: 'Camp (Java 99.2)', edition: 'java', version: 'Java 99.2' },
      sourceCounts: counts,
      resultCounts: counts,
      runs: [],
      facts: REPORT_FACTS,
    });
    expect(summary.leftOut).toEqual([]);
    expect(summary.becameAnother).toEqual([]);
    expect(summary.notes).toEqual([]);
    expect(summary.backup).toBeNull();
    expect(text).not.toContain('Backup');
    expect(text.endsWith('in the new one\n')).toBe(true);
  });

  it('counts the chunks it could not read and says so', async () => {
    const input = await newerToOlder();
    const source: WorldCounts = structuredClone(input.sourceCounts);
    (source.dimensions[0] as WorldCounts['dimensions'][number]).unreadChunks = 1;
    expect(conversionReport({ ...input, sourceCounts: source }).summary.notes).toContain(
      'MSM could not read the blocks of 1 chunk (damaged, or saved by a much older version), so they are not in the block counts.',
    );
  });

  it('gives the same report for the same worlds', async () => {
    const a = conversionReport(await javaToBedrock());
    const b = conversionReport(await javaToBedrock());
    expect(a).toEqual(b);
    expect(REPORT_FILE).toBe('MSM conversion report.txt');
  });
});

describe('whatWillNotComeAlong', () => {
  const plan = (overrides: Partial<ReportPlan> = {}): ReportPlan => ({
    source: { name: 'Old Town', ...JAVA },
    result: { name: 'Old Town (Bedrock)', ...BEDROCK },
    runs: [RUN],
    ...overrides,
  });

  it('lists mobs first with their count, then the lines that apply to a server world', async () => {
    const got = whatWillNotComeAlong(await javaTown(), plan({ carriesPlayer: true }), REPORT_FACTS);
    expect(got.map((line) => line.key)).toEqual([
      'entities',
      'players',
      'player',
      'maps',
      'datapacks',
      'scoreboard',
      'structures',
      'insides',
      'never',
    ]);
    expect(got[0]).toEqual({
      key: 'entities',
      count: 4,
      text: 'Mobs and other entities are not carried: 4 in this world. Only these are: Glow Item Frame, Item Frame and Painting.',
    });
    expect(got[1]).toMatchObject({
      count: 1,
      text: 'Only one player is carried. 1 other player’s things stay behind.',
    });
    expect(got[2]?.text).toBe(
      'The player keeps position, inventory, armour and off hand, but not the ender chest, the spawn point, experience, effects, health, hunger and the picture of a filled map held in the inventory.',
    );
    expect(got[4]?.text).toBe('The world’s data packs are not carried.');
    expect(got[8]?.text).toBe(
      'Also not carried: boss bars, raids and blocks waiting for their next update (flowing water stops until something touches it).',
    );
    // No player was chosen yet: none is carried.
    const none = whatWillNotComeAlong(await javaTown(), plan(), REPORT_FACTS);
    expect(none.find((line) => line.key === 'players')).toMatchObject({
      count: 2,
      text: 'No player is carried: 2 players’ things stay behind.',
    });
    expect(none.find((line) => line.key === 'player')).toBeUndefined();
  });

  it('says the same for a Java world going back a version, with its data packs copied', async () => {
    const got = whatWillNotComeAlong(
      await newerJava(),
      plan({
        source: {
          name: 'Snow Camp',
          edition: 'java',
          version: 'Java 99.2',
          biomesApproximate: true,
        },
        result: { name: 'Snow Camp (Java 99.1)', ...JAVA },
        carriesPlayer: true,
        copiesDatapacks: true,
      }),
      REPORT_FACTS,
    );
    expect(got.map((line) => line.key)).toEqual([
      'entities',
      'player',
      'datapacks',
      'structures',
      'insides',
      'never',
      'biomes_approximate',
    ]);
    expect(got[0]?.count).toBe(3);
    expect(got[2]?.text).toBe(
      'The data packs are copied across as they are. An older game may refuse a newer pack.',
    );
    expect(got[6]?.text).toBe(
      'This world is read as an older version than Java 99.2, so biome borders are approximate and its newest blocks become the nearest older ones.',
    );
  });

  it('says only the biomes line for a world the game upgrades by itself', async () => {
    const counts = await javaTown();
    expect(whatWillNotComeAlong(counts, plan({ runs: [] }), REPORT_FACTS)).toEqual([]);
    const got = whatWillNotComeAlong(
      counts,
      plan({
        runs: [],
        result: { name: 'Old Town', edition: 'java', version: 'Java 99.2', remakesBiomes: true },
      }),
      REPORT_FACTS,
    );
    expect(got.map((line) => line.key)).toEqual(['biomes_remade']);
  });

  it('says of a Bedrock world what its keys cannot tell', async () => {
    const got = whatWillNotComeAlong(
      await bedrockTown(3),
      plan({
        source: { name: 'Island', ...BEDROCK },
        result: {
          name: 'Island (Java 99.2)',
          edition: 'java',
          version: 'Java 99.2',
          remakesBiomes: true,
        },
        carriesPlayer: true,
      }),
      REPORT_FACTS,
    );
    expect(got.map((line) => line.key)).toEqual([
      'entities',
      'player',
      'maps',
      'structures',
      'insides',
      'never',
      'biomes_remade',
    ]);
    expect(got[0]?.count).toBe(3);
  });
});

describe('shownName', () => {
  it('gives the words of an id with capitals, and the facts’ name where they have one', () => {
    expect(shownName('minecraft:oak_stairs')).toBe('Oak Stairs');
    expect(shownName('minecraft:oak_stairs[facing=east]')).toBe('Oak Stairs');
    expect(shownName('ItemFrame')).toBe('Item Frame');
    expect(shownName('ARMOR_STAND')).toBe('Armor Stand');
    expect(shownName('my_mod:ruby_bricks')).toBe('Ruby Bricks (from My Mod)');
    expect(shownName('bedrock:biome_77')).toBe('Biome 77 (Bedrock)');
    expect(shownName('')).toBe('Something without a name');
    expect(shownName('minecraft:tnt', { 'minecraft:tnt': 'TNT' })).toBe('TNT');
  });
});
