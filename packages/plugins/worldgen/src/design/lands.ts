/**
 * Land kinds of my own (ADR 0139 D6; B920 S4): biomes the design writes itself, whose ores and
 * structures act in this World Type only. Each is MSM's own biome file from one of MSM's own look
 * presets (its climate, colours, spawns by vanilla mob id and features by vanilla placed feature
 * id; never a copied biome file):
 *
 * - **Features** per decoration step in the target's vanilla order (`vanillaFeatureOrder`), so the
 *   game's feature sorter finds no cycle with vanilla biomes; an id the target does not have is
 *   left out. Own placed features (an ore's "more" or "fewer") come after every vanilla one of
 *   their step, as the game puts an added feature.
 * - **Ores** (`designer.ores`): none leaves an ore's placed features out; normal keeps them; more
 *   keeps them and adds an own placed feature over the ore's configured feature by id; fewer
 *   replaces them with an own placed feature that runs fewer times.
 * - **Carvers** (`designer.carvers`) when the land's switch is on.
 * - **Structures**: an entry for the land's biome in each chosen structure's `has_structure`
 *   biome tag (`replace: false`; `designer.structures`). The tag is global, but the biome exists
 *   only in this World Type, so nothing else changes.
 */
import type { DesignerBiome, DesignerOre, Json, OutputFile } from '@msm/plugin-api';
import { dataPath } from '../lowering/paths';
import type { DesignContext, JsonObject } from './context';
import type { WorldDesignLook, WorldDesignOre, WorldDesignOwnLand } from './types';

/** One of MSM's own looks for a land kind of my own. */
export interface LandLook {
  readonly temperature: number;
  readonly downfall: number;
  readonly precipitation: boolean;
  readonly water: number;
  readonly grass: number;
  readonly foliage: number;
  readonly sky: number;
  readonly fog: number;
  readonly waterFog: number;
  /** The top block when the land names none; grass needs no rule of its own. */
  readonly top: string;
  /** The block under the top. */
  readonly under: string;
  /** The climate class the allocator sorts it by (the facts' rule from the temperature). */
  readonly climate: DesignerBiome['climate'];
  readonly dry: boolean;
  /** Vanilla placed features by id, in any order (the target's order is applied). */
  readonly features: readonly string[];
  /** Vanilla creatures by id, with a weight. */
  readonly creatures: readonly (readonly [string, number])[];
}

/** Features every look has: rocks, dirt and gravel in the stone, springs, rooms, geodes, frost. */
const COMMON_FEATURES = [
  'minecraft:amethyst_geode',
  'minecraft:monster_room',
  'minecraft:monster_room_deep',
  'minecraft:ore_dirt',
  'minecraft:ore_gravel',
  'minecraft:ore_granite_upper',
  'minecraft:ore_granite_lower',
  'minecraft:ore_diorite_upper',
  'minecraft:ore_diorite_lower',
  'minecraft:ore_andesite_upper',
  'minecraft:ore_andesite_lower',
  'minecraft:ore_tuff',
  'minecraft:disk_sand',
  'minecraft:disk_clay',
  'minecraft:disk_gravel',
  'minecraft:spring_water',
  'minecraft:spring_lava',
  'minecraft:glow_lichen',
  'minecraft:freeze_top_layer',
];

const MONSTERS: readonly (readonly [string, number])[] = [
  ['minecraft:spider', 100],
  ['minecraft:zombie', 95],
  ['minecraft:skeleton', 100],
  ['minecraft:creeper', 100],
  ['minecraft:enderman', 10],
];
const FARM: readonly (readonly [string, number])[] = [
  ['minecraft:sheep', 12],
  ['minecraft:pig', 10],
  ['minecraft:chicken', 10],
  ['minecraft:cow', 8],
];

/** The climate class of a temperature, by the facts' rule (ADR 0139 D11). */
const climateOf = (temperature: number): DesignerBiome['climate'] =>
  temperature <= 0
    ? 'frozen'
    : temperature < 0.3
      ? 'cold'
      : temperature < 0.95
        ? 'temperate'
        : 'warm';

function look(
  temperature: number,
  downfall: number,
  colours: { water: number; grass: number; foliage: number; sky: number },
  ground: { top: string; under: string },
  features: readonly string[],
  creatures: readonly (readonly [string, number])[],
  precipitation = true,
): LandLook {
  return {
    temperature,
    downfall,
    precipitation,
    water: colours.water,
    grass: colours.grass,
    foliage: colours.foliage,
    sky: colours.sky,
    fog: 12638463,
    waterFog: 329011,
    top: ground.top,
    under: ground.under,
    climate: climateOf(temperature),
    dry: !precipitation,
    features,
    creatures,
  };
}

const GRASS = { top: 'minecraft:grass_block', under: 'minecraft:dirt' };
const WATER = 4159204;

/** MSM's own looks, by name (`::msm::world_design::LandLook`). */
const LOOKS: Readonly<Record<WorldDesignLook, LandLook>> = {
  plains: look(
    0.8,
    0.4,
    { water: WATER, grass: 9551193, foliage: 7842607, sky: 7907327 },
    GRASS,
    [
      'minecraft:trees_plains',
      'minecraft:flower_plains',
      'minecraft:patch_grass_plain',
      'minecraft:patch_sugar_cane',
      'minecraft:patch_pumpkin',
    ],
    [...FARM, ['minecraft:horse', 5]],
  ),
  forest: look(
    0.7,
    0.8,
    { water: WATER, grass: 7979098, foliage: 5877296, sky: 7972607 },
    GRASS,
    [
      'minecraft:trees_birch_and_oak_leaf_litter',
      'minecraft:forest_flowers',
      'minecraft:flower_default',
      'minecraft:patch_grass_forest',
      'minecraft:brown_mushroom_normal',
      'minecraft:red_mushroom_normal',
      'minecraft:patch_pumpkin',
      'minecraft:patch_sugar_cane',
    ],
    [...FARM, ['minecraft:wolf', 5]],
  ),
  taiga: look(
    0.25,
    0.8,
    { water: 4020182, grass: 8828517, foliage: 6851427, sky: 8233983 },
    GRASS,
    [
      'minecraft:trees_taiga',
      'minecraft:patch_large_fern',
      'minecraft:patch_grass_taiga_2',
      'minecraft:brown_mushroom_taiga',
      'minecraft:red_mushroom_taiga',
      'minecraft:patch_berry_common',
      'minecraft:patch_sugar_cane',
    ],
    [...FARM, ['minecraft:wolf', 8], ['minecraft:fox', 8]],
  ),
  snowy: look(
    0,
    0.5,
    { water: 3750089, grass: 8434839, foliage: 6332795, sky: 8364543 },
    GRASS,
    ['minecraft:trees_snowy', 'minecraft:patch_grass_normal'],
    [
      ['minecraft:rabbit', 10],
      ['minecraft:polar_bear', 1],
    ],
  ),
  desert: look(
    2,
    0,
    { water: WATER, grass: 12564309, foliage: 10387789, sky: 7254527 },
    { top: 'minecraft:sand', under: 'minecraft:sandstone' },
    [
      'minecraft:patch_dry_grass_desert',
      'minecraft:patch_dead_bush_2',
      'minecraft:patch_sugar_cane_desert',
      'minecraft:patch_cactus_desert',
    ],
    [
      ['minecraft:rabbit', 4],
      ['minecraft:camel', 1],
    ],
    false,
  ),
  savanna: look(
    2,
    0,
    { water: WATER, grass: 12564309, foliage: 10387789, sky: 7254527 },
    GRASS,
    ['minecraft:trees_savanna', 'minecraft:patch_grass_savanna', 'minecraft:flower_default'],
    [...FARM, ['minecraft:horse', 1], ['minecraft:donkey', 1]],
    false,
  ),
  jungle: look(
    0.95,
    0.9,
    { water: WATER, grass: 5876707, foliage: 3193612, sky: 7842047 },
    GRASS,
    [
      'minecraft:trees_jungle',
      'minecraft:bamboo_light',
      'minecraft:flower_warm',
      'minecraft:patch_grass_jungle',
      'minecraft:vines',
      'minecraft:patch_melon',
    ],
    [...FARM, ['minecraft:parrot', 40], ['minecraft:ocelot', 2]],
  ),
  swamp: look(
    0.8,
    0.9,
    { water: 6388580, grass: 6975545, foliage: 6975545, sky: 7907327 },
    GRASS,
    [
      'minecraft:trees_swamp',
      'minecraft:flower_swamp',
      'minecraft:patch_grass_normal',
      'minecraft:patch_dead_bush',
      'minecraft:patch_waterlily',
      'minecraft:brown_mushroom_swamp',
      'minecraft:red_mushroom_swamp',
      'minecraft:patch_sugar_cane_swamp',
      'minecraft:seagrass_swamp',
    ],
    [...FARM, ['minecraft:frog', 10]],
  ),
  badlands: look(
    2,
    0,
    { water: WATER, grass: 9470285, foliage: 10387789, sky: 7254527 },
    { top: 'minecraft:red_sand', under: 'minecraft:terracotta' },
    [
      'minecraft:patch_grass_badlands',
      'minecraft:patch_dry_grass_badlands',
      'minecraft:patch_dead_bush_badlands',
      'minecraft:patch_sugar_cane_badlands',
      'minecraft:patch_cactus_decorated',
    ],
    [['minecraft:armadillo', 6]],
    false,
  ),
  cherry: look(
    0.5,
    0.8,
    { water: 6141935, grass: 11983713, foliage: 11983713, sky: 8103167 },
    GRASS,
    ['minecraft:trees_cherry', 'minecraft:flower_cherry', 'minecraft:patch_grass_plain'],
    [...FARM, ['minecraft:rabbit', 4]],
  ),
};

/** A look by name; an unknown name reads as plains. */
export function lookOf(name: string | undefined): LandLook {
  return LOOKS[(name ?? 'plains') as WorldDesignLook] ?? LOOKS.plains;
}

/** Every look's own feature ids (for the tests: each resolves on every target). */
export const LOOK_FEATURES: readonly string[] = [
  ...new Set([...COMMON_FEATURES, ...Object.values(LOOKS).flatMap((entry) => entry.features)]),
];

/**
 * MSM's own placement for an ore's "more" or "fewer" (how often a chunk, and between which
 * heights): numbers of MSM's own choosing, about where each ore is found, never copied.
 */
const ORE_PLACEMENT: Readonly<
  Record<DesignerOre, { more: number; fewer: number; height: JsonObject }>
> = {
  coal: { more: 16, fewer: 6, height: uniform({ absolute: 0 }, { absolute: 192 }) },
  iron: { more: 10, fewer: 4, height: trapezoid({ absolute: -24 }, { absolute: 56 }) },
  copper: { more: 12, fewer: 4, height: trapezoid({ absolute: -16 }, { absolute: 112 }) },
  gold: { more: 4, fewer: 1, height: trapezoid({ absolute: -64 }, { absolute: 32 }) },
  redstone: { more: 6, fewer: 2, height: uniform({ above_bottom: 0 }, { absolute: 15 }) },
  lapis: { more: 2, fewer: 1, height: trapezoid({ absolute: -32 }, { absolute: 32 }) },
  diamond: { more: 6, fewer: 2, height: trapezoid({ above_bottom: -80 }, { above_bottom: 80 }) },
  emerald: { more: 6, fewer: 2, height: trapezoid({ absolute: -16 }, { absolute: 320 }) },
};

function uniform(low: JsonObject, high: JsonObject): JsonObject {
  return { type: 'minecraft:uniform', min_inclusive: low, max_inclusive: high };
}
function trapezoid(low: JsonObject, high: JsonObject): JsonObject {
  return { type: 'minecraft:trapezoid', min_inclusive: low, max_inclusive: high };
}

const ORES: readonly WorldDesignOre[] = [
  'coal',
  'iron',
  'copper',
  'gold',
  'redstone',
  'lapis',
  'diamond',
  'emerald',
];

/** The step (index into `featureSteps`) of each vanilla placed feature, by the target's order. */
function stepIndex(ctx: DesignContext): Map<string, number> {
  const steps = ctx.target.worldgen.featureSteps;
  const order = ctx.target.worldgen.vanillaFeatureOrder ?? {};
  const out = new Map<string, number>();
  steps.forEach((name, index) => {
    for (const id of order[name] ?? []) if (!out.has(id)) out.set(id, index);
  });
  return out;
}

/** The position of each vanilla placed feature within its step, by the target's order. */
function positions(ctx: DesignContext): Map<string, number> {
  const order = ctx.target.worldgen.vanillaFeatureOrder ?? {};
  const out = new Map<string, number>();
  for (const ids of Object.values(order)) {
    ids.forEach((id, index) => {
      out.set(id, index);
    });
  }
  return out;
}

/** The own placed feature id of a land's ore: `<ns>:<path>/<land>/ore_<ore>`. */
export const landOreId = (ctx: DesignContext, land: string, ore: string): string =>
  ctx.own(`${land}/ore_${ore}`);

/** What one land kind of my own lowers to. */
interface LandOutput {
  readonly biome: OutputFile;
  readonly placed: OutputFile[];
  readonly tags: { tag: string; biome: string }[];
}

function lowerLand(ctx: DesignContext, land: WorldDesignOwnLand): LandOutput {
  const style = lookOf(land.look);
  const stepOf = stepIndex(ctx);
  const at = positions(ctx);
  const stepCount = ctx.target.worldgen.featureSteps.length;
  const vanilla: string[][] = Array.from({ length: stepCount }, () => []);
  const own: string[][] = Array.from({ length: stepCount }, () => []);
  const placed: OutputFile[] = [];
  const keep = (id: string): void => {
    const step = stepOf.get(id);
    if (step !== undefined && !vanilla[step]?.includes(id)) vanilla[step]?.push(id);
  };
  for (const id of [...COMMON_FEATURES, ...style.features]) keep(id);
  for (const ore of ORES) {
    const entries = ctx.designer.ores[ore] ?? [];
    const amount = land.ores?.[ore] ?? 'normal';
    if (amount === 'normal' || amount === 'more') for (const entry of entries) keep(entry.placed);
    if ((amount === 'more' || amount === 'fewer') && entries.length > 0) {
      const first = entries[0] as { placed: string; feature: string };
      const placement = ORE_PLACEMENT[ore];
      const count = land.ore_counts?.[ore] ?? placement[amount];
      const id = landOreId(ctx, land.id, ore);
      placed.push(
        ctx.worldgen('placed_feature', `${land.id}/ore_${ore}`, {
          feature: first.feature,
          placement: [
            { type: 'minecraft:count', count },
            { type: 'minecraft:in_square' },
            { type: 'minecraft:height_range', height: structuredClone(placement.height) },
            { type: 'minecraft:biome' },
          ],
        }),
      );
      const step = stepOf.get(first.placed);
      if (step !== undefined) own[step]?.push(id);
    }
  }
  const features = vanilla.map((ids, step) => [
    ...[...ids].sort((a, b) => (at.get(a) ?? 0) - (at.get(b) ?? 0)),
    ...(own[step] ?? []),
  ]);
  while (features.length > 0 && (features[features.length - 1] as string[]).length === 0) {
    features.pop();
  }
  const attributes: JsonObject = {};
  const names = ctx.target.worldgen.biomeAttributes;
  const known = new Set(ctx.target.worldgen.environmentAttributes ?? []);
  const put = (key: string | undefined, value: Json): void => {
    if (key !== undefined && (known.size === 0 || known.has(key))) attributes[key] = value;
  };
  if (names !== undefined) {
    put(names.skyColour, style.sky);
    put(names.naturalMobSpawns, {
      spawns_by_category: {
        creature: style.creatures.map(([type, weight]) => spawn(type, weight)),
        monster: MONSTERS.map(([type, weight]) => spawn(type, weight)),
      },
      spawn_costs: {},
    });
  }
  const data: JsonObject = {
    has_precipitation: style.precipitation,
    temperature: style.temperature,
    downfall: style.downfall,
    effects: { water_color: style.water, grass_color: style.grass, foliage_color: style.foliage },
    carvers: land.carvers ? [...ctx.designer.carvers] : [],
    features,
  };
  if (Object.keys(attributes).length > 0) data.attributes = attributes;
  const biome = ctx.own(land.id);
  const structures = new Map(ctx.designer.structures.map((entry) => [entry.id, entry.biomeTag]));
  const tags: { tag: string; biome: string }[] = [];
  for (const structure of land.structures ?? []) {
    const tag = structures.get(structure);
    if (tag !== undefined) tags.push({ tag: tag.replace(/^#/, ''), biome });
  }
  return { biome: ctx.worldgen('biome', land.id, data), placed, tags };
}

function spawn(type: string, weight: number): Json {
  return { type, count: { type: 'minecraft:uniform', min_inclusive: 1, max_inclusive: 4 }, weight };
}

/**
 * The files of the design's land kinds of my own: each biome, its own placed features, then one
 * `has_structure` tag file per tag any land joins (`replace: false`), in the lands' order.
 */
export function landFiles(ctx: DesignContext): OutputFile[] {
  const biomes: OutputFile[] = [];
  const placed: OutputFile[] = [];
  const tags = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const land of ctx.design.lands ?? []) {
    if (seen.has(land.id)) continue;
    seen.add(land.id);
    const out = lowerLand(ctx, land);
    biomes.push(out.biome);
    placed.push(...out.placed);
    for (const { tag, biome } of out.tags) {
      const values = tags.get(tag) ?? [];
      if (!values.includes(biome)) values.push(biome);
      tags.set(tag, values);
    }
  }
  const tagFiles = [...tags].map(([tag, values]): OutputFile => {
    const colon = tag.indexOf(':');
    return {
      path: dataPath(
        ctx.target,
        'tags',
        tag.slice(0, colon),
        tag.slice(colon + 1),
        'worldgen/biome',
      ),
      contents: { replace: false, values },
      layer: 'datapack',
      schema: 'tag:worldgen/biome',
      merge: 'tag',
    };
  });
  return [...biomes, ...placed, ...tagFiles];
}

/**
 * The biomes of the design's land kinds of my own, by id with their data, as the lowering writes
 * them (the feature order validator reads these).
 */
export function landBiomes(ctx: DesignContext): { id: string; data: Json }[] {
  const seen = new Set<string>();
  const out: { id: string; data: Json }[] = [];
  for (const land of ctx.design.lands ?? []) {
    if (seen.has(land.id)) continue;
    seen.add(land.id);
    out.push({ id: ctx.own(land.id), data: lowerLand(ctx, land).biome.contents as Json });
  }
  return out;
}

/**
 * The surface rule entries of the land kinds whose top block is not grass: their top and the
 * block under it, by biome.
 */
export function landSurfaces(ctx: DesignContext): { biome: string; top: string; under: string }[] {
  const out: { biome: string; top: string; under: string }[] = [];
  for (const land of ctx.design.lands ?? []) {
    const style = lookOf(land.look);
    const top = land.top_block ?? style.top;
    if (top === GRASS.top) continue;
    out.push({
      biome: ctx.own(land.id),
      top,
      under: top === style.top ? style.under : 'minecraft:dirt',
    });
  }
  return out;
}
