import { describe, expect, it } from 'vitest';
import {
  CHECKS,
  checkDatapackRun,
  datapackChecks,
  INSTRUMENT,
  KILL,
  NEW_TRADE_CHECK,
  parseDatapackArgs,
  READY,
  serverDownload,
  setupCommands,
  testCount,
  VERSION_MANIFEST_URL,
  versionEntry,
  WOLF_VARIANT,
} from './vanilla-datapack.ts';

const ZIP = 'msm-sample-data-pack-x.zip';
const ENABLED = `[01:30:22] [Server thread/INFO]: System chat: There are 2 data pack(s) enabled: [vanilla (built-in)], [file/${ZIP} (world)]`;
const ALL = {
  'zombie villagers in all': 40,
  'zombie villagers with the new trade': 24,
  'zombie villagers with the vanilla arrow trade': 16,
  'wolves of the sample variant': 1,
  'goat horns of the sample call': 1,
};

describe('parseDatapackArgs', () => {
  it('takes the version and the zip beside the facts file, flags over them', () => {
    const options = parseDatapackArgs(
      ['--facts', '/out/server-facts.json'],
      { minecraft: '1.0', zip: ZIP },
      '/out/server-facts.json',
      { JAVA_HOME: '/jdk' },
    );
    expect(options).toMatchObject({
      minecraft: '1.0',
      villagerTrades: true,
      villagers: 40,
      timeoutSeconds: 600,
    });
    expect(options.zip.replaceAll('\\', '/')).toBe(`/out/${ZIP}`);
    expect(options.java.replaceAll('\\', '/')).toBe('/jdk/bin/java');
    expect(
      parseDatapackArgs(
        ['--zip', 'other.zip', '--minecraft', '2.0', '--villagers', '8'],
        { minecraft: '1.0', zip: ZIP },
        '/out/server-facts.json',
      ),
    ).toMatchObject({ zip: 'other.zip', minecraft: '2.0', villagers: 8, java: 'java' });
  });

  it('reads from the facts whether the zip holds the trade (absent: it does)', () => {
    const facts = { minecraft: '1.0', zip: ZIP };
    expect(parseDatapackArgs([], facts, '/f.json').villagerTrades).toBe(true);
    expect(
      parseDatapackArgs([], { ...facts, villagerTrades: true }, '/f.json').villagerTrades,
    ).toBe(true);
    expect(
      parseDatapackArgs([], { ...facts, villagerTrades: false }, '/f.json').villagerTrades,
    ).toBe(false);
  });

  it('rejects missing, unknown and bad options', () => {
    expect(() => parseDatapackArgs([], { zip: ZIP }, '/f.json')).toThrow(/--minecraft/);
    expect(() => parseDatapackArgs([], { minecraft: '1.0' }, '/f.json')).toThrow(/--zip/);
    expect(() => parseDatapackArgs(['--jar', 'a'], { minecraft: '1.0', zip: ZIP })).toThrow(
      /Unknown option --jar/,
    );
    expect(() =>
      parseDatapackArgs(['--villagers', '0'], { minecraft: '1.0', zip: ZIP }, '/f.json'),
    ).toThrow(/1 or more/);
  });
});

describe("Mojang's metadata", () => {
  it('finds the version and its server download', () => {
    const manifest = {
      versions: [
        { id: '2.0', url: 'https://example.invalid/2.json', sha1: 'b' },
        { id: '1.0', url: 'https://example.invalid/1.json', sha1: 'a' },
      ],
    };
    expect(versionEntry(manifest, '1.0')).toEqual({
      url: 'https://example.invalid/1.json',
      sha1: 'a',
    });
    expect(() => versionEntry(manifest, '3.0')).toThrow(/lists no 3\.0/);
    expect(
      serverDownload(
        { downloads: { server: { url: 'https://example.invalid/s.jar', sha1: 'c' } } },
        '1.0',
      ),
    ).toEqual({ url: 'https://example.invalid/s.jar', sha1: 'c' });
    expect(() => serverDownload({ downloads: {} }, '1.0')).toThrow(/no dedicated server/);
    expect(VERSION_MANIFEST_URL).toMatch(/^https:\/\/piston-meta\.mojang\.com\//);
  });
});

describe('the console script', () => {
  it('summons the villagers and has the zombie kill them on hard', () => {
    const commands = setupCommands(3);
    expect(commands[0]).toBe('difficulty hard');
    expect(
      commands.filter((command) => command.startsWith('summon minecraft:villager')),
    ).toHaveLength(3);
    // The kill is sent apart, after polling until `@e` sees every fletcher and the zombie.
    expect(commands.some((command) => command.includes('damage'))).toBe(false);
    expect(KILL).toMatch(
      /^execute as @e\[type=minecraft:villager\] run damage .* by @e\[tag=msm_killer/,
    );
    expect(READY.map(([, command]) => command)).toEqual([
      'execute if entity @e[type=minecraft:villager]',
      'execute if entity @e[type=minecraft:zombie,tag=msm_killer]',
      'execute if entity @e[type=minecraft:wolf,tag=msm_wolf]',
      'execute if entity @e[type=minecraft:item,tag=msm_horn]',
    ]);
    expect(commands.some((command) => command.includes('Tags:["msm_horn"]'))).toBe(true);
    // The clock stops at midnight before any mob exists, so no zombie villager burns.
    const summon = commands.findIndex((command) => command.startsWith('summon'));
    expect(commands.indexOf('gamerule advance_time false')).toBeLessThan(summon);
    expect(commands.indexOf('time set midnight')).toBeLessThan(summon);
    expect(commands.indexOf('time set midnight')).toBeGreaterThan(0);
    expect(CHECKS.map(([name]) => name)).toEqual(Object.keys(ALL));
    expect(CHECKS[1]?.[1]).toContain('minecraft:spectral_arrow');
    // The wolf and the horn name the sample's registry entries, found again by those ids.
    expect(commands.filter((command) => command.includes(`"${WOLF_VARIANT}"`))).toHaveLength(1);
    expect(commands.filter((command) => command.includes(`"${INSTRUMENT}"`))).toHaveLength(1);
    expect(CHECKS[3]?.[1]).toContain(`variant:"${WOLF_VARIANT}"`);
    expect(CHECKS[4]?.[1]).toContain(`"minecraft:instrument":"${INSTRUMENT}"`);
  });

  it("leaves out only the new trade's check where the zip holds no trade", () => {
    expect(datapackChecks(true)).toBe(CHECKS);
    expect(NEW_TRADE_CHECK).toBe(CHECKS[1]?.[0]);
    expect(datapackChecks(false).map(([name]) => name)).toEqual(
      Object.keys(ALL).filter((name) => name !== NEW_TRADE_CHECK),
    );
  });

  it('reads the counts of both message forms', () => {
    expect(testCount('[x] [Server thread/INFO]: System chat: Test passed. Count: 24')).toBe(24);
    expect(testCount('[x] [Server thread/INFO]: Test passed, count: 3')).toBe(3);
    expect(testCount('[x] [Server thread/INFO]: System chat: Test failed')).toBe(0);
    expect(testCount('[x] [Server thread/INFO]: Summoned new Villager')).toBe(undefined);
  });
});

describe('checkDatapackRun', () => {
  it('asks no new trade of a zip without one, but every other count', () => {
    const { [NEW_TRADE_CHECK]: _, ...withoutTrade } = ALL;
    expect(checkDatapackRun([ENABLED], ZIP, withoutTrade, datapackChecks(false)).ok).toBe(true);
    expect(checkDatapackRun([ENABLED], ZIP, withoutTrade).failures).toEqual([
      `no answer to the check of ${NEW_TRADE_CHECK}`,
    ]);
    expect(
      checkDatapackRun(
        [ENABLED],
        ZIP,
        { ...withoutTrade, 'zombie villagers with the vanilla arrow trade': 0 },
        datapackChecks(false),
      ).failures,
    ).toEqual(['none found: zombie villagers with the vanilla arrow trade (count 0)']);
  });

  it('passes with the pack enabled, every count above zero and a clean log', () => {
    expect(checkDatapackRun([ENABLED], ZIP, ALL)).toEqual({ ok: true, failures: [], counts: ALL });
  });

  it("ignores vanilla's own dungeon spawner message, but no other ERROR line", () => {
    const spawner =
      '[20:28:56] [Worker-Main-3/ERROR]: Failed to fetch mob spawner entity at (56, -45, 0)';
    expect(checkDatapackRun([ENABLED, spawner], ZIP, ALL).ok).toBe(true);
    const other =
      '[20:28:56] [Worker-Main-3/ERROR]: Failed to fetch something else at (56, -45, 0)';
    expect(checkDatapackRun([ENABLED, other], ZIP, ALL).failures).toEqual([`log: ${other}`]);
  });

  it('fails on a missing pack, a zero or missing count and load errors', () => {
    const outcome = checkDatapackRun(
      [
        ENABLED.replace(`file/${ZIP}`, 'file/other.zip'),
        "[x] [Server thread/ERROR]: Couldn't load tag minecraft:x",
      ],
      ZIP,
      {
        'zombie villagers in all': 40,
        'zombie villagers with the new trade': 0,
        'zombie villagers with the vanilla arrow trade': 3,
        'wolves of the sample variant': 1,
      },
    );
    expect(outcome.ok).toBe(false);
    expect(outcome.failures).toEqual([
      `the data pack file/${ZIP} is not listed as enabled`,
      "log: [x] [Server thread/ERROR]: Couldn't load tag minecraft:x",
      'none found: zombie villagers with the new trade (count 0)',
      'no answer to the check of goat horns of the sample call',
    ]);
  });
});
