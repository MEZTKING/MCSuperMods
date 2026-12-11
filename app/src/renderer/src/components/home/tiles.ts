/**
 * Home's "Make something" tiles (ADR 0083 D2, ADR 0086 D8, ADR 0091 D4, ADR 0101 D4, ADR 0119 D11,
 * ADR 0117 D3)
 * under their headings,
 * and what each opens: "Surprise me", Creator flows by flow id (the library's starters with
 * `creator`), other library starters by id, the Rule book, the picture painter or the AI helper.
 * A tile whose flows and starters are all unavailable on the project's target is hidden.
 * Pure: no DOM, so it runs in Node tests.
 *
 * @packageDocumentation
 */

import { BRING_IN_TILE } from './bring-in-tile';
import { CHANGE_MINECRAFT_TILE } from './change-minecraft-tile';

// ---------------------------------------------------------------------------------------------
// Very easy picks (ADR 0101 D4): the new kinds of block and item that "Make a block" and "Make
// an item" offer, in plain words and without ids. Each pick opens a Creator flow; a pick whose
// flow the library does not have (or the target cannot make) is not shown.
// ---------------------------------------------------------------------------------------------

/** One pick of a Home tile's chooser: a Creator flow under plain words. */
export interface VeryEasyPick {
  /** Stable id; the card's test id stays the flow's (`creator-flow-<flowId>`). */
  readonly id: string;
  /** The Creator flow (a library starter id) the pick opens. */
  readonly flowId: string;
  /** The card's words. */
  readonly label: string;
  /** One short sentence under the label. */
  readonly sentence: string;
}

/** The new kinds of block "Make a block" offers (ADR 0101 D4, plan "Very easy wording"). */
export const MAKE_BLOCK_PICKS: readonly VeryEasyPick[] = [
  {
    id: 'lights',
    flowId: 'lights',
    label: 'Lights',
    sentence: 'Torches, lanterns, chains and candles.',
  },
  { id: 'bed', flowId: 'bed', label: 'Bed', sentence: 'A bed or sleeping bag.' },
  { id: 'cake', flowId: 'cake', label: 'Cake', sentence: 'Eat it a slice at a time.' },
  {
    id: 'sign',
    flowId: 'wood-set',
    label: 'Sign',
    sentence: 'Write on it. Comes with a whole set of wood.',
  },
  {
    id: 'berry-bush',
    flowId: 'crop',
    label: 'Bush with berries',
    sentence: 'A plant to grow and pick. Choose "Bush with berries".',
  },
  {
    id: 'copper',
    flowId: 'copper-set',
    label: 'Ages like copper',
    sentence: 'Blocks that slowly turn green, and stay as they are when waxed.',
  },
  // Vanilla parity 3 (ADR 0112 D2, plan "Very easy wording"; B518).
  {
    id: 'cave-plants',
    flowId: 'cave-plants',
    label: 'Grows in long strands',
    sentence: 'Vines with glowing berries, kelp, or a moss that spreads over any side.',
  },
  {
    id: 'desert-plants',
    flowId: 'desert-plants',
    label: 'Grows tall like sugar cane',
    sentence: 'Cane, cactus, bamboo, or a leaf that tips when you stand on it.',
  },
  {
    id: 'flower-pot',
    flowId: 'flower-pot',
    label: 'A flower pot',
    sentence: 'A pot of your own for the flowers you pick.',
  },
];

/** The new kinds of item "Make an item" offers (ADR 0101 D4). */
export const MAKE_ITEM_PICKS: readonly VeryEasyPick[] = [
  {
    id: 'bag',
    flowId: 'backpack',
    label: 'A bag that holds things',
    sentence: 'Opens when you right-click it.',
  },
];

/**
 * The five worlds "Make a world" offers (ADR 0119 D11, plan "Very easy wording"), in order. The
 * last is the bridge to Skyblock: its tile hands over to that flow once the library has it
 * ({@link SKYBLOCK_HAND_OVER}).
 */
export const MAKE_WORLD_PICKS: readonly VeryEasyPick[] = [
  {
    id: 'islands',
    flowId: 'world-islands',
    label: 'Islands',
    sentence: 'Islands in the sea, as big as you like.',
  },
  {
    id: 'mountains',
    flowId: 'world-mountains',
    label: 'Tall mountains',
    sentence: 'Towering peaks with snow on top.',
  },
  {
    id: 'one-biome',
    flowId: 'world-one-biome',
    label: 'One biome everywhere',
    sentence: 'A whole world of one biome, such as an endless cherry grove.',
  },
  {
    id: 'caves',
    flowId: 'world-caves',
    label: 'Caves only',
    sentence: 'Caverns and tunnels, lit by glowing rock.',
  },
  {
    id: 'empty-sky',
    flowId: 'world-empty-sky',
    label: 'Empty sky with a start island',
    sentence: 'Nothing but sky. The start island comes with Skyblock.',
  },
];

/**
 * The eight games "Make a game" offers (ADR 0117 D2, D3, plan "Creator flows, Very easy picks and
 * Try it grounds"), in order, each a flow of the library's Creator group `games`.
 */
export const MAKE_GAME_PICKS: readonly VeryEasyPick[] = [
  {
    id: 'skyblock',
    flowId: 'skyblock',
    label: 'Skyblock',
    sentence: 'Start on a small island with a chest, in an empty sky.',
  },
  {
    id: 'one-block',
    flowId: 'one-block',
    label: 'One block',
    sentence: 'One magic block that turns into the next each time you break it.',
  },
  {
    id: 'sky-islands',
    flowId: 'sky-islands',
    label: 'Sky islands',
    sentence: 'A world of islands floating in the sky.',
  },
  {
    id: 'lucky-block',
    flowId: 'lucky-block',
    label: 'Lucky block',
    sentence: 'A block that does something random when you break it.',
  },
  {
    id: 'adventure-map',
    flowId: 'adventure-map',
    label: 'Adventure map',
    sentence: 'A map with a welcome, checkpoints and goals.',
  },
  {
    id: 'arena-game',
    flowId: 'arena-game',
    label: 'Arena game',
    sentence: 'Teams, points and rounds in an arena.',
  },
  { id: 'race', flowId: 'race', label: 'Race', sentence: 'A timed race through checkpoints.' },
  {
    id: 'goals',
    flowId: 'goals',
    label: 'Goals',
    sentence: 'A list of goals in the advancements screen.',
  },
];

/**
 * The hand-over of "Empty sky with a start island" (ADR 0119 D11): once the library has the
 * game modes plan's Skyblock flow (ADR 0114), "Make a world" offers that flow in its place.
 */
export const SKYBLOCK_HAND_OVER: Readonly<Record<string, string>> = {
  'world-empty-sky': 'skyblock',
};

/** The flow ids of `picks`, in order, without repeats. */
export function pickFlowIds(picks: readonly VeryEasyPick[]): string[] {
  return [...new Set(picks.map((pick) => pick.flowId))];
}

/** The pick of `flowId` among the tile picks, or `undefined`. */
export function veryEasyPickOf(
  flowId: string,
  picks: readonly VeryEasyPick[] = [
    ...MAKE_BLOCK_PICKS,
    ...MAKE_ITEM_PICKS,
    ...MAKE_WORLD_PICKS,
    ...MAKE_GAME_PICKS,
  ],
): VeryEasyPick | undefined {
  return picks.find((pick) => pick.flowId === flowId);
}

/** A chooser's World designer choice (ADR 0139 D10): a new design from a preset. */
export interface DesignerChoice {
  readonly title: string;
  readonly sentence: string;
  /** The preset the design starts from (the designer's `presets.ts`). */
  readonly presetId: string;
}

/** **Design my own world**, first under **Make a world** (ADR 0139 D10; B927). */
export const DESIGN_MY_OWN_WORLD: DesignerChoice = {
  title: 'Design my own world',
  sentence: 'Shape its land, seas, mountains, biomes and caves on a live map.',
  presetId: 'blank',
};

/** What a tile opens. */
export type MakeTileAction =
  /**
   * The Creator with these flows (one flow opens it directly; several open a chooser), or, with
   * `starterIds` (library starters that are not Creator flows), a chooser of flows and starters
   * where a starter is added to the mod at once (ADR 0086 D8).
   */
  | {
      readonly type: 'flows';
      readonly flowIds: readonly string[];
      readonly starterIds?: readonly string[];
      /**
       * Plain words for some of the flows' cards (ADR 0101 D4): the Creator's picker shows a
       * pick's label and sentence on its flow's card.
       */
      readonly picks?: readonly VeryEasyPick[];
      /**
       * A first choice that makes a new world design from this preset and opens the World
       * designer (ADR 0139 D10), shown when the designer is available ({@link
       * TileAvailability.designer}).
       */
      readonly designer?: DesignerChoice;
      /**
       * Flows offered in place of others once available (ADR 0119 D11): flow id to the flow
       * that replaces it, in its place in the order. A replacement that is not available
       * leaves the flow as it is.
       */
      readonly replacedBy?: Readonly<Record<string, string>>;
    }
  /** "Surprise me": a random mod (ADR 0086). */
  | { readonly type: 'surprise' }
  /** The project's Rule book (created on first use). */
  | { readonly type: 'rules' }
  /** The picture painter, for a new picture. */
  | { readonly type: 'paint' }
  /** The AI helper's Build mode. */
  | { readonly type: 'ai' }
  /** Change something in Minecraft (ADR 0150 D12): the picker of Minecraft's own files. */
  | { readonly type: 'minecraft-texture' }
  /** Copy a building (ADR 0145 D1): the dialog of its four sources. */
  | { readonly type: 'copy-building' }
  /** Convert a world (ADR 0146): Java to Bedrock, Bedrock to Java, or another Java version. */
  | { readonly type: 'convert-world' }
  /** Bring in a pack or mod (ADR 0151 D1): the dialog of its four sources; needs no mod. */
  | { readonly type: 'bring-in' };

/** The headings Home groups its tiles under, in order (ADR 0086 D8). */
export const TILE_GROUPS = [
  { id: 'start', title: 'Start here' },
  { id: 'blocks', title: 'Blocks and items' },
  { id: 'creatures', title: 'Creatures' },
  { id: 'vehicles', title: 'Vehicles' },
  { id: 'magic', title: 'Magic' },
  { id: 'worlds', title: 'Worlds' },
  { id: 'games', title: 'Games' },
  { id: 'looks', title: 'Looks and sounds' },
  { id: 'more', title: 'Rules and help' },
] as const;

/** A tile group id. */
export type TileGroup = (typeof TILE_GROUPS)[number]['id'];

/** One "Make something" tile. */
export interface MakeTile {
  /** Stable id; the tile's test id is `home-tile-<id>`. */
  readonly id: string;
  /** The tile's words. */
  readonly label: string;
  /** One short sentence under the label. */
  readonly sentence: string;
  /** The heading the tile sits under. */
  readonly group: TileGroup;
  readonly action: MakeTileAction;
}

const flows = (...flowIds: string[]): MakeTileAction => ({ type: 'flows', flowIds });
/** A flows action with Very easy picks: `flowIds` then the picks' flows, without repeats. */
const withPicks = (flowIds: string[], picks: readonly VeryEasyPick[]): MakeTileAction => ({
  type: 'flows',
  flowIds: [...new Set([...flowIds, ...pickFlowIds(picks)])],
  picks,
});
const choices = (flowIds: string[], starterIds: string[]): MakeTileAction => ({
  type: 'flows',
  flowIds,
  starterIds,
});

/**
 * The vehicle flows "Make a vehicle" offers (ADR 0091 D4), in the order of its "What kind?"
 * picker: Car, Tank, Plane and Boat. The Creator opens on its flow picker with just these four
 * cards (`creator-flow-<id>`); each flow asks the name first and makes the vehicle with its
 * defaults when nothing else is changed.
 */
export const VEHICLE_FLOW_IDS = ['vehicle-car', 'vehicle-tank', 'vehicle-plane', 'vehicle-boat'];

/**
 * The Creator flow "Make a trader" opens (ADR 0101 D2, D4): the library's Wandering merchant
 * flow, whose questions are "What does it sell?" (an item, then "For how many emeralds?"),
 * "What does it look like?" and "What is it called?". The tile is hidden while the library has
 * no such flow.
 */
export const TRADER_FLOW_ID = 'wandering-merchant';

/** The tiles, in the order Home shows them (ADR 0083 D2, ADR 0086 D8). */
export const MAKE_TILES: readonly MakeTile[] = [
  {
    id: 'surprise',
    label: 'Surprise me',
    sentence: 'Not sure what to make? Get a random mod to start from.',
    group: 'start',
    action: { type: 'surprise' },
  },
  BRING_IN_TILE,
  {
    id: 'block',
    label: 'Make a block',
    sentence: 'A new block, ore, stone, light, bed, cake, sign, plant or liquid.',
    group: 'blocks',
    // The Very easy picks (ADR 0101 D4) follow the first three; flows not in the library are hidden.
    action: withPicks(['simple-block', 'custom_ore', 'stone-set', 'fluid'], MAKE_BLOCK_PICKS),
  },
  {
    id: 'machine',
    label: 'Make a chest or machine',
    sentence: 'A crate that stores things, or a machine that cooks or grinds.',
    group: 'blocks',
    action: flows('storage-crate', 'machine'),
  },
  {
    id: 'item',
    label: 'Make an item',
    sentence: 'Something to throw, a totem that saves you, wings or a bag.',
    group: 'blocks',
    action: withPicks(['throwable', 'totem', 'glider'], MAKE_ITEM_PICKS),
  },
  {
    id: 'tool',
    label: 'Make a tool or weapon',
    sentence: 'A sword, a whole set of tools, or a new enchantment.',
    group: 'blocks',
    action: flows('weapon', 'gear-set', 'enchantment'),
  },
  {
    id: 'armour',
    label: 'Make armour',
    sentence: 'Helmet, chestplate, leggings and boots, or an armour trim.',
    group: 'blocks',
    action: flows('gear-set', 'armour-trim'),
  },
  {
    id: 'food',
    label: 'Make food',
    sentence: 'Something to eat or drink.',
    group: 'blocks',
    action: flows('food', 'consumable'),
  },
  {
    id: 'plant',
    label: 'Make a plant or tree',
    sentence: 'A crop to grow, a tree, or a whole set of wood.',
    group: 'blocks',
    action: flows('crop', 'tree', 'wood-set'),
  },
  {
    id: 'recipe',
    label: 'Make a recipe',
    sentence: 'Ready-made crafting, smelting and stonecutting recipes to change.',
    group: 'blocks',
    action: choices([], ['recipe_pack']),
  },
  {
    id: 'mob',
    label: 'Make a mob',
    sentence: 'A new creature, a flying or swimming one, or a boss.',
    group: 'creatures',
    action: flows('custom_mob', 'flying-mob', 'water-mob', 'boss'),
  },
  {
    id: 'pet',
    label: 'Make a pet or animal',
    sentence: 'A pet to tame, a farm animal or something to ride.',
    group: 'creatures',
    action: flows('pet', 'farm-animal', 'mount'),
  },
  {
    id: 'trader',
    label: 'Make a trader',
    sentence: 'A mob that trades, a villager job, or new villager clothes.',
    group: 'creatures',
    action: flows(TRADER_FLOW_ID, 'village-job', 'villager-look'),
  },
  {
    id: 'vehicle',
    label: 'Make a vehicle',
    sentence: 'Cars, tanks, planes and boats you can drive.',
    group: 'vehicles',
    action: flows(...VEHICLE_FLOW_IDS),
  },
  {
    id: 'potion',
    label: 'Make a potion or effect',
    sentence: 'A potion to brew or a new effect.',
    group: 'magic',
    action: flows('potion', 'status-effect'),
  },
  {
    id: 'sparkles',
    label: 'Make sparkles',
    sentence: 'Particles of your own around a block or from an item.',
    group: 'magic',
    action: flows('particle'),
  },
  {
    id: 'wand',
    label: 'Make a magic wand',
    sentence: 'A wand to heal, throw you up, call lightning or give an effect.',
    group: 'magic',
    action: flows('scripted-item'),
  },
  {
    id: 'world',
    label: 'Make a world',
    sentence: 'Islands, tall mountains, one biome, caves, empty sky, or a biome.',
    group: 'worlds',
    // Design my own world first (ADR 0139 D10), then the five worlds (ADR 0119 D11) with their
    // Very easy words, the Dimension flow and the Custom biome starter, which this tile offered
    // before.
    action: {
      type: 'flows',
      designer: DESIGN_MY_OWN_WORLD,
      flowIds: [...pickFlowIds(MAKE_WORLD_PICKS), 'dimension'],
      starterIds: ['custom_biome'],
      picks: MAKE_WORLD_PICKS,
      replacedBy: SKYBLOCK_HAND_OVER,
    },
  },
  {
    id: 'portal',
    label: 'Make a portal',
    sentence: 'A portal frame, or a whole new world to travel to.',
    group: 'worlds',
    action: flows('portal', 'dimension'),
  },
  {
    id: 'building',
    label: 'Make a building',
    sentence: 'A small village of huts and lamp posts that appears in forests.',
    group: 'worlds',
    action: flows('jigsaw_structure'),
  },
  {
    id: 'copy-building',
    label: 'Copy a building',
    sentence: 'From a schematic, a world, a model or photos.',
    group: 'worlds',
    action: { type: 'copy-building' },
  },
  {
    id: 'convert-world',
    label: 'Convert a world',
    sentence: 'Java to Bedrock, Bedrock to Java, or to another Java version.',
    group: 'worlds',
    action: { type: 'convert-world' },
  },
  {
    id: 'drops',
    label: 'Change drops and trades',
    sentence: 'An extra drop from a mob, block or chest, or a villager trade.',
    group: 'worlds',
    action: flows('extra-drop', 'villager-trade'),
  },
  {
    id: 'game',
    label: 'Make a game',
    sentence: 'Skyblock, one block, lucky block, adventure map, race and more.',
    group: 'games',
    // The eight games (ADR 0117 D3) with their Very easy words.
    action: withPicks([], MAKE_GAME_PICKS),
  },
  {
    id: 'looks',
    label: 'Change how Minecraft looks',
    sentence: 'A new skin for a wolf, cat or pig, or a new look for an item.',
    group: 'looks',
    action: choices(['mob-skin'], ['resource_pack']),
  },
  CHANGE_MINECRAFT_TILE,
  {
    id: 'painting',
    label: 'Make a painting or pattern',
    sentence: 'A painting of your own, a banner pattern or a pot picture.',
    group: 'looks',
    action: flows('painting', 'banner-pattern', 'pot-pattern'),
  },
  {
    id: 'sound',
    label: 'Make a sound or music',
    sentence: 'A music disc with your own song, or a goat horn call.',
    group: 'looks',
    action: flows('music-disc-item', 'goat-horn'),
  },
  {
    id: 'paint',
    label: 'Paint a picture',
    sentence: 'Draw a new picture, pixel by pixel.',
    group: 'looks',
    action: { type: 'paint' },
  },
  {
    id: 'commands',
    label: 'Make your mod do something',
    sentence: 'A command to type, a creative tab, or a setting for each world.',
    group: 'more',
    action: flows('custom-command', 'creative-tab', 'game-rule'),
  },
  {
    id: 'rules',
    label: 'Make things happen',
    sentence: 'Rules: when something happens, do something. No code needed.',
    group: 'more',
    action: { type: 'rules' },
  },
  {
    id: 'ai',
    label: 'Build with the AI helper',
    sentence: 'Say what you want and let the AI helper build it.',
    group: 'more',
    action: { type: 'ai' },
  },
];

/** What decides which tiles show. */
export interface TileAvailability {
  /** Whether the Creator flow can be used on the project's target. */
  flowAvailable(flowId: string): boolean;
  /** Whether a library starter (not a flow) can be added on the project's target. */
  starterAvailable?(starterId: string): boolean;
  /** Whether "Surprise me" can make anything (default: yes). */
  surprise?: boolean;
  /** Whether the project can hold rule books (the rules kind is registered). */
  rules: boolean;
  /** Whether the AI helper is available. */
  ai: boolean;
  /**
   * Whether the World designer can be used: the world design kind is registered and the target
   * has its facts (ADR 0139 D10, D11). Default: no.
   */
  designer?: boolean;
}

/** A shown tile, with the flows it offers on this target (for flow tiles). */
export interface ShownTile {
  readonly tile: MakeTile;
  /** The available flows, in the tile's order (empty for the other tiles). */
  readonly flowIds: readonly string[];
  /** The available starters of a flows tile, in the tile's order (usually empty). */
  readonly starterIds: readonly string[];
  /** The tile's World designer choice when the designer is available (ADR 0139 D10). */
  readonly designer?: DesignerChoice;
}

/**
 * The tiles Home shows: flow tiles with at least one available flow or starter, and the others
 * when on.
 */
export function shownTiles(
  availability: TileAvailability,
  tiles: readonly MakeTile[] = MAKE_TILES,
): ShownTile[] {
  const out: ShownTile[] = [];
  for (const tile of tiles) {
    switch (tile.action.type) {
      case 'flows': {
        const replacedBy = tile.action.replacedBy ?? {};
        const offered = tile.action.flowIds.map((id) => {
          const replacement = replacedBy[id];
          return replacement !== undefined && availability.flowAvailable(replacement)
            ? replacement
            : id;
        });
        const flowIds = [...new Set(offered)].filter((id) => availability.flowAvailable(id));
        const starterIds = (tile.action.starterIds ?? []).filter(
          (id) => availability.starterAvailable?.(id) ?? false,
        );
        const designer =
          tile.action.designer !== undefined && availability.designer === true
            ? tile.action.designer
            : undefined;
        if (flowIds.length + starterIds.length > 0 || designer !== undefined) {
          out.push({ tile, flowIds, starterIds, ...(designer === undefined ? {} : { designer }) });
        }
        break;
      }
      case 'surprise':
        if (availability.surprise ?? true) out.push({ tile, flowIds: [], starterIds: [] });
        break;
      case 'rules':
        if (availability.rules) out.push({ tile, flowIds: [], starterIds: [] });
        break;
      case 'ai':
        if (availability.ai) out.push({ tile, flowIds: [], starterIds: [] });
        break;
      default:
        out.push({ tile, flowIds: [], starterIds: [] });
    }
  }
  return out;
}
