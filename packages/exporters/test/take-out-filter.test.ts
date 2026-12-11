/**
 * **Take it out of the game** in the exports (ADR 0150 D3, D9; B1228 over the spike B1223's S6
 * and S14): the pack settings' `filter` reaches the data pack's `pack.mcmeta` as written, on every
 * target, with each recipe taken out beside the advancement that names it (a recipe filtered alone
 * fails the whole pack, S6). The exporter writes the project's `pack.mcmeta` in place of the one it
 * makes up, so nothing else is needed: a Map and a Paper plugin's data half take the same file.
 *
 * ADR 0150 F5: the Fabric content jar and the Java eject carry the filter in the mod's own
 * `pack.mcmeta` (the game honours it, S6), and nothing changes for a project without one. B1247
 * G5: the game finds a pattern anywhere in a path, so MSM's own unanchored rules of 1.5.32 are
 * re-anchored on export by one helper; a user's own rule is written as it is.
 */
import { createElement, utf8 } from '@msm/core';
import type { Json, OutputFile, Problem, Target } from '@msm/plugin-api';
import { packMcmetaKind } from '@msm/plugin-resourcepack';
import { builtInTargets } from '@msm/targets';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  anchoredFilterRule,
  createFabricContentJarExporter,
  createJavaProjectExporter,
  createMemorySink,
  createZipSink,
  dataPackExporter,
  resourcePackExporter,
  withAnchoredFilter,
} from '../src/index';

/** The rules as MSM writes them since B1247 (anchored at both ends). */
const FILTER = {
  block: [
    { namespace: '^minecraft$', path: '^recipe/stone_bricks(\\.json)?$' },
    {
      namespace: '^minecraft$',
      path: '^advancement/recipes/building_blocks/stone_bricks(\\.json)?$',
    },
    { namespace: '^minecraft$', path: '^loot_table/blocks/dirt(\\.json)?$' },
  ],
};

/** The same rules as MSM 1.5.32 wrote them (unanchored), and one of the user's own. */
const OLD_FILTER = {
  block: [
    { namespace: 'minecraft', path: 'recipe/stone_bricks(\\.json)?' },
    { namespace: 'minecraft', path: 'advancement/recipes/building_blocks/stone_bricks(\\.json)?' },
    { namespace: 'minecraft', path: 'loot_table/blocks/dirt(\\.json)?' },
    { namespace: 'minecraft', path: 'recipe/.*_slab' },
  ],
};
const OLD_FILTER_ANCHORED = {
  block: [...FILTER.block, { namespace: 'minecraft', path: 'recipe/.*_slab' }],
};

const settings = createElement({
  id: 'demo:pack',
  kind: packMcmetaKind.id,
  data: { pack: { description: 'Demo' }, filter: FILTER },
  now: () => '2026-12-10T00:00:00.000Z',
});
const oldSettings = createElement({
  id: 'demo:pack',
  kind: packMcmetaKind.id,
  data: { pack: { description: 'Demo' }, filter: OLD_FILTER },
  now: () => '2026-12-10T00:00:00.000Z',
});
const plainSettings = createElement({
  id: 'demo:pack',
  kind: packMcmetaKind.id,
  data: { pack: { description: 'Demo' } },
  now: () => '2026-12-10T00:00:00.000Z',
});
const tag: OutputFile = {
  path: 'data/demo/tags/item/gems.json',
  contents: { values: ['minecraft:diamond'] },
  layer: 'datapack',
};
const meta = { msmVersion: '1.5.32', plugins: [] };
const runtimeJar = utf8.encode('PK runtime');

async function contentJar(
  target: Target,
  files: OutputFile[],
): Promise<{ problems: Problem[]; entries: Record<string, Uint8Array> }> {
  const sink = createZipSink();
  const problems: Problem[] = [];
  await createFabricContentJarExporter({ loadRuntimeJar: async () => runtimeJar }).run({
    projectName: 'Demo',
    target,
    files,
    sink,
    problems: { report: (problem) => problems.push(problem) },
    meta,
    options: {},
  });
  return { problems, entries: unzipSync(sink.finish()) };
}

async function eject(
  target: Target,
  files: OutputFile[],
): Promise<{ problems: Problem[]; files: Map<string, Uint8Array> }> {
  const sink = createMemorySink();
  const problems: Problem[] = [];
  await createJavaProjectExporter().run({
    projectName: 'Demo',
    target,
    files,
    sink,
    problems: { report: (problem) => problems.push(problem) },
    meta,
    options: {},
  });
  return { problems, files: sink.files() };
}

const parse = (bytes: Uint8Array | undefined): { [key: string]: Json } =>
  JSON.parse(utf8.decode(bytes as Uint8Array));

describe('re-anchoring the take-out rules', () => {
  it('anchors MSM’s own rules of 1.5.32 at both ends', () => {
    expect(anchoredFilterRule({ namespace: 'minecraft', path: 'recipe/clock(\\.json)?' })).toEqual({
      namespace: '^minecraft$',
      path: '^recipe/clock(\\.json)?$',
    });
    expect(
      anchoredFilterRule({ namespace: 'minecraft', path: 'loot_table/blocks/a\\.b(\\.json)?' }),
    ).toEqual({ namespace: '^minecraft$', path: '^loot_table/blocks/a\\.b(\\.json)?$' });
  });

  it('writes the user’s own rules as they are', () => {
    const own: Json[] = [
      { namespace: 'minecraft', path: 'recipe/.*_slab' },
      { namespace: 'minecraft', path: 'recipe/.*(\\.json)?' },
      { namespace: 'demo', path: 'recipe/clock(\\.json)?' },
      { namespace: 'mine.*', path: 'recipe/clock(\\.json)?' },
      { namespace: '^minecraft$', path: '^recipe/clock(\\.json)?$' },
      { namespace: 'minecraft', path: '^recipe/clock(\\.json)?' },
      { namespace: 'minecraft', path: '(\\.json)?' },
      { namespace: 'minecraft' },
      { path: 'recipe/clock(\\.json)?' },
    ];
    for (const rule of own) expect(anchoredFilterRule(rule)).toBe(rule);
  });

  it('returns a pack.mcmeta unchanged when nothing is re-anchored', () => {
    const contents = { pack: { description: 'x' }, filter: FILTER };
    expect(withAnchoredFilter(contents)).toBe(contents);
    expect(withAnchoredFilter({ pack: { description: 'x' } })).toEqual({
      pack: { description: 'x' },
    });
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'a filter in the exports (%s)',
  (_id, target) => {
    it('writes the pack settings’ filter into the data pack’s pack.mcmeta', async () => {
      const files = packMcmetaKind.lower(settings, target);
      const sink = createMemorySink();
      const problems: Problem[] = [];
      await dataPackExporter.run({
        projectName: 'Demo',
        target,
        files: await files,
        sink,
        problems: { report: (problem) => problems.push(problem) },
        meta: { msmVersion: '1.5.31', plugins: [] },
        options: {},
      });
      expect(problems).toEqual([]);
      const pack = JSON.parse(utf8.decode(sink.files().get('pack.mcmeta') as Uint8Array));
      expect(pack.filter).toEqual(FILTER);
      expect(pack.pack.pack_format).toBe(target.packFormats.data.major);
    });

    it('re-anchors 1.5.32’s rules in the data pack and keeps the user’s own', async () => {
      const sink = createMemorySink();
      await dataPackExporter.run({
        projectName: 'Demo',
        target,
        files: await packMcmetaKind.lower(oldSettings, target),
        sink,
        problems: { report: () => {} },
        meta,
        options: {},
      });
      expect(parse(sink.files().get('pack.mcmeta')).filter).toEqual(OLD_FILTER_ANCHORED);
    });

    it('writes the filter into the Fabric mod jar’s pack.mcmeta', async () => {
      const lowered = await packMcmetaKind.lower(settings, target);
      const { problems, entries } = await contentJar(target, [...lowered, tag]);
      expect(problems.filter((problem) => problem.severity === 'error')).toEqual([]);
      const pack = parse(entries['pack.mcmeta']);
      expect(pack.filter).toEqual(FILTER);
      expect(pack.pack).toMatchObject({
        description: 'Demo',
        pack_format: target.packFormats.data.major,
      });
      expect(Object.keys(pack).sort()).toEqual(['filter', 'pack']);
      // The jar has data of its own, so no empty tag is added.
      expect(Object.keys(entries).filter((path) => path.includes('msm_pack_filter'))).toEqual([]);
    });

    it('re-anchors 1.5.32’s rules in the jar too', async () => {
      const lowered = await packMcmetaKind.lower(oldSettings, target);
      const { entries } = await contentJar(target, [...lowered, tag]);
      expect(parse(entries['pack.mcmeta']).filter).toEqual(OLD_FILTER_ANCHORED);
    });

    it('gives a jar holding only the filter one empty tag, so Fabric reads its pack.mcmeta', async () => {
      const { entries } = await contentJar(target, await packMcmetaKind.lower(settings, target));
      expect(parse(entries['pack.mcmeta']).filter).toEqual(FILTER);
      const tags = Object.keys(entries).filter((path) => path.startsWith('data/'));
      expect(tags).toEqual(['data/demo/tags/block/msm_pack_filter.json']);
      expect(parse(entries[tags[0] as string])).toEqual({ values: [] });
    });

    it('leaves pack.mcmeta out of a jar without a filter, as before', async () => {
      const lowered = await packMcmetaKind.lower(plainSettings, target);
      const { problems, entries } = await contentJar(target, [...lowered, tag]);
      expect(entries['pack.mcmeta']).toBeUndefined();
      expect(problems.map((problem) => problem.code)).toContain('export.outside-jar-folders');
      const empty = createElement({
        id: 'demo:pack',
        kind: packMcmetaKind.id,
        data: { pack: { description: 'Demo' }, filter: { block: [] } },
        now: () => '2026-12-10T00:00:00.000Z',
      });
      const none = await contentJar(target, [...(await packMcmetaKind.lower(empty, target)), tag]);
      expect(none.entries['pack.mcmeta']).toBeUndefined();
    });

    it.skipIf(target.loadJavaProject === undefined && target.javaProject === undefined)(
      'writes the filter into the ejected project’s resources',
      async () => {
        const lowered = await packMcmetaKind.lower(oldSettings, target);
        const { problems, files } = await eject(target, [...lowered, tag]);
        expect(problems.filter((problem) => problem.severity === 'error')).toEqual([]);
        const pack = parse(files.get('src/main/resources/pack.mcmeta'));
        expect(pack.filter).toEqual(OLD_FILTER_ANCHORED);
        expect(pack.pack).toMatchObject({ pack_format: target.packFormats.data.major });
        const plain = await eject(target, [
          ...(await packMcmetaKind.lower(plainSettings, target)),
          tag,
        ]);
        expect(plain.files.has('src/main/resources/pack.mcmeta')).toBe(false);
      },
    );

    it('leaves the resource pack’s own files alone (no data path matches an asset)', async () => {
      const sink = createMemorySink();
      await resourcePackExporter.run({
        projectName: 'Demo',
        target,
        files: await packMcmetaKind.lower(settings, target),
        sink,
        problems: { report: () => {} },
        meta: { msmVersion: '1.5.31', plugins: [] },
        options: {},
      });
      const pack = JSON.parse(utf8.decode(sink.files().get('pack.mcmeta') as Uint8Array));
      expect(pack.pack.pack_format).toBe(target.packFormats.resource.major);
      for (const rule of pack.filter.block as { path: string }[]) {
        expect(new RegExp(`^(?:${rule.path})$`).test('textures/block/stone.png')).toBe(false);
      }
    });
  },
);
