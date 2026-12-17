/**
 * Fixtures for `@msm/core/template`'s tests: a small mod of elements that refer to each other in
 * every form B1450 KQ6 listed, with MSM's stand-in bytes for pictures and sounds (never a
 * Minecraft file).
 */

import type { ContentBundle, Json, ResourceLocation } from '@msm/plugin-api';
import { elementCounts, holdsScripts, type TemplateManifest } from '../../src/template/index';

/** A stand-in PNG: the signature and a few bytes, enough for the entry check. */
export function pngBytes(fill = 1, size = 32): Uint8Array {
  const bytes = new Uint8Array(size).fill(fill);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return bytes;
}

/** A stand-in Ogg: the capture pattern and a few bytes. */
export function oggBytes(size = 32): Uint8Array {
  const bytes = new Uint8Array(size).fill(7);
  bytes.set([0x4f, 0x67, 0x67, 0x53]);
  return bytes;
}

const text = (value: string): Uint8Array => new TextEncoder().encode(value);
const id = (value: string): ResourceLocation => value as ResourceLocation;

/** The mod `gems` with a ruby ore, its item, model, words, functions, script, loot and recipe. */
export function rubyBundle(): ContentBundle {
  return {
    elements: [
      {
        id: id('gems:ruby_ore'),
        kind: 'msm:block',
        data: {
          display_name: 'Ruby Ore',
          drops: 'gems:ruby',
          model: 'gems:block/ruby_ore',
          tool: '#minecraft:mineable/pickaxe',
          sounds: 'minecraft:stone',
          events: { on_break: 'gems:ruby_ore_broken' },
        },
        notes: 'Ruby Ore drops a Ruby when mined.',
        tags: ['ores'],
      },
      {
        id: id('gems:ruby'),
        kind: 'msm:item',
        data: { display_name: 'Ruby', texture: 'gems:item/ruby' },
      },
      {
        id: id('gems:block/ruby_ore'),
        kind: 'minecraft:model',
        data: {
          parent: 'minecraft:block/cube_all',
          textures: { all: 'gems:block/ruby_ore', top: 'gems:block/ruby_top' },
        },
      },
      {
        id: id('gems:en_us'),
        kind: 'minecraft:lang',
        data: {
          'block.gems.ruby_ore': 'Ruby Ore',
          'item.gems.ruby': 'Ruby',
          'block.minecraft.stone': 'Stone',
        },
      },
      {
        id: id('gems:ruby/start'),
        kind: 'minecraft:function',
        data: {
          lines: [
            'team add gems.ruby_guard',
            'team join gems.ruby_guard @s',
            'function gems:ruby/reward',
            'summon minecraft:chest_minecart ~ ~ ~ {LootTable:"gems:chests/ruby_hoard"}',
            'give @s minecraft:stone 1',
          ],
        },
      },
      {
        id: id('gems:ruby/reward'),
        kind: 'minecraft:function',
        data: { lines: ['give @s gems:ruby 1'] },
      },
      {
        id: id('gems:ruby_chime'),
        kind: 'msm:script',
        data: {
          lines: [
            'import { msm } from "msm:runtime";',
            'msm.actions.define("gems:ruby_ore_broken", (e) => {',
            '  e.world.playSound("gems:chime", e.player.pos);',
            '});',
          ],
        },
      },
      {
        id: id('gems:chests/ruby_hoard'),
        kind: 'minecraft:loot_table',
        data: { pools: [{ entries: [{ name: 'gems:ruby', type: 'minecraft:item' }], rolls: 1 }] },
      },
      {
        id: id('gems:ruby_from_ore'),
        kind: 'minecraft:recipe',
        data: {
          ingredient: 'gems:ruby_ore',
          result: { id: 'gems:ruby' },
          type: 'minecraft:smelting',
        },
      },
    ],
    assets: [
      { namespace: 'gems', path: 'textures/block/ruby_ore.png', bytes: pngBytes(2) },
      { namespace: 'gems', path: 'textures/block/ruby_top.png', bytes: pngBytes(3) },
      { namespace: 'gems', path: 'textures/item/ruby.png', bytes: pngBytes(4) },
      {
        namespace: 'gems',
        path: 'textures/trims/ruby.png.mcmeta',
        bytes: text('{\n  "palette": {\n    "base_palette": "gems:item/ruby"\n  }\n}\n'),
      },
      { namespace: 'gems', path: 'sounds/chime.ogg', bytes: oggBytes() },
    ],
  };
}

/** A manifest that fits a bundle. */
export function manifestFor(bundle: ContentBundle, over: Partial<TemplateManifest> = {}) {
  const manifest: TemplateManifest = {
    formatVersion: 1,
    id: 'someone.ruby-ore',
    title: 'Ruby ore',
    description: 'An ore that drops rubies, with its words, loot and a smelting recipe.',
    category: 'Blocks',
    version: '1.0.0',
    author: 'Someone',
    licence: 'CC-BY-4.0',
    madeWith: '9.9.0',
    targets: ['mc-99.0'],
    editions: ['java'],
    plugins: {},
    elements: elementCounts(bundle.elements),
    hasScripts: holdsScripts(bundle.elements),
    ...over,
  };
  return manifest;
}

/** A plain copy of a manifest as JSON, to break fields in. */
export function manifestJson(bundle: ContentBundle): Record<string, Json> {
  return JSON.parse(JSON.stringify(manifestFor(bundle))) as Record<string, Json>;
}
