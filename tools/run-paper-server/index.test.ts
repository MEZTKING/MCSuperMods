import { describe, expect, it } from 'vitest';
import { analyseLog, CHECKS, fillDeps, parseArgs, toolVersion, USAGE } from './index.ts';

const SHA = 'a'.repeat(64);
const base = [
  '--build',
  '12',
  '--sha256',
  SHA,
  '--datapack',
  '/out/msm_sample_game_modes.zip',
  '--checks',
  'sample-game-modes',
];
const facts = {
  minecraft: '99.1',
  packs: [{ zip: 'msm_sample_game_modes.zip', skippedFunctions: ['ns:msm_rules/signal/a'] }],
};

describe('parseArgs', () => {
  it('takes the version from the facts and the build and checksum from the command line', () => {
    const options = parseArgs([...base, '--work', '/w', '--cache', '/c', '--quiet'], facts, {
      JAVA_HOME: '/jdk',
    });
    expect(options).toMatchObject({
      minecraft: '99.1',
      build: 12,
      sha256: SHA,
      datapack: '/out/msm_sample_game_modes.zip',
      checks: 'sample-game-modes',
      workDir: '/w',
      cacheDir: '/c',
      skippedFunctions: ['ns:msm_rules/signal/a'],
      java: '/jdk/bin/java',
      memory: '2G',
      timeoutSeconds: 900,
      echo: false,
      report: undefined,
    });
  });

  it('reads fabric-facts.json too, with no skipped functions', () => {
    expect(parseArgs(base, { minecraft: '99.1' }, {}).skippedFunctions).toEqual([]);
  });

  it('refuses missing or bad values', () => {
    expect(() => parseArgs(base, {}, {})).toThrow(/names no minecraft version/);
    expect(() => parseArgs(base.slice(2), facts, {})).toThrow(/--build is required/);
    expect(() => parseArgs([...base, '--sha256', 'xyz'], facts, {})).toThrow(/64 hex/);
    expect(() => parseArgs([...base, '--checks', 'nope'], facts, {})).toThrow(
      /unknown --checks nope/,
    );
    expect(() => parseArgs([...base, '--frob'], facts, {})).toThrow(/unknown option --frob/);
    expect(() => parseArgs([...base, '--work'], facts, {})).toThrow(/--work needs a value/);
  });

  it('lists every check suite in the usage', () => {
    for (const name of Object.keys(CHECKS)) expect(USAGE).toContain(name);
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
    });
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
