/**
 * What goes where in a changed copy (ADR 0151 R2 as amended after B1341; B1258): a made-up mod's
 * picture, recipe, tag, language line and a recipe taken out with the advancement that names it,
 * from an add-on's files; and the copy made end to end over made-up bridges. The mod is MSM's own
 * made-up one (`made-up-jars.ts`); nobody's real mod.
 */

import { strToU8 } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import type { AddOn } from '../../src/renderer/src/bring-in/add-on-play';
import {
  type ChangedJarFile,
  filterOfFiles,
  loweredFilesOf,
  makeChangedCopy,
  mergeLanguage,
  mergeTag,
  planChangedJar,
  planWords,
  ruleTakesOut,
} from '../../src/renderer/src/bring-in/changed-jar-plan';
import type { BringInPlatform } from '../../src/shared/bring-in';
import type { ChangedJarMakeRequest } from '../../src/shared/changed-jar';
import { bringInOpenedSample } from '../helpers/bring-in-samples';
import { MADE_UP_MOD_NS, madeUpModEntries } from '../helpers/made-up-jars';
import { makePng } from '../helpers/synthetic-jar';

const ns = MADE_UP_MOD_NS;
const FOLDERS = { recipe: 'recipe', advancement: 'advancement', tags: 'tags', lang: 'lang' };
const MOD = new Map(madeUpModEntries().map((entry) => [entry.name, entry.data]));
const BASE_ENTRIES = [...MOD.keys()].map((path) => ({
  path,
  nested: path.startsWith('META-INF/jars/'),
}));
const json = (value: unknown): Uint8Array => strToU8(JSON.stringify(value));
const parse = (bytes: Uint8Array | undefined): unknown =>
  JSON.parse(new TextDecoder().decode(bytes ?? new Uint8Array()));
const readMod = async (paths: readonly string[]) =>
  new Map(paths.map((path) => [path, MOD.get(path) ?? null]));

/** The add-on's files: a picture, a recipe, a tag addition, a changed line, a file elsewhere. */
function addOnFiles(): ChangedJarFile[] {
  return [
    { path: `assets/${ns}/textures/block/glow.png`, bytes: makePng(32, 32) },
    {
      path: `data/${ns}/recipe/glow.json`,
      bytes: json({ type: 'minecraft:crafting_shapeless', ingredients: ['minecraft:diamond'] }),
    },
    { path: `data/${ns}/tags/block/glowing.json`, bytes: json({ values: ['minecraft:dirt'] }) },
    { path: `assets/${ns}/lang/en_us.json`, bytes: json({ [`block.${ns}.glow`]: 'Bright block' }) },
    { path: `data/${ns}/loot_table/blocks/new_one.json`, bytes: json({ pools: [] }) },
    // The add-on's own namespace and Minecraft's stay with the add-on's own mod.
    { path: 'data/my_add_on/recipe/mine.json', bytes: json({}) },
    { path: 'data/minecraft/tags/block/logs.json', bytes: json({ values: [] }) },
  ];
}

/** The rule ADR 0150's take-out writes for one file. */
const takeOut = (path: string) => ({ namespace: `^${ns}$`, path: `^${path}(\\.json)?$` });

describe('the plan', () => {
  it('replaces the picture and recipe, merges the tag and the words, adds the new file and leaves the rest', async () => {
    const plan = await planChangedJar({
      namespaces: [ns],
      files: addOnFiles(),
      filter: [],
      baseEntries: BASE_ENTRIES,
      folders: FOLDERS,
      read: readMod,
    });
    expect(plan.put.map((file) => file.path)).toEqual([
      `assets/${ns}/lang/en_us.json`,
      `assets/${ns}/textures/block/glow.png`,
      `data/${ns}/loot_table/blocks/new_one.json`,
      `data/${ns}/recipe/glow.json`,
      `data/${ns}/tags/block/glowing.json`,
    ]);
    expect(plan.added).toEqual([`data/${ns}/loot_table/blocks/new_one.json`]);
    expect(plan.merged).toEqual([
      `assets/${ns}/lang/en_us.json`,
      `data/${ns}/tags/block/glowing.json`,
    ]);
    const put = new Map(plan.put.map((file) => [file.path, file.bytes]));
    // Inside the jar the tag is the mod's only one: its entries and the addition (CJ3).
    expect(parse(put.get(`data/${ns}/tags/block/glowing.json`))).toEqual({
      values: ['minecraft:stone', `${ns}:glow`, 'minecraft:dirt'],
    });
    // The language file: the mod's lines with the changed one laid over (CJ4).
    expect(parse(put.get(`assets/${ns}/lang/en_us.json`))).toEqual({
      [`block.${ns}.glow`]: 'Bright block',
      [`item.${ns}.wand`]: 'Wand',
    });
    expect(plan.remove).toEqual([]);
    expect(planWords(plan)).toBe('4 files changed and 1 added');
  });

  it('takes a recipe out with every advancement of the mod that names it (CJ5), never by a filter', async () => {
    const plan = await planChangedJar({
      namespaces: [ns],
      files: [],
      filter: [takeOut('recipe/wand'), takeOut('loot_table/blocks/glow')],
      baseEntries: BASE_ENTRIES,
      folders: FOLDERS,
      read: readMod,
    });
    expect(plan.takenOut).toEqual([
      `data/${ns}/loot_table/blocks/glow.json`,
      `data/${ns}/recipe/wand.json`,
    ]);
    expect(plan.withIt).toEqual([`data/${ns}/advancement/recipes/misc/wand.json`]);
    expect(plan.remove).toEqual([
      `data/${ns}/advancement/recipes/misc/wand.json`,
      `data/${ns}/loot_table/blocks/glow.json`,
      `data/${ns}/recipe/wand.json`,
    ]);
    expect(planWords(plan)).toBe('3 files taken out');
  });

  it('writes a tag with replace whole, and keeps a change whose mod file cannot be read in the add-on', async () => {
    const plan = await planChangedJar({
      namespaces: [ns],
      files: [
        {
          path: `data/${ns}/tags/block/glowing.json`,
          bytes: json({ replace: true, values: ['minecraft:dirt'] }),
        },
        { path: `assets/${ns}/lang/en_us.json`, bytes: json({ a: 'b' }) },
      ],
      filter: [],
      baseEntries: BASE_ENTRIES,
      folders: FOLDERS,
      read: async (paths) =>
        new Map(
          paths.map((path) => [
            path,
            path.includes('/lang/') ? strToU8('{oops') : (MOD.get(path) ?? null),
          ]),
        ),
    });
    expect(parse(plan.put[0]?.bytes)).toEqual({ replace: true, values: ['minecraft:dirt'] });
    expect(plan.notHeld.map((each) => each.path)).toEqual([`assets/${ns}/lang/en_us.json`]);
    expect(plan.notHeld[0]?.why).toContain('stay in your add-on');
  });

  it('merges tags and words as the game would, and finds a filter’s files as the game does', () => {
    expect(
      mergeTag({ values: ['a', { id: 'b', required: false }] }, { values: ['b', 'c'] }),
    ).toEqual({
      values: ['a', { id: 'b', required: false }, 'c'],
    });
    expect(mergeLanguage({ a: '1', b: '2' }, { b: '3' })).toEqual({ a: '1', b: '3' });
    expect(ruleTakesOut(takeOut('recipe/wand'), `data/${ns}/recipe/wand.json`)).toBe(true);
    expect(ruleTakesOut(takeOut('recipe/wand'), `data/${ns}/recipe/wand_two.json`)).toBe(false);
    expect(ruleTakesOut({ namespace: '(', path: '.' }, `data/${ns}/recipe/wand.json`)).toBe(false);
    expect(
      ruleTakesOut(takeOut('textures/block/glow'), `assets/${ns}/textures/block/glow.png`),
    ).toBe(false);
    const lowered = loweredFilesOf([
      { path: 'pack.mcmeta', contents: { pack: {}, filter: { block: [takeOut('recipe/wand')] } } },
    ]);
    expect(filterOfFiles(lowered)).toEqual([takeOut('recipe/wand')]);
  });
});

describe('making the copy', () => {
  const addOn: Pick<AddOn, 'base' | 'name' | 'namespaces' | 'record'> = {
    base: { original: 'original/made-up-1.0.0.jar' },
    name: 'Made-up mod',
    namespaces: [ns],
    record: {
      name: 'Made-up mod',
      authors: ['MSM test'],
      licence: { id: 'MIT' },
      sha512: 'd'.repeat(128),
      fileName: 'made-up-1.0.0.jar',
      kind: 'fabric-mod',
      broughtIn: '2026-12-12T00:00:00.000Z',
    },
  };

  function bridges(sha512 = 'd'.repeat(128)) {
    const closed: string[] = [];
    const bringIn: Pick<BringInPlatform, 'open' | 'read' | 'close'> = {
      open: vi.fn(async () => ({
        ok: true as const,
        opened: {
          ...bringInOpenedSample,
          handle: 'pack-1',
          sha512,
          source: 'archive' as const,
          rootPrefix: '',
          entries: BASE_ENTRIES.map((entry) => ({
            path: entry.path,
            size: MOD.get(entry.path)?.length ?? 0,
            kind: 'json' as const,
            nested: entry.nested,
            tooLarge: false,
          })),
        },
      })),
      read: vi.fn(async ({ files }) =>
        files.map(({ path }: { path: string }) => {
          const bytes = MOD.get(path);
          return bytes === undefined
            ? { path, ok: false as const, reason: 'not-found' as const, message: 'not there' }
            : { path, ok: true as const, bytes, from: 0, size: bytes.length };
        }),
      ),
      close: vi.fn(async ({ handle }: { handle: string }) => {
        closed.push(handle);
      }),
    };
    const sent: ChangedJarMakeRequest[] = [];
    const changedJar = {
      make: vi.fn(async (request: ChangedJarMakeRequest) => {
        sent.push(request);
        return {
          ok: true as const,
          fileName: 'made-up-1.0.0-changed.jar',
          bytes: new Uint8Array([1]),
          sha512: 'e'.repeat(128),
          baseFileName: 'made-up-1.0.0.jar',
          counts: { copied: 1, replaced: 1, added: 0, removed: 0 },
          signed: false,
        };
      }),
    };
    return { bringIn, changedJar, closed, sent };
  }

  it('opens the add-on’s copy, plans from the add-on as it is now and sends the plan', async () => {
    const { bringIn, changedJar, closed, sent } = bridges();
    const made = await makeChangedCopy(
      {
        bringIn,
        changedJar,
        root: '/mods/Made-up mod changes',
        lowered: async () => [
          {
            path: `data/${ns}/recipe/glow.json`,
            contents: { type: 'minecraft:crafting_shapeless' },
          },
          {
            path: 'pack.mcmeta',
            contents: { pack: {}, filter: { block: [takeOut('recipe/wand')] } },
          },
        ],
        assets: [
          { namespace: ns, path: 'textures/block/glow.png' },
          { namespace: 'my_add_on', path: 'textures/item/mine.png' },
        ],
        readAsset: async () => makePng(8, 8),
        folders: FOLDERS,
      },
      addOn,
    );
    expect(typeof made).not.toBe('string');
    expect(bringIn.open).toHaveBeenCalledWith({
      source: { type: 'path', path: '/mods/Made-up mod changes/original/made-up-1.0.0.jar' },
    });
    expect(sent[0]?.base).toEqual({
      original: {
        path: '/mods/Made-up mod changes/original/made-up-1.0.0.jar',
        sha512: 'd'.repeat(128),
      },
    });
    expect(sent[0]?.put.map((file) => file.path)).toEqual([
      `assets/${ns}/textures/block/glow.png`,
      `data/${ns}/recipe/glow.json`,
    ]);
    expect(sent[0]?.remove).toEqual([
      `data/${ns}/advancement/recipes/misc/wand.json`,
      `data/${ns}/recipe/wand.json`,
    ]);
    expect(closed).toEqual(['pack-1']);
  });

  it('makes nothing from a copy that changed since it was brought in', async () => {
    const { bringIn, changedJar, closed } = bridges('f'.repeat(128));
    const made = await makeChangedCopy(
      {
        bringIn,
        changedJar,
        root: '/mods/x',
        lowered: async () => [],
        assets: [],
        readAsset: async () => new Uint8Array(),
        folders: FOLDERS,
      },
      addOn,
    );
    expect(made).toMatch(/has changed since it was brought in/);
    expect(changedJar.make).not.toHaveBeenCalled();
    expect(closed).toEqual(['pack-1']);
  });
});
