/**
 * The session's changes to Minecraft (ADR 0150 D8, B1225): **Put Minecraft's back** on a picture
 * removes it and its sidecar in one undo step, and the changes pass publishes the changes and the
 * four notes of Things to fix. The files are MSM's own stand-ins at Minecraft's paths, never
 * Mojang's.
 */

import { createMemoryFileSystem, type ResourceLocation, utf8 } from '@msm/core';
import { describe, expect, it } from 'vitest';
import type { MinecraftEntry } from '../../src/renderer/src/minecraft-files/catalogue';
import { minecraftCatalogue } from '../../src/renderer/src/minecraft-files/catalogue';
import { changeOf, putBack } from '../../src/renderer/src/minecraft-files/copy-model';
import type { MinecraftPathAnswer } from '../../src/shared/platform';
import { makePng } from '../helpers/synthetic-jar';
import { LISTING, NAMES, placesFor } from '../minecraft-files/fixture';
import { newSession } from '../session-fixture';

/** The changes pass reads the game after a validation pass: generous under a loaded machine. */
const POLL = { timeout: 10_000 };

const json = (value: unknown) => utf8.encode(JSON.stringify(value));

const RECIPE = {
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:stone'],
  result: { id: 'minecraft:stone_bricks', count: 1 },
};
const PICTURE = makePng(16, 32);
const SIDECAR = json({ animation: { frametime: 4 } });

/** Minecraft's stand-in files by the reader's path. */
const GAME: ReadonlyMap<string, Uint8Array> = new Map([
  ['data/minecraft/recipe/stone_bricks.json', json(RECIPE)],
  ['data/minecraft/tags/block/mineable/pickaxe.json', json({ values: ['minecraft:stone'] })],
  ['assets/minecraft/textures/block/lava_still.png', PICTURE],
  ['minecraft/lang/de_de.json', json({ 'msm.one': 'Eins' })],
]);

async function setUp(options: { listed?: boolean } = {}) {
  const fs = createMemoryFileSystem();
  const { session, platform } = newSession(fs);
  const reads: string[][] = [];
  if (options.listed !== false) {
    platform.minecraft.listFiles = async (mcVersion) => ({
      version: mcVersion,
      jar: LISTING.jar.map((entry) => ({ ...entry })),
      store: LISTING.store.map((entry) => ({ ...entry })),
    });
    platform.minecraft.readFiles = async (_version, paths) => {
      reads.push([...paths]);
      return paths.map((path): MinecraftPathAnswer => {
        const bytes = GAME.get(path);
        return bytes === undefined
          ? { path, ok: false, reason: 'not-found' }
          : { path, ok: true, bytes };
      });
    };
  }
  await session.newProject();
  const places = await placesFor(session.target);
  const entries = minecraftCatalogue({ listing: LISTING, places, names: NAMES }).entries;
  const entry = (path: string): MinecraftEntry => {
    const found = entries.find((each) => each.path === path);
    if (found === undefined) throw new Error(`No entry for ${path}`);
    return found;
  };
  const project = () => {
    const state = session.snapshot.project;
    if (state === null) throw new Error('No project');
    return state;
  };
  const codes = () =>
    session.snapshot.problems
      .filter((problem) => problem.code.startsWith('minecraft.'))
      .map((problem) => `${problem.code} ${problem.elementId ?? problem.file ?? ''}`)
      .sort();
  return { fs, session, entry, project, reads, codes };
}

describe('Put Minecraft’s back through the session (ADR 0150 D3)', () => {
  it('removes a picture and its sidecar in one undo step, undone and redone', async () => {
    const { fs, session, entry, project } = await setUp();
    const lava = entry('assets/minecraft/textures/block/lava_still.png');
    const change = changeOf(lava, makePng(16, 48), project(), { sidecar: SIDECAR });
    await session.applyChangeset(change.items, change.label, { writes: change.writes });
    const paths = () =>
      project()
        .namespaces.find((each) => each.name === 'minecraft')
        ?.assets.map((asset) => asset.path)
        .sort() ?? [];
    expect(paths()).toEqual([
      'textures/block/lava_still.png',
      'textures/block/lava_still.png.mcmeta',
    ]);

    const back = putBack(project(), { asset: 'textures/block/lava_still.png' }, 'Lava');
    const result = await session.applyChangeset(back.items, back.label, {
      removes: back.removeAssets,
    });
    expect(result.removed).toEqual([
      'minecraft:textures/block/lava_still.png',
      'minecraft:textures/block/lava_still.png.mcmeta',
    ]);
    expect(session.snapshot.undoLabel).toBe("Put Minecraft's Lava back");
    expect(paths()).toEqual([]);
    expect(await fs.exists('assets/minecraft/textures/block/lava_still.png')).toBe(false);
    expect(await fs.exists('assets/minecraft/textures/block/lava_still.png.mcmeta')).toBe(false);

    expect(session.undo()).toBe(true);
    await session.flushAssetFiles();
    expect(paths()).toEqual([
      'textures/block/lava_still.png',
      'textures/block/lava_still.png.mcmeta',
    ]);
    expect(await fs.readFile('assets/minecraft/textures/block/lava_still.png.mcmeta')).toEqual(
      SIDECAR,
    );

    expect(session.redo()).toBe(true);
    await session.flushAssetFiles();
    expect(paths()).toEqual([]);
    expect(await fs.exists('assets/minecraft/textures/block/lava_still.png')).toBe(false);
  });

  it('leaves out a removal the project does not record', async () => {
    const { session } = await setUp();
    const result = await session.applyChangeset([], 'Nothing', {
      removes: [{ namespace: 'minecraft', path: 'textures/block/none.png' }],
    });
    expect(result.removed).toBeUndefined();
    expect(session.snapshot.undoLabel).toBeUndefined();
  });

  it('puts a change back by the published view, on the project as it is now', async () => {
    const { session, entry, project } = await setUp();
    const change = changeOf(
      entry('data/minecraft/recipe/stone_bricks.json'),
      json(RECIPE),
      project(),
    );
    await session.applyChangeset(change.items, change.label);
    await expect.poll(() => session.snapshot.minecraftChanges?.records.length, POLL).toBe(1);
    await session.snapshot.minecraftChanges?.putBack(
      { element: 'minecraft:stone_bricks' as ResourceLocation },
      'Test bricks',
    );
    expect(session.snapshot.undoLabel).toBe("Put Minecraft's Test bricks back");
    expect(project().namespaces.find((each) => each.name === 'minecraft')?.elements).toEqual([]);
    expect(session.undo()).toBe(true);
    expect(project().namespaces.find((each) => each.name === 'minecraft')?.elements.length).toBe(1);
  });
});

describe('the changes pass (ADR 0150 D8)', () => {
  it('publishes the changes, and says when one is the same as Minecraft’s', async () => {
    const { session, entry, project, codes } = await setUp();
    const change = changeOf(
      entry('data/minecraft/recipe/stone_bricks.json'),
      json(RECIPE),
      project(),
    );
    await session.applyChangeset(change.items, change.label);
    await expect.poll(() => session.snapshot.minecraftChanges?.records.length, POLL).toBe(1);
    expect(session.snapshot.minecraftChanges?.records[0]).toEqual({
      packPath: 'data/minecraft/recipe/stone_bricks.json',
      how: 'replaces',
      element: 'minecraft:stone_bricks',
    });
    expect(session.snapshot.minecraftChanges?.listed).toBe(true);
    await expect.poll(codes, POLL).toEqual(['minecraft.change-same minecraft:stone_bricks']);
    const same = session.snapshot.problems.find(
      (problem) => problem.code === 'minecraft.change-same',
    );
    expect(same).toMatchObject({ severity: 'info' });
    expect(same?.message).not.toMatch(/\//);

    session.setElementData('minecraft:stone_bricks' as ResourceLocation, {
      ...RECIPE,
      result: { id: 'minecraft:stone_bricks', count: 4 },
    });
    await expect.poll(codes, POLL).toEqual([]);
    expect(
      await session.snapshot.minecraftChanges?.readMinecraft(
        'data/minecraft/recipe/stone_bricks.json',
      ),
    ).toEqual(json(RECIPE));
  });

  it('says a picture the same as Minecraft’s changes nothing', async () => {
    const { session, entry, project, codes } = await setUp();
    const lava = entry('assets/minecraft/textures/block/lava_still.png');
    const change = changeOf(lava, PICTURE, project(), { sidecar: SIDECAR });
    await session.applyChangeset(change.items, change.label, { writes: change.writes });
    await expect
      .poll(codes)
      .toEqual(['minecraft.change-same assets/minecraft/textures/block/lava_still.png']);
    expect(session.snapshot.minecraftChanges?.records).toEqual([
      {
        packPath: 'assets/minecraft/textures/block/lava_still.png',
        how: 'replaces',
        asset: 'textures/block/lava_still.png',
      },
    ]);
    await session.snapshot.minecraftChanges?.putBack(
      { asset: 'textures/block/lava_still.png' },
      'Lava',
    );
    await expect.poll(() => session.snapshot.minecraftChanges, POLL).toBeUndefined();
    await expect.poll(codes, POLL).toEqual([]);
  });

  it('warns of a file Minecraft does not have on this version', async () => {
    const { session, codes } = await setUp();
    await session.applyChangeset(
      [
        {
          itemId: 'one',
          op: 'create',
          accepted: true,
          problems: [],
          elementId: 'minecraft:my_own' as ResourceLocation,
          kind: 'minecraft:recipe',
          after: RECIPE,
        },
      ],
      'Add',
    );
    await expect.poll(codes, POLL).toEqual(['minecraft.change-not-in-version minecraft:my_own']);
    const problem = session.snapshot.problems.find(
      (each) => each.code === 'minecraft.change-not-in-version',
    );
    expect(problem?.severity).toBe('warning');
    expect(problem?.message).toContain(`Minecraft ${session.target.mcVersion}`);
    expect(session.snapshot.minecraftChanges).toBeUndefined();
  });

  it('says a world generation change shapes only new land', async () => {
    const { session, codes } = await setUp();
    await session.applyChangeset(
      [
        {
          itemId: 'one',
          op: 'create',
          accepted: true,
          problems: [],
          elementId: 'minecraft:plains' as ResourceLocation,
          kind: 'minecraft:worldgen/biome',
          after: { temperature: 2 },
        },
      ],
      'Change',
    );
    await expect.poll(codes, POLL).toEqual(['minecraft.change-new-land-only minecraft:plains']);
  });

  it('says a tag change takes Minecraft’s entries out', async () => {
    const { session, entry, project, codes } = await setUp();
    const tag = entry('data/minecraft/tags/block/mineable/pickaxe.json');
    const change = changeOf(tag, json({ values: ['minecraft:stone'] }), project());
    await session.applyChangeset(change.items, change.label);
    session.setElementData('minecraft:mineable/pickaxe' as ResourceLocation, {
      values: ['minecraft:my_block'],
    });
    await expect
      .poll(() => session.snapshot.minecraftChanges?.records[0]?.how, POLL)
      .toBe('adds-to');
    expect(codes()).toEqual([]);
    session.setElementData('minecraft:mineable/pickaxe' as ResourceLocation, {
      replace: true,
      values: ['minecraft:my_block'],
    });
    await expect.poll(codes, POLL).toEqual(['minecraft.tag-takes-out minecraft:mineable/pickaxe']);
  });

  it('says a language change with no line changed changes nothing', async () => {
    const { session, entry, project, codes } = await setUp();
    const change = changeOf(entry('minecraft/lang/de_de.json'), null, project());
    await session.applyChangeset(change.items, change.label);
    session.setElementData('minecraft:de_de' as ResourceLocation, { 'msm.one': 'Eins' });
    await expect.poll(codes, POLL).toEqual(['minecraft.change-same minecraft:de_de']);
    session.setElementData('minecraft:de_de' as ResourceLocation, { 'msm.one': 'Ein' });
    await expect.poll(codes, POLL).toEqual([]);
  });

  it('knows changes by namespace and kind when the game is not set up', async () => {
    const { session, entry, project, codes } = await setUp({ listed: false });
    const change = changeOf(
      entry('data/minecraft/recipe/stone_bricks.json'),
      json(RECIPE),
      project(),
    );
    await session.applyChangeset(change.items, change.label);
    await expect.poll(() => session.snapshot.minecraftChanges?.records.length, POLL).toBe(1);
    expect(session.snapshot.minecraftChanges?.listed).toBe(false);
    expect(codes()).toEqual([]);
    expect(
      await session.snapshot.minecraftChanges?.readMinecraft(
        'data/minecraft/recipe/stone_bricks.json',
      ),
    ).toBeNull();
  });
});
