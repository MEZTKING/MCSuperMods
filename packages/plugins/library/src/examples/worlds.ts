/**
 * The world examples (ADR 0119 D11, ADR 0139 D8): one World Type from each "Make a world" flow,
 * with answers of its own, and one from the World designer flow, without the pack element (an
 * example is copied into a project that has one). Since B924 each is one world design
 * (`msm:world_design`) that lowers to the World Type, its terrain files (noises, density functions
 * and noise settings of MSM's own), the `#minecraft:normal` world preset tag entry and the English
 * name; the five flows' examples lower to the same bytes as before B924. Each is mirrored as a
 * project of its own under `examples/worlds/`. Every one draws on the live map without the
 * player's Minecraft files. Crimson Isles (B1042, ADR 0139 D16) adds an MCSuperMods Nether to an
 * Islands flow design; that Nether names no Minecraft data file (B1030 S22), so it draws without
 * them too, and its End stays Minecraft's.
 */
import type {
  BundleContext,
  ContentBundle,
  ExampleProject,
  Json,
  JsonObject,
} from '@msm/plugin-api';
import { KINDS } from '../content/bundle';
import { hasWorldDesigner } from '../content/supports';
import {
  WORLD_DESIGN_KIND,
  worldCavesBundle,
  worldDesignerBundle,
  worldEmptySkyBundle,
  worldIslandsBundle,
  worldMountainsBundle,
  worldOneBiomeBundle,
} from '../starters/custom-world';
import { defineExample } from './define';

/** The gallery category of the world examples. */
export const WORLDS_CATEGORY = 'Worlds';

/** A flow's bundle with `values`, without its pack element. */
function fromFlow(
  build: (context: BundleContext) => ContentBundle,
  values: Readonly<Record<string, Json>>,
): (context: BundleContext) => ContentBundle {
  return (context) => {
    const bundle = build({ ...context, values: { ...values } });
    return {
      elements: bundle.elements.filter((entry) => entry.kind !== KINDS.pack),
      assets: bundle.assets,
    };
  };
}

/** The sentence of a flow's notes that a design with a Nether of its own replaces. */
const VANILLA_NETHER_AND_END = 'The Nether and the End are the vanilla ones.';

/**
 * A flow's example whose design gains `nether` (`::msm::world_design::Nether`, ADR 0139 D16), its
 * notes saying so in `words` in place of the flow's sentence on the vanilla Nether and End.
 */
function withNether(
  build: (context: BundleContext) => ContentBundle,
  nether: JsonObject,
  words: string,
): (context: BundleContext) => ContentBundle {
  return (context) => {
    const bundle = build(context);
    return {
      elements: bundle.elements.map((entry) => {
        if (entry.kind !== WORLD_DESIGN_KIND) return entry;
        const out = { ...entry, data: { ...(entry.data as JsonObject), nether: { ...nether } } };
        if (entry.notes !== undefined) {
          out.notes = entry.notes.replace(VANILLA_NETHER_AND_END, words);
        }
        return out;
      }),
      assets: bundle.assets,
    };
  };
}

/**
 * Crimson Isles' Nether (B1042): MCSuperMods Nether (B1030 S15) more open than its base, over a
 * lower lava sea, with big biomes of three of the five; the roof stays at 128, so the Nether keeps
 * Minecraft's dimension type by id.
 */
const CRIMSON_ISLES_NETHER: JsonObject = {
  kind: 'msm',
  open: 0.15,
  lava_sea: 24,
  roof: 128,
  rock: 'minecraft:netherrack',
  biome_size: -10,
  biomes: {
    layout: 'mix',
    list: [
      { biome: 'minecraft:crimson_forest', share: 40 },
      { biome: 'minecraft:soul_sand_valley', share: 30 },
      { biome: 'minecraft:basalt_deltas', share: 30 },
    ],
  },
};

export const worldExamples: readonly ExampleProject[] = Object.freeze(
  [
    defineExample({
      id: 'example_world_coral_isles',
      title: 'Coral Isles',
      description:
        'Small islands far apart in a wide sea, with many trees: jungle and savanna, from the Islands flow.',
      kind: WORLD_DESIGN_KIND,
      category: WORLDS_CATEGORY,
      tags: ['world', 'islands'],
      build: fromFlow(worldIslandsBundle, {
        world_name: 'Coral Isles',
        island_size: 'small',
        sea: 'lots',
        biomes: ['jungle', 'dry'],
        trees: 'many',
      }),
    }),
    defineExample({
      id: 'example_world_frost_peaks',
      title: 'Frost Peaks',
      description:
        'Jagged mountains as tall as the world allows, snowy from low down, with snowy pine woods and bare stone, from the Tall mountains flow.',
      kind: WORLD_DESIGN_KIND,
      category: WORLDS_CATEGORY,
      tags: ['world', 'mountains'],
      build: fromFlow(worldMountainsBundle, {
        world_name: 'Frost Peaks',
        height: 'tallest',
        jagged: 'jagged',
        snow_line: 'low',
        biomes: ['snowy_pine', 'stony'],
      }),
    }),
    defineExample({
      id: 'example_world_endless_blossom',
      title: 'Endless Blossom',
      description:
        'A whole world of cherry grove over gentle hills and lakes, from the One biome everywhere flow.',
      kind: WORLD_DESIGN_KIND,
      category: WORLDS_CATEGORY,
      tags: ['world', 'biome'],
      build: fromFlow(worldOneBiomeBundle, {
        world_name: 'Endless Blossom',
        biome: 'minecraft:cherry_grove',
        shape: 'hills',
      }),
    }),
    defineExample({
      id: 'example_world_ember_caverns',
      title: 'Ember Caverns',
      description:
        'Deepslate caves under a roof of rock, with lava lakes at the bottom and shroomlight glowing on the cave roofs, from the Caves only flow.',
      kind: WORLD_DESIGN_KIND,
      category: WORLDS_CATEGORY,
      tags: ['world', 'caves'],
      build: fromFlow(worldCavesBundle, {
        world_name: 'Ember Caverns',
        top: 'roof',
        rock: 'minecraft:deepslate',
        lakes: 'lava',
        glow: 'shroomlight',
      }),
    }),
    defineExample({
      id: 'example_world_cloud_realm',
      title: 'Cloud Realm',
      description:
        'An empty sky that is all cherry grove, for a Skyblock, from the Empty sky with a start island flow; the start island comes with Skyblock.',
      kind: WORLD_DESIGN_KIND,
      category: WORLDS_CATEGORY,
      tags: ['world', 'skyblock'],
      build: fromFlow(worldEmptySkyBundle, {
        world_name: 'Cloud Realm',
        biome: 'minecraft:cherry_grove',
      }),
    }),
    defineExample({
      id: 'example_world_four_climes',
      title: 'Four Climes',
      description:
        "Continents and seas with rivers, caves and ore veins, snowy plains, forest, plains and desert in equal shares: the Blank preset of the World designer flow, ready to change on the World designer's live map.",
      kind: WORLD_DESIGN_KIND,
      category: WORLDS_CATEGORY,
      tags: ['world', 'designer'],
      build: fromFlow(worldDesignerBundle, {
        world_name: 'Four Climes',
        preset: 'blank',
      }),
    }),
    defineExample({
      id: 'example_world_crimson_isles',
      title: 'Crimson Isles',
      description:
        "Large islands of desert and plains in about half sea, from the Islands flow, with a Nether of its own from the World designer: wide open caverns over a low lava sea, and big biomes of crimson forest, soul sand valley and basalt deltas. The End is Minecraft's.",
      kind: WORLD_DESIGN_KIND,
      category: WORLDS_CATEGORY,
      tags: ['world', 'islands', 'nether', 'designer'],
      build: withNether(
        fromFlow(worldIslandsBundle, {
          world_name: 'Crimson Isles',
          island_size: 'large',
          sea: 'some',
          biomes: ['dry', 'grass'],
          trees: 'few',
        }),
        CRIMSON_ISLES_NETHER,
        "Its Nether is an MCSuperMods Nether of its own: more open caverns than Minecraft's, a lava sea at 24, the roof at 128 and big biomes of crimson forest (40 %), soul sand valley and basalt deltas (30 % each), each with its floor as in Minecraft (crimson nylium in the forest, soul sand and soul soil in the valley, basalt and blackstone in the deltas, netherrack under them), with Minecraft's Nether rules, mobs and structures and portals that link as usual. Its End is the vanilla one.",
      ),
    }),
  ].map(
    // Designs lower only where the target has the World designer (ADR 0139 D11, ADR 0158 D9).
    (example): ExampleProject => Object.freeze({ ...example, supports: hasWorldDesigner }),
  ),
);
