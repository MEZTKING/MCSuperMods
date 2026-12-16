import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createMemoryFileSystem, createModpack } from '@msm/core';
import { targetById } from '@msm/targets';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  buildModpackJars,
  ModpackProblemCodes,
  memberLoaderMessage,
  modpackMrpack,
  modpackNeoForgeBuild,
} from '../src/renderer/src/modpacks/build';
import type { ModpackView, ProjectSnapshotFile } from '../src/shared/platform';
import { newSession } from './session-fixture';

const SAMPLE_MOD = join(import.meta.dirname, '..', '..', 'fixtures', 'sample-mod');
const runtime = new Uint8Array([0x50, 0x4b, 0x05, 0x06, 1, 2, 3]);

function snapshot(root: string): ProjectSnapshotFile[] {
  const files: ProjectSnapshotFile[] = [
    { path: 'msm.project.json', data: readFileSync(join(root, 'msm.project.json')) },
  ];
  const walk = (dir: string, rel: string) => {
    for (const name of readdirSync(dir)) {
      const abs = join(dir, name);
      if (statSync(abs).isDirectory()) walk(abs, `${rel}/${name}`);
      else files.push({ path: `${rel}/${name}`, data: new Uint8Array(readFileSync(abs)) });
    }
  };
  for (const folder of ['content', 'assets']) {
    try {
      walk(join(root, folder), folder);
    } catch {
      // No such folder.
    }
  }
  return files;
}

/** A stand-in for the NeoForge runtime jar. */
const neoforgeRuntime = new Uint8Array([0x50, 0x4b, 0x05, 0x06, 4, 5, 6]);

/** The sample mod's snapshot made for `loaders` (`msm.loaders`, ADR 0159 D6). */
function snapshotFor(loaders: readonly string[]): ProjectSnapshotFile[] {
  return snapshot(SAMPLE_MOD).map((file) => {
    if (file.path !== 'msm.project.json') return file;
    const project = JSON.parse(strFromU8(file.data)) as { settings: Record<string, unknown> };
    project.settings = { ...project.settings, 'msm.loaders': [...loaders] };
    return { path: file.path, data: new TextEncoder().encode(JSON.stringify(project)) };
  });
}

function setup(loaders?: readonly string[]) {
  const { session, platform } = newSession(createMemoryFileSystem());
  platform.exports = {
    ...platform.exports,
    runtimeJar: async () => runtime,
    neoforgeRuntimeJar: async () => neoforgeRuntime,
  };
  // The fake platform refuses function checks; scratch sessions then check none.
  delete (platform as { mcfunction?: unknown }).mcfunction;
  const reads: string[] = [];
  const modpacks = {
    readProject: async (_root: string, path: string) => {
      reads.push(path);
      return loaders === undefined ? snapshot(SAMPLE_MOD) : snapshotFor(loaders);
    },
  } as unknown as NonNullable<Parameters<typeof buildModpackJars>[1]>;
  return { session, modpacks, reads };
}

function view(members: ModpackView['members']): ModpackView {
  return {
    root: '/packs/ruby',
    modpack: {
      ...createModpack('Ruby pack', 'mc-26.3'),
      projects: members.map(({ path }) => ({ path })),
    },
    members,
  };
}

const member = (path: string, overrides: Partial<ModpackView['members'][number]> = {}) => ({
  path,
  root: `/projects/${path}`,
  found: true,
  name: 'MSM Sample Mod',
  targetId: 'mc-26.3',
  ...overrides,
});

describe('modpack builds', () => {
  it('builds each member jar in a scratch session and writes an .mrpack', async () => {
    const { session, modpacks } = setup();
    const build = await buildModpackJars(session, modpacks, view([member('../sample-mod')]));
    expect(build.problems).toEqual([]);
    expect(build.ok).toBe(true);
    expect(build.jars.map((jar) => jar.modId)).toEqual(['msm_sample_mod']);
    // The open (here: no) project is untouched.
    expect(session.snapshot.project).toBeNull();
    const target = targetById('mc-26.3')?.target;
    if (target === undefined) throw new Error('no target');
    const mrpack = modpackMrpack(view([]).modpack, target, build.jars);
    expect(mrpack.fileName).toBe('Ruby pack-1.0.0.mrpack');
    // A modpack made in MSM names the target's loader, with no line (ADR 0151 F19, B1351).
    expect(mrpack.loaderLine).toBeNull();
    const files = unzipSync(mrpack.data);
    expect(Object.keys(files).sort()).toEqual([
      'modrinth.index.json',
      'overrides/mods/msm_sample_mod.jar',
    ]);
    const index = JSON.parse(strFromU8(files['modrinth.index.json'] ?? new Uint8Array()));
    expect(index.dependencies).toEqual({
      'fabric-loader': target.fabric?.loader,
      minecraft: '26.3',
    });
    expect(index.files.map((file: { path: string }) => file.path)).toEqual([
      `mods/${target.fabric?.apiModrinth?.fileName}`,
    ]);
    const jar = unzipSync(files['overrides/mods/msm_sample_mod.jar'] ?? new Uint8Array());
    expect(jar['fabric.mod.json']).toBeDefined();
  });

  it('reports missing members, other Minecraft versions and clashing mod ids', async () => {
    const { session, modpacks, reads } = setup();
    const build = await buildModpackJars(
      session,
      modpacks,
      view([
        member('a'),
        member('b'),
        member('gone', { found: false, name: null, targetId: null }),
        member('old', { targetId: 'mc-26.4' }),
      ]),
    );
    expect(build.ok).toBe(false);
    expect(build.problems.map((problem) => problem.code).sort()).toEqual([
      ModpackProblemCodes.duplicateModId,
      ModpackProblemCodes.memberMissing,
      ModpackProblemCodes.targetMismatch,
    ]);
    expect(reads).toEqual(['a', 'b']);
  });

  it('refuses an empty modpack', async () => {
    const { session, modpacks } = setup();
    const build = await buildModpackJars(session, modpacks, view([]));
    expect(build.problems.map((problem) => problem.code)).toEqual([ModpackProblemCodes.empty]);
  });
});

describe('NeoForge modpacks (ADR 0159 D6; B1415)', () => {
  const neoforgeView = (members: ModpackView['members']): ModpackView => {
    const base = view(members);
    return { ...base, modpack: { ...base.modpack, loader: 'neoforge' } };
  };

  it('builds a member made for NeoForge as a NeoForge jar and names NeoForge in the .mrpack', async () => {
    const { session, modpacks } = setup(['fabric', 'neoforge']);
    const current = neoforgeView([member('../sample-mod')]);
    const build = await buildModpackJars(session, modpacks, current);
    expect(build.problems).toEqual([]);
    const jar = unzipSync(build.jars[0]?.data ?? new Uint8Array());
    expect(jar['META-INF/neoforge.mods.toml']).toBeDefined();
    expect(jar['fabric.mod.json']).toBeUndefined();
    const target = targetById('mc-26.3')?.target;
    if (target === undefined) throw new Error('no target');
    const build26 = await modpackNeoForgeBuild(current.modpack);
    expect(build26).toBe((await target.loadNeoForgeFacts?.())?.version);
    const mrpack = modpackMrpack(current.modpack, target, build.jars, [], build26);
    const index = JSON.parse(
      strFromU8(unzipSync(mrpack.data)['modrinth.index.json'] ?? new Uint8Array()),
    );
    expect(index.dependencies).toEqual({ minecraft: target.mcVersion, neoforge: build26 });
    // No Fabric API in a NeoForge pack.
    expect(index.files).toEqual([]);
    expect(mrpack.loaderLine).toBeNull();
  });

  it('names a brought-in pack’s own NeoForge build, and refuses a pack with no build', async () => {
    const pack = { ...neoforgeView([]).modpack, neoforge: '99.0.1-beta' };
    expect(await modpackNeoForgeBuild(pack)).toBe('99.0.1-beta');
    const target = targetById('mc-26.3')?.target;
    if (target === undefined) throw new Error('no target');
    expect(() => modpackMrpack(pack, target, [], [], null)).toThrow(ModpackProblemCodes.noNeoForge);
  });

  it('refuses a member made only for Fabric in a NeoForge pack, and one made only for NeoForge in a Fabric pack, by name', async () => {
    const fabricOnly = setup();
    const neo = await buildModpackJars(
      fabricOnly.session,
      fabricOnly.modpacks,
      neoforgeView([member('../sample-mod')]),
    );
    expect(neo.ok).toBe(false);
    expect(neo.problems).toEqual([
      expect.objectContaining({
        code: ModpackProblemCodes.memberLoader,
        message: memberLoaderMessage('MSM Sample Mod', 'neoforge'),
      }),
    ]);
    expect(neo.problems[0]?.message).toBe(
      'MSM Sample Mod is not made for NeoForge, and this modpack is a NeoForge one. Open it and choose NeoForge or Both in Pack settings, under Which mod loader is it for?',
    );
    const neoforgeOnly = setup(['neoforge']);
    const fabric = await buildModpackJars(
      neoforgeOnly.session,
      neoforgeOnly.modpacks,
      view([member('../sample-mod')]),
    );
    expect(fabric.problems.map((problem) => problem.code)).toEqual([
      ModpackProblemCodes.memberLoader,
    ]);
  });
});
