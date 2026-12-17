/**
 * `new-target` end to end on a copy of the repository's targets, with fixture upstreams and no
 * network: a made `mc-99.0` type-checks and loads, a re-pin changes only vendored data, the
 * change set and the drafts, a dry run writes nothing into the repository, and `VERIFY.md`
 * lists every dated row of the base target's `CHANGES.md`.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { releaseLine } from '../derive.ts';
import { REPIN_OUTPUTS, type RunResult, runNewTarget, VANILLA_FILES_LIST } from '../make.ts';
import { changesRows } from '../verify.ts';
import {
  FIXTURE_MCDOC_REF,
  fixtureFetcher,
  fixtureRepo,
  fixtureSyncers,
  PLANTED_FILES,
  REPO,
} from './fixture-upstream.ts';

const run = promisify(execFile);
const DATE = '2099-01-02';

let root: string;
let made: RunResult;
const logs: string[] = [];

async function files(folder: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const walk = async (dir: string) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) {
        out.set(
          relative(folder, path).split(sep).join('/'),
          createHash('sha256')
            .update(await readFile(path))
            .digest('hex'),
        );
      }
    }
  };
  await walk(folder);
  return out;
}

beforeAll(async () => {
  root = await fixtureRepo();
  made = await runNewTarget({
    root,
    mode: 'new',
    base: 'mc-26.4',
    version: '99.0',
    date: DATE,
    syncers: fixtureSyncers(join(root, 'packages/targets/mc-26.4'), {
      version: '99.0',
      type: 'release',
    }),
    fetcher: fixtureFetcher,
    log: (line) => logs.push(line),
  });
}, 120_000);

afterAll(async () => {
  if (root !== undefined) await rm(join(root, '..'), { recursive: true, force: true });
});

describe('--from: a new target', () => {
  const folder = () => join(root, 'packages/targets/mc-99.0');
  const text = (rel: string) => readFile(join(folder(), rel), 'utf8');

  it('makes packages/targets/mc-99.0 with the identity facts set and the step files left out', async () => {
    expect(made.folder).toBe(folder());
    expect(made.applied).toEqual(
      expect.arrayContaining([
        'id',
        'mcVersion',
        'channel',
        'mcdocRef',
        'mcmetaRef',
        'dataVersion',
        'packFormats.data',
        'packFormats.resource',
        'previous',
      ]),
    );
    const source = await text('src/target.ts');
    expect(source).toContain("const ID = 'mc-99.0';");
    expect(source).toContain("const MC_VERSION = '99.0';");
    expect(source).toContain("previous: 'mc-26.4',");
    expect(source).toContain("channel: 'release',");
    expect(source).toContain(`mcdocRef: '${FIXTURE_MCDOC_REF}',`);
    expect(source).toContain("mcmetaRef: '99.0',");
    expect(source).not.toContain('migrateFrom');
    expect(source).not.toContain("from './migrate'");
    expect(JSON.parse(await text('package.json')).name).toBe('@msm/target-mc-99.0');
    for (const rel of ['src/migrate.ts', 'src/removed-ids.ts', 'test/migrate.test.ts']) {
      await expect(stat(join(folder(), rel))).rejects.toThrow();
    }
    await expect(stat(join(folder(), 'node_modules'))).rejects.toThrow();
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

  it('loads, with the new id, version and previous target and no migration of the old step', async () => {
    const module = (await import(pathToFileURL(join(folder(), 'src/index.ts')).href)) as {
      target: Record<string, unknown>;
    };
    expect(module.target.id).toBe('mc-99.0');
    expect(module.target.mcVersion).toBe('99.0');
    expect(module.target.previous).toBe('mc-26.4');
    expect(module.target.migrateFrom).toBeUndefined();
    const vendored = JSON.parse(await text('vendor/mcmeta/version.json')) as {
      data_version: number;
    };
    expect(module.target.dataVersion).toBe(vendored.data_version);
    const tests = (await readdir(join(folder(), 'test'))).filter((n) => n.endsWith('.test.ts'));
    // The target's own tests come along; the real-data tests run once for every target in
    // `@msm/targets` (B756), and the old step's tests stay behind.
    expect(tests).toEqual(expect.arrayContaining(['mcmeta.test.ts', 'target.test.ts']));
    expect(tests).not.toContain('migrate.test.ts');
  });

  it('recomputes the derived facts and reports the planted change', () => {
    const env = made.facts.find((f) => f.fact === 'worldgen.environmentAttributes');
    expect(env?.state).toBe('changed');
    expect(made.facts.find((f) => f.fact === 'commands.vanillaNames')?.state).toBe('same');
    expect(logs.some((l) => l.includes('worldgen.environmentAttributes'))).toBe(true);
  });

  it('writes the generated change set from the base target and its draft', async () => {
    const set = JSON.parse(await text('src/changes/generated.json')) as {
      from: string;
      to: string;
      changes: { id: string }[];
    };
    expect(set.from).toBe('mc-26.4');
    expect(set.to).toBe('mc-99.0');
    expect(set.changes.map((c) => c.id)).toContain(
      'ids:environment_attribute/visual/has_sky_occluder',
    );
    expect(await text('CHANGES-draft.md')).toContain('# Changes from mc-26.4 to mc-99.0');
    expect(await text('src/changes/generated.additions.json')).toContain('fixture_block');
  });

  it('writes the vanilla files list beside the change set from both file indexes', async () => {
    const list = JSON.parse(await text(VANILLA_FILES_LIST)) as {
      from: string;
      to: string;
      refs: { from: string; to: string };
      added: string[];
      removed: string[];
      changed: string[];
    };
    expect([list.from, list.to]).toEqual(['mc-26.4', 'mc-99.0']);
    expect(list.refs.to).toBe('99.0');
    expect(list.added).toEqual([PLANTED_FILES.added]);
    expect(list.removed).toEqual([PLANTED_FILES.removed]);
    expect(list.changed).toEqual([PLANTED_FILES.changed]);
    expect(JSON.parse(await text('vendor/mcmeta/files.json')).version).toBe('99.0');
    expect(await text('VERIFY.md')).toContain('names 1 added, 1 removed, 0 moved and 1 changed');
  });

  it('drafts the engine-mod properties and the Fabric facts, each to be verified', async () => {
    const properties = await text('drafts/engine-mod.properties');
    expect(properties).toContain('minecraft_version=99.0');
    expect(properties).toContain('loader_version=0.30.1');
    // Modrinth's build for 99.0 itself, not Fabric's Maven newest +99.0 (0.200.10; F7).
    expect(properties).toContain('fabric_api_version=0.200.9+99.0');
    expect(properties).not.toContain('Modrinth could not be read');
    expect(properties).toContain('loom_version=1.31.0');
    expect(properties).toContain('minecraft_dependency=~99.0');
    expect(properties).toContain('(verify at implementation)');
    const verify = await text('VERIFY.md');
    expect(verify).toContain('| `java` | `27` (verify at implementation)');
  });

  it("lists every dated row of the base target's CHANGES.md in VERIFY.md", async () => {
    const changes = await readFile(join(root, 'packages/targets/mc-26.4/CHANGES.md'), 'utf8');
    const verify = await text('VERIFY.md');
    const dated = changesRows(changes).filter((r) => r.dates.length > 0);
    expect(dated.length).toBeGreaterThan(40);
    for (const row of dated) expect(verify, row.fact).toContain(`- [ ] ${row.fact}:`);
    expect(verify).toContain('`pnpm --filter @msm/target-mc-99.0 test`');
    expect(verify).toContain('`fixtures/sample-mod`');
    // A plugin sample is not a project with parity checks (F11).
    expect(verify).not.toContain('sample-plugin');
    // The fixture upstream changes a vanilla noise settings file (F11).
    expect(verify).toContain('`pnpm --filter @msm/terrain test`');
    expect(verify).toContain('`pnpm --filter @msm/sim test`');
    expect(verify).toContain('### Wiring a new target');
    expect(await text('CHANGES.md')).toContain('# Target mc-99.0');
  });

  it("carries the base's record for sync-runtime-sources, and the sync's check passes over it (ADR 0157 F3)", async () => {
    const base = join(root, 'packages/targets/mc-26.4/src/java-project');
    for (const name of ['runtime-overlay.json', 'runtime-client-seams.generated.ts']) {
      expect(await text(`src/java-project/${name}`), name).toBe(
        await readFile(join(base, name), 'utf8'),
      );
    }
    expect(logs).toContain(
      "java project: client seams still mc-26.4's (engine-mod/src/mc/26.4/java/dev/mcsupermods/runtime); no engine-mod/src/mc/99.0/java/dev/mcsupermods/runtime with every seam yet",
    );
    expect(await text('VERIFY.md')).toContain(
      "`src/java-project/runtime-overlay.json` still names mc-26.4's runtime overlay (`engine-mod/src/mc/26.4/`)",
    );
    const sync = join(REPO, 'tools/sync-runtime-sources/index.ts');
    const result = await run(process.execPath, [sync, '--check', '--root', root]);
    expect(result.stdout).toBe('sync-runtime-sources: up to date\n');
  });

  it('refuses to make a target that exists', async () => {
    await expect(
      runNewTarget({
        root,
        mode: 'new',
        base: 'mc-26.4',
        version: '99.0',
        syncers: fixtureSyncers(join(root, 'packages/targets/mc-26.4'), {
          version: '99.0',
          type: 'release',
        }),
        fetcher: fixtureFetcher,
      }),
    ).rejects.toThrow(/exists/);
  });
});

describe('--repin', () => {
  it('copies the vanilla files list back with the change set (B823)', () => {
    expect(REPIN_OUTPUTS).toContain(VANILLA_FILES_LIST);
  });

  it('refuses, writing nothing, when the new file index cannot be read', async () => {
    const folder = join(root, 'packages/targets/mc-26.4');
    const before = await files(folder);
    const pinned = (
      JSON.parse(await readFile(join(folder, 'vendor/mcmeta/version.json'), 'utf8')) as {
        id: string;
      }
    ).id;
    const version = `${releaseLine(pinned)}-pre-9`;
    await expect(
      runNewTarget({
        root,
        mode: 'repin',
        base: 'mc-26.4',
        version,
        date: DATE,
        mcdocRef: FIXTURE_MCDOC_REF,
        syncers: fixtureSyncers(folder, { version, type: 'snapshot' }, { fileIndex: false }),
        fetcher: fixtureFetcher,
      }),
    ).rejects.toThrow(/generated\.vanilla-files\.json stale/);
    expect(await files(folder)).toEqual(before);
  }, 120_000);

  it('changes only the vendored data, the generated change set and the drafts', async () => {
    const folder = join(root, 'packages/targets/mc-26.4');
    const before = await files(folder);
    const pinned = (
      JSON.parse(await readFile(join(folder, 'vendor/mcmeta/version.json'), 'utf8')) as {
        id: string;
      }
    ).id;
    const version = `${releaseLine(pinned)}-pre-1`;
    const result = await runNewTarget({
      root,
      mode: 'repin',
      base: 'mc-26.4',
      version,
      date: DATE,
      mcdocRef: FIXTURE_MCDOC_REF,
      syncers: fixtureSyncers(folder, { version, type: 'snapshot' }),
      fetcher: fixtureFetcher,
    });
    expect(result.folder).toBe(folder);
    const after = await files(folder);
    const touched = [...new Set([...before.keys(), ...after.keys()])].filter(
      (rel) => before.get(rel) !== after.get(rel),
    );
    expect(touched.length).toBeGreaterThan(3);
    const allowed = [
      /^vendor\//,
      /^src\/changes\/generated(\.additions|\.vanilla-files)?\.json$/,
      /^CHANGES-draft\.md$/,
      /^VERIFY\.md$/,
      /^drafts\//,
    ];
    for (const rel of touched)
      expect(
        allowed.some((re) => re.test(rel)),
        rel,
      ).toBe(true);
    expect(after.get('src/target.ts')).toBe(before.get('src/target.ts'));
    const set = JSON.parse(await readFile(join(folder, 'src/changes/generated.json'), 'utf8')) as {
      from: string;
      to: string;
    };
    expect([set.from, set.to]).toEqual(['mc-26.3', 'mc-26.4']);
    expect(touched).toContain(`drafts/since-${pinned}.md`);
    expect(touched).toContain(VANILLA_FILES_LIST);
    const list = JSON.parse(await readFile(join(folder, VANILLA_FILES_LIST), 'utf8')) as {
      from: string;
      to: string;
      refs: { from: string; to: string };
      added: string[];
    };
    expect([list.from, list.to, list.refs.to]).toEqual(['mc-26.3', 'mc-26.4', version]);
    expect(list.added).toContain(PLANTED_FILES.added);
    const verify = await readFile(join(folder, 'VERIFY.md'), 'utf8');
    expect(verify).toContain('Re-pinned by `tools/new-target`');
    expect(verify).toMatch(/- \[ \] `neoforge`: still the pin of 26\.4, /);
    // The re-pinned line keeps its NeoForge facts, so the draft keeps their keys (ADR 0159 F11).
    const properties = await readFile(join(folder, 'drafts/engine-mod.properties'), 'utf8');
    expect(properties).toMatch(/^neoforge_version=26\.4\.\S+$/m);
    expect(properties).toMatch(/^moddev_version=\S+$/m);
    // The fixture fetcher knows no Fabric build for this version: said, and the run went on.
    expect(verify).toMatch(/`fabric\.loader` \| not read/);
  }, 120_000);
});

describe('--dry-run', () => {
  it('writes the folder outside the repository and nothing into it', async () => {
    const out = await mkdtemp(join(tmpdir(), 'msm-new-target-dry-'));
    try {
      const before = await readdir(join(root, 'packages/targets'));
      const result = await runNewTarget({
        root,
        mode: 'new',
        base: 'mc-26.4',
        version: '99.1-pre-1',
        date: DATE,
        dryRunOut: out,
        syncers: fixtureSyncers(join(root, 'packages/targets/mc-26.4'), {
          version: '99.1-pre-1',
          type: 'snapshot',
        }),
        fetcher: fixtureFetcher,
      });
      expect(result.folder).toBe(join(out, 'mc-99.1'));
      expect(await readdir(join(root, 'packages/targets'))).toEqual(before);
      const source = await readFile(join(result.folder, 'src/target.ts'), 'utf8');
      expect(source).toContain("channel: 'snapshot',");
      expect(await readFile(join(result.folder, 'drafts/engine-mod.properties'), 'utf8')).toContain(
        'minecraft_dependency=>=99.1- <99.2-',
      );
      // NeoForge's pin names the base's version (ADR 0159 D1): left out, with a VERIFY.md step.
      expect(source).not.toMatch(/^ {2}neoforge: /m);
      expect(await readFile(join(result.folder, 'src/index.ts'), 'utf8')).not.toContain(
        'loadNeoForgeFacts',
      );
      await expect(stat(join(result.folder, 'src/neoforge-facts.ts'))).rejects.toThrow();
      // So the draft's NeoForge keys are blank, as check 6 asks of a line without the facts.
      expect(await readFile(join(result.folder, 'drafts/engine-mod.properties'), 'utf8')).toMatch(
        /^neoforge_version=$/m,
      );
      expect(source).toContain('geckolib: {');
      const verify = await readFile(join(result.folder, 'VERIFY.md'), 'utf8');
      expect(verify).toContain("- [ ] `neoforge`: left out of the copy (mc-26.4's pin names");
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  }, 120_000);

  it('refuses an output folder inside the repository', async () => {
    await expect(
      runNewTarget({
        root,
        mode: 'new',
        base: 'mc-26.4',
        version: '99.2',
        dryRunOut: join(root, 'out'),
        syncers: fixtureSyncers(join(root, 'packages/targets/mc-26.4'), {
          version: '99.2',
          type: 'release',
        }),
        fetcher: fixtureFetcher,
      }),
    ).rejects.toThrow(/outside the repository/);
  });
});
