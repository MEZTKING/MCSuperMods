/**
 * The Bedrock states a block entity decides (ADR 0146 A8), written by hand from the
 * candidates `tools/measure-bedrock-blocks` finds (`measured.json` beside the tool; its tests
 * hold every line here against them). The same file in both built-in targets.
 *
 * 246 Bedrock states came back as several Java states. For 37 of them (banners, beds and the
 * flower pot) the block entity chooses the Java **block**: those are
 * {@link BLOCK_ENTITY_KINDS}, in the plugin API's form. For the other 209 it chooses one
 * **property** of the same block (a shulker box's facing, a chest's half, a statue's pose, a
 * note, a piston's arm, a head's turn): `BedrockBlockEntityKind` can name a block only, so
 * those are {@link BLOCK_ENTITY_STATES_NOT_CARRIED}, with what was measured, until the API
 * can carry them. `toJava` gives each of them the answer nearest the block's defaults.
 *
 * A field inside a compound is written with dots (`PlantBlock.name`); a field the block
 * entity lacks has the empty value (an empty pot's key is `minecraft:flower_pot|`).
 */
import type { BedrockBlockEntityKind } from '@msm/plugin-api';

const words = (text: string): string[] => text.split(' ');
const id = (name: string): string => `minecraft:${name}`;

// A banner's `Base`, 0 to 15; a bed's `color` runs the other way.
const BANNER_COLOURS = words(
  'black red green brown blue purple cyan light_gray gray pink lime yellow light_blue magenta ' +
    'orange white',
);
const BED_COLOURS = [...BANNER_COLOURS].reverse();

// What stands in a pot, by Bedrock's name; the Java pot is `potted_` and the name, but for
// the three after the colon.
const POT_PLANTS = words(
  'acacia_sapling allium azalea:azalea_bush azure_bluet bamboo birch_sapling blue_orchid ' +
    'brown_mushroom cactus cherry_sapling closed_eyeblossom cornflower crimson_fungus ' +
    'crimson_roots dandelion dark_oak_sapling deadbush:dead_bush fern ' +
    'flowering_azalea:flowering_azalea_bush golden_dandelion jungle_sapling ' +
    'lily_of_the_valley mangrove_propagule oak_sapling open_eyeblossom orange_tulip ' +
    'oxeye_daisy pale_oak_sapling pink_tulip poplar_sapling poppy red_mushroom red_tulip ' +
    'spruce_sapling torchflower warped_fungus warped_roots white_tulip wither_rose',
);

const banners: Record<string, string> = {};
const beds: Record<string, string> = {};
BANNER_COLOURS.forEach((colour, base) => {
  banners[`${id('standing_banner')}|${base}`] = id(`${colour}_banner`);
  banners[`${id('wall_banner')}|${base}`] = id(`${colour}_wall_banner`);
});
BED_COLOURS.forEach((colour, value) => {
  beds[`*|${value}`] = id(`${colour}_bed`);
});
const pots: Record<string, string> = { '*|': id('flower_pot') };
for (const plant of POT_PLANTS) {
  const [bedrock, java = bedrock] = plant.split(':') as [string, string?];
  pots[`*|${id(bedrock)}`] = id(`potted_${java}`);
}

export const BLOCK_ENTITY_KINDS: readonly BedrockBlockEntityKind[] = [
  {
    id: 'Banner',
    blocks: [id('standing_banner'), id('wall_banner')],
    fields: ['Base'],
    java: banners,
  },
  { id: 'Bed', blocks: [id('bed')], fields: ['color'], java: beds },
  { id: 'FlowerPot', blocks: [id('flower_pot')], fields: ['PlantBlock.name'], java: pots },
];

/**
 * A property of a Java state that a Bedrock block entity's field decides: not in the plugin
 * API's form yet, so a reader of single structures does not carry it.
 */
export interface BlockEntityStateNotCarried {
  /** The Bedrock block entity's `id`. */
  id: string;
  /** The Bedrock block names it decides, sorted. */
  blocks: readonly string[];
  /** The Java property decided. */
  property: string;
  /** The block entity's field that decides it. */
  field: string;
  /** The property's value by the field's value (`''` for a field that is absent). */
  values: Readonly<Record<string, string>>;
}

const COPPER = words('copper exposed_copper weathered_copper oxidized_copper');
const coppers = (thing: string): string[] =>
  COPPER.flatMap((copper) => [`${copper}_${thing}`, `waxed_${copper}_${thing}`]);
const sorted = (names: string[]): string[] => names.map(id).sort();
const HEADS = sorted(
  words(
    'creeper_head dragon_head piglin_head player_head skeleton_skull wither_skeleton_skull zombie_head',
  ),
);
// A floor head's sixteen turns are the field's degrees, 22.5 a step.
const turns: Record<string, string> = {};
for (let turn = 0; turn < 16; turn += 1) turns[String(turn * 22.5)] = String(turn);
const notes: Record<string, string> = {};
for (let note = 0; note <= 24; note += 1) notes[String(note)] = String(note);

export const BLOCK_ENTITY_STATES_NOT_CARRIED: readonly BlockEntityStateNotCarried[] = [
  {
    // A chest with a `pairlead` is half of a double chest; `pairx` and `pairz` name the place
    // of its other half, which a writer must give too.
    id: 'Chest',
    blocks: sorted(['chest', 'trapped_chest', ...coppers('chest')]),
    property: 'type',
    field: 'pairlead',
    values: { '': 'single', 0: 'left', 1: 'right' },
  },
  {
    id: 'CopperGolemStatue',
    blocks: sorted(coppers('golem_statue')),
    property: 'copper_golem_pose',
    field: 'Pose',
    values: { 0: 'standing', 1: 'sitting', 2: 'running', 3: 'star' },
  },
  { id: 'Music', blocks: [id('noteblock')], property: 'note', field: 'note', values: notes },
  {
    // `NewState`, `Progress` and `LastProgress` say the same of a piston at rest.
    id: 'PistonArm',
    blocks: sorted(['piston', 'sticky_piston']),
    property: 'extended',
    field: 'State',
    values: { 0: 'false', 2: 'true' },
  },
  {
    id: 'ShulkerBox',
    blocks: sorted([
      'undyed_shulker_box',
      ...BANNER_COLOURS.map((colour) => `${colour}_shulker_box`),
    ]),
    property: 'facing',
    field: 'facing',
    values: { 0: 'down', 1: 'up', 2: 'north', 3: 'south', 4: 'west', 5: 'east' },
  },
  {
    id: 'Skull',
    blocks: HEADS,
    property: 'powered',
    field: 'DoingAnimation',
    values: { 0: 'false', 1: 'true' },
  },
  { id: 'Skull', blocks: HEADS, property: 'rotation', field: 'Rotation', values: turns },
];
