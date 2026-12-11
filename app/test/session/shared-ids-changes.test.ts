/**
 * App points and ADR 0150's copy model over shared names (ADR 0156 D6, D7; B1242c): a plugin's
 * change names its thing by kind, and Change Minecraft's block state then its item definition
 * makes two things, each opened and put back on its own.
 */

import { createMemoryFileSystem, type Project, utf8 } from '@msm/core';
import type { Changeset } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  changeThings,
  needsReview,
  pluginChangeItems,
} from '../../src/renderer/src/changeset/plugin-changeset';
import {
  type MinecraftEntry,
  minecraftCatalogue,
} from '../../src/renderer/src/minecraft-files/catalogue';
import {
  minecraftChangeOf,
  minecraftChangesOf,
} from '../../src/renderer/src/minecraft-files/classify';
import {
  CHOOSE_WHICH_TO_PUT_BACK,
  changeOf,
  putBack,
  startFrom,
} from '../../src/renderer/src/minecraft-files/copy-model';
import {
  builtInKindRegistry,
  elementOf,
  openSharedIdsProject,
} from '../helpers/shared-ids-project';
import { LISTING, NAMES, placesFor } from '../minecraft-files/fixture';
import { newSession } from '../session-fixture';

const BLOCK_STATE = 'minecraft:block_definition';
const ITEM_DEFINITION = 'minecraft:item_definition';
const known = () => true;

const changeset = (changes: Changeset['changes']): Changeset => ({ title: 'Test', changes });

describe('a plugin changes one of two things of one name (ADR 0156 D6)', () => {
  it('changes the thing its kind names, and refuses a change without a kind', async () => {
    const { session } = await openSharedIdsProject();
    const project = session.snapshot.project as Project;
    const withKind = pluginChangeItems(
      project,
      'test.plugin',
      changeset([
        {
          op: 'set',
          elementId: 'demo:ruby',
          elementKind: ITEM_DEFINITION,
          path: ['model', 'model'],
          value: 'minecraft:item/diamond',
        },
      ]),
      known,
    );
    expect(withKind.ok).toBe(true);
    if (!withKind.ok) return;
    expect(withKind.items).toMatchObject([
      { op: 'update', elementId: 'demo:ruby', kind: ITEM_DEFINITION },
    ]);
    await session.applyChangeset(withKind.items, 'Test');
    expect(elementOf(session.snapshot.project, 'demo:ruby', ITEM_DEFINITION)?.data).toEqual({
      model: { model: 'minecraft:item/diamond', type: 'minecraft:model' },
    });
    expect(elementOf(session.snapshot.project, 'demo:ruby', BLOCK_STATE)?.data).toEqual(
      elementOf(project, 'demo:ruby', BLOCK_STATE)?.data,
    );

    const without = pluginChangeItems(
      project,
      'test.plugin',
      changeset([{ op: 'remove', elementId: 'demo:ruby' }]),
      known,
    );
    expect(without).toEqual({
      ok: false,
      reason: 'Two things in the mod are named demo:ruby, and a change does not say which.',
    });
    // A name held once needs no kind, as before.
    expect(
      pluginChangeItems(
        project,
        'test.plugin',
        changeset([{ op: 'remove', elementId: 'demo:ruby_tools' }]),
        known,
      ).ok,
    ).toBe(true);
  });

  it('adds the second of a pair only with the spaces, and lists two things of one name apart', async () => {
    const { session } = await openSharedIdsProject();
    session.removeElement('demo:ores', { kind: 'minecraft:tag/item' });
    const project = session.snapshot.project as Project;
    const add = changeset([
      { op: 'add', id: 'demo:ores', kind: 'minecraft:tag/item', data: { values: [] } },
    ]);
    expect(pluginChangeItems(project, 'test.plugin', add, known)).toEqual({
      ok: false,
      reason: 'demo:ores already exists.',
    });
    const registry = builtInKindRegistry();
    const spaces = (kind: string) => registry.idSpacesFor(kind);
    expect(pluginChangeItems(project, 'test.plugin', add, known, undefined, spaces).ok).toBe(true);

    const both = changeset([
      {
        op: 'set',
        elementId: 'demo:ores',
        elementKind: 'minecraft:tag/block',
        path: ['x'],
        value: 1,
      },
      {
        op: 'set',
        elementId: 'demo:ores',
        elementKind: 'minecraft:tag/item',
        path: ['x'],
        value: 1,
      },
    ]);
    expect(changeThings(both).map((thing) => [thing.key, thing.elementKind])).toEqual([
      ['e:demo:ores minecraft:tag/block', 'minecraft:tag/block'],
      ['e:demo:ores minecraft:tag/item', 'minecraft:tag/item'],
    ]);
    const one = changeset([
      {
        op: 'set',
        elementId: 'demo:ores',
        elementKind: 'minecraft:tag/item',
        path: ['x'],
        value: 1,
      },
    ]);
    expect(needsReview(one, 'demo:ores', 'minecraft:tag/item')).toBe(false);
    expect(needsReview(one, 'demo:ores', 'minecraft:tag/block')).toBe(true);
  });
});

async function setUpMinecraft() {
  const fs = createMemoryFileSystem();
  const { session } = newSession(fs);
  await session.newProject();
  const places = await placesFor(session.target);
  const itemsFolder = places.kinds.find((kind) => kind.kindId === ITEM_DEFINITION);
  if (itemsFolder === undefined) throw new Error('No place for item definitions');
  const itemPath = `${itemsFolder.root}/minecraft/${itemsFolder.folder}/stone${itemsFolder.extension}`;
  const listing = {
    ...LISTING,
    jar: [
      ...LISTING.jar,
      { path: itemPath, size: 40 },
      { path: 'data/minecraft/tags/item/mineable/pickaxe.json', size: 40 },
    ],
  };
  const entries = minecraftCatalogue({ listing, places, names: NAMES }).entries;
  const entry = (path: string): MinecraftEntry => {
    const found = entries.find((each) => each.path === path);
    if (found === undefined) throw new Error(`No entry for ${path}`);
    return found;
  };
  const project = () => session.snapshot.project as Project;
  return { session, places, listing, entry, project, itemPath };
}

const json = (value: unknown) => utf8.encode(JSON.stringify(value));

describe("ADR 0150's copy model over shared names (ADR 0156 D7)", () => {
  it("changes Minecraft's block state, then its item definition: two things, each opening its own", async () => {
    const { session, entry, project, itemPath } = await setUpMinecraft();
    const blockState = entry('assets/minecraft/blockstates/stone.json');
    const item = entry(itemPath);
    expect(blockState.id).toBe(item.id);

    const first = changeOf(
      blockState,
      json({ variants: { '': { model: 'minecraft:block/stone' } } }),
      project(),
    );
    expect(first.items).toHaveLength(1);
    await session.applyChangeset(first.items, first.label);
    const second = changeOf(
      item,
      json({ model: { type: 'minecraft:model', model: 'minecraft:item/stone' } }),
      project(),
    );
    expect(second.items).toMatchObject([{ op: 'create', kind: ITEM_DEFINITION }]);
    expect(second.opens).toEqual({ element: 'minecraft:stone', kind: ITEM_DEFINITION });
    await session.applyChangeset(second.items, second.label);
    expect(elementOf(project(), 'minecraft:stone', BLOCK_STATE)).toBeDefined();
    expect(elementOf(project(), 'minecraft:stone', ITEM_DEFINITION)).toBeDefined();

    // Asked again, each opens its own change and writes nothing.
    expect(changeOf(blockState, null, project())).toMatchObject({
      items: [],
      opens: { element: 'minecraft:stone', kind: BLOCK_STATE },
    });
    expect(changeOf(item, null, project())).toMatchObject({
      items: [],
      opens: { element: 'minecraft:stone', kind: ITEM_DEFINITION },
    });
  });

  it('puts back only the one named by kind, and nothing without a kind', async () => {
    const { session, entry, project, itemPath, places, listing } = await setUpMinecraft();
    for (const each of [entry('assets/minecraft/blockstates/stone.json'), entry(itemPath)]) {
      const change = changeOf(each, json({}), project());
      await session.applyChangeset(change.items, change.label);
    }
    const records = minecraftChangesOf(project(), listing, places).filter(
      (record) => record.element === 'minecraft:stone',
    );
    expect(records.map((record) => record.kind).sort()).toEqual([BLOCK_STATE, ITEM_DEFINITION]);

    const unsure = putBack(project(), { element: 'minecraft:stone' });
    expect(unsure.items).toEqual([]);
    expect(unsure.label).toBe(CHOOSE_WHICH_TO_PUT_BACK);

    const back = putBack(project(), { element: 'minecraft:stone', kind: ITEM_DEFINITION });
    expect(back.items).toMatchObject([{ op: 'delete', kind: ITEM_DEFINITION }]);
    await session.applyChangeset(back.items, back.label);
    expect(elementOf(project(), 'minecraft:stone', ITEM_DEFINITION)).toBeUndefined();
    expect(elementOf(project(), 'minecraft:stone', BLOCK_STATE)).toBeDefined();
    // One left: an id alone puts it back again.
    expect(putBack(project(), { element: 'minecraft:stone' }).items).toMatchObject([
      { op: 'delete', kind: BLOCK_STATE },
    ]);
  });

  it('reads the tag change of its own kind when a block and an item tag share a name', async () => {
    const { session, entry, project, places, listing } = await setUpMinecraft();
    const blockTag = entry('data/minecraft/tags/block/mineable/pickaxe.json');
    const itemTag = entry('data/minecraft/tags/item/mineable/pickaxe.json');
    for (const each of [blockTag, itemTag]) {
      const change = changeOf(each, json({ values: ['minecraft:stone'] }), project());
      await session.applyChangeset(change.items, change.label);
    }
    session.setElementData(
      'minecraft:mineable/pickaxe',
      { replace: true, values: [] },
      {
        kind: 'minecraft:tag/item',
      },
    );
    expect(
      minecraftChangeOf(
        project(),
        'data/minecraft/tags/item/mineable/pickaxe.json',
        listing,
        places,
      ),
    ).toBe('replaces');
    expect(
      minecraftChangeOf(
        project(),
        'data/minecraft/tags/block/mineable/pickaxe.json',
        listing,
        places,
      ),
    ).toBe('adds-to');
  });

  it('starts from Minecraft’s file under a name another space holds when given the spaces', async () => {
    const { session, entry, project } = await setUpMinecraft();
    const recipe = entry('data/minecraft/recipe/stone_bricks.json');
    session.addElement({ id: 'demo:bricks', kind: 'minecraft:loot_table', data: { pools: [] } });
    const bytes = json({
      type: 'minecraft:crafting_shapeless',
      ingredients: [],
      result: { id: 'minecraft:stone' },
    });
    const before = startFrom(recipe, bytes, {
      namespace: 'demo',
      name: 'Bricks',
      project: project(),
    });
    expect(before?.opens).toEqual({ element: 'demo:bricks_2', kind: 'minecraft:recipe' });
    const registry = builtInKindRegistry();
    const after = startFrom(recipe, bytes, {
      namespace: 'demo',
      name: 'Bricks',
      project: project(),
      spaces: (kind) => registry.idSpacesFor(kind),
    });
    expect(after?.opens).toEqual({ element: 'demo:bricks', kind: 'minecraft:recipe' });
  });
});
