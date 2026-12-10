import { describe, expect, it } from 'vitest';
import { shownTiles } from '../../../src/renderer/src/components/home/tiles';
import {
  animationMeta,
  folderOfPath,
  isStrip,
  textureName,
} from '../../../src/renderer/src/components/mc-textures/catalogue';
import { texturePathsOf } from '../../../src/renderer/src/components/mc-textures/host';
import {
  filterTextures,
  folderLabel,
  foldersOf,
  minecraftTextures,
} from '../../../src/renderer/src/components/mc-textures/listing';
import { tileEntries } from '../../../src/renderer/src/search/sources/tiles';
import { MORE_PATHS, PATHS } from './paths';

describe('Minecraft textures (ADR 0129 D4)', () => {
  it('names textures from their file names and keeps the offered folders', () => {
    const list = minecraftTextures(PATHS);
    expect(list.map((texture) => `${texture.folder}: ${texture.name}`)).toEqual([
      'block: Dirt',
      'block: Stone',
      'block: Stone bricks',
      'block: Water still',
      'item: Diamond sword',
      'entity: Cow',
      'entity: Normal (chest)',
      'particle: Flame',
      'gui: Full (heart)',
      'painting: Kebab',
      'environment: Sun',
    ]);
    const water = list.find((texture) => texture.name === 'Water still');
    expect(water).toMatchObject({
      animated: true,
      id: 'minecraft:block/water_still',
      assetPath: 'textures/block/water_still.png',
      jarPath: 'assets/minecraft/textures/block/water_still.png',
    });
    expect(list.find((texture) => texture.name === 'Stone')?.animated).toBe(false);
    expect(textureName('sprites/hud/heart/full')).toBe('Full (heart)');
    expect(textureName('cow/brown_mooshroom')).toBe('Brown mooshroom (cow)');
  });

  it('filters by folder and by words, the closest name first', () => {
    const list = minecraftTextures(PATHS);
    expect(filterTextures(list, 'entity', '').map((t) => t.name)).toEqual([
      'Cow',
      'Normal (chest)',
    ]);
    expect(filterTextures(list, 'all', 'stone').map((t) => t.name)).toEqual([
      'Stone',
      'Stone bricks',
    ]);
    expect(filterTextures(list, 'all', 'bricks stone').map((t) => t.name)).toEqual([
      'Stone bricks',
    ]);
    expect(filterTextures(list, 'all', 'minecraft:item/diamond').map((t) => t.name)).toEqual([
      'Diamond sword',
    ]);
    expect(filterTextures(list, 'item', 'stone')).toEqual([]);
  });

  it('writes MSM’s own animation sidecar from the timing only', () => {
    const vanilla = new TextEncoder().encode(
      JSON.stringify({ animation: { frametime: 2, frames: [0, 1, { index: 2, time: 4 }], x: 1 } }),
    );
    const meta = animationMeta(vanilla);
    expect(JSON.parse(new TextDecoder().decode(meta as Uint8Array))).toEqual({
      animation: { frames: [0, 1, { index: 2, time: 4 }], frametime: 2 },
    });
    expect(animationMeta(new TextEncoder().encode('{}'))).toBeNull();
    expect(animationMeta(new TextEncoder().encode('not json'))).toBeNull();
    expect(animationMeta(null)).toBeNull();
    expect(isStrip(16, 64)).toBe(true);
    expect(isStrip(16, 16)).toBe(false);
    expect(isStrip(16, 40)).toBe(false);
    expect(folderOfPath('demo:textures/item/ruby.png')).toBe('item');
    expect(folderOfPath('textures/mob_effect/x.png')).toBe('mob_effect');
    expect(folderOfPath('minecraft:textures/entity/equipment/humanoid/x.png')).toBe('equipment');
    expect(folderOfPath('textures/x.png')).toBeUndefined();
  });

  it('names every folder of the jar in words and the store’s title screen pictures (ADR 0150 D4)', () => {
    const list = minecraftTextures(MORE_PATHS);
    expect(foldersOf(list).map((folder) => folderLabel(folder))).toEqual([
      'Blocks',
      'Items',
      'Mobs',
      'Armour',
      'Particles',
      'Screens and icons',
      'Paintings',
      'Sky and weather',
      'Screen effects',
      'Maps',
      'Grass and leaf colours',
      'Letters',
      'Effect icons',
      'Armour trims',
      'Palettes',
      'Title screen',
      // A folder the list does not name, in words from the listing.
      'Effect',
    ]);
    const byId = (id: string) => list.find((texture) => texture.id === id);
    expect(byId('minecraft:entity/equipment/humanoid/diamond')).toMatchObject({
      folder: 'equipment',
      name: 'Diamond (humanoid)',
      assetPath: 'textures/entity/equipment/humanoid/diamond.png',
    });
    expect(byId('minecraft:gui/title/background/panorama_0')).toMatchObject({
      folder: 'title',
      source: 'store',
      jarPath: 'minecraft/textures/gui/title/background/panorama_0.png',
      assetPath: 'textures/gui/title/background/panorama_0.png',
      name: 'Panorama 0 (background)',
    });
    // A picture in the jar and in the store is offered once, from the jar.
    expect(list.filter((texture) => texture.id === 'minecraft:block/dirt')).toMatchObject([
      { source: 'jar' },
    ]);
    // A screen sprite's sidecar is kept but does not make it a moving picture.
    expect(byId('minecraft:gui/sprites/widget/button')).toMatchObject({
      sidecar: true,
      animated: false,
    });
    expect(byId('minecraft:block/water_still')).toMatchObject({ sidecar: true, animated: true });
    // A picture straight below textures/ is in no folder.
    expect(byId('minecraft:flat')).toBeUndefined();
  });

  it('takes the pictures of a reader listing: the jar’s textures and the store’s pictures', () => {
    expect(
      texturePathsOf({
        version: 'test',
        jar: [
          { path: 'assets/minecraft/models/block/stone.json', size: 1 },
          { path: 'assets/minecraft/textures/block/stone.png', size: 1 },
          { path: 'assets/minecraft/textures/block/water_still.png.mcmeta', size: 1 },
          { path: 'data/minecraft/recipe/stick.json', size: 1 },
        ],
        store: [
          { key: 'minecraft/lang/de_de.json', size: 1 },
          { key: 'minecraft/textures/gui/title/background/panorama_1.png', size: 1 },
        ],
      }),
    ).toEqual([
      'assets/minecraft/textures/block/stone.png',
      'assets/minecraft/textures/block/water_still.png.mcmeta',
      'minecraft/textures/gui/title/background/panorama_1.png',
    ]);
  });

  it('keeps the tile’s place for Change something in Minecraft, found as its palette command (ADR 0150 D12)', () => {
    const shown = shownTiles({ flowAvailable: () => false, rules: false, ai: false });
    expect(shown.map((entry) => entry.tile.id)).toContain('minecraft-texture');
    const entries = tileEntries({
      flowAvailable: () => false,
      starterAvailable: () => false,
      rules: false,
    });
    const tile = entries.find((entry) => entry.id === 'tile:minecraft-texture');
    expect(tile?.title).toBe('Change something in Minecraft');
    expect(tile?.action).toEqual({ type: 'command', command: 'changeSomethingInMinecraft' });
  });
});
