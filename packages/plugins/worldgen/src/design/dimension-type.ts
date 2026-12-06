/**
 * The dimension types a design writes (ADR 0139 D2, D8), MSM's own files with the overworld's
 * rules named by id where the format allows:
 *
 * - {@link cavesDimensionType}: the worldgen plugin's own copy of the dimension type the Make a
 *   world flow **Caves only** writes (the library's `ownDimensionType` in
 *   `packages/plugins/library/src/starters/dimension.ts` with the sky "Overworld rules, no sky
 *   light", a black sky and dark fog, the time and beds as that sky has them). A built-in plugin
 *   cannot import another plugin, so the preset is rewritten here (ADR 0139 D8, the orchestrator's
 *   choice); B924's byte-equality test over every Caves only answer keeps the two the same.
 * - {@link heightDimensionType}: a World Type whose height differs from the overworld's (B920 S6):
 *   the overworld's clock (`default_clock`) and timelines by id, so day and night follow the
 *   overworld's, and its own `attributes` (the bed rule, the sky and fog colour, the cloud height)
 *   as the overworld's do.
 *
 * Attributes the target's `environmentAttributes` does not list are left out, sorted by id.
 */
import type { Json, TargetFacts } from '@msm/plugin-api';
import type { JsonObject } from './context';

const ATTRIBUTE = {
  ambientSounds: 'minecraft:audio/ambient_sounds',
  music: 'minecraft:audio/background_music',
  bedRule: 'minecraft:gameplay/bed_rule',
  strawBedRule: 'minecraft:gameplay/straw_bed_rule',
  skyColour: 'minecraft:visual/sky_color',
  fogColour: 'minecraft:visual/fog_color',
  cloudColour: 'minecraft:visual/cloud_color',
  cloudHeight: 'minecraft:visual/cloud_height',
} as const;

const NO_SLEEP_MESSAGE: JsonObject = { translate: 'block.minecraft.bed.no_sleep' };
/** The overworld's bed rules: sleep when dark, set the spawn (beds); straw beds never set it. */
const BED_WORKS: JsonObject = {
  can_set_spawn: 'always',
  can_sleep: 'when_dark',
  error_message: NO_SLEEP_MESSAGE,
};
const STRAW_BED_WORKS: JsonObject = {
  can_set_spawn: 'never',
  can_sleep: 'when_dark',
  destroy_on_leave: true,
  error_message: NO_SLEEP_MESSAGE,
};

/** The overworld types' attributes, the sky and fog colours aside (the caves preset's base). */
const OVERWORLD_ATTRIBUTES: JsonObject = {
  [ATTRIBUTE.ambientSounds]: {
    mood: { block_search_extent: 8, offset: 2, sound: 'minecraft:ambient.cave', tick_delay: 6000 },
  },
  [ATTRIBUTE.music]: {
    creative: { max_delay: 24000, min_delay: 12000, sound: 'minecraft:music.creative' },
    default: { max_delay: 24000, min_delay: 12000, sound: 'minecraft:music.game' },
  },
  [ATTRIBUTE.bedRule]: BED_WORKS,
  'minecraft:gameplay/nether_portal_spawns_piglin': true,
  'minecraft:gameplay/respawn_anchor_works': false,
  [ATTRIBUTE.strawBedRule]: STRAW_BED_WORKS,
  'minecraft:visual/ambient_light_color': '#0a0a0a',
  [ATTRIBUTE.cloudColour]: '#ccffffff',
  [ATTRIBUTE.cloudHeight]: 192.33,
  [ATTRIBUTE.fogColour]: '#c0d8ff',
  // Only targets that list it keep it.
  'minecraft:visual/has_sky_occluder': true,
  [ATTRIBUTE.skyColour]: '#78a7ff',
};

/** `attributes` without the ids the target does not list, sorted by id. */
function knownAttributes(attributes: JsonObject, target: TargetFacts): JsonObject {
  const known = target.worldgen.environmentAttributes;
  const listed = known === undefined ? null : new Set(known);
  return Object.fromEntries(
    Object.entries(attributes)
      .filter(([id]) => listed === null || listed.has(id))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}

/** The fields an overworld-like type shares; `ceiling` and the range vary. */
function overworldLike(
  ceiling: boolean,
  skylight: boolean,
  minY: number,
  height: number,
  attributes: JsonObject,
): JsonObject {
  return {
    ambient_light: 0,
    attributes,
    coordinate_scale: 1,
    default_clock: 'minecraft:overworld',
    has_ceiling: ceiling,
    has_ender_dragon_fight: false,
    has_skylight: skylight,
    height,
    infiniburn: '#minecraft:infiniburn_overworld',
    logical_height: height,
    min_y: minY,
    monster_spawn_block_light_limit: 0,
    monster_spawn_light_level: { type: 'minecraft:uniform', max_inclusive: 7, min_inclusive: 0 },
    timelines: '#minecraft:in_overworld',
  };
}

/**
 * The Caves only land's dimension type: the overworld's rules with a black sky and dark fog, a
 * roof (`has_ceiling`, no sky light) or an open top, from `minY` for `height` blocks.
 */
export function cavesDimensionType(
  target: TargetFacts,
  roof: boolean,
  minY: number,
  height: number,
): JsonObject {
  const attributes = knownAttributes(
    { ...OVERWORLD_ATTRIBUTES, [ATTRIBUTE.skyColour]: '#000000', [ATTRIBUTE.fogColour]: '#16161c' },
    target,
  );
  return overworldLike(roof, !roof, minY, height, structuredClone(attributes));
}

/**
 * A tall or low World Type's dimension type (B920 S6): the overworld's clock and timelines by id,
 * the overworld's bed rule, sky, fog and cloud colours (taken from {@link OVERWORLD_ATTRIBUTES}, so
 * they are the overworld's exactly: B928 found clear clouds and a sky a hair off before B936), and
 * clouds at the overworld's height or 8 blocks under the top, whichever is lower.
 */
export function heightDimensionType(target: TargetFacts, minY: number, height: number): JsonObject {
  const cloudHeight: Json = Math.min(192.33, minY + height - 8);
  const attributes = knownAttributes(
    {
      [ATTRIBUTE.bedRule]: BED_WORKS,
      [ATTRIBUTE.skyColour]: OVERWORLD_ATTRIBUTES[ATTRIBUTE.skyColour] as Json,
      [ATTRIBUTE.fogColour]: OVERWORLD_ATTRIBUTES[ATTRIBUTE.fogColour] as Json,
      [ATTRIBUTE.cloudColour]: OVERWORLD_ATTRIBUTES[ATTRIBUTE.cloudColour] as Json,
      [ATTRIBUTE.cloudHeight]: cloudHeight,
    },
    target,
  );
  return overworldLike(false, true, minY, height, structuredClone(attributes));
}
