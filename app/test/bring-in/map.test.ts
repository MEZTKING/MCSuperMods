/**
 * What becomes what (ADR 0151 D4 to D6, B1242): every file of a made-up pack or mod placed in
 * any namespace as an element, an asset, kept as is or left out, the version it comes in on, the
 * overlays, an older pack's renamed folders, and the elements checked.
 */

import type { Json } from '@msm/core';
import type { SchemaProblem } from '@msm/schemas';
import { describe, expect, it } from 'vitest';
import {
  type AssetOutcome,
  type BringInPlan,
  bringInStructureImporter,
  type ElementOutcome,
  type FileOutcome,
  type KeptOutcome,
  type LeftOutOutcome,
  mapPack,
  type ValidateElement,
} from '../../src/renderer/src/bring-in/map';
import {
  DEFAULT_TARGET,
  history,
  madeUpStructure,
  makePng,
  mapOptions,
  NEWEST_TARGET,
  OLDEST_TARGET,
  olderDataFormat,
  openMadeUp,
  packMcmeta,
} from './fixture';

function file(plan: BringInPlan, path: string): FileOutcome {
  const found = plan.files.find((each) => each.path === path);
  if (found === undefined) throw new Error(`No outcome for ${path}`);
  return found;
}

const element = (plan: BringInPlan, path: string) => file(plan, path) as ElementOutcome;
const asset = (plan: BringInPlan, path: string) => file(plan, path) as AssetOutcome;
const kept = (plan: BringInPlan, path: string) => file(plan, path) as KeptOutcome;
const leftOut = (plan: BringInPlan, path: string) => file(plan, path) as LeftOutOutcome;

const RECIPE = {
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:stick'],
  result: { id: 'minecraft:stick', count: 2 },
};

describe('what becomes what (ADR 0151 D4)', () => {
  it('places a data pack’s files in its own namespace as elements of their kinds', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/recipe/twigs.json': { json: RECIPE },
      'data/msm_test/function/hello.mcfunction': 'say Hello from a made-up pack\n\n',
      'data/msm_test/tags/block/soft.json': { json: { values: ['minecraft:dirt'] } },
      'data/msm_test/worldgen/biome/glade.json': { json: { has_precipitation: true } },
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(plan.kind).toBe('datapack');
    expect(element(plan, 'data/msm_test/recipe/twigs.json')).toMatchObject({
      outcome: 'element',
      kindId: 'minecraft:recipe',
      id: 'msm_test:twigs',
      data: RECIPE,
      group: 'crafting',
    });
    expect(element(plan, 'data/msm_test/function/hello.mcfunction')).toMatchObject({
      kindId: 'minecraft:function',
      id: 'msm_test:hello',
      data: { lines: ['say Hello from a made-up pack'] },
      group: 'functions',
    });
    expect(element(plan, 'data/msm_test/tags/block/soft.json')).toMatchObject({
      kindId: 'minecraft:tag/block',
      group: 'tags',
    });
    expect(element(plan, 'data/msm_test/worldgen/biome/glade.json')).toMatchObject({
      kindId: 'minecraft:worldgen/biome',
      group: 'worldgen',
    });
    expect(plan.namespaces).toEqual(['msm_test']);
    expect(plan.mainNamespace).toBe('msm_test');
  });

  it('gives the pack settings the id pack beside a recipe of that name: free in its own space', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/recipe/pack.json': { json: RECIPE },
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(element(plan, 'data/msm_test/recipe/pack.json').id).toBe('msm_test:pack');
    expect(element(plan, 'pack.mcmeta')).toMatchObject({
      kindId: 'minecraft:pack_mcmeta',
      id: 'msm_test:pack',
    });
    // Where the two spaces meet, the pack settings take the next free name, as before.
    const whole = await mapPack(opened, read, await mapOptions({ spacesOf: () => ['*'] }));
    expect(element(whole, 'pack.mcmeta').id).toBe('msm_test:pack_2');
  });

  it('makes pack.mcmeta the pack settings element and pack.png the pack picture', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.resource, undefined, {
        filter: { block: [{ namespace: 'msm_hidden' }] },
      }),
      'pack.png': makePng(),
      'assets/msm_test/textures/block/moss.png': makePng(),
    });
    const plan = await mapPack(opened, read, await mapOptions());
    const meta = element(plan, 'pack.mcmeta');
    expect(meta).toMatchObject({ kindId: 'minecraft:pack_mcmeta', id: 'msm_test:pack' });
    expect(meta.group).toBe('pack');
    expect((meta.data as { filter: Json }).filter).toEqual({
      block: [{ namespace: 'msm_hidden' }],
    });
    expect(asset(plan, 'pack.png')).toMatchObject({
      outcome: 'asset',
      namespace: 'msm_test',
      assetPath: 'pack.png',
      role: 'pack-picture',
    });
  });

  it('turns pictures, sounds, words and shader sources into assets, read by nobody', async () => {
    const { opened, read, reads } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.resource),
      'assets/msm_test/textures/block/moss.png': makePng(),
      'assets/msm_test/textures/block/moss.png.mcmeta': { json: { animation: {} } },
      'assets/msm_test/sounds/step.ogg': new Uint8Array([1, 2, 3]),
      'assets/msm_test/texts/splashes.txt': 'Made up!\n',
      'assets/msm_test/shaders/include/glow.glsl': '// made up\n',
      'assets/msm_test/lang/en_gb.json': { json: { 'block.msm_test.moss': 'Moss' } },
      'assets/msm_test/sounds.json': { json: { step: { sounds: ['msm_test:step'] } } },
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(asset(plan, 'assets/msm_test/textures/block/moss.png')).toMatchObject({
      role: 'texture',
      group: 'pictures',
    });
    expect(asset(plan, 'assets/msm_test/textures/block/moss.png.mcmeta').role).toBe('texture-meta');
    expect(asset(plan, 'assets/msm_test/sounds/step.ogg')).toMatchObject({
      role: 'file',
      group: 'sounds',
    });
    expect(asset(plan, 'assets/msm_test/texts/splashes.txt').role).toBe('texts');
    expect(asset(plan, 'assets/msm_test/shaders/include/glow.glsl')).toMatchObject({
      role: 'source',
      group: 'screen-effects',
    });
    expect(element(plan, 'assets/msm_test/lang/en_gb.json')).toMatchObject({
      kindId: 'minecraft:lang',
      role: 'language',
      id: 'msm_test:en_gb',
    });
    expect(element(plan, 'assets/msm_test/sounds.json')).toMatchObject({
      kindId: 'minecraft:sounds',
      role: 'sound-event',
      id: 'msm_test:sounds',
    });
    // Only the files that become elements were read: never a picture, sound or text.
    expect(reads.sort()).toEqual([
      'assets/msm_test/lang/en_gb.json',
      'assets/msm_test/sounds.json',
    ]);
  });

  it('places files in any namespace: Minecraft’s as changes, another mod’s as changes for it', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/recipe/twigs.json': { json: RECIPE },
      'data/minecraft/recipe/stick.json': { json: RECIPE },
      'data/minecraft/tags/item/planks.json': { json: { values: ['msm_test:board'] } },
      'data/c/tags/item/rods.json': { json: { values: ['msm_test:twig'] } },
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(element(plan, 'data/minecraft/recipe/stick.json')).toMatchObject({
      id: 'minecraft:stick',
      changes: { of: 'minecraft', how: 'replaces' },
    });
    expect(element(plan, 'data/minecraft/tags/item/planks.json').changes).toEqual({
      of: 'minecraft',
      how: 'adds-to',
    });
    expect(element(plan, 'data/c/tags/item/rods.json')).toMatchObject({
      id: 'c:rods',
      changes: { of: 'other-mod', namespace: 'c' },
    });
    expect(element(plan, 'data/msm_test/recipe/twigs.json').changes).toBeUndefined();
    expect(plan.namespaces).toEqual(['c', 'minecraft', 'msm_test']);
    expect(plan.mainNamespace).toBe('msm_test');
  });

  it('keeps files no kind places, with the census’s reasons, and leaves out junk', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.resource),
      'LICENSE.txt': 'Made-up licence words for a test pack.\n',
      'notes.txt': 'A note beside the pack.\n',
      'assets/minecraft/optifine/ctm/glass/1.properties': 'method=ctm\n',
      'assets/minecraft/mcpatcher/sky/world0/sky1.properties': 'fade=true\n',
      'assets/minecraft/polytone/colormaps/grass.json': { json: {} },
      'assets/msm_test/models/block/moss.json': { json: { parent: 'minecraft:block/cube_all' } },
      'assets/msm_test/cities/street.json': { json: {} },
      'assets/minecraft/unknown_folder/thing.json': { json: {} },
      '__MACOSX/assets/._moss.png': new Uint8Array([0]),
      'assets/msm_test/.DS_Store': new Uint8Array([0]),
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(kept(plan, 'LICENSE.txt')).toMatchObject({
      outcome: 'kept',
      layer: 'resourcepack',
      keptPath: 'LICENSE.txt',
      reason: { id: 'root-file' },
    });
    expect(kept(plan, 'notes.txt').reason.id).toBe('not-read');
    expect(kept(plan, 'assets/minecraft/optifine/ctm/glass/1.properties').reason).toEqual({
      id: 'optifine',
      words: 'Read by OptiFine, not by Minecraft.',
    });
    expect(kept(plan, 'assets/minecraft/mcpatcher/sky/world0/sky1.properties').reason.id).toBe(
      'optifine',
    );
    expect(kept(plan, 'assets/minecraft/polytone/colormaps/grass.json').reason.words).toBe(
      'Read by Polytone, not by Minecraft.',
    );
    expect(kept(plan, 'assets/msm_test/cities/street.json').reason).toEqual({
      id: 'mod-folder',
      words: 'Read by the mod that owns “msm_test”.',
    });
    expect(kept(plan, 'assets/minecraft/unknown_folder/thing.json').reason.words).toBe(
      'A file Minecraft does not read.',
    );
    expect(leftOut(plan, '__MACOSX/assets/._moss.png').reason.id).toBe('junk');
    expect(leftOut(plan, 'assets/msm_test/.DS_Store').reason.id).toBe('junk');
  });

  it('reads JSON leniently and notes comments and keys written twice', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.resource),
      'assets/msm_test/lang/en_gb.json':
        '﻿{\n  // a made-up comment\n  "block.msm_test.moss": "Moss",\n}\n',
      'assets/msm_test/models/block/moss.json':
        '{ "parent": "minecraft:block/cube", "parent": "minecraft:block/cube_all" }',
      'assets/msm_test/models/block/broken.json': '{ this is not JSON',
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(element(plan, 'assets/msm_test/lang/en_gb.json')).toMatchObject({
      data: { 'block.msm_test.moss': 'Moss' },
      notes: { comments: true },
    });
    expect(element(plan, 'assets/msm_test/models/block/moss.json')).toMatchObject({
      data: { parent: 'minecraft:block/cube_all' },
      notes: { duplicateKeys: 1 },
    });
    expect(kept(plan, 'assets/msm_test/models/block/broken.json')).toMatchObject({
      reason: { id: 'not-json' },
      wouldBe: { kindId: 'minecraft:model', id: 'msm_test:block/broken' },
    });
  });

  it('makes every file of a made-up mod an element at its own id, whatever shares it (ADR 0156 D8)', async () => {
    const { opened, read } = openMadeUp({
      'fabric.mod.json': { json: { schemaVersion: 1, id: 'msm_test', version: '1.0.0' } },
      'assets/msm_test/blockstates/ruby.json': {
        json: { variants: { '': { model: 'msm_test:ruby' } } },
      },
      'assets/msm_test/items/ruby.json': {
        json: { model: { type: 'minecraft:model', model: 'msm_test:ruby' } },
      },
      'assets/msm_test/models/ruby.json': { json: { parent: 'minecraft:block/cube_all' } },
      'data/msm_test/loot_table/ruby.json': { json: { pools: [] } },
      'data/msm_test/recipe/ruby.json': { json: RECIPE },
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(plan.kind).toBe('fabric-mod');
    const byKind = new Map<string, string>();
    for (const path of [
      'assets/msm_test/blockstates/ruby.json',
      'assets/msm_test/items/ruby.json',
      'assets/msm_test/models/ruby.json',
      'data/msm_test/loot_table/ruby.json',
      'data/msm_test/recipe/ruby.json',
    ]) {
      const outcome = element(plan, path);
      expect(outcome.outcome).toBe('element');
      expect(outcome.id).toBe('msm_test:ruby');
      byKind.set(outcome.kindId, path);
    }
    expect(byKind.size).toBe(5);
    expect(plan.files.some((each) => each.outcome === 'kept')).toBe(false);
  });

  it('makes a block tag and an item tag of one id, and a configured and a placed feature, elements', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/tags/block/soft.json': { json: { values: [] } },
      'data/msm_test/tags/item/soft.json': { json: { values: [] } },
      'data/msm_test/worldgen/feature/spring.json': {
        json: { type: 'minecraft:no_op', config: {} },
      },
      'data/msm_test/worldgen/placed_feature/spring.json': {
        json: { feature: 'msm_test:spring', placement: [] },
      },
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(element(plan, 'data/msm_test/tags/block/soft.json')).toMatchObject({
      outcome: 'element',
      kindId: 'minecraft:tag/block',
      id: 'msm_test:soft',
    });
    expect(element(plan, 'data/msm_test/tags/item/soft.json')).toMatchObject({
      outcome: 'element',
      kindId: 'minecraft:tag/item',
      id: 'msm_test:soft',
    });
    expect(element(plan, 'data/msm_test/worldgen/feature/spring.json')).toMatchObject({
      outcome: 'element',
      kindId: 'minecraft:worldgen/feature',
      id: 'msm_test:spring',
    });
    expect(element(plan, 'data/msm_test/worldgen/placed_feature/spring.json')).toMatchObject({
      outcome: 'element',
      kindId: 'minecraft:worldgen/placed_feature',
      id: 'msm_test:spring',
    });
    expect(plan.files.some((each) => each.outcome === 'kept')).toBe(false);
  });

  it('still keeps the second of a made-up pair whose spaces meet, saying which thing has the name', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/tags/block/soft.json': { json: { values: [] } },
      'data/msm_test/tags/item/soft.json': { json: { values: [] } },
      'data/msm_test/recipe/soft.json': { json: RECIPE },
    });
    // Made up: block and item tags in one space; recipes in their own.
    const spacesOf = (kindId: string) =>
      kindId.startsWith('minecraft:tag/') ? ['tag'] : [kindId.slice('minecraft:'.length)];
    const plan = await mapPack(opened, read, await mapOptions({ spacesOf }));
    expect(element(plan, 'data/msm_test/tags/block/soft.json').id).toBe('msm_test:soft');
    expect(element(plan, 'data/msm_test/recipe/soft.json').id).toBe('msm_test:soft');
    expect(kept(plan, 'data/msm_test/tags/item/soft.json')).toMatchObject({
      reason: {
        id: 'same-name',
        words:
          'The pack’s list of blocks has the same name, and the two cannot share one: this one is kept as it is.',
      },
      layer: 'datapack',
      keptPath: 'data/msm_test/tags/item/soft.json',
      wouldBe: { kindId: 'minecraft:tag/item', id: 'msm_test:soft' },
    });
  });

  it('keeps the second of two files of one id when a kind declares no spaces (the whole project)', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/loot_table/ruby.json': { json: { pools: [] } },
      'data/msm_test/recipe/ruby.json': { json: RECIPE },
    });
    const spacesOf = (kindId: string) => (kindId === 'minecraft:recipe' ? ['*'] : ['loot_table']);
    const plan = await mapPack(opened, read, await mapOptions({ spacesOf }));
    expect(element(plan, 'data/msm_test/loot_table/ruby.json').id).toBe('msm_test:ruby');
    expect(kept(plan, 'data/msm_test/recipe/ruby.json').reason).toMatchObject({
      id: 'same-name',
      words:
        'The pack’s loot table has the same name, and the two cannot share one: this one is kept as it is.',
    });
  });

  it('keeps a file whose id Minecraft does not accept', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/recipe/Twigs.json': { json: RECIPE },
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(kept(plan, 'data/msm_test/recipe/Twigs.json').reason.id).toBe('bad-name');
  });

  it('reads a structure template through the importer, or leaves it to be read when opened', async () => {
    const files = {
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/structure/hut.nbt': await madeUpStructure(),
    };
    const later = openMadeUp(files);
    const deferred = await mapPack(later.opened, later.read, await mapOptions());
    expect(element(deferred, 'data/msm_test/structure/hut.nbt')).toMatchObject({
      kindId: 'minecraft:structure_template',
      id: 'msm_test:hut',
      group: 'buildings',
    });
    expect(element(deferred, 'data/msm_test/structure/hut.nbt').data).toBeUndefined();
    expect(later.reads).toEqual([]);

    const now = openMadeUp(files);
    const read = await mapPack(
      now.opened,
      now.read,
      await mapOptions({ importStructure: bringInStructureImporter }),
    );
    expect(element(read, 'data/msm_test/structure/hut.nbt').data).toMatchObject({
      size: expect.any(Array),
    });
  });

  it('leaves a mod’s code with the mod and keeps its icon', async () => {
    const { opened, read } = openMadeUp(
      {
        'fabric.mod.json': { json: { schemaVersion: 1, id: 'msm_test_mod', version: '1.0.0' } },
        'msm_test_mod.mixins.json': { json: { package: 'msm.test.mixin', mixins: [] } },
        'msm/test/MadeUpMod.class': new Uint8Array([0xca, 0xfe, 0xba, 0xbe]),
        'META-INF/MANIFEST.MF': 'Manifest-Version: 1.0\n',
        'META-INF/jars/msm-test-library.jar': new Uint8Array([0x50, 0x4b]),
        LICENSE: 'Made-up licence words.\n',
        'assets/msm_test_mod/icon.png': makePng(),
        'assets/msm_test_mod/blockstates/moss.json': {
          json: { variants: { '': { model: 'msm_test_mod:block/moss' } } },
        },
        'data/msm_test_mod/recipe/moss.json': { json: RECIPE },
      },
      { ownNamespaces: ['msm_test_mod'] },
    );
    const plan = await mapPack(opened, read, await mapOptions());
    expect(plan.kind).toBe('fabric-mod');
    expect(leftOut(plan, 'msm/test/MadeUpMod.class').reason.id).toBe('with-the-mod');
    expect(leftOut(plan, 'fabric.mod.json').reason.id).toBe('with-the-mod');
    expect(leftOut(plan, 'msm_test_mod.mixins.json').reason.id).toBe('with-the-mod');
    expect(leftOut(plan, 'META-INF/MANIFEST.MF').reason.id).toBe('with-the-mod');
    expect(leftOut(plan, 'META-INF/jars/msm-test-library.jar').reason.id).toBe('nested');
    expect(kept(plan, 'LICENSE').reason.id).toBe('root-file');
    expect(kept(plan, 'assets/msm_test_mod/icon.png').reason).toEqual({
      id: 'mod-icon',
      words: 'The mod’s icon.',
    });
    expect(element(plan, 'assets/msm_test_mod/blockstates/moss.json').kindId).toBe(
      'minecraft:block_definition',
    );
    expect(element(plan, 'data/msm_test_mod/recipe/moss.json').changes).toBeUndefined();
  });
});

describe('packs from other Minecraft versions (ADR 0151 D5)', () => {
  it('brings a pack for one of MSM’s versions in on that version', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/recipe/twigs.json': { json: RECIPE },
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(plan.target).toMatchObject({
      targetId: DEFAULT_TARGET.id,
      why: 'covers',
      covered: [DEFAULT_TARGET.id],
    });
    expect(plan.target.madeFor?.newest).toBe(DEFAULT_TARGET.mcVersion);
  });

  it('brings a pack whose range covers two versions in on the newest of them', async () => {
    const formats = [DEFAULT_TARGET.packFormats.data, NEWEST_TARGET.packFormats.data].sort(
      (a, b) => a.major - b.major || a.minor - b.minor,
    );
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(formats[0] as never, formats[1] as never),
      'data/msm_test/recipe/twigs.json': { json: RECIPE },
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(plan.target.covered[0]).toBe(NEWEST_TARGET.id);
    expect(plan.target.targetId).toBe(NEWEST_TARGET.id);
  });

  it('offers the Move when a pack for an older version goes into a newer mod, and says where it is listed', async () => {
    expect(OLDEST_TARGET.id).not.toBe(NEWEST_TARGET.id);
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(OLDEST_TARGET.packFormats.data),
      'data/msm_test/recipe/twigs.json': { json: RECIPE },
    });
    const plan = await mapPack(
      opened,
      read,
      await mapOptions({ openModTargetId: NEWEST_TARGET.id, listedFor: NEWEST_TARGET.mcVersion }),
    );
    expect(plan.target.targetId).toBe(OLDEST_TARGET.id);
    expect(plan.target.moveTo).toEqual({
      targetId: NEWEST_TARGET.id,
      mcVersion: NEWEST_TARGET.mcVersion,
    });
    expect(plan.target.listedFor).toBe(NEWEST_TARGET.mcVersion);
  });

  it('renames an older pack’s folders and brings it in on the default version', async () => {
    const older = await olderDataFormat();
    const known = await history();
    const plural = known.renames.find((rename) => rename.from === 'functions');
    const tags = known.renames.find((rename) => rename.from === 'tags/items');
    if (plural === undefined || tags === undefined) throw new Error('No rename in the history.');
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(older.format),
      [`data/msm_test/${plural.from}/hello.mcfunction`]: 'say Hello from an older pack\n',
      [`data/msm_test/${tags.from}/sticks.json`]: { json: { values: ['minecraft:stick'] } },
      // Both folders: the newer one wins and the older copy is left out.
      [`data/msm_test/${plural.from}/twice.mcfunction`]: 'say older\n',
      [`data/msm_test/${plural.to}/twice.mcfunction`]: 'say newer\n',
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(plan.target).toMatchObject({ targetId: DEFAULT_TARGET.id, why: 'older' });
    expect(plan.target.madeFor?.newest).toBe(older.name);
    expect(element(plan, `data/msm_test/${plural.from}/hello.mcfunction`)).toMatchObject({
      kindId: 'minecraft:function',
      id: 'msm_test:hello',
      packPath: `data/msm_test/${plural.to}/hello.mcfunction`,
      renamed: true,
    });
    expect(element(plan, `data/msm_test/${tags.from}/sticks.json`).kindId).toBe(
      'minecraft:tag/item',
    );
    expect(element(plan, `data/msm_test/${plural.to}/twice.mcfunction`).data).toEqual({
      lines: ['say newer'],
    });
    expect(leftOut(plan, `data/msm_test/${plural.from}/twice.mcfunction`).reason.id).toBe(
      'older-copy',
    );
    expect(plan.renamed).toBe(2);
  });

  it('keeps a newer pack’s older folder names as they are (the game reads them no more)', async () => {
    const known = await history();
    const plural = known.renames.find((rename) => rename.from === 'functions');
    if (plural === undefined) throw new Error('No rename in the history.');
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      [`data/msm_test/${plural.from}/hello.mcfunction`]: 'say Hello\n',
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(kept(plan, `data/msm_test/${plural.from}/hello.mcfunction`).outcome).toBe('kept');
    expect(plan.renamed).toBe(0);
  });

  it('lays the overlay for the chosen version over the base and keeps the others', async () => {
    const own = DEFAULT_TARGET.packFormats.data;
    const older = (await olderDataFormat()).format;
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(own, own, {
        overlays: {
          entries: [
            {
              directory: 'msm_for_this',
              min_format: [own.major, own.minor],
              max_format: [own.major, own.minor],
            },
            {
              directory: 'msm_for_older',
              min_format: [older.major, older.minor],
              max_format: [older.major, older.minor],
            },
          ],
        },
      }),
      'data/msm_test/recipe/twigs.json': { json: { ...RECIPE, group: 'base' } },
      'msm_for_this/data/msm_test/recipe/twigs.json': { json: { ...RECIPE, group: 'overlay' } },
      'msm_for_this/data/msm_test/recipe/only_here.json': { json: RECIPE },
      'msm_for_older/data/msm_test/recipe/twigs.json': { json: { ...RECIPE, group: 'older' } },
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(plan.overlays).toEqual({ laidOver: ['msm_for_this'], kept: ['msm_for_older'] });
    expect(element(plan, 'msm_for_this/data/msm_test/recipe/twigs.json')).toMatchObject({
      id: 'msm_test:twigs',
      packPath: 'data/msm_test/recipe/twigs.json',
      overlay: 'msm_for_this',
      data: { group: 'overlay' },
    });
    expect(element(plan, 'msm_for_this/data/msm_test/recipe/only_here.json').id).toBe(
      'msm_test:only_here',
    );
    expect(leftOut(plan, 'data/msm_test/recipe/twigs.json').reason.id).toBe('overlay-replaced');
    expect(kept(plan, 'msm_for_older/data/msm_test/recipe/twigs.json')).toMatchObject({
      layer: 'datapack',
      keptPath: 'msm_for_older/data/msm_test/recipe/twigs.json',
      reason: { id: 'other-version' },
    });
    // The laid-over overlay's entry leaves the pack settings; the kept one stays.
    const entries = (
      element(plan, 'pack.mcmeta').data as { overlays: { entries: { directory: string }[] } }
    ).overlays.entries;
    expect(entries.map((entry) => entry.directory)).toEqual(['msm_for_older']);
  });

  it('brings in a pack that says no format on the default version', async () => {
    const { opened, read } = openMadeUp({
      'data/msm_test/recipe/twigs.json': { json: RECIPE },
    });
    const plan = await mapPack(opened, read, await mapOptions());
    expect(plan.target).toMatchObject({ targetId: DEFAULT_TARGET.id, why: 'no-format' });
  });
});

describe('files MSM thinks are wrong (ADR 0151 D6, as amended)', () => {
  const problem = (code: SchemaProblem['code'], path = ''): SchemaProblem => ({
    severity: 'error',
    code,
    path,
    message: `A made-up ${code} problem.`,
  });
  const by =
    (problems: Readonly<Record<string, readonly SchemaProblem[]>>): ValidateElement =>
    (element) =>
      problems[element.id] ?? [];

  it('keeps a failing recipe as is with its first problem’s sentence, ready to be made editable', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/recipe/twigs.json': { json: RECIPE },
      'data/msm_test/recipe/sticks.json': {
        json: { ...RECIPE, result: { id: 'minecraft:stick', count: 'two' } },
      },
    });
    const plan = await mapPack(
      opened,
      read,
      await mapOptions({
        validate: by({ 'msm_test:sticks': [problem('schema.type-mismatch', '/result/count')] }),
      }),
    );
    expect(plan.validated).toBe(true);
    expect(element(plan, 'data/msm_test/recipe/twigs.json').outcome).toBe('element');
    expect(kept(plan, 'data/msm_test/recipe/sticks.json')).toMatchObject({
      outcome: 'kept',
      layer: 'datapack',
      keptPath: 'data/msm_test/recipe/sticks.json',
      reason: { id: 'problem', words: 'This file has a setting with the wrong kind of value.' },
      wouldBe: {
        kindId: 'minecraft:recipe',
        id: 'msm_test:sticks',
        data: { result: { count: 'two' } },
      },
    });
  });

  it('brings in editable a file whose only problems are unknown fields', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.resource),
      'assets/msm_test/models/block/moss.json': {
        json: { credit: 'Made with a made-up tool', parent: 'minecraft:block/cube_all' },
      },
    });
    const plan = await mapPack(
      opened,
      read,
      await mapOptions({
        validate: by({ 'msm_test:block/moss': [problem('schema.unknown-field', '/credit')] }),
      }),
    );
    expect(element(plan, 'assets/msm_test/models/block/moss.json')).toMatchObject({
      outcome: 'element',
      data: { credit: 'Made with a made-up tool' },
      notes: {
        unknownFields: { fields: ['/credit'], words: 'Settings Minecraft does not read.' },
      },
    });
  });

  it('keeps a mod’s own type, naming the mod, and an older Minecraft’s form', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/recipe/crushed.json': { json: { type: 'msm_machines:crushing' } },
      'data/msm_test/predicate/old.json': { json: { condition: 'minecraft:random_chance' } },
    });
    const plan = await mapPack(
      opened,
      read,
      await mapOptions({
        validate: by({
          'msm_test:crushed': [problem('schema.unknown-dispatch-key', '/type')],
          'msm_test:old': [problem('schema.missing-discriminator')],
        }),
      }),
    );
    expect(kept(plan, 'data/msm_test/recipe/crushed.json').reason).toEqual({
      id: 'mod-type',
      words: 'Made for the mod “msm_machines”’s own kind of recipe.',
    });
    expect(kept(plan, 'data/msm_test/predicate/old.json').reason).toEqual({
      id: 'older-form',
      words: 'Written for an older Minecraft.',
    });
  });

  it('never keeps a file for warnings alone', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/recipe/twigs.json': { json: RECIPE },
    });
    const plan = await mapPack(
      opened,
      read,
      await mapOptions({
        validate: by({
          'msm_test:twigs': [
            { ...problem('schema.unknown-id', '/result/id'), severity: 'warning' },
          ],
        }),
      }),
    );
    expect(element(plan, 'data/msm_test/recipe/twigs.json').outcome).toBe('element');
  });
});
