/**
 * Templates of the client batch (ADR 0142; B1012): screens of a project's own (category
 * "Screens", D2), machines with more slots and a byproduct (D3), block displays (D4), particles in
 * the hand and a thrown item's trail (D8), a fluid's own fog (D5) and a portal's own overlay
 * (D9). They draw with vanilla's own pictures (named, never bundled; read from the player's game
 * like every vanilla picture), so each opens in its Studio at once; give them pictures of your
 * own in the Studios.
 *
 * Linked elements take ids derived from the new element's own: a machine names the screen
 * `<id>_screen` (add the matching screen template with that name), and the chest with a lid
 * names the geo model `<id>_model` and the animation set `<id>_animations`, reported missing
 * until you add or import them. Everything here but the fluid's fog colour on a plain vanilla
 * game needs the Fabric mod jar export.
 */
import type { ElementTemplate, Json, JsonObject, TemplateContext } from '@msm/plugin-api';
import { BLOCK_KIND, ITEM_KIND } from '../kinds';
import { FLUID_KIND } from '../kinds/fluid';
import { SCREEN_KIND } from '../kinds/screen';
import { displayName, ownEvent } from './shared';

/** The picker group of the screen templates. */
export const SCREEN_TEMPLATE_CATEGORY = 'Screens';

/** A furnace's breaking: needs a pickaxe to drop. */
const STONE = { hardness: 3.5, resistance: 3.5, tool: 'pickaxe' };
/** A barrel's breaking: mined faster with an axe, dropped by hand. */
const WOODEN = { hardness: 2.5, resistance: 2.5, tool: 'axe', requires_tool: false };

/** Vanilla's furnace screen picture and its two bars (gui sprites, read from the game). */
const FURNACE_PICTURE = 'minecraft:gui/container/furnace';
const FURNACE_ARROW = 'minecraft:gui/sprites/container/furnace/burn_progress';
const FURNACE_FLAME = 'minecraft:gui/sprites/container/furnace/lit_progress';
/** Vanilla's shulker box screen picture: three rows of nine frames and the player's inventory. */
const CRATE_PICTURE = 'minecraft:gui/container/shulker_box';

/** The furnace's look, with the lit front while it works. */
const FURNACE_TEXTURES = {
  front: 'minecraft:block/furnace_front',
  front_lit: 'minecraft:block/furnace_front_on',
  side: 'minecraft:block/furnace_side',
  top: 'minecraft:block/furnace_top',
};

/** The blast furnace's look, with the lit front while it works. */
const BLAST_FURNACE_TEXTURES = {
  front: 'minecraft:block/blast_furnace_front',
  front_lit: 'minecraft:block/blast_furnace_front_on',
  side: 'minecraft:block/blast_furnace_side',
  top: 'minecraft:block/blast_furnace_top',
};

/** The screen a machine template names: `<its own id>_screen`. */
export const ownScreenId = (context: TemplateContext): string => `${context.id}_screen`;

/** A furnace-like machine block: format, name, sounds, drops and its machine component. */
function machineBlock(context: TemplateContext, machine: JsonObject): JsonObject {
  return {
    format: 1,
    display_name: displayName(context.path),
    type: 'horizontal',
    sound_type: 'stone',
    loot: 'self',
    item: { creative_tab: 'minecraft:functional_blocks' },
    components: { 'msm:breakable': { ...STONE }, 'msm:machine': machine },
  };
}

/** The 27 storage slots of a 9 by 3 crate, three rows of nine from 8, 18. */
function crateSlots(): JsonObject[] {
  return Array.from({ length: 27 }, (_unused, index) => ({
    role: 'storage',
    index,
    x: 8 + (index % 9) * 18,
    y: 18 + Math.floor(index / 9) * 18,
  }));
}

/** The progress arrow and fuel flame of a furnace-like screen, at the furnace's places. */
function furnaceBars(fuel: boolean): JsonObject[] {
  return [
    { source: 'progress', x: 79, y: 34, picture: FURNACE_ARROW },
    ...(fuel ? [{ source: 'fuel', x: 56, y: 36, picture: FURNACE_FLAME }] : []),
  ];
}

/** Screens (ADR 0142 D2). */
const screenTemplates: readonly ElementTemplate[] = [
  {
    id: 'msm_screen_crate',
    kind: SCREEN_KIND,
    category: SCREEN_TEMPLATE_CATEGORY,
    title: 'Crate screen',
    description:
      "A chest-sized screen of three rows of nine slots over the player's inventory, on vanilla's shulker box picture. Name it in a three-row container's Opens to use it; one screen serves every crate that names it.",
    defaultName: 'crate_screen',
    data: () => ({
      format: 1,
      size: { width: 176, height: 166 },
      background: CRATE_PICTURE,
      title: { x: 8, y: 6 },
      slots: crateSlots(),
    }),
  },
  {
    id: 'msm_screen_alloy_furnace',
    kind: SCREEN_KIND,
    category: SCREEN_TEMPLATE_CATEGORY,
    title: 'Alloy furnace screen',
    description:
      "A furnace screen with two inputs, fuel and an output, with the furnace's arrow and flame, for a machine of two inputs that burns fuel. Name it alloy_furnace_screen beside the Alloy furnace template. The second input sits left of the first, where vanilla's furnace picture has no frame: give it a picture of your own.",
    defaultName: 'alloy_furnace_screen',
    data: () => ({
      format: 1,
      size: { width: 176, height: 166 },
      background: FURNACE_PICTURE,
      slots: [
        { role: 'input', index: 0, x: 56, y: 17 },
        { role: 'input', index: 1, x: 34, y: 17 },
        { role: 'fuel', index: 2, x: 56, y: 53 },
        { role: 'output', index: 3, x: 116, y: 35 },
      ],
      bars: furnaceBars(true),
    }),
  },
  {
    id: 'msm_screen_crusher',
    kind: SCREEN_KIND,
    category: SCREEN_TEMPLATE_CATEGORY,
    title: 'Crusher screen',
    description:
      "A furnace screen with an input, fuel, an output and a second output for a byproduct, with the furnace's arrow and flame. Name it crusher_screen beside the Crusher template. The byproduct slot sits right of the output, where vanilla's furnace picture has no frame: give it a picture of your own.",
    defaultName: 'crusher_screen',
    data: () => ({
      format: 1,
      size: { width: 176, height: 166 },
      background: FURNACE_PICTURE,
      slots: [
        { role: 'input', index: 0, x: 56, y: 17 },
        { role: 'fuel', index: 1, x: 56, y: 53 },
        { role: 'output', index: 2, x: 116, y: 35 },
        { role: 'output', index: 3, x: 146, y: 35 },
      ],
      bars: furnaceBars(true),
      labels: [{ text: 'Byproduct', x: 128, y: 56 }],
    }),
  },
];

/** Machines with more slots (ADR 0142 D3) and displays (D4). */
const clientBlockTemplates: readonly ElementTemplate[] = [
  {
    id: 'msm_block_alloy_furnace',
    kind: BLOCK_KIND,
    category: 'Blocks',
    title: 'Alloy furnace',
    description:
      'A machine with two inputs that burns fuel: four copper ingots and a gold nugget make a gold ingot, four bricks and a clay ball make a bricks block. It opens the screen <its name>_screen: add the Alloy furnace screen template with that name. Needs the Fabric mod jar.',
    defaultName: 'alloy_furnace',
    data: (context): Json => ({
      ...machineBlock(context, {
        power: 'fuel',
        slots: { inputs: 2, outputs: 1 },
        screen: ownScreenId(context),
      }),
      textures: { ...BLAST_FURNACE_TEXTURES },
      recipes: [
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
    }),
  },
  {
    id: 'msm_block_crusher',
    kind: BLOCK_KIND,
    category: 'Blocks',
    title: 'Crusher with a byproduct',
    description:
      'A machine that burns fuel and has two outputs: cobblestone gives gravel and, one time in four, a flint as a byproduct; gravel gives sand and sometimes a flint. A byproduct that does not fit is lost. It opens the screen <its name>_screen: add the Crusher screen template with that name. Needs the Fabric mod jar.',
    defaultName: 'crusher',
    data: (context): Json => ({
      ...machineBlock(context, {
        power: 'fuel',
        slots: { inputs: 1, outputs: 2 },
        screen: ownScreenId(context),
      }),
      textures: { ...FURNACE_TEXTURES },
      recipes: [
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
      ],
    }),
  },
  {
    id: 'msm_block_pedestal',
    kind: BLOCK_KIND,
    category: 'Blocks',
    title: 'Pedestal',
    description:
      'A stone pedestal that holds one item and shows it turning slowly above its top. Use it with an item to put the item on it and with an empty hand to take it back; it opens no screen. Needs the Fabric mod jar.',
    defaultName: 'pedestal',
    data: (context): Json => ({
      format: 1,
      display_name: displayName(context.path),
      sound_type: 'stone',
      loot: 'self',
      item: { creative_tab: 'minecraft:functional_blocks' },
      model: 'minecraft:block/lodestone',
      components: {
        'msm:breakable': { ...STONE },
        'msm:container': { layout: 'none', size: 1 },
        'msm:display': {
          items: [{ slot: 0, offset: [0.5, 1.25, 0.5], scale: 0.6, spin: 0.25 }],
        },
      },
    }),
  },
  {
    id: 'msm_block_lid_chest',
    kind: BLOCK_KIND,
    category: 'Blocks',
    title: 'Chest with an opening lid',
    description:
      "A wooden chest of 27 slots with an animated lid drawn on top that plays its open animation while a player looks inside. Its geo model <its id>_model and animation set <its id>_animations are reported missing until you add or import them (for example from Blockbench, with an animation named open); it is painted with vanilla's chest picture until you give it your own. Needs the Fabric mod jar.",
    defaultName: 'lid_chest',
    data: (context): Json => ({
      format: 1,
      display_name: displayName(context.path),
      type: 'horizontal',
      sound_type: 'wood',
      loot: 'self',
      item: { creative_tab: 'minecraft:functional_blocks' },
      textures: {
        front: 'minecraft:block/spruce_planks',
        side: 'minecraft:block/spruce_planks',
        top: 'minecraft:block/spruce_planks',
      },
      components: {
        'msm:breakable': { ...WOODEN },
        'msm:container': { layout: 'chest', rows: 3 },
        'msm:display': {
          model: {
            geometry: `${context.id}_model`,
            texture: 'minecraft:entity/chest/normal',
            animations: `${context.id}_animations`,
            play: { open: 'open' },
          },
        },
      },
    }),
  },
];

/** Particles in the hand and a thrown item's trail (ADR 0142 D8). */
const clientItemTemplates: readonly ElementTemplate[] = [
  {
    id: 'msm_item_sparkling_wand',
    kind: ITEM_KIND,
    category: 'Items',
    title: 'Sparkling wand',
    description:
      'A wand that gives off end rod sparkles at the hand of whoever holds it, in first and third person, and on mobs that hold it. Needs the Fabric mod jar.',
    defaultName: 'sparkling_wand',
    data: (context): Json => ({
      format: 1,
      model: 'minecraft:item/blaze_rod',
      display_name: displayName(context.path),
      max_stack_size: 1,
      rarity: 'uncommon',
      creative_tab: 'minecraft:tools_and_utilities',
      components: {
        'msm:held_particles': {
          emitters: [
            {
              particle: 'minecraft:end_rod',
              rate: 0.5,
              offset: [0, 0.4, 0],
              spread: [0.1, 0.1, 0.1],
              motion: [0, 0.01, 0],
            },
          ],
          hand: 'either',
        },
      },
    }),
  },
  {
    id: 'msm_item_trail_throwable',
    kind: ITEM_KIND,
    category: 'Items',
    title: 'Thrown item with a trail',
    description:
      'Thrown like a snowball, it leaves a trail of smoke behind it as it flies and bursts into sparks where it lands. Needs the Fabric mod jar.',
    defaultName: 'smoke_ball',
    data: (context): Json => {
      const hit = ownEvent(context, 'hit');
      return {
        format: 1,
        model: 'minecraft:item/fire_charge',
        display_name: displayName(context.path),
        max_stack_size: 16,
        creative_tab: 'minecraft:combat',
        components: {
          'msm:throwable': {
            speed: 1.5,
            damage: 1,
            after_throw: 'consume',
            sound: 'minecraft:entity.snowball.throw',
            on_hit_entity: { event: hit },
            on_hit_block: { event: hit },
            trail: { particle: 'minecraft:smoke', rate: 2, spread: [0.05, 0.05, 0.05] },
          },
        },
        events: {
          [hit]: {
            actions: [
              { type: 'spawn_particle', particle: 'minecraft:crit', count: 10, spread: 0.3 },
            ],
          },
        },
      };
    },
  },
];

/** A fluid's own fog (ADR 0142 D5). */
const clientFluidTemplates: readonly ElementTemplate[] = [
  {
    id: 'msm_fluid_foggy',
    kind: FLUID_KIND,
    category: 'Fluids',
    title: 'Fluid with its own fog',
    description:
      'A murky green water-like liquid: with your head under its surface the world fades into thick green fog a few blocks away, as it does under water but in its own colour. It uses vanilla water pictures under a green tint until you give it your own. Needs the Fabric mod jar.',
    defaultName: 'bog_water',
    data: (context): Json => {
      const name = displayName(context.path);
      return {
        format: 1,
        behaves_like: 'water',
        flow: { tick_delay: 5, slope_distance: 4, drop_off: 1, infinite: true },
        tint: 0x4a6b2a,
        fog: { colour: 0x2f4a1c, start: 0, end: 6 },
        display_name: name,
        bucket_display_name: `${name} Bucket`,
        textures: {
          still: 'minecraft:block/water_still',
          flowing: 'minecraft:block/water_flow',
          overlay: 'minecraft:block/water_overlay',
          bucket: 'minecraft:item/water_bucket',
        },
      };
    },
  },
];

/** A portal's own overlay and entry sound (ADR 0142 D9). */
const clientPortalTemplates: readonly ElementTemplate[] = [
  {
    id: 'msm_block_portal_own_overlay',
    kind: BLOCK_KIND,
    category: 'Portals',
    title: 'Portal with its own overlay',
    description:
      "A portal to the Nether in a frame of prismarine that tints the screen sea green while you stand in it and chimes as you step in, in place of vanilla's purple swirl, wobble and whoosh. Needs the Fabric mod jar.",
    data: (context): Json => ({
      format: 1,
      display_name: displayName(context.path),
      type: 'portal',
      frame: 'minecraft:prismarine_bricks',
      destination: 'minecraft:the_nether',
      travel: {
        overlay: {
          tint: 0x3fbfa8,
          sound: 'minecraft:block.beacon.activate',
          wobble: false,
        },
      },
      particles: { color: 0x3fbfa8 },
    }),
  },
];

/** The client batch's templates, in picker order. */
export const clientTemplates = Object.freeze({
  screens: screenTemplates,
  blocks: clientBlockTemplates,
  items: clientItemTemplates,
  fluids: clientFluidTemplates,
  portals: clientPortalTemplates,
});
