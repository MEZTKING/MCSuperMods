/**
 * The 26.4 seams of the shared Java generator (ADR 0157 D2; `@msm/target-java-project`): every
 * Mojang, Fabric and Java name the eject writes that differs between versions, as 26.4 (the release
 * of 2026-12-08) has it. The sites are the spike B1340's (`docs/reference/spikes/b1340/README.md`,
 * JQ3): C01 to C18, with C16b, C19 and C20, and the emitted lines that name a version. Each value
 * follows the runtime's own 26.4 overlay (`engine-mod/src/mc/26.4/`) where it has one. Minecraft
 * 26.4, Mojang names.
 *
 * Loaded only with the generator (`./index.ts`, a dynamic `import()` from `target.ts`).
 *
 * @packageDocumentation
 */

import {
  type ArgumentKind,
  type ArgumentTypes,
  type BlockSoundsSpec,
  boundedType,
  identifierExpression,
  type JavaFile,
  type JavaSeams,
  javaFloat,
  javaString,
  type OptionField,
  opt,
  putText,
  registries,
  req,
  typedAfter,
} from '@msm/target-java-project';
import { RUNTIME_CLIENT_SEAMS, RUNTIME_VERSION_MIXINS } from './runtime-client-seams.generated';

// Vanilla facts ----------------------------------------------------------------------------------

/**
 * The vanilla items a mob may fire (`TargetFacts.entities.projectileItems`, kept equal by a test;
 * the seams cannot import the target, which imports them). 26.4 adds the ice ball.
 */
export const VANILLA_PROJECTILE_ITEMS: readonly string[] = [
  'minecraft:arrow',
  'minecraft:tipped_arrow',
  'minecraft:spectral_arrow',
  'minecraft:snowball',
  'minecraft:egg',
  'minecraft:blue_egg',
  'minecraft:brown_egg',
  'minecraft:experience_bottle',
  'minecraft:fire_charge',
  'minecraft:firework_rocket',
  'minecraft:splash_potion',
  'minecraft:lingering_potion',
  'minecraft:trident',
  'minecraft:wind_charge',
  'minecraft:ice_ball',
];

/**
 * The vanilla `mob_effect` registry (paths in the `minecraft` namespace), from the vendored
 * `vendor/mcmeta/registries.json`; a test keeps the two equal. 26.4 adds `freezing`.
 */
export const VANILLA_MOB_EFFECTS: readonly string[] = [
  'absorption',
  'bad_omen',
  'blindness',
  'breath_of_the_nautilus',
  'conduit_power',
  'darkness',
  'dolphins_grace',
  'fire_resistance',
  'freezing',
  'glowing',
  'haste',
  'health_boost',
  'hero_of_the_village',
  'hunger',
  'infested',
  'instant_damage',
  'instant_health',
  'invisibility',
  'jump_boost',
  'levitation',
  'luck',
  'mining_fatigue',
  'nausea',
  'night_vision',
  'oozing',
  'poison',
  'raid_omen',
  'regeneration',
  'resistance',
  'saturation',
  'slow_falling',
  'slowness',
  'speed',
  'strength',
  'trial_omen',
  'unluck',
  'water_breathing',
  'weakness',
  'weaving',
  'wind_charged',
  'wither',
];

/**
 * The options fields of each particle type that takes options, as vanilla's codecs read them (the
 * vendored vanilla-mcdoc `minecraft:particle` dispatcher, fields current on 26.4; a test ties the
 * two). A block state is a block id only: the `{Name, Properties}` form fails at server start
 * (B352). 26.4 adds `bubble_column_up` and `current_down` with options.
 */
export const PARTICLE_OPTIONS: Readonly<Record<string, Readonly<Record<string, OptionField>>>> = {
  'minecraft:block': { block_state: req('block_id') },
  'minecraft:block_crumble': { block_state: req('block_id') },
  'minecraft:block_marker': { block_state: req('block_id') },
  'minecraft:bubble_column_up': { pop_chance: opt('float') },
  'minecraft:current_down': { radius: req('float') },
  'minecraft:dragon_breath': { power: opt('float') },
  'minecraft:dust': { color: req('rgb'), scale: req('scale') },
  'minecraft:dust_color_transition': {
    from_color: req('rgb'),
    to_color: req('rgb'),
    scale: req('scale'),
  },
  'minecraft:dust_pillar': { block_state: req('block_id') },
  'minecraft:effect': { power: opt('float'), color: opt('rgb') },
  'minecraft:entity_effect': { color: req('rgba') },
  'minecraft:falling_dust': { block_state: req('block_id') },
  'minecraft:flash': { color: req('rgba') },
  'minecraft:geyser': { water_blocks: req('int_min_1') },
  'minecraft:geyser_base': { water_blocks: req('int_min_1'), burst_impulse_base: req('float') },
  'minecraft:geyser_plume': { water_blocks: req('int_min_1') },
  'minecraft:geyser_poof': { water_blocks: req('int_min_1'), burst_impulse_base: req('float') },
  'minecraft:instant_effect': { power: opt('float'), color: opt('rgb') },
  'minecraft:item': { item: req('item') },
  'minecraft:sculk_charge': { roll: req('float') },
  'minecraft:shriek': { delay: req('int_min_0') },
  'minecraft:tinted_leaves': { color: req('rgba') },
  'minecraft:trail': { target: req('vec3'), color: req('rgb'), duration: req('int_min_1') },
  'minecraft:vibration': { destination: req('position_source'), arrival_in_ticks: req('int') },
};

// Blocks (C01 to C07) -------------------------------------------------------------------------

/**
 * The `sound_type` names a block may give (C01): the 138 `block_sound_set` entries of 26.4
 * (`TargetFacts.blocks.soundTypes`, the keys of `../sound-sets.ts`, kept equal by a test, as
 * importing that module here would split it out of the first paint's chunk), and the format's
 * `amethyst`, whose set is `amethyst_block` on 26.4 (the runtime's 26.4 `BlockSounds` alias, B151).
 */
export const SOUND_TYPES: readonly string[] = [
  'amethyst_block',
  'amethyst_cluster',
  'ancient_debris',
  'anvil',
  'azalea',
  'azalea_leaves',
  'bamboo',
  'bamboo_sapling',
  'bamboo_wood',
  'bamboo_wood_hanging_sign',
  'basalt',
  'big_dripleaf',
  'blue_ice',
  'bone_block',
  'brittle_ice',
  'cactus_flower',
  'calcite',
  'candle',
  'cave_vines',
  'chain',
  'cherry_leaves',
  'cherry_sapling',
  'cherry_wood',
  'cherry_wood_hanging_sign',
  'chiseled_bookshelf',
  'chiseled_soulshale',
  'cinnabar',
  'cobweb',
  'copper',
  'copper_bulb',
  'copper_golem_statue',
  'copper_grate',
  'coral_block',
  'creaking_heart',
  'crop',
  'decorated_pot',
  'decorated_pot_cracked',
  'deepslate',
  'deepslate_bricks',
  'deepslate_tiles',
  'dried_ghast',
  'dripstone_block',
  'fire',
  'flowering_azalea',
  'froglight',
  'frogspawn',
  'frosted_ice',
  'fungus',
  'gilded_blackstone',
  'glass',
  'glow_lichen',
  'grass',
  'gravel',
  'hanging_roots',
  'hanging_sign',
  'hard_crop',
  'heavy_core',
  'honey_block',
  'ice',
  'ice_crystal',
  'icicle',
  'iron',
  'ladder',
  'lantern',
  'large_amethyst_bud',
  'leaf_litter',
  'lily_pad',
  'lodestone',
  'mangrove_roots',
  'medium_amethyst_bud',
  'metal',
  'moss',
  'moss_carpet',
  'mud',
  'mud_bricks',
  'muddy_mangrove_roots',
  'nether_bricks',
  'nether_gold_ore',
  'nether_ore',
  'nether_sprouts',
  'nether_wart',
  'nether_wood',
  'nether_wood_hanging_sign',
  'netherite_block',
  'netherrack',
  'nylium',
  'packed_ice',
  'packed_mud',
  'pink_petals',
  'pointed_dripstone',
  'polished_deepslate',
  'polished_tuff',
  'poplar_leaves',
  'potent_sulfur',
  'powder_snow',
  'red_shrub',
  'resin',
  'resin_bricks',
  'rooted_dirt',
  'roots',
  'sand',
  'scaffolding',
  'sculk',
  'sculk_catalyst',
  'sculk_sensor',
  'sculk_shrieker',
  'sculk_vein',
  'shelf',
  'shelf_mushroom',
  'shroomlight',
  'slime_block',
  'small_amethyst_bud',
  'small_dripleaf',
  'snow',
  'soul_sand',
  'soul_soil',
  'spawner',
  'sponge',
  'spore_blossom',
  'stem',
  'stone',
  'straw_bed',
  'sulfur',
  'sulfur_spike',
  'suspicious_gravel',
  'suspicious_sand',
  'sweet_berry_bush',
  'trial_spawner',
  'tuff',
  'tuff_bricks',
  'vault',
  'vine',
  'wart_block',
  'weeping_vines',
  'wet_grass',
  'wet_sponge',
  'wood',
  'wool',
  'amethyst',
];

/** The format's sound type names whose 26.4 `BlockSoundSets` key is named otherwise (C01). */
const SOUND_ALIASES: Readonly<Record<string, string>> = { AMETHYST: 'AMETHYST_BLOCK' };

/**
 * MSM set type names (`BlockType.SetType`) to the 26.4 `BlockSetType` constant (the runtime's 26.4
 * `BlockSetTypes`; C05): `wood` is `DEFAULT_WOOD`, the per-wood oak-like constants being gone.
 */
const SET_TYPES: Readonly<Record<string, string>> = {
  wood: 'DEFAULT_WOOD',
  cherry: 'CHERRY',
  bamboo: 'BAMBOO',
  crimson: 'CRIMSON',
  warped: 'WARPED',
  iron: 'IRON',
  copper: 'COPPER',
  gold: 'GOLD',
  stone: 'STONE',
  polished_blackstone: 'POLISHED_BLACKSTONE',
};

/**
 * `ModBlocks.ownSounds(...)` of a block with `block_sounds` (C02): its own `block_sound_set` entry,
 * named by the block's id, which the lowered data pack holds (the runtime's 26.4 `OwnSounds`).
 */
function ownSoundsExpression(
  file: JavaFile,
  modBlocks: string,
  blockId: string,
  _soundType: string,
  _spec: BlockSoundsSpec,
): string {
  return `${modBlocks}.ownSounds(${identifierExpression(file, blockId)})`;
}

/**
 * The `ModBlocks` helpers `ownSounds`, `ownSetType` and `soundEvent` (the runtime's 26.4
 * `OwnSounds.soundSetKey`, `OwnSounds.event` and `BlockSetTypes.of`), as lines at indentation
 * level 0 (C02, C03).
 */
function ownSoundsHelpers(file: JavaFile, modId: string): string[] {
  const identifier = file.use('net.minecraft.resources.Identifier');
  const resourceKey = file.use('net.minecraft.resources.ResourceKey');
  const registriesType = file.use('net.minecraft.core.registries.Registries');
  const soundSet = file.use('net.minecraft.world.level.block.sounds.BlockSoundSet');
  const soundEvent = file.use('net.minecraft.sounds.SoundEvent');
  const setType = file.use('net.minecraft.world.level.block.state.properties.BlockSetType');
  const builtIn = file.use('net.minecraft.core.registries.BuiltInRegistries');
  const optional = file.use('java.util.Optional');
  const logger = file.use('org.slf4j.LoggerFactory');
  return [
    '',
    '/**',
    " * A block's own sounds (block_sounds, ADR 0105 D1): its own entry of the block_sound_set registry, named by its id,",
    ' * which the data pack holds (data/<ns>/block_sound_set/<path>.json) and the game reads when a world loads.',
    ' */',
    `public static ${resourceKey}<${soundSet}> ownSounds(${identifier} block) {`,
    `    return ${resourceKey}.create(${registriesType}.BLOCK_SOUND_SET, block);`,
    '}',
    '',
    '/**',
    " * A set type of the block's own (ADR 0105 D2), not registered: every setting not given is {@code base}'s;",
    " * {@code sounds} (null: base's) are the block sounds of a block with block_sounds.",
    ' */',
    `public static ${setType} ownSetType(${identifier} block, ${setType} base, ${resourceKey}<${soundSet}> sounds, boolean byHand,`,
    `        boolean byWind, boolean arrows, ${setType}.PressurePlateSensitivity plate, ${identifier} open, ${identifier} close,`,
    `        ${identifier} press, ${identifier} release) {`,
    `    ${soundEvent} o = soundEvent(block, "set_type: sounds: open", open, null);`,
    `    ${soundEvent} c = soundEvent(block, "set_type: sounds: close", close, null);`,
    `    ${soundEvent} p = soundEvent(block, "set_type: sounds: press", press, null);`,
    `    ${soundEvent} r = soundEvent(block, "set_type: sounds: release", release, null);`,
    `    return new ${setType}(byHand, byWind, arrows, plate, sounds != null ? sounds : base.blockSoundSet(),`,
    '            c != null ? c : base.doorClose(), o != null ? o : base.doorOpen(), c != null ? c : base.trapdoorClose(),',
    '            o != null ? o : base.trapdoorOpen(), r != null ? r : base.pressurePlateClickOff(),',
    '            p != null ? p : base.pressurePlateClickOn(), r != null ? r : base.buttonClickOff(), p != null ? p : base.buttonClickOn());',
    '}',
    '',
    '/** The registered sound event {@code sound}, else {@code fallback} (with a warning when {@code sound} was given). */',
    `private static ${soundEvent} soundEvent(${identifier} block, String field, ${identifier} sound, ${soundEvent} fallback) {`,
    '    if (sound == null) {',
    '        return fallback;',
    '    }',
    `    ${optional}<${soundEvent}> found = ${builtIn}.SOUND_EVENT.getOptional(sound);`,
    '    if (found.isEmpty()) {',
    `        ${logger}.getLogger(${javaString(modId)}).warn("block {}: {}: unknown sound event {}; the base set type's is used", block,`,
    '                field, sound);',
    '    }',
    '    return found.orElse(fallback);',
    '}',
  ];
}

// Items (C08, C09, C13, C20) ----------------------------------------------------------------------

/** `DispenseBehaviorIds`, imported into `file`. */
const dispenseIds = (file: JavaFile): string =>
  file.use('net.minecraft.core.dispenser.DispenseBehaviorIds');

// Commands (C15, C16, C16b) -------------------------------------------------------------------

/** The permission of each level from 1 to 4 (`Permissions.COMMANDS_*`; C15), as the runtime's `CommandBuilder`. */
const PERMISSIONS = [
  '',
  'COMMANDS_MODERATOR',
  'COMMANDS_GAMEMASTER',
  'COMMANDS_ADMIN',
  'COMMANDS_OWNER',
];

/** A registry-checked resource argument over `registry` (`Registries.<registry>`). */
const resource = (registry: string): Pick<ArgumentKind, 'type' | 'put'> => ({
  type: (cls, file) => `${cls}.resource(${registries(file)}.${registry})`,
  put: (cls, name, file) =>
    putText(
      name,
      `${cls}.getResource(context, ${name}, ${registries(file)}.${registry}).key().identifier().toString()`,
    ),
});

/** Brigadier's `StringArgumentType`, whose getter reads the game's `StringArgument` (C16b). */
const stringGetter = (file: JavaFile): string =>
  file.use('com.mojang.brigadier.arguments.StringArgumentType');

/**
 * MSM's 44 argument kinds as this target's `TargetFacts.commands.argumentTypes` writes them
 * (parser and properties, in the facts' order), with the argument type the generated code builds
 * and the macro value it hands on, exactly as the runtime's 26.4 `ArgumentTypes` and its shared
 * `CommandArguments` (ADR 0096 D1, ADR 0111 D2, ADR 0149 D3). No type takes the build context
 * (C16); the number, boolean and string types are the game's wrappers, because the command tree
 * holds only the game's own argument classes and the server stops at start otherwise (C16b,
 * B1340); their getters stay Brigadier's.
 */
export const ARGUMENT_TYPES: ArgumentTypes = {
  integer: {
    parser: 'minecraft:integer',
    java: 'net.minecraft.commands.arguments.IntegerArgument',
    type: (cls) => `${cls}.integer()`,
    bounded: boundedType('integer', 'Integer.MIN_VALUE', 'Integer.MAX_VALUE', (n) =>
      String(Math.trunc(n)),
    ),
    put: (_cls, name, file) => [
      `args.putInt(${name}, ${file.use('com.mojang.brigadier.arguments.IntegerArgumentType')}.getInteger(context, ${name}));`,
    ],
  },
  number: {
    parser: 'minecraft:double',
    java: 'net.minecraft.commands.arguments.DoubleArgument',
    type: (cls) => `${cls}.doubleArg()`,
    bounded: boundedType('doubleArg', '-Double.MAX_VALUE', 'Double.MAX_VALUE', (n) =>
      Number.isInteger(n) ? `${n}.0` : String(n),
    ),
    put: (_cls, name, file) => [
      `args.putDouble(${name}, ${file.use('com.mojang.brigadier.arguments.DoubleArgumentType')}.getDouble(context, ${name}));`,
    ],
  },
  word: {
    parser: 'minecraft:word',
    java: 'net.minecraft.commands.arguments.StringArgument',
    type: (cls) => `${cls}.word()`,
    put: (_cls, name, file) => putText(name, `${stringGetter(file)}.getString(context, ${name})`),
  },
  text: {
    parser: 'minecraft:greedy_string',
    java: 'net.minecraft.commands.arguments.StringArgument',
    type: (cls) => `${cls}.greedyString()`,
    put: (_cls, name, file) => putText(name, `${stringGetter(file)}.getString(context, ${name})`),
  },
  boolean: {
    parser: 'minecraft:bool',
    java: 'net.minecraft.commands.arguments.BooleanArgument',
    type: (cls) => `${cls}.bool()`,
    put: (_cls, name, file) => [
      `args.putBoolean(${name}, ${file.use('com.mojang.brigadier.arguments.BoolArgumentType')}.getBool(context, ${name}));`,
    ],
  },
  player: {
    parser: 'minecraft:entity',
    properties: { amount: 'single', type: 'players' },
    java: 'net.minecraft.commands.arguments.EntityArgument',
    type: (cls) => `${cls}.player()`,
    put: (cls, name) => putText(name, `${cls}.getPlayer(context, ${name}).getName().getString()`),
  },
  players: {
    parser: 'minecraft:entity',
    properties: { amount: 'multiple', type: 'players' },
    java: 'net.minecraft.commands.arguments.EntityArgument',
    type: (cls) => `${cls}.players()`,
    put: (cls, name, file) =>
      putText(
        name,
        `${cls}.getPlayers(context, ${name}).stream().map(p -> p.getName().getString()).collect(${file.use('java.util.stream.Collectors')}.joining(" "))`,
      ),
  },
  entity: {
    parser: 'minecraft:entity',
    properties: { amount: 'single', type: 'entities' },
    java: 'net.minecraft.commands.arguments.EntityArgument',
    type: (cls) => `${cls}.entity()`,
    put: (cls, name) => putText(name, `${cls}.getEntity(context, ${name}).getStringUUID()`),
  },
  position: {
    parser: 'minecraft:vec3',
    java: 'net.minecraft.commands.arguments.coordinates.Vec3Argument',
    type: (cls) => `${cls}.vec3()`,
    put: (cls, name) => putText(name, `vec(${cls}.getVec3(context, ${name}))`),
  },
  block_position: {
    parser: 'minecraft:block_pos',
    java: 'net.minecraft.commands.arguments.coordinates.BlockPosArgument',
    type: (cls) => `${cls}.blockPos()`,
    put: (cls, name) => putText(name, `blockPos(${cls}.getBlockPos(context, ${name}))`),
  },
  item: {
    parser: 'minecraft:item_stack',
    java: 'net.minecraft.commands.arguments.item.ItemArgument',
    type: (cls) => `${cls}.item()`,
    put: (cls, name, file) =>
      putText(
        name,
        `${file.use('net.minecraft.core.registries.BuiltInRegistries')}.ITEM.getKey(${cls}.getItem(context, ${name}).item().value()).toString()`,
      ),
  },
  block: {
    parser: 'minecraft:block_state',
    java: 'net.minecraft.commands.arguments.blocks.BlockStateArgument',
    type: (cls) => `${cls}.block()`,
    put: (cls, name, file) =>
      putText(
        name,
        `${file.use('net.minecraft.core.registries.BuiltInRegistries')}.BLOCK.getKey(${cls}.getBlock(context, ${name}).getState().getBlock()).toString()`,
      ),
  },
  // The 32 of ADR 0111 D2 (plugin API 1.20.0), in the facts' order.
  dimension: {
    parser: 'minecraft:dimension',
    java: 'net.minecraft.commands.arguments.DimensionArgument',
    type: (cls) => `${cls}.dimension()`,
    put: (cls, name) =>
      putText(name, `${cls}.getDimension(context, ${name}).dimension().identifier().toString()`),
  },
  time: {
    parser: 'minecraft:time',
    java: 'net.minecraft.commands.arguments.TimeArgument',
    type: (cls) => `${cls}.time(0)`,
    put: (_cls, name, file) => [
      `args.putInt(${name}, ${file.use('com.mojang.brigadier.arguments.IntegerArgumentType')}.getInteger(context, ${name}));`,
    ],
  },
  team_colour: {
    parser: 'minecraft:team_color',
    java: 'net.minecraft.commands.arguments.TeamColorArgument',
    type: (cls) => `${cls}.teamColor()`,
    put: (cls, name) => putText(name, `${cls}.getTeamColor(context, ${name}).getSerializedName()`),
  },
  hex_colour: {
    parser: 'minecraft:hex_color',
    java: 'net.minecraft.commands.arguments.HexColorArgument',
    type: (cls) => `${cls}.hexColor()`,
    put: (cls, name, file) =>
      putText(
        name,
        `String.format(${file.use('java.util.Locale')}.ROOT, "#%06X", ${cls}.getHexColor(context, ${name}) & 0xFFFFFF)`,
      ),
  },
  rotation: {
    parser: 'minecraft:rotation',
    java: 'net.minecraft.commands.arguments.coordinates.RotationArgument',
    type: (cls) => `${cls}.rotation()`,
    put: (cls, name) =>
      putText(
        name,
        `rotation(${cls}.getRotation(context, ${name}).getRotation(context.getSource()))`,
      ),
  },
  angle: {
    parser: 'minecraft:angle',
    java: 'net.minecraft.commands.arguments.AngleArgument',
    type: (cls) => `${cls}.angle()`,
    put: (cls, name) => [`args.putFloat(${name}, ${cls}.getAngle(context, ${name}));`],
  },
  uuid: {
    parser: 'minecraft:uuid',
    java: 'net.minecraft.commands.arguments.UuidArgument',
    type: (cls) => `${cls}.uuid()`,
    put: (cls, name) => putText(name, `${cls}.getUuid(context, ${name}).toString()`),
  },
  objective: {
    parser: 'minecraft:objective',
    java: 'net.minecraft.commands.arguments.ObjectiveArgument',
    type: (cls) => `${cls}.objective()`,
    put: (cls, name) => putText(name, `${cls}.getObjective(context, ${name}).getName()`),
  },
  score_holder: {
    parser: 'minecraft:score_holder',
    properties: { amount: 'single' },
    java: 'net.minecraft.commands.arguments.ScoreHolderArgument',
    type: (cls) => `${cls}.scoreHolder()`,
    put: (cls, name) =>
      putText(
        name,
        `${cls}.getName(context, ${name}, ${cls}.TRACKED_PLAYERS_WILDCARD).getScoreboardName()`,
      ),
  },
  score_holders: {
    parser: 'minecraft:score_holder',
    properties: { amount: 'multiple' },
    java: 'net.minecraft.commands.arguments.ScoreHolderArgument',
    type: (cls) => `${cls}.scoreHolders()`,
    holders: (cls, name) => `${cls}.getNames(context, ${name}, ${cls}.TRACKED_PLAYERS_WILDCARD)`,
    put: (cls, name, file) =>
      putText(
        name,
        `${cls}.getNames(context, ${name}, ${cls}.TRACKED_PLAYERS_WILDCARD).stream().map(${file.use('net.minecraft.world.scores.ScoreHolder')}::getScoreboardName).collect(${file.use('java.util.stream.Collectors')}.joining(" "))`,
      ),
  },
  item_predicate: {
    parser: 'minecraft:item_predicate',
    java: 'net.minecraft.commands.arguments.item.ItemPredicateArgument',
    type: (cls) => `${cls}.itemPredicate()`,
    put: typedAfter('getItemPredicate'),
  },
  block_predicate: {
    parser: 'minecraft:block_predicate',
    java: 'net.minecraft.commands.arguments.blocks.BlockPredicateArgument',
    type: (cls) => `${cls}.blockPredicate()`,
    put: typedAfter('getBlockPredicate'),
  },
  effect: {
    parser: 'minecraft:resource',
    properties: { registry: 'minecraft:mob_effect' },
    java: 'net.minecraft.commands.arguments.ResourceArgument',
    ...resource('MOB_EFFECT'),
  },
  enchantment: {
    parser: 'minecraft:resource',
    properties: { registry: 'minecraft:enchantment' },
    java: 'net.minecraft.commands.arguments.ResourceArgument',
    ...resource('ENCHANTMENT'),
  },
  biome: {
    parser: 'minecraft:resource',
    properties: { registry: 'minecraft:worldgen/biome' },
    java: 'net.minecraft.commands.arguments.ResourceArgument',
    ...resource('BIOME'),
  },
  biome_or_tag: {
    parser: 'minecraft:resource_or_tag',
    properties: { registry: 'minecraft:worldgen/biome' },
    java: 'net.minecraft.commands.arguments.ResourceOrTagArgument',
    type: (cls, file) => `${cls}.resourceOrTag(${registries(file)}.BIOME)`,
    put: (cls, name, file) =>
      putText(
        name,
        `${cls}.getResourceOrTag(context, ${name}, ${registries(file)}.BIOME).asPrintable()`,
      ),
  },
  // The key types are merged into resource and resource_or_tag (vanilla's /place structure uses them).
  structure: {
    parser: 'minecraft:resource',
    properties: { registry: 'minecraft:worldgen/structure' },
    java: 'net.minecraft.commands.arguments.ResourceArgument',
    type: (cls, file) => `${cls}.resource(${registries(file)}.STRUCTURE)`,
    put: (cls, name) =>
      putText(name, `${cls}.getStructure(context, ${name}).key().identifier().toString()`),
  },
  structure_or_tag: {
    parser: 'minecraft:resource_or_tag',
    properties: { registry: 'minecraft:worldgen/structure' },
    java: 'net.minecraft.commands.arguments.ResourceOrTagArgument',
    type: (cls, file) => `${cls}.resourceOrTag(${registries(file)}.STRUCTURE)`,
    put: (cls, name, file) =>
      putText(
        name,
        `${cls}.getResourceOrTag(context, ${name}, ${registries(file)}.STRUCTURE).asPrintable()`,
      ),
  },
  entity_type: {
    parser: 'minecraft:resource',
    properties: { registry: 'minecraft:entity_type' },
    java: 'net.minecraft.commands.arguments.ResourceArgument',
    ...resource('ENTITY_TYPE'),
  },
  particle: {
    parser: 'minecraft:particle',
    java: 'net.minecraft.commands.arguments.ParticleArgument',
    type: (cls) => `${cls}.particle()`,
    put: (cls, name, file) =>
      putText(
        name,
        `String.valueOf(${file.use('net.minecraft.core.registries.BuiltInRegistries')}.PARTICLE_TYPE.getKey(${cls}.getParticle(context, ${name}).getType()))`,
      ),
  },
  game_mode: {
    parser: 'minecraft:gamemode',
    java: 'net.minecraft.commands.arguments.GameModeArgument',
    type: (cls) => `${cls}.gameMode()`,
    put: (cls, name) => putText(name, `${cls}.getGameMode(context, ${name}).getName()`),
  },
  text_component: {
    parser: 'minecraft:component',
    java: 'net.minecraft.commands.arguments.ComponentArgument',
    type: (cls) => `${cls}.textComponent()`,
    put: typedAfter('getResolvedComponent'),
  },
  int_range: {
    parser: 'minecraft:int_range',
    java: 'net.minecraft.commands.arguments.RangeArgument',
    type: (cls) => `${cls}.intRange()`,
    put: (cls, name) => [
      `${cls}.Ints.getRange(context, ${name});`,
      `args.putString(${name}, typed(context, ${name}));`,
    ],
  },
  identifier: {
    parser: 'minecraft:resource_location',
    java: 'net.minecraft.commands.arguments.IdentifierArgument',
    type: (cls) => `${cls}.id()`,
    put: (cls, name) => putText(name, `${cls}.getId(context, ${name}).toString()`),
  },
  team: {
    parser: 'minecraft:team',
    java: 'net.minecraft.commands.arguments.TeamArgument',
    type: (cls) => `${cls}.team()`,
    put: (cls, name) => putText(name, `${cls}.getTeam(context, ${name}).getName()`),
  },
  slot: {
    parser: 'minecraft:item_slot',
    java: 'net.minecraft.commands.arguments.SlotArgument',
    type: (cls) => `${cls}.slot()`,
    put: typedAfter('getSlot'),
  },
  nbt: {
    parser: 'minecraft:nbt_compound_tag',
    java: 'net.minecraft.commands.arguments.CompoundTagArgument',
    type: (cls) => `${cls}.compoundTag()`,
    put: (cls, name) => putText(name, `${cls}.getCompoundTag(context, ${name}).toString()`),
  },
  message: {
    parser: 'minecraft:message',
    java: 'net.minecraft.commands.arguments.MessageArgument',
    type: (cls) => `${cls}.message()`,
    put: (cls, name) => putText(name, `${cls}.getMessage(context, ${name}).getString()`),
  },
  dialog: {
    parser: 'minecraft:dialog',
    java: 'net.minecraft.commands.arguments.DialogArgument',
    type: (cls) => `${cls}.dialog()`,
    put: (cls, name) =>
      putText(
        name,
        `${cls}.getDialog(context, ${name}).unwrapKey().map(k -> k.identifier().toString()).orElseGet(() -> typed(context, ${name}))`,
      ),
  },
  // Checked with every loot context parameter allowed, as 26.3's argument checked none.
  loot_table: {
    parser: 'minecraft:loot_table',
    java: 'net.minecraft.commands.arguments.LootTableArgument',
    type: (cls, file) =>
      `${cls}.lootTable(${file.use('net.minecraft.world.level.storage.loot.parameters.LootContextParamSets')}.ALL_PARAMS)`,
    put: (cls, name) =>
      putText(
        name,
        `${cls}.getLootTable(context, ${name}).getRegisteredNameIfPresent().orElseGet(() -> typed(context, ${name}))`,
      ),
  },
  advancement: {
    parser: 'minecraft:resource',
    properties: { registry: 'minecraft:advancement' },
    java: 'net.minecraft.commands.arguments.ResourceArgument',
    type: (cls, file) => `${cls}.resource(${registries(file)}.ADVANCEMENT)`,
    put: (cls, name) =>
      putText(name, `${cls}.getAdvancement(context, ${name}).key().identifier().toString()`),
  },
  recipe: {
    parser: 'minecraft:resource',
    properties: { registry: 'minecraft:recipe' },
    java: 'net.minecraft.commands.arguments.ResourceArgument',
    type: (cls, file) => `${cls}.resource(${registries(file)}.RECIPE)`,
    put: (cls, name) =>
      putText(name, `${cls}.getLearnableRecipe(context, ${name}).id().identifier().toString()`),
  },
};

/**
 * A dispensable throwable's dispenser power (C08): vanilla's snowball power, 1.1, scaled by the
 * throw's speed against the snowball's 1.5, as `ThrowableItem.DISPENSE_POWER_FACTOR`.
 */
function javaFloatPower(speed: number): string {
  return `1.1f * ${javaFloat(speed)} / 1.5f`;
}

// Fluids (C17) --------------------------------------------------------------------------------

/** `fluid/ModFluid.java`: the 26.4 `MsmFluid` seam (one fluid a liquid, its source and flowing states together). */
function modFluidJava(fluidPackage: string): string {
  return `// Generated by MCSuperMods: msm_runtime's 26.4 MsmFluid as a plain class.
package ${fluidPackage};

import java.util.function.Supplier;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.InsideBlockEffectApplier;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.LevelAccessor;
import net.minecraft.world.level.LevelReader;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.LiquidBlock;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.material.FlowingFluid;
import net.minecraft.world.level.material.FluidState;
import net.minecraft.world.level.material.Fluids;

/**
 * The fluid of a liquid, registered as {@code <id>}: one {@code FlowingFluid} over {@code Fluid.Properties}, whose states
 * are its source and its flowing liquid. It reads the {@link FluidSpec}; the properties carry the bucket, the explosion
 * resistance, the pickup sound and, copied from vanilla water or lava by {@code behaves_like}, drag, the fall distance
 * multiplier and the fog. Swimming needs the fluid tags (data) and, for a water-like or lava-like fluid,
 * {@code EntityFluidMixin}.
 */
public final class ModFluid extends FlowingFluid {
    private final FluidSpec spec;
    private final Supplier<Block> block;

    private ModFluid(Properties properties, FluidSpec spec, Supplier<Block> block) {
        super(properties);
        this.spec = spec;
        this.block = block;
    }

    /** Registers the fluid of {@code id}; {@code block} is read only once the game asks, the bucket is named by its id. */
    static FluidRegistry.Fluids register(Identifier id, FluidSpec spec, Supplier<Block> block, Supplier<Item> bucket) {
        Properties properties = Properties.of()
                .bucketItem(ResourceKey.create(Registries.ITEM, FluidRegistry.bucketId(id)))
                .explosionResistance(spec.explosionResistance())
                .soundEvent(FluidRegistry.pickupSound(spec));
        FlowingFluid vanilla = switch (spec.behavesLike()) {
            case WATER -> Fluids.WATER;
            case LAVA -> Fluids.LAVA;
            case NONE -> null;
        };
        if (vanilla != null) {
            properties.drag(vanilla.getDrag()).fallDistanceMultiplier(vanilla.getFallDistanceMultiplier()).fogType(vanilla.getFogType());
        }
        ModFluid fluid = new ModFluid(properties, spec, block);
        Registry.register(BuiltInRegistries.FLUID, id, fluid);
        return new FluidRegistry.Fluids(fluid, fluid, fluid);
    }

    @Override
    protected boolean canConvertToSource(ServerLevel level) {
        return spec.infinite();
    }

    @Override
    protected void beforeDestroyingBlock(LevelAccessor level, BlockPos pos, BlockState state) {
        FluidRegistry.beforeDestroyingBlock(level, pos, state);
    }

    /** Falling into another liquid a mixing rule names makes the rule's {@code flowing} block there ({@link FluidMixing#fallInto}). */
    @Override
    protected void spreadTo(LevelAccessor level, BlockPos pos, BlockState state, Direction direction, FluidState fluid) {
        if (!FluidMixing.fallInto(block.get(), level, pos, direction)) {
            super.spreadTo(level, pos, state, direction, fluid);
        }
    }

    @Override
    protected int getSlopeFindDistance(LevelReader level) {
        return spec.slopeDistance();
    }

    @Override
    protected int getDropOff(LevelReader level) {
        return spec.dropOff();
    }

    @Override
    public int getTickDelay(LevelReader level) {
        return spec.tickDelay();
    }

    @Override
    protected boolean canBeReplacedWith(FluidState state, BlockGetter level, BlockPos pos, FluidState other, Direction direction) {
        return direction == Direction.DOWN && other.getType() != this;
    }

    @Override
    protected BlockState createLegacyBlock(FluidState state) {
        return block.get().defaultBlockState().setValue(LiquidBlock.LEVEL, getLegacyLevel(state));
    }

    @Override
    protected void entityInside(Level level, BlockPos pos, Entity entity, InsideBlockEffectApplier effects) {
        FluidRegistry.insideEffects(spec, effects);
    }
}
`;
}

// The seams --------------------------------------------------------------------------------------

/** The 26.4 seams. */
export const seams: JavaSeams = {
  blocks: {
    soundTypes: SOUND_TYPES,
    soundTypeClass: (file) => file.use('net.minecraft.world.level.block.sounds.BlockSoundSets'),
    soundTypeConstant: (name) => SOUND_ALIASES[name] ?? name,
    ownSounds: ownSoundsExpression,
    ownSoundsHelpers,
    woodTypeSounds: { sign: 'blockSoundSet', hangingSign: 'hangingSignSoundSet' },
    setTypes: SET_TYPES,
    leavesNoAmbientSound: (file) => `${file.use('java.util.Optional')}.empty()`,
    // C07: 26.4's grower has no name (the name map and TreeGrower.CODEC are gone).
    saplingGrower: (treeGrower) => [
      " * The trees are looked up when it grows; 26.4's grower has no name, so no vanilla grower is replaced.",
      ' */',
      `private static final ${treeGrower} GROWER = new ${treeGrower}(`,
    ],
  },
  throwables: {
    // C08, C20: the dispenser behaviour is the item's dispense_behavior component, written only on a
    // dispensable throwable (vanilla's projectile behaviour with the snowball's power scaled by speed).
    registerLines: () => [],
    propertyLines: (file, throwable) =>
      throwable.dispensable
        ? [
            `        .component(${file.use('net.minecraft.core.component.DataComponents')}.DISPENSE_BEHAVIOR, ${file.use('net.minecraft.core.Holder')}.direct(${file.use('java.util.List')}.of(`,
            `                ${file.use('net.minecraft.core.dispenser.ShootProjectileDispenseBehavior')}.builder().power(${javaFloatPower(throwable.speed)}).build()))) // dispensable`,
          ]
        : [],
    classNote: ` A dispenser throws it through
 * {@link ProjectileItem} when the item's {@code dispense_behavior} component holds vanilla's projectile behaviour,
 * which {@code ModItems} gives a dispensable item.`,
    dispenseMembers: [],
  },
  // C09: the entity type and vanilla's spawn egg behaviour in the properties.
  spawnEggProperties: (file, entityType) =>
    `.spawns(${entityType}).dispensed(${dispenseIds(file)}.SPAWN_EGG)`,
  // C10: providers are the built-in client registry, EntityRenderers.register's first argument.
  entityRenderers: {
    register: (file) =>
      `${file.use('net.minecraft.client.renderer.entity.EntityRenderers')}.register(${file.use('net.minecraft.client.core.registries.BuiltInClientRegistries')}.ENTITY_RENDERER, `,
    registerQualified: (typeArgument) =>
      `EntityRenderers.<${typeArgument}>register(net.minecraft.client.core.registries.BuiltInClientRegistries.ENTITY_RENDERER, `,
  },
  // C11: ops over a HolderGetter.Provider (the runtime's 26.4 RecordingOps).
  componentLookup: `new HolderGetter.Provider() {
            @Override
            public <E> Optional<? extends HolderGetter<E>> lookup(ResourceKey<? extends Registry<? extends E>> key) {
                Optional<? extends HolderLookup.RegistryLookup<E>> found = registries.lookup(key);
                if (found.isEmpty()) {
                    missing.add(key.identifier());
                }
                return found;
            }
        }`,
  // C12: the update tag over a HolderGetter.Provider; the display reads a full lookup.
  blockEntityUpdateTag: `    public CompoundTag getUpdateTag(net.minecraft.core.HolderGetter.Provider registries) {
        if (display == null) {
            return super.getUpdateTag(registries);
        }
        return registries instanceof HolderLookup.Provider lookup ? display.updateTag(this, lookup) : new CompoundTag();
    }`,
  // C13: the boat type and vanilla's boat behaviour in the item's properties (the runtime's 26.4
  // Dispensing.boat and VersionedBoatItem).
  boats: {
    itemFactory: (type) => `boat -> new ${type}(`,
    itemPropertyLines: (file) => [`        .spawns(boat).dispensed(${dispenseIds(file)}.BOAT)`],
    itemConstructor: (name, _entityType, _abstractBoat, itemType) => [
      `public ${name}(${itemType}.Properties properties) {`,
      '    super(properties);',
      '}',
    ],
    imports: ['import net.minecraft.core.dispenser.DispenseBehaviorIds;'],
    blockImports: [],
    chestItem: (type, key) =>
      `new BoatItem(new Item.Properties().setId(${key}).stacksTo(1).spawns(${type}).dispensed(DispenseBehaviorIds.BOAT))`,
    dispenseLines: () => [],
    registerNote: ` * <p>Each boat item and chest boat item carries vanilla's boat dispenser behaviour as its item property
 * {@code dispensed(DispenseBehaviorIds.BOAT)}. {@link #register} (from the mod initialiser, after every item) puts the
 * chest boat into the boat's creative tab right after it, and logs the entity types. The client draws them with
 * vanilla's renderer ({@code client.boat.BoatRenderers}).`,
  },
  // C14: vanilla's private PoiTypes.register by its Mojang name (the runtime's 26.4 PoiTypes);
  // Fabric API has no PoiHelper on 26.4.
  professions: {
    imports: [
      'java.lang.reflect.InvocationTargetException',
      'java.lang.reflect.Method',
      'java.util.Set',
    ],
    registerComment:
      "            // One ticket and range 1, as vanilla's workstations; vanilla's PoiTypes.register also fills its state map.",
    registerFailure: [
      '            LOGGER.error("{}: point of interest {} could not be registered ({}); the profession is not registered", file, id,',
      '                    e.getMessage());',
    ],
    registerPoi: [
      "    /** Vanilla's private {@code PoiTypes.register(ResourceKey, Set, int, int)}, by reflection (the game is not obfuscated). */",
      '    private static PoiType registerPoi(Identifier id, Block jobSite) {',
      '        try {',
      '            Method register = net.minecraft.world.entity.ai.village.poi.PoiTypes.class.getDeclaredMethod("register",',
      '                    ResourceKey.class, Set.class, int.class, int.class);',
      '            register.setAccessible(true);',
      '            Object registered = register.invoke(null, ResourceKey.create(Registries.POINT_OF_INTEREST_TYPE, id),',
      '                    ImmutableSet.copyOf(jobSite.getStateDefinition().getPossibleStates()), 1, 1);',
      '            return registered instanceof Holder<?> holder ? (PoiType) holder.value() : (PoiType) registered;',
      '        } catch (InvocationTargetException e) {',
      '            throw new IllegalStateException("PoiTypes.register: " + e.getCause(), e.getCause());',
      '        } catch (ReflectiveOperationException e) {',
      '            throw new IllegalStateException("PoiTypes.register(ResourceKey, Set, int, int) not found: " + e, e);',
      '        }',
      '    }',
    ],
  },
  commands: {
    argumentTypes: ARGUMENT_TYPES,
    // C15: the runtime's CommandBuilder levels; Commands.LEVEL_* are gone.
    permission: (file, commands, level) =>
      `.requires(${commands}.hasPermission(new ${file.use('net.minecraft.server.permissions.PermissionCheck')}.Require(${file.use('net.minecraft.server.permissions.Permissions')}.${PERMISSIONS[level]})))`,
  },
  // C17: one fluid a liquid, vanilla's filled-bucket behaviour named in the bucket's properties.
  fluids: {
    classNames: ['ModFluid'],
    classes: (fluidPackage) => [['ModFluid', modFluidJava(fluidPackage)]],
    registryImports: ['import net.minecraft.core.dispenser.DispenseBehaviorIds;'],
    registryBlockImports: [],
    dispenseLookup: [],
    bucketProperties: '.dispensed(DispenseBehaviorIds.FILLED_BUCKET)',
    dispenseRegistration: [],
    registeredIds: 'List.of(id)',
    rendererRegister: 'FluidRenderingRegistry.register(entry.fluids().still(), model);',
    registryNote:
      ' * The fluids (ADR 0099 D1, D2): per fluid, the fluid {@code <id>} (its states are the source and the flowing liquid),',
    fluidsNote:
      '    /** The fluids one definition registers: one fluid, which is the source, the still and the flowing entry alike. */',
    flowingIdMethod: [],
    renderersNote:
      ' * {@code FluidRenderingRegistry} for the fluid (its source and flowing states), with the still, flowing and optional overlay',
    // C19: 26.4's entities swim in a water-like or lava-like fluid through the runtime's own Mixin.
    entityMixins: RUNTIME_VERSION_MIXINS,
  },
  // C18
  clientSeams: RUNTIME_CLIENT_SEAMS,
  notes: {
    bedHome:
      "     * Makes every head state of {@code bed} a villager home (the runtime's 26.4 {@code PoiTypes.addHome}): joining",
    portalFillFlags:
      '     * fills its own portal with (read with {@code javap -c} on 26.3 and 26.4): clients are told, but no',
    copperAge:
      '    /** An age rule: only a block that already ages as copper does takes a next stage (26.4). */',
    containerMenusSlot: ' * 26.4, F7 of the plan).',
    particleLayers: ` * Written from ADR 0080, never from a vanilla particle class; it touches no member that differs between 26.3 and
 * 26.4 (the {@code Layer} constants are read, never constructed).`,
    emitterMobs: ` * written in and decoded with the runtime's closed Codecs when the client starts. Every mob of the project is drawn
 * by the runtime's renderer copied into this project ({@code MsmVanillaRenderer}), not with GeckoLib.`,
    emitterGeo:
      "    /** Whether {@code type}'s emitters and hands are placed as a GeckoLib mob's: every project mob's are. */",
  },
  vanilla: {
    projectileItems: VANILLA_PROJECTILE_ITEMS,
    mobEffects: VANILLA_MOB_EFFECTS,
    particleOptions: PARTICLE_OPTIONS,
  },
  // ADR 0157's amendment G2 (B1219): GeckoLib draws every mob of a project with a renderer: geckolib
  // mob, as on 26.3, with 26.3's notes; a project without one keeps the runtime's own renderer,
  // copied (D5 as amended after B1340), so its eject is as before GeckoLib came to 26.4.
  geckolibMobs: {
    projects: 'with-a-geckolib-mob',
    notes: {
      emitterMobs: ` * written in and decoded with the runtime's closed Codecs when the client starts. Every mob of the project is drawn
 * with GeckoLib.`,
      emitterGeo: '    /** Whether {@code type} is drawn with GeckoLib: every project mob is. */',
    },
  },
};
