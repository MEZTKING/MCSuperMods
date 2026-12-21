/**
 * Golden over MSM's own Bedrock sample (`fixtures/sample-bedrock-addon`, ADR 0155 D14, B1314):
 * namespace `msm_sample_bedrock`, built here in code from nothing of Mojang's:
 *
 * - **Blocks of each covered kind**: a cube with an animated picture (a flipbook), a column, a
 *   facing kiln, a slab, a cross-drawn flower, a table of boxes (a geometry file) and a lamp that
 *   gives light and drops by its own loot table.
 * - **Items**: a plain ruby, a sword with a tier and durability, and food.
 * - **Recipes**: shaped, shapeless and smelting. The smelting of redstone ore is left out on
 *   Bedrock, as Minecraft's own Bedrock recipes already cook redstone ore in a furnace (ADR 0160
 *   F22, FX15); its Java side stays.
 * - **Loot**: the lamp's block table and the mob's drops.
 * - **Words** in English and German, and **a sound** of MSM's own (`grunt.ogg`, a 220 Hz tone
 *   made with ffmpeg, see the fixture's README), played by the mob.
 * - **A geo-model mob** (the library's farm animal starter in this namespace) with its spawn rule.
 * - **Functions**: one that carries to Bedrock (run each tick by `#minecraft:tick`), and one that
 *   does not (an NBT line), left out whole.
 * - **A structure** of Minecraft's blocks.
 * - **Bedrock only settings** (`msm:bedrock_extras`, B1433): a map colour added to the ruby
 *   block's Bedrock file, and **a Bedrock file of its own** (`msm:bedrock_file`), a trade table
 *   exported as written; Java ignores both. Since B1446 also the stonecutter and a priority on
 *   the shapeless recipe, Bedrock's `set_data` in the lamp's loot table, a brighter light for the
 *   boar's spawn rule and a line added at the end of `greet`.
 *
 * Checked here:
 *
 * - The fixture's project equals the one built here; `UPDATE_GOLDENS=1` rewrites it (the README
 *   and the tone are written by hand).
 * - On every built-in target, how each element fares (everything goes but the function that
 *   cannot and the smelting of redstone ore), and every file of the add-on (folders, the report among them) equals
 *   `addon/<target id>/`. A structure's `.mcstructure` is written by main's adapter over
 *   `@msm/interop`, which this package cannot reach: here a stand-in writer gives the job, and
 *   `addon/<target id>/structure-jobs.json` pins each job. `tools/check-bedrock-addon` exports the
 *   fixture with the real writer, checks it, and compares every other file with these goldens.
 * - The same project gives the same bytes twice.
 * - Its Bedrock only things (B1433) change no byte of a Java export: the Fabric content jar and
 *   both vanilla packs are the same with and without them.
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createElement,
  createEmptyProject,
  createMemoryFileSystem,
  ElementKindRegistry,
  loadProject,
  registerPlugin,
  saveProject,
} from '@msm/core';
import type {
  BedrockStructureJob,
  ContentBundleElement,
  Element,
  Json,
  JsonObject,
  Plugin,
  Project,
} from '@msm/plugin-api';
import bedrockPlugin from '@msm/plugin-bedrock';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import controlsPlugin from '@msm/plugin-controls';
import dataPackPlugin from '@msm/plugin-datapack';
import entitiesPlugin from '@msm/plugin-entities';
import gamesPlugin from '@msm/plugin-games';
import libraryPlugin, { libraryStarters } from '@msm/plugin-library';
import modelsAnimPlugin from '@msm/plugin-models-anim';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import rulesPlugin from '@msm/plugin-rules';
import scriptingPlugin from '@msm/plugin-scripting';
import structuresPlugin from '@msm/plugin-structures';
import worldgenPlugin from '@msm/plugin-worldgen';
import { builtInTargets, targetFacts } from '@msm/targets';
import { describe, expect, it, vi } from 'vitest';
import { build } from '../../src/bedrock-addon/assemble';
import { encodePng } from '../../src/bedrock-addon/icon';
import {
  type BedrockAddonElement,
  type BedrockAddonInput,
  bedrockIdentifier,
  bedrockPictureName,
  picturePath,
} from '../../src/bedrock-addon/index';
import {
  createFabricContentJarExporter,
  createZipSink,
  dataPackExporter,
  resourcePackExporter,
  runExport,
} from '../../src/index';
import { indexesFor } from '../helpers';
import { typescriptTranspile } from '../sample-java';
import { defaultTarget } from '../selected-target';
import { bedrockTargets } from '../targets-with';
import { type TargetAddon, UUIDS } from './helpers';

vi.setConfig({ testTimeout: 60_000 });

const update = process.env.UPDATE_GOLDENS === '1';
const here = dirname(fileURLToPath(import.meta.url));
const sampleRoot = join(here, '..', '..', '..', '..', 'fixtures', 'sample-bedrock-addon');
const NS = 'msm_sample_bedrock';
const PROJECT_NAME = 'MSM Sample Bedrock Addon';
const DESCRIPTION = "MSM's own sample of everything an add-on carries.";
const NOW = '2026-12-11T00:00:00.000Z';
/** MSM's version as the sample's manifests name it (fixed, so the goldens do not move). */
const MSM_VERSION = '1.5.32';

const PLUGINS: readonly Plugin[] = [
  resourcePackPlugin,
  dataPackPlugin,
  structuresPlugin,
  worldgenPlugin,
  blocksItemsPlugin,
  modelsAnimPlugin,
  entitiesPlugin,
  scriptingPlugin,
  rulesPlugin,
  controlsPlugin,
  gamesPlugin,
  bedrockPlugin,
  libraryPlugin,
];
const registry = new ElementKindRegistry();
for (const plugin of PLUGINS) registerPlugin(registry, plugin);

/** A picture of MSM's own: a two-colour checker, `frames` squares tall. */
function picture(rgb: readonly [number, number, number], size = 16, frames = 1): Uint8Array {
  const height = size * frames;
  const pixels = new Uint8Array(size * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < size; x++) {
      const frame = Math.floor(y / size);
      const dark = ((x >> 2) + (y >> 2) + frame) % 2 === 0;
      const scale = dark ? 0.7 : 1;
      pixels.set(
        [Math.round(rgb[0] * scale), Math.round(rgb[1] * scale), Math.round(rgb[2] * scale), 255],
        (y * size + x) * 4,
      );
    }
  }
  return encodePng({ width: size, height, pixels });
}

const RUBY: readonly [number, number, number] = [196, 32, 64];
const WOOD: readonly [number, number, number] = [150, 104, 60];
const STONE: readonly [number, number, number] = [120, 120, 128];

/** The pictures the sample draws, by path under `assets/<ns>/`, with the flipbook's `.mcmeta`. */
function drawnAssets(): { path: string; bytes: Uint8Array }[] {
  const text = (value: Json): Uint8Array =>
    new TextEncoder().encode(`${JSON.stringify(value, null, 2)}\n`);
  return [
    { path: 'pack.png', bytes: picture(RUBY, 64) },
    { path: 'textures/block/ruby_block.png', bytes: picture(RUBY, 16, 4) },
    { path: 'textures/block/ruby_block.png.mcmeta', bytes: text({ animation: { frametime: 4 } }) },
    { path: 'textures/block/ruby_log.png', bytes: picture(WOOD) },
    { path: 'textures/block/ruby_log_top.png', bytes: picture([180, 140, 90]) },
    { path: 'textures/block/kiln_front.png', bytes: picture([90, 40, 40]) },
    { path: 'textures/block/kiln_side.png', bytes: picture(STONE) },
    { path: 'textures/block/kiln_top.png', bytes: picture([100, 100, 110]) },
    { path: 'textures/block/ruby_slab.png', bytes: picture([210, 60, 90]) },
    { path: 'textures/block/ruby_flower.png', bytes: picture([230, 70, 120]) },
    { path: 'textures/block/table.png', bytes: picture(WOOD) },
    { path: 'textures/block/ruby_lamp.png', bytes: picture([255, 200, 120]) },
    { path: 'textures/item/ruby.png', bytes: picture(RUBY) },
    { path: 'textures/item/ruby_sword.png', bytes: picture([220, 220, 230]) },
    { path: 'textures/item/ruby_apple.png', bytes: picture([240, 40, 40]) },
  ];
}

/** The sound of MSM's own the mob plays, by path under `assets/<ns>/`; read, never made here. */
const TONE_PATH = 'sounds/boar/grunt.ogg';

const id = (path: string): string => `${NS}:${path}`;
const el = (kind: string, path: string, data: Json): ContentBundleElement => ({
  id: id(path) as ContentBundleElement['id'],
  kind,
  data,
});
const cube = (path: string, texture: string): ContentBundleElement =>
  el('minecraft:model', `block/${path}`, {
    parent: 'minecraft:block/cube_all',
    textures: { all: id(`block/${texture}`) },
  });

/** The library's farm animal in the sample's namespace: its mob, model, animations and drops. */
async function farmAnimal(): Promise<{
  elements: ContentBundleElement[];
  assets: { path: string; bytes: Uint8Array }[];
}> {
  const starter = libraryStarters.find((one) => one.id === 'farm-animal');
  if (starter === undefined) throw new Error('no farm animal starter');
  const values = Object.fromEntries((starter.parameters ?? []).map((one) => [one.id, one.default]));
  const bundle = await starter.build({
    namespace: NS,
    projectName: PROJECT_NAME,
    target: targetFacts(defaultTarget().target.id) as NonNullable<ReturnType<typeof targetFacts>>,
    values,
  });
  const elements = bundle.elements
    .filter((one) => !['minecraft:pack_mcmeta', 'msm:mod', 'minecraft:lang'].includes(one.kind))
    .map((one) =>
      one.kind === 'msm:entity'
        ? { ...one, data: { ...(one.data as JsonObject), sounds: { ambient: id('boar.grunt') } } }
        : one,
    );
  return {
    elements,
    assets: bundle.assets.map((asset) => ({ path: asset.path, bytes: asset.bytes })),
  };
}

/** Every element of the sample, sorted by kind and id. */
async function sampleElements(): Promise<ContentBundleElement[]> {
  const breakable = (hardness: number) => ({ 'msm:breakable': { hardness, resistance: hardness } });
  const own: ContentBundleElement[] = [
    // Blocks of each covered kind.
    el('msm:block', 'ruby_block', {
      format: 1,
      model: id('block/ruby_block'),
      display_name: 'Block of Ruby',
      loot: 'self',
      item: { creative_tab: 'minecraft:building_blocks' },
      components: breakable(5),
    }),
    cube('ruby_block', 'ruby_block'),
    el('msm:block', 'ruby_log', {
      format: 1,
      type: 'pillar',
      display_name: 'Ruby Log',
      loot: 'self',
      textures: { end: id('block/ruby_log_top'), side: id('block/ruby_log') },
      item: { creative_tab: 'minecraft:natural_blocks' },
      components: breakable(2),
    }),
    el('msm:block', 'ruby_kiln', {
      format: 1,
      type: 'horizontal',
      display_name: 'Ruby Kiln',
      loot: 'self',
      textures: {
        front: id('block/kiln_front'),
        side: id('block/kiln_side'),
        top: id('block/kiln_top'),
      },
      item: { creative_tab: 'minecraft:building_blocks' },
      components: breakable(3.5),
    }),
    el('msm:block', 'ruby_slab', {
      format: 1,
      type: 'slab',
      display_name: 'Ruby Slab',
      loot: 'self',
      textures: { all: id('block/ruby_slab') },
      item: { creative_tab: 'minecraft:building_blocks' },
      components: breakable(2),
    }),
    el('msm:block', 'ruby_flower', {
      format: 1,
      model: id('block/ruby_flower'),
      display_name: 'Ruby Flower',
      loot: 'self',
      item: { creative_tab: 'minecraft:natural_blocks' },
      components: {
        'msm:breakable': { hardness: 0, resistance: 0 },
        'msm:shape': { preset: 'cross' },
      },
    }),
    el('minecraft:model', 'block/ruby_flower', {
      parent: 'minecraft:block/cross',
      textures: { cross: id('block/ruby_flower') },
    }),
    el('msm:block', 'ruby_table', {
      format: 1,
      model: id('block/ruby_table'),
      display_name: 'Ruby Table',
      loot: 'self',
      item: { creative_tab: 'minecraft:functional_blocks' },
      components: {
        ...breakable(2),
        'msm:shape': { boxes: [[0, 13, 0, 16, 16, 16]] },
      },
    }),
    el('minecraft:model', 'block/ruby_table', {
      textures: { wood: id('block/table'), particle: id('block/table') },
      elements: [
        {
          from: [0, 13, 0],
          to: [16, 16, 16],
          faces: {
            up: { texture: '#wood' },
            down: { texture: '#wood' },
            north: { texture: '#wood' },
            south: { texture: '#wood' },
            east: { texture: '#wood' },
            west: { texture: '#wood' },
          },
        },
        {
          from: [7, 0, 7],
          to: [9, 13, 9],
          faces: {
            north: { texture: '#wood' },
            south: { texture: '#wood' },
            east: { texture: '#wood' },
            west: { texture: '#wood' },
          },
        },
      ],
    }),
    el('msm:block', 'ruby_lamp', {
      format: 1,
      model: id('block/ruby_lamp'),
      display_name: 'Ruby Lamp',
      loot: id('blocks/ruby_lamp'),
      item: { creative_tab: 'minecraft:functional_blocks' },
      components: { ...breakable(0.3), 'msm:light_emitter': { level: 15 } },
    }),
    cube('ruby_lamp', 'ruby_lamp'),
    el('minecraft:loot_table', 'blocks/ruby_lamp', {
      type: 'minecraft:block',
      pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: id('ruby_lamp') }] }],
    }),
    // Items.
    el('msm:item', 'ruby', {
      format: 1,
      model: id('item/ruby'),
      display_name: 'Ruby',
      creative_tab: 'minecraft:ingredients',
    }),
    el('minecraft:model', 'item/ruby', {
      parent: 'minecraft:item/generated',
      textures: { layer0: id('item/ruby') },
    }),
    el('msm:item', 'ruby_sword', {
      format: 1,
      model: id('item/ruby_sword'),
      display_name: 'Ruby Sword',
      max_stack_size: 1,
      creative_tab: 'minecraft:combat',
      components: {
        'msm:tool': { type: 'sword', tier: 'diamond' },
        'msm:durability': { max: 1561 },
      },
    }),
    el('minecraft:model', 'item/ruby_sword', {
      parent: 'minecraft:item/handheld',
      textures: { layer0: id('item/ruby_sword') },
    }),
    el('msm:item', 'ruby_apple', {
      format: 1,
      model: id('item/ruby_apple'),
      display_name: 'Ruby Apple',
      creative_tab: 'minecraft:food_and_drinks',
      components: { 'msm:food': { nutrition: 4, saturation: 0.6 } },
    }),
    el('minecraft:model', 'item/ruby_apple', {
      parent: 'minecraft:item/generated',
      textures: { layer0: id('item/ruby_apple') },
    }),
    // Recipes.
    el('minecraft:recipe', 'ruby_block_from_rubies', {
      type: 'minecraft:crafting_shaped',
      category: 'building',
      pattern: ['RRR', 'RRR', 'RRR'],
      key: { R: id('ruby') },
      result: { id: id('ruby_block'), count: 1 },
    }),
    el('minecraft:recipe', 'ruby_apple_from_apple', {
      type: 'minecraft:crafting_shapeless',
      category: 'misc',
      ingredients: ['minecraft:apple', id('ruby')],
      result: { id: id('ruby_apple'), count: 1 },
    }),
    el('minecraft:recipe', 'ruby_from_redstone_ore', {
      type: 'minecraft:smelting',
      category: 'misc',
      ingredient: 'minecraft:redstone_ore',
      result: { id: id('ruby') },
      experience: 0.7,
      cookingtime: 200,
    }),
    // Words in two languages.
    el('minecraft:lang', 'en_us', {
      [`block.${NS}.ruby_block`]: 'Block of Ruby',
      [`item.${NS}.ruby`]: 'Ruby',
    }),
    el('minecraft:lang', 'de_de', {
      [`block.${NS}.ruby_block`]: 'Rubinblock',
      [`item.${NS}.ruby`]: 'Rubin',
      [`item.${NS}.ruby_sword`]: 'Rubinschwert',
    }),
    // A sound of MSM's own.
    el('minecraft:sounds', 'sounds', {
      'boar.grunt': { sounds: [id('boar/grunt')], subtitle: `subtitles.${NS}.boar.grunt` },
    }),
    // Functions: one that carries, one that does not, and the tick list.
    el('minecraft:function', 'greet', {
      lines: [
        'say Hello from the MSM sample',
        'give @p minecraft:diamond 1',
        // The sample's own sound, played by its Bedrock event name (B1331).
        `playsound ${NS}:boar.grunt neutral @a ~ ~ ~ 1 1`,
      ],
    }),
    el('minecraft:function', 'tick', {
      lines: ['effect give @a[tag=msm_sees] minecraft:night_vision 15 0 true'],
    }),
    el('minecraft:function', 'java_only', {
      lines: ['data merge entity @s {Glowing:1b}', 'say Java only'],
    }),
    {
      id: 'minecraft:tick' as ContentBundleElement['id'],
      kind: 'minecraft:tag/function',
      data: { replace: false, values: [id('tick')] },
    },
    // Bedrock only settings and a Bedrock file of the mod's own (B1433).
    el('msm:bedrock_extras', 'ruby_block_extras', {
      file: 'block',
      for: id('ruby_block'),
      merge: { 'minecraft:block': { components: { 'minecraft:map_color': '#9b111e' } } },
    }),
    // Bedrock only settings of a recipe, a loot table, a spawn rule and a function (B1446).
    el('msm:bedrock_extras', 'ruby_apple_recipe_extras', {
      file: 'recipe',
      for: id('ruby_apple_from_apple'),
      merge: {
        'minecraft:recipe_shapeless': { priority: 1, tags: ['crafting_table', 'stonecutter'] },
      },
    }),
    el('msm:bedrock_extras', 'ruby_lamp_loot_extras', {
      file: 'loot_table',
      for: id('blocks/ruby_lamp'),
      merge: { pools: [{ entries: [{ functions: [{ data: 0, function: 'set_data' }] }] }] },
    }),
    el('msm:bedrock_extras', 'moss_boar_spawn_extras', {
      file: 'spawn_rules',
      for: id('moss_boar'),
      merge: {
        'minecraft:spawn_rules': {
          conditions: [
            { 'minecraft:brightness_filter': { adjust_for_weather: false, max: 15, min: 9 } },
          ],
        },
      },
    }),
    el('msm:bedrock_extras', 'greet_extras', {
      append: ['say The moss boars are out.'],
      file: 'function',
      for: id('greet'),
      merge: {},
    }),
    el('msm:bedrock_file', 'ruby_trades', {
      pack: 'behaviour',
      path: `trading/${NS}/ruby_trades.json`,
      text: `${JSON.stringify(
        {
          tiers: [
            {
              trades: [
                {
                  wants: [{ item: 'minecraft:emerald', quantity: 2 }],
                  gives: [{ item: id('ruby'), quantity: 1 }],
                },
              ],
            },
          ],
        },
        null,
        2,
      )}\n`,
    }),
    // A structure of Minecraft's blocks.
    el('minecraft:structure_template', 'ruby_hut', {
      size: [3, 3, 3],
      palette: ['minecraft:cobblestone', 'minecraft:oak_planks', 'minecraft:glass'],
      blocks: [
        ...[0, 1, 2].flatMap((x) => [0, 1, 2].map((z) => [x, 0, z, 0])),
        [0, 1, 0, 1],
        [2, 1, 0, 1],
        [0, 1, 2, 1],
        [2, 1, 2, 1],
        [1, 1, 0, 2],
        ...[0, 1, 2].flatMap((x) => [0, 1, 2].map((z) => [x, 2, z, 1])),
      ],
    }),
  ];
  const animal = await farmAnimal();
  return [...own, ...animal.elements].sort((a, b) =>
    a.kind === b.kind ? (a.id < b.id ? -1 : 1) : a.kind < b.kind ? -1 : 1,
  );
}

/** The sample as a project, its files as `saveProject` writes them, and its assets. */
async function buildSample(): Promise<{
  project: Project;
  files: Map<string, Uint8Array>;
  assets: { path: string; bytes: Uint8Array }[];
}> {
  const project = createEmptyProject(PROJECT_NAME, {
    targets: [defaultTarget().target.id],
    plugins: PLUGINS.filter((plugin) => (plugin.contributes.elementKinds ?? []).length > 0).map(
      (plugin) => plugin.id,
    ),
  });
  const namespace: Project['namespaces'][number] = { name: NS, elements: [], assets: [] };
  const minecraft: Project['namespaces'][number] = { name: 'minecraft', elements: [], assets: [] };
  for (const entry of await sampleElements()) {
    (entry.id.startsWith('minecraft:') ? minecraft : namespace).elements.push(
      createElement({
        id: entry.id as Element['id'],
        kind: entry.kind,
        data: structuredClone(entry.data),
        now: () => NOW,
      }),
    );
  }
  project.namespaces.push(minecraft, namespace);
  const fs = createMemoryFileSystem();
  await saveProject(fs, project, registry);
  const files = new Map(Object.entries(fs.snapshot()));
  const tone = new Uint8Array(await readFile(join(sampleRoot, 'assets', NS, TONE_PATH)));
  const assets = [
    ...drawnAssets(),
    ...(await farmAnimal()).assets,
    { path: TONE_PATH, bytes: tone },
  ]
    .map((asset) => ({ path: `assets/${NS}/${asset.path}`, bytes: asset.bytes }))
    .sort((a, b) => (a.path < b.path ? -1 : 1));
  return { project, files, assets };
}

/** Every file under a folder, by POSIX path. */
async function listFiles(root: string, prefix = ''): Promise<string[]> {
  let entries: import('node:fs').Dirent[];
  try {
    entries = await readdir(join(root, prefix), { withFileTypes: true });
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const entry of entries) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) out.push(...(await listFiles(root, path)));
    else if (entry.isFile()) out.push(path);
  }
  return out.sort();
}

/** Writes `files` under `root` after removing what was there. */
async function rewrite(root: string, files: ReadonlyMap<string, Uint8Array>): Promise<void> {
  await rm(root, { recursive: true, force: true });
  for (const [path, bytes] of files) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), bytes);
  }
}

/** Compares `files` with the folder `root`, file for file. */
async function expectFolder(root: string, files: ReadonlyMap<string, Uint8Array>): Promise<void> {
  expect(await listFiles(root)).toEqual([...files.keys()].sort());
  for (const [path, bytes] of files) {
    const stored = new Uint8Array(await readFile(join(root, path)));
    expect(Buffer.compare(stored, bytes), path).toBe(0);
  }
}

/** A target's add-on facts and tables, as the host loads them. */
async function addonOf(targetId: string): Promise<TargetAddon> {
  const bundle = builtInTargets.find((one) => one.target.id === targetId);
  const target = bundle?.target;
  if (target?.loadBedrockAddonFacts === undefined || target.loadConversionFacts === undefined) {
    throw new Error(`${targetId} has no Bedrock facts`);
  }
  const conversion = await target.loadConversionFacts();
  const itemTables = await conversion.bedrock.loadItemTables?.();
  if (itemTables === undefined) throw new Error(`${targetId} has no item tables`);
  return {
    target,
    facts: await target.loadBedrockAddonFacts(),
    blockTables: await conversion.bedrock.loadBlockTables(),
    itemTables,
  };
}

/** The structure jobs the exporter asked for, by the order it asked. */
type Jobs = { size: readonly number[]; palette: readonly string[]; blocks: number[] }[];

/**
 * The project's elements through their kinds' Bedrock lowerings, as the app's gatherer gives
 * them (the pack's metadata, which the sample does not have, aside), with a stand-in structure
 * writer that records each job.
 */
async function inputOf(
  addon: TargetAddon,
  project: Project,
  assets: readonly { path: string; bytes: Uint8Array }[],
  jobs: Jobs,
): Promise<BedrockAddonInput> {
  const facts = addon.facts;
  const elements = project.namespaces.flatMap((namespace) => namespace.elements);
  const assetPaths = new Set(assets.map((asset) => asset.path));
  const target = targetFacts(addon.target.id);
  if (target === undefined) throw new Error(`no facts for ${addon.target.id}`);
  const gathered: BedrockAddonElement[] = [];
  for (const element of elements) {
    const kind = registry.get(element.kind);
    const ref = { id: element.id, kind: element.kind };
    if (kind?.lowerBedrock === undefined) {
      gathered.push({
        element: ref,
        ...(kind?.bedrockLeftOut !== undefined ? { leftOut: kind.bedrockLeftOut } : {}),
      });
      continue;
    }
    const lowering = await kind.lowerBedrock(element, {
      facts,
      target,
      bedrockId: bedrockIdentifier(element.id, facts.identifiers).id,
      pictureOf: (java) => {
        const path = picturePath(java);
        if (path.startsWith('assets/minecraft/') || !assetPaths.has(path)) return undefined;
        return bedrockPictureName(path, facts.identifiers);
      },
      projectElement: (otherKind, otherId) =>
        elements.find((other) => other.kind === otherKind && other.id === otherId),
    });
    gathered.push({ element: ref, lowering });
  }
  return {
    facts,
    target,
    blockTables: addon.blockTables,
    itemTables: addon.itemTables,
    projectName: PROJECT_NAME,
    description: DESCRIPTION,
    msmVersion: MSM_VERSION,
    elements: gathered,
    assets,
    output: 'folders',
    uuids: UUIDS,
    packPicture: assets.find((asset) => asset.path === `assets/${NS}/pack.png`)
      ?.bytes as Uint8Array,
    writeMcstructure: (job: BedrockStructureJob) => {
      jobs.push({ size: [...job.size], palette: [...job.palette], blocks: [...job.blocks] });
      return new TextEncoder().encode(`stand-in for structure job ${jobs.length}\n`);
    },
  };
}

/** Each element's id and how it fares, `kind id status`. */
const EXPECTED_STATUS = [
  'msm:bedrock_extras msm_sample_bedrock:greet_extras goes',
  'msm:bedrock_extras msm_sample_bedrock:moss_boar_spawn_extras goes',
  'msm:bedrock_extras msm_sample_bedrock:ruby_apple_recipe_extras goes',
  'msm:bedrock_extras msm_sample_bedrock:ruby_block_extras goes',
  'msm:bedrock_extras msm_sample_bedrock:ruby_lamp_loot_extras changes',
  'msm:bedrock_file msm_sample_bedrock:ruby_trades goes',
  'minecraft:function msm_sample_bedrock:greet goes',
  'minecraft:function msm_sample_bedrock:java_only left-out',
  'minecraft:function msm_sample_bedrock:tick goes',
];

describe("MSM's Bedrock sample (fixtures/sample-bedrock-addon, ADR 0155 D14)", () => {
  it('the fixture holds the project built here', async () => {
    const { files, assets } = await buildSample();
    const drawn = new Map(files);
    for (const asset of assets) drawn.set(asset.path, asset.bytes);
    if (update) {
      for (const path of await listFiles(sampleRoot)) {
        if (
          path === `assets/${NS}/${TONE_PATH}` ||
          path === 'README.md' ||
          path.startsWith('addon/')
        )
          continue;
        await rm(join(sampleRoot, path));
      }
      for (const [path, bytes] of drawn) {
        await mkdir(dirname(join(sampleRoot, path)), { recursive: true });
        await writeFile(join(sampleRoot, path), bytes);
      }
    }
    const opened = await loadProject(createMemoryFileSystem(Object.fromEntries(files)), registry);
    expect(opened.problems).toEqual([]);
    const stored = (await listFiles(sampleRoot)).filter(
      (path) => path !== 'README.md' && !path.startsWith('addon/'),
    );
    expect(stored).toEqual([...drawn.keys()].sort());
    for (const [path, bytes] of drawn) {
      const on = new Uint8Array(await readFile(join(sampleRoot, path)));
      expect(Buffer.compare(on, bytes), path).toBe(0);
    }
  });

  it.each(builtInTargets.map((bundle) => bundle.target.id))(
    'gives the same Java files on %s with and without its Bedrock only things',
    async (targetId) => {
      const bundle = builtInTargets.find((one) => one.target.id === targetId);
      if (bundle === undefined) throw new Error(`no target ${targetId}`);
      const { project, assets } = await buildSample();
      const bedrockKinds = new Set(['msm:bedrock_extras', 'msm:bedrock_file']);
      const without: Project = {
        ...project,
        namespaces: project.namespaces.map((namespace) => ({
          ...namespace,
          elements: namespace.elements.filter((element) => !bedrockKinds.has(element.kind)),
        })),
      };
      expect(
        project.namespaces
          .flatMap((one) => one.elements)
          .filter((one) => bedrockKinds.has(one.kind)),
      ).toHaveLength(6);
      const { schemaIndex, registries } = await indexesFor(bundle);
      const meta = { msmVersion: MSM_VERSION, plugins: project.plugins };
      const exportWith = async (from: Project) => {
        const out: Uint8Array[] = [];
        const exporters = [
          createFabricContentJarExporter({
            loadRuntimeJar: async () => new TextEncoder().encode('PK stub runtime jar'),
            loadGeckolibJar: async () => new TextEncoder().encode('PK stub GeckoLib jar'),
            transpileScript: typescriptTranspile,
          }),
          resourcePackExporter,
          dataPackExporter,
        ];
        for (const exporter of exporters) {
          const sink = createZipSink();
          await runExport({
            project: from,
            registry,
            target: bundle.target,
            schemaIndex,
            registries,
            exporter,
            sink,
            readAsset: async (namespace, path) => {
              const found = assets.find((one) => one.path === `assets/${namespace}/${path}`);
              if (found === undefined) throw new Error(`no asset ${namespace}/${path}`);
              return found.bytes;
            },
            meta,
          });
          out.push(sink.finish());
        }
        return out;
      };
      const withThem = await exportWith(project);
      const withoutThem = await exportWith(without);
      expect(withThem.every((bytes) => bytes.length > 1000)).toBe(true);
      expect(withThem.map((bytes) => bytes.length)).toEqual(withoutThem.map((one) => one.length));
      withThem.forEach((bytes, index) => {
        expect(Buffer.compare(bytes, withoutThem[index] as Uint8Array)).toBe(0);
      });
    },
  );

  it('names its Bedrock only things under Bedrock only in a Java export of the sample made for Both', async () => {
    const bundle = defaultTarget();
    const { project, assets } = await buildSample();
    const kept = 'kept/bedrock/behaviour/structures/msm_sample_bedrock/hut.mcstructure';
    const both: Project = {
      ...project,
      settings: { ...project.settings, 'msm.edition': 'both' },
      namespaces: project.namespaces.map((namespace) =>
        namespace.name === NS
          ? {
              ...namespace,
              assets: [...namespace.assets, { path: kept, mediaType: 'application/octet-stream' }],
            }
          : namespace,
      ),
    };
    const { schemaIndex, registries } = await indexesFor(bundle);
    const report = await runExport({
      project: both,
      registry,
      target: bundle.target,
      schemaIndex,
      registries,
      exporter: dataPackExporter,
      sink: createZipSink(),
      readAsset: async (namespace, path) => {
        const found = assets.find((one) => one.path === `assets/${namespace}/${path}`);
        if (found === undefined) throw new Error(`no asset ${namespace}/${path}`);
        return found.bytes;
      },
      meta: { msmVersion: MSM_VERSION, plugins: project.plugins },
    });
    expect(report.ok).toBe(true);
    expect(report.problems.filter((problem) => problem.code === 'export.bedrock-only')).toEqual([
      {
        severity: 'info',
        code: 'export.bedrock-only',
        message:
          'Bedrock only, so not in this export (Export for Bedrock takes them): 5 Bedrock only settings (msm_sample_bedrock:greet_extras, msm_sample_bedrock:moss_boar_spawn_extras, msm_sample_bedrock:ruby_apple_recipe_extras, msm_sample_bedrock:ruby_block_extras, msm_sample_bedrock:ruby_lamp_loot_extras), 1 Bedrock file of your own (msm_sample_bedrock:ruby_trades), 1 kept Bedrock file.',
      },
    ]);
    expect(
      report.problems.filter(
        (problem) =>
          problem.code === 'export.asset-skipped' && problem.file?.startsWith('kept/bedrock/'),
      ),
    ).toEqual([]);
  });

  it.each(bedrockTargets().map((bundle) => bundle.target.id))(
    'exports the sample on %s as the goldens hold it, the same bytes twice',
    async (targetId) => {
      const addon = await addonOf(targetId);
      const { project, assets } = await buildSample();
      const jobs: Jobs = [];
      const result = build(await inputOf(addon, project, assets, jobs));
      const again = build(await inputOf(addon, project, assets, []));
      expect(again.files).toEqual(result.files);

      const statuses = result.plan.elements.map((one) => `${one.kind} ${one.id} ${one.status}`);
      expect(statuses.filter((line) => line.endsWith(' left-out'))).toEqual([
        'minecraft:function msm_sample_bedrock:java_only left-out',
        'minecraft:recipe msm_sample_bedrock:ruby_from_redstone_ore left-out',
      ]);
      for (const line of EXPECTED_STATUS) expect(statuses).toContain(line);
      expect(result.problems.filter((problem) => problem.severity === 'error')).toEqual([]);

      const files = new Map<string, Uint8Array>();
      for (const file of result.files) {
        if (!file.path.endsWith(addon.facts.paths.extensions.structure))
          files.set(file.path, file.bytes);
      }
      files.set(
        'structure-jobs.json',
        new TextEncoder().encode(`${JSON.stringify(jobs, null, 2)}\n`),
      );
      const root = join(sampleRoot, 'addon', targetId);
      if (update) await rewrite(root, files);
      await expectFolder(root, files);
    },
  );
});
