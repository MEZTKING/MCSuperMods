/**
 * Minecraft's own files in the search (ADR 0150 D12; B1231): the picker's names as entries, a
 * sound event by its subtitle, the technical groups left to the picker, the layer built from the user's
 * game when search is first opened (and tried again while the game cannot be read), a search
 * finding a file by its name, and the result opening the picker on that file. The "game" is a
 * listing of made-up paths answered with MSM's own bytes.
 */

import type { SearchEntry, SearchHit, SearchThing } from '@msm/search';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type MinecraftFilesRequest,
  onOpenMinecraftFiles,
} from '../../src/renderer/src/components/minecraft-files/open';
import type { MinecraftCatalogue } from '../../src/renderer/src/minecraft-files/catalogue';
import type { SearchActionHost } from '../../src/renderer/src/search/actions';
import { SearchClient } from '../../src/renderer/src/search/client';
import { runSearchAction } from '../../src/renderer/src/search/run-action';
import { type AppLists, SearchFeed } from '../../src/renderer/src/search/sources';
import {
  MINECRAFT_FILES_LAYER,
  type MinecraftFilesReader,
  minecraftFileEntries,
  minecraftFilesLayer,
} from '../../src/renderer/src/search/sources/minecraft-files';
import type { MinecraftFilesListing, VanillaNames } from '../../src/shared/platform';
import {
  appLists,
  builtInPlugins,
  FakeSession,
  factsOf,
  projectWith,
  TARGET_IDS,
} from './fixtures';

const TARGET = TARGET_IDS[TARGET_IDS.length - 1] as string;

const encode = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

/** MSM's own made-up files at Minecraft's paths, and the store's `sounds.json`. */
const FILES: Readonly<Record<string, Uint8Array>> = {
  'assets/minecraft/textures/block/stone.png': new Uint8Array([1, 2, 3]),
  'assets/minecraft/models/block/stone.json': encode({ parent: 'minecraft:block/cube_all' }),
  'data/minecraft/recipe/stone_bricks.json': encode({ type: 'minecraft:crafting_shaped' }),
  'data/minecraft/loot_table/blocks/stone.json': encode({ type: 'minecraft:block' }),
  'minecraft/sounds.json': encode({
    'entity.cow.ambient': { sounds: ['mob/cow/say1'], subtitle: 'subtitles.entity.cow.ambient' },
  }),
};

function listing(): MinecraftFilesListing {
  return {
    version: factsOf(TARGET).mcVersion,
    jar: Object.entries(FILES)
      .filter(([path]) => !path.startsWith('minecraft/'))
      .map(([path, bytes]) => ({ path, size: bytes.byteLength })),
    store: [
      { key: 'minecraft/sounds.json', size: FILES['minecraft/sounds.json']?.byteLength ?? 0 },
    ],
  };
}

function names(): VanillaNames {
  return {
    version: 'test',
    blocks: { 'minecraft:stone': 'Plain Test Rock', 'minecraft:stone_bricks': 'Test Rock Bricks' },
    items: {},
    entityTypes: {},
    biomes: {},
    effects: {},
    enchantments: {},
    potions: {},
    subtitles: { 'entity.cow.ambient': 'Test cow lows' },
  } as unknown as VanillaNames;
}

/** A reader of the made-up game; `present` false answers as a game not set up. */
function reader(present: () => boolean, calls: string[] = []): MinecraftFilesReader {
  return {
    listFiles: async () => {
      calls.push('list');
      return present() ? listing() : null;
    },
    readFiles: async (_version, paths) =>
      paths.map((path) => {
        const bytes = FILES[path];
        return bytes === undefined
          ? { path, ok: false as const, reason: 'not-found' as const }
          : { path, ok: true as const, bytes };
      }),
    readNames: async () => names(),
  };
}

const kinds = () =>
  builtInPlugins.flatMap((plugin) => plugin.contributes.elementKinds ?? []).filter(Boolean);

describe('the entries of Minecraft’s files', () => {
  it('names each file as the picker does, with its sort, and leaves the technical ones to the picker', () => {
    const catalogue: Pick<MinecraftCatalogue, 'entries'> = {
      entries: [
        {
          path: 'data/minecraft/recipe/stone_bricks.json',
          source: 'jar',
          packPath: 'data/minecraft/recipe/stone_bricks.json',
          group: 'crafting',
          id: 'minecraft:stone_bricks',
          name: 'Stone bricks',
          how: 'replaces',
          size: 10,
        },
        {
          path: 'minecraft/sounds.json',
          source: 'store',
          packPath: 'assets/minecraft/sounds.json',
          group: 'sounds',
          id: 'minecraft:entity.cow.ambient',
          name: 'Cow moos',
          how: 'by-key',
          size: 10,
          key: 'entity.cow.ambient',
        },
        {
          path: 'assets/minecraft/models/block/stone.json',
          source: 'jar',
          packPath: 'assets/minecraft/models/block/stone.json',
          group: 'looks',
          id: 'minecraft:block/stone',
          name: 'Stone',
          how: 'replaces',
          size: 10,
        },
      ],
    };
    const entries = minecraftFileEntries(catalogue);
    expect(entries).toHaveLength(2);
    const [recipe, sound] = entries as SearchEntry[];
    expect(recipe?.title).toBe('Stone bricks (recipe)');
    expect(recipe?.id).toBe('minecraft-file:data/minecraft/recipe/stone_bricks.json');
    expect(recipe?.ids).toEqual(['minecraft:stone_bricks']);
    expect(recipe?.action).toEqual({
      type: 'minecraft-file',
      group: 'crafting',
      path: 'data/minecraft/recipe/stone_bricks.json',
    });
    expect(sound?.title).toBe('Cow moos (sound)');
    expect(sound?.id).toBe('minecraft-file:assets/minecraft/sounds.json#entity.cow.ambient');
    expect(sound?.action).toEqual({ type: 'minecraft-file', group: 'sounds', query: 'Cow moos' });
  });

  it('builds the layer from the user’s game, or nothing while the game cannot be read', async () => {
    const entries = await minecraftFilesLayer(
      kinds(),
      factsOf(TARGET),
      reader(() => true),
    );
    const titles = (entries ?? []).map((entry) => entry.title);
    expect(titles).toContain('Test Rock Bricks (recipe)');
    expect(titles).toContain('Test cow lows (sound)');
    expect(titles).toContain('Plain Test Rock (picture)');
    expect(
      await minecraftFilesLayer(
        kinds(),
        factsOf(TARGET),
        reader(() => false),
      ),
    ).toBeNull();
  });
});

describe('the feed’s layer of Minecraft’s files', () => {
  let lists: AppLists;
  let client: SearchClient;
  let feed: SearchFeed;
  let present = false;
  const calls: string[] = [];
  const layers: string[] = [];

  beforeAll(async () => {
    lists = await appLists();
    client = new SearchClient({
      createWorker: () => {
        throw new Error('main thread in tests');
      },
    });
    feed = new SearchFeed({
      client: {
        setStatic: (spec) => client.setStatic(spec),
        setLayer: (
          layer: string,
          entries: readonly SearchEntry[],
          extras?: { things?: readonly SearchThing[]; protect?: readonly string[] },
        ) => {
          layers.push(layer);
          client.setLayer(layer, entries, extras);
        },
        patchLayer: client.patchLayer.bind(client),
        setContext: client.setContext.bind(client),
        layerEntries: client.layerEntries.bind(client),
      },
      plugins: () => builtInPlugins,
      lists,
      defaultTargetId: TARGET,
      targetFacts: (id) => (TARGET_IDS.includes(id) ? factsOf(id) : undefined),
      session: new FakeSession(projectWith([])),
      readNames: async () => null,
      readRegistries: async () => ({}),
      readGuide: async () => null,
      minecraftFiles: () => reader(() => present, calls),
    });
    await feed.start();
  });

  afterAll(() => {
    feed.dispose();
    client.dispose();
  });

  it('tries again at the next search while the game is not set up, then finds files by name', async () => {
    await feed.prepare();
    await new Promise((settle) => setTimeout(settle, 20));
    expect(layers).not.toContain(MINECRAFT_FILES_LAYER);
    present = true;
    await feed.prepare();
    await expect.poll(() => layers.includes(MINECRAFT_FILES_LAYER), { timeout: 10_000 }).toBe(true);
    expect(calls).toEqual(['list', 'list']);
    const answer = await client.query({ text: 'test rock bricks recipe', mode: 'very-easy' });
    const hits = [...(answer?.best ?? []), ...(answer?.sections.flatMap((s) => s.hits) ?? [])];
    expect(hits.map((hit) => hit.entry.id)).toContain(
      'minecraft-file:data/minecraft/recipe/stone_bricks.json',
    );
    // Built once: a third search does not read the game again.
    await feed.prepare();
    expect(calls).toEqual(['list', 'list']);
  });
});

describe('choosing one of Minecraft’s files', () => {
  it('opens the picker on that file', async () => {
    const opened: MinecraftFilesRequest[] = [];
    const stop = onOpenMinecraftFiles((request) => opened.push(request));
    const host = {
      rememberChoice: () => undefined,
      notify: () => undefined,
    } as unknown as SearchActionHost;
    const [entry] = minecraftFileEntries({
      entries: [
        {
          path: 'data/minecraft/recipe/stone_bricks.json',
          source: 'jar',
          packPath: 'data/minecraft/recipe/stone_bricks.json',
          group: 'crafting',
          id: 'minecraft:stone_bricks',
          name: 'Stone bricks',
          how: 'replaces',
          size: 10,
        },
      ],
    });
    const hit: SearchHit = { entry: entry as SearchEntry, score: 1, why: [] };
    try {
      expect(await runSearchAction(host, hit, 'open')).toEqual({ status: 'opened' });
    } finally {
      stop();
    }
    expect(opened).toEqual([
      { group: 'crafting', select: 'data/minecraft/recipe/stone_bricks.json' },
    ]);
  });
});
