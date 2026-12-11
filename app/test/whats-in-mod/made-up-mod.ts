/**
 * A made-up brought-in mod for B1248's tests (What this mod does): MSM's own words, ids and
 * one-colour pictures, never anyone else's files. "Amber Woods" adds an amber log (a block state
 * and an item definition of one name), planks, a biome and a moth's drops; changes Minecraft's
 * hay bale and adds to its list of logs; adds to another mod's list; keeps two files as they
 * came; and was brought in from a made-up file with a source record.
 */

import {
  createElement,
  createEmptyProject,
  type Element,
  type Json,
  type MemoryFileSystem,
  type Project,
  type ResourceLocation,
  saveProject,
} from '@msm/core';
import { SOURCE_SETTING } from '../../src/renderer/src/bring-in/source-record';
import { builtInKindRegistry } from '../helpers/shared-ids-fixture';
import { makePng } from '../helpers/synthetic-jar';

const STAMP = (): string => '2026-12-11T00:00:00.000Z';

/** An element of the made-up mod. */
export function el(id: string, kind: string, data: Json): Element {
  return createElement({ id: id as ResourceLocation, kind, data, now: STAMP });
}

/** The made-up mod's source record (D13). */
export const MADE_UP_SOURCE = {
  authors: ['Made-up Maker'],
  broughtIn: '2026-12-11T09:30:00.000Z',
  fileName: 'Amber Woods.zip',
  kind: 'datapack-and-resourcepack',
  licence: { id: 'MIT' },
  link: 'https://example.invalid/amber-woods',
  name: 'Amber Woods',
  sha512: 'a'.repeat(128),
  version: '1.0.0',
} as const;

/** The made-up mod's assets: `[namespace, path]`. */
export const MADE_UP_ASSETS: readonly (readonly [string, string])[] = [
  ['amber', 'textures/block/amber_log.png'],
  ['amber', 'textures/block/amber_log_top.png'],
  ['amber', 'textures/item/amber_planks.png'],
  ['amber', 'sounds/block/creak.ogg'],
  ['amber', 'kept/resourcepack/assets/amber/optifine/ctm/amber.properties'],
  ['amber', 'kept/datapack/data/amber/recipe/odd_planks.json'],
  ['minecraft', 'textures/block/hay_block_side.png'],
];

/** The elements of the made-up mod by namespace. */
export function madeUpElements(): Record<string, Element[]> {
  return {
    amber: [
      el('amber:amber_log', 'minecraft:block_definition', {
        variants: { 'axis=y': { model: 'amber:block/amber_log' } },
      }),
      el('amber:amber_log', 'minecraft:item_definition', {
        model: { type: 'minecraft:model', model: 'amber:block/amber_log' },
      }),
      el('amber:block/amber_log', 'minecraft:model', {
        parent: 'minecraft:block/cube_column',
        textures: { end: 'amber:block/amber_log_top', side: 'amber:block/amber_log' },
      }),
      el('amber:amber_planks', 'minecraft:item_definition', {
        model: { type: 'minecraft:model', model: 'amber:item/amber_planks' },
      }),
      el('amber:item/amber_planks', 'minecraft:model', {
        parent: 'minecraft:item/generated',
        textures: { layer0: 'amber:item/amber_planks' },
      }),
      el('amber:en_us', 'minecraft:lang', {
        'biome.amber.amber_woods': 'Amber Woods',
        'block.amber.amber_log': 'Amber Log',
        'entity.amber.glow_moth': 'Glow Moth',
        'item.amber.amber_planks': 'Amber Planks',
      }),
      el('amber:amber_planks', 'minecraft:recipe', {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['amber:amber_log'],
        result: { id: 'amber:amber_planks', count: 4 },
      }),
      el('amber:blocks/amber_log', 'minecraft:loot_table', {
        type: 'minecraft:block',
        pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'amber:amber_log' }] }],
      }),
      el('amber:entities/glow_moth', 'minecraft:loot_table', {
        type: 'minecraft:entity',
        pools: [
          {
            rolls: 1,
            entries: [
              {
                type: 'minecraft:item',
                name: 'minecraft:glowstone_dust',
                functions: [
                  {
                    function: 'minecraft:set_count',
                    count: { type: 'minecraft:uniform', min: 0, max: 2 },
                  },
                ],
              },
            ],
          },
        ],
      }),
      el('amber:amber_woods', 'minecraft:worldgen/biome', {
        has_precipitation: true,
        temperature: 0.8,
        downfall: 0.4,
        effects: { water_color: 4159204 },
        carvers: [],
        features: [],
        spawners: {},
        spawn_costs: {},
      }),
      el('amber:sounds', 'minecraft:sounds', {
        'block.amber_log.creak': { sounds: ['amber:block/creak'] },
      }),
    ],
    c: [el('c:logs', 'minecraft:tag/item', { values: ['amber:amber_log'] })],
    minecraft: [
      el('minecraft:hay_block', 'minecraft:block_definition', {
        variants: { 'axis=y': { model: 'amber:block/amber_log' } },
      }),
      el('minecraft:logs', 'minecraft:tag/item', { values: ['amber:amber_log'] }),
    ],
  };
}

/** The made-up mod as a project (its assets listed, their bytes not held). */
export function madeUpMod(targetId: string): Project {
  const project = createEmptyProject('Amber Woods', { targets: [targetId], plugins: [] });
  const elements = madeUpElements();
  project.settings = { [SOURCE_SETTING]: MADE_UP_SOURCE as unknown as Json };
  project.namespaces = Object.keys(elements)
    .sort()
    .map((name) => ({
      name,
      elements: elements[name] ?? [],
      assets: MADE_UP_ASSETS.filter(([namespace]) => namespace === name).map(([, path]) => ({
        path,
        mediaType: path.endsWith('.png') ? 'image/png' : 'application/octet-stream',
      })),
    }));
  return project;
}

/** The bytes of a made-up asset. */
export function madeUpAssetBytes(path: string): Uint8Array {
  if (path.endsWith('.png')) return makePng(4, 4);
  if (path.endsWith('.json')) {
    return new TextEncoder().encode(
      JSON.stringify({
        type: 'minecraft:crafting_shapeless',
        ingredients: ['amber:amber_log'],
        result: { id: 'amber:amber_planks', count: 2 },
        made_up_setting: { nested: true },
      }),
    );
  }
  return new TextEncoder().encode('MSM made-up file\n');
}

/** Writes the made-up mod into `fs`: core's save for the elements, the assets as files. */
export async function writeMadeUpMod(fs: MemoryFileSystem, targetId: string): Promise<void> {
  const project = madeUpMod(targetId);
  await saveProject(fs, project, builtInKindRegistry());
  for (const [namespace, path] of MADE_UP_ASSETS) {
    await fs.writeFile(`assets/${namespace}/${path}`, madeUpAssetBytes(path));
  }
}

/** A made-up mod of `count` things in one namespace, for the timing (blocks, items, recipes, drops). */
export function largeMod(targetId: string, count: number): Project {
  const project = createEmptyProject('Many things', { targets: [targetId], plugins: [] });
  const elements: Element[] = [];
  const lang: Record<string, string> = {};
  const assets: { path: string; mediaType: string }[] = [];
  for (let index = 0; elements.length < count; index += 1) {
    const name = `thing_${index}`;
    lang[`block.many.${name}`] = `Thing ${index}`;
    elements.push(
      el(`many:${name}`, 'minecraft:block_definition', {
        variants: { '': { model: `many:block/${name}` } },
      }),
      el(`many:${name}`, 'minecraft:item_definition', {
        model: { type: 'minecraft:model', model: `many:block/${name}` },
      }),
      el(`many:block/${name}`, 'minecraft:model', {
        parent: 'minecraft:block/cube_all',
        textures: { all: `many:block/${name}` },
      }),
      el(`many:${name}`, 'minecraft:recipe', {
        type: 'minecraft:crafting_shaped',
        pattern: ['##', '##'],
        key: { '#': 'minecraft:stone' },
        result: { id: `many:${name}`, count: 4 },
      }),
      el(`many:blocks/${name}`, 'minecraft:loot_table', {
        type: 'minecraft:block',
        pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: `many:${name}` }] }],
      }),
    );
    assets.push({ path: `textures/block/${name}.png`, mediaType: 'image/png' });
  }
  elements.length = count;
  elements.push(el('many:en_us', 'minecraft:lang', lang));
  project.namespaces = [{ name: 'many', elements, assets }];
  return project;
}
