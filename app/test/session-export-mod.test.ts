/**
 * **Export as a mod…** in the session (ADR 0159 D5, D6; B1412): `exportMod` builds one jar a
 * ticked loader, the NeoForge one by `@msm/exporters/neoforge-content-jar` reached by `import()`,
 * with the NeoForge runtime from `exports.neoforgeRuntimeJar` (a stand-in: no Gradle in the app's
 * tests). A mod made for one loader keeps today's file name; a mod made for both names its jars
 * `<mod id>-<version>+<loader>.jar` (the plan's D-e). An error in any jar writes none.
 */
import { createMemoryFileSystem, type ProjectLoader, utf8 } from '@msm/core';
import { createZipBytes } from '@msm/exporters';
import type { ResourceLocation, Target } from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { modExportedLine, modJarFileName } from '../src/renderer/src/session/export-mod';
import { targetWith } from './helpers/target-with';
import { newSession } from './session-fixture';

const fabricRuntime = new Uint8Array([0x50, 0x4b, 0x05, 0x06, 1, 2, 3]);

/** A stand-in NeoForge runtime jar. */
const neoforgeRuntime = createZipBytes([
  { path: 'META-INF/neoforge.mods.toml', data: utf8.encode('modLoader = "javafml"\n') },
]);

async function openSession(
  options: {
    loaders?: readonly ProjectLoader[];
    targetId?: string;
    neoforgeRuntime?: Uint8Array | null;
    savePath?: string | null;
    targets?: readonly TargetBundle[];
  } = {},
) {
  const fs = createMemoryFileSystem();
  const { session, platform, calls } = newSession(
    fs,
    options.savePath === undefined ? {} : { savePath: options.savePath },
    options.targets === undefined ? {} : { targets: options.targets },
  );
  let neoforgeReads = 0;
  platform.exports = {
    ...platform.exports,
    runtimeJar: async () => fabricRuntime,
    neoforgeRuntimeJar: async () => {
      neoforgeReads += 1;
      return options.neoforgeRuntime === undefined ? neoforgeRuntime : options.neoforgeRuntime;
    },
  };
  const opened = await session.newProject({
    targetId: options.targetId ?? targetWith('neoforge'),
    ...(options.loaders === undefined ? {} : { loaders: options.loaders }),
  });
  if (!opened.ok) throw new Error('no project');
  return { session, calls, neoforgeReads: () => neoforgeReads };
}

/**
 * The built-in targets with the newest one standing in for a version without NeoForge (B1417:
 * every built-in target has a NeoForge build since 1.21.11 joined), its facts otherwise its own.
 */
function targetsWithOneWithoutNeoForge(): { targets: TargetBundle[]; targetId: string } {
  const [first, ...rest] = builtInTargets;
  if (first === undefined) throw new Error('No built-in target.');
  const target: Target = Object.create(first.target, {
    neoforge: { value: undefined },
    loadNeoForgeFacts: { value: undefined },
  });
  return { targets: [{ ...first, target }, ...rest], targetId: target.id };
}

/** The entries under `msm/`, `data/` and `assets/` of a jar, by path. */
function contentOf(jar: Uint8Array): Record<string, Uint8Array> {
  return Object.fromEntries(
    Object.entries(unzipSync(jar)).filter(([path]) => /^(msm|data|assets)\//.test(path)),
  );
}

describe('modJarFileName (D-e)', () => {
  it('keeps today’s name for a mod made for one loader', () => {
    expect(modJarFileName('ruby', '1.2.0', 'fabric', false)).toBe('ruby.jar');
    expect(modJarFileName('ruby', '1.2.0', 'neoforge', false)).toBe('ruby.jar');
  });

  it('adds the version and the loader for a mod made for both', () => {
    expect(modJarFileName('ruby', '1.2.0', 'fabric', true)).toBe('ruby-1.2.0+fabric.jar');
    expect(modJarFileName('ruby', undefined, 'neoforge', true)).toBe('ruby-1.0.0+neoforge.jar');
  });

  it('says where the jars went by the loaders exported', () => {
    expect(modExportedLine(['fabric', 'neoforge'])).toContain('one for NeoForge');
    expect(modExportedLine(['neoforge'])).toContain('a Minecraft with NeoForge');
  });
});

describe('ProjectSession.exportMod (B1412)', () => {
  it('saves a Fabric jar and a NeoForge jar with the same content for a mod made for both', async () => {
    const { session, calls, neoforgeReads } = await openSession({
      loaders: ['fabric', 'neoforge'],
    });
    session.addElement({
      id: 'demo:ruby/rush' as ResourceLocation,
      kind: 'minecraft:function',
      data: { lines: ['say The ruby rush begins.'] },
    });
    await session.flushValidation();
    const result = await session.exportMod({}, ['fabric', 'neoforge']);
    expect(result.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
    expect(result.ok).toBe(true);
    expect(neoforgeReads()).toBe(1);
    expect(calls.saved.map((saved) => saved.defaultName)).toEqual([
      expect.stringMatching(/^[a-z0-9_-]+-.+\+fabric\.jar$/),
      expect.stringMatching(/^[a-z0-9_]+-.+\+neoforge\.jar$/),
    ]);
    const [fabric, neoforge] = calls.saved;
    if (fabric === undefined || neoforge === undefined) throw new Error('unreachable');
    const fabricEntries = unzipSync(fabric.data);
    const neoforgeEntries = unzipSync(neoforge.data);
    expect(fabricEntries['fabric.mod.json']).toBeDefined();
    expect(neoforgeEntries['META-INF/neoforge.mods.toml']).toBeDefined();
    expect(neoforgeEntries['fabric.mod.json']).toBeUndefined();
    expect(neoforgeEntries['META-INF/jarjar/metadata.json']).toBeDefined();
    expect(Object.keys(contentOf(fabric.data))).toContain(
      'data/demo/function/ruby/rush.mcfunction',
    );
    expect(contentOf(neoforge.data)).toEqual(contentOf(fabric.data));
    expect(result.locations).toEqual(calls.saved.map((saved) => `/exports/${saved.defaultName}`));
    expect(result.location).toBe(result.locations?.[0]);
    expect(result.said).toBe(modExportedLine(['fabric', 'neoforge']));
  });

  it('keeps today’s file name for Fabric alone and never reads the NeoForge runtime', async () => {
    const { session, calls, neoforgeReads } = await openSession();
    const result = await session.exportMod({}, ['fabric']);
    expect(result.ok).toBe(true);
    expect(neoforgeReads()).toBe(0);
    const saved = calls.saved[0];
    if (saved === undefined) throw new Error('unreachable');
    const json = JSON.parse(
      utf8.decode(unzipSync(saved.data)['fabric.mod.json'] ?? new Uint8Array()),
    );
    expect(saved.defaultName).toBe(`${String(json.id)}.jar`);
  });

  it('names a NeoForge-only jar <mod id>.jar', async () => {
    const { session, calls } = await openSession({ loaders: ['neoforge'] });
    const result = await session.exportMod({}, ['neoforge']);
    expect(result.ok).toBe(true);
    expect(calls.saved).toHaveLength(1);
    expect(calls.saved[0]?.defaultName).toMatch(/^[a-z][a-z0-9_]+\.jar$/);
  });

  it('writes neither jar when the NeoForge runtime is missing, and says so by its code', async () => {
    const { session, calls } = await openSession({
      loaders: ['fabric', 'neoforge'],
      neoforgeRuntime: null,
    });
    const result = await session.exportMod({}, ['fabric', 'neoforge']);
    expect(result.ok).toBe(false);
    expect(result.problems.map((problem) => problem.code)).toContain(
      'export.neoforge.runtime-missing',
    );
    expect(calls.saved).toEqual([]);
  });

  it('refuses a NeoForge jar on a version without NeoForge in words', async () => {
    const { session, calls } = await openSession(targetsWithOneWithoutNeoForge());
    const result = await session.exportMod({}, ['neoforge']);
    expect(result.ok).toBe(false);
    const refused = result.problems.find((problem) => problem.code === 'export.neoforge.no-target');
    expect(refused?.message).toMatch(/^NeoForge has no build for Minecraft .+ yet/);
    expect(calls.saved).toEqual([]);
  });

  it('stops at a cancelled save, keeping where the jars before it went', async () => {
    const { session } = await openSession({ loaders: ['fabric', 'neoforge'], savePath: null });
    const result = await session.exportMod({}, ['fabric', 'neoforge']);
    expect(result.ok).toBe(true);
    expect(result.cancelled).toBe(true);
    expect(result.locations).toEqual([]);
  });
});
