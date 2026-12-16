/**
 * An older target's elements and lowered files in the session (ADR 0158 A5, B1377b): element data
 * is always in the current formats (the plugins are version-free; the older target converts the
 * lowered files), so the session checks and shows an older target's elements with the schema of
 * the target they are converted from (`elementFormatsTarget`) and the lowered files with the older
 * target's own, under the folder names its game reads. Nothing changes on a current target.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createMemoryFileSystem, elementFormatsTarget, type ResourceLocation } from '@msm/core';
import type { JsonObject, Target } from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { renamedRegistryIds } from '../src/renderer/src/session/older-schemas';
import { newSession } from './session-fixture';

const current = builtInTargets.filter((bundle) => bundle.target.support !== 'older');
/** The oldest current target: the one a made-up older target is converted from. */
const oldest = current.reduce((a, b) => (b.target.dataVersion < a.target.dataVersion ? b : a));
const RENAMED = {
  'worldgen/feature': 'worldgen/configured_feature',
  'tags/worldgen/feature': 'tags/worldgen/configured_feature',
};
/** A made-up older target: the oldest current one's facts, older, with a renamed folder. */
const madeUp: TargetBundle = {
  target: {
    ...oldest.target,
    id: 'mc-1.90.1',
    mcVersion: '1.90.1',
    support: 'older',
    dataVersion: oldest.target.dataVersion - 1,
    folders: { ...oldest.target.folders, dataRenamed: RENAMED },
  } as Target,
  vendored: oldest.vendored,
};

/** A session over `targets` whose vendored files are read by target id. */
function sessionOver(targets: readonly TargetBundle[]) {
  const fs = createMemoryFileSystem();
  const made = newSession(fs, {}, { targets: [...targets] });
  const reads: string[] = [];
  made.platform.targets.readVendored = async (targetId, key) => {
    reads.push(`${targetId}:${key}`);
    const bundle = targets.find((one) => one.target.id === targetId);
    if (bundle === undefined) throw new Error(`Unknown target ${targetId}`);
    const url = bundle.vendored[key];
    if (url === undefined) throw new Error(`${targetId} has no vendored ${key}`);
    const buffer = await readFile(fileURLToPath(url));
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  };
  return { session: made.session, reads };
}

describe('renamedRegistryIds (ADR 0158 A4)', () => {
  it('moves a renamed folder registry and its tags, and nothing else', () => {
    const ids = {
      'worldgen/feature': ['demo:rocks'],
      'tag/worldgen/feature': ['demo:rocky'],
      'worldgen/placed_feature': ['demo:rocks_placed'],
    };
    expect(renamedRegistryIds(ids, RENAMED)).toEqual({
      'worldgen/configured_feature': ['demo:rocks'],
      'tag/worldgen/configured_feature': ['demo:rocky'],
      'worldgen/placed_feature': ['demo:rocks_placed'],
    });
  });
});

describe('the schemas of a made-up older target (B1377b)', () => {
  it('reads elements with the target it is converted from and lowered files with its own', async () => {
    const { session, reads } = sessionOver([...current, madeUp]);
    const opened = await session.newProject({ targetId: madeUp.target.id, folder: '/p/demo' });
    expect(opened).toEqual({ ok: true });
    const context = await session.schemas();
    expect(context.target.id).toBe(madeUp.target.id);
    expect(context.elementsTarget?.id).toBe(oldest.target.id);
    expect(context.lowered?.target.id).toBe(madeUp.target.id);
    expect(context.lowered?.schemaIndex).not.toBe(context.schemaIndex);
    expect(reads).toEqual(
      expect.arrayContaining([
        `${madeUp.target.id}:vanillaMcdocSymbols`,
        `${oldest.target.id}:vanillaMcdocSymbols`,
      ]),
    );
    session.addElement({
      id: 'demo:rocks' as ResourceLocation,
      kind: 'minecraft:worldgen/feature',
    });
    const project = session.snapshot.project;
    if (project === null) throw new Error('No project.');
    // The element side names the registry as the current formats do, the lowered side as the
    // older target's game reads the folder.
    expect(context.registries(project).ids('worldgen/feature')).toContain('demo:rocks');
    expect(context.lowered?.registries(project).ids('worldgen/configured_feature')).toContain(
      'demo:rocks',
    );
    expect(context.lowered?.registries(project).ids('worldgen/feature')).not.toContain(
      'demo:rocks',
    );
  });

  it('uses one schema for both on a current target', async () => {
    const { session, reads } = sessionOver(current);
    await session.newProject({ targetId: oldest.target.id, folder: '/p/demo' });
    const context = await session.schemas();
    expect(context.elementsTarget).toBeUndefined();
    expect(context.lowered).toBeUndefined();
    expect(reads.filter((read) => read.endsWith(':vanillaMcdocSymbols'))).toEqual([
      `${oldest.target.id}:vanillaMcdocSymbols`,
    ]);
  });
});

const older = builtInTargets.filter((bundle) => bundle.target.support === 'older');

describe.each(older.map((bundle) => [bundle.target.id, bundle] as const))(
  'the schemas of the built-in older target %s (B1377b)',
  (_id, bundle) => {
    const from = elementFormatsTarget(
      bundle.target,
      builtInTargets.map((one) => one.target),
    );

    it('is converted from a current target', () => {
      expect(from.support).toBeUndefined();
      expect(from.dataVersion).toBeGreaterThan(bundle.target.dataVersion);
    });

    it('checks an element in the current formats with no error and exports it converted', async () => {
      const { session } = sessionOver(builtInTargets);
      await session.newProject({ targetId: bundle.target.id, folder: '/p/demo' });
      expect((await session.schemas()).elementsTarget?.id).toBe(from.id);
      session.addElement({
        id: 'demo:rocks' as ResourceLocation,
        kind: 'minecraft:worldgen/feature',
      });
      session.addElement({
        id: 'demo:rocks_placed' as ResourceLocation,
        kind: 'minecraft:worldgen/placed_feature',
        data: { feature: 'demo:rocks', placement: [] },
      });
      const sky = session.registry.get('minecraft:dimension_type')?.defaultData as JsonObject;
      session.addElement({
        id: 'demo:old_sky' as ResourceLocation,
        kind: 'minecraft:dimension_type',
        data: { ...sky, has_ender_dragon_fight: true },
      });
      await session.flushValidation();
      const errors = session.snapshot.problems.filter((problem) => problem.severity === 'error');
      expect(errors.map((problem) => `${problem.code} ${problem.message}`)).toEqual([]);
      const built = await session.buildPack('data');
      const packErrors = built.report.problems.filter((problem) => problem.severity === 'error');
      expect(packErrors.map((problem) => `${problem.code} ${problem.message}`)).toEqual([]);
      expect(built.data).toBeDefined();
      // The dimension type's dragon fight is a field of the current formats only: left out of the
      // file with a warning.
      expect(built.report.problems.map((problem) => problem.code)).toContain(
        'older-target.dropped',
      );
    });

    it('names the element of a lowered file under its renamed folder in an export', async () => {
      const { session } = sessionOver(builtInTargets);
      await session.newProject({ targetId: bundle.target.id, folder: '/p/demo' });
      session.addElement({ id: 'demo:ruby_block' as ResourceLocation, kind: 'msm:block' });
      session.addElement({
        id: 'demo:rocks' as ResourceLocation,
        kind: 'minecraft:worldgen/feature',
        data: {
          type: 'minecraft:simple_block',
          to_place: { type: 'minecraft:simple', state: 'demo:ruby_block' },
        },
      });
      const built = await session.buildPack('data');
      // The block is the mod's own, so the vanilla data pack leaves the feature out, and says which
      // element made the file the export has under the folder the target's game reads.
      const left = built.report.problems.find(
        (problem) => problem.file === 'data/demo/worldgen/configured_feature/rocks.json',
      );
      expect(left?.elementId).toBe('demo:rocks');
    });

    it("shows the target's files in Where it goes and the move's views (B1377c)", async () => {
      const { session } = sessionOver(builtInTargets);
      await session.newProject({ targetId: bundle.target.id, folder: '/p/demo' });
      session.addElement({
        id: 'demo:rocks' as ResourceLocation,
        kind: 'minecraft:worldgen/feature',
        data: {
          type: 'minecraft:simple_block',
          to_place: { type: 'minecraft:simple', state: 'minecraft:stone' },
        },
      });
      expect(await session.filesOf('demo:rocks' as ResourceLocation)).toEqual([
        'datapack: data/demo/worldgen/configured_feature/rocks.json',
      ]);
      const project = session.snapshot.project;
      if (project === null) throw new Error('No project.');
      const lowered = await session.loweredElements(project, bundle.target.id);
      const [file] = lowered.files.get('demo:rocks') ?? [];
      expect(file?.path).toBe('data/demo/worldgen/configured_feature/rocks.json');
      // In the target's format: the settings inside `config`.
      expect(((file?.contents ?? {}) as JsonObject).config).toBeDefined();
    });

    it("checks a dimension type's attributes against the elements' target (B1377c)", async () => {
      const own = new Set(bundle.target.worldgen.environmentAttributes ?? []);
      const newer = from.worldgen.environmentAttributes?.find((id) => !own.has(id));
      if (newer === undefined)
        throw new Error(`${from.id} has no attribute ${bundle.target.id} lacks`);
      const { session } = sessionOver(builtInTargets);
      await session.newProject({ targetId: bundle.target.id, folder: '/p/demo' });
      const sky = session.registry.get('minecraft:dimension_type')?.defaultData as JsonObject;
      session.addElement({
        id: 'demo:frost' as ResourceLocation,
        kind: 'minecraft:dimension_type',
        data: { ...sky, attributes: { [newer]: (sky.attributes as JsonObject)?.[newer] ?? 0 } },
      });
      await session.flushValidation();
      expect(
        session.snapshot.problems
          .filter((problem) => problem.code === 'worldgen.dimension-attribute-unknown')
          .map((problem) => problem.message),
      ).toEqual([]);
      const built = await session.buildPack('data');
      expect(
        built.report.problems
          .filter((problem) => problem.code === 'older-target.dropped')
          .map((problem) => problem.file),
      ).toEqual(['data/demo/dimension_type/frost.json']);
    });
  },
);
