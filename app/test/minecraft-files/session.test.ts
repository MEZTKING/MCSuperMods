/**
 * Start from, Change and Put Minecraft's back through the session (ADR 0150 D3): each is one undo
 * step of `applyChangeset`, and the classification follows the project. The files are MSM's own
 * stand-ins at Minecraft's paths, never Mojang's.
 */

import { createMemoryFileSystem, utf8 } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  type MinecraftEntry,
  minecraftCatalogue,
} from '../../src/renderer/src/minecraft-files/catalogue';
import {
  minecraftChangeOf,
  minecraftChangesOf,
} from '../../src/renderer/src/minecraft-files/classify';
import {
  changeOf,
  putBack,
  selfRewriter,
  startFrom,
} from '../../src/renderer/src/minecraft-files/copy-model';
import { makePng } from '../helpers/synthetic-jar';
import { newSession } from '../session-fixture';
import { LISTING, NAMES, placesFor } from './fixture';

async function setUp() {
  const fs = createMemoryFileSystem();
  const { session } = newSession(fs);
  await session.newProject();
  const places = await placesFor(session.target);
  const listing = {
    ...LISTING,
    jar: [
      ...LISTING.jar,
      { path: 'data/minecraft/worldgen/template_pool/village/houses.json', size: 90 },
    ],
  };
  const entries = minecraftCatalogue({ listing, places, names: NAMES }).entries;
  const entry = (path: string): MinecraftEntry => {
    const found = entries.find((each) => each.path === path);
    if (found === undefined) throw new Error(`No entry for ${path}`);
    return found;
  };
  const project = () => session.snapshot.project;
  if (project() === null) throw new Error('No project');
  return {
    fs,
    session,
    places,
    listing,
    entry,
    project: () => project() as NonNullable<ReturnType<typeof project>>,
  };
}

const json = (value: unknown) => utf8.encode(JSON.stringify(value));
const RECIPE = {
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:stone'],
  result: { id: 'minecraft:stone_bricks', count: 1 },
};

describe('Change something in Minecraft through the session (ADR 0150 D3)', () => {
  it('changes a whole file in one undo step, and puts it back in one', async () => {
    const { session, entry, project, places, listing } = await setUp();
    const change = changeOf(
      entry('data/minecraft/recipe/stone_bricks.json'),
      json(RECIPE),
      project(),
    );
    await session.applyChangeset(change.items, change.label, { writes: change.writes });
    expect(session.snapshot.undoLabel).toBe("Change Minecraft's Test bricks item");
    const path = 'data/minecraft/recipe/stone_bricks.json';
    expect(minecraftChangeOf(project(), path, listing, places)).toBe('replaces');
    expect(
      minecraftChangeOf(project(), 'data/minecraft/recipe/my_own.json', listing, places),
    ).toBeNull();
    expect(minecraftChangeOf(project(), 'data/minecraft/recipe/my_own.json', null, places)).toBe(
      'replaces',
    );

    const back = putBack(project(), { element: 'minecraft:stone_bricks' }, 'Test bricks item');
    await session.applyChangeset(back.items, back.label);
    expect(minecraftChangesOf(project(), listing, places)).toEqual([]);
    expect(session.undo()).toBe(true);
    expect(minecraftChangesOf(project(), listing, places)).toEqual([
      { packPath: path, how: 'replaces', element: 'minecraft:stone_bricks' },
    ]);
    expect(session.undo()).toBe(true);
    expect(minecraftChangesOf(project(), listing, places)).toEqual([]);
  });

  it('adds to a tag until one of Minecraft’s entries is taken out', async () => {
    const { session, entry, project, places, listing } = await setUp();
    const tag = entry('data/minecraft/tags/block/mineable/pickaxe.json');
    const change = changeOf(tag, json({ values: ['minecraft:stone'] }), project());
    await session.applyChangeset(change.items, change.label);
    const path = 'data/minecraft/tags/block/mineable/pickaxe.json';
    expect(minecraftChangeOf(project(), path, listing, places)).toBe('adds-to');
    session.setElementData('minecraft:mineable/pickaxe', { replace: true, values: [] });
    expect(minecraftChangeOf(project(), path, listing, places)).toBe('replaces');
    expect(session.undo()).toBe(true);
    expect(session.undo()).toBe(true);
    expect(minecraftChangesOf(project(), listing, places)).toEqual([]);
  });

  it('changes words one line at a time and puts one line back', async () => {
    const { session, entry, project, places, listing } = await setUp();
    const change = changeOf(entry('minecraft/lang/de_de.json'), null, project());
    await session.applyChangeset(change.items, change.label);
    session.setElementData('minecraft:de_de', { 'msm.one': 'Eins', 'msm.two': 'Zwei' });
    expect(minecraftChangeOf(project(), 'assets/minecraft/lang/de_de.json', listing, places)).toBe(
      'by-key',
    );
    const back = putBack(project(), { element: 'minecraft:de_de', line: 'msm.one' });
    await session.applyChangeset(back.items, back.label);
    expect(
      session.snapshot.project?.namespaces
        .find((each) => each.name === 'minecraft')
        ?.elements.find((each) => each.id === 'minecraft:de_de')?.data,
    ).toEqual({ 'msm.two': 'Zwei' });
    expect(session.undo()).toBe(true);
    expect(
      project().namespaces.find((each) => each.name === 'minecraft')?.elements[0]?.data,
    ).toEqual({ 'msm.one': 'Eins', 'msm.two': 'Zwei' });
  });

  it('writes a picture and Minecraft’s sidecar in one undo step', async () => {
    const { fs, session, entry, project, places, listing } = await setUp();
    const lava = entry('assets/minecraft/textures/block/lava_still.png');
    const sidecar = json({ animation: { frametime: 4 } });
    const picture = makePng(16, 32);
    const change = changeOf(lava, picture, project(), { sidecar });
    await session.applyChangeset(change.items, change.label, { writes: change.writes });
    expect(await fs.readFile('assets/minecraft/textures/block/lava_still.png')).toEqual(picture);
    expect(await fs.readFile('assets/minecraft/textures/block/lava_still.png.mcmeta')).toEqual(
      sidecar,
    );
    expect(minecraftChangesOf(project(), listing, places)).toEqual([
      {
        packPath: 'assets/minecraft/textures/block/lava_still.png',
        how: 'replaces',
        asset: 'textures/block/lava_still.png',
      },
    ]);
    expect(session.undo()).toBe(true);
    expect(minecraftChangesOf(project(), listing, places)).toEqual([]);
    await expect
      .poll(() => fs.list().filter((file) => file.startsWith('assets/minecraft/')))
      .toEqual([]);
  });

  it('starts from a file in one undo step, rewriting only its references to itself', async () => {
    const { session, entry, project, places, listing } = await setUp();
    await session.schemas();
    const pool = entry('data/minecraft/worldgen/template_pool/village/houses.json');
    const bytes = json({
      fallback: 'minecraft:village/houses',
      elements: [
        {
          weight: 1,
          element: {
            element_type: 'minecraft:single_pool_element',
            location: 'minecraft:village/house',
            processors: 'minecraft:empty',
            projection: 'rigid',
          },
        },
      ],
    });
    const made = startFrom(pool, bytes, {
      namespace: 'my_mod',
      name: 'Huts',
      project: project(),
      rewriteSelf: selfRewriter((state, id) => session.referencesForRename(state, id)),
    });
    if (made === null) throw new Error('No copy');
    await session.applyChangeset(made.items, made.label);
    expect(session.snapshot.undoLabel).toBe(`Start from Minecraft's ${pool.name}`);
    const copy = project()
      .namespaces.find((each) => each.name === 'my_mod')
      ?.elements.find((each) => each.id === 'my_mod:village/huts');
    expect(copy?.data).toMatchObject({
      fallback: 'my_mod:village/huts',
      elements: [
        { element: { location: 'minecraft:village/house', processors: 'minecraft:empty' } },
      ],
    });
    // A copy in the user's namespace is the user's own: not a change to Minecraft.
    expect(minecraftChangesOf(project(), listing, places)).toEqual([]);
    expect(session.undo()).toBe(true);
    expect(project().namespaces.find((each) => each.name === 'my_mod')?.elements ?? []).toEqual([]);
  });
});
