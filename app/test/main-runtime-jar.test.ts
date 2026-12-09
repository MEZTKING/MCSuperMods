import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { builtInTargets, defaultTargetId } from '@msm/targets';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createNodePlatform } from '../src/main/platform/node-platform';
import {
  isPaperRuntimeJarName,
  isRhinoJarName,
  isRuntimeJarName,
  newestPaperRuntimeJars,
  newestRhinoJar,
  newestRuntimeJar,
  newestRuntimeJars,
  paperRuntimeJarVersionKey,
  readPaperRuntimeJar,
  readRhinoJar,
  readRuntimeJar,
  resolvePaperRuntimeJarPath,
  resolveRhinoJarPath,
  resolveRuntimeJarPath,
  rhinoJarVersion,
  runtimeJarVersionKey,
  runtimeVersionKey,
  stagedPaperRuntimeJarName,
  stagedRuntimeJarName,
} from '../src/main/platform/runtime-jar';
import { plainProblem } from '../src/renderer/src/session/plain-problems';

let temp: string;
let libs: string;
let resources: string;

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-runtime-jar-'));
  libs = join(temp, 'engine-mod', 'build', 'libs');
  resources = join(temp, 'resources');
  await mkdir(libs, { recursive: true });
  await mkdir(join(resources, 'runtime'), { recursive: true });
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

/** Writes `name` into the libs folder with a modification time `seconds` after the epoch. */
async function jar(name: string, seconds: number, contents = name): Promise<string> {
  const path = join(libs, name);
  await writeFile(path, contents);
  await utimes(path, seconds, seconds);
  return path;
}

describe('runtime version key', () => {
  it('is the mcVersion up to the first dash, which is the target id without mc-', () => {
    expect(runtimeVersionKey('26.3')).toBe('26.3');
    expect(runtimeVersionKey('26.4-snapshot-7')).toBe('26.4');
    for (const { target } of builtInTargets) {
      expect(`mc-${runtimeVersionKey(target.mcVersion)}`).toBe(target.id);
    }
  });

  it('names the staged jar msm_runtime-mc-<mc>.jar', () => {
    expect(stagedRuntimeJarName('26.4')).toBe('msm_runtime-mc-26.4.jar');
  });
});

describe('runtime jar names', () => {
  it('accepts Gradle runtime jars with +mc<mc> and skips sources and dev jars', () => {
    expect(runtimeJarVersionKey('msm_runtime-0.6.1+mc26.3.jar')).toBe('26.3');
    expect(runtimeJarVersionKey('msm_runtime-1.0.0-rc.1+mc26.4.jar')).toBe('26.4');
    expect(isRuntimeJarName('msm_runtime-0.6.1+mc26.4.jar')).toBe(true);
    expect(isRuntimeJarName('msm_runtime-0.6.1+mc26.3-sources.jar')).toBe(false);
    expect(isRuntimeJarName('msm_runtime-0.6.1+mc26.3-dev.jar')).toBe(false);
    expect(isRuntimeJarName('msm_runtime-0.4.0.jar')).toBe(false);
    expect(isRuntimeJarName('msm_runtime.jar')).toBe(false);
    expect(isRuntimeJarName('other-0.4.0+mc26.3.jar')).toBe(false);
    expect(isRuntimeJarName('msm_runtime-0.4.0+mc26.3.zip')).toBe(false);
  });
});

describe('development runtime jar', () => {
  it('picks the newest jar of the target version, ignoring other versions and sources', async () => {
    await jar('msm_runtime-0.6.0+mc26.3.jar', 1000);
    const newest = await jar('msm_runtime-0.6.1+mc26.3.jar', 2000);
    const snapshot = await jar('msm_runtime-0.6.1+mc26.4.jar', 4000);
    await jar('msm_runtime-0.6.1+mc26.3-sources.jar', 3000);
    await jar('msm_runtime-0.6.1+mc26.3-dev.jar', 3000);
    expect(await newestRuntimeJar(libs, '26.3')).toBe(newest);
    expect(await newestRuntimeJar(libs, '26.4')).toBe(snapshot);
    expect(await newestRuntimeJars(libs)).toEqual(
      new Map([
        ['26.3', newest],
        ['26.4', snapshot],
      ]),
    );
    const location = { isPackaged: false, resourcesPath: resources, devLibsDir: libs };
    expect(await resolveRuntimeJarPath(location, '26.3')).toBe(newest);
    expect(await resolveRuntimeJarPath(location, '26.4')).toBe(snapshot);
  });

  it('breaks a modification time tie by name', async () => {
    await jar('msm_runtime-0.4.0+mc26.3.jar', 1000);
    const later = await jar('msm_runtime-0.5.0+mc26.3.jar', 1000);
    expect(await newestRuntimeJar(libs, '26.3')).toBe(later);
  });

  it('is null when the folder is missing or holds no jar for the version', async () => {
    expect(await newestRuntimeJar(join(temp, 'missing'), '26.3')).toBeNull();
    await jar('msm_runtime-0.4.0+mc26.3-sources.jar', 1000);
    await jar('msm_runtime-0.4.0+mc26.4.jar', 1000);
    expect(await newestRuntimeJar(libs, '26.3')).toBeNull();
    const location = { isPackaged: false, resourcesPath: resources, devLibsDir: libs };
    expect(await readRuntimeJar(location, '26.3')).toBeNull();
    expect(await readRuntimeJar(location, '../26.4')).toBeNull();
  });

  it('reads the bytes of the chosen jar', async () => {
    await jar('msm_runtime-0.4.0+mc26.3.jar', 1000, 'release bytes');
    await jar('msm_runtime-0.4.0+mc26.4.jar', 1000, 'snapshot bytes');
    const location = { isPackaged: false, resourcesPath: resources, devLibsDir: libs };
    const decode = (bytes: Uint8Array | null) =>
      bytes === null ? null : new TextDecoder().decode(bytes);
    expect(decode(await readRuntimeJar(location, '26.3'))).toBe('release bytes');
    expect(decode(await readRuntimeJar(location, '26.4'))).toBe('snapshot bytes');
  });
});

describe('packaged runtime jar', () => {
  it('reads resources/runtime/msm_runtime-mc-<mc>.jar and never the development folder', async () => {
    await jar('msm_runtime-0.4.0+mc26.3.jar', 1000, 'dev');
    const location = { isPackaged: true, resourcesPath: resources, devLibsDir: libs };
    expect(await readRuntimeJar(location, '26.3')).toBeNull();
    await writeFile(join(resources, 'runtime', 'msm_runtime-mc-26.3.jar'), 'packaged');
    expect(await resolveRuntimeJarPath(location, '26.3')).toBe(
      join(resources, 'runtime', 'msm_runtime-mc-26.3.jar'),
    );
    const bytes = await readRuntimeJar(location, '26.3');
    expect(bytes === null ? null : new TextDecoder().decode(bytes)).toBe('packaged');
    expect(await readRuntimeJar(location, '26.4')).toBeNull();
  });
});

describe('platform exports.runtimeJar', () => {
  const platform = (runtimeJar?: Parameters<typeof createNodePlatform>[0]['runtimeJar']) =>
    createNodePlatform({
      info: async () => ({ version: '0', electron: '0', platform: 'test' }),
      dialogs: {
        pickDirectory: async () => null,
        confirmDiscard: async () => true,
        openFiles: async () => [],
        saveFilePath: async () => null,
      },
      showItemInFolder: () => {},
      resizePng: (png) => png,
      msmHome: join(temp, 'msm-home'),
      installEnv: { platform: 'linux', home: join(temp, 'home') },
      ...(runtimeJar === undefined ? {} : { runtimeJar }),
    });

  it('serves the jar of the target, null for an unknown target or without a location', async () => {
    const decode = (bytes: Uint8Array | null) =>
      bytes === null ? null : new TextDecoder().decode(bytes);
    for (const { target } of builtInTargets) {
      await jar(`msm_runtime-0.4.0+mc${runtimeVersionKey(target.mcVersion)}.jar`, 1000, target.id);
    }
    const located = platform({ isPackaged: false, resourcesPath: resources, devLibsDir: libs });
    for (const { target } of builtInTargets) {
      expect(decode(await located.exports.runtimeJar(target.id))).toBe(target.id);
    }
    expect(await located.exports.runtimeJar('mc-0.0')).toBeNull();
    expect(await platform().exports.runtimeJar(defaultTargetId)).toBeNull();
  });
});

describe('the Paper runtime jar (B788)', () => {
  const decode = (bytes: Uint8Array | null) =>
    bytes === null ? null : new TextDecoder().decode(bytes);

  it('names the staged jar msm_paper-mc-<mc>.jar', () => {
    expect(stagedPaperRuntimeJarName('26.3')).toBe('msm_paper-mc-26.3.jar');
  });

  it('accepts Gradle Paper jars and never a Fabric runtime name, nor the other way round', () => {
    expect(paperRuntimeJarVersionKey('msm_paper-1.5.20+mc26.3.jar')).toBe('26.3');
    expect(isPaperRuntimeJarName('msm_paper-1.5.20+mc26.3-sources.jar')).toBe(false);
    expect(isPaperRuntimeJarName('msm_paper-1.5.20+mc26.3-dev.jar')).toBe(false);
    expect(isPaperRuntimeJarName('msm_paper-mc-26.3.jar')).toBe(false);
    for (const fabric of [
      'msm_runtime-1.5.20+mc26.3.jar',
      'msm_runtime_paper-1.5.20+mc26.3.jar',
      'msm_runtime-mc-26.3.jar',
    ]) {
      expect(isPaperRuntimeJarName(fabric), fabric).toBe(false);
    }
    for (const paper of ['msm_paper-1.5.20+mc26.3.jar', 'msm_paper-mc-26.3.jar']) {
      expect(isRuntimeJarName(paper), paper).toBe(false);
    }
    expect(stagedPaperRuntimeJarName('26.3')).not.toBe(stagedRuntimeJarName('26.3'));
    expect(stagedPaperRuntimeJarName('26.3').startsWith('msm_runtime')).toBe(false);
  });

  it('finds msm_paper in development and skips the Fabric runtime in the same folder', async () => {
    await jar('msm_runtime-1.5.20+mc26.3.jar', 5000, 'fabric');
    await jar('msm_paper-1.5.19+mc26.3.jar', 1000, 'old paper');
    const newest = await jar('msm_paper-1.5.20+mc26.3.jar', 2000, 'paper');
    await jar('msm_paper-1.5.20+mc26.3-sources.jar', 3000);
    expect(await newestPaperRuntimeJars(libs)).toEqual(new Map([['26.3', newest]]));
    const location = { isPackaged: false, resourcesPath: resources, devLibsDir: libs };
    expect(await resolvePaperRuntimeJarPath(location, '26.3')).toBe(newest);
    expect(decode(await readPaperRuntimeJar(location, '26.3'))).toBe('paper');
    expect(decode(await readRuntimeJar(location, '26.3'))).toBe('fabric');
    expect(await readPaperRuntimeJar(location, '26.4-snapshot-7')).toBeNull();
    expect(await readPaperRuntimeJar(location, '../26.3')).toBeNull();
  });

  it('reads the packaged msm_paper-mc-<mc>.jar and never the Fabric one', async () => {
    await jar('msm_paper-1.5.20+mc26.3.jar', 1000, 'dev');
    const location = { isPackaged: true, resourcesPath: resources, devLibsDir: libs };
    await writeFile(join(resources, 'runtime', 'msm_runtime-mc-26.3.jar'), 'fabric');
    expect(await readPaperRuntimeJar(location, '26.3')).toBeNull();
    await writeFile(join(resources, 'runtime', 'msm_paper-mc-26.3.jar'), 'packaged paper');
    expect(await resolvePaperRuntimeJarPath(location, '26.3')).toBe(
      join(resources, 'runtime', 'msm_paper-mc-26.3.jar'),
    );
    expect(decode(await readPaperRuntimeJar(location, '26.3'))).toBe('packaged paper');
    expect(decode(await readRuntimeJar(location, '26.3'))).toBe('fabric');
  });

  it('serves it through exports.paperRuntimeJar only for targets with Paper facts', async () => {
    const platform = (paperRuntimeJar?: Parameters<typeof createNodePlatform>[0]['runtimeJar']) =>
      createNodePlatform({
        info: async () => ({ version: '0', electron: '0', platform: 'test' }),
        dialogs: {
          pickDirectory: async () => null,
          confirmDiscard: async () => true,
          openFiles: async () => [],
          saveFilePath: async () => null,
        },
        showItemInFolder: () => {},
        resizePng: (png) => png,
        msmHome: join(temp, 'msm-home'),
        installEnv: { platform: 'linux', home: join(temp, 'home') },
        ...(paperRuntimeJar === undefined ? {} : { paperRuntimeJar }),
      });
    for (const { target } of builtInTargets) {
      const key = runtimeVersionKey(target.mcVersion);
      await jar(`msm_paper-1.5.20+mc${key}.jar`, 1000, target.id);
    }
    const located = platform({ isPackaged: false, resourcesPath: resources, devLibsDir: libs });
    const paperTargets = builtInTargets.filter(({ target }) => target.paper !== undefined);
    expect(paperTargets.map(({ target }) => target.id)).toContain('mc-26.3');
    for (const { target } of builtInTargets) {
      const bytes = await located.exports.paperRuntimeJar?.(target.id);
      expect(decode(bytes ?? null), target.id).toBe(target.paper === undefined ? null : target.id);
    }
    expect(await located.exports.paperRuntimeJar?.('mc-0.0')).toBeNull();
    expect(await platform().exports.paperRuntimeJar?.('mc-26.3')).toBeNull();
    // The script engine (B1103) is read from the same folder, for the same targets.
    expect(await located.exports.paperRhinoJar?.('mc-26.3')).toBeNull();
    await jar('rhino-1.9.2.jar', 1000, 'rhino');
    for (const { target } of builtInTargets) {
      const bytes = await located.exports.paperRhinoJar?.(target.id);
      expect(decode(bytes ?? null), target.id).toBe(target.paper === undefined ? null : 'rhino');
    }
    expect(await located.exports.paperRhinoJar?.('mc-0.0')).toBeNull();
    expect(await platform().exports.paperRhinoJar?.('mc-26.3')).toBeNull();
  });

  it('names the script engine rhino-<version>.jar, never a runtime name (B1103)', () => {
    expect(rhinoJarVersion('rhino-1.9.2.jar')).toBe('1.9.2');
    for (const other of [
      'rhino-1.9.2-sources.jar',
      'rhino.jar',
      'rhino-runtime-1.9.2.jar',
      'msm_paper-1.5.20+mc26.3.jar',
      'msm_paper-mc-26.3.jar',
      'msm_runtime-mc-26.3.jar',
      'msm_runtime-1.5.20+mc26.3.jar',
    ]) {
      expect(isRhinoJarName(other), other).toBe(false);
    }
    expect(isRuntimeJarName('rhino-1.9.2.jar')).toBe(false);
    expect(isPaperRuntimeJarName('rhino-1.9.2.jar')).toBe(false);
  });

  it('finds the script engine in development and in the packaged runtime folder (B1103)', async () => {
    const dev = { isPackaged: false, resourcesPath: resources, devLibsDir: libs };
    const packaged = { isPackaged: true, resourcesPath: resources, devLibsDir: libs };
    expect(await newestRhinoJar(libs)).toBeNull();
    expect(await newestRhinoJar(join(temp, 'missing'))).toBeNull();
    expect(await readRhinoJar(dev)).toBeNull();
    await jar('msm_paper-1.5.20+mc26.3.jar', 3000, 'paper');
    await jar('rhino-1.9.1.jar', 1000, 'old rhino');
    const newest = await jar('rhino-1.9.2.jar', 2000, 'rhino');
    expect(await newestRhinoJar(libs)).toBe(newest);
    expect(await resolveRhinoJarPath(dev)).toBe(newest);
    expect(decode(await readRhinoJar(dev))).toBe('rhino');
    // Packaged, only the staged jar beside the runtimes counts.
    expect(await readRhinoJar(packaged)).toBeNull();
    await writeFile(join(resources, 'runtime', 'msm_paper-mc-26.3.jar'), 'packaged paper');
    await writeFile(join(resources, 'runtime', 'rhino-1.9.2.jar'), 'packaged rhino');
    expect(await resolveRhinoJarPath(packaged)).toBe(join(resources, 'runtime', 'rhino-1.9.2.jar'));
    expect(decode(await readRhinoJar(packaged))).toBe('packaged rhino');
    expect(decode(await readPaperRuntimeJar(packaged, '26.3'))).toBe('packaged paper');
  });

  it('turns an absent jar into the plain sentence export.paper.runtime-missing', async () => {
    const location = { isPackaged: true, resourcesPath: resources, devLibsDir: libs };
    expect(await readPaperRuntimeJar(location, '26.3')).toBeNull();
    const words = plainProblem(
      { severity: 'error', code: 'export.paper.runtime-missing', message: 'missing' },
      'your game',
    );
    expect(words.known).toBe(true);
    expect(words.text).toMatch(/^MCSuperMods is missing the part it needs to make Paper/);
  });
});
