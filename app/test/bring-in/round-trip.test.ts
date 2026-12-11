/**
 * The round trip (ADR 0151 D7; B1246): MSM's own made-up packs brought in through main, opened,
 * and exported again with the existing exporters (the session's data pack and resource pack
 * exports), compared file by file: JSON equal once parsed, structure templates equal once read,
 * functions by their lines, everything else byte for byte, and every other difference for a
 * listed reason. A data pack, a resource pack, a pack with both, an overlay pack and a pack with
 * kept files, and the census's cases: a key written twice and a structure template MSM cannot
 * read.
 */

import { unzipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bringInStructureImporter, type MapPackOptions } from '../../src/renderer/src/bring-in/map';
import {
  compareRoundTrip,
  type ExportedPacks,
  type RoundTripResult,
} from '../../src/renderer/src/bring-in/round-trip';
import { writeNewMod } from '../../src/renderer/src/bring-in/write';
import {
  DEFAULT_TARGET,
  type MadeUpFile,
  madeUpStructure,
  makePng,
  olderDataFormat,
  packMcmeta,
} from './fixture';
import { type BringInRig, bringInRig, bytesOf, madeUpOgg, newModPlugins } from './write-session';

let rig: BringInRig;

beforeEach(async () => {
  rig = await bringInRig();
});

afterEach(async () => {
  await rig.dispose();
});

const RECIPE = {
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:stick'],
  result: { id: 'minecraft:stick', count: 2 },
};

const readStructure = (bytes: Uint8Array) =>
  bringInStructureImporter(bytes, DEFAULT_TARGET) as never;

/** Brings `files` in as a new mod, exports `packs` and compares. */
async function roundTrip(
  files: Readonly<Record<string, MadeUpFile>>,
  packs: readonly ('data' | 'resource')[],
  extra: Partial<MapPackOptions> = {},
): Promise<RoundTripResult> {
  const opened = await rig.openPack(files);
  const plan = await rig.map(opened, extra);
  const session = rig.session();
  const outcome = await writeNewMod(
    { bringIn: rig.service, open: (root) => session.openPath(root) },
    {
      handle: opened.handle,
      parent: await rig.parent(),
      folderName: 'Round trip',
      keepOriginal: false,
      plan,
      name: 'Round trip',
      registry: session.registry,
      plugins: newModPlugins(),
      source: null,
    },
  );
  if (!outcome.ok) throw new Error(outcome.reason);
  const exported: { -readonly [key in keyof ExportedPacks]: ExportedPacks[key] } = {};
  for (const pack of packs) {
    const before = rig.saved.length;
    const report = await session.exportPack(pack, 'zip');
    const errors = report.problems.filter((problem) => problem.severity === 'error');
    expect(errors, `${pack}: ${JSON.stringify(errors)}`).toEqual([]);
    const zip = rig.saved[before]?.data;
    if (zip === undefined) throw new Error(`The ${pack} pack was not exported.`);
    exported[pack === 'data' ? 'datapack' : 'resourcepack'] = new Map(
      Object.entries(unzipSync(zip)).filter(([path]) => !path.endsWith('/')),
    );
  }
  return compareRoundTrip({
    plan,
    original: new Map(Object.entries(files).map(([path, file]) => [path, bytesOf(file)])),
    exported,
    readStructure,
    notWritten: outcome.notWritten.map((entry) => entry.path),
  });
}

/** The differences as `reason path`, sorted. */
function reasons(result: RoundTripResult): string[] {
  return result.differences.map((each) => `${each.reason} ${each.path}`).sort();
}

describe('the round trip (ADR 0151 D7)', () => {
  it('gives a data pack back, a key written twice and a template MSM cannot read included', async () => {
    const result = await roundTrip(
      {
        'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
        'data/msm_test/recipe/twigs.json': { json: RECIPE },
        'data/msm_test/recipe/twice.json':
          '{ "type": "minecraft:crafting_shapeless", "ingredients": ["minecraft:dirt"],\n' +
          '  "result": { "id": "minecraft:stick", "count": 1 }, "result": { "id": "minecraft:stick", "count": 3 } }\n',
        'data/msm_test/recipe/noted.json':
          '// Made up by MSM\n{ "type": "minecraft:crafting_shapeless", "ingredients": ["minecraft:sand"], "result": { "id": "minecraft:stick" }, }\n',
        'data/msm_test/tags/item/soft.json': { json: { values: ['minecraft:stick'] } },
        'data/msm_test/tags/block/soft.json': {
          json: { replace: false, values: ['minecraft:dirt'] },
        },
        'data/msm_test/loot_table/blocks/soft.json': { json: { pools: [] } },
        'data/msm_test/function/hello.mcfunction':
          'say Hello from a made-up pack\r\nsay again\r\n\r\n',
        'data/msm_test/structure/hut.nbt': await madeUpStructure(),
        'data/msm_test/structure/broken.nbt': 'Not a structure: MSM made-up bytes',
      },
      ['data'],
      { importStructure: bringInStructureImporter },
    );
    expect(result.unexpected).toEqual([]);
    expect(reasons(result)).toEqual(['added-by-msm msm.export.json']);
    expect(result.same + result.sameOnceRead).toBe(10);
  });

  it('gives a resource pack back, its junk left out', async () => {
    const result = await roundTrip(
      {
        'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.resource),
        'pack.png': makePng(4, 4),
        'assets/msm_test/textures/block/ruby.png': makePng(2, 2),
        'assets/msm_test/textures/block/ruby.png.mcmeta': { json: { animation: { frametime: 4 } } },
        'assets/msm_test/lang/en_us.json': { json: { 'block.msm_test.ruby': 'Ruby' } },
        'assets/msm_test/sounds.json': {
          json: { 'block.ruby.chime': { sounds: ['msm_test:ruby/chime'] } },
        },
        'assets/msm_test/sounds/ruby/chime.ogg': madeUpOgg(),
        'assets/msm_test/models/block/ruby.json': {
          json: { parent: 'minecraft:block/cube_all', textures: { all: 'msm_test:block/ruby' } },
        },
        'assets/msm_test/blockstates/ruby.json': {
          json: { variants: { '': { model: 'msm_test:block/ruby' } } },
        },
        'assets/msm_test/items/ruby.json': {
          json: { model: { type: 'minecraft:model', model: 'msm_test:block/ruby' } },
        },
        '__MACOSX/._pack.png': 'junk',
        '.DS_Store': 'junk',
      },
      ['resource'],
    );
    expect(result.unexpected).toEqual([]);
    expect(reasons(result)).toEqual([
      'added-by-msm msm.export.json',
      'left-out .DS_Store',
      'left-out __MACOSX/._pack.png',
      'pack-picture pack.png',
    ]);
  });

  it('gives a pack with both back as its data pack and its resource pack', async () => {
    const result = await roundTrip(
      {
        'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
        'data/msm_test/recipe/twigs.json': { json: RECIPE },
        'data/msm_test/function/hello.mcfunction': 'say Hello\n',
        'assets/msm_test/textures/item/twig.png': makePng(2, 2),
        'assets/msm_test/lang/en_us.json': { json: { 'item.msm_test.twig': 'Twig' } },
      },
      ['data', 'resource'],
    );
    expect(result.unexpected).toEqual([]);
    // One pack.mcmeta for both: the resource pack's names the resource pack format.
    expect(reasons(result)).toEqual([
      'added-by-msm msm.export.json',
      'added-by-msm msm.export.json',
      'formats pack.mcmeta',
    ]);
  });

  it('lays an overlay over its base and gives the others back where they were', async () => {
    const own = DEFAULT_TARGET.packFormats.data;
    const older = (await olderDataFormat()).format;
    const result = await roundTrip(
      {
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
        'msm_for_older/data/msm_test/recipe/twigs.json': { json: { ...RECIPE, group: 'older' } },
      },
      ['data'],
    );
    expect(result.unexpected).toEqual([]);
    expect(reasons(result)).toEqual([
      'added-by-msm msm.export.json',
      'laid-over data/msm_test/recipe/twigs.json',
      'laid-over msm_for_this/data/msm_test/recipe/twigs.json',
      'laid-over pack.mcmeta',
    ]);
  });

  it('gives kept files back byte for byte, each in its layer, and a template read later as it was', async () => {
    const result = await roundTrip(
      {
        'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
        LICENSE: 'Made-up licence words of an MSM test pack.\n',
        'README.md': '# A made-up pack\n',
        'data/msm_test/recipe/twigs.json': { json: RECIPE },
        'data/msm_test/profiles/default.json': '// MSM made-up settings\n{ "height": 4, }\n',
        'data/msm_test/structure/hut.nbt': await madeUpStructure(),
        'assets/msm_test/optifine/sky/world0/sky1.properties': 'fade=made-up\n',
        'assets/msm_test/textures/block/ruby.png': makePng(2, 2),
      },
      ['data', 'resource'],
    );
    expect(result.unexpected).toEqual([]);
    // One pack.mcmeta for both: the resource pack's names the resource pack format.
    expect(reasons(result)).toEqual([
      'added-by-msm msm.export.json',
      'added-by-msm msm.export.json',
      'formats pack.mcmeta',
    ]);
  });
});

describe('compareRoundTrip', () => {
  it('names a changed file, a missing one and one the pack never had as unexpected', async () => {
    const opened = await rig.openPack({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/recipe/twigs.json': { json: RECIPE },
      'data/msm_test/recipe/gone.json': { json: RECIPE },
      LICENSE: 'Made-up words.\n',
    });
    const plan = await rig.map(opened);
    const enc = new TextEncoder();
    const result = compareRoundTrip({
      plan,
      original: new Map([
        ['pack.mcmeta', bytesOf(packMcmeta(DEFAULT_TARGET.packFormats.data))],
        ['data/msm_test/recipe/twigs.json', bytesOf({ json: RECIPE })],
        ['data/msm_test/recipe/gone.json', bytesOf({ json: RECIPE })],
        ['LICENSE', enc.encode('Made-up words.\n')],
      ]),
      exported: {
        datapack: new Map([
          ['pack.mcmeta', bytesOf(packMcmeta(DEFAULT_TARGET.packFormats.data))],
          ['data/msm_test/recipe/twigs.json', bytesOf({ json: { ...RECIPE, group: 'x' } })],
          ['LICENSE', enc.encode('Made-up words.\r\n')],
          ['data/msm_test/recipe/extra.json', bytesOf({ json: RECIPE })],
        ]),
      },
    });
    expect(result.unexpected.map((each) => `${each.path}: ${each.words}`).sort()).toEqual([
      'LICENSE: Its content changed.',
      'data/msm_test/recipe/extra.json: Not in the pack.',
      'data/msm_test/recipe/gone.json: Missing from the export.',
      'data/msm_test/recipe/twigs.json: Its content changed.',
    ]);
  });

  it('lists an older pack’s renamed folders', async () => {
    const older = await olderDataFormat();
    const opened = await rig.openPack({
      'pack.mcmeta': packMcmeta(older.format),
      'data/msm_test/functions/hello.mcfunction': 'say Hello\n',
    });
    const plan = await rig.map(opened);
    const renamed = plan.files.find((each) => each.outcome === 'element');
    expect(renamed).toMatchObject({ packPath: 'data/msm_test/function/hello.mcfunction' });
    const result = compareRoundTrip({
      plan,
      original: new Map([
        ['pack.mcmeta', bytesOf(packMcmeta(older.format))],
        ['data/msm_test/functions/hello.mcfunction', bytesOf('say Hello\n')],
      ]),
      exported: {
        datapack: new Map([
          ['pack.mcmeta', bytesOf(packMcmeta(older.format))],
          ['data/msm_test/function/hello.mcfunction', bytesOf('say Hello\n')],
        ]),
      },
    });
    expect(result.unexpected).toEqual([]);
    expect(reasons(result)).toEqual(['renamed data/msm_test/functions/hello.mcfunction']);
  });
});
