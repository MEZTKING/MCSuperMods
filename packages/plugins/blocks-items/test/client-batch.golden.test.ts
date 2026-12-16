/**
 * Golden tests of the client batch (ADR 0142 D2 to D5, D8, D9; B1009): screens, a machine with
 * more slots, its screen and recipes with several inputs and results, a container with a screen
 * and a display, a display with only a model, a fluid's own fog, an item's held particles and a
 * thrown item's trail, and a portal's own overlay. Each sample is lowered for every built-in
 * target, its element data and every output are validated against their schemas, and the
 * outputs are compared with `fixtures/<target id>/expected/<folder>/client-<name>.json`. Set
 * `UPDATE_GOLDENS=1` to rewrite the expected files instead of comparing.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ElementKind, Json, JsonObject, OutputFile, ResourceLocation } from '@msm/plugin-api';
import { createRegistryIndex } from '@msm/schemas';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { blockKind, fluidKind, itemKind, screenKind } from '../src/index';
import { lowerOn } from './on-target';
import {
  blockingProblems,
  element,
  indexesFor,
  PROJECT_IDS,
  sortedJson,
  type TargetIndexes,
} from './support';

const UPDATE = process.env.UPDATE_GOLDENS === '1';

interface Sample {
  name: string;
  kind: ElementKind;
  id: ResourceLocation;
  data: JsonObject;
}

const sample = (kind: ElementKind, name: string, id: string, data: JsonObject): Sample => ({
  name: `client-${name}`,
  kind,
  id: id as ResourceLocation,
  data: { format: 1, ...data },
});

const slot = (role: string, index: number, x: number, y: number): JsonObject => ({
  role,
  index,
  x,
  y,
});

const machineTextures = {
  front: 'example:block/press_front',
  front_lit: 'example:block/press_front_lit',
  side: 'example:block/press_side',
  top: 'example:block/press_top',
};

const SAMPLES: Sample[] = [
  sample(screenKind, 'screen-crate', 'example:gui/crate', {
    ...(screenKind.defaultData as JsonObject),
    background: 'example:gui/crate',
    title: { x: 8, y: 6, colour: 4210752 },
    labels: [{ text: 'container.example.crate', x: 8, y: 72 }],
  }),
  sample(screenKind, 'screen-press', 'example:gui/press', {
    size: { width: 176, height: 180 },
    background: 'example:gui/press',
    player_inventory: { x: 8, y: 98 },
    slots: [
      slot('input', 0, 38, 17),
      slot('input', 1, 56, 17),
      slot('fuel', 2, 47, 53),
      slot('output', 3, 116, 35),
      slot('output', 4, 134, 35),
    ],
    bars: [
      { source: 'progress', x: 79, y: 34, picture: 'example:gui/press_arrow' },
      { source: 'fuel', x: 48, y: 37, picture: 'example:gui/press_flame', direction: 'up' },
    ],
  }),
  sample(screenKind, 'screen-no-inventory', 'example:gui/vault', {
    size: { width: 100, height: 64 },
    background: 'example:gui/vault',
    player_inventory: false,
    slots: [slot('storage', 0, 42, 24)],
  }),
  sample(blockKind, 'machine-press', 'example:press', {
    type: 'horizontal',
    loot: 'self',
    textures: machineTextures,
    components: {
      'msm:machine': { slots: { inputs: 2, outputs: 2 }, screen: 'example:gui/press' },
    },
    recipes: [
      {
        name: 'iron_block',
        ingredients: [
          { ingredient: 'minecraft:iron_ingot', count: 4 },
          { ingredient: 'minecraft:coal' },
        ],
        results: [
          { item: 'minecraft:iron_block' },
          { item: { id: 'minecraft:flint', count: 2 }, chance: 0.25 },
        ],
        time: 200,
      },
      {
        name: 'gravel',
        ingredient: 'minecraft:cobblestone',
        results: [{ item: 'minecraft:gravel' }, { item: 'minecraft:flint', chance: 0.1 }],
      },
      {
        name: 'glass',
        ingredients: [{ ingredient: 'minecraft:sand' }, { ingredient: 'minecraft:coal' }],
        result: 'minecraft:glass',
      },
    ],
  }),
  sample(blockKind, 'container-shelf', 'example:shelf', {
    type: 'horizontal',
    loot: 'self',
    textures: machineTextures,
    components: {
      'msm:container': { rows: 1, screen: 'example:gui/crate' },
      'msm:display': {
        items: [
          { slot: 0, offset: [0.25, 0.5, 0.5] },
          {
            slot: 1,
            offset: [0.75, 0.5, 0.5],
            rotation: [0, 90, 0],
            scale: 0.5,
            spin: 2,
            how: 'flat',
          },
        ],
      },
    },
  }),
  sample(blockKind, 'display-model', 'example:statue', {
    loot: 'self',
    model: 'example:block/statue',
    components: {
      'msm:display': {
        model: {
          geometry: 'example:statue',
          texture: 'example:block/statue',
          animations: 'example:statue',
          play: { idle: 'animation.statue.idle', powered: 'animation.statue.wave' },
        },
      },
    },
  }),
  sample(fluidKind, 'fluid-fog', 'example:murk', {
    textures: {
      still: 'example:block/murk_still',
      flowing: 'example:block/murk_flow',
      bucket: 'example:item/murk_bucket',
    },
    behaves_like: 'none',
    fog: { colour: 3355443, start: -8, end: 12 },
  }),
  sample(itemKind, 'item-held-particles', 'example:sparkler', {
    model: 'minecraft:item/stick',
    components: {
      'msm:held_particles': {
        emitters: [
          { particle: 'minecraft:flame', rate: 0.5, offset: [0, 0.6, 0] },
          {
            particle: { type: 'minecraft:dust', color: [1, 0.5, 0], scale: 1 },
            rate: 2,
            spread: [0.1, 0.1, 0.1],
            motion: [0, 0.02, 0],
          },
        ],
        hand: 'main',
      },
    },
  }),
  sample(itemKind, 'item-trail', 'example:comet', {
    model: 'minecraft:item/snowball',
    components: {
      'msm:throwable': {
        speed: 1.5,
        trail: { particle: 'minecraft:end_rod', rate: 1, spread: [0.05, 0.05, 0.05] },
      },
    },
  }),
  sample(blockKind, 'portal-overlay', 'example:gate', {
    type: 'portal',
    frame: 'minecraft:crying_obsidian',
    destination: 'minecraft:the_nether',
    travel: {
      overlay: {
        picture: 'example:misc/swirl',
        tint: 6697881,
        sound: 'minecraft:block.portal.trigger',
        wobble: true,
      },
    },
  }),
];

/** Every string in `value`, nested lists and objects included. */
function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(strings);
  return [];
}

/** The test indexes with every id the sample names or generates counted as a project id. */
function withSampleIds(indexes: TargetIndexes, item: Sample, files: OutputFile[]): TargetIndexes {
  const named = strings(item.data).filter((id) => id.startsWith('example:'));
  const models = files
    .filter((file) => file.path.includes('/models/'))
    .map((file) => file.path.replace(/^assets\/([^/]+)\/models\/(.+)\.json$/, '$1:$2'));
  const project: Record<string, readonly string[]> = {
    ...PROJECT_IDS,
    block: [...(PROJECT_IDS.block ?? []), item.id],
    item: [...(PROJECT_IDS.item ?? []), item.id],
    fluid: [item.id],
    model: [...(PROJECT_IDS.model ?? []), ...models, ...named],
    texture: named,
    recipe_type: [item.id],
    recipe_serializer: [item.id],
  };
  return { ...indexes, registries: createRegistryIndex({ vanilla: indexes.vanilla, project }) };
}

const fixturesRoot = new URL('./fixtures/', import.meta.url);

const recorded = (file: OutputFile): Record<string, unknown> => ({
  contents: file.contents,
  layer: file.layer,
  merge: file.merge,
  path: file.path,
  schema: file.schema,
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'the client batch for %s',
  (targetId, bundle) => {
    it.each(SAMPLES.map((entry) => [entry.name, entry] as const))('%s', async (_label, item) => {
      const files = await lowerOn(
        bundle.target,
        item.kind.lower(element(item.kind.id, item.id, item.data), bundle.target),
      );
      const indexes = withSampleIds(await indexesFor(bundle), item, files);
      const problems = (schema: string, value: Json) => blockingProblems(indexes, schema, value);
      expect(problems(item.kind.schema, item.data), item.id).toEqual([]);
      for (const file of files) {
        expect(file.schema, file.path).toBeDefined();
        if (file.schema === undefined) continue;
        expect(problems(file.schema, file.contents as Json), file.path).toEqual([]);
      }
      const actual = sortedJson(files.map(recorded));
      const url = new URL(
        `${targetId}/expected/${item.kind.folder}/${item.name}.json`,
        fixturesRoot,
      );
      if (UPDATE) {
        await mkdir(dirname(fileURLToPath(url)), { recursive: true });
        await writeFile(url, actual);
      }
      expect(actual).toBe(await readFile(url, 'utf8'));
    });
  },
);

describe('machine recipes with several inputs and results (ADR 0142 D3)', () => {
  it('writes every ingredient and every result with its chance', async () => {
    const press = SAMPLES.find((entry) => entry.name === 'client-machine-press') as Sample;
    const bundle = builtInTargets[0];
    if (bundle === undefined) throw new Error('no built-in target');
    const files = await lowerOn(
      bundle.target,
      press.kind.lower(element(press.kind.id, press.id, press.data), bundle.target),
    );
    const recipe = files.find((file) => file.path.endsWith('/iron_block.json'))
      ?.contents as JsonObject;
    expect(recipe.ingredients).toEqual([
      { ingredient: 'minecraft:iron_ingot', count: 4 },
      { ingredient: 'minecraft:coal' },
    ]);
    expect(recipe.results).toEqual([
      { item: { id: 'minecraft:iron_block' } },
      { item: { id: 'minecraft:flint', count: 2 }, chance: 0.25 },
    ]);
  });
});
