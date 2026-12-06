import { describe, expect, it } from 'vitest';
import {
  analyseLog,
  CHECKS,
  type FactsFile,
  fillDeps,
  LOAD_REPORT,
  parseArgs,
  toolVersion,
  USAGE,
} from './index.ts';

const SHA = 'a'.repeat(64);
const base = ['--checks', 'sample-game-modes'];
const facts = {
  minecraft: '99.1',
  build: 12,
  sha256: SHA.toUpperCase(),
  api: '99.1.build.12-stable',
  jar: 'ns-1.0.0-paper.jar',
  mod: 'ns',
};
/** The facts without one key. */
function without(key: keyof typeof facts): FactsFile {
  const copy: FactsFile = { ...facts };
  delete copy[key];
  return copy;
}
const packs = {
  packs: [{ zip: 'msm_sample_game_modes.zip', skippedFunctions: ['ns:msm_rules/signal/a'] }],
};

describe('parseArgs', () => {
  it('takes the version, the build and its checksum from the facts, and the plugin beside them', () => {
    const options = parseArgs(
      [...base, '--work', '/w', '--cache', '/c', '--quiet'],
      facts,
      { JAVA_HOME: '/jdk' },
      { factsPath: '/out/paper-facts.json' },
    );
    expect(options).toMatchObject({
      minecraft: '99.1',
      build: 12,
      sha256: SHA,
      plugin: '/out/ns-1.0.0-paper.jar',
      datapack: undefined,
      mod: 'ns',
      checks: 'sample-game-modes',
      workDir: '/w',
      cacheDir: '/c',
      skippedFunctions: [],
      java: '/jdk/bin/java',
      memory: '2G',
      timeoutSeconds: 900,
      echo: false,
      report: undefined,
    });
    expect(parseArgs([...base, '--plugin', '/x.jar'], facts, {}).plugin).toBe('/x.jar');
  });

  it('runs a plain data pack with the skipped functions of the packs.json beside it', () => {
    const options = parseArgs(
      [...base, '--datapack', '/out/msm_sample_game_modes.zip'],
      facts,
      {},
      { factsPath: '/out/paper-facts.json', packs },
    );
    expect(options).toMatchObject({
      plugin: undefined,
      datapack: '/out/msm_sample_game_modes.zip',
      skippedFunctions: ['ns:msm_rules/signal/a'],
    });
    expect(
      parseArgs([...base, '--datapack', '/out/other.zip'], facts, {}, { packs }).skippedFunctions,
    ).toEqual([]);
  });

  it('refuses missing or bad values', () => {
    expect(() => parseArgs(base, without('minecraft'), {})).toThrow(/names no minecraft version/);
    expect(() => parseArgs(base, { minecraft: '99.1' }, {})).toThrow(/names no Paper build/);
    expect(() => parseArgs(base, { ...facts, sha256: 'xyz' }, {})).toThrow(/64 hex/);
    expect(() => parseArgs(base, without('jar'), {})).toThrow(/--plugin or --datapack is required/);
    expect(() =>
      parseArgs([...base, '--plugin', 'a.jar', '--datapack', 'b.zip'], facts, {}),
    ).toThrow(/not both/);
    expect(() => parseArgs(['--checks', 'nope'], facts, {})).toThrow(/unknown --checks nope/);
    expect(() => parseArgs([...base, '--build', '12'], facts, {})).toThrow(
      /unknown option --build/,
    );
    expect(() => parseArgs([...base, '--work'], facts, {})).toThrow(/--work needs a value/);
  });

  it("runs the community games' suites from the facts' games list, each with its own jar and mod", () => {
    const games = {
      ...facts,
      games: [
        { suite: 'lifesteal', mod: 'msm_sample_lifesteal', jar: 'msm_sample_lifesteal-paper.jar' },
        { suite: 'spleef', mod: 'msm_sample_spleef', jar: 'msm_sample_spleef-paper.jar' },
        {
          suite: 'game-night-menu',
          mod: 'msm_sample_game_night',
          jar: 'msm_sample_game_night_menu-paper.jar',
        },
      ],
    };
    const all = parseArgs(
      ['--checks', 'sample-community-games'],
      games,
      {},
      { factsPath: '/out/paper-facts.json' },
    );
    expect(all.suites).toEqual([
      {
        name: 'lifesteal',
        plugin: '/out/msm_sample_lifesteal-paper.jar',
        datapack: undefined,
        mod: 'msm_sample_lifesteal',
      },
      {
        name: 'spleef',
        plugin: '/out/msm_sample_spleef-paper.jar',
        datapack: undefined,
        mod: 'msm_sample_spleef',
      },
      {
        name: 'game-night-menu',
        plugin: '/out/msm_sample_game_night_menu-paper.jar',
        datapack: undefined,
        mod: 'msm_sample_game_night',
      },
    ]);
    expect(all.mod).toBe('msm_sample_lifesteal');
    const two = parseArgs(
      ['--checks', 'spleef,sample-game-modes'],
      games,
      {},
      { factsPath: '/out/f.json' },
    );
    expect(two.suites.map((x) => [x.name, x.mod])).toEqual([
      ['spleef', 'msm_sample_spleef'],
      ['sample-game-modes', 'ns'],
    ]);
    expect(() => parseArgs(['--checks', 'uhc'], games, {})).toThrow(/games list has no uhc/);
    expect(() =>
      parseArgs(['--checks', 'spleef,lifesteal', '--plugin', '/x.jar'], games, {}),
    ).toThrow(/go with one suite/);
    expect(() => parseArgs(['--checks', 'sample-community-games'], facts, {})).toThrow(
      /names no suite/,
    );
  });

  it('splits the suites into disjoint shards that cover them', () => {
    const games = {
      ...facts,
      games: ['lifesteal', 'manhunt', 'spleef', 'uhc', 'parkour'].map((suite) => ({
        suite,
        mod: suite,
        jar: `${suite}.jar`,
      })),
    };
    const shard = (k: string) =>
      parseArgs(['--checks', 'sample-community-games', '--shard', k], games, {}).suites.map(
        (x) => x.name,
      );
    expect(shard('1/2')).toEqual(['lifesteal', 'spleef', 'parkour']);
    expect(shard('2/2')).toEqual(['manhunt', 'uhc']);
    expect(shard('1/1')).toHaveLength(5);
    for (const bad of ['0/2', '3/2', '1', 'a/b'])
      expect(() => shard(bad)).toThrow(/--shard must be k\/n/);
    expect(() => parseArgs(['--checks', 'spleef', '--shard', '2/2'], games, {})).toThrow(
      /leaves no suite/,
    );
  });

  it('makes the ground games on a flat world and the island games in their own world types', () => {
    for (const [name, suite] of Object.entries(CHECKS)) {
      if (suite.game !== true) continue;
      expect(suite.properties, name).toContain('enable-command-block=true');
    }
    expect(CHECKS.spleef?.levelType).toBe('minecraft:flat');
    expect(CHECKS.spleef?.properties).toContain('generate-structures=false');
    expect(CHECKS.skyblock?.levelType).toBe('msm_sample_skyblock:sky_survival');
    expect(CHECKS['one-block']?.levelType).toBe('msm_sample_one_block:one_block');
    expect(CHECKS['sample-game-modes']?.game).toBeUndefined();
    // Nineteen projects; the game night's two jars are two suites.
    expect(Object.values(CHECKS).filter((x) => x.game === true)).toHaveLength(20);
  });

  it('lists every check suite in the usage', () => {
    for (const name of Object.keys(CHECKS)) expect(USAGE).toContain(name);
    expect(USAGE).toContain('sample-community-games');
    expect(USAGE).toContain('--shard');
  });
});

describe('analyseLog', () => {
  const done = '[12:00:26 INFO]: Done (26.34s)! For help, type "help"';

  it('passes a clean start and lets the skipped functions fail to load', () => {
    const analysis = analyseLog(
      [
        '[12:00:11 ERROR]: Failed to load function ns:msm_rules/signal/a',
        'java.util.concurrent.CompletionException: ...',
        '[12:00:11 WARN]: **** SERVER IS RUNNING IN OFFLINE/INSECURE MODE!',
        done,
      ],
      ['ns:msm_rules/signal/a'],
    );
    expect(analysis).toEqual({
      failures: [],
      failedFunctions: ['ns:msm_rules/signal/a'],
      doneSeconds: 26.34,
      loadReport: undefined,
    });
  });

  it("with a plugin, needs the runtime's load report for its mod", () => {
    const report =
      '[12:56:30 INFO]: [msm_sample_game_modes] [msm_paper] msm_sample_game_modes: pack on, 1 command, 1 signal';
    const ok = analyseLog([report, done], [], 'msm_sample_game_modes');
    expect(ok.failures).toEqual([]);
    expect(ok.loadReport).toBe('msm_sample_game_modes: pack on, 1 command, 1 signal');
    expect(analyseLog([report, done], [], true).failures).toEqual([]);
    expect(analyseLog([done], [], 'msm_sample_game_modes').failures).toEqual([
      'the Paper runtime never logged its load report ("[msm_paper] msm_sample_game_modes: pack on, ...")',
    ]);
    expect(analyseLog([report, done], [], 'other').failures).toHaveLength(1);
    expect(
      LOAD_REPORT.exec('[x] [msm_paper] m: pack on, 12 commands, 3 signals (after a reload)')?.[0],
    ).toBe('m: pack on, 12 commands, 3 signals');
  });

  it('fails on another function, an error line, a runtime error and no Done', () => {
    const analysis = analyseLog(
      [
        '[12:00:11 ERROR]: Failed to load function ns:other',
        '[12:00:12 ERROR]: Something broke',
        '[12:00:13 ERROR]: [msm_paper] could not read msm/ns/paper/game.json',
        "[12:00:14 INFO]: Couldn't load tag ns:x as it is missing following references: y",
      ],
      [],
    );
    expect(analysis.doneSeconds).toBeUndefined();
    expect(analysis.failures).toEqual([
      'the server never logged "Done (" (it did not finish starting)',
      'a function failed to load: ns:other',
      'log: [12:00:12 ERROR]: Something broke',
      'runtime error: [12:00:13 ERROR]: [msm_paper] could not read msm/ns/paper/game.json',
      "log: [12:00:14 INFO]: Couldn't load tag ns:x as it is missing following references: y",
    ]);
  });
});

describe('the network the tool uses', () => {
  it('sends the User-Agent on every request', async () => {
    const seen: (string | null)[] = [];
    const fake: typeof fetch = async (_input, init) => {
      seen.push(new Headers(init?.headers).get('User-Agent'));
      return new Response('{"ok":1}', { status: 200 });
    };
    const deps = fillDeps('MCSuperMods-ci/9.9.9 (+https://github.com/MEZTKING/MCSuperMods)', fake);
    expect(await deps.getJson('https://fill.papermc.io/x')).toEqual({ ok: 1 });
    expect((await deps.getBytes('https://fill-data.papermc.io/y')).length).toBe(8);
    expect(seen).toEqual([
      'MCSuperMods-ci/9.9.9 (+https://github.com/MEZTKING/MCSuperMods)',
      'MCSuperMods-ci/9.9.9 (+https://github.com/MEZTKING/MCSuperMods)',
    ]);
  });

  it("takes the root package's version, else the app's", () => {
    const files: Record<string, string> = {
      '../../package.json': '{"name":"root"}',
      '../../app/package.json': '{"version":"1.5.20"}',
    };
    expect(toolVersion((path) => files[path])).toBe('1.5.20');
    expect(toolVersion(() => '{"version":"2.0.0"}')).toBe('2.0.0');
    expect(toolVersion(() => undefined)).toBe('0.0.0');
  });
});
