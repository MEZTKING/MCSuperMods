/**
 * Cross-plugin check of the library's starters and examples (ADR 0020, plan D6): every
 * bundle is built into a project the way the app's session does it (`newProject`), saved,
 * reloaded with the real built-in plugins (resource pack, data pack, structures, worldgen,
 * blocks and items, entities, models and animations, scripting, rules, library), validated element
 * by element with the project's own registry ids, expanded with every plugin's project expanders
 * as the app's session does (ADR 0082 D9: rule books become events on their subjects and a
 * generated script), and the expanded copy validated by the plugin validators and exported as a
 * resource pack and a data pack with
 * every function checked by the offline mcfunction service; projects with `msm:` elements are
 * also exported as a Fabric mod jar (separate runtime, so no runtime or GeckoLib jar is
 * needed; the Custom mob starter is also exported with stub runtime and GeckoLib jars
 * nested). Projects with scripts export with a stub `transpileScript` that returns the source
 * unchanged, and every library script is parsed and type-checked against the generated
 * `msm-runtime.d.ts` with the real `typescript` package. Zero problems (errors or warnings, so
 * no unknown ids) are allowed, for every built-in target.
 *
 * The `examples/` folder at the repository root mirrors the library as ordinary MSM
 * projects: `examples/all-kinds/` (every per-kind example in one project),
 * `examples/blocks-items/` (the blocks and items behaviour examples), `examples/entities/`
 * (the entity behaviour examples), `examples/scripts/` (the script behaviour examples),
 * `examples/rules/` (the Rules examples, ADR 0082 D11), `examples/popular/<name>/` (each
 * "Popular ideas" example as a project of its own), `examples/worlds/<name>/` (each world example
 * of the Make a world flows, ADR 0119 D11, as a project of its own), `examples/flows/<name>/` (each
 * flow example, ADR 0129 D2, as a project of its own) and `examples/starters/<starter id>/`
 * (each content starter). It is a golden: set
 * `UPDATE_GOLDENS=1` to rewrite it from the current library.
 */
import { readFileSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyMigration,
  createElement,
  createEmptyProject,
  createMemoryFileSystem,
  ElementKindRegistry,
  expandProject,
  isProjectRelativePath,
  loadProject,
  type MemoryFileSystem,
  mediaTypeForPath,
  migrationChain,
  type Project,
  type ProjectFileSystem,
  registerPlugin,
  requireSyncResult,
  runChain,
  saveProject,
  utf8,
} from '@msm/core';
import type {
  ContentBundle,
  Element,
  ExampleProject,
  Exporter,
  Json,
  Plugin,
  Problem,
  ProjectStarter,
  Target,
  TargetFacts,
} from '@msm/plugin-api';
import blocksItemsPlugin, {
  blockGeneratedBlockIds,
  blockGeneratedModelIds,
  blockItemIdOf,
  blockStateFlag,
  blockTypeOf,
  boatCompanionIds,
  bundleModelIds,
  fluidCompanionIds,
  signGuiTexturePath,
} from '@msm/plugin-blocks-items';
import controlsPlugin from '@msm/plugin-controls';
import dataPackPlugin from '@msm/plugin-datapack';
import entitiesPlugin, { bucketItemId } from '@msm/plugin-entities';
import gamesPlugin, { GAMES_CHECKER_CATEGORIES, gamesGeneratedIds } from '@msm/plugin-games';
import libraryPlugin, {
  EXTRA_DROP_TABLES,
  encodePng,
  kindExamples,
  libraryExamples,
  libraryMirror,
  libraryStarters,
  rulesBehaviourExamples,
  rulesKindExamples,
} from '@msm/plugin-library';
import modelsAnimPlugin from '@msm/plugin-models-anim';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import rulesPlugin, { generatedScript, RULES_KIND, ruleScriptPath } from '@msm/plugin-rules';
import scriptingPlugin, {
  commandTemplates,
  findHandlerDefinitions,
  MSM_RUNTIME_TYPINGS,
} from '@msm/plugin-scripting';
import structuresPlugin from '@msm/plugin-structures';
import worldgenPlugin, { lowerWorldDesign } from '@msm/plugin-worldgen';
import {
  createSchemaIndex,
  parseVanillaMcdocSymbols,
  type RegistryIndex,
  type SchemaIndex,
  validateJson,
} from '@msm/schemas';
import {
  collectProjectObjectives,
  createMcfunctionService,
  type McfunctionService,
} from '@msm/schemas/mcfunction';
import {
  builtInTargets,
  defaultTargetId,
  readVendoredJson,
  type TargetBundle,
  targetById,
} from '@msm/targets';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { nestedGeckolibPath } from '../src/fabric-content-jar/index';
import {
  createFabricContentJarExporter,
  createMemorySink,
  createZipSink,
  dataPackExporter,
  fluidProfessionIdsOf,
  MOD_ONLY_FUNCTION,
  MOD_ONLY_REFERENCE,
  type ModOnlyIds,
  modOnlyIdsOf,
  nestedRuntimePath,
  resourcePackExporter,
  runExport,
  vanillaSafeExporter,
} from '../src/index';
import { registryIndexOn, renamedOf } from './on-target';
import { selectedTarget } from './selected-target';

const update = process.env.UPDATE_GOLDENS === '1';

// Exports of whole projects outgrow vitest's 5 s default under load.
vi.setConfig({ testTimeout: 60_000 });

const here = dirname(fileURLToPath(import.meta.url));
const examplesRoot = join(here, '..', '..', '..', 'examples');

/** The app's built-in plugins, in its registration order. */
const PLUGINS: readonly Plugin[] = [
  resourcePackPlugin,
  dataPackPlugin,
  structuresPlugin,
  worldgenPlugin,
  blocksItemsPlugin,
  entitiesPlugin,
  modelsAnimPlugin,
  scriptingPlugin,
  rulesPlugin,
  controlsPlugin,
  gamesPlugin,
  libraryPlugin,
];
const PACK_KIND = 'minecraft:pack_mcmeta';
const NOW = '2026-11-04T00:00:00.000Z';
/** The target new projects get: the newest release target (ADR 0037 D4). */
const DEFAULT_TARGET = defaultTargetId;
const DEFAULT_BUNDLE = targetById(DEFAULT_TARGET) as TargetBundle;

/** Whether a starter or example is offered on `target` (`supports`, ADR 0036 D4). */
const supported = (entry: ProjectStarter | ExampleProject, target: TargetFacts): boolean =>
  entry.supports?.(target) ?? true;

/**
 * Builds a library starter or example for a target (the default target unless given), with
 * every parameter at its default as the host passes them (ADR 0036). Built-ins build
 * synchronously.
 */
function buildEntry(
  entry: ProjectStarter | ExampleProject,
  namespace: string,
  projectName: string,
  target: TargetFacts = DEFAULT_BUNDLE.target,
  overrides: Readonly<Record<string, Json>> = {},
): ContentBundle {
  const parameters = 'parameters' in entry ? (entry.parameters ?? []) : [];
  const values = {
    ...Object.fromEntries(parameters.map((parameter) => [parameter.id, parameter.default])),
    ...overrides,
  };
  return requireSyncResult(entry.build({ namespace, projectName, target, values }), entry.id);
}

/**
 * Alternative wizard answers (ADR 0040): every parameterised starter is also built with these,
 * and once more with {@link minimumValues}, and must validate and export with zero problems.
 */
/** A minimal Ogg Vorbis container (header page and a last page, 3 s) as a `data:` URL. */
function songDataUrl(): string {
  const page = (granule: number, packet: number[]): number[] => {
    const header = new Uint8Array(27);
    header.set([0x4f, 0x67, 0x67, 0x53, 0, 2]);
    new DataView(header.buffer).setUint32(6, granule, true);
    header[26] = 1;
    return [...header, packet.length, ...packet];
  };
  const id = new Uint8Array(30);
  id.set([0x01, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]);
  id[11] = 2;
  new DataView(id.buffer).setUint32(12, 44_100, true);
  const bytes = new Uint8Array([...page(0, [...id]), ...page(3 * 44_100, [0, 0, 0, 0])]);
  return `data:audio/ogg;base64,${Buffer.from(bytes).toString('base64')}`;
}

/** A grey player skin of height 64 or 32 as a PNG `data:` URL. */
function skinDataUrl(height: number): string {
  const bytes = encodePng(new Uint8Array(64 * height * 4).fill(160), 64, height);
  return `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`;
}

const WIZARD_ALTERNATIVES: Readonly<Record<string, readonly Record<string, Json>[]>> = {
  custom_ore: [
    { ore_name: 'Amber', colour: '#de9420', drop_max: 9, tool_tier: 'diamond', make_block: false },
    // World step (ADR 0060 D6): generation off, and big veins high up with the heights swapped.
    { ore_name: 'Jade', colour: '#28a060', generate: false },
    { vein_size: 32, veins_per_chunk: 32, min_y: 320, max_y: 100 },
    // W-D7: vanilla diamond's numbers, whose trapezoid starts below the world's bottom.
    { ore_name: 'Opal', vein_preset: 'diamond' },
  ],
  'custom-sword': [
    {
      sword_name: 'Frost Blade',
      colour: '#2454c4',
      tool_tier: 'iron',
      durability: 250,
      ingredient: 'minecraft:diamond',
    },
  ],
  custom_mob: [
    { mob_name: 'Cave Troll', behaviour: 'hostile', spawn_biomes: '#minecraft:is_taiga' },
    { mob_name: 'Moss Sheep', behaviour: 'peaceful', spawn_biomes: '#minecraft:is_badlands' },
    // A player skin (64 by 64 with its second layer, slim arms) and a legacy 64 by 32 one.
    { mob_name: 'Skin Walker', skin: skinDataUrl(64), arms: 'slim' },
    { mob_name: 'Old Timer', skin: skinDataUrl(32) },
    // ADR 0073 D2: the archer, and three variants (one with a picture, two by biome).
    {
      mob_name: 'Bone Archer',
      behaviour: 'archer',
      variant_count: 3,
      variant_1_biome: 'cold',
      variant_2_picture: skinDataUrl(64),
      variant_3_biome: 'badlands',
    },
  ],
  // ADR 0073 D2: every preset, choice and variant slot of the mob flows.
  pet: [
    {
      pet_name: 'Sky Kitten',
      preset: 'flyer',
      taming_food: 'raw_fish',
      breeding_food: 'cooked_fish',
      defends: false,
      variant_count: 3,
      variant_1_biome: 'warm',
      variant_2_picture: pngDataUrl(64, 64),
      variant_3_biome: 'mountains',
      picture: pngDataUrl(64, 64),
    },
    { pet_name: 'Song Bird', preset: 'bird', sits: false, babies: false, spawn_biomes: 'jungles' },
    { pet_name: 'Little Squire', preset: 'biped', taming_food: 'bones', spawn_biomes: 'nowhere' },
    // ADR 0101 D2: rides on your shoulder, on each preset.
    { pet_name: 'Pocket Fox', shoulder: true },
    { pet_name: 'Perch Bird', preset: 'bird', shoulder: true, sits: false },
    { pet_name: 'Puff Ball', preset: 'flyer', shoulder: true, babies: false },
    // ADR 0109 D2, D4 (B539): a shoulder side, fetching and digging.
    { pet_name: 'Left Kit', shoulder: true, shoulder_side: 'left', fetches: true },
    { pet_name: 'Right Owl', preset: 'bird', shoulder: true, shoulder_side: 'right', digs: true },
    { pet_name: 'Truffle Pig', digs: true, fetches: true, defends: false },
  ],
  'farm-animal': [
    {
      animal_name: 'Dust Hen',
      preset: 'bird',
      breeding_food: 'seeds',
      drop: 'minecraft:feather',
      rideable: true,
      variant_count: 2,
      variant_1_biome: 'cold',
      variant_2_picture: pngDataUrl(64, 32),
      picture: pngDataUrl(64, 32),
    },
    {
      animal_name: 'Hill Goat',
      rideable: true,
      drop: 'minecraft:mutton',
      spawn_biomes: 'mountains',
    },
  ],
  mount: [
    {
      mount_name: 'Cloud Ray',
      preset: 'flyer',
      owner_only: true,
      needs_saddle: false,
      variant_count: 1,
      variant_1_biome: 'savannas',
    },
    { mount_name: 'Wing Horse', flying: true, jump: 0, spawn_biomes: 'savannas' },
    // ADR 0101 D2: carries a chest, put on it or from the start, tamed or not.
    { mount_name: 'Pack Yak', carries_chest: true },
    {
      mount_name: 'Cargo Ray',
      preset: 'flyer',
      carries_chest: true,
      chest_rows: 6,
      needs_chest: false,
    },
    { mount_name: 'Loyal Mule', carries_chest: true, owner_only: true, chest_rows: 2 },
    // ADR 0109 D4 (B539): a dash, and a dash asked of a flyer (left out).
    { mount_name: 'Sand Strider', dashes: true, owner_only: true },
    { mount_name: 'Glide Ray', preset: 'flyer', dashes: true },
  ],
  'flying-mob': [
    {
      mob_name: 'Storm Bird',
      preset: 'bird',
      behaviour: 'shooter',
      projectile: 'minecraft:wind_charge',
    },
    { mob_name: 'Night Wasp', behaviour: 'hostile', variant_count: 2 },
    { mob_name: 'Ash Moth', behaviour: 'neutral', projectile: 'minecraft:arrow' },
    { mob_name: 'Hail Moth', behaviour: 'shooter', projectile: 'minecraft:arrow' },
    { mob_name: 'Fire Moth', behaviour: 'shooter', projectile: 'minecraft:fire_charge' },
    { mob_name: 'Egg Moth', behaviour: 'shooter', projectile: 'minecraft:egg' },
    // ADR 0109 D3 (B539): hovering, phasing, swooping and roosting.
    { mob_name: 'Float Wisp', flight: 'hover', roosts: true },
    { mob_name: 'Wall Ghost', flight: 'phase', behaviour: 'hostile' },
    { mob_name: 'Dusk Diver', behaviour: 'hostile', swoops: true, roosts: true },
    { mob_name: 'Sky Diver', flight: 'hover', behaviour: 'hostile', swoops: true },
    { mob_name: 'Hover Gun', flight: 'hover', behaviour: 'shooter', swoops: true },
  ],
  'water-mob': [
    {
      mob_name: 'Bay Dolphin',
      kind: 'dolphin',
      behaviour: 'neutral',
      spawn_biomes: 'rivers',
      variant_count: 3,
      variant_1_biome: 'warm_oceans',
      variant_2_biome: 'cold_oceans',
      variant_3_picture: pngDataUrl(64, 32),
    },
    {
      mob_name: 'Mud Newt',
      preset: 'quadruped',
      kind: 'amphibian',
      behaviour: 'hostile',
      spawn_biomes: 'swamps',
      variant_count: 1,
      variant_1_biome: 'swamps',
    },
    // ADR 0109 D1, D4 (B539): buckets for swimmers (none for an amphibian), playing dead.
    { mob_name: 'Creek Darter', bucket: true, plays_dead: true },
    { mob_name: 'Bucket Dolphin', kind: 'dolphin', bucket: true },
    { mob_name: 'Bog Newt', kind: 'amphibian', bucket: true, plays_dead: true },
  ],
  boss: [
    {
      boss_name: 'Frost Beast',
      preset: 'quadruped',
      size: 'giant',
      attacks: 'both',
      projectile: 'minecraft:snowball',
      bar_colour: 'blue',
      bar_style: 'progress',
      darkens_sky: false,
      drop: 'minecraft:netherite_scrap',
      picture: pngDataUrl(64, 64),
    },
    { boss_name: 'Sky Archer', attacks: 'ranged', projectile: 'minecraft:arrow', size: 'huge' },
  ],
  'gear-set': [
    {
      material_name: 'Sapphire',
      colour: '#2454c4',
      material_source: 'item',
      tier: 'iron',
      armor_base: 'diamond',
      upgrade_from: 'netherite',
    },
    {
      material_name: 'Frost Steel',
      tier: 'custom',
      mines_like: 'wood',
      armor_base: 'leather',
      pieces: ['pickaxe', 'leggings'],
      upgrade_from: 'iron',
      // ADR 0127 D2, D3: every piece starts enchanted and never wears out.
      never_wears_out: true,
      starting_enchantment: 'minecraft:unbreaking',
      starting_enchantment_level: 3,
    },
    {
      material_name: 'Jade',
      colour: '#28a060',
      tier: 'iron',
      pieces: [
        'sword',
        'helmet',
        'spear',
        'mace',
        'bow',
        'crossbow',
        'shield',
        'horse_armor',
        'wolf_armor',
      ],
      upgrade_from: 'diamond',
      trim_material: true,
    },
    {
      material_name: 'Storm Glass',
      tier: 'custom',
      material_source: 'item',
      pieces: ['bow', 'shield', 'wolf_armor'],
      trim_material: true,
    },
  ],
  weapon: [
    {
      weapon_name: 'Frost Bow',
      weapon_type: 'bow',
      draw_speed: 2,
      ingredient: 'minecraft:diamond',
      // ADR 0127 D2, D3.
      never_wears_out: true,
      starting_enchantment: 'minecraft:power',
      starting_enchantment_level: 5,
    },
    {
      weapon_name: 'Oak Guard',
      weapon_type: 'shield',
      damage_reduction: 0.6,
      ingredient: 'minecraft:iron_ingot',
    },
    {
      weapon_name: 'Thunder Mace',
      weapon_type: 'mace',
      tier: 'netherite',
      custom_damage: true,
      attack_damage: 9,
      attack_speed: -3.2,
    },
    { weapon_name: 'Amber Blade', weapon_type: 'sword', tier: 'gold' },
    { weapon_name: 'Star Crossbow', weapon_type: 'crossbow', ingredient: 'none' },
  ],
  consumable: [
    {
      consumable_name: 'Honey Cake',
      kind: 'food',
      nutrition: 8,
      can_always_eat: true,
      effect_1: 'minecraft:absorption',
      effect_1_chance: 0.5,
      cooldown_seconds: 2,
      ingredient: 'minecraft:apple',
    },
    {
      consumable_name: 'Lucky Charm',
      kind: 'charm',
      cooldown_seconds: 15,
      effect_1: 'minecraft:luck',
      effect_1_level: 3,
      effect_2: 'minecraft:night_vision',
    },
    {
      consumable_name: 'Plain Water',
      kind: 'drink',
      returns_bottle: false,
      effect_1: 'none',
      effect_2: 'none',
    },
  ],
  totem: [
    {
      totem_name: 'Phoenix Feather',
      effect_1: 'minecraft:fire_resistance',
      effect_2: 'none',
      effect_3: 'minecraft:speed',
      clear_effects: false,
      ingredient: 'minecraft:heart_of_the_sea',
    },
  ],
  enchantment: [
    // ADR 0127 D4: Frost Walker's effect.
    { enchantment_name: 'Ice Path', applies_to: 'boots', effect: 'freeze_water', max_level: 2 },
    {
      enchantment_name: 'Frost Bite',
      applies_to: 'bows',
      effect: 'mob_effect',
      hit_effect: 'minecraft:slowness',
    },
    {
      enchantment_name: 'Ember',
      applies_to: 'swords',
      effect: 'fire',
      exclusive_with: 'damage',
      rarity: 'rare',
    },
    {
      enchantment_name: 'Push',
      applies_to: 'crossbows',
      effect: 'knockback',
      exclusive_with: 'crossbow',
    },
    {
      enchantment_name: 'Sturdy',
      applies_to: 'everything',
      effect: 'durability',
      rarity: 'common',
    },
    {
      enchantment_name: 'Quick Hands',
      applies_to: 'tools',
      effect: 'mining_speed',
      exclusive_with: 'mining',
    },
    {
      enchantment_name: 'Bulwark',
      applies_to: 'armour',
      effect: 'damage',
      exclusive_with: 'armor',
    },
    {
      enchantment_name: 'Spring Step',
      applies_to: 'armour',
      effect: 'knockback',
      exclusive_with: 'boots',
    },
    { enchantment_name: 'Hidden Edge', exclusive_with: 'bow', in_enchanting_table: false },
  ],
  painting: [
    { painting_name: 'Mountain Lake', author: 'Alex', size: '4x3', colour: '#2454c4' },
    { painting_name: 'Grey Square', size: '1x1', image: pngDataUrl(32, 32) },
  ],
  'banner-pattern': [
    { pattern_name: 'Sea Ring', shape: 'ring', colour: '#2454c4', ingredient: 'minecraft:ink_sac' },
    { pattern_name: 'Arrows', shape: 'chevrons', ingredient: 'minecraft:gold_nugget' },
  ],
  'armour-trim': [
    {
      trim_name: 'Frost Rim',
      style: 'edges',
      template_item: 'minecraft:prismarine_shard',
      copy_block: 'minecraft:prismarine',
    },
    { trim_name: 'Studded', style: 'studs', template_item: 'minecraft:flint', colour: '#606878' },
  ],
  glider: [
    { glider_name: 'Leather Wings', durability: 120, material: 'minecraft:leather' },
    { glider_name: 'Kite', durability: 2000, material: 'minecraft:paper', colour: '#f0c020' },
  ],
  'pot-pattern': [
    { pattern_name: 'River Fish', picture: 'fish', ingredient: 'minecraft:lapis_lazuli' },
    { pattern_name: 'Leaf', picture: 'leaf', colour: '#4c8a2c' },
  ],
  'world-islands': [
    {
      world_name: 'Big Lands',
      island_size: 'large',
      sea: 'little',
      biomes: ['flowers', 'snowy'],
      trees: 'few',
    },
    {
      world_name: 'Every Isle',
      island_size: 'small',
      sea: 'lots',
      biomes: ['grass', 'flowers', 'cherry', 'jungle', 'dry', 'snowy', 'mushroom'],
      trees: 'many',
    },
  ],
  'world-mountains': [
    {
      world_name: 'Round Hills',
      height: 'tall',
      jagged: 'smooth',
      snow_line: 'none',
      biomes: ['cherry'],
    },
    {
      world_name: 'Every Peak',
      height: 'tallest',
      jagged: 'jagged',
      snow_line: 'high',
      biomes: ['meadow', 'cherry', 'pine', 'snowy_pine', 'stony', 'windswept'],
    },
  ],
  'world-one-biome': [
    { world_name: 'Red Mesa', biome: 'minecraft:badlands', shape: 'flat' },
    { world_name: 'Old Land', biome: 'minecraft:desert', shape: 'overworld' },
  ],
  'world-caves': [
    {
      world_name: 'Open Caves',
      top: 'open',
      rock: 'minecraft:tuff',
      lakes: 'lava',
      glow: 'shroomlight',
    },
    {
      world_name: 'Dry Dark',
      top: 'roof',
      rock: 'minecraft:deepslate',
      lakes: 'none',
      glow: 'none',
    },
  ],
  'world-empty-sky': [{ world_name: 'Blank Sky', biome: 'minecraft:snowy_plains' }],
  // The World designer (B924): a few of its starting points.
  world_designer: [
    { world_name: 'Green Lands', preset: 'islands' },
    { preset: 'like-minecraft' },
    { preset: 'caves' },
    { preset: 'empty-sky' },
  ],
  dimension: [
    {
      dimension_name: 'Frost Caves',
      terrain: 'caves',
      biome: 'minecraft:snowy_plains',
      sky: 'caves',
    },
    {
      dimension_name: 'Sky Isles',
      terrain: 'floating_islands',
      biome: 'mix',
      sky: 'end',
      travel: 'command',
    },
    { dimension_name: 'Flatland', terrain: 'flat', biome: 'minecraft:plains' },
    // ADR 0078 D2: the portal answer, on flat land in the dimension's colour.
    {
      dimension_name: 'Gate Lands',
      terrain: 'flat',
      biome: 'mix',
      sky: 'nether',
      travel: 'portal',
      colour: '#28a060',
    },
    // ADR 0100 D2: its own sky and rules, a project dimension type in the vanilla data pack
    // (the vanilla server check of B471 loads it).
    {
      dimension_name: 'Glow Moon',
      terrain: 'floating_islands',
      biome: 'minecraft:end_highlands',
      own_sky: true,
      sky_colour: '#101028',
      fog_colour: '#202040',
      time: 'night',
      beds: 'explode',
      travel: 'command',
    },
  ],
  // ADR 0078 D2: every destination, frame, igniter, scale, particle, sound and overlay answer.
  portal: [
    {
      portal_name: 'Ember Gate',
      destination: 'minecraft:the_nether',
      frame: 'minecraft:gold_block',
      igniter: 'key',
      scale: '8',
      colour: '#de9420',
      particles: 'dust',
      sounds: 'quiet',
      overlay: false,
    },
    {
      portal_name: 'Void Door',
      destination: 'minecraft:the_end',
      frame: 'minecraft:crying_obsidian',
      igniter: 'minecraft:fire_charge',
    },
    {
      portal_name: 'Cave Door',
      dimension_name: 'Deep Caves',
      terrain: 'caves',
      biome: 'minecraft:dark_forest',
      sky: 'caves',
      frame: 'minecraft:quartz_block',
      igniter: 'minecraft:ender_eye',
    },
    { portal_name: 'Isle Gate', terrain: 'floating_islands', frame: 'minecraft:prismarine_bricks' },
    { portal_name: 'Far Gate', destination: 'other', dimension_id: 'minecraft:the_nether' },
  ],
  // ADR 0081 D3: every look, size, lifetime, movement and way to show it.
  particle: [
    {
      particle_name: 'Blue Orb',
      look: 'orb',
      colour: '#2454c4',
      size: 'small',
      how_long: 'long',
      movement: 'drifts',
      show: 'item',
    },
    {
      particle_name: 'Smoke Ring',
      look: 'puff',
      colour: '#d6e2ee',
      size: 'large',
      glows: false,
      show: 'none',
    },
    {
      particle_name: 'Autumn Leaf',
      look: 'leaf',
      colour: '#de9420',
      movement: 'falls',
      fades: false,
    },
    { particle_name: 'My Spark', look: 'own', picture: pngDataUrl(8, 32), how_long: 'short' },
  ],
  'extra-drop': [
    { table: 'chests/desert_pyramid', item: 'diamond', count_min: 2, count_max: 5, chance: 100 },
    { table: 'blocks/short_grass', item: 'minecraft:wheat_seeds', chance: 50 },
    { table: 'entities/creeper', player_kill: false, item: 'minecraft:tnt', chance: 5 },
  ],
  'villager-trade': [
    { profession: 'farmer', level: '3', direction: 'buys', item: 'pumpkin', item_count: 6 },
    { profession: 'wandering_trader', item: 'minecraft:nautilus_shell', emeralds: 5 },
  ],
  'music-disc-item': [
    { song_name: 'Night Walk', artist: 'Steve', length_seconds: 240, comparator_output: 12 },
    { song_name: 'Old Tune', disc_type: 'vanilla', colour: '#28a060' },
    // A song file (ADR 0049): stored as sounds/my_song.ogg and played by the event.
    { song_name: 'My Song', song_file: songDataUrl() },
  ],
  'simple-block': [
    {
      block_name: 'Mossy Lantern',
      colour: '#28a060',
      pattern: 'ore',
      light_level: 15,
      hardness: 3,
      tool: 'axe',
      min_tier: 'stone',
      drops_itself: false,
      ingredient: 'minecraft:oak_planks',
    },
    // ADR 0069 D4: facing the player and placed like a log.
    { block_name: 'Kiln', placement: 'horizontal', tool: 'pickaxe' },
    { block_name: 'Marble Column', placement: 'pillar', pattern: 'ore', drops_itself: false },
  ],
  food: [
    {
      food_name: 'Amber Pie',
      colour: '#de9420',
      nutrition: 8,
      saturation: 0.8,
      can_always_eat: true,
      ingredient: 'minecraft:sweet_berries',
    },
  ],
  // ADR 0055 D11: a drink, a flask, a heal effect with no item, the other behaviours.
  'status-effect': [
    {
      effect_name: 'Frost Bite',
      colour: '#2454c4',
      category: 'harmful',
      behaviour: 'hurt',
      amount: 2,
      stat_1: 'minecraft:movement_speed',
      stat_1_amount: -15,
      stat_2: 'minecraft:attack_damage',
      stat_2_amount: -1,
      source: 'flask',
      level: 2,
      ingredient: 'minecraft:fermented_spider_eye',
    },
    { effect_name: 'Mending Light', behaviour: 'heal', source: 'none', stat_1: 'none' },
    {
      effect_name: 'Star Glow',
      category: 'neutral',
      behaviour: 'particles',
      particle: 'minecraft:electric_spark',
      stat_1: 'minecraft:scale',
      stat_1_amount: 25,
      stat_2: 'minecraft:gravity',
      stat_2_amount: -30,
      source: 'drink',
      ingredient: 'minecraft:amethyst_shard',
    },
    { effect_name: 'Arcane Pulse', behaviour: 'function', faster_per_level: false },
    // ADR 0063 D10: a brewed potion, and one that is not brewed.
    {
      effect_name: 'Moon Dust',
      source: 'potion',
      brew_ingredient: 'minecraft:echo_shard',
      level: 3,
    },
    { effect_name: 'Still Water', source: 'potion', brew_ingredient: 'none' },
  ],
  // ADR 0063 D10: a vanilla effect, no versions, other bases and bottles.
  potion: [
    {
      potion_name: 'Quick Mining',
      effect: 'minecraft:haste',
      seconds: 60,
      level: 2,
      base: 'minecraft:thick',
      ingredient: 'minecraft:honeycomb',
      longer: false,
    },
    {
      potion_name: 'Bounce',
      stat_1: 'minecraft:gravity',
      stat_1_amount: -40,
      base: 'minecraft:water',
      stronger: false,
      splash: false,
    },
    { potion_name: 'Plain Brew', stat_1: 'none', ingredient: 'none', lingering: false },
  ],
  // ADR 0064 D6: every animal, in a biome and everywhere.
  'mob-skin': [
    { skin_name: 'Snow Coat', animal: 'wolf', where: 'everywhere', colour: '#d6e2ee' },
    { skin_name: 'Tabby Night', animal: 'cat', biome: 'minecraft:swamp' },
    { skin_name: 'Blossom', animal: 'pig', biome: 'minecraft:cherry_grove' },
    { skin_name: 'Spotted', animal: 'cow', where: 'everywhere' },
    { skin_name: 'Golden Hen', animal: 'chicken', biome: '#minecraft:is_savanna' },
    { skin_name: 'Bog Hopper', animal: 'frog', biome: 'minecraft:mangrove_swamp' },
  ],
  // ADR 0064 D6: another call, no recipe, no goat drops, and a sound file of its own.
  // ADR 0069 D1: other members, set and wood types, a tinted leaf, every tree shape, pictures.
  'wood-set': [
    {
      wood_name: 'Dark Elm',
      set_type: 'cherry',
      wood_type: 'cherry',
      leaf_tint: 'foliage',
      tree_shape: 'fancy',
      biomes: '#minecraft:is_taiga',
      picture_planks: pngDataUrl(16, 16),
      picture_leaves: pngDataUrl(32, 32),
      picture_bark: pngDataUrl(16, 32),
    },
    { wood_name: 'Fir', tree_shape: 'forking', grows: false },
    { wood_name: 'Blossom', tree_shape: 'cherry', set_type: 'bamboo' },
    { wood_name: 'Old Oak', tree_shape: 'dark_oak', biomes: '#minecraft:is_overworld' },
    {
      wood_name: 'Driftwood',
      members: ['planks', 'stairs', 'slab', 'door', 'sapling', 'leaves'],
    },
    // ADR 0105 D2 (B518): door sounds of another family, and a sound file of its own.
    { wood_name: 'Iron Bark', door_sounds: 'iron' },
    { wood_name: 'Echo Wood', door_sound_file: songDataUrl(), members: ['planks', 'trapdoor'] },
    { members: ['log', 'leaves', 'sapling', 'stripped_log', 'wood'], grows: true },
    // ADR 0101 D2: no signs, or signs without hanging signs.
    { wood_name: 'Larch', signs: false, hanging_signs: false },
    { wood_name: 'Ash', hanging_signs: false, wood_type: 'birch' },
    // ADR 0110 (B539): boats, and boats asked without the planks (left out).
    { wood_name: 'Maple', boats: true },
    { wood_name: 'Reed Wood', boats: true, members: ['planks'], signs: false },
    { wood_name: 'No Plank', boats: true, members: ['log', 'leaves'], hanging_signs: false },
  ],
  'stone-set': [
    {
      stone_name: 'Marble',
      colour: '#d6e2ee',
      tool_tier: 'iron',
      ingredient: 'minecraft:quartz_block',
      members: [
        'block',
        'stairs',
        'slab',
        'wall',
        'button',
        'pressure_plate',
        'polished',
        'bricks',
        'pillar',
      ],
      picture_stone: pngDataUrl(16, 16),
    },
    { stone_name: 'Basalt Rock', members: ['polished', 'stairs', 'wall'], tool_tier: 'any' },
    { members: ['stairs', 'pillar', 'button'] },
    // ADR 0101 D2: a copper-like set that ages, every member, a picked picture.
    {
      stone_name: 'Old Brick',
      ages: true,
      aged_colour: '#507040',
      members: ['block', 'stairs', 'slab', 'wall', 'polished', 'bricks', 'pillar', 'button'],
      picture_bricks: pngDataUrl(16, 16),
    },
  ],
  // ADR 0069 D1: seeds or the produce, every stage choice, wild patches, pictures.
  crop: [
    {
      crop_name: 'Blue Berry',
      colour: '#2454c4',
      stages: 'eight',
      seeds_name: 'Berry Pips',
      harvest_max: 4,
      seeds_compost: 'none',
      villagers: false,
      wild: true,
      wild_biomes: '#minecraft:is_taiga',
      wild_rarity: 8,
      picture_stage0: pngDataUrl(16, 16),
      picture_stage7: pngDataUrl(16, 32),
      picture_seeds: pngDataUrl(16, 16),
    },
    {
      crop_name: 'Radish',
      produce: 'produce',
      stages: 'short',
      nutrition: 2,
      saturation: 0.3,
      produce_compost: '85%',
      wild: true,
      picture_produce: pngDataUrl(16, 16),
    },
    { crop_name: 'Corn', seeds_name: 'Corn' },
    // ADR 0101 D2: what it grows on, and the bush with berries.
    { crop_name: 'Soul Root', soil: 'soul_sand', villagers: false },
    { crop_name: 'Dune Melon', soil: 'sand', wild: true },
    {
      crop_name: 'Blue Berry',
      plant: 'berry_bush',
      harvest_max: 4,
      wild: true,
      produce_compost: 'none',
      picture_stage1: pngDataUrl(16, 16),
    },
  ],
  // ADR 0101 D2: the vanilla parity flows of batch 1.
  'copper-set': [
    { metal_name: 'Bronze', colour: '#b07838', members: ['block', 'cut', 'stairs'], waxed: false },
    { metal_name: 'Zinc', ingot: false, members: ['slab', 'door', 'trapdoor', 'bars'] },
    // ADR 0104 D1 (B518): the six more types that age and the chest, with and without the block.
    {
      metal_name: 'Pewter',
      members: ['block', 'rod', 'button', 'pressure_plate', 'fence', 'fence_gate', 'wall', 'chest'],
    },
    { metal_name: 'Nickel', members: ['rod', 'chest', 'wall'], waxed: false, ingot: false },
  ],
  // ADR 0103 D1, D2 (B518): every kind of cave and desert plant, heights, uses, pot plants.
  'cave-plants': [
    { plant_name: 'Dusk Vine', kind: 'weeping', colour: '#8a2a3a' },
    { plant_name: 'Sky Vine', kind: 'twisting', colour: '#2a8a8a' },
    { plant_name: 'Sea Lace', kind: 'kelp' },
    { plant_name: 'Lamp Moss', kind: 'lichen', light: 12 },
    { plant_name: 'Dim Berry Vine', berry_colour: '#c41c34', light: 3 },
  ],
  'desert-plants': [
    { plant_name: 'Sand Spike', kind: 'cactus', height: 'shorter', uses: false },
    { plant_name: 'River Cane', kind: 'cane', height: 'taller' },
    { plant_name: 'Tall Reed', kind: 'bamboo', height: 'taller' },
    { plant_name: 'Low Reed', kind: 'bamboo', height: 'shorter', uses: false },
    { plant_name: 'Tip Leaf', kind: 'dripleaf', colour: '#4c8a2c' },
  ],
  'flower-pot': [
    {
      pot_name: 'Copper Pot',
      plants: ['minecraft:red_mushroom', 'minecraft:brown_mushroom', 'minecraft:dead_bush'],
      ingredient: 'minecraft:copper_ingot',
      colour: '#b07838',
    },
    { pot_name: 'Window Box', plants: ['minecraft:lily_of_the_valley'], ingredient: 'none' },
  ],
  lights: [
    {
      light_name: 'Soul',
      flame_colour: '#60c8e0',
      particle: 'minecraft:soul_fire_flame',
      ingredient: 'minecraft:blaze_powder',
      members: ['lantern', 'candle'],
    },
    { light_name: 'Crystal', picture: pngDataUrl(16, 16), ingredient: 'none' },
  ],
  bed: [
    { bed_name: 'Camp', kind: 'sleeping_bag', colour: 'green' },
    { bed_name: 'Royal', colour: 'purple', recipe: false },
  ],
  cake: [
    { cake_name: 'Apple Pie', style: 'pie', flavour: 'minecraft:apple', nutrition: 4 },
    { cake_name: 'Choc Cake', flavour: 'minecraft:cocoa_beans', saturation: 0.4, recipe: false },
  ],
  backpack: [
    { bag_name: 'Satchel', rows: 1, open: 'sneak_use', dye_recipe: true, dye: 'blue' },
    { bag_name: 'Big Pack', rows: 6, recipe: false },
  ],
  'custom-command': [
    { command_name: 'zoom', action: 'effect', effect: 'minecraft:speed', seconds: 60 },
    { command_name: 'snack', action: 'item', item: 'minecraft:cookie', count: 8, who: 'operators' },
    { command_name: 'hop', action: 'launch', message: '' },
    // ADR 0111 D5 (B539): its own game rule, for every action.
    { command_name: 'mend', own_rule: true },
    { command_name: 'dash', own_rule: true, action: 'effect', who: 'operators' },
    { command_name: 'loaf', own_rule: true, action: 'item', count: 3, message: '' },
    { command_name: 'jump', own_rule: true, action: 'launch' },
  ],
  'creative-tab': [
    { tab_name: 'Gems', icon: 'minecraft:emerald', order: 'by_name' },
    { tab_name: 'Empty Tab', first_block: false },
    // ADR 0111 D7 (B539): a hand order, with and without the first block.
    {
      tab_name: 'Hand Tab',
      order: 'by_hand',
      extra_items: ['minecraft:lantern', 'minecraft:torch'],
    },
    { tab_name: 'Bare Hand Tab', order: 'by_hand', first_block: false, icon: 'minecraft:bricks' },
  ],
  // ADR 0101 D2 (batch 2, B481): every look, ware slot, level and restock answer of the
  // Wandering merchant; every vanilla job and none for the Village job; every behaviour, look,
  // picture, flow, effect and lake place of the Fluid.
  'wandering-merchant': [
    {
      merchant_name: 'Gem Pedlar',
      preset: 'quadruped',
      ware_1: 'diamond',
      ware_1_count: 1,
      ware_1_emeralds: 12,
      ware_2: '',
      ware_3: 'minecraft:amethyst_shard',
      vanilla_wares: false,
      restock: 'never',
      spawn_biomes: 'nowhere',
      picture: pngDataUrl(64, 64),
    },
    { merchant_name: 'Sky Trader', preset: 'bird', ware_3: 'minecraft:feather' },
    { merchant_name: 'Cube Seller', preset: 'cube_creature', spawn_biomes: 'badlands' },
    // ADR 0107 D1 to D3, ADR 0109 D4 (B539): reputation with and without a gift, no demand,
    // restocking at a work site, bartering.
    {
      merchant_name: 'Fair Seller',
      remembers: true,
      gift: 'poppy',
      demand: false,
      restock: 'work_site',
      work_site: 'minecraft:lectern',
      barters: true,
    },
    { merchant_name: 'Plain Seller', remembers: true, gift: '', restock: 'work_site' },
  ],
  'village-job': [
    {
      job_name: 'Glass Blower',
      colour: '#2454c4',
      buys: 'sand',
      sells: 'minecraft:glass_bottle',
      trades_like: 'cleric',
      recipe: false,
    },
    { job_name: 'Beekeeper', buys: 'minecraft:honeycomb', trades_like: 'farmer' },
    { job_name: 'Scribe', trades_like: 'librarian' },
    { job_name: 'Map Seller', trades_like: 'cartographer' },
  ],
  fluid: [
    {
      fluid_name: 'Molten Copper',
      behaves_like: 'lava',
      colour: '#de9420',
      light: 12,
      speed: 'slow',
      spread: 'far',
      sources: 'yes',
      effect: 'minecraft:poison',
      lakes: true,
      lake_biomes: 'badlands',
      lake_rarity: 120,
    },
    {
      fluid_name: 'Dream Water',
      look: 'drawn',
      effect: 'minecraft:levitation',
      speed: 'quick',
      spread: 'near',
      lakes: true,
      lake_biomes: 'swamps',
    },
    { fluid_name: 'Ghost Mist', behaves_like: 'none', picture: pngDataUrl(16, 16), lakes: true },
    { fluid_name: 'Pond Water', sources: 'no', effect: 'minecraft:regeneration' },
    // ADR 0108 (B539): mixing, cauldrons and bottles on each behaviour.
    { fluid_name: 'Hot Tar', behaves_like: 'lava', mixes_into: 'obsidian', cauldron: true },
    {
      fluid_name: 'Berry Tea',
      mixes_into: 'stone',
      cauldron: true,
      effect: 'minecraft:speed',
    },
    { fluid_name: 'Fog Juice', behaves_like: 'none', mixes_into: 'mud', cauldron: true },
    { fluid_name: 'Lava Slurry', behaves_like: 'lava', mixes_into: 'basalt' },
  ],
  // The Villager look and Game rule flows (ADR 0112 D2, B539).
  'villager-look': [
    { look_name: 'Moss Folk', place: 'dark_forest', colour: '#2a6a3a', sash: false },
    { look_name: 'Desert Rose', place: 'badlands', trim_colour: '#c41c34' },
    { look_name: 'Spore Folk', place: 'mushroom' },
  ],
  'game-rule': [
    { rule_name: 'Bonus Hearts', kind: 'number', number_default: 5, number_max: 20, counts: true },
    { rule_name: 'Quiet Start', starts_on: false, greets: false, category: 'misc' },
    { rule_name: 'Odd Range', kind: 'number', number_min: 8, number_max: 2, number_default: 99 },
    { rule_name: 'Count Me', counts: true, greeting: '', description: '' },
  ],
  // The game types (ADR 0132; B733): another name, every team count and every floor size.
  lifesteal: [{ game_name: 'Last Heart' }],
  manhunt: [{ game_name: 'The Chase' }],
  'bed-wars': [
    { game_name: 'Island Beds', teams: '2' },
    { game_name: 'Three Beds', teams: '3' },
  ],
  spleef: [
    { game_name: 'Tiny Spleef', size: 'small' },
    { game_name: 'Wide Spleef', size: 'large' },
  ],
  // Batch 2's Sky battles, Survival games and UHC (B746): another name and every size.
  'sky-battles': [
    { game_name: 'Four Isles', size: 'small' },
    { game_name: 'Twelve Isles', size: 'large' },
  ],
  'survival-games': [
    { game_name: 'Mid Ring', size: 'medium' },
    { game_name: 'Wide Ring', size: 'large' },
  ],
  uhc: [{ game_name: 'Golden Hour' }],
  // Batch 2's Hide and seek and Build battle (B748): another name each.
  'hide-and-seek': [{ game_name: 'Hedge Maze' }],
  'build-battle': [{ game_name: 'Big Builds' }],
  // Batch 2's TNT run, Parkour and Murder mystery (B747): another name and every choice.
  'tnt-run': [{ game_name: 'Two Floors', floors: 'two' }],
  parkour: [{ game_name: 'Free Run', way: 'free' }],
  'murder-mystery': [{ game_name: 'Night Manor' }],
  // Batch 3's Prison (B888): another name, with MSM's mod for /sell, /rankup and the money HUD.
  prison: [{ game_name: 'Rock Bottom', use_mod: true }],
  // Batch 3's Capture the flag and King of the hill (B884): another name and every team count.
  'capture-the-flag': [
    { game_name: 'Three Banners', teams: '3' },
    { game_name: 'Four Banners', teams: '4' },
  ],
  'king-of-the-hill': [{ game_name: 'Summit' }],
  // Batch 3's Duels (B885): another name.
  duels: [{ game_name: 'Sand Pit' }],
  // The game flows (ADR 0117 D2; B557): every island, the generator, no extras, other phases,
  // the End-like islands, every outcome alone, the welcome screen, four teams, a count down.
  skyblock: [
    { game_name: 'Tiny Sky', island: 'tiny', chest: ['bread'], mobs: false, nether: 'void' },
    { island: 'round', generator: true, generator_makes: 'obsidian', goals: false },
    { island: 'own', trades: false, recipes: false, chest: [] },
  ],
  'one-block': [
    { game_name: 'Deep One', phases: ['deep_dark', 'end'], breaks: 10, chests: false },
    { world: 'vanilla', mobs: false, loop: false, phases: ['ocean'] },
  ],
  'sky-islands': [
    { islands: 'end', biome: 'minecraft:desert' },
    { biome: 'minecraft:mushroom_fields', start_island: false },
  ],
  'lucky-block': [
    { loot: 'never', mob: 'never', explosion: 'never', building: 'never', effect: 'never' },
    { loot: 'never', mob: 'often', mob_kind: 'minecraft:pig', explosion: 'often', mark: 'star' },
    { building: 'often', effect: 'often', effect_kind: 'minecraft:levitation', colour: '#204080' },
  ],
  'adventure-map': [
    { world: 'flat', welcome: 'dialog', checkpoints: 5, game_rules: [] },
    { welcome: 'none', checkpoints: 0, goals: false, start_as: 'survival' },
    { checkpoints: 0, goals: true, welcome_text: '' },
  ],
  'arena-game': [
    { teams: '4', size: 'large', kit: 'bow', rebuild: false, floor: 'minecraft:quartz_block' },
    { teams: '3', size: 'small', kit: 'none', minutes: 1, win_score: 1 },
  ],
  race: [
    { count: 'down', limit: 30, checkpoints: 0 },
    { checkpoints: 5, best: false },
  ],
  goals: [
    { goals: ['reach_sky'], icon: 'timer', icon_colour: '#204080', background: 'end' },
    { tab_name: 'Hunter', goals: ['defeat_zombie', 'defeat_creeper'], icon: 'minecraft:compass' },
  ],
  // ADR 0069 D1: vanilla logs and leaves, every tree shape, a tinted leaf, pictures.
  tree: [
    {
      tree_name: 'Ghost Oak',
      log: 'minecraft:pale_oak_log',
      leaves: 'new',
      leaf_tint: 'foliage',
      tree_shape: 'dark_oak',
      biomes: '#minecraft:is_taiga',
      picture_leaves: pngDataUrl(16, 16),
    },
    {
      tree_name: 'Old Cherry',
      log: 'new',
      leaves: 'minecraft:cherry_leaves',
      tree_shape: 'cherry',
    },
    { tree_name: 'Thorn', tree_shape: 'forking', grows: false, picture_bark: pngDataUrl(16, 16) },
    {
      tree_name: 'Spruce Twin',
      log: 'minecraft:spruce_log',
      leaves: 'minecraft:spruce_leaves',
      tree_shape: 'fancy',
    },
  ],
  // ADR 0076 D2: every size and look, keep contents, the recipe choices, pictures.
  'storage-crate': [
    {
      crate_name: 'Rock Bin',
      size: 'large',
      look: 'stone',
      ingredient: 'minecraft:iron_ingot',
      picture_front: pngDataUrl(16, 16),
      picture_front_open: pngDataUrl(16, 16),
    },
    { crate_name: 'Treasure Box', keep_contents: true, ingredient: 'none' },
    { crate_name: 'Pouch Crate', size: 'small', keep_contents: true, colour: '#28a060' },
    // ADR 0104 D4, D5 (B518): a double chest, a player's own store, and both chosen at once.
    { crate_name: 'Twin Bin', double: true, size: 'large', keep_contents: true },
    { crate_name: 'Own Box', per_player: true, ingredient: 'minecraft:ender_pearl' },
    { crate_name: 'Both Box', per_player: true, double: true, look: 'stone' },
    // ADR 0142 D2 (B1012): its own screen, at every size and with a player's own store.
    { crate_name: 'Tiny Locker', size: 'small', own_screen: true },
    { crate_name: 'Big Locker', size: 'large', own_screen: true, per_player: true },
  ],
  // ADR 0076 D2: every power, speeds, vanilla recipe types with and without its own, pictures.
  machine: [
    {
      machine_name: 'Ore Mill',
      power: 'redstone',
      speed: 2,
      vanilla_types: ['minecraft:smelting', 'minecraft:blasting'],
      recipe_1: 'iron_ingot',
      recipe_2: 'gold_ingot',
      recipe_3: 'copper_ingot',
      ingredient: 'minecraft:stone_bricks',
      picture_front: pngDataUrl(16, 16),
      picture_front_lit: pngDataUrl(16, 16),
      picture_side: pngDataUrl(16, 16),
      picture_top: pngDataUrl(16, 16),
    },
    {
      machine_name: 'Kitchen',
      power: 'always',
      speed: 0.5,
      vanilla_types: ['minecraft:smoking', 'minecraft:campfire_cooking'],
      recipe_1: 'none',
      recipe_2: 'none',
      recipe_3: 'none',
      ingredient: 'none',
    },
    { machine_name: 'Spinner', recipe_1: 'string', recipe_2: 'string', recipe_3: 'sugar' },
    // ADR 0142 D2 (B1012): its own screen, burning fuel and on redstone.
    { machine_name: 'Press', own_screen: true },
    { machine_name: 'Signal Press', own_screen: true, power: 'redstone' },
  ],
  'goat-horn': [
    {
      horn_name: 'Thunder',
      call: 'minecraft:item.goat_horn.sound.0',
      seconds: 3.5,
      range: 64,
      ingredient: 'none',
      goats_drop: false,
    },
    { horn_name: 'Own Call', sound_file: songDataUrl(), ingredient: 'minecraft:note_block' },
  ],
  // ADR 0056 D8: every style, weight and hit.
  throwable: [
    {
      throwable_name: 'Snow Ball',
      style: 'ball',
      damage: 0,
      gravity: 'floaty',
      on_hit: 'effect',
      hit_effect: 'minecraft:slowness',
      ingredient: 'minecraft:packed_ice',
    },
    {
      throwable_name: 'Sky Boomerang',
      style: 'boomerang',
      stack_size: 1,
      hold_to_throw: true,
      on_hit: 'knock_up',
      ingredient: 'minecraft:feather',
    },
    { throwable_name: 'Ember Bomb', style: 'bomb', gravity: 'heavy', speed: 1 },
    {
      throwable_name: 'Web Knife',
      style: 'knife',
      on_hit: 'place_block',
      hit_block: 'minecraft:cobweb',
    },
    { throwable_name: 'Spark Star', style: 'ball', on_hit: 'burst', burst_damage: 0 },
  ],
  'vehicle-car': [
    { car_name: 'Desert Buggy', colour: '#d8a040', seats: 4, needs_fuel: true, fuel: 'blaze_rod' },
    { car_name: 'Go Kart', seats: 1, horn: false, boot: false, paints: true, speed: 30 },
  ],
  'vehicle-tank': [
    { tank_name: 'Iron Crawler', seats: 2, needs_shells: true, needs_fuel: true },
    { tank_name: 'Scout Tank', cannon: false, speed: 12, recipe: false },
  ],
  'vehicle-plane': [
    { plane_name: 'Sky Hopper', seats: 1, needs_fuel: false, speed: 50 },
    { plane_name: 'Glider', fuel: 'dried_kelp_block', paints: true },
  ],
  'vehicle-boat': [
    { boat_name: 'Party Raft', seats: 4, sound: 'paddle', horn: false },
    { boat_name: 'River Boat', seats: 3, needs_fuel: true, fuel: 'coal', speed: 20 },
  ],
  'scripted-item': [
    { item_name: 'Storm Rod', behaviour: 'lightning', lightning_distance: 16 },
    { item_name: 'Cloud Feather', behaviour: 'launch', launch_height: 12, cooldown_seconds: 5 },
  ],
};

/** A PNG `data:` URL of a grey picture, as the wizard passes an image parameter's value. */
function pngDataUrl(width: number, height: number): string {
  const bytes = encodePng(new Uint8Array(width * height * 4).fill(160), width, height);
  return `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`;
}

/** Every behaviour of the Scripted behaviour flow, so each generated script is type-checked. */
const SCRIPTED_BEHAVIOURS = ['heal', 'launch', 'lightning', 'effect'];

/**
 * Every number at its minimum, every boolean flipped, every choice at its last entry and every
 * set at its first `min` choices (at least one); strings and colours keep their defaults.
 */
function minimumValues(starter: ProjectStarter): Record<string, Json> {
  const values: Record<string, Json> = {};
  for (const parameter of starter.parameters ?? []) {
    if (parameter.type === 'number') values[parameter.id] = parameter.min ?? parameter.default;
    if (parameter.type === 'boolean') values[parameter.id] = !parameter.default;
    if (parameter.type === 'choice') {
      values[parameter.id] = parameter.choices.at(-1)?.value ?? parameter.default;
    }
    if (parameter.type === 'set') {
      values[parameter.id] = parameter.choices
        .slice(0, Math.max(parameter.min ?? 0, 1))
        .map((choice) => choice.value);
    }
  }
  return values;
}

function kindRegistry(): ElementKindRegistry {
  const registry = new ElementKindRegistry();
  for (const plugin of PLUGINS) registerPlugin(registry, plugin);
  return registry;
}

const registry = kindRegistry();

// Building projects as the app's session does -----------------------------------------------

interface BuiltProject {
  fs: MemoryFileSystem;
  project: Project;
}

/**
 * Builds a new project from bundles the way `ProjectSession.newProject` does: the default
 * target, the plugins that contribute kinds, a namespace, the bundles' elements (plus a
 * default `pack` element when none is given) and their assets, then saves it.
 */
async function buildProject(
  name: string,
  namespace: string,
  bundles: readonly ContentBundle[],
): Promise<BuiltProject> {
  const project = createEmptyProject(name, {
    targets: [DEFAULT_TARGET],
    plugins: PLUGINS.filter((plugin) => (plugin.contributes.elementKinds ?? []).length > 0).map(
      (plugin) => plugin.id,
    ),
  });
  project.namespaces.push({ name: namespace, elements: [], assets: [] });
  const entries = bundles.flatMap((bundle) => bundle.elements);
  if (!entries.some((entry) => entry.kind === PACK_KIND)) {
    const data = structuredClone(registry.get(PACK_KIND)?.defaultData ?? {}) as Json;
    entries.unshift({ id: `${namespace}:pack`, kind: PACK_KIND, data });
  }
  const fs = createMemoryFileSystem();
  const seen = new Set<string>();
  for (const entry of entries) {
    expect(registry.get(entry.kind), `${entry.id} kind ${entry.kind}`).toBeDefined();
    expect(seen.has(entry.id), `duplicate element ${entry.id}`).toBe(false);
    seen.add(entry.id);
    const element = createElement({
      id: entry.id,
      kind: entry.kind,
      data: structuredClone(entry.data),
      now: () => NOW,
      ...(entry.notes === undefined ? {} : { notes: entry.notes }),
      ...(entry.tags === undefined ? {} : { tags: entry.tags }),
    });
    const ns = entry.id.slice(0, entry.id.indexOf(':'));
    let target = project.namespaces.find((candidate) => candidate.name === ns);
    if (target === undefined) {
      target = { name: ns, elements: [], assets: [] };
      project.namespaces.push(target);
    }
    target.elements.push(element);
  }
  const assetPaths = new Set<string>();
  for (const bundle of bundles) {
    for (const asset of bundle.assets) {
      const key = `${asset.namespace}/${asset.path}`;
      expect(assetPaths.has(key), `duplicate asset ${key}`).toBe(false);
      assetPaths.add(key);
      const file = `assets/${key}`;
      await fs.mkdirp(file.slice(0, file.lastIndexOf('/')));
      await fs.writeFile(file, asset.bytes);
      let target = project.namespaces.find((candidate) => candidate.name === asset.namespace);
      if (target === undefined) {
        target = { name: asset.namespace, elements: [], assets: [] };
        project.namespaces.push(target);
      }
      target.assets.push({ path: asset.path, mediaType: mediaTypeForPath(asset.path) });
    }
  }
  project.namespaces.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  await saveProject(fs, project, registry);
  return { fs, project };
}

/** Saves and reloads a built project, expecting zero load problems. */
async function reload(fs: ProjectFileSystem): Promise<Project> {
  const { project, problems } = await loadProject(fs, registry);
  expect(problems).toEqual([]);
  return project;
}

/**
 * `project` moved to `target` as the app's Upgrade project target does it (ADR 0037 D4): the
 * target's `migrateFrom` report, expected to have no problems, with every `update` change's
 * data and every `remove` applied and the targets set to `[target.id]`. A project already on
 * `target` comes back unchanged.
 */
function upgraded(project: Project, target: Target): Project {
  const current = project.targets[0];
  if (current === undefined || current === target.id) return project;
  const previous = targetById(current)?.target;
  if (previous === undefined) throw new Error(`No built-in target ${current}`);
  // A target's `migrateFrom` reads only a move up from its own `previous` (ADR 0136 D2); since
  // the oldest current target's previous is an older target (ADR 0158, B1381), a move down
  // between two current targets changes nothing here, as before.
  const report = (target.previous === previous.id
    ? target.migrateFrom?.(previous, project)
    : undefined) ?? { changes: [], problems: [] };
  expect(report.problems, `${project.name}: ${current} to ${target.id}`).toEqual([]);
  const next = structuredClone(project);
  next.targets = [target.id];
  for (const change of report.changes) {
    for (const namespace of next.namespaces) {
      const index = namespace.elements.findIndex((element) => element.id === change.elementId);
      if (index < 0) continue;
      if (change.kind === 'remove') namespace.elements.splice(index, 1);
      else if (change.data !== undefined) {
        const element = namespace.elements[index];
        if (element !== undefined) element.data = structuredClone(change.data);
      }
    }
  }
  return next;
}

// Registry ids, as the app's schema context derives them --------------------------------------

const DATA_REGISTRY_KINDS = new Set([
  'advancement',
  'banner_pattern',
  'chat_type',
  'damage_type',
  'dialog',
  'dimension',
  'dimension_type',
  'enchantment',
  'function',
  'item_modifier',
  'jukebox_song',
  'loot_table',
  'painting_variant',
  'predicate',
  'recipe',
  'trim_material',
  'trim_pattern',
]);

/** The game always defines these function tags; mcmeta does not list them. */
const SEEDED = { 'tag/function': ['load', 'tick'] };

function between(path: string, prefix: string, suffix: string): string | undefined {
  if (!path.startsWith(prefix) || !path.endsWith(suffix)) return undefined;
  const middle = path.slice(prefix.length, path.length - suffix.length);
  return middle === '' ? undefined : middle;
}

/** Resource pack kinds whose element ids are not data registry ids (as in the app). */
const NON_DATA_KINDS = new Set([
  'minecraft:block_definition',
  'minecraft:item_definition',
  'minecraft:lang',
  'minecraft:model',
  'minecraft:pack_mcmeta',
  'minecraft:sounds',
]);

/**
 * A copy of the app's `projectRegistryIds` (the app cannot be imported here): a registered
 * kind's ids go to `ElementKind.registry`, else to the kind id without `minecraft:`; a kind
 * of another namespace counts only with a plain registry name (no `:`). An element in the
 * `block` registry also registers its block item (any `item` but `false`) under
 * `blockItemIdOf` (`item.id` when set, else the block's id; ADR 0068 D2), so that id goes to
 * `item` too. An element in the `entity_type` registry with a spawn egg
 * (any `spawn_egg` but `false`) registers the item `<id>_spawn_egg`, and an egg with a
 * texture also gets the generated item model `<ns>:item/<path>_spawn_egg` (as lowering
 * writes it). A machine block (`msm:machine` on a type that takes it) also registers its id as
 * a `recipe_type` and a `recipe_serializer` (ADR 0075 D2). An `msm:potion` with `long` or `strong` also registers `<ns>:long_<path>` and
 * `<ns>:strong_<path>` (ADR 0063 D9). An `msm:vehicle` registers its item under its own id
 * (ADR 0090 D2). `msm:script` has no registry, so script ids register
 * nothing.
 */
/** Whether `msm:block` data makes a machine (the app's `isMachineBlock`). */
function isMachine(data: Json): boolean {
  try {
    return blockStateFlag(blockTypeOf(data), data) === 'lit';
  } catch {
    return false;
  }
}

/**
 * Each game id a main lobby lists and the first main lobby that lists it, as the main lobby's
 * expander (`listedGames` in `@msm/plugin-games`) reads the saved project (B903).
 */
function heldGames(project: Project): Map<string, string> {
  const held = new Map<string, string>();
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== 'msm:main_lobby') continue;
      const games = (element.data as { games?: unknown } | null)?.games;
      if (!Array.isArray(games)) continue;
      for (const entry of games) {
        const game = (entry as { game?: unknown } | null)?.game;
        if (typeof game === 'string' && !held.has(game)) held.set(game, element.id);
      }
    }
  }
  return held;
}

/** A game a main lobby lists with its `behind` written, as the expander writes it (B903). */
function asHeld(element: Element, held: ReadonlyMap<string, string>): Element {
  const lobby = held.get(element.id);
  if (element.kind !== 'msm:game' || lobby === undefined) return element;
  if (typeof element.data !== 'object' || element.data === null || Array.isArray(element.data))
    return element;
  return { ...element, data: { ...element.data, behind: lobby } };
}

function projectRegistryIds(
  project: Project,
  target: TargetFacts = DEFAULT_BUNDLE.target,
): Record<string, string[]> {
  const ids: Record<string, string[]> = { model: [], sound: [], sound_event: [], texture: [] };
  const add = (name: string, id: string): void => {
    const list = ids[name] ?? [];
    list.push(id);
    ids[name] = list;
  };
  // A fluid's liquid block, bucket and flowing fluid, a profession's point of interest type
  // (ADR 0098 D2, ADR 0099 D1), as the app's registry view adds them (B478).
  const batch2 = fluidProfessionIdsOf(
    project.namespaces.flatMap((namespace) => namespace.elements),
    target.blocks?.fluidModel === 'two_fluids',
  );
  for (const [registry, list] of Object.entries(batch2)) {
    for (const id of list) add(registry, id);
  }
  const held = heldGames(project);
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      const kind = registry.get(element.kind);
      const name = kind?.registry ?? element.kind.replace(/^minecraft:/, '');
      // The ids the games lowering writes (B551b): functions, function tags, predicates, the
      // world type and sky biome, and the objective, team, entity tag and boss bar names the
      // mcfunction checker takes (`GAMES_CHECKER_CATEGORIES`). A game a main lobby lists is
      // held (its `choose` and `release`, its own round objective), as the main lobby's
      // expander makes it on the lowered copy (B903).
      for (const [category, list] of Object.entries(gamesGeneratedIds(asHeld(element, held)))) {
        for (const id of list) add(category, id);
      }
      // A world design's own worldgen ids, as the app's registry view reads them from its
      // lowering's paths (B924).
      if (element.kind === 'msm:world_design') {
        for (const file of lowerWorldDesign(element, target)) {
          const match =
            /^data\/([a-z0-9_.-]+)\/(worldgen\/[a-z0-9_]+|dimension_type)\/(.+)\.json$/.exec(
              file.path,
            );
          if (match !== null) add(match[2] as string, `${match[1]}:${match[3]}`);
        }
      }
      if (name.includes(':')) continue;
      if (name === 'block' && typeof element.data === 'object' && element.data !== null) {
        // The block item's own id: `item.id` (seeds planting a crop), else the block's id.
        const itemId = blockItemIdOf(element.id, element.data);
        if (itemId !== undefined) add('item', itemId);
        // The models lowering generates for the block (ADR 0067 D7), flat item models included.
        for (const id of blockGeneratedModelIds(element.id, element.data as Json)) add('model', id);
        // The companion blocks of torches, signs and stems (ADR 0094 D3).
        for (const id of blockGeneratedBlockIds(element.id, element.data as Json)) add('block', id);
        // A machine registers a recipe type and serialiser with its own id (ADR 0075 D2).
        if (element.kind === 'msm:block' && isMachine(element.data as Json)) {
          add('recipe_type', element.id);
          add('recipe_serializer', element.id);
        }
      }
      if (name === 'item' && typeof element.data === 'object' && element.data !== null) {
        // The models a bundle's `bundle_textures` generate (ADR 0095 D4; B451).
        const pictures = (element.data as { bundle_textures?: unknown }).bundle_textures;
        if (typeof pictures === 'object' && pictures !== null) {
          const colon = element.id.indexOf(':');
          const models = bundleModelIds(element.id.slice(0, colon), element.id.slice(colon + 1));
          for (const slot of Object.keys(pictures) as (keyof typeof models)[]) {
            if (models[slot] !== undefined) add('model', models[slot]);
          }
        }
      }
      // The companions lowering writes for batch 2 of vanilla parity 3 (B539), as the app's
      // registry view adds them (B538): a bucketable mob's bucket item and its flat model
      // (ADR 0109 D1), a boat's entity type and its chest boat with its item model (ADR 0110),
      // and a fluid's cauldron with its models and its bottle with its model (ADR 0108).
      if (element.kind === 'msm:entity' && typeof element.data === 'object') {
        const components = (element.data as { components?: Record<string, unknown> } | null)
          ?.components;
        if (components?.['msm:bucketable'] !== undefined) {
          const bucket = bucketItemId(element.id);
          add('item', bucket);
          add('model', bucket.replace(':', ':item/'));
        }
      }
      if (element.kind === 'msm:item') {
        const chests = boatCompanionIds(element.id, element.data as Json);
        const components = (element.data as { components?: Record<string, unknown> } | null)
          ?.components;
        if (components?.['msm:boat'] !== undefined) add('entity_type', element.id);
        for (const id of chests) {
          add('item', id);
          add('entity_type', id);
          add('model', id.replace(':', ':item/'));
        }
      }
      if (element.kind === 'msm:fluid') {
        const companions = fluidCompanionIds(element.id, element.data as Json);
        for (const id of companions.block ?? []) {
          add('block', id);
          for (const suffix of ['', '_level1', '_level2', '_full']) {
            add('model', `${id.replace(':', ':block/')}${suffix}`);
          }
        }
        for (const id of companions.item ?? []) {
          add('item', id);
          add('model', id.replace(':', ':item/'));
        }
      }
      if (name === 'entity_type' && typeof element.data === 'object' && element.data !== null) {
        const egg = (element.data as { spawn_egg?: unknown }).spawn_egg;
        if (egg !== undefined && egg !== false) {
          add('item', `${element.id}_spawn_egg`);
          const texture = (egg as { texture?: unknown }).texture;
          if (typeof texture === 'string' && texture !== '') {
            const path = element.id.slice(element.id.indexOf(':') + 1);
            add('model', `${namespace.name}:item/${path}_spawn_egg`);
          }
        }
      }
      // A vehicle registers its item under its own id, as the app's registry view does (B415).
      if (element.kind === 'msm:vehicle') add('item', element.id);
      // A fluid's lowering writes the liquid block's model and the bucket's flat item model
      // (ADR 0099 D1; B477), which its block state and item model definition name.
      if (element.kind === 'msm:fluid') {
        const path = element.id.slice(element.id.indexOf(':') + 1);
        add('model', `${namespace.name}:block/${path}`);
        add('model', `${namespace.name}:item/${path}_bucket`);
      }
      if (
        name === 'potion' &&
        typeof element.data === 'object' &&
        element.data !== null &&
        !Array.isArray(element.data)
      ) {
        // An msm:potion also registers its longer and stronger versions (ADR 0063 D3, D9).
        const data = element.data as { long?: unknown; strong?: unknown };
        const path = element.id.slice(element.id.indexOf(':') + 1);
        if (typeof data.long === 'object' && data.long !== null) {
          add('potion', `${namespace.name}:long_${path}`);
        }
        if (typeof data.strong === 'object' && data.strong !== null) {
          add('potion', `${namespace.name}:strong_${path}`);
        }
      }
      if (name === 'model') add('model', element.id);
      // An item model definition, which a `minecraft:item_model` component names (B508), as
      // the app's registry view adds them.
      else if (element.kind === 'minecraft:item_definition') add('item_definition', element.id);
      else if (name === 'sounds' && typeof element.data === 'object' && element.data !== null) {
        for (const key of Object.keys(element.data)) {
          if (key !== '') add('sound_event', `${namespace.name}:${key}`);
        }
      } else if (
        DATA_REGISTRY_KINDS.has(name) ||
        name.startsWith('tag/') ||
        (kind !== undefined && !NON_DATA_KINDS.has(element.kind))
      ) {
        add(name, element.id);
      }
    }
    for (const asset of namespace.assets) {
      const texture = between(asset.path, 'textures/', '.png');
      if (texture !== undefined) add('texture', `${namespace.name}:${texture}`);
      const sound = between(asset.path, 'sounds/', '.ogg');
      if (sound !== undefined) add('sound', `${namespace.name}:${sound}`);
    }
  }
  for (const [registry, list] of Object.entries(ids)) ids[registry] = [...new Set(list)].sort();
  return ids;
}

/**
 * The ids the app's mcfunction checker declares (`mcfunctionProjectIds`): the data pack
 * registries, the seeded function tags and, under `objective`, the scoreboard objectives any
 * project function creates.
 */
function mcfunctionIds(project: Project, ids: Record<string, string[]>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [registry, list] of Object.entries(ids)) {
    // Structure templates too, as the app's data registry ids hold every registered data kind
    // (a games function places them with `place template`).
    if (
      DATA_REGISTRY_KINDS.has(registry) ||
      registry.startsWith('tag/') ||
      registry === 'structure'
    )
      out[registry] = list;
  }
  out['tag/function'] = [
    ...new Set([...(out['tag/function'] ?? []), 'minecraft:load', 'minecraft:tick']),
  ].sort();
  // The games kinds' objective, team, entity tag and boss bar names (B551b).
  for (const category of GAMES_CHECKER_CATEGORIES) {
    if (ids[category] !== undefined) out[category] = [...ids[category]];
  }
  const sources: string[] = [];
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      const lines = (element.data as { lines?: unknown }).lines;
      if (element.kind === 'minecraft:function' && Array.isArray(lines)) {
        sources.push(lines.filter((line) => typeof line === 'string').join('\n'));
      }
    }
  }
  const objective = [...new Set([...collectProjectObjectives(sources), ...(out.objective ?? [])])];
  if (objective.length > 0) out.objective = objective.sort();
  return out;
}

// Per-target context --------------------------------------------------------------------------

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

interface TargetContext {
  schemaIndex: SchemaIndex;
  vanilla: Record<string, string[]>;
  mcfunction: McfunctionService;
}

async function contextFor(bundle: TargetBundle): Promise<TargetContext> {
  const read = (key: Parameters<typeof readVendoredJson>[1]) =>
    readVendoredJson(bundle, key, nodeReadFile);
  const [symbols, registries, commands, blocks] = await Promise.all([
    read('vanillaMcdocSymbols'),
    read('mcmetaRegistries'),
    read('mcmetaCommands'),
    read('mcmetaBlocks'),
  ]);
  const vanilla = { ...(registries as Record<string, string[]>) };
  for (const [name, ids] of Object.entries(SEEDED)) {
    vanilla[name] = [...new Set([...(vanilla[name] ?? []), ...ids])];
  }
  return {
    schemaIndex: createSchemaIndex(parseVanillaMcdocSymbols(symbols), {
      mcVersion: bundle.target.mcVersion,
      ...renamedOf(bundle.target),
    }),
    vanilla,
    mcfunction: await createMcfunctionService(
      { commands, blocks, registries: registries as Record<string, string[]> },
      { mcVersion: bundle.target.mcVersion },
    ),
  };
}

/** Problems of every element, validated like the app's Problems panel does. */
function elementProblems(
  project: Project,
  schemaIndex: SchemaIndex,
  registries: RegistryIndex,
): string[] {
  const out: string[] = [];
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      const kind = registry.get(element.kind);
      if (kind === undefined) {
        out.push(`${element.id}: unknown kind ${element.kind}`);
        continue;
      }
      const hidden = kind.hiddenPaths ?? [];
      const node = schemaIndex.resolveSchemaRef(kind.schema);
      for (const problem of validateJson(element.data, node, { registries })) {
        if (hidden.some((path) => problem.path === path || problem.path.startsWith(`${path}/`))) {
          continue;
        }
        out.push(`${element.id} ${problem.path} ${problem.code}: ${problem.message}`);
      }
    }
  }
  return out;
}

/** Every built-in plugin's project validators, as the app's session runs them. */
const VALIDATORS = PLUGINS.flatMap((plugin) => plugin.contributes.validators ?? []);

/**
 * The problems of every validator over the project's elements. Awaited: some validators load
 * their checks on demand (the structures plugin's command block checks, B743) and answer with a
 * promise, as the app's session awaits them.
 */
async function validatorProblems(
  project: Project,
  target: TargetBundle['target'],
  registries: RegistryIndex,
): Promise<Problem[]> {
  const elements = project.namespaces.flatMap((namespace) => namespace.elements);
  const results = await Promise.all(
    VALIDATORS.map((validator) => validator.validate({ elements, target, registry: registries })),
  );
  return results.flat();
}

const meta = { msmVersion: '0.2.1', plugins: ['msm.resourcepack', 'msm.datapack'] };

async function exportProblems(
  bundle: TargetBundle,
  context: TargetContext,
  fs: ProjectFileSystem,
  project: Project,
  registries: RegistryIndex,
  ids: Record<string, string[]>,
  exporter: Exporter,
  options: Record<string, Json> = {},
): Promise<{
  problems: Problem[];
  ok: boolean;
  files: string[];
  contents: Map<string, Uint8Array>;
}> {
  const functionIds = mcfunctionIds(project, ids);
  const sink = createMemorySink();
  const report = await runExport({
    project,
    registry,
    target: bundle.target,
    schemaIndex: context.schemaIndex,
    registries,
    exporter,
    sink,
    readAsset: (namespace, path) => fs.readFile(`assets/${namespace}/${path}`),
    meta,
    options,
    async validateText(file) {
      if (file.language !== 'mcfunction') return [];
      const source = utf8.decode(file.contents as Uint8Array).replace(/\n$/, '');
      const found = await context.mcfunction.check(source, {
        uri: `file:///msm/${file.path}`,
        projectIds: functionIds,
      });
      return found.map(
        (problem): Problem => ({
          severity: problem.severity,
          code: problem.code,
          message: `line ${problem.line + 1}: ${problem.message}`,
          file: file.path,
        }),
      );
    },
  });
  return { problems: report.problems, ok: report.ok, files: report.files, contents: sink.files() };
}

/** Stand-ins for the runtime and GeckoLib jars, nested only by the Custom mob starter test. */
const STUB_RUNTIME_JAR = utf8.encode('PK stub msm_runtime jar');
const STUB_GECKOLIB_JAR = utf8.encode('PK stub GeckoLib jar');

/**
 * A stand-in for the host's TypeScript transpiler (ADR 0031 D5): it returns the source
 * unchanged, so the test needs no transpiler options. It is spread into the exporter options
 * so the test also compiles against an exporter without the hook.
 */
const stubTranspiler = {
  transpileScript: async (source: string, _name: string): Promise<{ js: string }> => ({
    js: source,
  }),
};

/**
 * The Fabric mod jar exporter. Most exports set `separateRuntime`, so nothing is nested; the
 * stub loaders serve the Custom mob starter test, which nests both jars.
 */
const contentJarExporter = createFabricContentJarExporter({
  loadRuntimeJar: async () => STUB_RUNTIME_JAR,
  loadGeckolibJar: async () => STUB_GECKOLIB_JAR,
  ...stubTranspiler,
});

/** Whether a project has elements of `msm:` kinds, which only the Fabric mod jar carries. */
const hasMsmElements = (project: Project): boolean =>
  project.namespaces.some((namespace) =>
    namespace.elements.some((element) => element.kind.startsWith('msm:')),
  );

/** Whether a project has a rule book (ADR 0082). */
const hasRuleBooks = (project: Project): boolean =>
  project.namespaces.some((namespace) =>
    namespace.elements.some((element) => element.kind === RULES_KIND),
  );

/** The generated script lines of every rule book of an expanded project, by book id. */
function ruleScripts(expanded: Project): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const namespace of expanded.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== RULES_KIND) continue;
      const lines = generatedScript(element.data);
      if (lines !== undefined) out.set(element.id, lines);
    }
  }
  return out;
}

/**
 * `problems` without the `scripting.unknown-handler` warnings for handlers a generated rule
 * script defines, as the app's session drops them (`withoutRuleHandlerWarnings`): the scripting
 * plugin looks for handlers in `msm:script` elements only.
 */
function withoutRuleHandlers(problems: readonly Problem[], expanded: Project): Problem[] {
  const defined = new Set<string>();
  for (const lines of ruleScripts(expanded).values()) {
    for (const definition of findHandlerDefinitions(lines)) defined.add(definition.handler);
  }
  return problems.filter(
    (problem) =>
      problem.code !== 'scripting.unknown-handler' ||
      ![...defined].some((handler) => problem.message.includes(`"${handler}"`)),
  );
}

/**
 * The project as the app's session lowers, validates and exports it (ADR 0082 D9): expanded by
 * every plugin's project expanders in registration order (rule books become events on their
 * subjects and a generated script on the book), with zero expansion problems.
 */
async function expanded(project: Project, target: TargetFacts): Promise<Project> {
  const expansion = await expandProject(project, PLUGINS, target);
  expect(expansion.problems).toEqual([]);
  return expansion.project;
}

/**
 * What a project made on an older target (ADR 0158 D2, D6, A5) gives there, as reasons: none when
 * it lowers and validates with zero problems as on the current targets, else each reason once,
 * sorted. Each problem's reason is the words' kind, not the words: a part the target refuses or
 * drops with a sentence (`older-target.refused`, `older-target.dropped`), a kind whose folder the
 * target's game does not read (`datapack.not-in-this-version`), a Fabric mod where the target has
 * no Fabric facts yet (B1382), or any other problem by its code.
 */
function reasonOf(problem: { code: string; message: string }): string {
  const { code, message } = problem;
  if (
    code === 'export.no-fabric-target' ||
    (code === 'lowering.failed' && message.includes('has no Fabric facts'))
  ) {
    return NEEDS_FABRIC;
  }
  if (code === 'datapack.not-in-this-version') return 'refused in words: not in this version';
  if (code === 'older-target.refused') return 'refused in words: cannot come';
  if (code === 'older-target.dropped' || code === 'blocks-items.potion-brewing-older') {
    return 'a part left out in words';
  }
  return code;
}

/** The reason of a project with `msm:` elements on a target without Fabric facts yet. */
const NEEDS_FABRIC = 'needs Fabric (B1382)';

/**
 * The pinned outcomes on the older targets, by test name (`fixtures/<target id>/library-outcomes.json`,
 * rewritten with `UPDATE_GOLDENS=1`): what each starter, example, template and flow made there gives
 * (B1394; the move down re-pins it, B1396). `[]` is a case that passes with zero problems.
 */
const outcomeFiles = new Map<string, Record<string, string[]>>();
const outcomeUrl = (targetId: string): URL =>
  new URL(`./fixtures/${targetId}/library-outcomes.json`, import.meta.url);

function pinnedOutcomes(targetId: string): Record<string, string[]> {
  let outcomes = outcomeFiles.get(targetId);
  if (outcomes === undefined) {
    try {
      outcomes = JSON.parse(readFileSync(outcomeUrl(targetId), 'utf8')) as Record<string, string[]>;
    } catch {
      outcomes = {};
    }
    outcomeFiles.set(targetId, outcomes);
  }
  return outcomes;
}

/** Written once after the run when `UPDATE_GOLDENS=1` (every older target's file, sorted keys). */
afterAll(async () => {
  if (!update) return;
  for (const [targetId, outcomes] of outcomeFiles) {
    const sorted = Object.fromEntries(
      Object.keys(outcomes)
        .sort()
        .map((key) => [key, outcomes[key]]),
    );
    await writeFile(outcomeUrl(targetId), `${JSON.stringify(sorted, null, 2)}\n`);
  }
});

/**
 * Checks the reasons a project gives on an older target against the pinned ones for this test.
 * Returns whether it passed with zero problems; a case pinned with reasons stops there.
 */
const pinnedCalls = new Map<string, number>();

function matchesPinned(targetId: string, reasons: readonly string[]): boolean {
  const test = expect.getState().currentTestName ?? '';
  // A test that makes two projects pins each: the second as "<test name> #2".
  const call = (pinnedCalls.get(`${targetId} ${test}`) ?? 0) + 1;
  pinnedCalls.set(`${targetId} ${test}`, call);
  const name = call === 1 ? test : `${test} #${call}`;
  const outcomes = pinnedOutcomes(targetId);
  const found = [...new Set(reasons)].sort();
  if (update) outcomes[name] = found;
  expect(found, `the outcome pinned for "${name}" on ${targetId}`).toEqual(outcomes[name]);
  return found.length === 0;
}

/**
 * `project`, made for the older target of `bundle`, moved down to it from the default target
 * through the chain (`runChain` of `@msm/core`), its changes applied; `report` is given the
 * move's problems.
 */
function movedDown(
  project: Project,
  bundle: TargetBundle,
  report: (problems: readonly { code: string; message: string }[]) => void,
): Project {
  const chain = migrationChain(
    builtInTargets.map((entry) => entry.target),
    defaultTargetId,
    bundle.target.id,
  );
  if (!chain.ok) throw new Error(`No chain from ${defaultTargetId} to ${bundle.target.id}.`);
  const run = runChain({ ...project, targets: [defaultTargetId] }, chain.steps);
  report(run.report.problems);
  return applyMigration(project, run.report, bundle.target.id);
}

/** The result of {@link checkProject}. */
interface CheckedProject {
  resourceFiles: string[];
  dataFiles: string[];
  jarFiles: string[];
  jarContents: Map<string, Uint8Array>;
  expandedProject: Project;
  warnings: Problem[];
  /**
   * On an older target, a project that gives problems there: their reasons are the pinned
   * outcome (B1394), checked; the rest of the test, which reads its files, does not apply.
   */
  pinned?: true;
}

/**
 * Builds, reloads, validates and exports one project; expects zero problems throughout. The
 * plugin validators and the exports see the expanded project, as in the app. A project with
 * rule books also has no rules or scripting warnings (ADR 0082 D11). `jarFiles` is empty for a
 * project without `msm:` elements; `jarContents` holds the jar's files and `warnings` the
 * validator warnings. On an older target (`support: 'older'`, ADR 0158) the problems are
 * gathered instead and checked against the outcome pinned for the test ({@link matchesPinned}).
 */
async function checkProject(
  bundle: TargetBundle,
  context: TargetContext,
  built: BuiltProject,
): Promise<CheckedProject> {
  const older = bundle.target.support === 'older';
  const reasons: string[] = [];
  /** Expects no problems, or on an older target gathers their reasons. */
  const none = (problems: readonly { code: string; message: string }[]): void => {
    if (older) reasons.push(...problems.map(reasonOf));
    else expect(problems).toEqual([]);
  };
  // On an older target the entry is made as on the default target, whose formats the library
  // writes, and moved down through the chain before it opens (ADR 0158 A6, B1396), as New
  // project does: the move's own problems (what cannot come) count with the rest.
  const saved = older ? movedDown(await reload(built.fs), bundle, none) : await reload(built.fs);
  const ids = projectRegistryIds(saved, bundle.target);
  const registries = registryIndexOn({ vanilla: context.vanilla, project: ids });
  // Elements are written in the current formats; on an older target (one that converts its
  // lowered files, ADR 0158 A5) only the converted files are in its shape, checked by the exports.
  if (bundle.target.convertLowered === undefined) {
    expect(elementProblems(saved, context.schemaIndex, registries)).toEqual([]);
  }
  const expansion = await expandProject(saved, PLUGINS, bundle.target);
  none(expansion.problems);
  const project = expansion.project;
  const validated = withoutRuleHandlers(
    await validatorProblems(project, bundle.target, registries),
    project,
  );
  none(validated.filter((problem) => problem.severity === 'error'));
  // A potion's brewing an older version cannot have is said once on the potion (B1382).
  if (older) {
    reasons.push(
      ...validated
        .filter((problem) => problem.code === 'blocks-items.potion-brewing-older')
        .map(reasonOf),
    );
  }
  if (hasRuleBooks(saved)) {
    // Rule books warn about nothing either: no undeclared counters, script path clashes or
    // handlers no script defines (ADR 0082 D11).
    none(
      validated.filter(
        (problem) =>
          problem.severity !== 'info' &&
          (problem.code.startsWith('rules.') || problem.code.startsWith('scripting.')),
      ),
    );
  }
  const results: string[][] = [];
  for (const exporter of [resourcePackExporter, dataPackExporter]) {
    const report = await exportProblems(
      bundle,
      context,
      built.fs,
      project,
      registries,
      ids,
      exporter,
    );
    none(report.problems.filter((problem) => problem.severity !== 'info'));
    if (!older) expect(report.ok).toBe(true);
    results.push(report.files);
  }
  let jarFiles: string[] = [];
  let jarContents = new Map<string, Uint8Array>();
  if (hasMsmElements(project) && older && bundle.target.fabric === undefined) {
    reasons.push(NEEDS_FABRIC);
  } else if (hasMsmElements(project)) {
    const report = await exportProblems(
      bundle,
      context,
      built.fs,
      project,
      registries,
      ids,
      contentJarExporter,
      { separateRuntime: true },
    );
    none(report.problems.filter((problem) => problem.severity !== 'info'));
    if (!older) expect(report.ok).toBe(true);
    jarFiles = report.files;
    jarContents = report.contents;
  }
  const checked: CheckedProject = {
    resourceFiles: results[0] ?? [],
    dataFiles: results[1] ?? [],
    jarFiles,
    jarContents,
    expandedProject: project,
    warnings: validated.filter((problem) => problem.severity === 'warning'),
  };
  if (older && !matchesPinned(bundle.target.id, reasons)) checked.pinned = true;
  return checked;
}

// Mirror -------------------------------------------------------------------------------------

interface MirrorProject {
  folder: string;
  /** Whether the folder holds several library entries. */
  group: boolean;
  build(): Promise<BuiltProject>;
}

function starterById(id: string): ProjectStarter {
  const starter = libraryStarters.find((entry) => entry.id === id);
  if (starter === undefined) throw new Error(`No starter ${id}`);
  return starter;
}

/**
 * Every project of the `examples/` mirror, from the library's one mapping (`libraryMirror`, B757),
 * which `tools/community-repo` reads too.
 */
const MIRROR: readonly MirrorProject[] = libraryMirror().map((entry) => ({
  folder: entry.folder,
  group: entry.group,
  build: () =>
    buildProject(
      entry.name,
      entry.namespace,
      entry.members.map((member) => buildEntry(member, entry.namespace, entry.name)),
    ),
}));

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

/** A read-only file system over a mirror folder. */
function diskFs(root: string): ProjectFileSystem {
  const resolve = (path: string): string => join(root, ...path.split('/'));
  const readOnly = async (): Promise<never> => {
    throw new Error('The examples mirror is read-only in tests.');
  };
  return {
    readFile: async (path) => new Uint8Array(await readFile(resolve(path))),
    async readDir(path) {
      const entries = await readdir(resolve(path), { withFileTypes: true });
      return entries
        .filter((entry) => entry.isFile() || entry.isDirectory())
        .map((entry) => ({ name: entry.name, kind: entry.isDirectory() ? 'directory' : 'file' }));
    },
    async exists(path) {
      try {
        await stat(resolve(path));
        return true;
      } catch {
        return false;
      }
    },
    writeFile: readOnly,
    mkdirp: readOnly,
    remove: readOnly,
  };
}

// Scripts ------------------------------------------------------------------------------------

/** Every `msm:script` of the library's starters and examples, as `[label, source]`. */
function libraryScripts(): [string, string][] {
  const out: [string, string][] = [];
  const add = (label: string, bundle: ContentBundle): void => {
    for (const element of bundle.elements) {
      if (element.kind !== 'msm:script') continue;
      const lines = (element.data as { lines: string[] }).lines;
      out.push([`${label} ${element.id}`, `${lines.join('\n')}\n`]);
    }
  };
  for (const entry of [...libraryStarters, ...libraryExamples]) {
    if (entry.id === 'scripted-item') {
      for (const behaviour of SCRIPTED_BEHAVIOURS) {
        add(
          `${entry.id} (${behaviour})`,
          buildEntry(entry, 'demo', 'Demo', undefined, { behaviour }),
        );
      }
      continue;
    }
    add(entry.id, buildEntry(entry, 'demo', 'Demo'));
  }
  return out;
}

/** The syntax errors TypeScript reports for `source`. */
function syntaxErrors(source: string): string[] {
  const file = ts.createSourceFile('script.ts', source, ts.ScriptTarget.Latest, true);
  return (file as unknown as { parseDiagnostics: ts.Diagnostic[] }).parseDiagnostics.map((d) =>
    ts.flattenDiagnosticMessageText(d.messageText, '\n'),
  );
}

/**
 * Type-checks `script` against the generated typings with `lib.es5` only, as the scripting
 * plugin's own template test does.
 */
function typeCheck(script: string): string[] {
  const libDir = dirname(createRequire(import.meta.url).resolve('typescript/lib/lib.es5.d.ts'));
  const files = new Map<string, string>([
    ['/msm-runtime.d.ts', MSM_RUNTIME_TYPINGS],
    ['/script.ts', script],
  ]);
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2018,
    module: ts.ModuleKind.CommonJS,
    lib: ['lib.es5.d.ts'],
    types: [],
  };
  const host = ts.createCompilerHost(options);
  host.getDefaultLibLocation = () => libDir;
  host.getSourceFile = (fileName, languageVersion) => {
    const text =
      files.get(fileName) ?? readFileSync(join(libDir, fileName.split('/').pop() ?? ''), 'utf8');
    return ts.createSourceFile(fileName, text, languageVersion);
  };
  host.fileExists = (fileName) => files.has(fileName) || fileName.startsWith(libDir);
  host.readFile = (fileName) => files.get(fileName);
  const program = ts.createProgram(['/msm-runtime.d.ts', '/script.ts'], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
}

/**
 * Kinds registered before their per-kind example exists. A new kind may wait here only until
 * its library brief lands. `minecraft:wolf_sound_variant` is not a kind at all while vanilla-mcdoc
 * lacks `step_sound` (ADR 0064 D5).
 */
const KINDS_AWAITING_EXAMPLES: readonly string[] = [
  // The Game and map Studio's kinds (ADR 0132), listed by B724: examples in B733.
  'msm:game',
  'msm:kit',
  // The world design (ADR 0139 D1), added by B922: its example comes with the flows' designs (B924).
  'msm:world_design',
  // The copied building (ADR 0145 D2), added by B1121: a building is made by Copy a building, so
  // its example waits for a later brief of that batch (a note for the plan in B1121's report).
  'msm:building',
];

// Tests --------------------------------------------------------------------------------------

describe('library bundles', () => {
  it('registers with the other built-in plugins and uses only registered kinds', () => {
    const kinds = new Set(registry.all().map((kind) => kind.id));
    for (const entry of [...libraryStarters, ...libraryExamples]) {
      for (const kind of entry.requiresKinds)
        expect(kinds.has(kind), `${entry.id} ${kind}`).toBe(true);
    }
  });

  it('has one per-kind example for every registered kind', () => {
    const kinds = registry
      .all()
      .map((kind) => kind.id)
      .filter((kind) => !KINDS_AWAITING_EXAMPLES.includes(kind))
      .sort();
    expect(kindExamples.map((example: ExampleProject) => example.kind).sort()).toEqual(kinds);
  });

  it('has scripts in the Scripted ore and Scripted behaviour starters, the script examples, the Storm staff and the interim vehicles', () => {
    expect(libraryScripts().map(([label]) => label)).toEqual([
      'scripted_ore demo:ore_glow',
      'scripted_ore demo:ruby_block_guard',
      'scripted_ore demo:welcome',
      'scripted-item (heal) demo:ruby_wand_behaviour',
      'scripted-item (launch) demo:ruby_wand_behaviour',
      'scripted-item (lightning) demo:ruby_wand_behaviour',
      'scripted-item (effect) demo:ruby_wand_behaviour',
      'example_msm_script demo:lodestone_compass',
      'example_msm_script_schedule demo:amethyst_spiral',
      'example_msm_script_action demo:chime_handler',
      'example_msm_scripted_effect demo:antidote_handler',
      'example_msm_kill_counter demo:kill_counter',
      'example_msm_full_set_bonus demo:full_set_bonus',
      'example_msm_teleport_staff demo:teleport_staff',
      'example_msm_boss_fight_bar demo:boss_fight',
      'example_flow_storm_staff demo:storm_staff_behaviour',
      'example_popular_go_kart demo:go_kart_controls',
      'example_popular_mini_tank demo:mini_tank_cannon',
      'example_popular_biplane demo:patchwork_biplane_fuel',
      'starter_scripted_ore demo:ore_glow',
      'starter_scripted_ore demo:ruby_block_guard',
      'starter_scripted_ore demo:welcome',
    ]);
  });

  it.each(libraryScripts())('script %s parses and type-checks against the typings', (_, source) => {
    expect(syntaxErrors(source)).toEqual([]);
    expect(typeCheck(source)).toEqual([]);
  });

  it('builds assets the app accepts: lower-case names inside a folder, valid PNGs', () => {
    const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    for (const entry of [...libraryStarters, ...libraryExamples]) {
      const bundle = buildEntry(entry, 'demo', 'Demo');
      for (const asset of bundle.assets) {
        const slash = asset.path.lastIndexOf('/');
        expect(slash, asset.path).toBeGreaterThan(0);
        expect(isProjectRelativePath(asset.path.slice(0, slash)), asset.path).toBe(true);
        expect(asset.path.startsWith('textures/'), asset.path).toBe(true);
        // A trim layer's palette sidecar (B508): JSON beside a picture of the same bundle.
        if (asset.path.endsWith('.png.mcmeta')) {
          const picture = asset.path.slice(0, -'.mcmeta'.length);
          expect(
            bundle.assets.some((other) => other.path === picture),
            asset.path,
          ).toBe(true);
          expect(JSON.parse(new TextDecoder().decode(asset.bytes)), asset.path).toHaveProperty(
            'palette',
          );
          continue;
        }
        expect(asset.path.slice(slash + 1), asset.path).toMatch(/^[a-z0-9_.-]+\.png$/);
        expect([...asset.bytes.subarray(0, 8)], asset.path).toEqual(png);
      }
    }
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'library content (%s)',
  (_id, bundle) => {
    let context: TargetContext;

    beforeAll(async () => {
      context = await contextFor(bundle);
    }, 60_000);

    const starters = libraryStarters.filter((starter) => supported(starter, bundle.target));
    const examples = libraryExamples.filter((example) => supported(example, bundle.target));

    it('offers the mob entries on every target with Fabric, GeckoLib or not (ADR 0072 D6)', () => {
      const withEntities = [...libraryStarters, ...libraryExamples].filter((entry) =>
        entry.requiresKinds.includes('msm:entity'),
      );
      expect(withEntities.map((entry) => entry.id)).toContain('custom_mob');
      for (const entry of withEntities) {
        expect(supported(entry, bundle.target), entry.id).toBe(bundle.target.fabric !== undefined);
      }
      expect(starters.some((starter) => starter.id === 'custom_mob')).toBe(
        bundle.target.fabric !== undefined,
      );
    });

    it.each(starters.map((starter) => [starter.id, starter] as const))(
      'starter %s loads, validates and exports with zero problems',
      async (_starterId, starter) => {
        const built = await buildProject('Library Test', 'demo', [
          buildEntry(starter, 'demo', 'Library Test', bundle.target),
        ]);
        const files = await checkProject(bundle, context, built);
        if (files.pinned) return;
        if (starter.layers.includes('resourcepack') && starter.category !== 'blank') {
          expect(files.resourceFiles.some((path) => path.startsWith('assets/'))).toBe(true);
        }
        if (starter.layers.includes('datapack') && starter.category !== 'blank') {
          expect(files.dataFiles.some((path) => path.startsWith('data/'))).toBe(true);
        }
      },
    );

    it.each(examples.map((example) => [example.id, example] as const))(
      'example %s loads, validates and exports with zero problems',
      async (_exampleId, example) => {
        const bundleData = buildEntry(example, 'demo', 'Library Test', bundle.target);
        for (const entry of bundleData.elements) {
          expect(entry.tags, entry.id).toContain('example');
        }
        expect(bundleData.elements.some((entry) => (entry.notes ?? '').length > 0)).toBe(true);
        const built = await buildProject('Library Test', 'demo', [bundleData]);
        await checkProject(bundle, context, built);
      },
    );

    // The command and creative tab templates (B461): the tab's kind belongs to blocks-items, so
    // only a whole project checks it against its schema, validators and lowering.
    it.each(commandTemplates.map((template) => [template.id, template] as const))(
      'template %s loads, validates and exports with zero problems',
      async (_templateId, template) => {
        const kind = registry.get(template.kind);
        const id = `demo:${template.defaultName ?? 'sample'}` as const;
        const data = await template.data({
          id,
          namespace: 'demo',
          path: template.defaultName ?? 'sample',
          projectNamespace: 'demo',
          namespaces: ['demo'],
          kindDefault: structuredClone(kind?.defaultData),
          target: bundle.target,
        });
        const built = await buildProject('Template Test', 'demo', [
          { elements: [{ id, kind: template.kind, data }], assets: [] },
        ]);
        await checkProject(bundle, context, built);
      },
    );

    const ruleExamples = [...rulesKindExamples, ...rulesBehaviourExamples].filter((example) =>
      supported(example, bundle.target),
    );

    it('offers both Rules examples on every target with Fabric (ADR 0082 D11)', () => {
      expect(ruleExamples.map((example) => example.id)).toEqual(
        bundle.target.fabric === undefined
          ? []
          : ['example_msm_rules', 'example_msm_rules_guard_mob'],
      );
    });

    it.each(ruleExamples.map((example) => [example.id, example] as const))(
      'Rules example %s compiles into events and a jar-only script (ADR 0082 D11)',
      async (_exampleId, example) => {
        const built = await buildProject('Library Test', 'demo', [
          buildEntry(example, 'demo', 'Library Test', bundle.target),
        ]);
        const checkedRules = await checkProject(bundle, context, built);
        if (checkedRules.pinned) return;
        const { resourceFiles, dataFiles, jarFiles, jarContents, expandedProject, warnings } =
          checkedRules;
        // Zero problems: no validator warnings either (ADR 0082 D11).
        expect(warnings).toEqual([]);
        const scripts = ruleScripts(expandedProject);
        const books = expandedProject.namespaces
          .flatMap((namespace) => namespace.elements)
          .filter((element) => element.kind === RULES_KIND);
        expect(books.length).toBeGreaterThan(0);
        for (const book of books) {
          // Every rule needs logic, so each book has a script, which parses and type-checks.
          const lines = scripts.get(book.id);
          expect(lines, book.id).toBeDefined();
          const source = `${(lines ?? []).join('\n')}\n`;
          expect(syntaxErrors(source), book.id).toEqual([]);
          expect(typeCheck(source), book.id).toEqual([]);
          // The content jar carries it transpiled (`.js`); the vanilla packs carry nothing of it.
          const jarScript = ruleScriptPath(book.id).replace(/\.ts$/, '.js');
          expect(jarFiles, book.id).toContain(jarScript);
          // Each rule's subject has the rule's event in the jar.
          const rules = (book.data as { rules: { when: { subject: string; trigger: string } }[] })
            .rules;
          for (const { when } of rules) {
            const event = `${when.subject}_rules_${when.trigger}`;
            const holders = [...jarContents.entries()].filter(
              ([path, bytes]) =>
                path.startsWith('msm/') &&
                path.endsWith('.json') &&
                utf8.decode(bytes).includes(`"${event}"`),
            );
            expect(holders.length, event).toBeGreaterThan(0);
          }
        }
        for (const path of [...resourceFiles, ...dataFiles]) {
          expect(path.startsWith('msm/') || path.includes('/script/'), path).toBe(false);
        }
      },
    );

    const vehicleFlows = starters.filter((starter) => starter.id.startsWith('vehicle-'));

    it('offers the four vehicle flows on every target with Fabric (ADR 0091 D2)', () => {
      expect(vehicleFlows.map((starter) => starter.id)).toEqual(
        bundle.target.fabric === undefined
          ? []
          : ['vehicle-car', 'vehicle-tank', 'vehicle-plane', 'vehicle-boat'],
      );
    });

    it.each(vehicleFlows.map((starter) => [starter.id, starter] as const))(
      'vehicle flow %s with untouched defaults gives zero problems, warnings included (ADR 0091 D2)',
      async (_starterId, starter) => {
        const built = await buildProject('Vehicle Test', 'demo', [
          buildEntry(starter, 'demo', 'Vehicle Test', bundle.target),
        ]);
        const checked1 = await checkProject(bundle, context, built);
        if (checked1.pinned) return;
        const { warnings, jarFiles } = checked1;
        expect(warnings).toEqual([]);
        const vehicle = built.project.namespaces
          .flatMap((namespace) => namespace.elements)
          .find((element) => element.kind === 'msm:vehicle');
        expect(vehicle).toBeDefined();
        const path = (vehicle?.id ?? '').split(':')[1] ?? '';
        expect(jarFiles).toContain(`msm/demo/vehicle/${path}.json`);
        expect(jarFiles).toContain(`assets/demo/textures/entity/${path}.png`);
        expect(jarFiles).toContain(`assets/demo/textures/item/${path}.png`);
      },
    );

    /**
     * The vanilla parity flows of batch 1 (ADR 0101 D2) with untouched defaults, and the new
     * answers of the Wood set (signs, on by default), Stone set (ageing) and Crop (soil, bush).
     */
    const parityCases = (
      [
        ['copper-set', {}],
        ['lights', {}],
        ['bed', {}],
        ['cake', {}],
        ['backpack', {}],
        ['custom-command', {}],
        ['creative-tab', {}],
        ['wood-set', {}],
        ['stone-set', { ages: true }],
        ['crop', { plant: 'berry_bush' }],
        ['crop', { soil: 'dirt' }],
      ] as const
    ).flatMap(([id, values]) => {
      const starter = starters.find((entry) => entry.id === id);
      return starter === undefined
        ? []
        : [[`${id} ${JSON.stringify(values)}`, starter, values as Record<string, Json>] as const];
    });

    it('offers the vanilla parity flows on every target with Fabric (ADR 0101 D2)', () => {
      const ids = new Set(parityCases.map(([, starter]) => starter.id));
      expect(ids.size).toBe(bundle.target.fabric === undefined ? 8 : 10);
    });

    it.each(parityCases)(
      'vanilla parity flow %s gives zero problems, warnings included, and every sign has its writing screen picture (ADR 0101 D2)',
      async (_label, starter, values) => {
        const built = await buildProject('Parity Test', 'demo', [
          buildEntry(starter, 'demo', 'Parity Test', bundle.target, values),
        ]);
        const checked2 = await checkProject(bundle, context, built);
        if (checked2.pinned) return;
        const { warnings } = checked2;
        expect(warnings).toEqual([]);
        // The app's `blocks-items.sign-gui-picture-missing` check, on the same project.
        for (const namespace of built.project.namespaces) {
          for (const element of namespace.elements) {
            const type = (element.data as { type?: unknown }).type;
            if (element.kind !== 'msm:block' || (type !== 'sign' && type !== 'hanging_sign')) {
              continue;
            }
            const [, owner, ...rest] = signGuiTexturePath(bundle.target, element.id, type).split(
              '/',
            );
            const path = rest.join('/');
            const found = built.project.namespaces.some(
              (entry) => entry.name === owner && entry.assets.some((asset) => asset.path === path),
            );
            expect(found, `${element.id} ${path}`).toBe(true);
          }
        }
      },
    );

    /**
     * The flows of vanilla parity batch 2 (ADR 0101 D2, B481) with untouched defaults, and the
     * new answers of the Mount (carries a chest) and Pet (rides on your shoulder) flows.
     */
    const batch2Cases = (
      [
        ['wandering-merchant', {}, 'msm:entity'],
        ['village-job', {}, 'msm:villager_profession'],
        ['fluid', {}, 'msm:fluid'],
        ['fluid', { lakes: true }, 'msm:fluid'],
        ['mount', { carries_chest: true }, 'msm:entity'],
        ['pet', { shoulder: true }, 'msm:entity'],
      ] as const
    ).flatMap(([id, values, kind]) => {
      const starter = starters.find((entry) => entry.id === id);
      return starter === undefined
        ? []
        : [
            [
              `${id} ${JSON.stringify(values)}`,
              starter,
              values as Record<string, Json>,
              kind,
            ] as const,
          ];
    });

    it('offers the batch 2 flows on every target with Fabric (ADR 0101 D2)', () => {
      expect(batch2Cases.length).toBe(bundle.target.fabric === undefined ? 0 : 6);
    });

    it.each(batch2Cases)(
      'batch 2 flow %s gives zero problems, warnings included, and exports to the jar (ADR 0101 D2)',
      async (_label, starter, values, kind) => {
        const built = await buildProject('Batch Two Test', 'demo', [
          buildEntry(starter, 'demo', 'Batch Two Test', bundle.target, values),
        ]);
        const checked3 = await checkProject(bundle, context, built);
        if (checked3.pinned) return;
        const { warnings, jarFiles } = checked3;
        expect(warnings).toEqual([]);
        const main = built.project.namespaces
          .flatMap((namespace) => namespace.elements)
          .find((element) => element.kind === kind);
        expect(main).toBeDefined();
        const path = (main?.id ?? '').split(':')[1] ?? '';
        const folder = { 'msm:entity': 'entity', 'msm:fluid': 'fluid' }[kind as string];
        expect(jarFiles).toContain(`msm/demo/${folder ?? 'villager_profession'}/${path}.json`);
      },
    );

    const wizardCases = starters.flatMap((starter) =>
      (starter.parameters ?? []).length === 0
        ? []
        : [
            ...(WIZARD_ALTERNATIVES[starter.id] ?? []).map(
              (values, index) =>
                [`${starter.id} alternative ${index + 1}`, starter, values] as const,
            ),
            [`${starter.id} minimums`, starter, minimumValues(starter)] as const,
          ],
    );

    it('has alternative answers for every wizard starter (ADR 0040)', () => {
      for (const starter of starters.filter((entry) => (entry.parameters ?? []).length > 0)) {
        expect(WIZARD_ALTERNATIVES[starter.id], starter.id).toBeDefined();
      }
    });

    it.each(wizardCases)(
      'wizard %s loads, validates and exports with zero problems',
      async (_label, starter, values) => {
        const built = await buildProject('Wizard Test', 'demo', [
          buildEntry(starter, 'demo', 'Wizard Test', bundle.target, values),
        ]);
        const files = await checkProject(bundle, context, built);
        if (files.pinned) return;
        const hasMod = built.project.namespaces.some((namespace) =>
          namespace.elements.some((element) => element.kind.startsWith('msm:')),
        );
        expect(files.jarFiles.length > 0, 'a jar exactly when there is mod content').toBe(hasMod);
      },
    );

    it('the 0.8.0 flows write only vanilla tags, effects and items the target has (ADR 0044 D6)', () => {
      const vanilla = (registry: string) => new Set(context.vanilla[registry] ?? []);
      const tagRegistries: Record<string, string> = {
        'minecraft:tag/item': 'tag/item',
        'minecraft:tag/enchantment': 'tag/enchantment',
      };
      const flows = [
        'status-effect',
        'throwable',
        'gear-set',
        'weapon',
        'consumable',
        'totem',
        'enchantment',
        'painting',
        'music-disc-item',
      ];
      for (const id of flows) {
        const flow = starterById(id);
        for (const values of [{}, ...(WIZARD_ALTERNATIVES[id] ?? []), minimumValues(flow)]) {
          const built = buildEntry(flow, 'demo', 'Flow', bundle.target, values);
          for (const entry of built.elements) {
            const registry = tagRegistries[entry.kind];
            if (registry !== undefined && entry.id.startsWith('minecraft:')) {
              expect(vanilla(registry).has(entry.id.slice(10)), `${id} ${entry.id}`).toBe(true);
            }
          }
          const text = JSON.stringify(built.elements);
          for (const match of text.matchAll(/"#minecraft:([a-z_/]+)"/g)) {
            const tag = match[1] as string;
            const known = ['tag/item', 'tag/enchantment', 'tag/block', 'tag/damage_type'].some(
              (name) => vanilla(name).has(tag),
            );
            expect(known, `${id} #minecraft:${tag}`).toBe(true);
          }
        }
      }
      const effects = vanilla('mob_effect');
      for (const parameter of starterById('consumable').parameters ?? []) {
        if (parameter.type !== 'choice' || !parameter.id.startsWith('effect_')) continue;
        for (const choice of parameter.choices) {
          if (choice.value !== 'none')
            expect(effects.has(choice.value.slice(10)), choice.value).toBe(true);
        }
      }
    });

    it('offers the Make a world flows and their examples exactly where the target has the World designer (ADR 0158 D9)', () => {
      const designs = [...libraryStarters, ...libraryExamples].filter((entry) =>
        entry.requiresKinds.includes('msm:world_design'),
      );
      expect(designs.length).toBeGreaterThan(6);
      for (const entry of designs) {
        expect(supported(entry, bundle.target), entry.id).toBe(
          bundle.target.worldgen.designer !== undefined,
        );
      }
    });

    it('the Make a world flows offer only biomes and blocks the target has (ADR 0119 D11)', () => {
      const vanilla = (registry: string) => new Set(context.vanilla[registry] ?? []);
      for (const id of [
        'world-islands',
        'world-mountains',
        'world-one-biome',
        'world-caves',
        'world-empty-sky',
        'world_designer',
      ]) {
        const flow = starterById(id);
        // Offered where the target has the World designer (ADR 0139 D11); see the next test.
        if (!supported(flow, bundle.target)) continue;
        const answers: Record<string, Json>[] = [
          {},
          ...(WIZARD_ALTERNATIVES[id] ?? []),
          minimumValues(flow),
        ];
        for (const parameter of flow.parameters ?? []) {
          if (parameter.type !== 'choice') continue;
          for (const choice of parameter.choices) answers.push({ [parameter.id]: choice.value });
        }
        for (const values of answers) {
          // The flows write a world design (B924): the names are in its lowered files.
          const built = buildEntry(flow, 'demo', 'Flow', bundle.target, values);
          const text = JSON.stringify(
            built.elements.flatMap((element): unknown[] =>
              element.kind === 'msm:world_design'
                ? lowerWorldDesign(element as unknown as Element, bundle.target).map(
                    (file) => file.contents,
                  )
                : [element],
            ),
          );
          for (const match of text.matchAll(/"biome(?:_is)?":(?:\[)?"minecraft:([a-z_]+)"/g)) {
            expect(vanilla('worldgen/biome').has(match[1] as string), `${id} ${match[1]}`).toBe(
              true,
            );
          }
          for (const match of text.matchAll(
            /"(?:result_state|default_block|default_fluid)":"minecraft:([a-z_]+)"/g,
          )) {
            expect(vanilla('block').has(match[1] as string), `${id} ${match[1]}`).toBe(true);
          }
        }
      }
    });

    it('the Status effect and Throwable flows name only stats, effects, particles, blocks, items and sounds the target has (ADRs 0055, 0056)', () => {
      const vanilla = (registry: string) => new Set(context.vanilla[registry] ?? []);
      const choices = (starter: string, id: string): string[] => {
        const parameter = (starterById(starter).parameters ?? []).find((entry) => entry.id === id);
        return parameter?.type === 'choice'
          ? parameter.choices.map((choice) => choice.value).filter((value) => value.includes(':'))
          : [];
      };
      const has = (registry: string, ids: readonly string[]) => {
        expect(ids.length, registry).toBeGreaterThan(0);
        for (const id of ids) {
          expect(vanilla(registry).has(id.replace(/^minecraft:/, '')), `${registry} ${id}`).toBe(
            true,
          );
        }
      };
      has('attribute', [
        ...choices('status-effect', 'stat_1'),
        ...choices('status-effect', 'stat_2'),
      ]);
      has('particle_type', choices('status-effect', 'particle'));
      has('item', choices('status-effect', 'ingredient'));
      has('mob_effect', choices('throwable', 'hit_effect'));
      has('block', choices('throwable', 'hit_block'));
      has('item', choices('throwable', 'ingredient'));
      // Every vanilla id the built bundles name, over all answers: sounds, particles, items,
      // attributes, effects and blocks.
      const fields: Record<string, string> = {
        sound: 'sound_event',
        particle: 'particle_type',
        attribute: 'attribute',
        effect: 'mob_effect',
        state: 'block',
        converts_to: 'item',
      };
      for (const id of ['status-effect', 'throwable']) {
        const flow = starterById(id);
        for (const values of [{}, ...(WIZARD_ALTERNATIVES[id] ?? []), minimumValues(flow)]) {
          const walk = (value: unknown, key: string): void => {
            if (typeof value === 'string' && key in fields && value.startsWith('minecraft:')) {
              const registry = fields[key] as string;
              expect(vanilla(registry).has(value.slice(10)), `${id} ${key} ${value}`).toBe(true);
            } else if (Array.isArray(value)) {
              for (const item of value) walk(item, key);
            } else if (typeof value === 'object' && value !== null) {
              for (const [name, child] of Object.entries(value)) walk(child, name);
            }
          };
          for (const entry of buildEntry(flow, 'demo', 'Flow', bundle.target, values).elements) {
            walk(entry.data, '');
          }
        }
      }
    });

    it('the Status effect flow exports the effect, its icon and its drink or flask in the Fabric mod jar (ADR 0055)', async () => {
      const cases: [Record<string, Json>, string | undefined][] = [
        [{}, 'ruby_rush_tonic'],
        [{ source: 'flask' }, 'ruby_rush_flask'],
        [{ source: 'none', behaviour: 'heal' }, undefined],
      ];
      for (const [values, item] of cases) {
        const built = await buildProject('Effect', 'demo', [
          buildEntry(starterById('status-effect'), 'demo', 'Effect', bundle.target, values),
        ]);
        const checked4 = await checkProject(bundle, context, built);
        if (checked4.pinned) return;
        const { resourceFiles, jarFiles } = checked4;
        expect(resourceFiles).toContain('assets/demo/textures/mob_effect/ruby_rush.png');
        expect(jarFiles).toContain('msm/demo/effect/ruby_rush.json');
        expect(jarFiles).toContain('assets/demo/textures/mob_effect/ruby_rush.png');
        if (item === undefined) {
          expect(jarFiles.some((path) => path.startsWith('msm/demo/item/'))).toBe(false);
        } else {
          expect(jarFiles).toContain(`msm/demo/item/${item}.json`);
          expect(resourceFiles).toContain(`assets/demo/textures/item/${item}.png`);
        }
      }
    });

    it('the Potion, Mob skin and Goat horn flows name only effects, items, potions, biomes and sounds the target has (ADRs 0063, 0064)', () => {
      const vanilla = (registry: string) => new Set(context.vanilla[registry] ?? []);
      const has = (registry: string, ids: readonly string[]) => {
        expect(ids.length, registry).toBeGreaterThan(0);
        for (const id of ids) {
          expect(vanilla(registry).has(id.replace(/^#?minecraft:/, '')), `${registry} ${id}`).toBe(
            true,
          );
        }
      };
      const choices = (starter: string, id: string): string[] => {
        const parameter = (starterById(starter).parameters ?? []).find((entry) => entry.id === id);
        return parameter?.type === 'choice'
          ? parameter.choices.map((choice) => choice.value).filter((value) => value.includes(':'))
          : [];
      };
      has('mob_effect', choices('potion', 'effect'));
      has('attribute', choices('potion', 'stat_1'));
      has('potion', choices('potion', 'base'));
      has('item', [
        ...choices('potion', 'ingredient'),
        ...choices('status-effect', 'brew_ingredient'),
      ]);
      has('item', choices('goat-horn', 'ingredient'));
      has('sound_event', choices('goat-horn', 'call'));
      const biomes = choices('mob-skin', 'biome');
      has(
        'worldgen/biome',
        biomes.filter((id) => !id.startsWith('#')),
      );
      has(
        'tag/worldgen/biome',
        biomes.filter((id) => id.startsWith('#')),
      );
      // No brewing ingredient of the flows is a vanilla one: every vanilla brewing reagent
      // appears in a vanilla recipe the target lists, so none of ours may.
      const reagents = new Set([
        'minecraft:redstone',
        'minecraft:glowstone_dust',
        'minecraft:gunpowder',
      ]);
      for (const id of [
        ...choices('potion', 'ingredient'),
        ...choices('status-effect', 'brew_ingredient'),
      ]) {
        expect(reagents.has(id), id).toBe(false);
      }
    });

    it('the Potion flow and the brewed potion of the Status effect flow export to the Fabric mod jar (ADR 0063)', async () => {
      const potion = await buildProject('Potion', 'demo', [
        buildEntry(starterById('potion'), 'demo', 'Potion', bundle.target),
      ]);
      const made = await checkProject(bundle, context, potion);
      if (made.pinned) return;
      for (const id of ['moon_leap', 'long_moon_leap', 'strong_moon_leap']) {
        expect(made.jarFiles).toContain(`msm/demo/potion/${id}.json`);
      }
      expect(made.jarFiles).toContain('msm/demo/effect/moon_leap_effect.json');
      expect(made.dataFiles).toContain('data/demo/recipe/brewing/potion_moon_leap.json');
      expect(
        made.jarFiles.filter((path) => path.startsWith('data/demo/recipe/brewing/')),
      ).toHaveLength(15);
      const brewed = await buildProject('Effect', 'demo', [
        buildEntry(starterById('status-effect'), 'demo', 'Effect', bundle.target, {
          source: 'potion',
        }),
      ]);
      const effect = await checkProject(bundle, context, brewed);
      if (effect.pinned) return;
      expect(effect.jarFiles).toContain('msm/demo/potion/ruby_rush_potion.json');
      expect(effect.jarFiles).toContain('data/demo/recipe/brewing/potion_ruby_rush_potion.json');
      expect(effect.jarFiles.some((path) => path.startsWith('msm/demo/item/'))).toBe(false);
    });

    it('the Mob skin and Goat horn flows are data only and export to vanilla packs (ADR 0064 D6)', async () => {
      const skin = await buildProject('Skin', 'demo', [
        buildEntry(starterById('mob-skin'), 'demo', 'Skin', bundle.target),
      ]);
      const skinFiles = await checkProject(bundle, context, skin);
      if (skinFiles.pinned) return;
      expect(skinFiles.jarFiles).toEqual([]);
      expect(skinFiles.dataFiles).toContain('data/demo/wolf_variant/ember_coat.json');
      expect(skinFiles.resourceFiles).toContain(
        'assets/demo/textures/entity/wolf/ember_coat_tame_baby.png',
      );
      const horn = await buildProject('Horn', 'demo', [
        buildEntry(starterById('goat-horn'), 'demo', 'Horn', bundle.target),
      ]);
      const hornFiles = await checkProject(bundle, context, horn);
      if (hornFiles.pinned) return;
      expect(hornFiles.jarFiles).toEqual([]);
      expect(hornFiles.dataFiles).toEqual(
        expect.arrayContaining([
          'data/demo/instrument/storm_call.json',
          'data/demo/recipe/storm_call_goat_horn.json',
          'data/minecraft/tags/instrument/regular_goat_horns.json',
        ]),
      );
    });

    it('the Throwable flow exports each style as an item with msm:throwable (ADR 0056)', async () => {
      for (const style of ['ball', 'knife', 'boomerang', 'bomb']) {
        const built = await buildProject('Throw', 'demo', [
          buildEntry(starterById('throwable'), 'demo', 'Throw', bundle.target, { style }),
        ]);
        const checked5 = await checkProject(bundle, context, built);
        if (checked5.pinned) return;
        const { jarFiles } = checked5;
        expect(jarFiles, style).toContain('msm/demo/item/ruby_knife.json');
        const knife = built.project.namespaces
          .flatMap((namespace) => namespace.elements)
          .find((element) => element.id === 'demo:ruby_knife');
        expect(JSON.stringify(knife?.data), style).toContain('msm:throwable');
      }
    });

    it('the Painting flow writes the picked PNG unchanged and a placeholder otherwise (ADR 0044 D7)', async () => {
      const image = pngDataUrl(32, 32);
      const built = await buildProject('Painting', 'demo', [
        buildEntry(starterById('painting'), 'demo', 'Painting', bundle.target, {
          painting_name: 'Grey Square',
          image,
        }),
      ]);
      const checked6 = await checkProject(bundle, context, built);
      if (checked6.pinned) return;
      const { resourceFiles, dataFiles, jarFiles } = checked6;
      const { resource, data } = bundle.target.folders;
      expect(resourceFiles).toContain(`assets/demo/${resource.textures}/painting/grey_square.png`);
      expect(dataFiles).toContain(`data/demo/${data.painting_variant}/grey_square.json`);
      expect(jarFiles).toEqual([]);
      const bytes = await built.fs.readFile('assets/demo/textures/painting/grey_square.png');
      expect(Buffer.from(bytes).toString('base64')).toBe(
        image.slice('data:image/png;base64,'.length),
      );
    });

    it('the Music disc and Weapon flows export real items in the Fabric mod jar (ADR 0044 D6)', async () => {
      const disc = buildEntry(starterById('music-disc-item'), 'demo', 'Gear', bundle.target);
      const bow = buildEntry(starterById('weapon'), 'demo', 'Gear', bundle.target, {
        weapon_type: 'bow',
      });
      // Both flows add the pack, the mod metadata and a language file: keep the disc's.
      const shared = new Set(['demo:pack', 'demo:mod', 'demo:en_us']);
      const built = await buildProject('Gear', 'demo', [
        disc,
        { elements: bow.elements.filter((entry) => !shared.has(entry.id)), assets: bow.assets },
      ]);
      const checked7 = await checkProject(bundle, context, built);
      if (checked7.pinned) return;
      const { dataFiles, jarFiles } = checked7;
      const { data } = bundle.target.folders;
      expect(dataFiles).toContain(`data/demo/${data.jukebox_song}/ruby_waltz.json`);
      expect(jarFiles).toEqual(
        expect.arrayContaining([
          'msm/demo/item/ruby_waltz_disc.json',
          'msm/demo/item/ruby_spear.json',
        ]),
      );
    });

    it('the Custom sword starter exports a sword in the Fabric mod jar (ADR 0040)', async () => {
      const built = await buildProject('Sword', 'demo', [
        buildEntry(starterById('custom-sword'), 'demo', 'Sword', bundle.target),
      ]);
      const checked8 = await checkProject(bundle, context, built);
      if (checked8.pinned) return;
      const { resourceFiles, dataFiles, jarFiles } = checked8;
      const { resource, data } = bundle.target.folders;
      expect(resourceFiles).toContain(`assets/demo/${resource.model}/item/ruby_sword.json`);
      expect(resourceFiles).toContain('assets/demo/textures/item/ruby_sword.png');
      expect(dataFiles).toContain(`data/demo/${data.recipe}/ruby_sword_from_emerald.json`);
      expect(jarFiles).toContain('msm/demo/item/ruby_sword.json');
      expect(jarFiles).toContain('fabric.mod.json');
    });

    it('the Gear set writes only vanilla item tags and block tags the target has (ADR 0043 D2)', () => {
      const itemTags = new Set(context.vanilla['tag/item'] ?? []);
      const blockTags = new Set(context.vanilla['tag/block'] ?? []);
      const gearSet = starterById('gear-set');
      const answers = [{}, ...(WIZARD_ALTERNATIVES['gear-set'] ?? []), minimumValues(gearSet)];
      for (const values of answers) {
        const gear = buildEntry(gearSet, 'demo', 'Gear', bundle.target, values);
        for (const entry of gear.elements) {
          if (entry.kind === 'minecraft:tag/item' && entry.id.startsWith('minecraft:')) {
            expect(itemTags.has(entry.id.slice('minecraft:'.length)), entry.id).toBe(true);
          }
          const tier = (entry.data as { components?: { 'msm:tool'?: { tier?: unknown } } })
            .components?.['msm:tool']?.tier;
          if (typeof tier === 'object' && tier !== null) {
            const tag = (tier as { incorrect_blocks_for_drops: string }).incorrect_blocks_for_drops;
            expect(blockTags.has(tag.slice('#minecraft:'.length)), tag).toBe(true);
          }
        }
      }
    });

    it('the Gear set exports tools, armour and the equipment asset in the Fabric mod jar (ADR 0043 D2)', async () => {
      const built = await buildProject('Gear', 'demo', [
        buildEntry(starterById('gear-set'), 'demo', 'Gear', bundle.target),
      ]);
      const checked9 = await checkProject(bundle, context, built);
      if (checked9.pinned) return;
      const { resourceFiles, dataFiles, jarFiles } = checked9;
      const { resource, data } = bundle.target.folders;
      expect(resourceFiles).toEqual(
        expect.arrayContaining([
          'assets/demo/equipment/ruby_armor.json',
          `assets/demo/${resource.textures}/entity/equipment/humanoid/ruby.png`,
          `assets/demo/${resource.textures}/entity/equipment/humanoid_leggings/ruby.png`,
          `assets/demo/${resource.model}/item/ruby_pickaxe.json`,
        ]),
      );
      expect(dataFiles).toEqual(
        expect.arrayContaining([
          `data/demo/${data.recipe}/ruby_helmet_from_ruby.json`,
          `data/minecraft/${data.tags}/item/swords.json`,
          `data/minecraft/${data.tags}/item/head_armor.json`,
          `data/demo/${data.tags}/item/ruby_repair_materials.json`,
        ]),
      );
      expect(jarFiles).toEqual(
        expect.arrayContaining([
          'msm/demo/item/ruby_sword.json',
          'msm/demo/item/ruby_helmet.json',
          'msm/demo/block/ruby_ore.json',
          'assets/demo/equipment/ruby_armor.json',
          'fabric.mod.json',
        ]),
      );
    });

    it('the Custom ore starter adds a real ruby ore, ruby and block of ruby (ADR 0025)', async () => {
      const built = await buildProject('Ore', 'demo', [
        buildEntry(starterById('custom_ore'), 'demo', 'Ore', bundle.target),
      ]);
      const checked10 = await checkProject(bundle, context, built);
      if (checked10.pinned) return;
      const { resourceFiles, dataFiles, jarFiles } = checked10;
      const resource = bundle.target.folders.resource;
      const data = bundle.target.folders.data;
      const assets = [
        `assets/demo/${resource.textures}/block/ruby_ore.png`,
        `assets/demo/${resource.textures}/block/ruby_block.png`,
        `assets/demo/${resource.textures}/item/ruby.png`,
        `assets/demo/${resource.block_definition}/ruby_ore.json`,
        `assets/demo/${resource.block_definition}/ruby_block.json`,
        `assets/demo/${resource.item_definition}/ruby_ore.json`,
        `assets/demo/${resource.item_definition}/ruby_block.json`,
        `assets/demo/${resource.item_definition}/ruby.json`,
        `assets/demo/${resource.lang}/en_us.json`,
      ];
      const datafiles = [
        `data/demo/${data.loot_table}/blocks/ruby_ore.json`,
        `data/demo/${data.loot_table}/blocks/ruby_block.json`,
        `data/demo/${data.recipe}/ruby_block_from_rubies.json`,
        `data/demo/${data.recipe}/ruby_from_block.json`,
        `data/demo/${data.recipe}/ruby_from_smelting.json`,
        `data/demo/${data.advancement}/root.json`,
        `data/demo/${data.advancement}/get_ruby.json`,
        `data/minecraft/${data.tags}/block/mineable/pickaxe.json`,
        `data/minecraft/${data.tags}/block/needs_iron_tool.json`,
      ];
      expect(resourceFiles).toEqual(expect.arrayContaining([...assets, 'pack.mcmeta']));
      expect(dataFiles).toEqual(expect.arrayContaining([...datafiles, 'pack.mcmeta']));
      // Nothing is overridden in the minecraft namespace of the resource pack any more.
      expect(resourceFiles.some((path) => path.startsWith('assets/minecraft/'))).toBe(false);
      // The vanilla packs leave the runtime definitions out; the mod jar carries everything.
      for (const files of [resourceFiles, dataFiles]) {
        expect(files.some((path) => path.startsWith('msm/'))).toBe(false);
        expect(files).not.toContain('fabric.mod.json');
      }
      expect(jarFiles).toEqual(
        expect.arrayContaining([
          ...assets,
          ...datafiles,
          'msm/demo/block/ruby_ore.json',
          'msm/demo/block/ruby_block.json',
          'msm/demo/item/ruby.json',
          'fabric.mod.json',
        ]),
      );
      expect(jarFiles).not.toContain('pack.mcmeta');
      // It generates (ADR 0060 D6): the feature files go into the data pack and the jar, the
      // biome addition into the jar only (D7).
      // An older version reads configured features under their older folder (ADR 0158 A4).
      const features =
        bundle.target.folders.dataRenamed?.['worldgen/feature'] ?? `${data.worldgen}/feature`;
      const worldgen = [
        `data/demo/${features}/ore_ruby.json`,
        `data/demo/${data.worldgen}/placed_feature/ore_ruby_placed.json`,
      ];
      expect(dataFiles).toEqual(expect.arrayContaining(worldgen));
      expect(jarFiles).toEqual(
        expect.arrayContaining([...worldgen, 'msm/demo/biome_addition/ruby_ore_generation.json']),
      );
    });

    it('the Custom ore starter with generate off exports nothing of world generation (ADR 0060 D6)', async () => {
      const built = await buildProject('Ore', 'demo', [
        buildEntry(starterById('custom_ore'), 'demo', 'Ore', bundle.target, { generate: false }),
      ]);
      const checked11 = await checkProject(bundle, context, built);
      if (checked11.pinned) return;
      const { dataFiles, jarFiles } = checked11;
      for (const files of [dataFiles, jarFiles]) {
        expect(files.filter((path) => /ore_ruby|biome_addition/.test(path))).toEqual([]);
      }
    });

    it.each([
      ['portal', {}],
      ['dimension', { travel: 'portal' }],
      ['example_msm_sky_portal', {}],
    ] as const)(
      '%s with %j creates with no problems at all, and its vanilla data pack keeps the dimension and travel function (ADR 0078 D2, D4)',
      async (id, values) => {
        const entry =
          libraryStarters.find((starter) => starter.id === id) ??
          libraryExamples.find((example) => example.id === id);
        if (entry === undefined) throw new Error(`No ${id}`);
        const built = await buildProject('Portal', 'demo', [
          buildEntry(entry, 'demo', 'Portal', bundle.target, values),
        ]);
        const project = await reload(built.fs);
        const ids = projectRegistryIds(project);
        const registries = registryIndexOn({ vanilla: context.vanilla, project: ids });
        const checked12 = await checkProject(bundle, context, built);
        if (checked12.pinned) return;
        // Warnings and infos too: untouched defaults give none (ADR 0078 D2).
        expect(await validatorProblems(project, bundle.target, registries)).toEqual([]);
        const { jarFiles } = checked12;
        const portal = project.namespaces
          .flatMap((namespace) => namespace.elements)
          .find((element) => (element.data as { type?: unknown }).type === 'portal');
        const path = (portal?.id ?? '').slice('demo:'.length);
        expect(jarFiles).toEqual(
          expect.arrayContaining([
            `msm/demo/block/${path}.json`,
            `assets/demo/blockstates/${path}.json`,
            'data/minecraft/tags/block/portals.json',
          ]),
        );
        const report = await exportProblems(
          bundle,
          context,
          built.fs,
          project,
          registries,
          ids,
          vanillaSafeExporter(dataPackExporter, modOnlyIdsFor(project)),
        );
        expect(report.ok).toBe(true);
        // Only the frame block's loot table and recipe (and the example beacon's loot table) are
        // left out (ADR 0066 D3); no function names the portal, so none is flagged.
        expect(
          report.problems
            .filter((problem) => problem.severity !== 'info')
            .map((problem) => problem.code),
        ).toEqual(Array(id === 'example_msm_sky_portal' ? 3 : 2).fill(MOD_ONLY_REFERENCE));
        const dimension =
          id === 'portal' ? 'sky_realm' : id === 'dimension' ? 'ruby_realm' : 'sky_isle';
        expect(report.files).toEqual(
          expect.arrayContaining([
            `data/demo/dimension/${dimension}.json`,
            `data/demo/function/${dimension}/travel.mcfunction`,
          ]),
        );
        expect(report.files.some((file) => file.includes('_frame'))).toBe(false);
        const tag = JSON.parse(
          utf8.decode(report.contents.get('data/minecraft/tags/block/portals.json') as Uint8Array),
        );
        expect(tag.values).toEqual([{ id: `demo:${path}`, required: false }]);
      },
    );

    it.each([
      [{ own_sky: true, travel: 'command' }],
      [{ own_sky: true, sky: 'nether', time: 'day', beds: 'work', travel: 'command' }],
      [{ own_sky: true, sky: 'end', time: 'as_sky', beds: 'as_sky' }],
    ] as const)(
      'dimension with %j: its own dimension type, no problems at all, kept in the vanilla data pack (ADR 0100 D2)',
      async (values) => {
        const entry = starterById('dimension');
        const built = await buildProject('Moon', 'demo', [
          buildEntry(entry, 'demo', 'Moon', bundle.target, values),
        ]);
        const project = await reload(built.fs);
        const ids = projectRegistryIds(project);
        const registries = registryIndexOn({ vanilla: context.vanilla, project: ids });
        if ((await checkProject(bundle, context, built)).pinned) return;
        // Warnings and infos too.
        expect(await validatorProblems(project, bundle.target, registries)).toEqual([]);
        const report = await exportProblems(
          bundle,
          context,
          built.fs,
          project,
          registries,
          ids,
          vanillaSafeExporter(dataPackExporter, modOnlyIdsFor(project)),
        );
        expect(report.ok).toBe(true);
        expect(report.files).toEqual(
          expect.arrayContaining([
            'data/demo/dimension_type/ruby_realm_type.json',
            'data/demo/dimension/ruby_realm.json',
          ]),
        );
        const dimension = JSON.parse(
          utf8.decode(report.contents.get('data/demo/dimension/ruby_realm.json') as Uint8Array),
        );
        expect(dimension.type).toBe('demo:ruby_realm_type');
      },
    );

    it.each([
      ['particle', {}, 'golden_spark', 'golden_spark_block'],
      ['particle', { show: 'item' }, 'golden_spark', undefined],
      ['example_msm_firefly_jar', {}, 'firefly_glow', 'firefly_jar'],
    ] as const)(
      '%s with %j creates with no problems at all; the particle only in the jar, its vanilla data pack leaves out only the block loot table (ADR 0081 D3, D5)',
      async (id, values, particle, block) => {
        const entry =
          libraryStarters.find((starter) => starter.id === id) ??
          libraryExamples.find((example) => example.id === id);
        if (entry === undefined) throw new Error(`No ${id}`);
        const built = await buildProject('Particle', 'demo', [
          buildEntry(entry, 'demo', 'Particle', bundle.target, values),
        ]);
        const project = await reload(built.fs);
        const ids = projectRegistryIds(project);
        expect(ids.particle_type).toEqual([`demo:${particle}`]);
        const registries = registryIndexOn({ vanilla: context.vanilla, project: ids });
        const checked13 = await checkProject(bundle, context, built);
        if (checked13.pinned) return;
        // Warnings and infos too: untouched defaults give none (ADR 0081 D3).
        expect(await validatorProblems(project, bundle.target, registries)).toEqual([]);
        const { resourceFiles, jarFiles } = checked13;
        expect(jarFiles).toEqual(
          expect.arrayContaining([
            `msm/demo/particle/${particle}.json`,
            `assets/demo/particles/${particle}.json`,
            `assets/demo/textures/particle/${particle}_0.png`,
            `assets/demo/textures/particle/${particle}_3.png`,
          ]),
        );
        // The vanilla resource pack keeps the description and pictures (ignored without the mod).
        expect(resourceFiles).toContain(`assets/demo/particles/${particle}.json`);
        const report = await exportProblems(
          bundle,
          context,
          built.fs,
          project,
          registries,
          ids,
          vanillaSafeExporter(dataPackExporter, modOnlyIdsFor(project)),
        );
        expect(report.ok).toBe(true);
        expect(
          report.problems
            .filter((problem) => problem.severity !== 'info')
            .map((problem) => problem.code),
        ).toEqual(block === undefined ? [] : [MOD_ONLY_REFERENCE]);
        expect(report.files.filter((file) => file.includes(particle))).toEqual([]);
        expect(report.files.some((file) => file.endsWith('.mcfunction'))).toBe(false);
      },
    );

    it('the Extra drop flow names only loot tables the target has and exports to the jar only (ADR 0060 D6)', async () => {
      const tables = new Set(context.vanilla.loot_table ?? []);
      for (const id of EXTRA_DROP_TABLES) expect(tables.has(id.slice(10)), id).toBe(true);
      const built = await buildProject('Drop', 'demo', [
        buildEntry(starterById('extra-drop'), 'demo', 'Drop', bundle.target),
      ]);
      const checked14 = await checkProject(bundle, context, built);
      if (checked14.pinned) return;
      const { resourceFiles, dataFiles, jarFiles } = checked14;
      for (const files of [resourceFiles, dataFiles]) {
        expect(files.some((path) => path.startsWith('msm/'))).toBe(false);
      }
      expect(jarFiles).toEqual(
        expect.arrayContaining([
          'msm/demo/loot_addition/zombie_drops_emerald.json',
          'fabric.mod.json',
        ]),
      );
    });

    it('the Scripted ore starter exports its scripts in the Fabric mod jar only (ADRs 0031, 0032)', async () => {
      const built = await buildProject('Scripted', 'demo', [
        buildEntry(starterById('scripted_ore'), 'demo', 'Scripted', bundle.target),
      ]);
      const checked15 = await checkProject(bundle, context, built);
      if (checked15.pinned) return;
      const { resourceFiles, dataFiles, jarFiles } = checked15;
      for (const files of [resourceFiles, dataFiles]) {
        expect(files.some((path) => path.startsWith('msm/'))).toBe(false);
      }
      const scripts = ['ore_glow', 'ruby_block_guard', 'welcome'];
      // With the exporter's transpileScript hook (B136) the jar holds `.js`; without it, `.ts`.
      const extension = jarFiles.includes('msm/demo/script/ore_glow.js') ? 'js' : 'ts';
      expect(jarFiles).toEqual(
        expect.arrayContaining([
          ...scripts.map((name) => `msm/demo/script/${name}.${extension}`),
          'msm/demo/block/ruby_ore.json',
          'msm/demo/block/ruby_block.json',
          'msm/demo/item/ruby.json',
          'fabric.mod.json',
        ]),
      );
      if (extension === 'js') {
        expect(jarFiles.filter((path) => path.endsWith('.ts'))).toEqual([]);
      }

      const project = await reload(built.fs);
      const ids = projectRegistryIds(project);
      const registries = registryIndexOn({ vanilla: context.vanilla, project: ids });
      const report = await exportProblems(
        bundle,
        context,
        built.fs,
        project,
        registries,
        ids,
        contentJarExporter,
        { separateRuntime: true },
      );
      const json = (path: string): Record<string, unknown> =>
        JSON.parse(utf8.decode(report.contents.get(path) as Uint8Array));
      expect(json('msm/demo/block/ruby_block.json')).toMatchObject({
        components: { 'msm:on_step': { event: 'demo:ruby_block_step', cooldown_ticks: 20 } },
        events: {
          'demo:ruby_block_step': { actions: [{ type: 'run_script', handler: 'demo:guard' }] },
        },
      });
      const guard = utf8.decode(
        report.contents.get(`msm/demo/script/ruby_block_guard.${extension}`) as Uint8Array,
      );
      expect(guard).toContain('msm.actions.define("demo:guard"');
    });

    it.runIf(bundle.target.geckolib !== undefined)(
      'the Custom mob starter adds an animated Ruby Golem; the jar nests runtime and GeckoLib (ADRs 0028, 0029)',
      async () => {
        const built = await buildProject('Mob', 'demo', [
          buildEntry(starterById('custom_mob'), 'demo', 'Mob', bundle.target),
        ]);
        const checked16 = await checkProject(bundle, context, built);
        if (checked16.pinned) return;
        const { resourceFiles, dataFiles, jarFiles } = checked16;
        const resource = bundle.target.folders.resource;
        const data = bundle.target.folders.data;
        const assets = [
          `assets/demo/${resource.textures}/entity/ruby_golem.png`,
          `assets/demo/${resource.textures}/item/ruby_golem_spawn_egg.png`,
          'assets/demo/geckolib/models/entity/ruby_golem.geo.json',
          'assets/demo/geckolib/animations/entity/ruby_golem_animations.animation.json',
          `assets/demo/${resource.item_definition}/ruby_golem_spawn_egg.json`,
          `assets/demo/${resource.model}/item/ruby_golem_spawn_egg.json`,
          `assets/demo/${resource.lang}/en_us.json`,
        ];
        const datafiles = [
          `data/demo/${data.loot_table}/entities/ruby_golem.json`,
          `data/demo/${data.function}/golem/death.mcfunction`,
        ];
        expect(resourceFiles).toEqual(expect.arrayContaining([...assets, 'pack.mcmeta']));
        expect(dataFiles).toEqual(expect.arrayContaining([...datafiles, 'pack.mcmeta']));
        expect(jarFiles).toEqual(
          expect.arrayContaining([
            ...assets,
            ...datafiles,
            'msm/demo/entity/ruby_golem.json',
            'fabric.mod.json',
          ]),
        );
        expect(jarFiles.some((path) => path.startsWith('META-INF/jars/'))).toBe(false);

        // Nested: the stub runtime and GeckoLib jars go into META-INF/jars/.
        const geckolib = bundle.target.geckolib;
        if (geckolib === undefined) throw new Error(`${bundle.target.id} lacks GeckoLib facts`);
        const project = await reload(built.fs);
        const ids = projectRegistryIds(project);
        const registries = registryIndexOn({ vanilla: context.vanilla, project: ids });
        const nested = await exportProblems(
          bundle,
          context,
          built.fs,
          project,
          registries,
          ids,
          contentJarExporter,
        );
        expect(nested.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
        expect(nested.ok).toBe(true);
        const geckolibPath = nestedGeckolibPath(geckolib);
        const runtimePath = nestedRuntimePath(meta.msmVersion);
        expect(nested.contents.get(geckolibPath)).toEqual(STUB_GECKOLIB_JAR);
        expect(nested.contents.get(runtimePath)).toEqual(STUB_RUNTIME_JAR);
        const json = (path: string): Record<string, unknown> =>
          JSON.parse(utf8.decode(nested.contents.get(path) as Uint8Array));
        const modJson = json('fabric.mod.json');
        expect(modJson).toMatchObject({
          id: 'demo',
          depends: { [geckolib.modId]: geckolib.dependency },
        });
        expect(modJson.jars).toEqual(
          expect.arrayContaining([{ file: runtimePath }, { file: geckolibPath }]),
        );
        expect(json('msm/demo/entity/ruby_golem.json')).toMatchObject({
          format: 1,
          category: 'creature',
          loot_table: 'demo:entities/ruby_golem',
          spawn_egg: {},
          components: {
            'msm:animated_model': {
              model: 'demo:entity/ruby_golem',
              animations: 'demo:entity/ruby_golem_animations',
              texture: 'demo:entity/ruby_golem',
            },
          },
        });
        expect(json(`assets/demo/${resource.lang}/en_us.json`)).toMatchObject({
          'entity.demo.ruby_golem': 'Ruby Golem',
          'item.demo.ruby_golem_spawn_egg': 'Ruby Golem Spawn Egg',
        });
      },
    );

    // The mirror projects are written for the default target (their `targets`), so they are
    // checked against it only. A folder of one library entry holds the same files as that
    // entry's own case above (the examples/ mirror test checks the bytes and reloads the folder),
    // so only the group folders, where several examples share one project, run here (B757).
    it
      .runIf(bundle.target.id === DEFAULT_TARGET)
      .each(MIRROR.filter((entry) => entry.group).map((entry) => [entry.folder, entry] as const))(
      'mirror project %s loads, validates and exports with zero problems',
      async (_folder, entry) => {
        await checkProject(bundle, context, await entry.build());
      },
    );
  },
);

describe('examples/ mirror', () => {
  it('maps every project folder of examples/ to a library entry, and every entry to a folder', async () => {
    const folders = (await listFiles(examplesRoot))
      .filter((path) => path.endsWith('/msm.project.json'))
      .map((path) => path.slice(0, -'/msm.project.json'.length));
    expect(MIRROR.map((entry) => entry.folder).sort()).toEqual(folders.sort());
    expect(new Set(folders).size).toBe(folders.length);
  });

  it.each(MIRROR.map((entry) => [entry.folder, entry] as const))(
    '%s equals the generated project',
    async (folder, entry) => {
      const root = join(examplesRoot, ...folder.split('/'));
      const { fs } = await entry.build();
      const generated = fs.snapshot();
      if (update) {
        await rm(root, { recursive: true, force: true });
        for (const [path, bytes] of Object.entries(generated)) {
          const file = join(root, ...path.split('/'));
          await mkdir(dirname(file), { recursive: true });
          await writeFile(file, bytes);
        }
      }
      expect(await listFiles(root)).toEqual(Object.keys(generated).sort());
      for (const [path, bytes] of Object.entries(generated)) {
        const onDisk = new Uint8Array(await readFile(join(root, ...path.split('/'))));
        expect(Buffer.from(onDisk).equals(Buffer.from(bytes)), path).toBe(true);
      }
      // It opens in the app as it is, with zero load problems.
      await reload(diskFs(root));
    },
  );

  it('the Custom ore starter with generate off equals the mirror without its world generation (ADR 0060 D6)', async () => {
    const root = join(examplesRoot, 'starters', 'custom_ore');
    const starter = starterById('custom_ore');
    const { fs } = await buildProject(starter.title, 'msm_starter', [
      buildEntry(starter, 'msm_starter', starter.title, DEFAULT_BUNDLE.target, { generate: false }),
    ]);
    const generated = fs.snapshot();
    const worldgen = [
      'content/msm_starter/worldgen/feature/ore_ruby.json',
      'content/msm_starter/worldgen/placed_feature/ore_ruby_placed.json',
      'content/msm_starter/biome_addition/ruby_ore_generation.json',
    ];
    const onDisk = await listFiles(root);
    expect(onDisk).toEqual(expect.arrayContaining(worldgen));
    expect(Object.keys(generated).sort()).toEqual(
      onDisk.filter((path) => !worldgen.includes(path)),
    );
    for (const [path, bytes] of Object.entries(generated)) {
      const file = new Uint8Array(await readFile(join(root, ...path.split('/'))));
      expect(Buffer.from(file).equals(Buffer.from(bytes)), path).toBe(true);
    }
  });
});

// Vanilla server packs ------------------------------------------------------------------------

/**
 * With `MSM_LIBRARY_PACKS_OUT`, the data pack of every library starter (defaults, wizard
 * alternatives and minimums), example and `examples/` mirror project is exported for the
 * selected target as the app's vanilla data pack export does it and written to that folder as
 * `<name>.zip`, next to `packs.json` (`minecraft`, `packs`: `{ zip, source, mod }`). Projects
 * with `msm:` kinds export like the app's session: potions are left out (ADR 0063 D6) and the
 * vanilla pack safety rule (ADR 0066) leaves out files naming mod-only ids, makes tag entries
 * optional and only warns on functions, so their packs must load too.
 * `tools/run-fabric-server/vanilla-packs.ts` loads them all into a vanilla dedicated server.
 * Each pack gets its own namespace, so packs clash only where they write into a shared
 * namespace (`minecraft`). Without the variable this test is skipped.
 */
const packsOut = process.env.MSM_LIBRARY_PACKS_OUT;

/** A namespace (and zip name) from a prefix and a library id. */
const packName = (prefix: string, id: string): string =>
  `${prefix}_${id.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;

/** `project` without `msm:potion` elements, as the app's vanilla pack exports lower it. */
function withoutPotions(project: Project): Project {
  return {
    ...project,
    namespaces: project.namespaces.map((namespace) => ({
      ...namespace,
      elements: namespace.elements.filter((element) => element.kind !== 'msm:potion'),
    })),
  };
}

/**
 * The mod-only ids of `project` as the app computes them (`modOnlyIdsOf(dataRegistryIds(...))`
 * over the whole project, potions included): {@link projectRegistryIds}, plus the spawn egg of
 * an entity that leaves `spawn_egg` out (the entity lowering gives it one).
 */
function modOnlyIdsFor(project: Project, target?: TargetFacts): ModOnlyIds {
  const ids = projectRegistryIds(project, target);
  const items = new Set(ids.item ?? []);
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== 'msm:entity') continue;
      const data = element.data;
      const egg =
        typeof data === 'object' && data !== null && !Array.isArray(data)
          ? (data as { spawn_egg?: unknown }).spawn_egg
          : undefined;
      if (egg === undefined) items.add(`${element.id}_spawn_egg`);
    }
  }
  return modOnlyIdsOf({ ...ids, item: [...items].sort() });
}

/** Warnings the vanilla pack safety rule gives (ADR 0066 D3, D5); they do not fail a pack. */
const SAFETY_CODES: ReadonlySet<string> = new Set([MOD_ONLY_REFERENCE, MOD_ONLY_FUNCTION]);

describe('vanilla server data packs', () => {
  it.skipIf(packsOut === undefined || packsOut === '')(
    'writes the data pack of every starter, example and mirror project, mod content made safe',
    async () => {
      const bundle = selectedTarget();
      const context = await contextFor(bundle);
      const outDir = packsOut as string;
      await rm(outDir, { recursive: true, force: true });
      await mkdir(outDir, { recursive: true });
      const cases: {
        name: string;
        source: string;
        build(): Promise<BuiltProject>;
        mirror?: boolean;
      }[] = [];
      for (const starter of libraryStarters) {
        if (!supported(starter, bundle.target)) continue;
        const variants: [string, Readonly<Record<string, Json>>][] = [['', {}]];
        if ((starter.parameters ?? []).length > 0) {
          (WIZARD_ALTERNATIVES[starter.id] ?? []).forEach((values, index) => {
            variants.push([`_a${index + 1}`, values]);
          });
          variants.push(['_min', minimumValues(starter)]);
        }
        for (const [suffix, values] of variants) {
          const name = `${packName('s', starter.id)}${suffix}`;
          cases.push({
            name,
            source: `starter ${starter.id}${suffix === '' ? '' : ` (${suffix.slice(1)})`}`,
            build: () =>
              buildProject(starter.title, name, [
                buildEntry(starter, name, starter.title, bundle.target, values),
              ]),
          });
        }
      }
      for (const example of libraryExamples) {
        if (!supported(example, bundle.target)) continue;
        const name = packName('e', example.id);
        cases.push({
          name,
          source: `example ${example.id}`,
          build: () =>
            buildProject('Library Test', name, [
              buildEntry(example, name, 'Library Test', bundle.target),
            ]),
        });
      }
      for (const entry of MIRROR) {
        cases.push({
          name: packName('m', entry.folder),
          source: `examples/${entry.folder}`,
          build: entry.build,
          mirror: true,
        });
      }
      const packs: {
        zip: string;
        source: string;
        mod: boolean;
        leftOut: number;
        skippedFunctions: string[];
      }[] = [];
      // On an older target (ADR 0158) an entry is moved down before it opens, as New project
      // does and as checkProject checks it; what the version lacks is said in words. A part left
      // out with a sentence still exports, and the rest of the pack must load; a part refused
      // with one stops the export, so the app makes no pack to load (listed in `refused`). Any
      // other problem fails as on the current targets.
      const older = bundle.target.support === 'older';
      const refused: string[] = [];
      for (const entry of cases) {
        const built = await entry.build();
        const reasons: string[] = [];
        // A mirror project is written for the default target; on another target it is exported
        // as the app exports it after Upgrade project target (ADR 0037 D4), e.g. its noise
        // settings without `default_block` where the target's have none (ADR 0036 D8); on an
        // older target it is moved down from the default target as any entry is.
        const loaded = await reload(built.fs);
        // The mirror projects are written for the default target; on another target only
        // the vanilla-only ones are exported (a mod one, such as all-kinds, has noise settings
        // fields of the default target).
        if (entry.mirror === true && hasMsmElements(loaded) && bundle.target.id !== DEFAULT_TARGET)
          continue;
        const project = older
          ? movedDown(loaded, bundle, (problems) => {
              reasons.push(...problems.map(reasonOf));
            })
          : entry.mirror === true
            ? upgraded(loaded, bundle.target)
            : loaded;
        const ids = projectRegistryIds(project, bundle.target);
        const registries = registryIndexOn({ vanilla: context.vanilla, project: ids });
        // As the app's session: a project with mod content exports without its potions and
        // through the vanilla pack safety rule (ADR 0063 D6, ADR 0066).
        const mod = hasMsmElements(project);
        const modOnly = mod ? modOnlyIdsFor(project, bundle.target) : new Map();
        // The app exports the expanded project (ADR 0082 D9); rule books add only `msm` files.
        const lowered = await expanded(project, bundle.target);
        const report = await exportProblems(
          bundle,
          context,
          built.fs,
          mod ? withoutPotions(lowered) : lowered,
          registries,
          ids,
          vanillaSafeExporter(dataPackExporter, modOnly),
        );
        const problems = report.problems.filter(
          (problem) => problem.severity !== 'info' && !SAFETY_CODES.has(problem.code),
        );
        if (older) {
          reasons.push(...problems.map(reasonOf));
          const inWords = (reason: string) =>
            reason === 'a part left out in words' || reason.startsWith('refused in words');
          expect(
            [...new Set(reasons)].filter((reason) => !inWords(reason)),
            entry.source,
          ).toEqual([]);
          if (!report.ok) {
            expect(
              reasons.some((reason) => reason.startsWith('refused in words')),
              entry.source,
            ).toBe(true);
            refused.push(entry.source);
            continue;
          }
        } else {
          expect(problems, entry.source).toEqual([]);
        }
        expect(report.ok, entry.source).toBe(true);
        if (!report.files.some((path) => path.startsWith('data/'))) continue;
        const sink = createZipSink();
        for (const [path, bytes] of report.contents) await sink.writeFile(path, bytes);
        const zip = `${entry.name}.zip`;
        await writeFile(join(outDir, zip), sink.finish());
        // Without an element lookup every flagged file gets its own warning: the server check
        // expects exactly these functions to fail to load (ADR 0066 D5).
        const flagged = (code: string) =>
          report.problems.filter((problem) => problem.code === code).map((p) => p.file ?? '');
        packs.push({
          zip,
          source: entry.source,
          mod,
          leftOut: flagged(MOD_ONLY_REFERENCE).length,
          skippedFunctions: flagged(MOD_ONLY_FUNCTION)
            .map((file) => /^data\/([^/]+)\/[^/]+\/(.+)\.mcfunction$/.exec(file))
            .map((match) => (match === null ? '' : `${match[1]}:${match[2]}`))
            .sort(),
        });
      }
      expect(packs.length).toBeGreaterThan(0);
      await writeFile(
        join(outDir, 'packs.json'),
        `${JSON.stringify({ minecraft: bundle.target.mcVersion, packs, ...(older ? { refused } : {}) }, null, 2)}\n`,
      );
    },
    600_000,
  );
});
