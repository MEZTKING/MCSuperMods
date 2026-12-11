/**
 * The AI helper's `minecraft_file` (ADR 0150 D11, B1232): Start from and Change one of Minecraft's
 * own files, named by path, by id with its kind, or by name, run by the host over the reader as
 * the picker runs it, the result going into the conversation's proposed changes (the tray's cards,
 * See it and Undo) and nowhere else. The files are MSM's own stand-ins at Minecraft's paths, never
 * Mojang's; the reader is a fake that answers them.
 */

import { createMemoryFileSystem, findElement, utf8 } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { entriesNamed, type MinecraftFileReader } from '../src/renderer/src/ai/minecraft-file-tool';
import { createToolExecutor } from '../src/renderer/src/ai/tool-executor';
import { PendingChangeset } from '../src/renderer/src/changeset/changeset';
import { minecraftCatalogue } from '../src/renderer/src/minecraft-files/catalogue';
import type { MinecraftFilesListing, MinecraftPathAnswer } from '../src/shared/platform';
import { makePng } from './helpers/synthetic-jar';
import { LISTING, NAMES, placesFor } from './minecraft-files/fixture';
import { newSession } from './session-fixture';

const json = (value: unknown) => utf8.encode(JSON.stringify(value));

/** MSM's own words at Minecraft's paths. */
const RECIPE = {
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:stone'],
  result: { id: 'minecraft:stone_bricks', count: 1 },
};
const FILES: Readonly<Record<string, Uint8Array>> = {
  'data/minecraft/recipe/stone_bricks.json': json(RECIPE),
  'data/minecraft/tags/block/mineable/pickaxe.json': json({ values: ['minecraft:stone'] }),
  'assets/minecraft/textures/block/stone.png': makePng(16, 16),
  'minecraft/sounds.json': json({
    'entity.cow.ambient': { sounds: ['mob/cow/say1'], subtitle: 'subtitles.entity.cow.ambient' },
  }),
};

/** A reader of the stand-ins, counting what is read. */
function fakeReader(listed = true) {
  const read: string[] = [];
  const reader: MinecraftFileReader = {
    listFiles: async () => (listed ? (LISTING as MinecraftFilesListing) : null),
    readFiles: async (_version, paths) =>
      paths.map((path): MinecraftPathAnswer => {
        read.push(path);
        const bytes = FILES[path];
        return bytes === undefined
          ? ({ path, ok: false, reason: 'missing' } as unknown as MinecraftPathAnswer)
          : ({ path, ok: true, bytes } as unknown as MinecraftPathAnswer);
      }),
    readNames: async () => NAMES,
  };
  return { reader, read };
}

async function setUp(reader: MinecraftFileReader | null) {
  const { session } = newSession(createMemoryFileSystem(), {}, { validationDelay: 0 });
  await session.newProject();
  const changeset = new PendingChangeset();
  const execute = createToolExecutor(
    session,
    changeset,
    {
      proposePlan: async () => ({ decision: 'revise', items: [], comments: '' }),
      checkpoint: async () => 'continue',
    },
    { minecraftFiles: reader },
  );
  let n = 0;
  const call = async (input: unknown) => {
    n += 1;
    const result = await execute(
      { requestId: `r${n}`, toolUseId: `t${n}`, name: 'minecraft_file', input },
      new AbortController().signal,
    );
    // biome-ignore lint/suspicious/noExplicitAny: tool results are parsed JSON, read loosely in tests
    return { result, value: JSON.parse(result.content) as any };
  };
  const project = () => {
    const found = session.snapshot.project;
    if (found === null) throw new Error('No project');
    return found;
  };
  return { session, changeset, call, project };
}

describe('minecraft_file (ADR 0150 D11)', () => {
  it("changes Minecraft's recipe as one proposed change, nothing in the mod until it is kept", async () => {
    const { changeset, call, project } = await setUp(fakeReader().reader);
    const { result, value } = await call({
      way: 'change',
      file: 'recipe/stone_bricks.json',
    });
    expect(result.isError).not.toBe(true);
    expect(value).toMatchObject({
      way: 'change',
      file: 'data/minecraft/recipe/stone_bricks.json',
      elementId: 'minecraft:stone_bricks',
      kind: 'minecraft:recipe',
      how: 'replaces',
    });
    expect(value.itemIds).toHaveLength(1);
    const [item] = changeset.items;
    expect(item).toMatchObject({ op: 'create', elementId: 'minecraft:stone_bricks' });
    expect(item?.after).toEqual(RECIPE);
    expect(findElement(project(), 'minecraft:stone_bricks', 'minecraft:recipe')).toBeUndefined();
  });

  it('says a file already changed, in the proposals, instead of copying it again', async () => {
    const { changeset, call } = await setUp(fakeReader().reader);
    await call({ way: 'change', file: 'data/minecraft/recipe/stone_bricks.json' });
    const { value } = await call({
      way: 'change',
      file: 'minecraft:stone_bricks',
      kind: 'minecraft:recipe',
    });
    expect(value.already).toBe(true);
    expect(value.itemIds).toEqual([]);
    expect(changeset.items).toHaveLength(1);
  });

  it('starts from a file under a name in the project’s own namespace', async () => {
    const { changeset, call, project } = await setUp(fakeReader().reader);
    const own = project().namespaces.find((entry) => entry.name !== 'minecraft')?.name;
    const { value } = await call({
      way: 'start_from',
      file: 'minecraft:stone_bricks',
      kind: 'minecraft:recipe',
      name: 'Mossy bricks',
    });
    expect(value.elementId).toBe(`${own}:mossy_bricks`);
    expect(changeset.items[0]).toMatchObject({ op: 'create', kind: 'minecraft:recipe' });
  });

  it('changes a tag as an empty addition, and a sound event without reading the sounds', async () => {
    const { reader, read } = fakeReader();
    const { changeset, call } = await setUp(reader);
    const tag = await call({ way: 'change', file: 'tags/block/mineable/pickaxe.json' });
    expect(tag.value.how).toBe('adds-to');
    expect(changeset.items[0]?.after).toEqual({ values: [] });
    read.length = 0;
    const sound = await call({ way: 'change', file: 'minecraft:entity.cow.ambient' });
    expect(sound.value).toMatchObject({ how: 'by-key', key: 'entity.cow.ambient' });
    expect(read).not.toContain('minecraft/sounds.json');
  });

  it("copies Minecraft's picture for the user to paint, and refuses to start from a language", async () => {
    const { changeset, call } = await setUp(fakeReader().reader);
    const picture = await call({ way: 'change', file: 'textures/block/stone.png' });
    expect(picture.value.asset).toBe('assets/minecraft/textures/block/stone.png');
    expect(changeset.items[0]).toMatchObject({ op: 'asset' });
    const language = await call({ way: 'start_from', file: 'assets/minecraft/lang/en_us.json' });
    expect(language.result.isError).toBe(true);
    expect(language.value.error.code).toBe('invalid_input');
  });

  it('lists the choices of a shared name with their kinds, and finds none for nonsense', async () => {
    const { call } = await setUp(fakeReader().reader);
    const shared = await call({ way: 'change', file: 'minecraft:block/stone' });
    expect(shared.value.error.code).toBe('ambiguous');
    const kinds = shared.value.error.choices.map((choice: { kind?: string }) => choice.kind);
    expect(new Set(kinds).size).toBe(kinds.length);
    const none = await call({ way: 'change', file: 'Nothing like this at all' });
    expect(none.value.error.code).toBe('not_found');
  });

  it('says the Minecraft folder is not set up, without a reader or a listing', async () => {
    for (const reader of [null, fakeReader(false).reader]) {
      const { call, changeset } = await setUp(reader);
      const { value } = await call({ way: 'change', file: 'recipe/stone_bricks.json' });
      expect(value.error.code).toBe('minecraft_not_set_up');
      expect(changeset.items).toHaveLength(0);
    }
  });

  it("sends the model no bytes or text of Minecraft's file", async () => {
    const { call } = await setUp(fakeReader().reader);
    const { result } = await call({ way: 'change', file: 'recipe/stone_bricks.json' });
    expect(result.content).not.toContain('crafting_shapeless');
  });
});

describe('entriesNamed', () => {
  it('finds a file by path, by id and kind, and by its name in words', async () => {
    const entries = minecraftCatalogue({
      listing: LISTING,
      places: await placesFor(),
      names: NAMES,
      soundEvents: ['entity.cow.ambient'],
    }).entries;
    expect(entriesNamed(entries, 'textures/block/stone.png').map((e) => e.packPath)).toEqual([
      'assets/minecraft/textures/block/stone.png',
    ]);
    expect(
      entriesNamed(entries, 'minecraft:stone_bricks', 'minecraft:recipe').map((e) => e.kindId),
    ).toEqual(['minecraft:recipe']);
    expect(entriesNamed(entries, 'test cow says hello').map((e) => e.key)).toEqual([
      'entity.cow.ambient',
    ]);
  });
});
