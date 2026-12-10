/**
 * The catalogue of Change something in Minecraft (ADR 0150 D1): where each file goes, its group,
 * name and how the game takes a change, over a listing of made-up paths.
 */

import { describe, expect, it } from 'vitest';
import {
  howOfKind,
  type MinecraftEntry,
  minecraftCatalogue,
  placeOf,
  soundEventsOf,
} from '../../src/renderer/src/minecraft-files/catalogue';
import {
  groupLabel,
  MINECRAFT_GROUPS,
  pictureFolderLabel,
} from '../../src/renderer/src/minecraft-files/groups';
import { languageName, soundEventName } from '../../src/renderer/src/minecraft-files/names';
import { LISTING, NAMES, placesFor } from './fixture';

async function catalogue(names = NAMES) {
  return minecraftCatalogue({
    listing: LISTING,
    places: await placesFor(),
    names,
    soundEvents: ['entity.cow.ambient', 'music.menu'],
  });
}

function entry(entries: readonly MinecraftEntry[], path: string, key?: string): MinecraftEntry {
  const found = entries.find((each) => each.path === path && each.key === key);
  if (found === undefined) throw new Error(`No entry for ${path}`);
  return found;
}

describe('the catalogue of Minecraft’s files (ADR 0150 D1)', () => {
  it('learns where each kind’s files go from the kinds themselves', async () => {
    const places = await placesFor();
    const of = (kindId: string) => places.kinds.find((place) => place.kindId === kindId);
    expect(of('minecraft:recipe')).toMatchObject({
      root: 'data',
      folder: 'recipe',
      extension: '.json',
    });
    expect(of('minecraft:tag/block')).toMatchObject({ folder: 'tags/block', merge: 'tag' });
    expect(of('minecraft:lang')).toMatchObject({ root: 'assets', folder: 'lang', merge: 'object' });
    expect(of('minecraft:sounds')).toMatchObject({
      root: 'assets',
      folder: '',
      file: 'sounds.json',
    });
    expect(of('minecraft:structure_template')).toMatchObject({ extension: '.nbt', binary: true });
    expect(of('minecraft:shader')).toMatchObject({ folder: 'shaders' });
    // MSM's own kinds are not Minecraft's files.
    expect(places.kinds.some((place) => place.kindId.startsWith('msm:'))).toBe(false);
  });

  it('places a file by kind, role or the named list', async () => {
    const places = await placesFor();
    expect(placeOf('data/minecraft/recipe/stone_bricks.json', places)).toMatchObject({
      kind: { kindId: 'minecraft:recipe' },
    });
    expect(placeOf('data/minecraft/tags/worldgen/biome/is_forest.json', places)).toMatchObject({
      kind: { kindId: 'minecraft:tag/worldgen/biome' },
    });
    expect(placeOf('assets/minecraft/textures/block/stone.png', places)).toEqual({
      role: 'texture',
    });
    expect(placeOf('assets/minecraft/textures/block/stone.png.mcmeta', places)).toEqual({
      role: 'texture-meta',
    });
    expect(placeOf('assets/minecraft/lang/de_de.json', places)).toMatchObject({ role: 'language' });
    expect(placeOf('assets/minecraft/sounds.json', places)).toMatchObject({ role: 'sound-event' });
    expect(placeOf('assets/minecraft/texts/end.txt', places)).toEqual({ role: 'texts' });
    expect(placeOf('assets/minecraft/shaders/include/light.glsl', places)).toMatchObject({
      role: 'source',
      kind: { kindId: 'minecraft:shader' },
    });
    expect(placeOf('assets/minecraft/sounds/mob/cow/say1.ogg', places)).toMatchObject({
      notOffered: { id: 'sound-files' },
    });
    expect(placeOf('assets/my_mod/textures/block/ruby.png', places)).toBeNull();
    expect(placeOf('assets/minecraft/nothing_like_this/x.json', places)).toBeNull();
  });

  it('gives each offered file a group, a name and how the game takes a change', async () => {
    const { entries, notOffered, unplaced } = await catalogue();
    expect(unplaced).toEqual([]);
    expect(notOffered.map((each) => each.rule.id).sort()).toEqual([
      'built-in-data-packs',
      'deprecated-languages',
      'gpu-warnlist',
      'letter-archives',
      'sound-files',
    ]);
    expect(entry(entries, 'data/minecraft/recipe/stone_bricks.json')).toMatchObject({
      source: 'jar',
      group: 'crafting',
      kindId: 'minecraft:recipe',
      id: 'minecraft:stone_bricks',
      name: 'Test bricks item',
      how: 'replaces',
    });
    expect(entry(entries, 'data/minecraft/tags/block/mineable/pickaxe.json')).toMatchObject({
      group: 'tags',
      id: 'minecraft:mineable/pickaxe',
      name: 'Pickaxe (mineable)',
      how: 'adds-to',
    });
    expect(entry(entries, 'data/minecraft/loot_table/entities/cow.json')).toMatchObject({
      group: 'drops',
      name: 'Test cow',
    });
    expect(entry(entries, 'data/minecraft/worldgen/biome/plains.json')).toMatchObject({
      group: 'worldgen',
      name: 'Test plains',
    });
    expect(entry(entries, 'data/minecraft/enchantment/sharpness.json').name).toBe('Test sharpness');
    expect(entry(entries, 'assets/minecraft/models/block/stone.json')).toMatchObject({
      group: 'looks',
      name: 'Test stone',
    });
    expect(entry(entries, 'assets/minecraft/blockstates/stone.json').name).toBe('Test stone');
    expect(entry(entries, 'data/minecraft/structure/village/house.nbt')).toMatchObject({
      group: 'buildings',
      kindId: 'minecraft:structure_template',
      id: 'minecraft:village/house',
    });
    expect(entry(entries, 'assets/minecraft/font/default.json')).toMatchObject({
      group: 'fonts',
      how: 'adds-to',
    });
    expect(entry(entries, 'assets/minecraft/shaders/core/blit_screen.fsh')).toMatchObject({
      group: 'screen-effects',
      role: 'source',
      name: 'Blit screen (fsh)',
      how: 'replaces',
    });
  });

  it('lists pictures by folder with Minecraft’s own sidecar beside them', async () => {
    const { entries } = await catalogue();
    const pictures = entries.filter((each) => each.group === 'pictures');
    expect(pictures.map((each) => `${each.folder}: ${each.name}`)).toEqual([
      'block: Lava still',
      'block: Test stone',
      'entity: Brown mooshroom (Test cow)',
      'gui: Panorama 0 (background)',
      'environment: Sun',
      'mob_effect: Test speed',
    ]);
    expect(entry(entries, 'assets/minecraft/textures/block/lava_still.png')).toMatchObject({
      sidecar: 'assets/minecraft/textures/block/lava_still.png.mcmeta',
      id: 'minecraft:block/lava_still',
      role: 'texture',
      how: 'replaces',
    });
    expect(entry(entries, 'assets/minecraft/textures/block/stone.png').sidecar).toBeUndefined();
    expect(entry(entries, 'minecraft/textures/gui/title/background/panorama_0.png')).toMatchObject({
      source: 'store',
      packPath: 'assets/minecraft/textures/gui/title/background/panorama_0.png',
    });
    expect(entries.some((each) => each.path.endsWith('.mcmeta'))).toBe(false);
    expect(pictureFolderLabel('environment')).toBe('Sky and weather');
    expect(pictureFolderLabel('new_folder')).toBe('New folder');
  });

  it('lists words: languages from the jar and the store, and the texts', async () => {
    const { entries } = await catalogue();
    const english = entries.filter((each) => each.packPath === 'assets/minecraft/lang/en_us.json');
    expect(english).toHaveLength(1);
    expect(english[0]).toMatchObject({ source: 'jar', role: 'language', how: 'by-key' });
    expect(entry(entries, 'minecraft/lang/de_de.json')).toMatchObject({
      source: 'store',
      group: 'words',
      kindId: 'minecraft:lang',
      id: 'minecraft:de_de',
      how: 'by-key',
    });
    expect(entry(entries, 'assets/minecraft/texts/splashes.txt')).toMatchObject({
      group: 'words',
      role: 'texts',
      name: 'Splashes',
    });
    expect(languageName('en_us')).toBe('American English');
    expect(languageName('lol_us')).toBe('LOL_US');
    expect(languageName('de_de')).toBe('German (Germany)');
  });

  it('lists one entry a sound event, named by its subtitle', async () => {
    const { entries } = await catalogue();
    const cow = entry(entries, 'minecraft/sounds.json', 'entity.cow.ambient');
    expect(cow).toMatchObject({
      group: 'sounds',
      kindId: 'minecraft:sounds',
      role: 'sound-event',
      id: 'minecraft:entity.cow.ambient',
      name: 'Test cow says hello',
      how: 'by-key',
    });
    expect(entry(entries, 'minecraft/sounds.json', 'music.menu').name).toBe('Music menu');
    expect(soundEventName('ui.button.click', null)).toBe('Ui button click');
    expect(soundEventsOf({ b: {}, a: {} })).toEqual(['a', 'b']);
    expect(soundEventsOf([])).toEqual([]);
    const without = minecraftCatalogue({
      listing: LISTING,
      places: await placesFor(),
      names: null,
    });
    expect(without.entries.some((each) => each.role === 'sound-event')).toBe(false);
  });

  it('names things from file names without the user’s names', async () => {
    const { entries } = await catalogue(null as never);
    expect(entry(entries, 'data/minecraft/recipe/stone_bricks.json').name).toBe('Stone bricks');
    expect(entry(entries, 'assets/minecraft/textures/block/stone.png').name).toBe('Stone');
    expect(entry(entries, 'data/minecraft/loot_table/entities/cow.json').name).toBe(
      'Cow (entities)',
    );
  });

  it('sorts by the groups’ order and has words for every group', async () => {
    const { entries } = await catalogue();
    const order = MINECRAFT_GROUPS.map((group) => group.id as string);
    const seen = entries.map((each) => order.indexOf(each.group));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    for (const group of MINECRAFT_GROUPS) expect(groupLabel(group.id)).not.toBe('');
    expect(groupLabel('tags')).toBe('Lists of things (tags)');
  });

  it('says how the game takes each kind', async () => {
    const places = await placesFor();
    const how = Object.fromEntries(places.kinds.map((place) => [place.kindId, howOfKind(place)]));
    expect(how['minecraft:recipe']).toBe('replaces');
    expect(how['minecraft:lang']).toBe('by-key');
    expect(how['minecraft:tag/item']).toBe('adds-to');
    expect(how['minecraft:atlas']).toBe('adds-to');
  });
});
