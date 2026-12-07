/**
 * The client batch's examples (ADR 0142; B1012): the per-kind example of `msm:screen` (a crate
 * from the Storage crate flow with its own screen), **A workshop** (a stone crusher with a
 * byproduct, an alloy furnace of two inputs, each in a screen of its own, and a pedestal that
 * shows its item) and **The archers' camp** (archers that hold bows and aim them, in three looks
 * of which the captain has a model and size of its own, and smoke bombs that trail smoke). The
 * screens' pictures are MSM's own drawings (`assets/gui.ts`); the blocks' and mobs' pictures are
 * Blockloom's, as everywhere in the library.
 *
 * Everything here works only in the Fabric mod jar: a vanilla pack export leaves the screens,
 * the displays, the held items, the variants' models and the trail out, with an info line each.
 */
import type {
  BundleContext,
  ContentBundle,
  ContentBundleElement,
  ExampleProject,
  Json,
  JsonObject,
} from '@msm/plugin-api';
import type { Rgb } from '../assets/png';
import { boxesOfGeoModel } from '../assets/skin-boxes';
import { COLOURS, element, KINDS, rl, skinTexture, texture } from '../content/bundle';
import { bipedGeometry } from '../content/entities';
import { hexFromRgb } from '../content/parameters';
import { machineScreen } from '../content/screens';
import { hasFabric } from '../content/supports';
import { customMobBundle } from '../starters/custom-mob';
import { storageCrateBundle } from '../starters/storage-crate';
import { throwableBundle } from '../starters/throwable';
import { defineExample } from './define';

/**
 * The bundle of a Creator flow for `values`, without its `pack.mcmeta` and `msm:mod` elements.
 */
function flow(
  build: (context: BundleContext) => ContentBundle,
  context: BundleContext,
  values: Readonly<Record<string, Json>>,
): ContentBundle {
  const bundle = build({ ...context, values: { ...values } });
  return {
    elements: bundle.elements.filter(
      (entry) => entry.kind !== KINDS.pack && entry.kind !== KINDS.mod,
    ),
    assets: bundle.assets,
  };
}

// The crate screen (the per-kind example of msm:screen) --------------------------------------

/** The per-kind example of `msm:screen`: a crate from the Storage crate flow with its own screen. */
export const screenKindExample: ExampleProject = defineExample({
  id: 'example_msm_screen',
  title: 'Crate with its own screen',
  description:
    'A wooden crate of three rows that opens a screen of its own, drawn by MSM: a grey panel with its 27 slot frames over the player inventory, in place of the chest screen.',
  kind: KINDS.screen,
  category: 'Blocks',
  tags: ['screen', 'gui', 'container', 'slots', 'mod'],
  supports: hasFabric,
  build: (context) =>
    flow(storageCrateBundle, context, {
      crate_name: 'Tool Crate',
      own_screen: true,
      ingredient: 'none',
    }),
});

// A workshop -----------------------------------------------------------------------------------

/** A furnace's breaking: needs a pickaxe to drop. */
const STONE = { hardness: 3.5, resistance: 3.5, tool: 'pickaxe' };

/** A furnace-like machine block with its pictures, its machine and its own screen. */
function workshopMachine(
  namespace: string,
  id: string,
  displayName: string,
  colour: Rgb,
  slots: { inputs: number; outputs: number },
  recipes: JsonObject[],
  notes: string,
): ContentBundle {
  const block = rl(namespace, id);
  const screen = machineScreen(namespace, id, displayName.toLowerCase(), {
    ...slots,
    fuel: true,
  });
  return {
    elements: [
      element(
        block,
        KINDS.block,
        {
          format: 1,
          display_name: displayName,
          type: 'horizontal',
          sound_type: 'stone',
          loot: 'self',
          item: { creative_tab: 'minecraft:functional_blocks' },
          textures: {
            front: rl(namespace, `block/${id}_front`),
            front_lit: rl(namespace, `block/${id}_front_lit`),
            side: rl(namespace, `block/${id}`),
            top: rl(namespace, `block/${id}_top`),
          },
          components: {
            'msm:breakable': { ...STONE },
            'msm:machine': { slots: { ...slots }, screen: screen.id },
          },
          recipes,
        },
        notes,
      ),
      screen.element,
    ],
    assets: [
      texture(namespace, `block/${id}_front`, 'block_front', colour),
      texture(namespace, `block/${id}_front_lit`, 'block_front', COLOURS.amber),
      texture(namespace, `block/${id}`, 'plain', colour),
      texture(namespace, `block/${id}_top`, 'polished_stone', colour),
      ...screen.assets,
    ],
  };
}

function workshop({ namespace }: BundleContext): ContentBundle {
  const crusher = workshopMachine(
    namespace,
    'stone_crusher',
    'Stone Crusher',
    COLOURS.slate,
    { inputs: 1, outputs: 2 },
    [
      {
        name: 'gravel',
        ingredient: 'minecraft:cobblestone',
        results: [
          { item: { id: 'minecraft:gravel' } },
          { item: { id: 'minecraft:flint' }, chance: 0.25 },
        ],
      },
      {
        name: 'sand',
        ingredient: 'minecraft:gravel',
        results: [
          { item: { id: 'minecraft:sand' } },
          { item: { id: 'minecraft:flint' }, chance: 0.1 },
        ],
      },
      {
        name: 'bone_meal',
        ingredient: 'minecraft:bone',
        results: [
          { item: { id: 'minecraft:bone_meal', count: 3 } },
          { item: { id: 'minecraft:bone_meal', count: 2 }, chance: 0.5 },
        ],
      },
    ],
    `A machine with one input, a fuel slot and two outputs (msm:machine slots { inputs: 1, outputs: 2 }) in its own screen. Each recipe lists results: the first is the main one, which stalls the machine when it does not fit; the second is a byproduct made only by its chance (a flint one time in four from cobblestone) and lost when it does not fit. Hoppers fill the input from above, the fuel from the sides and empty both outputs from below. Needs the Fabric mod jar.`,
  );
  const alloy = workshopMachine(
    namespace,
    'alloy_furnace',
    'Alloy Furnace',
    COLOURS.amber,
    { inputs: 2, outputs: 1 },
    [
      {
        name: 'gold_ingot',
        ingredients: [
          { ingredient: 'minecraft:copper_ingot', count: 4 },
          { ingredient: 'minecraft:gold_nugget' },
        ],
        result: 'minecraft:gold_ingot',
        experience: 0.7,
      },
      {
        name: 'bricks',
        ingredients: [
          { ingredient: 'minecraft:brick', count: 4 },
          { ingredient: 'minecraft:clay_ball' },
        ],
        result: 'minecraft:bricks',
      },
    ],
    `A machine with two inputs, a fuel slot and an output (msm:machine slots { inputs: 2, outputs: 1 }) in its own screen. A recipe with ingredients needs every one of them, each in any input slot, with its count: four copper ingots and a gold nugget make a gold ingot. More than one input needs a screen of its own, as the furnace screen shows one. Needs the Fabric mod jar.`,
  );
  const pedestal = rl(namespace, 'display_pedestal');
  return {
    elements: [
      ...crusher.elements,
      ...alloy.elements,
      element(
        pedestal,
        KINDS.block,
        {
          format: 1,
          display_name: 'Display Pedestal',
          type: 'pillar',
          sound_type: 'stone',
          loot: 'self',
          item: { creative_tab: 'minecraft:functional_blocks' },
          textures: {
            side: rl(namespace, 'block/display_pedestal'),
            end: rl(namespace, 'block/display_pedestal_top'),
          },
          components: {
            'msm:breakable': { ...STONE },
            'msm:container': { layout: 'none', size: 1 },
            'msm:display': {
              items: [{ slot: 0, offset: [0.5, 1.25, 0.5], scale: 0.6, spin: 0.25 }],
            },
          },
        },
        "A pedestal that holds one stack (msm:container, layout none: no screen; use it with an item to put it on, with an empty hand to take it off) and shows it turning slowly above its top (msm:display items: slot 0 at [0.5, 1.25, 0.5], a quarter turn a second). Players near it see the item change at once. Put the workshop's best ingot on show. Needs the Fabric mod jar.",
      ),
    ],
    assets: [
      ...crusher.assets,
      ...alloy.assets,
      texture(namespace, 'block/display_pedestal', 'pillar_side', COLOURS.slate),
      texture(namespace, 'block/display_pedestal_top', 'polished_stone', COLOURS.slate),
    ],
  };
}

// The archers' camp ----------------------------------------------------------------------------

/** The captain's skin colour: a darker red coat than the archers'. */
const CAPTAIN: Rgb = [122, 34, 40];

function archersCamp(context: BundleContext): ContentBundle {
  const { namespace } = context;
  const mob = flow(customMobBundle, context, {
    mob_name: 'Camp Archer',
    behaviour: 'archer',
    colour: hexFromRgb(COLOURS.wood),
    spawn_biomes: '#minecraft:is_taiga',
    variant_count: 2,
  });
  const archer = rl(namespace, 'camp_archer');
  const captainModel = rl(namespace, 'entity/camp_archer_captain');
  const captainGeometry = bipedGeometry('camp_archer_captain', { slim: true });
  const elements: ContentBundleElement[] = mob.elements.map((entry) => {
    if (entry.id !== archer) return entry;
    const data = structuredClone(entry.data) as JsonObject;
    const components = data.components as JsonObject;
    const variants = components['msm:variants'] as { variants: JsonObject[] };
    variants.variants.push({
      id: 'captain',
      texture: captainModel,
      geometry: captainModel,
      scale: 1.25,
      weight: 1,
    });
    return {
      ...entry,
      data,
      notes: `${entry.notes ?? ''} The captain, a fourth look, has a model of its own (variants geometry: slim arms) and stands a quarter taller (scale 1.25: its hitbox and eyes follow), and still holds its bow at the right_arm bone, which its model also has.`,
    };
  });
  const smoke = flow(throwableBundle, context, {
    throwable_name: 'Smoke Bomb',
    colour: hexFromRgb(COLOURS.slate),
    style: 'ball',
    ingredient: 'none',
  });
  const bomb = rl(namespace, 'smoke_bomb');
  const smokeElements = smoke.elements.map((entry) => {
    if (entry.id !== bomb) return entry;
    const data = structuredClone(entry.data) as JsonObject;
    const throwable = (data.components as JsonObject)['msm:throwable'] as JsonObject;
    throwable.trail = {
      particle: 'minecraft:campfire_cosy_smoke',
      rate: 1,
      spread: [0.05, 0.05, 0.05],
    };
    return {
      ...entry,
      data,
      notes: `${entry.notes ?? ''} Its trail (msm:throwable trail) leaves a puff of campfire smoke a tick behind it while it flies, drawn by each player's game.`,
    };
  });
  return {
    elements: [
      ...elements,
      element(
        captainModel,
        KINDS.geoModel,
        captainGeometry,
        "The captain's own model: the archers' biped with slim arms, the same bones (so the bow sits at right_arm and every animation plays) over its own skin.",
      ),
      ...smokeElements,
    ],
    assets: [
      ...mob.assets,
      skinTexture(namespace, 'entity/camp_archer_captain', CAPTAIN, {
        boxes: boxesOfGeoModel(captainGeometry) ?? [],
      }),
      ...smoke.assets,
    ],
  };
}

/** The behaviour examples of the client batch: the workshop (blocks) and the camp (entities). */
export const workshopExample: ExampleProject = defineExample({
  id: 'example_msm_workshop',
  title: 'A workshop',
  description:
    'A stone crusher that makes a byproduct now and then, an alloy furnace with two inputs, each in a screen of its own, and a pedestal that shows the item on it.',
  kind: KINDS.block,
  category: 'Blocks',
  tags: ['machine', 'screen', 'byproduct', 'display', 'pedestal', 'mod'],
  supports: hasFabric,
  build: workshop,
});

export const archersCampExample: ExampleProject = defineExample({
  id: 'example_msm_archers_camp',
  title: "The archers' camp",
  description:
    'Archers that hold bows and pull them as they aim, in three looks and a taller captain with a model of its own, and smoke bombs that leave a trail of smoke.',
  kind: KINDS.entity,
  category: 'Entities',
  tags: ['archer', 'bow', 'held items', 'variants', 'trail', 'mod'],
  supports: hasFabric,
  build: archersCamp,
});
