/**
 * **Start again from the new one** (ADR 0150 D10, B1230): on a move to a newer Minecraft, a
 * whole-file change of a file Minecraft changed starts again from Minecraft's newer file in one
 * undo step, through the session's published changes view; a picture takes Minecraft's newer
 * sidecar with it (or loses its own when the newer has none); things are found by id and kind
 * (ADR 0156). The files are MSM's own stand-ins at Minecraft's paths, never Mojang's.
 */

import { createMemoryFileSystem, findElement, type Project, utf8 } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  oldChangeBytes,
  StartAgainError,
  startAgainChange,
  startAgainSubject,
} from '../../src/renderer/src/components/upgrade/parts/start-again';
import {
  type MinecraftEntry,
  minecraftCatalogue,
} from '../../src/renderer/src/minecraft-files/catalogue';
import { changeOf } from '../../src/renderer/src/minecraft-files/copy-model';
import { makePng } from '../helpers/synthetic-jar';
import { LISTING, NAMES, placesFor } from '../minecraft-files/fixture';
import { newSession } from '../session-fixture';

/** The changes pass reads the game after a validation pass: generous under a loaded machine. */
const POLL = { timeout: 10_000 };

const json = (value: unknown) => utf8.encode(JSON.stringify(value));

const OLD_RECIPE = {
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:stone'],
  result: { id: 'minecraft:stone_bricks', count: 4 },
};
const NEW_RECIPE = {
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:stone', 'minecraft:stone'],
  result: { id: 'minecraft:stone_bricks', count: 2 },
};

async function setUp() {
  const fs = createMemoryFileSystem();
  const { session, platform } = newSession(fs);
  platform.minecraft.listFiles = async (mcVersion) => ({
    version: mcVersion,
    jar: LISTING.jar.map((entry) => ({ ...entry })),
    store: LISTING.store.map((entry) => ({ ...entry })),
  });
  platform.minecraft.readFiles = async (_version, paths) =>
    paths.map((path) => ({ path, ok: false as const, reason: 'not-found' as const }));
  await session.newProject();
  const places = await placesFor(session.target);
  const entries = minecraftCatalogue({ listing: LISTING, places, names: NAMES }).entries;
  const entry = (path: string): MinecraftEntry => {
    const found = entries.find((each) => each.path === path);
    if (found === undefined) throw new Error(`No entry for ${path}`);
    return found;
  };
  const project = () => session.snapshot.project as Project;
  const assets = () =>
    project()
      .namespaces.find((each) => each.name === 'minecraft')
      ?.assets.map((asset) => asset.path)
      .sort() ?? [];
  return { fs, session, entry, project, assets };
}

describe('startAgainSubject', () => {
  const hit = {
    elementId: 'minecraft:stone_bricks',
    kind: 'minecraft:recipe',
    path: 'data/minecraft/recipe/stone_bricks.json',
    change: 'changed' as const,
    how: 'replaces' as const,
  };

  it('offers a whole-file change of a file Minecraft changed, by id and kind', () => {
    expect(startAgainSubject(hit)).toEqual({
      elementId: 'minecraft:stone_bricks',
      kind: 'minecraft:recipe',
    });
    expect(
      startAgainSubject({
        asset: { namespace: 'minecraft', path: 'textures/block/stone.png' },
        path: 'assets/minecraft/textures/block/stone.png',
        change: 'changed',
        how: 'replaces',
      }),
    ).toEqual({ asset: { namespace: 'minecraft', path: 'textures/block/stone.png' } });
  });

  it('offers nothing for a merged change, a moved, removed or added file, a mod’s own thing or a thing without a kind', () => {
    expect(startAgainSubject({ ...hit, how: 'adds-to' })).toBeNull();
    for (const change of ['moved', 'removed', 'added'] as const) {
      expect(startAgainSubject({ ...hit, change })).toBeNull();
    }
    expect(startAgainSubject({ ...hit, elementId: 'my_mod:stone_bricks' })).toBeNull();
    const { kind: _kind, ...noKind } = hit;
    expect(startAgainSubject(noKind)).toBeNull();
    expect(
      startAgainSubject({
        asset: { namespace: 'my_mod', path: 'textures/block/stone.png' },
        path: 'assets/my_mod/textures/block/stone.png',
        change: 'changed',
        how: 'replaces',
      }),
    ).toBeNull();
  });
});

describe('Start again from the new one through the session', () => {
  it('makes Minecraft’s newer recipe the change in one undo step, through the published view', async () => {
    const { session, entry, project } = await setUp();
    const change = changeOf(
      entry('data/minecraft/recipe/stone_bricks.json'),
      json(OLD_RECIPE),
      project(),
    );
    await session.applyChangeset(change.items, change.label);
    await expect.poll(() => session.snapshot.minecraftChanges?.records.length, POLL).toBe(1);
    const apply = session.snapshot.minecraftChanges?.apply;
    expect(apply).toBeDefined();

    const subject = { elementId: 'minecraft:stone_bricks', kind: 'minecraft:recipe' };
    const old = oldChangeBytes(project(), subject);
    expect(JSON.parse(utf8.decode(old as Uint8Array))).toEqual(OLD_RECIPE);
    const again = startAgainChange(project(), subject, json(NEW_RECIPE), 'Stone bricks');
    expect(again.items).toMatchObject([
      { op: 'update', elementId: 'minecraft:stone_bricks', kind: 'minecraft:recipe' },
    ]);
    await apply?.(again.items, again.label, { writes: again.writes, removes: again.removes });
    const recipe = () =>
      findElement(project(), 'minecraft:stone_bricks' as never, 'minecraft:recipe')?.data;
    expect(recipe()).toEqual(NEW_RECIPE);
    expect(session.snapshot.undoLabel).toBe("Start Stone bricks again from Minecraft's new one");

    expect(session.undo()).toBe(true);
    expect(recipe()).toEqual(OLD_RECIPE);
    expect(session.redo()).toBe(true);
    expect(recipe()).toEqual(NEW_RECIPE);
  });

  it('starts a block state again without touching the item definition of the same name', async () => {
    const { session, entry, project } = await setUp();
    const places = await placesFor(session.target);
    const items = places.kinds.find((kind) => kind.kindId === 'minecraft:item_definition');
    if (items === undefined) throw new Error('No place for item definitions');
    const itemPath = `${items.root}/minecraft/${items.folder}/stone${items.extension}`;
    const listing = { ...LISTING, jar: [...LISTING.jar, { path: itemPath, size: 40 }] };
    const all = minecraftCatalogue({ listing, places, names: NAMES }).entries;
    const itemEntry = all.find((each) => each.path === itemPath) as MinecraftEntry;
    const oldItem = { model: { type: 'minecraft:model', model: 'minecraft:item/stone' } };
    for (const [each, data] of [
      [entry('assets/minecraft/blockstates/stone.json'), { variants: { '': { model: 'a' } } }],
      [itemEntry, oldItem],
    ] as const) {
      const change = changeOf(each, json(data), project());
      await session.applyChangeset(change.items, change.label);
    }
    const subject = { elementId: 'minecraft:stone', kind: 'minecraft:block_definition' };
    const newer = { variants: { '': { model: 'minecraft:block/stone' } } };
    const again = startAgainChange(project(), subject, json(newer), 'Stone');
    await session.applyChangeset(again.items, again.label);
    expect(
      findElement(project(), 'minecraft:stone' as never, 'minecraft:block_definition')?.data,
    ).toEqual(newer);
    expect(
      findElement(project(), 'minecraft:stone' as never, 'minecraft:item_definition')?.data,
    ).toEqual(oldItem);
  });

  it('puts Minecraft’s newer picture and sidecar in place of the old pair in one undo step', async () => {
    const { fs, session, entry, project, assets } = await setUp();
    const lava = entry('assets/minecraft/textures/block/lava_still.png');
    const oldPicture = makePng(16, 48);
    const oldSidecar = json({ animation: { frametime: 4 } });
    const change = changeOf(lava, oldPicture, project(), { sidecar: oldSidecar });
    await session.applyChangeset(change.items, change.label, { writes: change.writes });

    const newPicture = makePng(16, 32);
    const newSidecar = json({ animation: { frametime: 2, interpolate: true } });
    const subject = { asset: { namespace: 'minecraft', path: 'textures/block/lava_still.png' } };
    const again = startAgainChange(project(), subject, newPicture, 'Lava', newSidecar);
    await session.applyChangeset(again.items, again.label, {
      writes: again.writes,
      removes: again.removes,
    });
    await session.flushAssetFiles();
    expect(await fs.readFile('assets/minecraft/textures/block/lava_still.png')).toEqual(newPicture);
    expect(await fs.readFile('assets/minecraft/textures/block/lava_still.png.mcmeta')).toEqual(
      newSidecar,
    );

    expect(session.undo()).toBe(true);
    await session.flushAssetFiles();
    expect(await fs.readFile('assets/minecraft/textures/block/lava_still.png')).toEqual(oldPicture);
    expect(await fs.readFile('assets/minecraft/textures/block/lava_still.png.mcmeta')).toEqual(
      oldSidecar,
    );
    expect(assets()).toEqual([
      'textures/block/lava_still.png',
      'textures/block/lava_still.png.mcmeta',
    ]);
  });

  it('takes the old sidecar out when Minecraft’s newer picture has none, and Undo brings it back', async () => {
    const { fs, session, entry, project, assets } = await setUp();
    const lava = entry('assets/minecraft/textures/block/lava_still.png');
    const change = changeOf(lava, makePng(16, 48), project(), {
      sidecar: json({ animation: {} }),
    });
    await session.applyChangeset(change.items, change.label, { writes: change.writes });
    const subject = { asset: { namespace: 'minecraft', path: 'textures/block/lava_still.png' } };
    const again = startAgainChange(project(), subject, makePng(16, 16), 'Lava', null);
    expect(again.removes).toEqual([
      { namespace: 'minecraft', path: 'textures/block/lava_still.png.mcmeta' },
    ]);
    await session.applyChangeset(again.items, again.label, {
      writes: again.writes,
      removes: again.removes,
    });
    expect(assets()).toEqual(['textures/block/lava_still.png']);
    expect(session.undo()).toBe(true);
    await session.flushAssetFiles();
    expect(assets()).toEqual([
      'textures/block/lava_still.png',
      'textures/block/lava_still.png.mcmeta',
    ]);
    expect(await fs.exists('assets/minecraft/textures/block/lava_still.png.mcmeta')).toBe(true);
  });

  it('says so when the thing is gone or Minecraft’s newer file is not JSON', async () => {
    const { project } = await setUp();
    const subject = { elementId: 'minecraft:stone_bricks', kind: 'minecraft:recipe' };
    expect(() => startAgainChange(project(), subject, json(NEW_RECIPE), 'Stone bricks')).toThrow(
      StartAgainError,
    );
  });
});
