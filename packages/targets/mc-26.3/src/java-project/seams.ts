/**
 * The 26.3 seams of the shared Java generator (ADR 0157 D2; `@msm/target-java-project`): every
 * Mojang, Fabric and Java name the eject writes that differs between versions, as 26.3 has it.
 * The values are the 26.3 generator's own text, moved here byte for byte (ADR 0157 D3), so 26.3's
 * ejects are unchanged. The sites are the spike B1340's (`docs/reference/spikes/b1340/README.md`,
 * JQ3): C01 to C18, and the emitted lines that name a version. Minecraft 26.3, Mojang names.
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
  nullable,
  type OptionField,
  opt,
  putText,
  registries,
  req,
  SOUND_EVENTS,
  typedAfter,
} from '@msm/target-java-project';
import { SOUND_TYPES } from '../sound-types';
import { RUNTIME_CLIENT_SEAMS, RUNTIME_VERSION_MIXINS } from './runtime-client-seams.generated';

// Vanilla facts ----------------------------------------------------------------------------------

/**
 * The vanilla items a mob may fire (`TargetFacts.entities.projectileItems`, kept equal by a test;
 * the seams cannot import the target, which imports them).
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
];

/**
 * The vanilla `mob_effect` registry (paths in the `minecraft` namespace), from the vendored
 * `vendor/mcmeta/registries.json`; a test keeps the two equal.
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
 * vendored vanilla-mcdoc `minecraft:particle` dispatcher, fields current on 26.3; a test ties the
 * two). A block state is a block id only: the `{Name, Properties}` form fails at server start
 * (B352).
 */
export const PARTICLE_OPTIONS: Readonly<Record<string, Readonly<Record<string, OptionField>>>> = {
  'minecraft:block': { block_state: req('block_id') },
  'minecraft:block_crumble': { block_state: req('block_id') },
  'minecraft:block_marker': { block_state: req('block_id') },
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

/** MSM set type names (`BlockType.SetType`) to the 26.3 `BlockSetType` constant (`BlockSetTypes`; C05). */
const SET_TYPES: Readonly<Record<string, string>> = {
  wood: 'OAK',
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
 * `ModBlocks.ownSounds(...)` of a block with `block_sounds` (C02): a `SoundType` built from its events.
 *
 * @param soundType - The `SoundType` constant of the block's `sound_type`.
 */
function ownSoundsExpression(
  file: JavaFile,
  modBlocks: string,
  blockId: string,
  soundType: string,
  spec: BlockSoundsSpec,
): string {
  const type = file.use('net.minecraft.world.level.block.SoundType');
  const number = (value: number | undefined): string =>
    value === undefined ? 'Float.NaN' : javaFloat(value);
  return `${modBlocks}.ownSounds(${identifierExpression(file, blockId)}, ${type}.${soundType}, ${number(spec.volume)}, ${number(spec.pitch)}, ${SOUND_EVENTS.map((event) => nullable(file, spec.events[event])).join(', ')})`;
}

/**
 * The `ModBlocks` helpers `ownSounds`, `ownSetType` and `soundEvent` (the runtime's 26.3 `OwnSounds.build`,
 * `OwnSounds.event` and `BlockSetTypes.of`), as lines at indentation level 0 (C02, C03).
 */
function ownSoundsHelpers(file: JavaFile, modId: string): string[] {
  const identifier = file.use('net.minecraft.resources.Identifier');
  const soundType = file.use('net.minecraft.world.level.block.SoundType');
  const soundEvent = file.use('net.minecraft.sounds.SoundEvent');
  const setType = file.use('net.minecraft.world.level.block.state.properties.BlockSetType');
  const builtIn = file.use('net.minecraft.core.registries.BuiltInRegistries');
  const optional = file.use('java.util.Optional');
  const logger = file.use('org.slf4j.LoggerFactory');
  return [
    '',
    '/**',
    " * A block's own sounds (block_sounds, ADR 0105 D1): each event not given (null), and the volume and pitch (NaN), are",
    " * {@code base}'s, the block's sound_type.",
    ' */',
    `public static ${soundType} ownSounds(${identifier} block, ${soundType} base, float volume, float pitch, ${identifier} breakSound,`,
    `        ${identifier} step, ${identifier} place, ${identifier} hit, ${identifier} fall) {`,
    `    return new ${soundType}(Float.isNaN(volume) ? base.getVolume() : volume, Float.isNaN(pitch) ? base.getPitch() : pitch,`,
    '            soundEvent(block, "block_sounds: break", breakSound, base.getBreakSound()),',
    '            soundEvent(block, "block_sounds: step", step, base.getStepSound()),',
    '            soundEvent(block, "block_sounds: place", place, base.getPlaceSound()),',
    '            soundEvent(block, "block_sounds: hit", hit, base.getHitSound()),',
    '            soundEvent(block, "block_sounds: fall", fall, base.getFallSound()));',
    '}',
    '',
    '/**',
    " * A set type of the block's own (ADR 0105 D2), named by its id and not registered: every setting not given is",
    " * {@code base}'s; {@code sounds} (null: base's) are the block sounds of a block with block_sounds.",
    ' */',
    `public static ${setType} ownSetType(${identifier} block, ${setType} base, ${soundType} sounds, boolean byHand, boolean byWind,`,
    `        boolean arrows, ${setType}.PressurePlateSensitivity plate, ${identifier} open, ${identifier} close, ${identifier} press,`,
    `        ${identifier} release) {`,
    `    ${soundEvent} o = soundEvent(block, "set_type: sounds: open", open, null);`,
    `    ${soundEvent} c = soundEvent(block, "set_type: sounds: close", close, null);`,
    `    ${soundEvent} p = soundEvent(block, "set_type: sounds: press", press, null);`,
    `    ${soundEvent} r = soundEvent(block, "set_type: sounds: release", release, null);`,
    `    return new ${setType}(block.toString(), byHand, byWind, arrows, plate, sounds != null ? sounds : base.soundType(),`,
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
    `        ${logger}.getLogger(${javaString(modId)}).warn("block {}: {}: unknown sound event {}; {} is used", block, field, sound,`,
    '                fallback == null ? "the base set type\'s" : "the sound type\'s");',
    '    }',
    '    return found.orElse(fallback);',
    '}',
  ];
}

// Commands (C15, C16) -------------------------------------------------------------------------

/** The `Commands.LEVEL_*` constant of each permission level (C15). */
const LEVELS = [
  'LEVEL_ALL',
  'LEVEL_MODERATORS',
  'LEVEL_GAMEMASTERS',
  'LEVEL_ADMINS',
  'LEVEL_OWNERS',
];

/** A registry-checked resource argument over `registry` (`Registries.<registry>`). */
const resource = (registry: string): Pick<ArgumentKind, 'type' | 'put'> => ({
  type: (cls, file) => `${cls}.resource(buildContext, ${registries(file)}.${registry})`,
  put: (cls, name, file) =>
    putText(
      name,
      `${cls}.getResource(context, ${name}, ${registries(file)}.${registry}).key().identifier().toString()`,
    ),
});
/**
 * MSM's 44 argument kinds as this target's `TargetFacts.commands.argumentTypes` writes them
 * (parser and properties, in the facts' order), with the Brigadier type the generated code builds
 * and the macro value it hands on, exactly as the runtime's `CommandArguments` (ADR 0096 D1, ADR
 * 0111 D2 as amended after B525).
 */
export const ARGUMENT_TYPES: ArgumentTypes = {
  integer: {
    parser: 'brigadier:integer',
    java: 'com.mojang.brigadier.arguments.IntegerArgumentType',
    type: (cls) => `${cls}.integer()`,
    bounded: boundedType('integer', 'Integer.MIN_VALUE', 'Integer.MAX_VALUE', (n) =>
      String(Math.trunc(n)),
    ),
    put: (cls, name) => [`args.putInt(${name}, ${cls}.getInteger(context, ${name}));`],
  },
  number: {
    parser: 'brigadier:double',
    java: 'com.mojang.brigadier.arguments.DoubleArgumentType',
    type: (cls) => `${cls}.doubleArg()`,
    bounded: boundedType('doubleArg', '-Double.MAX_VALUE', 'Double.MAX_VALUE', (n) =>
      Number.isInteger(n) ? `${n}.0` : String(n),
    ),
    put: (cls, name) => [`args.putDouble(${name}, ${cls}.getDouble(context, ${name}));`],
  },
  word: {
    parser: 'brigadier:string',
    properties: { type: 'word' },
    java: 'com.mojang.brigadier.arguments.StringArgumentType',
    type: (cls) => `${cls}.word()`,
    put: (cls, name) => putText(name, `${cls}.getString(context, ${name})`),
  },
  text: {
    parser: 'brigadier:string',
    properties: { type: 'greedy' },
    java: 'com.mojang.brigadier.arguments.StringArgumentType',
    type: (cls) => `${cls}.greedyString()`,
    put: (cls, name) => putText(name, `${cls}.getString(context, ${name})`),
  },
  boolean: {
    parser: 'brigadier:bool',
    java: 'com.mojang.brigadier.arguments.BoolArgumentType',
    type: (cls) => `${cls}.bool()`,
    put: (cls, name) => [`args.putBoolean(${name}, ${cls}.getBool(context, ${name}));`],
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
    type: (cls) => `${cls}.item(buildContext)`,
    put: (cls, name, file) =>
      putText(
        name,
        `${file.use('net.minecraft.core.registries.BuiltInRegistries')}.ITEM.getKey(${cls}.getItem(context, ${name}).item().value()).toString()`,
      ),
  },
  block: {
    parser: 'minecraft:block_state',
    java: 'net.minecraft.commands.arguments.blocks.BlockStateArgument',
    type: (cls) => `${cls}.block(buildContext)`,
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
    type: (cls) => `${cls}.time()`,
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
    put: (cls, name) => putText(name, `${cls}.getName(context, ${name}).getScoreboardName()`),
  },
  score_holders: {
    parser: 'minecraft:score_holder',
    properties: { amount: 'multiple' },
    java: 'net.minecraft.commands.arguments.ScoreHolderArgument',
    type: (cls) => `${cls}.scoreHolders()`,
    put: (cls, name, file) =>
      putText(
        name,
        `${cls}.getNames(context, ${name}).stream().map(${file.use('net.minecraft.world.scores.ScoreHolder')}::getScoreboardName).collect(${file.use('java.util.stream.Collectors')}.joining(" "))`,
      ),
  },
  item_predicate: {
    parser: 'minecraft:item_predicate',
    java: 'net.minecraft.commands.arguments.item.ItemPredicateArgument',
    type: (cls) => `${cls}.itemPredicate(buildContext)`,
    put: typedAfter('getItemPredicate'),
  },
  block_predicate: {
    parser: 'minecraft:block_predicate',
    java: 'net.minecraft.commands.arguments.blocks.BlockPredicateArgument',
    type: (cls) => `${cls}.blockPredicate(buildContext)`,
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
    type: (cls, file) => `${cls}.resourceOrTag(buildContext, ${registries(file)}.BIOME)`,
    put: (cls, name, file) =>
      putText(
        name,
        `${cls}.getResourceOrTag(context, ${name}, ${registries(file)}.BIOME).asPrintable()`,
      ),
  },
  // Key types: a registry-checked argument over structures disconnects every client (B525).
  structure: {
    parser: 'minecraft:resource_key',
    properties: { registry: 'minecraft:worldgen/structure' },
    java: 'net.minecraft.commands.arguments.ResourceKeyArgument',
    type: (cls, file) => `${cls}.key(${registries(file)}.STRUCTURE)`,
    put: (cls, name) =>
      putText(name, `${cls}.getStructure(context, ${name}).key().identifier().toString()`),
  },
  structure_or_tag: {
    parser: 'minecraft:resource_or_tag_key',
    properties: { registry: 'minecraft:worldgen/structure' },
    java: 'net.minecraft.commands.arguments.ResourceOrTagKeyArgument',
    type: (cls, file) => `${cls}.resourceOrTagKey(${registries(file)}.STRUCTURE)`,
    put: (cls, name, file) =>
      putText(
        name,
        `${cls}.getResourceOrTagKey(context, ${name}, ${registries(file)}.STRUCTURE, NO_STRUCTURE).asPrintable()`,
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
    type: (cls) => `${cls}.particle(buildContext)`,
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
    type: (cls) => `${cls}.textComponent(buildContext)`,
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
    java: 'net.minecraft.commands.arguments.ResourceOrIdArgument',
    type: (cls) => `${cls}.dialog(buildContext)`,
    put: (cls, name) =>
      putText(
        name,
        `${cls}.getDialog(context, ${name}).unwrapKey().map(k -> k.identifier().toString()).orElseGet(() -> typed(context, ${name}))`,
      ),
  },
  loot_table: {
    parser: 'minecraft:loot_table',
    java: 'net.minecraft.commands.arguments.ResourceOrIdArgument',
    type: (cls) => `${cls}.lootTable(buildContext)`,
    put: (cls, name) =>
      putText(
        name,
        `${cls}.getLootTable(context, ${name}).unwrapKey().map(k -> k.identifier().toString()).orElseGet(() -> typed(context, ${name}))`,
      ),
  },
  advancement: {
    parser: 'minecraft:resource_key',
    properties: { registry: 'minecraft:advancement' },
    java: 'net.minecraft.commands.arguments.ResourceKeyArgument',
    type: (cls, file) => `${cls}.key(${registries(file)}.ADVANCEMENT)`,
    put: (cls, name) => putText(name, `${cls}.getAdvancement(context, ${name}).id().toString()`),
  },
  recipe: {
    parser: 'minecraft:resource_key',
    properties: { registry: 'minecraft:recipe' },
    java: 'net.minecraft.commands.arguments.ResourceKeyArgument',
    type: (cls, file) => `${cls}.key(${registries(file)}.RECIPE)`,
    put: (cls, name) =>
      putText(name, `${cls}.getRecipe(context, ${name}).id().identifier().toString()`),
  },
};

// Fluids (C17) --------------------------------------------------------------------------------

/** `fluid/ModFluid.java` and `fluid/ModFlowingFluid.java`: the 26.3 `MsmFluid` seam (two fluids per liquid). */
function modFluidJava(fluidPackage: string): string {
  return `// Generated by MCSuperMods: msm_runtime's 26.3 MsmFluid as a plain class.
package ${fluidPackage};

import java.util.Optional;
import java.util.function.Supplier;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvent;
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
import net.minecraft.world.level.material.Fluid;
import net.minecraft.world.level.material.FluidState;

/**
 * The still (source) fluid of a liquid, registered as {@code <id>}; {@link ModFlowingFluid} is the flowing one,
 * registered as {@code <ns>:flowing_<path>}. Both read the same {@link FluidSpec}; everything else is vanilla's
 * {@code FlowingFluid}. Swimming, drowning and fog come from the fluid tags (data).
 */
public class ModFluid extends FlowingFluid {
    /** The two fluids of one liquid, linked once both exist. */
    static final class Pair {
        ModFluid source;
        ModFlowingFluid flowing;
    }

    final FluidSpec spec;
    final Pair pair;
    final Supplier<Block> block;
    final Supplier<Item> bucket;

    ModFluid(FluidSpec spec, Pair pair, Supplier<Block> block, Supplier<Item> bucket) {
        this.spec = spec;
        this.pair = pair;
        this.block = block;
        this.bucket = bucket;
    }

    /** Registers the source and the flowing fluid of {@code id}; {@code block} and {@code bucket} are read only once the game asks. */
    static FluidRegistry.Fluids register(Identifier id, FluidSpec spec, Supplier<Block> block, Supplier<Item> bucket) {
        Pair pair = new Pair();
        pair.source = new ModFluid(spec, pair, block, bucket);
        pair.flowing = new ModFlowingFluid(spec, pair, block, bucket);
        Registry.register(BuiltInRegistries.FLUID, id, pair.source);
        Registry.register(BuiltInRegistries.FLUID, FluidRegistry.flowingId(id), pair.flowing);
        return new FluidRegistry.Fluids(pair.source, pair.source, pair.flowing);
    }

    @Override
    public Fluid getFlowing() {
        return pair.flowing;
    }

    @Override
    public Fluid getSource() {
        return pair.source;
    }

    @Override
    public Item getBucket() {
        return bucket.get();
    }

    @Override
    public boolean isSame(Fluid fluid) {
        return fluid == pair.source || fluid == pair.flowing;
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
    protected boolean canBeReplacedWith(FluidState state, BlockGetter level, BlockPos pos, Fluid other, Direction direction) {
        return direction == Direction.DOWN && !isSame(other);
    }

    @Override
    protected float getExplosionResistance() {
        return spec.explosionResistance();
    }

    @Override
    protected BlockState createLegacyBlock(FluidState state) {
        return block.get().defaultBlockState().setValue(LiquidBlock.LEVEL, getLegacyLevel(state));
    }

    @Override
    protected void entityInside(Level level, BlockPos pos, Entity entity, InsideBlockEffectApplier effects) {
        FluidRegistry.insideEffects(spec, effects);
    }

    @Override
    public Optional<SoundEvent> getPickupSound() {
        return Optional.of(FluidRegistry.pickupSound(spec));
    }

    @Override
    public boolean isSource(FluidState state) {
        return true;
    }

    @Override
    public int getAmount(FluidState state) {
        return 8;
    }
}
`;
}

/** `fluid/ModFlowingFluid.java`. */
function modFlowingFluidJava(fluidPackage: string): string {
  return `// Generated by MCSuperMods: msm_runtime's 26.3 MsmFlowingFluid as a plain class.
package ${fluidPackage};

import java.util.function.Supplier;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.StateDefinition;
import net.minecraft.world.level.material.Fluid;
import net.minecraft.world.level.material.FluidState;

/** The flowing fluid of a liquid, registered as {@code <ns>:flowing_<path>}: it carries a {@code level} and is never a source. */
public final class ModFlowingFluid extends ModFluid {
    ModFlowingFluid(FluidSpec spec, Pair pair, Supplier<Block> block, Supplier<Item> bucket) {
        super(spec, pair, block, bucket);
    }

    @Override
    protected void createFluidStateDefinition(StateDefinition.Builder<Fluid, FluidState> builder) {
        super.createFluidStateDefinition(builder);
        builder.add(LEVEL);
    }

    @Override
    public boolean isSource(FluidState state) {
        return false;
    }

    @Override
    public int getAmount(FluidState state) {
        return state.getValue(LEVEL);
    }
}
`;
}

// The seams --------------------------------------------------------------------------------------

/** The 26.3 seams. */
export const seams: JavaSeams = {
  blocks: {
    soundTypes: SOUND_TYPES,
    soundTypeClass: (file) => file.use('net.minecraft.world.level.block.SoundType'),
    soundTypeConstant: (name) => name,
    ownSounds: ownSoundsExpression,
    ownSoundsHelpers,
    woodTypeSounds: { sign: 'soundType', hangingSign: 'hangingSignSoundType' },
    setTypes: SET_TYPES,
    leavesNoAmbientSound: (file) =>
      `${file.use('net.minecraft.world.level.block.sounds.AmbientLeavesBlockSoundPlayer')}.noAmbientSound()`,
    saplingGrower: (treeGrower, blockId) => [
      ' * The trees are looked up when it grows; the grower is named after the sapling, so no vanilla grower is replaced.',
      ' */',
      `private static final ${treeGrower} GROWER = new ${treeGrower}(${javaString(blockId)},`,
    ],
  },
  throwables: {
    // C08: registered with the dispenser when dispensable (C20); thrown through ProjectileItem.
    registerLines: (file, field, throwable) =>
      throwable.dispensable
        ? [
            `${file.use('net.minecraft.world.level.block.DispenserBlock')}.registerProjectileBehavior(${field}); // dispensable: thrown through ProjectileItem`,
          ]
        : [],
    propertyLines: () => [],
    classNote: ` A dispenser throws it through
 * {@link ProjectileItem} when the item is registered with {@code DispenserBlock.registerProjectileBehavior}.`,
    dispenseMembers: [
      '',
      "    /** Vanilla's snowball dispense settings, with the power scaled by {@code speed}. */",
      '    @Override',
      '    public DispenseConfig createDispenseConfig() {',
      '        return DispenseConfig.builder().power(settings.speed() * DISPENSE_POWER_FACTOR).build();',
      '    }',
    ],
  },
  // C09
  spawnEggProperties: (_file, entityType) => `.spawnEgg(${entityType})`,
  // C10: vanilla's EntityRenderers.register, widened by Fabric API.
  entityRenderers: {
    register: (file) =>
      `${file.use('net.minecraft.client.renderer.entity.EntityRenderers')}.register(`,
    registerQualified: (typeArgument) => `EntityRenderers.<${typeArgument}>register(`,
  },
  // C11
  componentLookup: `new RegistryOps.RegistryInfoLookup() {
            @Override
            @SuppressWarnings("unchecked")
            public <E> Optional<HolderGetter<E>> lookup(ResourceKey<? extends Registry<? extends E>> key) {
                Optional<? extends HolderLookup.RegistryLookup<E>> found = registries.lookup(key);
                if (found.isEmpty()) {
                    missing.add(key.identifier());
                }
                return found.map(l -> (HolderGetter<E>) l);
            }
        }`,
  // C12
  blockEntityUpdateTag: `    public CompoundTag getUpdateTag(HolderLookup.Provider registries) {
        return display == null ? super.getUpdateTag(registries) : display.updateTag(this, registries);
    }`,
  // C13: the boat type in the item's constructor, and a dispenser behaviour per boat item.
  boats: {
    itemFactory: (type) => `boat -> new ${type}(boat, `,
    itemPropertyLines: () => [],
    itemConstructor: (name, entityType, abstractBoat, itemType) => [
      `public ${name}(${entityType}<? extends ${abstractBoat}> boat, ${itemType}.Properties properties) {`,
      '    super(boat, properties);',
      '}',
    ],
    imports: ['import net.minecraft.core.dispenser.BoatDispenseItemBehavior;'],
    blockImports: ['import net.minecraft.world.level.block.DispenserBlock;'],
    chestItem: (type, key) =>
      `new BoatItem(${type}, new Item.Properties().setId(${key}).stacksTo(1))`,
    dispenseLines: (item, type) => [
      `DispenserBlock.registerBehavior(${item}, new BoatDispenseItemBehavior(${type}));`,
    ],
    registerNote: ` * <p>{@link #register} (from the mod initialiser, after every item) gives each boat item and chest boat item vanilla's
 * boat dispenser behaviour ({@link BoatDispenseItemBehavior}), puts the chest boat into the boat's creative tab right
 * after it, and logs the entity types. The client draws them with vanilla's renderer ({@code client.boat.BoatRenderers}).`,
  },
  // C14: Fabric's PoiHelper.
  professions: {
    imports: ['net.fabricmc.fabric.api.object.builder.v1.world.poi.PoiHelper'],
    registerComment:
      "            // One ticket and range 1, as vanilla's workstations; PoiHelper also fills vanilla's state map.",
    registerFailure: [
      '            LOGGER.error("{}: point of interest {} could not be registered (PoiHelper: {}); the profession is not registered", file, id,',
      '                    e.toString());',
    ],
    registerPoi: [
      '    @SuppressWarnings("removal") // PoiHelper is the only registration route on 26.3 (ADR 0098 D2)',
      '    private static PoiType registerPoi(Identifier id, Block jobSite) {',
      '        return PoiHelper.register(id, 1, 1, jobSite);',
      '    }',
    ],
  },
  commands: {
    argumentTypes: ARGUMENT_TYPES,
    permission: (_file, commands, level) =>
      `.requires(${commands}.hasPermission(${commands}.${LEVELS[level]}))`,
  },
  // C17: two fluids a liquid (still and flowing), vanilla's water bucket behaviour for the bucket.
  fluids: {
    classNames: ['ModFluid', 'ModFlowingFluid'],
    classes: (fluidPackage) => [
      ['ModFluid', modFluidJava(fluidPackage)],
      ['ModFlowingFluid', modFlowingFluidJava(fluidPackage)],
    ],
    registryImports: ['import net.minecraft.core.dispenser.DispenseItemBehavior;'],
    registryBlockImports: ['import net.minecraft.world.level.block.DispenserBlock;'],
    dispenseLookup: [
      '        DispenseItemBehavior dispense = DispenserBlock.DISPENSER_REGISTRY.get(Items.WATER_BUCKET);',
      '        if (dispense == null) {',
      '            LOGGER.warn("fluid {}: vanilla\'s water bucket has no dispenser behaviour yet; the bucket is dropped by dispensers", id);',
      '        }',
    ],
    bucketProperties: '',
    dispenseRegistration: [
      '        if (dispense != null) {',
      '            DispenserBlock.registerBehavior(item, dispense);',
      '        }',
    ],
    registeredIds: 'List.of(id, flowingId(id))',
    rendererRegister:
      'FluidRenderingRegistry.register(entry.fluids().still(), entry.fluids().flowing(), model);',
    registryNote:
      ' * The fluids (ADR 0099 D1, D2): per fluid, the still fluid {@code <id>} and the flowing fluid {@code <ns>:flowing_<path>},',
    fluidsNote:
      '    /** The fluids one definition registers: the source (a bucket holds it), the still and the flowing entry. */',
    flowingIdMethod: [
      '',
      "    /** The flowing fluid's id: {@code flowing_} before the last path segment. */",
      '    public static Identifier flowingId(Identifier id) {',
      '        String path = id.getPath();',
      "        int slash = path.lastIndexOf('/');",
      '        return id.withPath(path.substring(0, slash + 1) + "flowing_" + path.substring(slash + 1));',
      '    }',
    ],
    renderersNote:
      ' * {@code FluidRenderingRegistry} for the still and the flowing fluid, with the still, flowing and optional overlay',
    // 26.3 swims through the fluid tags alone (the runtime's MixinVersions.entityFluid() is false).
    entityMixins: RUNTIME_VERSION_MIXINS,
  },
  // C18
  clientSeams: RUNTIME_CLIENT_SEAMS,
  notes: {
    bedHome:
      "     * Makes every head state of {@code bed} a villager home (the runtime's 26.3 {@code PoiTypes.addHome}): joining",
    portalFillFlags:
      '     * fills its own portal with (read with {@code javap -c} on 26.3 and 26.4-snapshot-7): clients are told, but no',
    copperAge:
      '    /** An age rule: only a block that already ages as copper does takes a next stage (26.3). */',
    containerMenusSlot: ' * 26.4, F7 of the plan).',
    particleLayers: ` * Written from ADR 0080, never from a vanilla particle class; it touches no member that differs between 26.3 and
 * 26.4-snapshot-7 (the {@code Layer} constants are read, never constructed).`,
    emitterMobs: ` * written in and decoded with the runtime's closed Codecs when the client starts. Every mob of the project is drawn
 * with GeckoLib.`,
    emitterGeo: '    /** Whether {@code type} is drawn with GeckoLib: every project mob is. */',
  },
  vanilla: {
    projectileItems: VANILLA_PROJECTILE_ITEMS,
    mobEffects: VANILLA_MOB_EFFECTS,
    particleOptions: PARTICLE_OPTIONS,
  },
  // GeckoLib 5 (TargetFacts.geckolib): every mob of every project, whatever its renderer (ADR 0072 D8).
  geckolibMobs: { projects: 'every-project' },
};
