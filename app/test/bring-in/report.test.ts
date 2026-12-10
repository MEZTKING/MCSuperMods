/**
 * **What this pack is made of** (ADR 0151 D4 to D6, B1242): the groups in words, Kept as is and
 * Left out with reasons, the version line and the review's sentences, with no id or path in a
 * sentence; files kept for their name only where two kinds' id spaces meet (ADR 0156 D8); and
 * the mapping's time for a made-up pack of 8,000 files.
 */

import { describe, expect, it } from 'vitest';
import { mapPack, type ValidateElement } from '../../src/renderer/src/bring-in/map';
import { madeOfReport } from '../../src/renderer/src/bring-in/report';
import {
  DEFAULT_TARGET,
  type MadeUpFile,
  makePng,
  mapOptions,
  NEWEST_TARGET,
  OLDEST_TARGET,
  olderDataFormat,
  openMadeUp,
  packMcmeta,
} from './fixture';

const RECIPE = {
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:stick'],
  result: { id: 'minecraft:stick', count: 2 },
};

/** `text` for a regular expression. */
function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** No sentence may name a path or an id. */
function expectPlain(sentences: readonly string[]): void {
  for (const sentence of sentences) {
    expect(sentence).not.toMatch(/[a-z0-9_]+:[a-z0-9_/]+|\/[a-z]/);
  }
}

describe('What this pack is made of (ADR 0151 D4)', () => {
  it('counts the files in the picker’s groups, with kept and left-out files by reason', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'pack.png': makePng(),
      'data/msm_test/recipe/twigs.json': { json: RECIPE },
      'data/msm_test/recipe/sticks.json': { json: RECIPE },
      'data/msm_test/loot_table/blocks/moss.json': { json: { pools: [] } },
      'data/msm_test/function/hello.mcfunction': 'say Hello\n',
      'data/minecraft/recipe/stick.json': { json: RECIPE },
      'data/c/tags/item/rods.json': { json: { values: [] } },
      'assets/msm_test/textures/item/twig.png': makePng(),
      'assets/minecraft/optifine/ctm/1.properties': 'method=ctm\n',
      'assets/minecraft/optifine/ctm/2.properties': 'method=ctm\n',
      LICENSE: 'Made-up licence words.\n',
      '__MACOSX/._pack.png': new Uint8Array([0]),
    });
    const plan = await mapPack(opened, read, await mapOptions());
    const report = madeOfReport(plan);
    expect(
      report.groups.map((group) => [group.label, group.count, group.changesMinecraft]),
    ).toEqual([
      ['Pictures', 1, 0],
      ['Crafting and smelting', 3, 1],
      ['Drops and chests', 1, 0],
      ['Lists of things (tags)', 1, 0],
      ['Functions', 1, 0],
      ["The pack's own settings and picture", 2, 0],
    ]);
    expect(report.comingIn).toBe(9);
    expect(report.changesMinecraft).toBe(1);
    expect(report.otherMods).toEqual([{ namespace: 'c', count: 1 }]);
    expect(report.kept.map((reason) => [reason.words, reason.count])).toEqual([
      ['Read by OptiFine, not by Minecraft.', 2],
      ['Kept at the top of the pack, so its notice goes wherever the pack goes.', 1],
    ]);
    expect(report.leftOut.map((reason) => [reason.id, reason.count])).toEqual([['junk', 1]]);
    expect(report.versionLine).toBe(
      `Made for Minecraft ${DEFAULT_TARGET.mcVersion}. It comes in on Minecraft ${DEFAULT_TARGET.mcVersion}.`,
    );
    expect(report.sentences).toEqual([
      'It changes 1 file of Minecraft’s own.',
      '1 file changes things of another mod.',
    ]);
    expectPlain([
      report.versionLine,
      ...report.sentences,
      ...report.kept.map((each) => each.words),
    ]);
  });

  it('says what reading left out and what MSM thinks is wrong, in words', async () => {
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.resource),
      'assets/msm_test/lang/en_gb.json': '{ // a made-up note\n "a": "A" }',
      'assets/msm_test/models/block/moss.json': { json: { credit: 'made up' } },
      'assets/msm_test/models/block/wrong.json': { json: { elements: 'none' } },
    });
    const validate: ValidateElement = (element) =>
      element.id === 'msm_test:block/moss'
        ? [{ severity: 'error', code: 'schema.unknown-field', path: '/credit', message: 'x' }]
        : element.id === 'msm_test:block/wrong'
          ? [{ severity: 'error', code: 'schema.type-mismatch', path: '/elements', message: 'x' }]
          : [];
    const plan = await mapPack(opened, read, await mapOptions({ validate }));
    const report = madeOfReport(plan);
    expect(report.thinksWrong).toBe(1);
    expect(report.unknownSettings).toBe(1);
    expect(report.commentsNotKept).toBe(1);
    expect(report.sentences).toEqual([
      '1 file MCSuperMods thinks is wrong is kept as it is. You can make it editable.',
      '1 file has settings Minecraft does not read: it comes in editable, with those settings kept as they are.',
      '1 file has notes written in it, which are not kept.',
    ]);
    expectPlain(report.sentences);
  });

  it('names an older pack’s version and the files that may not work (D5)', async () => {
    const older = await olderDataFormat();
    const { opened, read } = openMadeUp({
      'pack.mcmeta': packMcmeta(older.format),
      'data/msm_test/recipe/old.json': { json: { type: 'minecraft:crafting_shaped', count: 2 } },
      'data/msm_test/recipe/fine.json': { json: RECIPE },
    });
    const validate: ValidateElement = (element) =>
      element.id === 'msm_test:old'
        ? [{ severity: 'error', code: 'schema.missing-field', path: '/key', message: 'x' }]
        : [];
    const plan = await mapPack(opened, read, await mapOptions({ validate }));
    // Releases sharing the older format are named as a span ending at the newest of them.
    expect(madeOfReport(plan).versionLine).toMatch(
      new RegExp(
        `^Made for Minecraft ([^ ]+ to )?${escaped(older.name)}: 1 file may not work on ${escaped(DEFAULT_TARGET.mcVersion)} and is kept as it is\\.$`,
      ),
    );
    const unchecked = await mapPack(opened, read, await mapOptions());
    expect(madeOfReport(unchecked).versionLine).toMatch(
      new RegExp(
        `^Made for Minecraft ([^ ]+ to )?${escaped(older.name)}\\. It comes in on Minecraft ${escaped(DEFAULT_TARGET.mcVersion)}\\.$`,
      ),
    );
  });

  it('says when a pack listed online for one version says another, and offers the Move', async () => {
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
    expect(madeOfReport(plan).sentences).toEqual([
      `Listed online for Minecraft ${NEWEST_TARGET.mcVersion}, but the pack says it is for Minecraft ${OLDEST_TARGET.mcVersion}.`,
      `After it is in, you can move it to Minecraft ${NEWEST_TARGET.mcVersion}, the version of your mod.`,
    ]);
  });

  it('counts files kept for their name only where spaces meet, never as wrong (ADR 0156 D8)', async () => {
    const files = {
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/tags/block/soft.json': { json: { values: [] } },
      'data/msm_test/tags/item/soft.json': { json: { values: [] } },
      'data/msm_test/loot_table/soft.json': { json: { pools: [] } },
      'data/msm_test/recipe/soft.json': { json: RECIPE },
    } satisfies Record<string, MadeUpFile>;
    const { opened, read } = openMadeUp(files);
    const shared = madeOfReport(await mapPack(opened, read, await mapOptions()));
    expect(shared.sameName).toBe(0);
    expect(shared.keptCount).toBe(0);
    // Made up: every tag in one space.
    const spacesOf = (kindId: string) =>
      kindId.startsWith('minecraft:tag/') ? ['tag'] : [kindId.slice('minecraft:'.length)];
    const report = madeOfReport(await mapPack(opened, read, await mapOptions({ spacesOf })));
    expect(report.sameName).toBe(1);
    expect(report.thinksWrong).toBe(0);
    expect(report.kept.map((each) => each.words)).toEqual([
      'The pack’s list of blocks has the same name, and the two cannot share one: this one is kept as it is.',
    ]);
    expectPlain(report.kept.map((each) => each.words));
  });

  it('maps a made-up pack of 8,000 files', async () => {
    const files: Record<string, MadeUpFile> = {
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
    };
    const picture = makePng();
    for (let i = 0; i < 2000; i += 1) {
      files[`data/msm_test/recipe/r${i}.json`] = { json: RECIPE };
      files[`data/msm_test/loot_table/blocks/b${i}.json`] = { json: { pools: [] } };
      files[`assets/msm_test/models/block/m${i}.json`] = {
        json: { parent: 'minecraft:block/cube_all' },
      };
      files[`assets/msm_test/textures/block/t${i}.png`] = picture;
    }
    const { opened, read } = openMadeUp(files);
    const options = await mapOptions();
    await mapPack(
      openMadeUp({ 'pack.mcmeta': files['pack.mcmeta'] as MadeUpFile }).opened,
      read,
      options,
    );
    const started = performance.now();
    const plan = await mapPack(opened, read, options);
    const ms = performance.now() - started;
    expect(plan.files).toHaveLength(8001);
    console.info(`B1242: mapped 8,001 made-up files in ${Math.round(ms)} ms`);
    expect(ms).toBeLessThan(30_000);
  });
});
