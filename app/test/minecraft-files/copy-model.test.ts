/**
 * The copy model of ADR 0150 D3 without a session: what Start from, Change and Put Minecraft's
 * back write, and the merge rules of tags. The files are MSM's own stand-ins at Minecraft's paths.
 */

import { createElement, createEmptyProject, type Project, utf8 } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  type MinecraftEntry,
  minecraftCatalogue,
} from '../../src/renderer/src/minecraft-files/catalogue';
import {
  changeOf,
  emptied,
  MinecraftCopyError,
  putBack,
  startFrom,
  tagChange,
} from '../../src/renderer/src/minecraft-files/copy-model';
import { makePng } from '../helpers/synthetic-jar';
import { LISTING, NAMES, placesFor } from './fixture';

async function entries(): Promise<readonly MinecraftEntry[]> {
  return minecraftCatalogue({
    listing: LISTING,
    places: await placesFor(),
    names: NAMES,
    soundEvents: ['entity.cow.ambient'],
  }).entries;
}

async function entry(path: string, key?: string): Promise<MinecraftEntry> {
  const found = (await entries()).find((each) => each.path === path && each.key === key);
  if (found === undefined) throw new Error(`No entry for ${path}`);
  return found;
}

const json = (value: unknown) => utf8.encode(JSON.stringify(value));

/** A project holding `elements` in their namespaces and the `minecraft` assets named. */
function project(
  elements: { id: string; kind: string; data: unknown }[] = [],
  minecraftAssets: string[] = [],
): Project {
  const out = createEmptyProject('test');
  for (const input of elements) {
    const name = input.id.slice(0, input.id.indexOf(':'));
    let namespace = out.namespaces.find((each) => each.name === name);
    if (namespace === undefined) {
      namespace = { name, elements: [], assets: [] };
      out.namespaces.push(namespace);
    }
    namespace.elements.push(
      createElement({ id: input.id as never, kind: input.kind, data: input.data as never }),
    );
  }
  if (minecraftAssets.length > 0) {
    let minecraft = out.namespaces.find((each) => each.name === 'minecraft');
    if (minecraft === undefined) {
      minecraft = { name: 'minecraft', elements: [], assets: [] };
      out.namespaces.push(minecraft);
    }
    minecraft.assets.push(...minecraftAssets.map((path) => ({ path, mediaType: 'image/png' })));
  }
  return out;
}

const RECIPE = {
  type: 'minecraft:crafting_shaped',
  pattern: ['##'],
  key: { '#': 'minecraft:stone' },
};

describe('Change Minecraft’s … (ADR 0150 D3)', () => {
  it('copies a replaced-whole file to Minecraft’s own id', async () => {
    const recipe = await entry('data/minecraft/recipe/stone_bricks.json');
    const change = changeOf(recipe, json(RECIPE), project());
    expect(change.items).toMatchObject([
      {
        op: 'create',
        elementId: 'minecraft:stone_bricks',
        kind: 'minecraft:recipe',
        after: RECIPE,
      },
    ]);
    expect(change.writes).toEqual([]);
    expect(change.opens).toEqual({ element: 'minecraft:stone_bricks', kind: 'minecraft:recipe' });
    expect(change.label).toBe("Change Minecraft's Test bricks item");
  });

  it('opens the user’s change when the project already has it', async () => {
    const recipe = await entry('data/minecraft/recipe/stone_bricks.json');
    const held = project([{ id: 'minecraft:stone_bricks', kind: 'minecraft:recipe', data: {} }]);
    const change = changeOf(recipe, json(RECIPE), held);
    expect(change.items).toEqual([]);
    expect(change.opens).toEqual({ element: 'minecraft:stone_bricks', kind: 'minecraft:recipe' });
    const stone = await entry('assets/minecraft/textures/block/stone.png');
    const painted = project([], ['textures/block/stone.png']);
    expect(changeOf(stone, makePng(), painted)).toMatchObject({
      items: [],
      writes: [],
      opens: { asset: { namespace: 'minecraft', path: 'textures/block/stone.png' } },
    });
  });

  it('starts a tag change with no entries and no replace', async () => {
    const tag = await entry('data/minecraft/tags/block/mineable/pickaxe.json');
    const change = changeOf(tag, json({ replace: false, values: ['minecraft:stone'] }), project());
    expect(change.items[0]).toMatchObject({
      elementId: 'minecraft:mineable/pickaxe',
      kind: 'minecraft:tag/block',
      after: { values: [] },
    });
    expect(emptied({ providers: [{ type: 'x' }], name: 'kept' })).toEqual({
      providers: [],
      name: 'kept',
    });
  });

  it('starts a language change and a sound event change empty, without reading the file', async () => {
    const german = await entry('minecraft/lang/de_de.json');
    expect(changeOf(german, null, project()).items).toMatchObject([
      { op: 'create', elementId: 'minecraft:de_de', kind: 'minecraft:lang', after: {} },
    ]);
    const cow = await entry('minecraft/sounds.json', 'entity.cow.ambient');
    const change = changeOf(cow, null, project());
    expect(change.items).toMatchObject([
      { op: 'create', elementId: 'minecraft:sounds', kind: 'minecraft:sounds', after: {} },
    ]);
    expect(change.opens).toEqual({
      element: 'minecraft:sounds',
      kind: 'minecraft:sounds',
      key: 'entity.cow.ambient',
    });
    const held = project([{ id: 'minecraft:sounds', kind: 'minecraft:sounds', data: { x: {} } }]);
    expect(changeOf(cow, null, held).items).toEqual([]);
  });

  it('writes a picture with Minecraft’s own sidecar beside it', async () => {
    const lava = await entry('assets/minecraft/textures/block/lava_still.png');
    const sidecar = json({ animation: { frametime: 3, frames: [0, 1, 0] } });
    const picture = makePng(16, 32);
    const change = changeOf(lava, picture, project(), { sidecar });
    expect(change.items.map((item) => [item.op, item.asset?.namespace, item.asset?.path])).toEqual([
      ['asset', 'minecraft', 'textures/block/lava_still.png'],
      ['asset', 'minecraft', 'textures/block/lava_still.png.mcmeta'],
    ]);
    expect(change.items[1]?.asset?.bytes).toEqual(sidecar);
    const splashes = await entry('assets/minecraft/texts/splashes.txt');
    expect(changeOf(splashes, utf8.encode('MSM made this\n'), project()).items).toMatchObject([
      { op: 'asset', asset: { namespace: 'minecraft', path: 'texts/splashes.txt' } },
    ]);
  });

  it('reads a structure template through the injected importer', async () => {
    const house = await entry('data/minecraft/structure/village/house.nbt');
    expect(() => changeOf(house, new Uint8Array([1, 2]), project())).toThrow(MinecraftCopyError);
    const change = changeOf(house, new Uint8Array([1, 2]), project(), {
      importStructure: (bytes) => ({ size: [bytes.length, 1, 1], blocks: [] }),
    });
    expect(change.items).toMatchObject([
      {
        elementId: 'minecraft:village/house',
        kind: 'minecraft:structure_template',
        after: { size: [2, 1, 1] },
      },
    ]);
  });

  it('refuses a file that is not JSON in plain words', async () => {
    const recipe = await entry('data/minecraft/recipe/stone_bricks.json');
    expect(() => changeOf(recipe, utf8.encode('{nope'), project())).toThrow(
      "Minecraft's Test bricks item could not be read.",
    );
  });
});

describe('Start from Minecraft’s … (ADR 0150 D3)', () => {
  it('copies a file into the user’s namespace under the name given', async () => {
    const recipe = await entry('data/minecraft/recipe/stone_bricks.json');
    const held = project([{ id: 'my_mod:shiny_bricks', kind: 'minecraft:recipe', data: {} }]);
    const made = startFrom(recipe, json(RECIPE), {
      namespace: 'my_mod',
      name: 'Shiny bricks',
      project: held,
    });
    expect(made?.items).toMatchObject([
      { op: 'create', elementId: 'my_mod:shiny_bricks_2', kind: 'minecraft:recipe', after: RECIPE },
    ]);
    expect(made?.label).toBe("Start from Minecraft's Test bricks item");
    const model = await entry('assets/minecraft/models/block/stone.json');
    const copy = startFrom(model, json({ parent: 'minecraft:block/cube_all' }), {
      namespace: 'my_mod',
      name: 'Ruby',
      project: null,
    });
    // The folders of Minecraft's id stay; Minecraft's own things stay named.
    expect(copy?.items[0]).toMatchObject({
      elementId: 'my_mod:block/ruby',
      after: { parent: 'minecraft:block/cube_all' },
    });
  });

  it('rewrites only what the injected rewriter says names the file itself', async () => {
    const recipe = await entry('data/minecraft/recipe/stone_bricks.json');
    const calls: unknown[] = [];
    const made = startFrom(recipe, json(RECIPE), {
      namespace: 'my_mod',
      name: 'Bricks',
      project: null,
      rewriteSelf: (data, kind, from, to) => {
        calls.push([kind, from, to]);
        return { ...(data as object), group: to };
      },
    });
    expect(calls).toEqual([['minecraft:recipe', 'minecraft:stone_bricks', 'my_mod:bricks']]);
    expect(made?.items[0]?.after).toMatchObject({ group: 'my_mod:bricks' });
  });

  it('copies a picture with its sidecar, and a sound event naming Minecraft’s sounds', async () => {
    const lava = await entry('assets/minecraft/textures/block/lava_still.png');
    const picture = startFrom(lava, makePng(16, 32), {
      namespace: 'my_mod',
      name: 'Hot rock',
      project: null,
      sidecar: json({ animation: {} }),
    });
    expect(picture?.items.map((item) => item.asset?.path)).toEqual([
      'textures/block/hot_rock.png',
      'textures/block/hot_rock.png.mcmeta',
    ]);
    expect(picture?.opens).toEqual({
      asset: { namespace: 'my_mod', path: 'textures/block/hot_rock.png' },
    });
    const cow = await entry('minecraft/sounds.json', 'entity.cow.ambient');
    const sounds = json({
      'entity.cow.ambient': {
        replace: true,
        subtitle: 'subtitles.entity.cow.ambient',
        sounds: ['mob/cow/say1', { name: 'mob/cow/say2', volume: 0.5 }, 'other:thing'],
      },
    });
    const held = project([{ id: 'my_mod:sounds', kind: 'minecraft:sounds', data: { moo: {} } }]);
    const made = startFrom(cow, sounds, { namespace: 'my_mod', name: 'Moo', project: held });
    expect(made?.items).toMatchObject([
      {
        op: 'update',
        elementId: 'my_mod:sounds',
        before: { moo: {} },
        after: {
          moo: {},
          moo_2: {
            subtitle: 'subtitles.entity.cow.ambient',
            sounds: [
              'minecraft:mob/cow/say1',
              { name: 'minecraft:mob/cow/say2', volume: 0.5 },
              'other:thing',
            ],
          },
        },
      },
    ]);
    expect(made?.opens).toEqual({
      element: 'my_mod:sounds',
      kind: 'minecraft:sounds',
      key: 'moo_2',
    });
  });

  it('offers only Change for a language, a texts file and a shader source, and needs a name', async () => {
    expect(
      startFrom(await entry('minecraft/lang/de_de.json'), json({}), {
        namespace: 'my_mod',
        name: 'Mine',
        project: null,
      }),
    ).toBeNull();
    expect(
      startFrom(await entry('assets/minecraft/texts/splashes.txt'), utf8.encode('x'), {
        namespace: 'my_mod',
        name: 'Mine',
        project: null,
      }),
    ).toBeNull();
    const recipe = await entry('data/minecraft/recipe/stone_bricks.json');
    expect(() =>
      startFrom(recipe, json(RECIPE), { namespace: 'my_mod', name: '  !! ', project: null }),
    ).toThrow('Give it a name first.');
  });
});

describe('Put Minecraft’s back (ADR 0150 D3, D8)', () => {
  const held = project(
    [
      { id: 'minecraft:stone_bricks', kind: 'minecraft:recipe', data: RECIPE },
      { id: 'minecraft:de_de', kind: 'minecraft:lang', data: { 'a.b': 'Eins', 'c.d': 'Zwei' } },
      { id: 'minecraft:en_us', kind: 'minecraft:lang', data: { 'a.b': 'One' } },
      { id: 'minecraft:sounds', kind: 'minecraft:sounds', data: { 'entity.cow.ambient': {} } },
    ],
    [
      'textures/block/lava_still.png',
      'textures/block/lava_still.png.mcmeta',
      'textures/block/stone.png',
    ],
  );

  it('removes an element, one line or one sound event', () => {
    expect(putBack(held, { element: 'minecraft:stone_bricks' }, 'Test bricks')).toMatchObject({
      items: [{ op: 'delete', elementId: 'minecraft:stone_bricks', before: RECIPE }],
      label: "Put Minecraft's Test bricks back",
    });
    expect(putBack(held, { element: 'minecraft:de_de', line: 'a.b' }).items).toMatchObject([
      { op: 'update', after: { 'c.d': 'Zwei' } },
    ]);
    expect(putBack(held, { element: 'minecraft:en_us', line: 'a.b' }).items).toMatchObject([
      { op: 'delete', elementId: 'minecraft:en_us' },
    ]);
    expect(
      putBack(held, { element: 'minecraft:sounds', event: 'entity.cow.ambient' }).items,
    ).toMatchObject([{ op: 'delete', elementId: 'minecraft:sounds' }]);
    expect(putBack(held, { element: 'minecraft:de_de', line: 'missing' }).items).toEqual([]);
    expect(putBack(held, { element: 'minecraft:nothing' }).items).toEqual([]);
  });

  it('names a picture and its sidecar to remove', () => {
    expect(putBack(held, { asset: 'textures/block/lava_still.png' }).removeAssets).toEqual([
      { namespace: 'minecraft', path: 'textures/block/lava_still.png' },
      { namespace: 'minecraft', path: 'textures/block/lava_still.png.mcmeta' },
    ]);
    expect(putBack(held, { asset: 'textures/block/stone.png' }).removeAssets).toHaveLength(1);
    expect(putBack(held, { asset: 'textures/block/dirt.png' }).removeAssets).toEqual([]);
  });
});

describe('a tag change (ADR 0150 D3)', () => {
  const minecraft = [
    'minecraft:stone',
    '#minecraft:logs',
    { id: 'minecraft:dirt', required: false },
  ];

  it('adds without replace while every entry of Minecraft’s stays', () => {
    expect(
      tagChange(minecraft, ['stone', '#minecraft:logs', 'minecraft:dirt', 'my_mod:ruby']),
    ).toEqual({
      data: { values: ['my_mod:ruby'] },
      takenOut: [],
    });
    expect(tagChange(minecraft, [...minecraft])).toEqual({ data: { values: [] }, takenOut: [] });
  });

  it('turns replace on only when one of Minecraft’s entries is taken out', () => {
    expect(tagChange(minecraft, ['minecraft:stone', 'my_mod:ruby'])).toEqual({
      data: { replace: true, values: ['minecraft:stone', 'my_mod:ruby'] },
      takenOut: ['#minecraft:logs', 'minecraft:dirt'],
    });
  });
});
