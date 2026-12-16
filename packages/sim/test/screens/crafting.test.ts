/**
 * Crafting by recipes (B1165, ADR 0147 A7): the B1156 spike's 32 grids (`craft.json`) give the
 * game's results on both targets, with the sample mod's recipes and vanilla's read from the
 * Loom cache's jar (skipped without one); special recipes are said, not run. Without the jar the
 * project's own recipes still run, 2 by 2 stone giving `ruby_bricks`.
 */
import type { Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ItemStack, RecipeBook, SimFiles } from '../../src/index.js';
import {
  buildRecipeBook,
  type CraftContext,
  createTagResolver,
  filesLookup,
  layeredLookup,
  matchCrafting,
  mixColours,
  remainderByRule,
  specialFor,
} from '../../src/index.js';
import { lowerFixture } from '../lower-fixture.js';
import { previewFactsOf, targetsWith } from '../targets-with.js';
import { spikeResult, vanillaFromJar } from './helpers.js';

/** Each grid's width and height, as the spike laid it (its `Screens.java`). */
const SIZES: Readonly<Record<string, [number, number]>> = {
  crafting_table_2x2: [2, 2],
  crafting_table_3x3_bottom_right: [3, 3],
  crafting_table_mixed_planks: [2, 2],
  crafting_table_project_planks: [2, 2],
  sticks_mixed: [1, 2],
  sticks_in_3x3_right_column: [3, 3],
  wooden_axe: [3, 3],
  wooden_axe_mirrored: [3, 3],
  flint_and_steel: [2, 1],
  flint_and_steel_reversed_spread: [3, 3],
  flint_and_steel_plus_dirt: [3, 1],
  torch_coal: [1, 2],
  torch_charcoal: [1, 2],
  oak_planks_from_log: [1, 1],
  oak_planks_from_stripped_wood: [1, 1],
  cake: [3, 3],
  bread_top_row: [3, 3],
  bread_bottom_row: [3, 3],
  chest: [3, 3],
  orange_dye: [2, 1],
  firework_rocket: [2, 1],
  firework_rocket_2: [3, 1],
  dyed_leather_chestplate: [2, 1],
  two_damaged_swords: [2, 1],
  map_cloning: [2, 1],
  ruby_bricks_project: [2, 2],
  maple_planks_project_tag: [1, 1],
  maple_fence_project: [3, 2],
  nothing: [2, 1],
  stacks_of_64: [2, 2],
  water_bucket_in_grid: [1, 1],
  honey_bottles_to_block: [2, 2],
};

interface SpikeGrid {
  readonly grid: string;
  readonly recipe?: string | null;
  readonly result?: string;
  readonly serializer?: string;
  readonly remaining?: readonly string[];
}

const full = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);
const bare = (id: string): string => id.replace(/^minecraft:/, '');

/** A spike grid string as stacks (`oak_planks*64`, `iron_sword@100`, `_` for empty). */
function cellsOf(grid: string): (ItemStack | null)[] {
  return grid.split(' ').map((token) => {
    if (token === '_') return null;
    let id = token;
    let count = 1;
    let damage: number | undefined;
    if (id.includes('*')) {
      count = Number(id.slice(id.indexOf('*') + 1));
      id = id.slice(0, id.indexOf('*'));
    }
    if (id.includes('@')) {
      damage = Number(id.slice(id.indexOf('@') + 1));
      id = id.slice(0, id.indexOf('@'));
    }
    return {
      id: full(id),
      count,
      ...(damage === undefined ? {} : { components: { 'minecraft:damage': damage } }),
    };
  });
}

function context(
  target: Target,
  files: SimFiles,
  data?: ReturnType<typeof vanillaFromJar>,
): CraftContext {
  const project = filesLookup(files);
  const lookup = data === undefined ? project : layeredLookup(project, data.data);
  const resolve = createTagResolver(lookup, { tagsFolder: target.folders.data.tags });
  const cache = new Map<string, Set<string>>();
  return {
    members: (tag) => {
      let set = cache.get(tag);
      if (set === undefined) {
        set = new Set(resolve('item', tag).members.map((member) => member.id));
        cache.set(tag, set);
      }
      return set;
    },
    dyeColour: (item) => {
      const match = /^minecraft:(.+)_dye$/.exec(item);
      const hex = match === null ? undefined : target.dyes?.[match[1] as string];
      return hex === undefined ? undefined : Number.parseInt(hex.slice(1), 16);
    },
    remainderOf: (item) => remainderByRule(item, undefined),
  };
}

let targets: readonly Target[] = [];
const sampleMod = new Map<string, SimFiles>();

beforeAll(async () => {
  targets = await targetsWith(previewFactsOf);
  for (const target of targets)
    sampleMod.set(target.id, (await lowerFixture('sample-mod', target)).files);
}, 120_000);

describe('crafting by recipes (B1165)', () => {
  it("gives the game's results for the spike's 32 grids on both targets, special recipes said", () => {
    for (const target of targets) {
      const jar = vanillaFromJar(target);
      if (jar === undefined) continue;
      let played = 0;
      const files = sampleMod.get(target.id) as SimFiles;
      const book: RecipeBook = buildRecipeBook(files, jar.recipes);
      const ctx = context(target, files, jar);
      const grids = spikeResult<{ grids: Record<string, SpikeGrid> }>(target, 'craft.json').grids;
      expect(Object.keys(grids)).toHaveLength(32);
      for (const [name, spike] of Object.entries(grids)) {
        const [width, height] = SIZES[name] as [number, number];
        const grid = { width, height, cells: cellsOf(spike.grid) };
        const match = matchCrafting(grid, book, ctx);
        const label = `${target.mcVersion} ${name}`;
        if (spike.serializer?.startsWith('minecraft:crafting_special_') === true) {
          // Made in the game's own code: said by name, unless a plain recipe of the jar gives the
          // same stack (the newer jar's `firework_rocket_simple` for paper and one gunpowder).
          if (match === undefined) {
            expect(specialFor(grid, book, ctx.members)?.id, label).toBe(spike.recipe);
          } else {
            expect(`${match.result.count} ${bare(match.result.id)}`, label).toBe(spike.result);
          }
          continue;
        }
        if ((spike.recipe ?? null) === null) {
          expect(match, label).toBeUndefined();
          continue;
        }
        expect(match?.entry.id, label).toBe(spike.recipe);
        const [count, item] = (spike.result as string).split(' ');
        expect(match?.result.id, label).toBe(full(item as string));
        expect(match?.result.count, label).toBe(Number(count));
        const left = (match?.remainders ?? [])
          .filter((stack): stack is ItemStack => stack !== null)
          .map((stack) => `${stack.count} ${bare(stack.id)}`);
        expect(left, label).toEqual(spike.remaining ?? []);
        if (name === 'dyed_leather_chestplate') {
          expect(match?.result.components?.['minecraft:dyed_color'], label).toBe(11546150);
        }
        played += 1;
      }
      // 26 run grids: the other six are three the game matches nothing for and three specials.
      expect(played, target.mcVersion).toBe(26);
    }
  });

  it('matches the project before vanilla: 2 by 2 stone gives ruby bricks, with or without the jar', () => {
    for (const target of targets) {
      const files = sampleMod.get(target.id) as SimFiles;
      const jar = vanillaFromJar(target);
      for (const vanilla of [undefined, jar]) {
        const book = buildRecipeBook(files, vanilla?.recipes);
        const stone = { id: 'minecraft:stone', count: 1 };
        const match = matchCrafting(
          {
            width: 3,
            height: 3,
            cells: [stone, stone, null, stone, stone, null, null, null, null],
          },
          book,
          context(target, files, vanilla),
        );
        expect(match?.entry.id, target.mcVersion).toBe('msm_sample_mod:ruby_bricks_from_stone');
        expect(match?.result, target.mcVersion).toEqual({
          id: 'msm_sample_mod:ruby_bricks',
          count: 4,
        });
      }
    }
  });

  it('runs the five crafting types from hand-written files and says the rest by name', () => {
    const files: SimFiles = new Map([
      [
        'data/demo/recipe/odd.json',
        JSON.stringify({
          type: 'minecraft:crafting_shaped',
          pattern: ['#'],
          key: { '#': 'stone' },
          result: { id: 'demo:odd' },
          new_field: 1,
        }),
      ],
      [
        'data/demo/recipe/cut.json',
        JSON.stringify({
          type: 'minecraft:stonecutting',
          ingredient: 'stone',
          result: { id: 'stone_slab', count: 2 },
        }),
      ],
      [
        'data/demo/recipe/arrows.json',
        JSON.stringify({
          type: 'minecraft:crafting_imbue',
          source: 'minecraft:lingering_potion',
          material: 'minecraft:arrow',
          result: { id: 'minecraft:tipped_arrow', count: 8 },
        }),
      ],
      [
        'data/demo/recipe/box.json',
        JSON.stringify({
          type: 'minecraft:crafting_transmute',
          input: 'minecraft:shulker_box',
          material: 'minecraft:blue_dye',
          result: { id: 'minecraft:blue_shulker_box' },
        }),
      ],
    ]);
    const book = buildRecipeBook(files);
    expect(book.said.get('demo:odd')).toContain('"new_field"');
    expect(book.said.get('demo:cut')).toContain('the stonecutter');
    const ctx: CraftContext = {
      members: () => new Set(),
      dyeColour: () => undefined,
      remainderOf: () => undefined,
    };
    const arrow = { id: 'minecraft:arrow', count: 1 };
    const potion = {
      id: 'minecraft:lingering_potion',
      count: 1,
      components: { 'minecraft:potion_contents': { potion: 'minecraft:swiftness' } },
    };
    const tipped = matchCrafting(
      {
        width: 3,
        height: 3,
        cells: [arrow, arrow, arrow, arrow, potion, arrow, arrow, arrow, arrow],
      },
      book,
      ctx,
    );
    expect(tipped?.result).toEqual({
      id: 'minecraft:tipped_arrow',
      count: 8,
      components: { 'minecraft:potion_contents': { potion: 'minecraft:swiftness' } },
    });
    const box = {
      id: 'minecraft:shulker_box',
      count: 1,
      components: { 'minecraft:container': [] },
    };
    const dyed = matchCrafting(
      { width: 2, height: 1, cells: [{ id: 'minecraft:blue_dye', count: 3 }, box] },
      book,
      ctx,
    );
    expect(dyed?.result).toEqual({
      id: 'minecraft:blue_shulker_box',
      count: 1,
      components: { 'minecraft:container': [] },
    });
  });

  it('mixes dye colours by the documented rule and leaves buckets and bottles behind', () => {
    expect(mixColours([0xb02e26])).toBe(0xb02e26);
    expect(mixColours([0xff0000, 0x0000ff])).toBe(0xff00ff);
    expect(remainderByRule('minecraft:milk_bucket', undefined)).toBe('minecraft:bucket');
    expect(remainderByRule('minecraft:honey_bottle', undefined)).toBe('minecraft:glass_bottle');
    expect(remainderByRule('minecraft:bucket', undefined)).toBeUndefined();
    expect(remainderByRule('minecraft:stone', undefined)).toBeUndefined();
  });
});
