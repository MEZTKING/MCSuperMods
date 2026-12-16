import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { builtInTargets } from '@msm/targets';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  listedVersions,
  neoforgeVersions,
  stageNeoForgeRuntimeJars,
  stagePaperJars,
  stageRhinoJar,
  stageRuntimeJars,
  // @ts-expect-error The staging script is plain JavaScript without declarations.
} from '../scripts/stage-runtime.mjs';
import {
  paperRuntimeJarVersionKey as paperJarVersionKey,
  stagedPaperRuntimeJarName as stagedPaperJarName,
} from '../src/main/platform/runtime-jar';

let temp: string;
let libs: string;
let versions: string;
let out: string;

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-stage-runtime-'));
  libs = join(temp, 'engine-mod', 'build', 'libs');
  versions = join(temp, 'engine-mod', 'versions');
  out = join(temp, 'app', 'build', 'runtime');
  await mkdir(libs, { recursive: true });
  await mkdir(versions, { recursive: true });
  await writeFile(join(versions, '26.3.properties'), 'minecraft_version=26.3\n');
  await writeFile(join(versions, '26.4.properties'), 'minecraft_version=26.4-snapshot-7\n');
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

async function jar(name: string, seconds: number, contents = name): Promise<void> {
  const path = join(libs, name);
  await writeFile(path, contents);
  await utimes(path, seconds, seconds);
}

describe('stage-runtime', () => {
  it('lists the versions of engine-mod/versions', () => {
    expect(listedVersions(versions)).toEqual(['26.3', '26.4']);
    expect(listedVersions(join(temp, 'missing'))).toEqual([]);
  });

  it('stages the newest jar of each version as msm_runtime-mc-<mc>.jar', async () => {
    await jar('msm_runtime-0.6.0+mc26.3.jar', 1000, 'old 26.3');
    await jar('msm_runtime-0.6.1+mc26.3.jar', 2000, 'new 26.3');
    await jar('msm_runtime-0.6.1+mc26.3-sources.jar', 3000);
    await jar('msm_runtime-0.6.1+mc26.4.jar', 2000, 'new 26.4');
    // A jar staged by an earlier run (the pre-ADR 0038 name) is removed.
    await mkdir(out, { recursive: true });
    await writeFile(join(out, 'msm_runtime.jar'), 'stale');
    const result = await stageRuntimeJars({ libsDir: libs, versionsDir: versions, outDir: out });
    expect(result.missing).toEqual([]);
    expect(result.staged.map((entry: { version: string }) => entry.version)).toEqual([
      '26.3',
      '26.4',
    ]);
    expect((await readdir(out)).sort()).toEqual([
      'msm_runtime-mc-26.3.jar',
      'msm_runtime-mc-26.4.jar',
    ]);
    expect(await readFile(join(out, 'msm_runtime-mc-26.3.jar'), 'utf8')).toBe('new 26.3');
    expect(await readFile(join(out, 'msm_runtime-mc-26.4.jar'), 'utf8')).toBe('new 26.4');
  });

  it('reports the versions without a jar', async () => {
    await jar('msm_runtime-0.6.1+mc26.3.jar', 1000);
    const result = await stageRuntimeJars({ libsDir: libs, versionsDir: versions, outDir: out });
    expect(result.missing).toEqual(['26.4']);
    expect(await readdir(out)).toEqual(['msm_runtime-mc-26.3.jar']);
  });

  it('exits non-zero with --require when a listed version has no jar, zero without it', async () => {
    // A copy of the script and its import in a temporary checkout layout (app/ next to
    // engine-mod/), with the wrapper present and only the 26.3 jar built.
    const appDir = join(temp, 'app');
    const here = resolve(__dirname, '..');
    await mkdir(join(appDir, 'scripts'), { recursive: true });
    await mkdir(join(appDir, 'src', 'main', 'platform'), { recursive: true });
    await writeFile(
      join(appDir, 'scripts', 'stage-runtime.mjs'),
      await readFile(join(here, 'scripts', 'stage-runtime.mjs')),
    );
    await writeFile(
      join(appDir, 'src', 'main', 'platform', 'runtime-jar.ts'),
      await readFile(join(here, 'src', 'main', 'platform', 'runtime-jar.ts')),
    );
    await writeFile(join(appDir, 'package.json'), JSON.stringify({ version: '0.6.1' }));
    const engineMod = join(temp, 'engine-mod');
    await mkdir(join(engineMod, 'gradle', 'wrapper'), { recursive: true });
    await writeFile(join(engineMod, 'gradle', 'wrapper', 'gradle-wrapper.jar'), 'jar');
    await writeFile(join(engineMod, 'gradlew'), '#!/bin/sh');
    await writeFile(join(engineMod, 'gradlew.bat'), '@rem');
    await jar('msm_runtime-0.6.1+mc26.3.jar', 1000);
    const run = (...args: string[]) =>
      spawnSync(process.execPath, [join(appDir, 'scripts', 'stage-runtime.mjs'), ...args], {
        encoding: 'utf8',
      });
    const required = run('--require');
    expect(required.status).toBe(1);
    expect(required.stderr).toContain('no msm_runtime jar for Minecraft 26.4');
    const lenient = run();
    expect(lenient.status).toBe(0);
    expect(lenient.stderr).toContain('no msm_runtime jar for Minecraft 26.4');
    expect((await readdir(out)).sort()).toEqual(['gradle-wrapper', 'msm_runtime-mc-26.3.jar']);
    await jar('msm_runtime-0.6.1+mc26.4.jar', 1000);
    expect(run('--require').status).toBe(0);
  });
});

// The Paper runtime (ADR 0134, B781): engine-paper/build/libs/msm_paper-<version>+mc<mc>.jar is
// staged as msm_paper-mc-<mc>.jar beside the Fabric runtime, never under an msm_runtime name.
describe('stage-runtime: the repository', () => {
  // `--require` stages one runtime jar for each version engine-mod/versions lists, so every
  // built-in target with Fabric facts, an older one too (B1382), ships its runtime.
  it('lists a runtime version for every built-in target with Fabric facts', () => {
    const listed = listedVersions(
      resolve(import.meta.dirname, '..', '..', 'engine-mod', 'versions'),
    );
    const withFabric = builtInTargets
      .filter((bundle) => bundle.target.fabric !== undefined)
      .map((bundle) => bundle.target.id.replace(/^mc-/, ''));
    expect(
      withFabric.some((key) =>
        builtInTargets.some((b) => b.target.id === `mc-${key}` && b.target.support === 'older'),
      ),
    ).toBe(true);
    for (const key of withFabric) expect(listed, key).toContain(key);
  });
});

// The NeoForge runtime (ADR 0159 D4, D6; B1411): engine-mod/neoforge/build/libs/
// msm_runtime-<version>+mc<mc>-neoforge.jar is staged as msm_runtime-neoforge-mc-<mc>.jar beside
// the Fabric runtime, for every version of engine-mod/versions with a neoforge_version.
describe('stage-runtime: the NeoForge runtime', () => {
  let neoforgeLibs: string;

  beforeEach(async () => {
    neoforgeLibs = join(temp, 'engine-mod', 'neoforge', 'build', 'libs');
    await mkdir(neoforgeLibs, { recursive: true });
    await writeFile(
      join(versions, '26.3.properties'),
      'minecraft_version=26.3\nneoforge_version=99.0.1-beta\n',
    );
    // A version without a NeoForge build: its neoforge_version is blank.
    await writeFile(
      join(versions, '1.90.1.properties'),
      'minecraft_version=1.90.1\nneoforge_version=\n',
    );
  });

  async function neoforgeJar(name: string, seconds: number, contents = name): Promise<void> {
    const path = join(neoforgeLibs, name);
    await writeFile(path, contents);
    await utimes(path, seconds, seconds);
  }

  it('lists only the versions with a neoforge_version', () => {
    expect(listedVersions(versions)).toEqual(['1.90.1', '26.3', '26.4']);
    expect(neoforgeVersions(versions)).toEqual(['26.3']);
    expect(neoforgeVersions(join(temp, 'missing'))).toEqual([]);
  });

  it('stages the newest NeoForge jar of each version and never a Fabric jar', async () => {
    await neoforgeJar('msm_runtime-0.6.0+mc26.3-neoforge.jar', 1000, 'old nf');
    await neoforgeJar('msm_runtime-0.6.1+mc26.3-neoforge.jar', 2000, 'new nf');
    await neoforgeJar('msm_runtime-0.6.1+mc26.3-neoforge-sources.jar', 3000);
    await neoforgeJar('msm_runtime-0.6.1+mc26.3.jar', 4000, 'a Fabric jar in the wrong folder');
    await mkdir(out, { recursive: true });
    await writeFile(join(out, 'msm_runtime-neoforge-mc-26.2.jar'), 'stale nf');
    await writeFile(join(out, 'msm_runtime-mc-26.3.jar'), 'fabric runtime');
    const result = await stageNeoForgeRuntimeJars({
      libsDir: neoforgeLibs,
      versionsDir: versions,
      outDir: out,
    });
    expect(result.missing).toEqual([]);
    expect(result.staged.map((entry: { version: string }) => entry.version)).toEqual(['26.3']);
    expect((await readdir(out)).sort()).toEqual([
      'msm_runtime-mc-26.3.jar',
      'msm_runtime-neoforge-mc-26.3.jar',
    ]);
    expect(await readFile(join(out, 'msm_runtime-neoforge-mc-26.3.jar'), 'utf8')).toBe('new nf');
    expect(await readFile(join(out, 'msm_runtime-mc-26.3.jar'), 'utf8')).toBe('fabric runtime');
  });

  it('is not removed by the Fabric runtime staging, nor the Fabric jars by it', async () => {
    await neoforgeJar('msm_runtime-0.6.1+mc26.3-neoforge.jar', 1000, 'nf');
    await jar('msm_runtime-0.6.1+mc26.3.jar', 1000, 'fabric');
    await stageNeoForgeRuntimeJars({ libsDir: neoforgeLibs, versionsDir: versions, outDir: out });
    await stageRuntimeJars({ libsDir: libs, versionsDir: versions, outDir: out });
    await stageNeoForgeRuntimeJars({ libsDir: neoforgeLibs, versionsDir: versions, outDir: out });
    expect((await readdir(out)).sort()).toEqual([
      'msm_runtime-mc-26.3.jar',
      'msm_runtime-neoforge-mc-26.3.jar',
    ]);
  });

  it('reports the NeoForge versions without a jar', async () => {
    const result = await stageNeoForgeRuntimeJars({
      libsDir: neoforgeLibs,
      versionsDir: versions,
      outDir: out,
    });
    expect(result).toEqual({ staged: [], missing: ['26.3'] });
  });

  it('fails with --require only when a version with a neoforge_version has no NeoForge jar', async () => {
    const appDir = join(temp, 'app');
    const here = resolve(__dirname, '..');
    await mkdir(join(appDir, 'scripts'), { recursive: true });
    await mkdir(join(appDir, 'src', 'main', 'platform'), { recursive: true });
    await writeFile(
      join(appDir, 'scripts', 'stage-runtime.mjs'),
      await readFile(join(here, 'scripts', 'stage-runtime.mjs')),
    );
    await writeFile(
      join(appDir, 'src', 'main', 'platform', 'runtime-jar.ts'),
      await readFile(join(here, 'src', 'main', 'platform', 'runtime-jar.ts')),
    );
    await writeFile(join(appDir, 'package.json'), JSON.stringify({ version: '0.6.1' }));
    const engineMod = join(temp, 'engine-mod');
    await mkdir(join(engineMod, 'gradle', 'wrapper'), { recursive: true });
    await writeFile(join(engineMod, 'gradle', 'wrapper', 'gradle-wrapper.jar'), 'jar');
    await writeFile(join(engineMod, 'gradlew'), '#!/bin/sh');
    await writeFile(join(engineMod, 'gradlew.bat'), '@rem');
    // Every Fabric runtime jar is there, so only the NeoForge runtime decides.
    await jar('msm_runtime-0.6.1+mc1.90.1.jar', 1000);
    await jar('msm_runtime-0.6.1+mc26.3.jar', 1000);
    await jar('msm_runtime-0.6.1+mc26.4.jar', 1000);
    const run = (...args: string[]) =>
      spawnSync(process.execPath, [join(appDir, 'scripts', 'stage-runtime.mjs'), ...args], {
        encoding: 'utf8',
      });
    const required = run('--require');
    expect(required.status).toBe(1);
    expect(required.stderr).toContain('no NeoForge msm_runtime jar for Minecraft 26.3');
    const lenient = run();
    expect(lenient.status).toBe(0);
    expect(lenient.stderr).toContain('no NeoForge msm_runtime jar for Minecraft 26.3');
    // A jar of another version than the app's is staged with a warning, as the Fabric runtime's.
    await neoforgeJar('msm_runtime-0.6.0+mc26.3-neoforge.jar', 1000);
    const staged = run('--require');
    expect(staged.status).toBe(0);
    expect(staged.stderr).toContain(
      'does not match the app version (msm_runtime-0.6.1+mc26.3-neoforge.jar)',
    );
    expect((await readdir(out)).sort()).toEqual([
      'gradle-wrapper',
      'msm_runtime-mc-1.90.1.jar',
      'msm_runtime-mc-26.3.jar',
      'msm_runtime-mc-26.4.jar',
      'msm_runtime-neoforge-mc-26.3.jar',
    ]);
  });
});

describe('stage-runtime: the repository with NeoForge', () => {
  // `--require` stages one NeoForge runtime jar for each version with a neoforge_version, so every
  // built-in target with NeoForge facts ships its NeoForge runtime and no other does.
  it('lists a NeoForge runtime version for exactly the built-in targets with NeoForge facts', () => {
    const versionsDir = resolve(import.meta.dirname, '..', '..', 'engine-mod', 'versions');
    const withNeoForge = builtInTargets
      .filter((bundle) => bundle.target.neoforge !== undefined)
      .map((bundle) => bundle.target.id.replace(/^mc-/, ''))
      .sort();
    expect(withNeoForge.length).toBeGreaterThan(0);
    expect(neoforgeVersions(versionsDir)).toEqual(withNeoForge);
  });
});

describe('stage-runtime: the Paper runtime', () => {
  let paperLibs: string;
  let paperVersions: string;

  beforeEach(async () => {
    paperLibs = join(temp, 'engine-paper', 'build', 'libs');
    paperVersions = join(temp, 'engine-paper', 'versions');
    await mkdir(paperLibs, { recursive: true });
    await mkdir(paperVersions, { recursive: true });
    // PaperMC builds released versions only: engine-paper/versions/ may list fewer than engine-mod's.
    await writeFile(join(paperVersions, '26.3.properties'), 'minecraft_version=26.3\n');
  });

  async function paperJar(name: string, seconds: number, contents = name): Promise<void> {
    const path = join(paperLibs, name);
    await writeFile(path, contents);
    await utimes(path, seconds, seconds);
  }

  it('names the staged jar msm_paper-mc-<mc>.jar and reads the version key of a Gradle jar', () => {
    expect(stagedPaperJarName('26.3')).toBe('msm_paper-mc-26.3.jar');
    expect(paperJarVersionKey('msm_paper-1.5.20+mc26.3.jar')).toBe('26.3');
    expect(paperJarVersionKey('msm_paper-1.5.20+mc26.3-sources.jar')).toBeNull();
    expect(paperJarVersionKey('msm_paper-1.5.20+mc26.3-dev.jar')).toBeNull();
    expect(paperJarVersionKey('msm_runtime-1.5.20+mc26.3.jar')).toBeNull();
    expect(paperJarVersionKey('msm_paper-1.5.20.jar')).toBeNull();
  });

  it('stages the newest jar of each version and leaves the Fabric runtime alone', async () => {
    await paperJar('msm_paper-0.6.0+mc26.3.jar', 1000, 'old paper');
    await paperJar('msm_paper-0.6.1+mc26.3.jar', 2000, 'new paper');
    await paperJar('msm_paper-0.6.1+mc26.3-sources.jar', 3000);
    await mkdir(out, { recursive: true });
    await writeFile(join(out, 'msm_paper-mc-26.2.jar'), 'stale paper');
    await writeFile(join(out, 'msm_runtime-mc-26.3.jar'), 'fabric runtime');
    const result = await stagePaperJars({
      libsDir: paperLibs,
      versionsDir: paperVersions,
      outDir: out,
    });
    expect(result.missing).toEqual([]);
    expect(result.staged.map((entry: { version: string }) => entry.version)).toEqual(['26.3']);
    expect((await readdir(out)).sort()).toEqual([
      'msm_paper-mc-26.3.jar',
      'msm_runtime-mc-26.3.jar',
    ]);
    expect(await readFile(join(out, 'msm_paper-mc-26.3.jar'), 'utf8')).toBe('new paper');
    expect(await readFile(join(out, 'msm_runtime-mc-26.3.jar'), 'utf8')).toBe('fabric runtime');
  });

  it('is not removed by the Fabric runtime staging', async () => {
    await paperJar('msm_paper-0.6.1+mc26.3.jar', 1000, 'paper');
    await jar('msm_runtime-0.6.1+mc26.3.jar', 1000);
    await stagePaperJars({ libsDir: paperLibs, versionsDir: paperVersions, outDir: out });
    await stageRuntimeJars({ libsDir: libs, versionsDir: versions, outDir: out });
    expect((await readdir(out)).sort()).toEqual([
      'msm_paper-mc-26.3.jar',
      'msm_runtime-mc-26.3.jar',
    ]);
  });

  it('reports the listed versions without a jar, and none without a versions folder', async () => {
    expect(
      (await stagePaperJars({ libsDir: paperLibs, versionsDir: paperVersions, outDir: out }))
        .missing,
    ).toEqual(['26.3']);
    expect(
      await stagePaperJars({
        libsDir: join(temp, 'missing', 'libs'),
        versionsDir: join(temp, 'missing', 'versions'),
        outDir: out,
      }),
    ).toEqual({ staged: [], missing: [] });
  });

  it('fails with --require only when a version of engine-paper/versions has no jar', async () => {
    const appDir = join(temp, 'app');
    const here = resolve(__dirname, '..');
    await mkdir(join(appDir, 'scripts'), { recursive: true });
    await mkdir(join(appDir, 'src', 'main', 'platform'), { recursive: true });
    await writeFile(
      join(appDir, 'scripts', 'stage-runtime.mjs'),
      await readFile(join(here, 'scripts', 'stage-runtime.mjs')),
    );
    await writeFile(
      join(appDir, 'src', 'main', 'platform', 'runtime-jar.ts'),
      await readFile(join(here, 'src', 'main', 'platform', 'runtime-jar.ts')),
    );
    await writeFile(join(appDir, 'package.json'), JSON.stringify({ version: '0.6.1' }));
    const engineMod = join(temp, 'engine-mod');
    await mkdir(join(engineMod, 'gradle', 'wrapper'), { recursive: true });
    await writeFile(join(engineMod, 'gradle', 'wrapper', 'gradle-wrapper.jar'), 'jar');
    await writeFile(join(engineMod, 'gradlew'), '#!/bin/sh');
    await writeFile(join(engineMod, 'gradlew.bat'), '@rem');
    // Every Fabric runtime jar is there, so only the Paper runtime decides.
    await jar('msm_runtime-0.6.1+mc26.3.jar', 1000);
    await jar('msm_runtime-0.6.1+mc26.4.jar', 1000);
    const run = (...args: string[]) =>
      spawnSync(process.execPath, [join(appDir, 'scripts', 'stage-runtime.mjs'), ...args], {
        encoding: 'utf8',
      });
    const required = run('--require');
    expect(required.status).toBe(1);
    expect(required.stderr).toContain('no msm_paper jar for Minecraft 26.3');
    const lenient = run();
    expect(lenient.status).toBe(0);
    expect(lenient.stderr).toContain('no msm_paper jar for Minecraft 26.3');
    // A jar of another version than the app's is staged with a warning, as the Fabric runtime's.
    await paperJar('msm_paper-0.6.0+mc26.3.jar', 1000);
    // The script engine is needed wherever a Paper runtime is (ADR 0144 D7; B1103).
    const withoutRhino = run('--require');
    expect(withoutRhino.status).toBe(1);
    expect(withoutRhino.stderr).toContain('no rhino jar');
    expect(run().status).toBe(0);
    await paperJar('rhino-1.9.2.jar', 1000);
    const staged = run('--require');
    expect(staged.status).toBe(0);
    expect(staged.stderr).toContain('does not match the app version (msm_paper-0.6.1+mc26.3.jar)');
    expect((await readdir(out)).sort()).toEqual([
      'gradle-wrapper',
      'msm_paper-mc-26.3.jar',
      'msm_runtime-mc-26.3.jar',
      'msm_runtime-mc-26.4.jar',
      'rhino-1.9.2.jar',
    ]);
  });

  // The script engine (ADR 0144 D7 and A7, B1103): engine-paper/build/libs/rhino-<version>.jar is
  // staged under its own name, which neither runtime's staging removes or takes for its own.
  it('stages the newest rhino-<version>.jar under its own name beside both runtimes', async () => {
    await paperJar('rhino-1.9.1.jar', 1000, 'old rhino');
    await paperJar('rhino-1.9.2.jar', 2000, 'rhino');
    await paperJar('rhino-1.9.2-sources.jar', 3000);
    await paperJar('msm_paper-0.6.1+mc26.3.jar', 1000, 'paper');
    await jar('msm_runtime-0.6.1+mc26.3.jar', 1000, 'fabric');
    await mkdir(out, { recursive: true });
    await writeFile(join(out, 'rhino-1.8.0.jar'), 'stale rhino');
    const result = await stageRhinoJar({ libsDir: paperLibs, outDir: out });
    expect(result.staged).toEqual({
      from: join(paperLibs, 'rhino-1.9.2.jar'),
      to: join(out, 'rhino-1.9.2.jar'),
    });
    // Either runtime's staging, run afterwards, leaves it alone.
    await stagePaperJars({ libsDir: paperLibs, versionsDir: paperVersions, outDir: out });
    await stageRuntimeJars({ libsDir: libs, versionsDir: versions, outDir: out });
    const names = (await readdir(out)).sort();
    expect(names).toEqual(['msm_paper-mc-26.3.jar', 'msm_runtime-mc-26.3.jar', 'rhino-1.9.2.jar']);
    expect(await readFile(join(out, 'rhino-1.9.2.jar'), 'utf8')).toBe('rhino');
    const rhino = names.filter((name) => name.startsWith('rhino-'));
    expect(rhino.some((name) => /^msm_(runtime|paper)/.test(name))).toBe(false);
    // And it removes neither runtime.
    await stageRhinoJar({ libsDir: paperLibs, outDir: out });
    expect((await readdir(out)).sort()).toEqual(names);
  });

  it('stages no script engine when engine-paper has built none', async () => {
    await mkdir(out, { recursive: true });
    await writeFile(join(out, 'rhino-1.8.0.jar'), 'stale rhino');
    expect(await stageRhinoJar({ libsDir: paperLibs, outDir: out })).toEqual({ staged: null });
    expect(await readdir(out)).toEqual([]);
    expect(await stageRhinoJar({ libsDir: join(temp, 'missing'), outDir: out })).toEqual({
      staged: null,
    });
  });
});
