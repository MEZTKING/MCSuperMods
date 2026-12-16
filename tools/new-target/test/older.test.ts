/**
 * `new-target --older` end to end (ADR 0158 D13 as A11 amends it) on a copy of the repository's
 * targets with fixture upstreams and no network: an older `mc-1.90.1` (the invented older test
 * version) made from the oldest current target, `mc-26.3`, with planted changes. It has its own
 * identity module, no `previous`, `support: 'older'`, its own Java and pack history, none of the
 * source's measured facts and hooks, and the change set runs from it to `mc-26.3`, written as
 * `mc-26.3`'s vendored data.
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OLDER_CHANGE_SET, type RunResult, runNewTarget } from '../make.ts';
import {
  fixtureFetcher,
  fixtureRepo,
  fixtureSyncers,
  PLANTED_FILES,
  REPO,
} from './fixture-upstream.ts';

const run = promisify(execFile);
const DATE = '2099-01-03';
const OLDER = '1.90.1';
const ID = `mc-${OLDER}`;

let root: string;
let made: RunResult;
const logs: string[] = [];
const folder = () => join(root, 'packages/targets', ID);
const text = (rel: string) => readFile(join(folder(), rel), 'utf8');
const oldest = (rel: string) => readFile(join(root, 'packages/targets/mc-26.3', rel), 'utf8');
const gone = async (path: string) => {
  await expect(stat(path)).rejects.toThrow();
};

beforeAll(async () => {
  root = await fixtureRepo({ older: true });
  made = await runNewTarget({
    root,
    mode: 'older',
    base: 'mc-26.3',
    version: OLDER,
    date: DATE,
    syncers: fixtureSyncers(join(root, 'packages/targets/mc-26.3'), {
      version: OLDER,
      type: 'release',
      older: true,
    }),
    fetcher: fixtureFetcher,
    log: (line) => logs.push(line),
  });
}, 180_000);

afterAll(async () => {
  if (root !== undefined) await rm(join(root, '..'), { recursive: true, force: true });
});

describe('--older: the target', () => {
  it('is named by its whole version and has no previous target', async () => {
    expect(made.folder).toBe(folder());
    expect(made.id).toBe(ID);
    expect(await text('src/target.ts')).not.toMatch(/^\s*previous:/m);
    expect(made.applied).toEqual(expect.arrayContaining(['previous', 'java']));
  });

  it("writes src/identity.ts with the identity facts, support: 'older' and the version JSON's Java", async () => {
    const identity = await text('src/identity.ts');
    expect(identity).toContain(`id: '${ID}',`);
    expect(identity).toContain(`mcVersion: '${OLDER}',`);
    expect(identity).toContain("support: 'older',");
    expect(identity).toContain('java: 21,');
    expect(identity).toMatch(/^ {2}folders: \{/m);
    expect(identity).toMatch(/^ {2}packFormats: \{/m);
    expect(identity).not.toMatch(/^import (?!type)/m);
  });

  it('has target.ts spread the identity, and no identity member of its own', async () => {
    const source = await text('src/target.ts');
    expect(source).toContain("import { identity } from './identity';");
    expect(source).toMatch(/export const target: Target = \{\n {2}\.\.\.identity,/);
    for (const name of [
      'id',
      'mcVersion',
      'channel',
      'java',
      'dataVersion',
      'packFormats',
      'folders',
    ]) {
      expect(source, name).not.toMatch(new RegExp(`^ {2}${name}:`, 'm'));
    }
  });

  it('exports ./identity from package.json and src/index.ts', async () => {
    const pkg = JSON.parse(await text('package.json')) as {
      name: string;
      exports: Record<string, unknown>;
    };
    expect(pkg.name).toBe(`@msm/target-${ID}`);
    expect(pkg.exports['./identity']).toEqual({
      types: './src/identity.ts',
      default: './src/identity.ts',
    });
    expect(await text('src/index.ts')).toContain("export { identity } from './identity';");
  });

  it('loads, its facts and its identity agreeing', async () => {
    const module = (await import(pathToFileURL(join(folder(), 'src/index.ts')).href)) as {
      target: Record<string, unknown>;
      identity: Record<string, unknown>;
    };
    const vendored = JSON.parse(await text('vendor/mcmeta/version.json')) as {
      data_version: number;
    };
    expect(module.target.id).toBe(ID);
    expect(module.target.support).toBe('older');
    expect(module.target.java).toBe(21);
    expect(module.target.previous).toBeUndefined();
    expect(module.target.dataVersion).toBe(vendored.data_version);
    for (const [key, value] of Object.entries(module.identity)) {
      expect(module.target[key], key).toEqual(value);
    }
  });

  it('vendors its own pack history, cut at its version, never the source copy', async () => {
    const history = JSON.parse(await text('vendor/mcmeta/versions.json')) as {
      version: string;
      releases: [string][];
    };
    expect(history.version).toBe(OLDER);
    expect(history.releases[0]?.[0]).toBe(OLDER);
    expect(history.releases.map((r) => r[0])).not.toContain('26.3');
    const source = JSON.parse(await text('vendor/mcmeta/SOURCE.json')) as {
      versions: { ref: string };
    };
    expect(source.versions.ref).toBe(`${OLDER}-summary`);
  });

  it('type-checks', async () => {
    await writeFile(
      join(folder(), 'tsconfig.check.json'),
      JSON.stringify({
        extends: './tsconfig.json',
        compilerOptions: {
          composite: false,
          declaration: false,
          declarationMap: false,
          emitDeclarationOnly: false,
          noEmit: true,
        },
      }),
    );
    const tsc = createRequire(join(REPO, 'package.json')).resolve('typescript/bin/tsc');
    const result = await run(
      process.execPath,
      [tsc, '-p', join(folder(), 'tsconfig.check.json'), '--pretty', 'false'],
      { maxBuffer: 16 * 1024 * 1024 },
    ).then(
      (r) => ({ ok: true, output: r.stdout + r.stderr }),
      (error: { stdout?: string; stderr?: string }) => ({
        ok: false,
        output: `${error.stdout ?? ''}${error.stderr ?? String(error)}`,
      }),
    );
    expect(result.output).toBe('');
    expect(result.ok).toBe(true);
  }, 180_000);
});

describe('--older: the facts the source measured are left out', () => {
  const leftOut = () => made.older?.leftOut.map((l) => l.path) ?? [];

  it("lists them from the source's target.ts, index.ts and the plugin API, facts and hooks", () => {
    expect(leftOut()).toEqual(
      expect.arrayContaining([
        'redstone',
        'worldgen.designer',
        'paper',
        'geckolib',
        'fabric',
        'loadJavaProject',
        'loadBuildingFacts',
        'loadConversionFacts',
        'loadBedrockAddonFacts',
        'loadPreviewFacts',
      ]),
    );
  });

  it('keeps the hook that reads only vendored data (the pack history)', async () => {
    expect(leftOut()).not.toContain('loadPackHistory');
    expect(await text('src/index.ts')).toContain("'loadPackHistory'");
    await stat(join(folder(), 'src/pack-history.ts'));
  });

  it('removes each from the facts and the files only they used', async () => {
    const module = (await import(pathToFileURL(join(folder(), 'src/index.ts')).href)) as {
      target: Record<string, unknown> & { worldgen: Record<string, unknown> };
    };
    for (const name of ['redstone', 'paper', 'geckolib', 'fabric', 'loadJavaProject']) {
      expect(module.target[name], name).toBeUndefined();
    }
    expect(module.target.worldgen.designer).toBeUndefined();
    expect(module.target.worldgen.featureSteps).toBeDefined();
    for (const name of ['loadPreviewFacts', 'loadBuildingFacts', 'loadBedrockAddonFacts']) {
      expect(module.target[name], name).toBeUndefined();
    }
    expect(typeof module.target.loadPackHistory).toBe('function');
    for (const rel of [
      'src/redstone.ts',
      'src/designer.ts',
      'src/java-project',
      'src/preview-facts',
      'src/building-facts',
      'src/conversion-facts',
      'src/bedrock-addon-facts',
      'test/java-project',
      'test/fixtures/java-project',
    ]) {
      await gone(join(folder(), rel));
    }
    expect(made.older?.deleted).toEqual(expect.arrayContaining(['src/java-project/']));
    const pkg = JSON.parse(await text('package.json')) as { dependencies: Record<string, string> };
    expect(pkg.dependencies['@msm/target-java-project']).toBeUndefined();
    expect(await text('tsconfig.json')).not.toContain('../java-project');
    expect(await text('src/controls.ts')).toContain('ControlFacts');
  });

  it('deletes a test that reads a left-out member through the facts, and keeps the others', async () => {
    // conversion-facts.test.ts imports only `../src/index` and calls `target.loadConversionFacts`.
    await gone(join(folder(), 'test/conversion-facts.test.ts'));
    await gone(join(folder(), 'test/target.test.ts'));
    const tests = await readdir(join(folder(), 'test'));
    expect(tests).toEqual(expect.arrayContaining(['mcmeta.test.ts']));
  });

  it("says in target.ts's header that it is an older target", async () => {
    const source = await text('src/target.ts');
    expect(source).toContain('an older target (ADR 0158)');
    expect(source).toContain('`tools/new-target --older`');
  });

  it('names each in VERIFY.md with its feature and reserve from ADR 0158 D9', async () => {
    const verify = await text('VERIFY.md');
    expect(verify).toContain('## 0. Left out: measured on mc-26.3');
    expect(verify).toMatch(
      /- \[ \] `paper` \(fact;[^)]*\): Paper server plugins; on this older version: left out \(reserve B1387\)\./,
    );
    expect(verify).toMatch(
      /- \[ \] `fabric` \(fact;[^)]*\): Fabric mods; on this older version: until B1382\./,
    );
    expect(verify).toMatch(
      /- \[ \] `loadPreviewFacts` \(hook;[^)]*\): Try it's measured blocks and redstone/,
    );
    expect(verify).toMatch(
      /- \[ \] `worldgen\.designer` \(fact;[^)]*\): The World designer; on this older version: left out \(reserve B1392\)\./,
    );
  });

  it('drafts Loom from the fabric-loom-remap marker, for B1382 only', async () => {
    const properties = await text('drafts/engine-mod.properties');
    expect(properties).toContain('loom_version=1.29.4');
    expect(properties).toContain('loom_plugin=net.fabricmc.fabric-loom-remap');
    expect(properties).toContain('java_release=21');
    expect(await text('VERIFY.md')).toContain('these drafts are for B1382 and B1374 only');
  });
});

describe('--older: the change set', () => {
  const read = async (rel: string) => JSON.parse(await oldest(rel)) as Record<string, unknown>;

  it('runs from the older target to the oldest current one', async () => {
    const set = (await read(OLDER_CHANGE_SET.changes)) as {
      from: string;
      to: string;
      changes: { id: string; what: string; from?: unknown; to?: unknown }[];
    };
    expect([set.from, set.to]).toEqual([ID, 'mc-26.3']);
    // The older plant has `fixture_block`, which 26.3 lacks: from it to 26.3 the block is
    // removed, never added.
    const block = set.changes.find((c) => c.id === 'ids:block/fixture_block');
    expect(block?.what).toBe('member-removed');
    // Its data version is lower: the value runs up.
    const data = set.changes.find((c) => c.id.endsWith('data_version'));
    expect(Number(data?.to)).toBeGreaterThan(Number(data?.from));
    expect(await oldest(OLDER_CHANGE_SET.draft)).toContain(`# Changes from ${ID} to mc-26.3`);
  });

  it("is written as the oldest target's vendored data, and nothing into the older folder", async () => {
    await read(OLDER_CHANGE_SET.additions);
    const list = (await read(OLDER_CHANGE_SET.vanillaFiles)) as {
      from: string;
      to: string;
      added: string[];
      removed: string[];
    };
    expect([list.from, list.to]).toEqual([ID, 'mc-26.3']);
    // The plant adds a file 26.3 lacks: from the older target to 26.3 it is removed.
    expect(list.removed).toContain(PLANTED_FILES.added);
    expect(list.added).toContain(PLANTED_FILES.removed);
    await gone(join(folder(), 'src/changes'));
    await gone(join(folder(), 'CHANGES-draft.md'));
    expect(made.older?.changeSetFiles).toEqual(
      expect.arrayContaining([`packages/targets/mc-26.3/${OLDER_CHANGE_SET.changes}`]),
    );
  });

  it("names B1381's hand steps in VERIFY.md and leaves mc-26.3's code alone", async () => {
    const verify = await text('VERIFY.md');
    expect(verify).toContain('## 6. The change set in mc-26.3 (ADR 0158 A6; B1381)');
    for (const step of [
      'curated.ts',
      'src/changes/index.ts',
      'src/vendored.ts',
      'src/migrate.ts',
      'src/removed-ids.ts',
      "previous: 'mc-1.90.1'",
      'loadChanges',
    ]) {
      expect(verify, step).toContain(step);
    }
    // mc-26.3's own code is as the repository has it (its `previous` names mc-1.21.11 since
    // B1381); setting it to the new target is the hand step above (B1383c).
    expect(await oldest('src/target.ts')).toBe(
      await readFile(join(REPO, 'packages/targets/mc-26.3/src/target.ts'), 'utf8'),
    );
    // Its own change set code (B1381's step from mc-1.21.11) is left as it is too.
    const changes = 'packages/targets/mc-26.3/src/changes';
    const names = (await readdir(join(REPO, changes))).sort();
    expect((await readdir(join(root, changes))).sort()).toEqual(names);
    for (const name of names) {
      expect(await readFile(join(root, changes, name), 'utf8'), name).toBe(
        await readFile(join(REPO, changes, name), 'utf8'),
      );
    }
  });
});

describe('--older: refusals', () => {
  it('refuses a source that is not the oldest current target', async () => {
    await expect(
      runNewTarget({
        root,
        mode: 'older',
        base: 'mc-26.4',
        version: '1.90.2',
        syncers: fixtureSyncers(join(root, 'packages/targets/mc-26.4'), {
          version: '1.90.2',
          type: 'release',
          older: true,
        }),
        fetcher: fixtureFetcher,
      }),
    ).rejects.toThrow(/oldest current target \(mc-26\.3\)/);
  });

  it('refuses a version that is not older, writing nothing', async () => {
    const out = await mkdtemp(join(tmpdir(), 'msm-new-target-older-'));
    try {
      const before = await readdir(join(root, 'packages/targets'));
      await expect(
        runNewTarget({
          root,
          mode: 'older',
          base: 'mc-26.3',
          version: '1.90.3',
          dryRunOut: out,
          syncers: fixtureSyncers(join(root, 'packages/targets/mc-26.3'), {
            version: '1.90.3',
            type: 'release',
          }),
          fetcher: fixtureFetcher,
        }),
      ).rejects.toThrow(/not older than mc-26\.3/);
      expect(await readdir(join(root, 'packages/targets'))).toEqual(before);
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  }, 120_000);
});
