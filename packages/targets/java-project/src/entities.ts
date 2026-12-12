/**
 * Entities: `ModEntities.java` (registration as the runtime's `MsmEntityRegistrar`:
 * `FabricEntityType.Builder.createMob(factory, category, mob -> mob.defaultAttributes(...)
 * .spawnPlacement(type, heightmap, rule)).sized(w, h).eyeHeight(f).fireImmune().build(key)`,
 * the spawn egg `SpawnEggItem(Item.Properties.setId(key).spawnEgg(type))` and the natural
 * spawn through `BiomeModifications.addSpawn`), and one `entity/<Name>Entity.java` per entity:
 * a `PathfinderMob implements GeoEntity` mirroring `MsmEntity` (attributes, goals, the four
 * trigger overrides, `msm:on_tick` from `customServerAiStep` with the shared `TickLimiter` and
 * `msm:on_spawn` from `finalizeSpawn` (ADR 0061 D3), the loot table, the mob sounds of ADR 0057
 * D6; `run_function` in the entity's events runs as the player when there is one, else as the
 * mob itself) and `MsmGeoEntity` (the
 * `msm_main` and `msm_triggered` controllers; `msm_main` plays the `sit`, `swim` and `fly`
 * states of ADR 0071 D6 as `GeoControllers.loop`). Taming, breeding and riding (ADR 0071 D9)
 * mirror `MobTaming`, `MobBreeding` and `MobRiding`: the right click's steps (breeding food,
 * taming food and the sit toggle, mounting, then `msm:on_interact`) as private methods, the
 * component goals after the definition's own, a wild tameable animal that never breeds, and
 * `PlayerRideableJumping` on rideable mobs. A `sounds` id that is not registered keeps the
 * vanilla sound and is warned about once the server has started, as the runtime's
 * `MsmEntityRegistrar.checkAfterStart`. Batch 2 (ADR 0098 D5, ADR 0109; B537b): mount storage
 * (`entity/MobStorage`), fish buckets (`Bucketable` on the mob, `<id>_bucket` as vanilla's
 * `MobBucketItem` or the shared `DryBucketItem`), hovering (`HoverMoveControl`), phasing
 * (`PhaseChargeGoal`, a tick without physics), the dash and the habit goals over the shared
 * `MobHabits` (copied from the runtime, `templates/mob-habits-java.ts`). Traders and shoulder
 * pets (ADR 0098 D1, D4; ADR 0107 D1 to D3; ADR 0109 D2; eject 2c): a trader is a `Merchant`
 * whose methods go to the shared `MobTrader` (levels, restock, reputation through
 * `TraderReputation`, demand, the work site through `RestockAtWorkSiteGoal`, `on_trade` as the
 * entity's own event method), its right click after mounting; a shoulder pet is a
 * `MobShoulder.Pet` with the synched perch flags and the lazily made `MobShoulder` with its
 * `PerchOnOwnerGoal` (copied from the runtime, `templates/mob-traders-java.ts`).
 * GeckoLib 5, Mojang names.
 *
 * @packageDocumentation
 */

import type { DefinitionInput, JsonObject } from '@msm/plugin-api';
import {
  type Events,
  eventMethod,
  eventMethods,
  fireCall,
  noteActions,
  playAnimations,
  readEvents,
  TRIGGERED_CONTROLLER,
} from './actions';
import { tabLine } from './blocks';
import { classPath, type GenerationContext, packageOf } from './context';
import { noteMobEmitters, readEmitter } from './emitters';
import {
  identifierExpression,
  indent,
  JavaFile,
  javaFloat,
  javaInt,
  javaString,
  trimBlank,
} from './java';
import { className, constantName, NameTable, splitId } from './names';
import { noteParticleSpecs } from './particles';
import { checkFormat, type Reader, readDefinition } from './read';
import { RUNTIME_PACKAGE } from './runtime-client-sources.generated';
import {
  COPY_PACKAGE,
  copiedClass,
  copyClientComponents,
  copyRuntime,
  decodeExpression,
  writeRuntimeStandIn,
} from './runtime-copies';
import { vanillaFacts } from './vanilla';

/** The GeckoLib controller that loops `idle` and `walk`. */
export const MAIN_CONTROLLER = 'msm_main';

const ENTITY_KEYS = [
  'format',
  'base',
  'category',
  'size',
  'eye_height',
  'loot_table',
  'spawn_egg',
  'spawn',
  'components',
  'events',
  'sounds',
];
const SOUND_KEYS = ['ambient', 'hurt', 'death', 'step', 'ambient_interval_ticks'];
/** A sound event id, with or without a namespace, as `Identifier.parse` accepts it. */
const SOUND_ID = /^([a-z0-9_.-]+:)?[a-z0-9_./-]+$/;
const ENTITY_COMPONENTS = [
  'msm:animated_model',
  'msm:health',
  'msm:movement',
  'msm:attack',
  'msm:ai_goals',
  'msm:on_hurt',
  'msm:on_death',
  'msm:on_interact',
  'msm:on_tick',
  'msm:on_spawn',
  'msm:ranged_attack',
  'msm:variants',
  'msm:boss_bar',
  'msm:tameable',
  'msm:breedable',
  'msm:rideable',
  'msm:bucketable',
  'msm:storage',
  'msm:trader',
  'msm:shoulder_riding',
  'msm:held_items',
  'msm:particles',
];
export const CATEGORIES = [
  'monster',
  'creature',
  'ambient',
  'water_creature',
  'water_ambient',
  'underground_water_creature',
  'axolotls',
  'misc',
] as const;
const PLACEMENTS = ['on_ground', 'in_water', 'in_lava', 'no_restrictions'] as const;
const HEIGHTMAPS = [
  'motion_blocking_no_leaves',
  'motion_blocking',
  'world_surface',
  'ocean_floor',
] as const;
const RULES = [
  'mob',
  'monster',
  'surface_monster',
  'any_light_monster',
  'always',
  'animal',
  'water_animal',
] as const;
const GOAL_TYPES = [
  'wander',
  'look_at_player',
  'look_around',
  'melee_attack',
  'flee',
  'follow',
  'ranged_attack',
  'tempt',
  'panic',
  'leap_at_target',
  'swoop',
  'roost',
  'collect_items',
  'dig_items',
  'play_dead',
  'barter',
];

/** `base` (ADR 0070 D1): the vanilla class each generated entity extends. */
const BASES = ['mob', 'animal', 'monster'] as const;
type Base = (typeof BASES)[number];
const BASE_CLASSES: Record<Base, string> = {
  mob: 'net.minecraft.world.entity.PathfinderMob',
  animal: 'net.minecraft.world.entity.TamableAnimal',
  monster: 'net.minecraft.world.entity.monster.Monster',
};
const MOVEMENT_MODES = ['walk', 'fly', 'swim', 'amphibious', 'hover', 'phase'] as const;
/** The modes that fly (`MovementMode.flies`, ADR 0109 D3): `hover` and `phase` fly as `fly` does, with their own extras. */
function fliesIn(mode: MovementMode): boolean {
  return mode === 'fly' || mode === 'hover' || mode === 'phase';
}
type MovementMode = (typeof MOVEMENT_MODES)[number];
const RENDERERS = ['auto', 'geckolib', 'vanilla'] as const;
const BOSS_BAR_COLOURS = ['pink', 'blue', 'red', 'green', 'yellow', 'purple', 'white'] as const;
const BOSS_BAR_OVERLAYS = [
  'progress',
  'notched_6',
  'notched_10',
  'notched_12',
  'notched_20',
] as const;
/** The `ArrowItem`s among them: shot through `ProjectileUtil.getMobArrow` with a bow. */
const ARROW_ITEMS = ['minecraft:arrow', 'minecraft:tipped_arrow', 'minecraft:spectral_arrow'];
/** A bee's flying move control turn (`MobMovement.FLY_MAX_TURN`). */
const FLY_MAX_TURN = 20;
/** The runtime's default `flying_speed` (`EntityComponents.DEFAULT_FLYING_SPEED`). */
const DEFAULT_FLYING_SPEED = 0.4;
/** `Animal.createAnimalAttributes`'s tempt range, which `TemptGoal` reads (`MsmEntityRegistrar.TEMPT_RANGE`). */
const TEMPT_RANGE = 10;
/** The wither's client tracking range in chunks, for boss bars (`MsmEntityRegistrar.BOSS_TRACKING_RANGE`). */
const BOSS_TRACKING_RANGE = 10;
/** A cow's breeding, tempting and parent-following speeds (`MobBreeding`). */
const BREED_SPEED = 1.0;
const BREED_TEMPT_SPEED = 1.25;
const FOLLOW_PARENT_SPEED = 1.25;
/** A vanilla baby's time to grow up (`-AgeableMob.BABY_START_AGE`). */
const VANILLA_GROW_UP_TICKS = 24000;
/** Distance between seats, front to back, in blocks at scale 1 (`MobRiding.SEAT_SPACING`). */
const SEAT_SPACING = 0.7;
/** The dash's forward speed at a full bar and power 1, and its lift, in blocks a tick (`MobRiding.DASH_SPEED`, `DASH_LIFT`). */
const DASH_SPEED = 1.6;
const DASH_LIFT = 0.3;

interface Spawn {
  biomes: string[];
  weight: number;
  minGroup: number;
  maxGroup: number;
  placement: string;
  heightmap: string;
  rule: string;
}

/** The mob sounds of a definition (ADR 0057 D6); absent fields keep vanilla's. */
interface Sounds {
  readonly ambient: string | undefined;
  readonly hurt: string | undefined;
  readonly death: string | undefined;
  readonly step: string | undefined;
  readonly ambientIntervalTicks: number | undefined;
}

export interface EntitySpec {
  readonly input: DefinitionInput;
  readonly reader: Reader;
  readonly category: string;
  readonly width: number;
  readonly height: number;
  readonly eyeHeight: number | undefined;
  readonly lootTable: string | undefined;
  readonly spawnEgg: { creativeTab: string } | undefined;
  readonly spawn: Spawn | undefined;
  readonly model: {
    model: string;
    animations: string;
    texture: string;
    scale: number;
    idle: string | undefined;
    walk: string | undefined;
    attack: string | undefined;
    shoot: string | undefined;
    sit: string | undefined;
    fly: string | undefined;
    swim: string | undefined;
    transitionTicks: number;
    /** `hands` (ADR 0142 D6): the bones the mob holds its items at; `undefined` without. */
    hands: { right: string | undefined; left: string | undefined } | undefined;
    /** `renderer` (ADR 0072 D8): `auto`, `geckolib` or `vanilla`. */
    renderer: (typeof RENDERERS)[number];
    /** `texture` as written (`<ns>:entity/x`), the runtime's renderer's form. */
    textureId: string;
    /** `animations` as written; `undefined` when the model's id is tried. */
    ownAnimations: string | undefined;
  };
  readonly base: Base;
  readonly maxHealth: number;
  readonly movement: {
    speed: number;
    followRange: number;
    knockbackResistance: number;
    swims: boolean;
    fireImmune: boolean;
    mode: MovementMode;
    flyingSpeed: number;
    hovers: boolean;
    breathesAir: boolean;
    dryOutTicks: number;
    stepHeight: number | undefined;
    /** `hover_height` (ADR 0109 D3), in blocks. */
    hoverHeight: number;
  };
  readonly ranged: RangedAttack | undefined;
  readonly variants: Variants | undefined;
  readonly bossBar: BossBar | undefined;
  readonly tameable: Tameable | undefined;
  readonly breedable: Breedable | undefined;
  readonly rideable: Rideable | undefined;
  readonly attack: { damage: number; knockback: number; onAttack: string | undefined } | undefined;
  readonly goals: Reader[];
  readonly onHurt: string | undefined;
  readonly onDeath: string | undefined;
  readonly onInteract: string | undefined;
  /** `msm:on_tick` (ADR 0061 D3): the event method and the interval. */
  readonly onTick: { method: string; interval: number } | undefined;
  /** Method of the `msm:on_spawn` event (ADR 0061 D3). */
  readonly onSpawn: string | undefined;
  readonly events: Events;
  readonly sounds: Sounds | undefined;
  /** `msm:bucketable` on a `swim` mob (ADR 0109 D1); `undefined` otherwise (the runtime drops it on other modes). */
  readonly bucketable: { itemName: string | undefined; water: boolean } | undefined;
  /** The first goal of each habit (ADR 0109 D4), as `MobHabits` reads them; `undefined` without any. */
  readonly habits: Habits | undefined;
  /** `msm:storage` (ADR 0098 D5), with the runtime's defaults. */
  readonly storage:
    | {
        rows: number;
        needsChest: boolean;
        openSound: string | undefined;
        closeSound: string | undefined;
      }
    | undefined;
  /** `msm:trader` (ADR 0098 D1, ADR 0107 D1 to D3), with the runtime's defaults. */
  readonly trader: TraderSpec | undefined;
  /** `msm:shoulder_riding` (ADR 0098 D4, ADR 0109 D2): the sides the pet may take. */
  readonly shoulder: { sides: 'LEFT' | 'RIGHT' | 'EITHER' } | undefined;
  /** `msm:held_items` (ADR 0142 D6) as written, decoded at start with `ClientComponents.HeldItems.CODEC`. */
  readonly heldItems: JsonObject | undefined;
  /** `msm:particles` (ADR 0142 D8) as written, decoded at client start with `ClientComponents.EntityParticles.CODEC`. */
  readonly particles: JsonObject | undefined;
}

/** `msm:trader` with the runtime's defaults (`TraderParser.Trader`). */
interface TraderSpec {
  readonly tradeSets: readonly { tradeSet: string; xpToNext: number | undefined }[];
  readonly levels: boolean;
  readonly restock: 'TWICE_A_DAY' | 'NEVER';
  readonly tradeSound: string | undefined;
  /** The event method of `on_trade`. */
  readonly onTrade: string | undefined;
  readonly reputation:
    | {
        hurt: number;
        trade: number;
        giftItem: string | undefined;
        gift: number;
        decayPerDay: number;
        priceStep: number | undefined;
      }
    | undefined;
  readonly demand: boolean;
  readonly workSite: string | undefined;
}

/** The first goal of each habit, with the runtime's defaults (`components.Goal`). */
interface Habits {
  readonly roost?: { daylight: boolean; whenIdle: boolean; range: number };
  readonly playDead?: { belowHealth: number; ticks: number; regenerates: boolean };
  readonly collect?: { speed: number; range: number; noteBlocks: boolean };
  readonly dig?: { digBlocks: string[]; lootTable: string; intervalTicks: number; speed: number };
  readonly barter?: { item: string; lootTable: string; ticks: number; fromGround: boolean };
}

/** `msm:ranged_attack` (ADR 0070 D4) with the runtime's defaults. */
interface RangedAttack {
  readonly projectile: string;
  /** How `MobRanged.kind` shoots the projectile, known here from the project and the target. */
  readonly kind: 'arrow' | 'throwable' | 'item';
  readonly damage: number;
  readonly speed: number;
  readonly inaccuracy: number;
  readonly intervalTicks: number;
  readonly chargeTicks: number;
  readonly range: number;
  readonly sound: string;
  readonly onShoot: string | undefined;
}

/** `msm:variants` (ADR 0071 D4). */
interface Variants {
  readonly biome: boolean;
  readonly variants: readonly {
    id: string;
    /** The full texture path, `<ns>:textures/<path>.png`, as `msm:animated_model.texture`. */
    texture: string;
    weight: number;
    biomes: readonly string[];
    /** Its own geometry (ADR 0142 D7), as `msm:animated_model.model`; `undefined` for the mob's. */
    geometry: string | undefined;
    /** Its own animations (ADR 0142 D7); `undefined` for the mob's. */
    animations: string | undefined;
    /** Its size (ADR 0142 D7), 0.25 to 4; 1 sets no modifier. */
    scale: number;
  }[];
}

/** `msm:boss_bar` (ADR 0071 D5). */
interface BossBar {
  readonly colour: string;
  readonly overlay: string;
  readonly darkenSky: boolean;
  readonly fog: boolean;
  readonly music: boolean;
  readonly range: number | undefined;
}

/** `msm:tameable` (ADR 0071 D1) with the runtime's defaults (a wolf's). */
interface Tameable {
  readonly items: readonly string[];
  readonly chance: number;
  readonly sit: boolean;
  readonly followsOwner: boolean;
  readonly follow: { speed: number; startDistance: number; stopDistance: number };
  readonly defendsOwner: boolean;
  readonly tamedHealth: number | undefined;
  readonly onTame: string | undefined;
}

/** `msm:breedable` (ADR 0071 D2) with the runtime's defaults. */
interface Breedable {
  readonly items: readonly string[];
  readonly babyScale: number;
  readonly growUpTicks: number;
  readonly tempted: boolean;
  readonly followParents: boolean;
  readonly onBreed: string | undefined;
}

/** `msm:rideable` (ADR 0071 D3) with the runtime's defaults. */
interface Rideable {
  readonly saddle: boolean;
  /** `controlled_by: owner`. */
  readonly ownerOnly: boolean;
  readonly speed: number;
  readonly jump: number;
  readonly passengers: number;
  readonly riderOffset: readonly [number, number, number] | undefined;
  readonly saddleBone: string | undefined;
  /** `dash` (ADR 0109 D4, camel-like): power and cooldown ticks; `undefined` without one. */
  readonly dash: { power: number; cooldownTicks: number } | undefined;
  readonly onMount: string | undefined;
}

/** Fails unless `value` is within `min..max` (either may be absent), as the runtime's Codec ranges. */
function inRange(reader: Reader, key: string, value: number, min?: number, max?: number): number {
  if ((min !== undefined && value < min) || (max !== undefined && value > max)) {
    const range =
      max === undefined
        ? `at least ${min}`
        : min === undefined
          ? `at most ${max}`
          : `${min}..${max}`;
    reader.fail(`${key} ${value} is out of range (${range})`);
  }
  return value;
}

/** An id with its namespace (`minecraft:` when absent), as `Identifier.parse` reads it. */
function fullId(id: string): string {
  const { namespace, path } = splitId(id);
  return `${namespace}:${path}`;
}

/** An item or biome id, or a `#` tag of them, as the runtime's `MsmCodecs.ID_OR_TAG`. */
const ID_OR_TAG = /^#?([a-z0-9_.-]+:)?[a-z0-9_./-]+$/;

function idsOrTags(reader: Reader, key: string, required: boolean): string[] {
  if (required && !reader.has(key)) reader.fail(`${key} is missing`);
  const values = reader.strings(key, []);
  for (const value of values) {
    if (!ID_OR_TAG.test(value)) reader.fail(`${key} entry '${value}' is not an id or #tag`);
  }
  return values;
}

/** The ids of the project's items with `msm:throwable` (ADR 0056), which `ThrownItemEntity` throws. */
function throwableItemIds(context: GenerationContext): Set<string> {
  const ids = new Set<string>();
  for (const item of context.input.items) {
    const components = item.definition.components;
    if (
      typeof components === 'object' &&
      components !== null &&
      !Array.isArray(components) &&
      Object.hasOwn(components, 'msm:throwable')
    ) {
      ids.add(fullId(item.id));
    }
  }
  return ids;
}

function readRanged(
  component: Reader | undefined,
  events: Events,
  throwables: ReadonlySet<string>,
): RangedAttack | undefined {
  if (component === undefined) return undefined;
  component.onlyKeys(
    [
      'projectile',
      'damage',
      'speed',
      'inaccuracy',
      'interval_ticks',
      'charge_ticks',
      'range',
      'sound',
      'on_shoot',
    ],
    'msm:ranged_attack field',
  );
  const projectile = fullId(component.requiredString('projectile'));
  let kind: RangedAttack['kind'];
  if (throwables.has(projectile)) kind = 'throwable';
  else if (ARROW_ITEMS.includes(projectile)) kind = 'arrow';
  else if (vanillaFacts().projectileItems.includes(projectile)) kind = 'item';
  else {
    // Stricter than msm_runtime, which logs one error at the first shot and shoots nothing.
    return component.fail(
      `projectile ${projectile} is neither an arrow, a vanilla projectile item nor a project item with msm:throwable`,
    );
  }
  const sound = component.optionalString('sound');
  if (sound !== undefined && !SOUND_ID.test(sound)) {
    component.fail(`sound '${sound}' is not a sound event id`);
  }
  const onShoot = component.optionalString('on_shoot');
  return {
    projectile,
    kind,
    damage: inRange(component, 'damage', component.number('damage', 2), 0),
    speed: inRange(component, 'speed', component.number('speed', 1.6), 0.1, 5),
    inaccuracy: inRange(component, 'inaccuracy', component.number('inaccuracy', 6), 0, 20),
    intervalTicks: inRange(component, 'interval_ticks', component.integer('interval_ticks', 40), 5),
    chargeTicks: inRange(component, 'charge_ticks', component.integer('charge_ticks', 20), 0, 200),
    range: inRange(component, 'range', component.number('range', 15), 1, 64),
    sound: fullId(sound ?? 'minecraft:entity.skeleton.shoot'),
    onShoot: onShoot === undefined ? undefined : eventMethod(component, events, onShoot),
  };
}

function readVariants(component: Reader | undefined): Variants | undefined {
  if (component === undefined) return undefined;
  component.onlyKeys(['choose', 'variants'], 'msm:variants field');
  const choose = component.enumConstant('choose', ['random', 'biome'], 'random');
  if (!component.has('variants')) component.fail('variants is missing');
  const entries = component.objects('variants');
  if (entries.length < 1 || entries.length > 32) {
    component.fail(`variants must list 1 to 32 variants, not ${entries.length}`);
  }
  return {
    biome: choose === 'BIOME',
    variants: entries.map((entry) => {
      entry.onlyKeys(
        ['id', 'texture', 'weight', 'biomes', 'geometry', 'animations', 'scale'],
        'msm:variants variant field',
      );
      const texture = splitId(entry.requiredString('texture'));
      return {
        id: entry.requiredString('id'),
        texture: `${texture.namespace}:textures/${texture.path}.png`,
        weight: inRange(entry, 'weight', entry.integer('weight', 1), 1),
        biomes: idsOrTags(entry, 'biomes', false),
        geometry: elementId(entry, 'geometry'),
        animations: elementId(entry, 'animations'),
        scale: inRange(entry, 'scale', entry.number('scale', 1), 0.25, 4),
      };
    }),
  };
}

/** An optional element id written as `string @ 1..` (`ClientComponents.NON_EMPTY_ID`), with its namespace. */
function elementId(reader: Reader, key: string): string | undefined {
  const value = reader.optionalString(key);
  if (value === undefined) return undefined;
  if (!ID_OR_TAG.test(value) || value.startsWith('#'))
    reader.fail(`${key} '${value}' is not an id`);
  return fullId(value);
}

function readBossBar(component: Reader | undefined): BossBar | undefined {
  if (component === undefined) return undefined;
  component.onlyKeys(
    ['colour', 'overlay', 'darken_sky', 'fog', 'music', 'range'],
    'msm:boss_bar field',
  );
  const range = component.optionalNumber('range');
  return {
    colour: component.enumConstant('colour', BOSS_BAR_COLOURS, 'purple'),
    overlay: component.enumConstant('overlay', BOSS_BAR_OVERLAYS, 'progress'),
    darkenSky: component.boolean('darken_sky', false),
    fog: component.boolean('fog', false),
    music: component.boolean('music', false),
    range: range === undefined ? undefined : inRange(component, 'range', range, 8, 256),
  };
}

/**
 * `msm:tameable` (ADR 0071 D1). Stricter than msm_runtime, which logs an error and drops the
 * component on a base other than `animal`: that fails generation here.
 */
function readTameable(
  component: Reader | undefined,
  base: string,
  events: Events,
): Tameable | undefined {
  if (component === undefined) return undefined;
  if (base !== 'animal') component.fail("msm:tameable needs base 'animal'");
  component.onlyKeys(
    [
      'items',
      'chance',
      'sit',
      'follows_owner',
      'follow',
      'defends_owner',
      'tamed_health',
      'on_tame',
    ],
    'msm:tameable field',
  );
  const follow = component.object('follow');
  follow?.onlyKeys(['speed', 'start_distance', 'stop_distance'], 'msm:tameable follow field');
  const followNumber = (key: string, fallback: number): number =>
    follow === undefined ? fallback : inRange(follow, key, follow.number(key, fallback), 0);
  const tamedHealth = component.optionalNumber('tamed_health');
  const onTame = component.optionalString('on_tame');
  return {
    items: idsOrTags(component, 'items', true),
    chance: inRange(component, 'chance', component.number('chance', 0.33), 0, 1),
    sit: component.boolean('sit', true),
    followsOwner: component.boolean('follows_owner', true),
    follow: {
      speed: followNumber('speed', 1),
      startDistance: followNumber('start_distance', 10),
      stopDistance: followNumber('stop_distance', 2),
    },
    defendsOwner: component.boolean('defends_owner', true),
    tamedHealth:
      tamedHealth === undefined ? undefined : inRange(component, 'tamed_health', tamedHealth, 1),
    onTame: onTame === undefined ? undefined : eventMethod(component, events, onTame),
  };
}

/** `msm:breedable` (ADR 0071 D2); on a base other than `animal`, stricter than msm_runtime as taming. */
function readBreedable(
  component: Reader | undefined,
  base: string,
  events: Events,
): Breedable | undefined {
  if (component === undefined) return undefined;
  if (base !== 'animal') component.fail("msm:breedable needs base 'animal'");
  component.onlyKeys(
    ['items', 'baby_scale', 'grow_up_ticks', 'tempted', 'follow_parents', 'on_breed'],
    'msm:breedable field',
  );
  const onBreed = component.optionalString('on_breed');
  return {
    items: idsOrTags(component, 'items', true),
    babyScale: inRange(component, 'baby_scale', component.number('baby_scale', 0.5), 0.1, 1),
    growUpTicks: inRange(
      component,
      'grow_up_ticks',
      component.integer('grow_up_ticks', VANILLA_GROW_UP_TICKS),
      1,
    ),
    tempted: component.boolean('tempted', true),
    followParents: component.boolean('follow_parents', true),
    onBreed: onBreed === undefined ? undefined : eventMethod(component, events, onBreed),
  };
}

/** `msm:rideable` (ADR 0071 D3), any base. */
function readRideable(component: Reader | undefined, events: Events): Rideable | undefined {
  if (component === undefined) return undefined;
  component.onlyKeys(
    [
      'saddle',
      'controlled_by',
      'speed',
      'jump',
      'passengers',
      'rider_offset',
      'saddle_bone',
      'on_mount',
      'dash',
    ],
    'msm:rideable field',
  );
  const dash = component.object('dash');
  dash?.onlyKeys(['power', 'cooldown_ticks'], 'dash field');
  let riderOffset: Rideable['riderOffset'];
  if (component.has('rider_offset')) {
    const raw = component.value.rider_offset;
    if (
      !Array.isArray(raw) ||
      raw.length !== 3 ||
      raw.some((entry) => typeof entry !== 'number' || !Number.isFinite(entry))
    ) {
      component.fail('rider_offset must be a list of exactly 3 numbers');
    }
    riderOffset = raw as [number, number, number];
  }
  const onMount = component.optionalString('on_mount');
  return {
    saddle: component.boolean('saddle', true),
    ownerOnly: component.enumConstant('controlled_by', ['anyone', 'owner'], 'anyone') === 'OWNER',
    speed: inRange(component, 'speed', component.number('speed', 1), 0),
    jump: inRange(component, 'jump', component.number('jump', 0), 0),
    passengers: inRange(component, 'passengers', component.integer('passengers', 1), 1, 4),
    riderOffset,
    saddleBone: component.optionalString('saddle_bone'),
    onMount: onMount === undefined ? undefined : eventMethod(component, events, onMount),
    dash:
      dash === undefined
        ? undefined
        : {
            power: inRange(dash, 'power', dash.number('power', 1), 0.1, 5),
            cooldownTicks: inRange(
              dash,
              'cooldown_ticks',
              dash.integer('cooldown_ticks', 55),
              0,
              1200,
            ),
          },
  };
}

function readSounds(reader: Reader): Sounds | undefined {
  const sounds = reader.object('sounds');
  if (sounds === undefined) return undefined;
  sounds.onlyKeys(SOUND_KEYS, 'sounds field');
  const id = (key: string): string | undefined => {
    const value = sounds.optionalString(key);
    if (value !== undefined && !SOUND_ID.test(value)) {
      sounds.fail(`${key} '${value}' is not a sound event id`);
    }
    return value;
  };
  const interval = sounds.has('ambient_interval_ticks')
    ? sounds.requiredInteger('ambient_interval_ticks')
    : undefined;
  if (interval !== undefined && interval < 20)
    sounds.fail('ambient_interval_ticks must be at least 20');
  return {
    ambient: id('ambient'),
    hurt: id('hurt'),
    death: id('death'),
    step: id('step'),
    ambientIntervalTicks: interval,
  };
}

/** The distinct sound event ids a definition names, in field order (the start-up check). */
function soundIds(sounds: Sounds | undefined): string[] {
  if (sounds === undefined) return [];
  const ids = [sounds.ambient, sounds.hurt, sounds.death, sounds.step].filter(
    (id): id is string => id !== undefined,
  );
  return [...new Set(ids)];
}

function eventOf(component: Reader | undefined, events: Events): string | undefined {
  if (component === undefined) return undefined;
  component.onlyKeys(['event'], `${component.where} field`);
  return eventMethod(component, events, component.requiredString('event'));
}

function readEntity(input: DefinitionInput, throwables: ReadonlySet<string>): EntitySpec {
  const reader = readDefinition(input);
  reader.onlyKeys(ENTITY_KEYS, 'top-level key');
  checkFormat(reader);
  const components = reader.requiredObject('components');
  components.onlyKeys(ENTITY_COMPONENTS, 'component');
  const events = readEvents(reader, 'entity');
  const size = reader.requiredObject('size');
  size.onlyKeys(['width', 'height'], 'size field');

  let spawnEgg: EntitySpec['spawnEgg'];
  const rawEgg = input.definition.spawn_egg;
  if (rawEgg === false) spawnEgg = undefined;
  else if (rawEgg === true) reader.fail('spawn_egg must be an object or false');
  else {
    const egg = reader.object('spawn_egg');
    egg?.onlyKeys(['creative_tab'], 'spawn_egg key');
    spawnEgg = { creativeTab: egg?.optionalString('creative_tab') ?? 'minecraft:spawn_eggs' };
  }

  const rawSpawn = reader.object('spawn');
  rawSpawn?.onlyKeys(
    ['biomes', 'weight', 'min_group', 'max_group', 'placement', 'heightmap', 'rule'],
    'spawn key',
  );
  const spawn: Spawn | undefined =
    rawSpawn === undefined
      ? undefined
      : {
          biomes: rawSpawn.strings('biomes', []),
          weight: rawSpawn.requiredInteger('weight'),
          minGroup: rawSpawn.requiredInteger('min_group'),
          maxGroup: rawSpawn.requiredInteger('max_group'),
          placement: rawSpawn.enumConstant('placement', PLACEMENTS, 'on_ground'),
          heightmap: rawSpawn.enumConstant('heightmap', HEIGHTMAPS, 'motion_blocking_no_leaves'),
          rule: rawSpawn.enumConstant('rule', RULES, 'mob').toLowerCase(),
        };
  if (rawSpawn !== undefined && !rawSpawn.has('biomes')) rawSpawn.fail('biomes is missing');

  const model = components.requiredObject('msm:animated_model');
  model.onlyKeys(
    [
      'model',
      'animations',
      'texture',
      'scale',
      'idle',
      'walk',
      'attack',
      'shoot',
      'sit',
      'fly',
      'swim',
      'transition_ticks',
      'renderer',
      'hands',
    ],
    'msm:animated_model field',
  );
  const hands = model.object('hands');
  hands?.onlyKeys(['right', 'left'], 'msm:animated_model hands field');
  const handBone = (key: string): string | undefined => {
    const bone = hands?.optionalString(key);
    if (bone === '') hands?.fail(`${key} must not be empty`);
    return bone;
  };
  // ADR 0072 D8, limit M15: with GeckoLib, the Java project draws every entity with it, whatever the
  // renderer; without (ADR 0157 D5), `auto` and `vanilla` draw with the runtime's own renderer.
  const renderer = model
    .enumConstant('renderer', RENDERERS, 'auto')
    .toLowerCase() as (typeof RENDERERS)[number];
  const modelId = model.requiredString('model');
  const texture = splitId(model.requiredString('texture'));

  const health = components.object('msm:health');
  health?.onlyKeys(['max'], 'msm:health field');
  const movement = components.object('msm:movement');
  movement?.onlyKeys(
    [
      'speed',
      'follow_range',
      'knockback_resistance',
      'swims',
      'fire_immune',
      'mode',
      'flying_speed',
      'hovers',
      'breathes_air',
      'dry_out_ticks',
      'step_height',
      'hover_height',
    ],
    'msm:movement field',
  );
  const mode = (movement?.enumConstant('mode', MOVEMENT_MODES, 'walk') ?? 'WALK').toLowerCase();
  const flyingSpeed =
    movement?.number('flying_speed', DEFAULT_FLYING_SPEED) ?? DEFAULT_FLYING_SPEED;
  if (movement !== undefined) inRange(movement, 'flying_speed', flyingSpeed, 0);
  const dryOutTicks = movement?.integer('dry_out_ticks', 300) ?? 300;
  if (movement !== undefined) inRange(movement, 'dry_out_ticks', dryOutTicks, 20);
  const stepHeight = movement?.optionalNumber('step_height');
  if (movement !== undefined && stepHeight !== undefined) {
    inRange(movement, 'step_height', stepHeight, 0, 10);
  }
  const attack = components.object('msm:attack');
  attack?.onlyKeys(['damage', 'knockback', 'on_attack'], 'msm:attack field');
  const aiGoals = components.object('msm:ai_goals');
  aiGoals?.onlyKeys(['goals'], 'msm:ai_goals field');
  const goals = aiGoals?.objects('goals') ?? [];
  if (aiGoals !== undefined && !aiGoals.has('goals')) aiGoals.fail('goals is missing');
  for (const goal of goals) {
    const type = goal.requiredString('type');
    if (!GOAL_TYPES.includes(type)) goal.fail(`goal type '${type}' cannot be ejected`);
  }
  const base = reader.string('base', 'mob');
  if (!(BASES as readonly string[]).includes(base)) {
    reader.fail(`base '${base}' is not one of ${BASES.join(', ')}`);
  }
  const onAttack = attack?.optionalString('on_attack');
  const onTick = components.object('msm:on_tick');
  onTick?.onlyKeys(['event', 'interval_ticks'], 'msm:on_tick field');
  const tickInterval = onTick?.integer('interval_ticks', 20) ?? 20;
  if (tickInterval < 5) onTick?.fail('interval_ticks must be at least 5');

  return {
    input,
    reader,
    category: reader.enumConstant('category', CATEGORIES, ''),
    width: size.requiredNumber('width'),
    height: size.requiredNumber('height'),
    eyeHeight: reader.optionalNumber('eye_height'),
    lootTable: reader.optionalString('loot_table'),
    spawnEgg,
    spawn,
    model: {
      model: modelId,
      animations: model.optionalString('animations') ?? modelId,
      texture: `${texture.namespace}:textures/${texture.path}.png`,
      scale: model.number('scale', 1),
      idle: model.optionalString('idle'),
      walk: model.optionalString('walk'),
      attack: model.optionalString('attack'),
      shoot: model.optionalString('shoot'),
      sit: model.optionalString('sit'),
      fly: model.optionalString('fly'),
      swim: model.optionalString('swim'),
      transitionTicks: model.integer('transition_ticks', 0),
      hands: hands === undefined ? undefined : { right: handBone('right'), left: handBone('left') },
      renderer,
      textureId: `${texture.namespace}:${texture.path}`,
      ownAnimations: model.optionalString('animations'),
    },
    base: base as Base,
    maxHealth: health?.requiredNumber('max') ?? 20,
    movement: {
      speed: movement?.number('speed', 0.25) ?? 0.25,
      followRange: movement?.number('follow_range', 16) ?? 16,
      knockbackResistance: movement?.number('knockback_resistance', 0) ?? 0,
      swims: movement?.boolean('swims', true) ?? true,
      fireImmune: movement?.boolean('fire_immune', false) ?? false,
      mode: mode as MovementMode,
      flyingSpeed,
      hovers: movement?.boolean('hovers', true) ?? true,
      breathesAir: movement?.boolean('breathes_air', false) ?? false,
      dryOutTicks,
      stepHeight,
      hoverHeight: (() => {
        const height = movement?.number('hover_height', 4) ?? 4;
        if (movement !== undefined) inRange(movement, 'hover_height', height, 0.5, 32);
        return height;
      })(),
    },
    ranged: readRanged(components.object('msm:ranged_attack'), events, throwables),
    variants: readVariants(components.object('msm:variants')),
    bossBar: readBossBar(components.object('msm:boss_bar')),
    tameable: readTameable(components.object('msm:tameable'), base, events),
    breedable: readBreedable(components.object('msm:breedable'), base, events),
    rideable: readRideable(components.object('msm:rideable'), events),
    attack:
      attack === undefined
        ? undefined
        : {
            damage: attack.requiredNumber('damage'),
            knockback: attack.number('knockback', 0),
            onAttack: onAttack === undefined ? undefined : eventMethod(attack, events, onAttack),
          },
    goals,
    onHurt: eventOf(components.object('msm:on_hurt'), events),
    onDeath: eventOf(components.object('msm:on_death'), events),
    onInteract: eventOf(components.object('msm:on_interact'), events),
    onTick:
      onTick === undefined
        ? undefined
        : {
            method: eventMethod(onTick, events, onTick.requiredString('event')),
            interval: tickInterval,
          },
    onSpawn: eventOf(components.object('msm:on_spawn'), events),
    events,
    sounds: readSounds(reader),
    bucketable: readBucketable(components.object('msm:bucketable'), mode),
    habits: readHabits(goals),
    storage: readStorage(components.object('msm:storage')),
    trader: readTrader(components.object('msm:trader'), events),
    shoulder: readShoulder(components.object('msm:shoulder_riding')),
    heldItems: readHeldItems(components.object('msm:held_items')),
    particles: readEntityParticles(components.object('msm:particles')),
  };
}

/** `msm:held_items` (ADR 0142 D6) with the closed Codec's keys and ranges checked; kept as written. */
function readHeldItems(component: Reader | undefined): JsonObject | undefined {
  if (component === undefined) return undefined;
  component.onlyKeys(['main_hand', 'off_hand', 'drop_chance'], 'msm:held_items field');
  for (const hand of ['main_hand', 'off_hand']) {
    const stack = component.object(hand);
    if (stack === undefined) continue;
    stack.onlyKeys(['id', 'count', 'components'], `msm:held_items ${hand} field`);
    const id = stack.requiredString('id');
    if (!ID_OR_TAG.test(id) || id.startsWith('#')) stack.fail(`id '${id}' is not an item id`);
    inRange(stack, 'count', stack.integer('count', 1), 1, 99);
    stack.object('components');
  }
  inRange(component, 'drop_chance', component.number('drop_chance', 0.085), 0, 1);
  return component.value;
}

/** `msm:particles` (ADR 0142 D8) with its shape checked; kept as written (the closed Codec checks the rest at client start). */
function readEntityParticles(component: Reader | undefined): JsonObject | undefined {
  if (component === undefined) return undefined;
  component.onlyKeys(['emitters', 'bone'], 'msm:particles field');
  const emitters = component.objects('emitters');
  if (emitters.length < 1 || emitters.length > 4) {
    component.fail(`emitters must list 1 to 4 emitters, not ${emitters.length}`);
  }
  for (const emitter of emitters) readEmitter(emitter);
  return component.value;
}

/** An id with its namespace, or a `#` tag with its namespace, as the runtime's `MsmCodecs.ID_OR_TAG`. */
function fullIdOrTag(reader: Reader, key: string, value: string): string {
  if (!ID_OR_TAG.test(value)) reader.fail(`${key} '${value}' is not an id or #tag`);
  return value.startsWith('#') ? `#${fullId(value.slice(1))}` : fullId(value);
}

/** `msm:trader` (ADR 0098 D1, ADR 0107 D1 to D3; the runtime's `TraderParser.Trader`, closed throughout). */
function readTrader(component: Reader | undefined, events: Events): TraderSpec | undefined {
  if (component === undefined) return undefined;
  component.onlyKeys(
    [
      'trade_sets',
      'levels',
      'restock',
      'trade_sound',
      'on_trade',
      'reputation',
      'demand',
      'work_site',
    ],
    'msm:trader field',
  );
  if (!component.has('trade_sets')) component.fail('trade_sets is missing');
  const levels = component.objects('trade_sets');
  if (levels.length < 1 || levels.length > 5) {
    component.fail(`trade_sets has ${levels.length} levels (1..5)`);
  }
  const id = (reader: Reader, key: string, value: string): string => {
    if (!SOUND_ID.test(value)) reader.fail(`${key} '${value}' is not an id`);
    return fullId(value);
  };
  const tradeSets = levels.map((level) => {
    level.onlyKeys(['trade_set', 'xp_to_next'], 'trade_sets field');
    const xpToNext = level.has('xp_to_next') ? level.integer('xp_to_next', 1) : undefined;
    if (xpToNext !== undefined) inRange(level, 'xp_to_next', xpToNext, 1);
    return { tradeSet: id(level, 'trade_set', level.requiredString('trade_set')), xpToNext };
  });
  const tradeSound = component.optionalString('trade_sound');
  const onTrade = component.optionalString('on_trade');
  const reputation = component.object('reputation');
  reputation?.onlyKeys(
    ['hurt', 'trade', 'gift_item', 'gift', 'decay_per_day', 'price_step'],
    'reputation field',
  );
  const workSite = component.optionalString('work_site');
  const giftItem = reputation?.optionalString('gift_item');
  return {
    tradeSets,
    levels: component.boolean('levels', true),
    restock: component.enumConstant('restock', ['twice_a_day', 'never'], 'twice_a_day') as
      | 'TWICE_A_DAY'
      | 'NEVER',
    tradeSound: tradeSound === undefined ? undefined : id(component, 'trade_sound', tradeSound),
    onTrade: onTrade === undefined ? undefined : eventMethod(component, events, onTrade),
    reputation:
      reputation === undefined
        ? undefined
        : {
            hurt: inRange(reputation, 'hurt', reputation.integer('hurt', 25), 0, 100),
            trade: inRange(reputation, 'trade', reputation.integer('trade', 2), 0, 25),
            giftItem:
              giftItem === undefined ? undefined : fullIdOrTag(reputation, 'gift_item', giftItem),
            gift: inRange(reputation, 'gift', reputation.integer('gift', 25), 0, 100),
            decayPerDay: inRange(
              reputation,
              'decay_per_day',
              reputation.integer('decay_per_day', 20),
              0,
              100,
            ),
            priceStep: reputation.has('price_step')
              ? inRange(reputation, 'price_step', reputation.integer('price_step', 1), 1, 1000)
              : undefined,
          },
    demand: component.boolean('demand', true),
    workSite: workSite === undefined ? undefined : fullIdOrTag(component, 'work_site', workSite),
  };
}

/** `msm:shoulder_riding` (ADR 0098 D4, ADR 0109 D2; the runtime's `StorageParser.ShoulderRiding`). */
function readShoulder(component: Reader | undefined): EntitySpec['shoulder'] {
  if (component === undefined) return undefined;
  component.onlyKeys(['sides'], 'msm:shoulder_riding field');
  return {
    sides: component.enumConstant('sides', ['left', 'right', 'either'], 'either') as
      | 'LEFT'
      | 'RIGHT'
      | 'EITHER',
  };
}

/** `msm:storage` (ADR 0098 D5, the runtime's `StorageParser.Storage`). */
function readStorage(component: Reader | undefined): EntitySpec['storage'] {
  if (component === undefined) return undefined;
  component.onlyKeys(['rows', 'needs_chest', 'open_sound', 'close_sound'], 'msm:storage field');
  const sound = (key: string): string | undefined => {
    const id = component.optionalString(key);
    if (id !== undefined && !SOUND_ID.test(id)) component.fail(`${key} '${id}' is not an id`);
    return id === undefined ? undefined : fullId(id);
  };
  return {
    rows: inRange(component, 'rows', component.integer('rows', 3), 1, 6),
    needsChest: component.boolean('needs_chest', false),
    openSound: sound('open_sound'),
    closeSound: sound('close_sound'),
  };
}

/** `msm:bucketable` (ADR 0109 D1), only on a `swim` mob: the runtime drops it on every other mode. */
function readBucketable(component: Reader | undefined, mode: string): EntitySpec['bucketable'] {
  if (component === undefined) return undefined;
  component.onlyKeys(['item_name', 'water'], 'msm:bucketable field');
  const itemName = component.optionalString('item_name');
  const water = component.boolean('water', true);
  return mode === 'swim' ? { itemName, water } : undefined;
}

/** The first goal of each habit, with the runtime's defaults and ranges (`components.Goal`). */
function readHabits(goals: readonly Reader[]): Habits | undefined {
  const first = (type: string): Reader | undefined =>
    goals.find((goal) => goal.optionalString('type') === type);
  const roost = first('roost');
  const playDead = first('play_dead');
  const collect = first('collect_items');
  const dig = first('dig_items');
  const barter = first('barter');
  if ([roost, playDead, collect, dig, barter].every((goal) => goal === undefined)) return undefined;
  return {
    ...(roost === undefined ? {} : { roost: readRoost(roost) }),
    ...(playDead === undefined ? {} : { playDead: readPlayDead(playDead) }),
    ...(collect === undefined ? {} : { collect: readCollect(collect) }),
    ...(dig === undefined ? {} : { dig: readDig(dig) }),
    ...(barter === undefined ? {} : { barter: readBarter(barter) }),
  };
}

function readRoost(goal: Reader): NonNullable<Habits['roost']> {
  goal.onlyKeys(['type', 'priority', 'daylight', 'when_idle', 'range'], 'roost field');
  return {
    daylight: goal.boolean('daylight', true),
    whenIdle: goal.boolean('when_idle', false),
    range: inRange(goal, 'range', goal.integer('range', 8), 1, 16),
  };
}

function readPlayDead(goal: Reader): NonNullable<Habits['playDead']> {
  goal.onlyKeys(['type', 'priority', 'below_health', 'ticks', 'regenerates'], 'play_dead field');
  return {
    belowHealth: inRange(goal, 'below_health', goal.number('below_health', 0.5), 0.01, 1),
    ticks: inRange(goal, 'ticks', goal.integer('ticks', 200), 20, 1200),
    regenerates: goal.boolean('regenerates', true),
  };
}

function readCollect(goal: Reader): NonNullable<Habits['collect']> {
  goal.onlyKeys(['type', 'priority', 'speed', 'range', 'note_blocks'], 'collect_items field');
  return {
    speed: inRange(goal, 'speed', goal.number('speed', 1), 0),
    range: inRange(goal, 'range', goal.number('range', 32), 1, 64),
    noteBlocks: goal.boolean('note_blocks', true),
  };
}

function readDig(goal: Reader): NonNullable<Habits['dig']> {
  goal.onlyKeys(
    ['type', 'priority', 'dig_blocks', 'loot_table', 'interval_ticks', 'speed'],
    'dig_items field',
  );
  const digBlocks = idsOrTags(goal, 'dig_blocks', true);
  if (digBlocks.length > 64) goal.fail('dig_blocks has more than 64 entries');
  return {
    digBlocks,
    lootTable: fullId(goal.requiredString('loot_table')),
    intervalTicks: inRange(goal, 'interval_ticks', goal.integer('interval_ticks', 240), 20),
    speed: inRange(goal, 'speed', goal.number('speed', 1), 0),
  };
}

function readBarter(goal: Reader): NonNullable<Habits['barter']> {
  goal.onlyKeys(['type', 'priority', 'item', 'loot_table', 'ticks', 'from_ground'], 'barter field');
  const item = goal.requiredString('item');
  return {
    item: item.startsWith('#') ? `#${fullId(item.slice(1))}` : fullId(item),
    lootTable: fullId(goal.requiredString('loot_table')),
    ticks: inRange(goal, 'ticks', goal.integer('ticks', 120), 1, 1200),
    fromGround: goal.boolean('from_ground', true),
  };
}

/** The generated names of one entity. */
export interface EntityNames {
  readonly spec: EntitySpec;
  readonly field: string;
  readonly entityClass: string;
  readonly modelClass: string;
}

/**
 * Generates `ModEntities.java` and the entity classes; returns nothing when there are no
 * entities.
 *
 * @returns The registration class's simple name and the names the client entrypoint needs.
 */
export function generateEntities(
  context: GenerationContext,
  classNames: NameTable,
): { className: string; entities: EntityNames[]; usesRangedGoal: boolean } | undefined {
  const { entities } = context.input;
  if (entities.length === 0) return undefined;
  const drawn = context.seams.mobRenderer === 'runtime';
  if (!drawn && !context.input.geckolib) {
    throw new Error(
      'Entities render through GeckoLib, but the project has no GeckoLib (JavaProjectInput.geckolib is false).',
    );
  }
  const throwables = throwableItemIds(context);
  const specs = entities.map((entity) => readEntity(entity, throwables));
  if (drawn) {
    // ADR 0157 D5 as amended: no GeckoLib on this version; auto and vanilla mobs draw with the runtime's renderer.
    for (const spec of specs) {
      if (spec.model.renderer === 'geckolib') {
        spec.reader.fail(
          "renderer geckolib cannot be ejected for this Minecraft version, which has no GeckoLib; renderer auto or vanilla draws the mob with MCSuperMods' own renderer",
        );
      }
    }
    writeDrawnMob(context);
  }
  const fields = new NameTable();
  const file = new JavaFile(
    context.input.javaPackage,
    'the msm/<namespace>/entity/*.json definitions',
  );
  const registry = file.use('net.minecraft.core.Registry');
  const builtIn = file.use('net.minecraft.core.registries.BuiltInRegistries');
  const registries = file.use('net.minecraft.core.registries.Registries');
  const resourceKey = file.use('net.minecraft.resources.ResourceKey');
  const entityType = file.use('net.minecraft.world.entity.EntityType');
  const mobCategory = file.use('net.minecraft.world.entity.MobCategory');

  const body: string[] = [];
  const register: string[] = [];
  const names: EntityNames[] = [];
  let needsEggHelper = false;
  for (const spec of specs) {
    const { path } = splitId(spec.input.id);
    const field = fields.take(constantName(path), (name) => [
      name,
      `${name}_KEY`,
      `${name}_SPAWN_EGG`,
      `${name}_BUCKET`,
      `${name}_BUCKET_KEY`,
    ]);
    const entityClass = classNames.take(className(path, 'Entity'), (n) => [`entity.${n}`], '');
    const modelClass = classNames.take(className(path, 'Model'), (n) => [`client.entity.${n}`], '');
    names.push({ spec, field, entityClass, modelClass });
    if (spec.particles !== undefined || spec.model.hands !== undefined) {
      noteMobEmitters(context, {
        field,
        id: spec.input.id,
        particles: spec.particles,
        hands: spec.model.hands,
        model: fullId(spec.model.model),
        scale: spec.model.scale,
      });
    }
    writeEntityClass(context, spec, entityClass, field);
    const type = file.use(`${packageOf(context, 'entity')}.${entityClass}`);

    const fabricEntityType = file.use(
      'net.fabricmc.fabric.api.object.builder.v1.entity.FabricEntityType',
    );
    const placementTypes = file.use('net.minecraft.world.entity.SpawnPlacementTypes');
    const heightmap = file.use('net.minecraft.world.level.levelgen.Heightmap', 'Types');
    const placement = spec.spawn?.placement ?? 'ON_GROUND';
    const heightmapType = spec.spawn?.heightmap ?? 'MOTION_BLOCKING_NO_LEAVES';
    const builder = [
      `${fabricEntityType}.Builder.createMob(${type}::new, ${mobCategory}.${spec.category}, mob -> mob`,
      `                .defaultAttributes(${type}::createAttributes)`,
      `                .spawnPlacement(${placementTypes}.${placement}, ${heightmap}.${heightmapType}, ${ruleExpression(file, spec.spawn?.rule ?? 'mob')}))`,
      `        .sized(${javaFloat(spec.width)}, ${javaFloat(spec.height)})`,
    ];
    if (spec.eyeHeight !== undefined)
      builder.push(`        .eyeHeight(${javaFloat(spec.eyeHeight)})`);
    if (spec.movement.fireImmune) builder.push('        .fireImmune()');
    if (spec.bossBar !== undefined) {
      // ADR 0071 D5: the wither's tracking range, so far players get the bar.
      builder.push(`        .clientTrackingRange(${javaInt(BOSS_TRACKING_RANGE)})`);
    }
    builder.push(`        .build(${field}_KEY));`);
    body.push(
      '',
      `/** {@code ${spec.input.id}} (${spec.input.path}). */`,
      `public static final ${resourceKey}<${entityType}<?>> ${field}_KEY = ${resourceKey}.create(${registries}.ENTITY_TYPE, ${identifierExpression(file, spec.input.id)});`,
      `public static final ${entityType}<${type}> ${field} = ${registry}.register(${builtIn}.ENTITY_TYPE, ${field}_KEY,`,
      `        ${builder[0]}`,
      ...builder
        .slice(1)
        .flatMap((line) => line.split('\n'))
        .map((line) => `        ${line}`),
    );
    if (spec.spawnEgg !== undefined) {
      needsEggHelper = true;
      const spawnEggItem = file.use('net.minecraft.world.item.SpawnEggItem');
      body.push(
        `public static final ${spawnEggItem} ${field}_SPAWN_EGG = registerSpawnEgg(${javaString(`${spec.input.id}_spawn_egg`)}, ${field});`,
      );
      // A project tab lists its own members (ModCreativeTabs, ADR 0096 D2).
      if (!context.projectTabs.has(spec.spawnEgg.creativeTab)) {
        register.push(tabLine(file, spec.spawnEgg.creativeTab, `${field}_SPAWN_EGG`));
      }
    }
    if (spec.bucketable !== undefined) {
      body.push(...bucketItemLines(context, file, spec, field));
      // MobBuckets.itemFor: in Tools and Utilities.
      register.push(tabLine(file, 'minecraft:tools_and_utilities', `${field}_BUCKET`));
    }
    if (spec.spawn !== undefined) register.push(...spawnLines(file, spec, field));
  }
  const helpers: string[] = [];
  const soundChecks = specs.flatMap((spec) =>
    soundIds(spec.sounds).map(
      (id) => `    warnUnknownSound(${javaString(spec.input.path)}, ${javaString(id)});`,
    ),
  );
  if (soundChecks.length > 0) {
    // Other mods may register sound events after this one: check once the server runs.
    const lifecycle = file.use('net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents');
    register.push(`${lifecycle}.SERVER_STARTED.register(server -> {`, ...soundChecks, '});');
    const identifier = file.use('net.minecraft.resources.Identifier');
    const logger = file.use('org.slf4j.Logger');
    const loggerFactory = file.use('org.slf4j.LoggerFactory');
    body.unshift(
      '',
      `private static final ${logger} LOGGER = ${loggerFactory}.getLogger(${javaString(context.input.modId)});`,
    );
    helpers.push(
      '',
      '/** Warns about a sounds id that no mod registered; the vanilla sound stays (ADR 0057 D6). */',
      'private static void warnUnknownSound(String file, String id) {',
      `    if (!${builtIn}.SOUND_EVENT.containsKey(${identifier}.parse(id))) {`,
      '        LOGGER.warn("{}: unknown sound event in sounds {}; the vanilla sound stays", file, id);',
      '    }',
      '}',
    );
  }
  if (needsEggHelper) {
    const item = file.use('net.minecraft.world.item.Item');
    const spawnEggItem = file.use('net.minecraft.world.item.SpawnEggItem');
    const identifier = file.use('net.minecraft.resources.Identifier');
    helpers.push(
      '',
      `private static ${spawnEggItem} registerSpawnEgg(String id, ${entityType}<?> type) {`,
      `    ${resourceKey}<${item}> key = ${resourceKey}.create(${registries}.ITEM, ${identifier}.parse(id));`,
      `    return ${registry}.register(${builtIn}.ITEM, key, new ${spawnEggItem}(new ${item}.Properties().setId(key)${context.seams.spawnEggProperties(file, 'type')}));`,
      '}',
    );
  }
  const lines = [
    '/** The entity types and spawn eggs, registered when the class loads. */',
    'public final class ModEntities {',
    ...indent(trimBlank(body)),
    '',
    '    private ModEntities() {}',
    '',
    soundChecks.length > 0
      ? '    /** Loads the class (registering every entity type), adds the spawn eggs to their tabs, the natural spawns and the sound check. */'
      : '    /** Loads the class (registering every entity type), adds the spawn eggs to their tabs and the natural spawns. */',
    '    public static void register() {',
    ...indent(register, 2),
    '    }',
    ...indent(helpers),
    '}',
  ];
  context.files.push({ path: classPath(context, '', 'ModEntities'), contents: file.render(lines) });
  const usesRangedGoal = specs.some(
    (spec) =>
      spec.ranged !== undefined &&
      spec.goals.some((goal) => goal.requiredString('type') === 'ranged_attack'),
  );
  return { className: 'ModEntities', entities: names, usesRangedGoal };
}

/** The vanilla spawn check of a rule, as the runtime's `MsmEntityRegistrar.rule`. */
function ruleExpression(file: JavaFile, rule: string): string {
  switch (rule) {
    case 'monster':
      return `${file.use('net.minecraft.world.entity.monster.Monster')}::checkMonsterSpawnRules`;
    case 'surface_monster':
      return `${file.use('net.minecraft.world.entity.monster.Monster')}::checkSurfaceMonstersSpawnRules`;
    case 'any_light_monster': {
      // Monster.checkAnyLightMonsterSpawnRules needs a Monster type: its body, not peaceful plus the mob rule.
      const difficulty = file.use('net.minecraft.world.Difficulty');
      const mob = file.use('net.minecraft.world.entity.Mob');
      return `(type, level, reason, pos, random) -> level.getDifficulty() != ${difficulty}.PEACEFUL && ${mob}.checkMobSpawnRules(type, level, reason, pos, random)`;
    }
    case 'always':
      return '(type, level, reason, pos, random) -> true';
    case 'animal': {
      // Animal.checkAnimalSpawnRules needs an Animal type: its body, for any base (ADR 0070 D6).
      const blockTags = file.use('net.minecraft.tags.BlockTags');
      const reason = file.use('net.minecraft.world.entity.EntitySpawnReason');
      return `(type, level, reason, pos, random) -> level.getBlockState(pos.below()).is(${blockTags}.ANIMALS_SPAWNABLE_ON)\n                        && (${reason}.ignoresLightRequirements(reason) || level.getRawBrightness(pos, 0) > 8)`;
    }
    case 'water_animal': {
      // WaterAnimal.checkSurfaceWaterAnimalSpawnRules needs a WaterAnimal type: its body (ADR 0070 D6).
      const fluidTags = file.use('net.minecraft.tags.FluidTags');
      const blocks = file.use('net.minecraft.world.level.block.Blocks');
      return `(type, level, reason, pos, random) -> pos.getY() >= level.getSeaLevel() - 13 && pos.getY() <= level.getSeaLevel()\n                        && level.getFluidState(pos.below()).is(${fluidTags}.WATER) && level.getBlockState(pos.above()).is(${blocks}.WATER)`;
    }
    default:
      return `${file.use('net.minecraft.world.entity.Mob')}::checkMobSpawnRules`;
  }
}

/** `BiomeModifications.addSpawn` over the union of the listed biomes and biome tags. */
function spawnLines(file: JavaFile, spec: EntitySpec, field: string): string[] {
  const spawn = spec.spawn as Spawn;
  if (spawn.minGroup > spawn.maxGroup) {
    return [
      `// ${spec.input.id}: spawn min_group ${spawn.minGroup} is above max_group ${spawn.maxGroup}; natural spawn not registered (as msm_runtime).`,
    ];
  }
  const modifications = file.use('net.fabricmc.fabric.api.biome.v1.BiomeModifications');
  const selectors = file.use('net.fabricmc.fabric.api.biome.v1.BiomeSelectors');
  const registries = file.use('net.minecraft.core.registries.Registries');
  const parts: string[] = [];
  const keys: string[] = [];
  for (const entry of spawn.biomes) {
    if (entry.startsWith('#')) {
      const tagKey = file.use('net.minecraft.tags.TagKey');
      parts.push(
        `${selectors}.tag(${tagKey}.create(${registries}.BIOME, ${identifierExpression(file, entry.slice(1))}))`,
      );
    } else {
      const resourceKey = file.use('net.minecraft.resources.ResourceKey');
      keys.push(`${resourceKey}.create(${registries}.BIOME, ${identifierExpression(file, entry)})`);
    }
  }
  if (keys.length > 0) {
    const list = file.use('java.util.List');
    parts.push(`${selectors}.includeByKey(${list}.of(${keys.join(', ')}))`);
  }
  let selector: string;
  if (parts.length === 0) {
    const context = file.use('net.fabricmc.fabric.api.biome.v1.BiomeSelectionContext');
    const predicate = file.use('java.util.function.Predicate');
    selector = `((${predicate}<${context}>) context -> false)`;
  } else {
    selector = parts.map((part, index) => (index === 0 ? part : `.or(${part})`)).join('');
  }
  const mobCategory = file.use('net.minecraft.world.entity.MobCategory');
  return [
    `${modifications}.addSpawn(${selector},`,
    `        ${mobCategory}.${spec.category}, ${field}, ${javaInt(spawn.weight)}, ${javaInt(spawn.minGroup)}, ${javaInt(spawn.maxGroup)});`,
  ];
}

/** The steps of a right click before `msm:on_interact` (ADR 0071 D1), as `MobDriver.mobInteract`. */
type InteractStep =
  | 'storageInteract'
  | 'bucketInteract'
  | 'breedingInteract'
  | 'tamingInteract'
  | 'ridingInteract'
  | 'traderInteract'
  | 'habitsInteract';

const INTERACT_STEP_NAMES: Record<InteractStep, string> = {
  storageInteract: 'mount storage (a chest, or a sneaking use opening the store)',
  bucketInteract: 'a bucket',
  habitsInteract: "the habits (a collector's or barterer's item)",
  breedingInteract: 'the breeding food',
  tamingInteract: "the taming food and the owner's sit toggle",
  ridingInteract: 'mounting',
  traderInteract: 'trading (a gift, or the menu)',
};

function interactSteps(spec: EntitySpec): InteractStep[] {
  const steps: InteractStep[] = [];
  if (spec.storage !== undefined) steps.push('storageInteract');
  if (spec.bucketable !== undefined) steps.push('bucketInteract');
  if (spec.breedable !== undefined) steps.push('breedingInteract');
  if (spec.tameable !== undefined) steps.push('tamingInteract');
  if (spec.rideable !== undefined) steps.push('ridingInteract');
  if (spec.trader !== undefined) steps.push('traderInteract');
  if (spec.habits?.collect !== undefined || spec.habits?.barter !== undefined) {
    steps.push('habitsInteract');
  }
  return steps;
}

/**
 * The priority after the definition's last fighting or fleeing goal (`melee_attack` with
 * `msm:attack`, `ranged_attack` with `msm:ranged_attack`, `flee`, `panic`, `leap_at_target`);
 * 1 when there is none (`MobTaming.afterFighting`).
 */
function afterFighting(spec: EntitySpec): number {
  let last = 0;
  spec.goals.forEach((goal, n) => {
    const type = goal.requiredString('type');
    const fighting =
      type === 'melee_attack'
        ? spec.attack !== undefined
        : type === 'ranged_attack'
          ? spec.ranged !== undefined
          : type === 'flee' || type === 'panic' || type === 'leap_at_target';
    if (fighting) last = Math.max(last, goal.has('priority') ? goal.integer('priority', 0) : n + 1);
  });
  return last + 1;
}

/** Animation names to register as triggerable per controller, as `EntityDefinition.triggerableAnimations`. */
function triggerable(spec: EntitySpec): Map<string, string[]> {
  const out = new Map<string, string[]>([[TRIGGERED_CONTROLLER, []]]);
  const add = (controller: string, name: string): void => {
    const names = out.get(controller) ?? [];
    if (!names.includes(name)) names.push(name);
    out.set(controller, names);
  };
  for (const name of [spec.model.idle, spec.model.walk, spec.model.attack, spec.model.shoot]) {
    if (name !== undefined) add(TRIGGERED_CONTROLLER, name);
  }
  for (const [controller, name] of playAnimations(spec.events)) add(controller, name);
  return out;
}

function writeEntityClass(
  context: GenerationContext,
  spec: EntitySpec,
  name: string,
  field: string,
): void {
  const file = new JavaFile(packageOf(context, 'entity'), spec.input.path);
  const baseClass = file.use(BASE_CLASSES[spec.base]);
  // ADR 0157 D5 as amended: GeckoLib's animatable, or the runtime renderer's DrawnMob.
  const drawn = context.seams.mobRenderer === 'runtime';
  const geoEntity = drawn ? '' : file.use('com.geckolib.animatable.GeoEntity');
  const entityType = file.use('net.minecraft.world.entity.EntityType');
  const level = file.use('net.minecraft.world.level.Level');
  const instanceCache = drawn
    ? ''
    : file.use('com.geckolib.animatable.instance.AnimatableInstanceCache');
  const geckoLibUtil = drawn ? '' : file.use('com.geckolib.util.GeckoLibUtil');
  const attributeSupplier = file.use('net.minecraft.world.entity.ai.attributes.AttributeSupplier');
  const attributes = file.use('net.minecraft.world.entity.ai.attributes.Attributes');
  const mob = file.use('net.minecraft.world.entity.Mob');
  const actions = noteActions(context, file, spec.events);
  const { mode } = spec.movement;

  const members: string[] = [];
  if (spec.events.byId.size > 0)
    members.push(`private static final String OWNER = ${javaString(spec.input.id)};`);

  // Goals: static type predicates, built before any instance (registerGoals runs in the Mob constructor).
  const goalLines: string[] = [];
  const predicates: string[] = [];
  const predicateFields = new NameTable();
  let usesOfTypes = false;
  let usesOfItems = false;
  let usesTempt = false;
  const ofTypes = (field: string, ids: string[]): string => {
    const predicate = file.use('java.util.function.Predicate');
    const livingEntity = file.use('net.minecraft.world.entity.LivingEntity');
    const name = predicateFields.take(field);
    usesOfTypes = true;
    predicates.push(
      `private static final ${predicate}<${livingEntity}> ${name} = ofTypes(${ids.map(javaString).join(', ')});`,
    );
    return name;
  };
  const ofItems = (field: string, ids: string[]): string => {
    const predicate = file.use('java.util.function.Predicate');
    const itemStack = file.use('net.minecraft.world.item.ItemStack');
    const name = predicateFields.take(field);
    usesOfItems = true;
    predicates.push(
      `private static final ${predicate}<${itemStack}> ${name} = ofItems(${ids.map(javaString).join(', ')});`,
    );
    return name;
  };
  /** A static `HabitGoal` record of one habit goal entry, built before any instance. */
  const habitField = (field: string, record: string, args: string[]): string => {
    const name = predicateFields.take(field);
    predicates.push(
      `private static final HabitGoal.${record} ${name} = new HabitGoal.${record}(${args.join(', ')});`,
    );
    return name;
  };
  /** The target goals of `melee_attack` and `ranged_attack`: retaliate (1) and targets (2). */
  const targetGoals = (goal: Reader, n: number, field: string): void => {
    if (goal.boolean('retaliate', false)) {
      goalLines.push(
        `targetSelector.addGoal(1, new ${file.use('net.minecraft.world.entity.ai.goal.target.HurtByTargetGoal')}(this));`,
      );
    }
    const targets = goal.strings('targets', []);
    if (targets.length > 0) {
      const predicate = ofTypes(`${field}_${n + 1}`, targets);
      const targetGoal = file.use(
        'net.minecraft.world.entity.ai.goal.target.NearestAttackableTargetGoal',
      );
      const livingEntity = file.use('net.minecraft.world.entity.LivingEntity');
      goalLines.push(
        `targetSelector.addGoal(2, new ${targetGoal}<>(this, ${livingEntity}.class, ${goal.boolean('must_see', true)},`,
        `        (target, level) -> ${predicate}.test(target)));`,
      );
    }
  };
  // ADR 0070 D3: swimmers and amphibious mobs never float (the runtime removes the goal again).
  if (spec.movement.swims && (mode === 'walk' || fliesIn(mode))) {
    goalLines.push(
      `goalSelector.addGoal(0, new ${file.use('net.minecraft.world.entity.ai.goal.FloatGoal')}(this));`,
    );
  }
  spec.goals.forEach((goal, n) => {
    const type = goal.requiredString('type');
    const priority = goal.has('priority') ? goal.integer('priority', 0) : n + 1;
    switch (type) {
      case 'wander': {
        goal.onlyKeys(['type', 'priority', 'speed', 'avoid_water'], 'wander field');
        const speed = javaFloat(goal.number('speed', 1));
        const avoidWater = goal.boolean('avoid_water', true);
        // MobMovement.wanderGoal: the mode decides the goal.
        let strollGoal: string;
        let extra = '';
        if (fliesIn(mode)) {
          strollGoal = file.use('net.minecraft.world.entity.ai.goal.WaterAvoidingRandomFlyingGoal');
        } else if (mode === 'swim') {
          strollGoal = file.use('net.minecraft.world.entity.ai.goal.RandomSwimmingGoal');
          extra = ', 40';
        } else if (mode === 'walk' && avoidWater) {
          strollGoal = file.use('net.minecraft.world.entity.ai.goal.WaterAvoidingRandomStrollGoal');
        } else {
          strollGoal = file.use('net.minecraft.world.entity.ai.goal.RandomStrollGoal');
        }
        goalLines.push(
          `goalSelector.addGoal(${priority}, new ${strollGoal}(this, ${speed}${extra}));`,
        );
        break;
      }
      case 'look_at_player': {
        goal.onlyKeys(['type', 'priority', 'distance'], 'look_at_player field');
        const lookGoal = file.use('net.minecraft.world.entity.ai.goal.LookAtPlayerGoal');
        const player = file.use('net.minecraft.world.entity.player.Player');
        goalLines.push(
          `goalSelector.addGoal(${priority}, new ${lookGoal}(this, ${player}.class, ${javaFloat(goal.number('distance', 8))}));`,
        );
        break;
      }
      case 'look_around':
        goal.onlyKeys(['type', 'priority'], 'look_around field');
        goalLines.push(
          `goalSelector.addGoal(${priority}, new ${file.use('net.minecraft.world.entity.ai.goal.RandomLookAroundGoal')}(this));`,
        );
        break;
      case 'melee_attack': {
        goal.onlyKeys(
          ['type', 'priority', 'speed', 'targets', 'must_see', 'retaliate'],
          'melee_attack field',
        );
        if (spec.attack === undefined) {
          goalLines.push(
            `// melee_attack (goal ${n + 1}) left out: without msm:attack the goal does nothing (as msm_runtime).`,
          );
          break;
        }
        if (mode === 'phase') {
          // ADR 0109 D3: a phase mob charges straight through walls (the runtime's PhaseChargeGoal).
          context.mobShared.add('PhaseChargeGoal');
          goalLines.push(
            `goalSelector.addGoal(${priority}, new PhaseChargeGoal(this, this, ${javaFloat(goal.number('speed', 1))}));`,
          );
        } else {
          const meleeGoal = file.use('net.minecraft.world.entity.ai.goal.MeleeAttackGoal');
          goalLines.push(
            `goalSelector.addGoal(${priority}, new ${meleeGoal}(this, ${javaFloat(goal.number('speed', 1))}, true));`,
          );
        }
        targetGoals(goal, n, 'MELEE_TARGETS');
        break;
      }
      case 'swoop': {
        goal.onlyKeys(
          ['type', 'priority', 'speed', 'height', 'targets', 'must_see', 'retaliate'],
          'swoop field',
        );
        const speed = inRange(goal, 'speed', goal.number('speed', 1), 0);
        const height = inRange(goal, 'height', goal.number('height', 12), 2, 32);
        if (spec.attack === undefined) {
          goalLines.push(
            `// swoop (goal ${n + 1}) left out: without msm:attack the goal does nothing (as msm_runtime).`,
          );
          break;
        }
        context.mobShared.add('SwoopGoal');
        goalLines.push(
          `goalSelector.addGoal(${priority}, new SwoopGoal(this, ${javaFloat(speed)}, ${javaFloat(height)}, ${goal.boolean('must_see', true)}));`,
        );
        targetGoals(goal, n, 'SWOOP_TARGETS');
        break;
      }
      case 'roost': {
        const roost = readRoost(goal);
        const field = habitField(`ROOST_${n + 1}`, 'Roost', [
          String(roost.daylight),
          String(roost.whenIdle),
          javaInt(roost.range),
        ]);
        context.mobShared.add('RoostGoal');
        goalLines.push(
          `goalSelector.addGoal(${priority}, new RoostGoal(this, habits(), ${field}, ${fliesIn(mode)}));`,
        );
        break;
      }
      case 'collect_items': {
        const collect = readCollect(goal);
        const field = habitField(`COLLECT_ITEMS_${n + 1}`, 'CollectItems', [
          javaFloat(collect.speed),
          javaFloat(collect.range),
          String(collect.noteBlocks),
        ]);
        context.mobShared.add('CollectItemsGoal');
        goalLines.push(
          `goalSelector.addGoal(${priority}, new CollectItemsGoal(this, habits(), ${field}));`,
        );
        break;
      }
      case 'dig_items': {
        const dig = readDig(goal);
        const field = habitField(`DIG_ITEMS_${n + 1}`, 'DigItems', [
          `${file.use('java.util.List')}.of(${dig.digBlocks.map(javaString).join(', ')})`,
          identifierExpression(file, dig.lootTable),
          javaInt(dig.intervalTicks),
          javaFloat(dig.speed),
        ]);
        context.mobShared.add('DigForItemsGoal');
        goalLines.push(
          `goalSelector.addGoal(${priority}, new DigForItemsGoal(this, habits(), ${field}));`,
        );
        break;
      }
      case 'play_dead': {
        readPlayDead(goal);
        context.mobShared.add('PlayDeadGoal');
        // play_dead defaults to priority 0, so it can take over from any running goal (ADR 0109 D4).
        goalLines.push(
          `goalSelector.addGoal(${goal.has('priority') ? priority : 0}, new PlayDeadGoal(this, habits()));`,
        );
        break;
      }
      case 'barter': {
        const barter = readBarter(goal);
        if (!barter.fromGround) {
          goalLines.push(
            `// barter (goal ${n + 1}): from_ground false, so it only takes its item from a player's hand.`,
          );
          break;
        }
        context.mobShared.add('BarterGoal');
        goalLines.push(`goalSelector.addGoal(${priority}, new BarterGoal(this, habits(), 1.0));`);
        break;
      }
      case 'ranged_attack': {
        goal.onlyKeys(
          ['type', 'priority', 'speed', 'strafe', 'targets', 'must_see', 'retaliate'],
          'ranged_attack field',
        );
        inRange(goal, 'speed', goal.number('speed', 1), 0);
        if (spec.ranged === undefined) {
          goalLines.push(
            `// ranged_attack (goal ${n + 1}) left out: without msm:ranged_attack the goal does nothing (as msm_runtime).`,
          );
          break;
        }
        const { chargeTicks, intervalTicks, range } = spec.ranged;
        if (spec.ranged.kind === 'arrow') {
          // The bow pose (ADR 0142 D6): MobRanged.LauncherGoal uses the main-hand bow or crossbow while it charges.
          context.mobShared.add('MobLauncherGoal');
          goalLines.push(
            `goalSelector.addGoal(${priority}, new MobLauncherGoal<>(this, ${javaFloat(goal.number('speed', 1))}, ${javaInt(chargeTicks)}, ${javaInt(intervalTicks)}, ${javaFloat(range)}, ${goal.boolean('strafe', false)}, true));`,
          );
        } else {
          goalLines.push(
            `goalSelector.addGoal(${priority}, new MobRangedAttackGoal<>(this, ${javaFloat(goal.number('speed', 1))}, ${javaInt(chargeTicks)}, ${javaInt(intervalTicks)}, ${javaFloat(range)}, ${goal.boolean('strafe', false)}));`,
          );
        }
        targetGoals(goal, n, 'RANGED_TARGETS');
        break;
      }
      case 'tempt': {
        goal.onlyKeys(['type', 'priority', 'items', 'speed', 'scared'], 'tempt field');
        const speed = inRange(goal, 'speed', goal.number('speed', 1), 0);
        const field = ofItems(`TEMPT_ITEMS_${n + 1}`, idsOrTags(goal, 'items', true));
        usesTempt = true;
        goalLines.push(
          `goalSelector.addGoal(${priority}, new ${file.use('net.minecraft.world.entity.ai.goal.TemptGoal')}(this, ${javaFloat(speed)}, ${field}, ${goal.boolean('scared', false)}));`,
        );
        break;
      }
      case 'panic': {
        goal.onlyKeys(['type', 'priority', 'speed'], 'panic field');
        const speed = inRange(goal, 'speed', goal.number('speed', 1.25), 0);
        goalLines.push(
          `goalSelector.addGoal(${priority}, new ${file.use('net.minecraft.world.entity.ai.goal.PanicGoal')}(this, ${javaFloat(speed)}));`,
        );
        break;
      }
      case 'leap_at_target': {
        goal.onlyKeys(['type', 'priority', 'height'], 'leap_at_target field');
        const height = inRange(goal, 'height', goal.number('height', 0.4), 0);
        goalLines.push(
          `goalSelector.addGoal(${priority}, new ${file.use('net.minecraft.world.entity.ai.goal.LeapAtTargetGoal')}(this, ${javaFloat(height)}));`,
        );
        break;
      }
      case 'flee': {
        goal.onlyKeys(
          ['type', 'priority', 'from', 'distance', 'speed', 'sprint_speed'],
          'flee field',
        );
        if (!goal.has('from')) goal.fail('from is missing');
        const field = ofTypes(`FLEE_FROM_${n + 1}`, goal.strings('from', []));
        const avoidGoal = file.use('net.minecraft.world.entity.ai.goal.AvoidEntityGoal');
        const livingEntity = file.use('net.minecraft.world.entity.LivingEntity');
        goalLines.push(
          `goalSelector.addGoal(${priority}, new ${avoidGoal}<>(this, ${livingEntity}.class, ${javaFloat(goal.number('distance', 6))}, ${javaFloat(goal.number('speed', 1))}, ${javaFloat(goal.number('sprint_speed', 1.2))},`,
          `        ${field}::test));`,
        );
        break;
      }
      case 'follow': {
        goal.onlyKeys(
          ['type', 'priority', 'entities', 'speed', 'stop_distance', 'range'],
          'follow field',
        );
        if (!goal.has('entities')) goal.fail('entities is missing');
        context.usesFollowGoal = true;
        const field = ofTypes(`FOLLOW_${n + 1}`, goal.strings('entities', []));
        goalLines.push(
          `goalSelector.addGoal(${priority}, new FollowTypesGoal(this, ${field}, ${javaFloat(goal.number('speed', 1))}, ${javaFloat(goal.number('stop_distance', 2))}, ${javaFloat(goal.number('range', 16))}));`,
        );
        break;
      }
      default:
        goal.fail(`goal type '${type}' cannot be ejected`);
    }
  });
  // The component goals after the definition's own, as MobGoals.registerGoals: taming, then breeding.
  const after = afterFighting(spec);
  let tamingFood: string | undefined;
  let breedingFood: string | undefined;
  if (spec.tameable !== undefined) {
    const t = spec.tameable;
    tamingFood = ofItems('TAMING_FOOD', [...t.items]);
    if (t.sit) {
      goalLines.push(
        `goalSelector.addGoal(0, new ${file.use('net.minecraft.world.entity.ai.goal.SitWhenOrderedToGoal')}(this));`,
      );
    }
    if (t.followsOwner) {
      if (mode === 'walk' || fliesIn(mode)) {
        goalLines.push(
          `goalSelector.addGoal(${after}, new ${file.use('net.minecraft.world.entity.ai.goal.FollowOwnerGoal')}(this, ${javaFloat(t.follow.speed)}, ${javaFloat(t.follow.startDistance)}, ${javaFloat(t.follow.stopDistance)}));`,
        );
      } else {
        goalLines.push(
          `// follows_owner left out: FollowOwnerGoal takes only ground and flying navigation, not ${mode}'s (as msm_runtime).`,
        );
      }
    }
    if (t.defendsOwner) {
      goalLines.push(
        `targetSelector.addGoal(0, new ${file.use('net.minecraft.world.entity.ai.goal.target.OwnerHurtByTargetGoal')}(this));`,
        `targetSelector.addGoal(1, new ${file.use('net.minecraft.world.entity.ai.goal.target.OwnerHurtTargetGoal')}(this));`,
      );
    }
  }
  if (spec.breedable !== undefined) {
    const b = spec.breedable;
    breedingFood = ofItems('BREEDING_FOOD', [...b.items]);
    goalLines.push(
      `goalSelector.addGoal(${after + 1}, new ${file.use('net.minecraft.world.entity.ai.goal.BreedGoal')}(this, ${javaFloat(BREED_SPEED)}));`,
    );
    if (b.tempted) {
      usesTempt = true;
      goalLines.push(
        `goalSelector.addGoal(${after + 2}, new ${file.use('net.minecraft.world.entity.ai.goal.TemptGoal')}(this, ${javaFloat(BREED_TEMPT_SPEED)}, ${breedingFood}, false));`,
      );
    }
    if (b.followParents) {
      goalLines.push(
        `goalSelector.addGoal(${after + 3}, new ${file.use('net.minecraft.world.entity.ai.goal.FollowParentGoal')}(this, ${javaFloat(FOLLOW_PARENT_SPEED)}));`,
      );
    }
  }
  if (spec.shoulder !== undefined) {
    // MobShoulder.addGoals, after taming and breeding: the way up at the follow speed (1 without msm:tameable).
    goalLines.push(
      `shoulder().addGoals(goalSelector, ${after}, ${javaFloat(spec.tameable?.follow.speed ?? 1)});`,
    );
  }
  if (predicates.length > 0) members.push('', ...predicates);
  if (spec.variants !== undefined)
    members.push(...variantFields(file, spec.variants, name, context.input.modId));
  if (spec.bossBar !== undefined) {
    members.push(
      '',
      '/** msm:boss_bar: built on the logical server on first use; never on the client. */',
      `private ${file.use('net.minecraft.server.level.ServerBossEvent')} bossEvent;`,
    );
  }
  members.push(...batch2Fields(context, file, spec, name));
  if (drawn) members.push(...drawnFields(context, file, spec, name));
  else
    members.push(
      '',
      `private final ${instanceCache} cache = ${geckoLibUtil}.createInstanceCache(this);`,
    );
  members.push(
    '',
    `public ${name}(${entityType}<? extends ${baseClass}> type, ${level} level) {`,
    '    super(type, level);',
    ...indent(movementConstructor(file, spec)),
    '}',
    '',
    '/** The default attributes (msm:health, msm:movement, msm:attack). */',
    `public static ${attributeSupplier}.Builder createAttributes() {`,
    `    return ${mob}.createMobAttributes()`,
    `            .add(${attributes}.MAX_HEALTH, ${javaFloat(spec.maxHealth)})`,
    `            .add(${attributes}.MOVEMENT_SPEED, ${javaFloat(spec.movement.speed)})`,
    `            .add(${attributes}.FOLLOW_RANGE, ${javaFloat(spec.movement.followRange)})`,
    `            .add(${attributes}.KNOCKBACK_RESISTANCE, ${javaFloat(spec.movement.knockbackResistance)})`,
    `            .add(${attributes}.ATTACK_DAMAGE, ${spec.attack === undefined ? '0.0' : javaFloat(spec.attack.damage)})`,
    `            .add(${attributes}.ATTACK_KNOCKBACK, ${spec.attack === undefined ? '0.0' : javaFloat(spec.attack.knockback)})`,
  );
  const extraAttributes: string[] = [];
  if (usesTempt) extraAttributes.push(`.add(${attributes}.TEMPT_RANGE, ${javaFloat(TEMPT_RANGE)})`);
  if (fliesIn(mode)) {
    extraAttributes.push(
      `.add(${attributes}.FLYING_SPEED, ${javaFloat(spec.movement.flyingSpeed)})`,
    );
  }
  if (spec.movement.stepHeight !== undefined) {
    extraAttributes.push(`.add(${attributes}.STEP_HEIGHT, ${javaFloat(spec.movement.stepHeight)})`);
  }
  if (spec.rideable !== undefined && spec.rideable.jump > 0) {
    // jump 0 adds no attribute: a jump strength of 0 would stop the mob jumping at all.
    extraAttributes.push(`.add(${attributes}.JUMP_STRENGTH, ${javaFloat(spec.rideable.jump)})`);
  }
  for (const line of extraAttributes) members.push(`            ${line}`);
  members[members.length - 1] += ';';
  members.push('}');
  if (usesOfTypes) {
    const predicate = file.use('java.util.function.Predicate');
    const livingEntity = file.use('net.minecraft.world.entity.LivingEntity');
    const set = file.use('java.util.Set');
    const identifier = file.use('net.minecraft.resources.Identifier');
    const builtIn = file.use('net.minecraft.core.registries.BuiltInRegistries');
    const stream = file.use('java.util.stream.Stream');
    const collectors = file.use('java.util.stream.Collectors');
    members.push(
      '',
      '/** Matches living entities whose type id is in {@code ids}; {@code minecraft:player} matches players. */',
      `private static ${predicate}<${livingEntity}> ofTypes(String... ids) {`,
      `    ${set}<${identifier}> set = ${stream}.of(ids).map(${identifier}::parse).collect(${collectors}.toUnmodifiableSet());`,
      `    return e -> set.contains(${builtIn}.ENTITY_TYPE.getKey(e.getType()));`,
      '}',
    );
  }
  if (usesOfItems) {
    const predicate = file.use('java.util.function.Predicate');
    const itemStack = file.use('net.minecraft.world.item.ItemStack');
    const item = file.use('net.minecraft.world.item.Item');
    const set = file.use('java.util.Set');
    const list = file.use('java.util.List');
    const hashSet = file.use('java.util.HashSet');
    const arrayList = file.use('java.util.ArrayList');
    const tagKey = file.use('net.minecraft.tags.TagKey');
    const registries = file.use('net.minecraft.core.registries.Registries');
    const identifier = file.use('net.minecraft.resources.Identifier');
    const builtIn = file.use('net.minecraft.core.registries.BuiltInRegistries');
    members.push(
      '',
      "/** Matches stacks of the listed items; an entry starting with {@code #} is an item tag (as msm_runtime's MobGoals.ofItems). */",
      `private static ${predicate}<${itemStack}> ofItems(String... items) {`,
      `    ${set}<${identifier}> ids = new ${hashSet}<>();`,
      `    ${list}<${tagKey}<${item}>> tags = new ${arrayList}<>();`,
      '    for (String entry : items) {',
      '        if (entry.startsWith("#")) {',
      `            tags.add(${tagKey}.create(${registries}.ITEM, ${identifier}.parse(entry.substring(1))));`,
      '        } else {',
      `            ids.add(${identifier}.parse(entry));`,
      '        }',
      '    }',
      `    return stack -> !stack.isEmpty() && (ids.contains(${builtIn}.ITEM.getKey(stack.getItem()))`,
      '            || tags.stream().anyMatch(stack::is));',
      '}',
    );
  }
  members.push('', '@Override', 'protected void registerGoals() {', ...indent(goalLines), '}');
  members.push(...movementMembers(file, spec));

  const serverLevel = () => file.use('net.minecraft.server.level.ServerLevel');
  const player = () => file.use('net.minecraft.world.entity.player.Player');
  const damageSource = () => file.use('net.minecraft.world.damagesource.DamageSource');
  // With an apply_effect targeting `other`, the event methods also take the other entity:
  // the player, or the mob hit through on_attack (the runtime's EventContext.other).
  const fireArgs = (playerExpression: string, otherExpression = playerExpression) =>
    `level, blockPosition(), position(), ${playerExpression}, this${spec.events.otherParameter ? `, ${otherExpression}` : ''}`;

  if (spec.ranged !== undefined) {
    members.push(...rangedMembers(file, spec, spec.ranged, fireArgs));
  }
  if (spec.model.attack !== undefined || spec.attack?.onAttack !== undefined) {
    const entity = file.use('net.minecraft.world.entity.Entity');
    const inner: string[] = [];
    if (spec.model.attack !== undefined) {
      inner.push(
        `triggerAnim(${javaString(TRIGGERED_CONTROLLER)}, ${javaString(spec.model.attack)});`,
      );
    }
    if (spec.attack?.onAttack !== undefined) {
      inner.push(
        fireCall(
          spec.attack.onAttack,
          fireArgs(
            `target instanceof ${player()} p ? p : null`,
            `target instanceof ${file.use('net.minecraft.world.entity.LivingEntity')} living ? living : null`,
          ),
        ),
      );
    }
    members.push(
      '',
      '/** Plays the attack animation and fires msm:attack on_attack after a successful melee hit. */',
      '@Override',
      `public boolean doHurtTarget(${serverLevel()} level, ${entity} target) {`,
      '    boolean hit = super.doHurtTarget(level, target);',
      '    if (hit) {',
      ...indent(inner, 2),
      '    }',
      '    return hit;',
      '}',
    );
  }
  if (spec.onHurt !== undefined || spec.habits !== undefined) {
    const lines = ['boolean hurt = super.hurtServer(level, source, amount);'];
    if (spec.onHurt !== undefined) {
      lines.push(
        'if (hurt && isAlive()) {',
        `    ${fireCall(spec.onHurt, fireArgs(`source.getEntity() instanceof ${player()} p ? p : null`))}`,
        '}',
      );
    }
    if (spec.habits !== undefined) lines.push('habits().hurtServer(level, hurt);');
    lines.push('return hurt;');
    members.push(
      '',
      spec.onHurt === undefined
        ? '/** The habits after damage (a roosting mob lets go; play_dead). */'
        : spec.habits === undefined
          ? '/** msm:on_hurt: after damage is applied when the entity survives (a lethal hit fires msm:on_death). */'
          : '/** msm:on_hurt: after damage is applied when the entity survives (a lethal hit fires msm:on_death); then the habits. */',
      '@Override',
      `public boolean hurtServer(${serverLevel()} level, ${damageSource()} source, float amount) {`,
      ...indent(lines),
      '}',
    );
  }
  const dropsOnDeath =
    spec.habits !== undefined || spec.storage !== undefined || spec.shoulder !== undefined;
  if (spec.onDeath !== undefined || spec.bossBar !== undefined || dropsOnDeath) {
    const lines =
      spec.onDeath === undefined
        ? !dropsOnDeath
          ? ['super.die(source);']
          : ['boolean wasDead = dead;', 'super.die(source);']
        : [
            'boolean wasDead = dead;',
            'super.die(source);',
            `if (!wasDead && dead && level() instanceof ${serverLevel()} level) {`,
            `    ${fireCall(spec.onDeath, fireArgs(`source.getEntity() instanceof ${player()} p ? p : null`))}`,
            '}',
          ];
    if (dropsOnDeath) {
      // As MobDriver.die: the store's contents drop, a shoulder pet gets off, then what the habits hold or carry drops.
      lines.push(
        'if (!wasDead && dead) {',
        ...(spec.storage === undefined ? [] : ['    mobStorage.die();']),
        ...(spec.shoulder === undefined ? [] : ['    shoulder().die();']),
        ...(spec.habits === undefined ? [] : ['    habits().die();']),
        '}',
      );
    }
    if (spec.bossBar !== undefined) {
      lines.push(
        'if (bossEvent != null) {',
        '    bossEvent.setProgress(0.0f);',
        '    bossEvent.removeAllPlayers();',
        '}',
      );
    }
    members.push(
      '',
      spec.onDeath === undefined && spec.bossBar === undefined
        ? '/** What the mob stores, holds or carries drops where it died; a shoulder pet gets off. */'
        : spec.onDeath === undefined
          ? '/** The boss bar empties and goes. */'
          : spec.bossBar === undefined
            ? '/** msm:on_death: once, on the logical server. */'
            : '/** msm:on_death: once, on the logical server; then the boss bar empties and goes. */',
      '@Override',
      `public void die(${damageSource()} source) {`,
      ...indent(lines),
      '}',
    );
  }
  const steps = interactSteps(spec);
  if (spec.onInteract !== undefined || steps.length > 0) {
    const interactionResult = file.use('net.minecraft.world.InteractionResult');
    const interactionHand = file.use('net.minecraft.world.InteractionHand');
    const body: string[] = [];
    if (steps.length > 0) {
      body.push(`${interactionResult} result = ${steps[0]}(player, hand);`);
      for (const step of steps.slice(1)) {
        body.push('if (result == null) {', `    result = ${step}(player, hand);`, '}');
      }
      body.push('if (result != null) {', '    return result;', '}');
    }
    if (spec.onInteract !== undefined) {
      body.push(
        `if (level() instanceof ${serverLevel()} level) {`,
        `    ${fireCall(spec.onInteract, fireArgs('player'))}`,
        '}',
        `return ${interactionResult}.SUCCESS;`,
      );
    } else {
      body.push('return super.mobInteract(player, hand);');
    }
    const doc =
      steps.length === 0
        ? 'msm:on_interact: a player right-clicks the entity.'
        : `A right click, in the order of ADR 0071 D1: ${steps.map((step) => INTERACT_STEP_NAMES[step]).join(', ')}, then ${spec.onInteract === undefined ? "vanilla's" : 'msm:on_interact (which answers every other right click)'}.`;
    members.push(
      '',
      `/** ${doc} */`,
      '@Override',
      `${spec.base === 'animal' ? 'public' : 'protected'} ${interactionResult} mobInteract(${player()} player, ${interactionHand} hand) {`,
      ...indent(body),
      '}',
    );
  }
  if (
    spec.onTick !== undefined ||
    spec.bossBar !== undefined ||
    spec.habits !== undefined ||
    spec.trader !== undefined
  ) {
    const lines = ['super.customServerAiStep(level);'];
    let doc = '';
    if (spec.onTick !== undefined) {
      context.usesTickLimiter = true;
      const tickLimiter = file.use(`${context.input.javaPackage}.TickLimiter`);
      doc = `msm:on_tick: every ${spec.onTick.interval} ticks while the AI runs (never with NoAI), staggered by entity id, within the shared tick cap`;
      lines.push(
        `if (${tickLimiter}.due(level, this, ${javaInt(spec.onTick.interval)}) && ${tickLimiter}.tryFire(level)) {`,
        `    ${fireCall(spec.onTick.method, fireArgs('null'))}`,
        '}',
      );
    }
    if (spec.bossBar !== undefined) {
      doc =
        doc === ''
          ? 'The boss bar: name, progress and, with a range, its players (as the wither, in the AI step)'
          : `${doc}; then the boss bar`;
      lines.push('tickBossBar(level);');
    }
    if (spec.trader !== undefined) {
      doc =
        doc === ''
          ? 'Trading: the mob stands and looks at its customer, restocks and lets standings fade'
          : `${doc}; then trading`;
      lines.push('mobTrader.customServerAiStep(level);');
    }
    if (spec.habits !== undefined) {
      doc =
        doc === ''
          ? "The habits' countdowns (playing dead, digging, bartering)"
          : `${doc}; then the habits' countdowns`;
      lines.push('habits().customServerAiStep(level);');
    }
    members.push(
      '',
      `/** ${doc}. */`,
      '@Override',
      `protected void customServerAiStep(${serverLevel()} level) {`,
      ...indent(lines),
      '}',
    );
  }
  if (spec.heldItems !== undefined) members.push(...heldItemFields(context, file, spec));
  if (spec.onSpawn !== undefined || spec.variants !== undefined || spec.heldItems !== undefined) {
    const spawnGroupData = file.use('net.minecraft.world.entity.SpawnGroupData');
    const accessor = file.use('net.minecraft.world.level.ServerLevelAccessor');
    const difficulty = file.use('net.minecraft.world.DifficultyInstance');
    const reason = file.use('net.minecraft.world.entity.EntitySpawnReason');
    const lines = [
      `${spawnGroupData} out = super.finalizeSpawn(accessor, difficulty, reason, data);`,
    ];
    if (spec.heldItems !== undefined) {
      const heldItems = file.use(copiedClass(context, 'registry/mob/MobHeldItems.java'));
      lines.push(
        `${heldItems}.equip(this, ${identifierExpression(file, spec.input.id)}, HELD_ITEMS, accessor.registryAccess()); // ADR 0142 D6`,
      );
    }
    if (spec.variants !== undefined) {
      const matcher = spec.variants.biome
        ? 'biomeMatcher(accessor.getBiome(blockPosition())), '
        : '';
      lines.push(
        'if (!variantChosen) {',
        `    setVariant(pickVariant(${matcher}getRandom()));`,
        '}',
      );
    }
    if (spec.onSpawn !== undefined) {
      lines.push(
        `${serverLevel()} level = accessor.getLevel();`,
        fireCall(spec.onSpawn, fireArgs('null')),
      );
    }
    lines.push('return out;');
    const onSpawnDoc =
      'msm:on_spawn: once when the mob spawns (natural, egg, spawner, command), before it joins the level; not when it loads with its chunk';
    const variantDoc = 'Picks the variant unless saved data or a parent gave one (ADR 0071 D4)';
    const heldDoc = 'Puts msm:held_items in its hands (ADR 0142 D6)';
    const doc = [
      spec.heldItems === undefined ? undefined : heldDoc,
      spec.variants === undefined ? undefined : variantDoc,
      spec.onSpawn === undefined ? undefined : onSpawnDoc,
    ]
      .filter((part) => part !== undefined)
      .join('; then ');
    members.push(
      '',
      `/** ${doc}. */`,
      '@Override',
      `public ${spawnGroupData} finalizeSpawn(${accessor} accessor, ${difficulty} difficulty, ${reason} reason, ${spawnGroupData} data) {`,
      ...indent(lines),
      '}',
    );
  }
  if (spec.variants !== undefined) members.push(...variantMembers(file, spec.variants));
  if (spec.bossBar !== undefined)
    members.push(...bossBarMembers(file, spec.bossBar, spec.shoulder !== undefined));
  if (spec.base === 'animal')
    members.push(...animalMembers(file, spec, name, breedingFood, tamingFood));
  if (spec.tameable !== undefined) {
    members.push(...tamingMembers(file, spec, spec.tameable, tamingFood as string, fireArgs));
  }
  if (spec.rideable !== undefined) {
    members.push(...ridingMembers(file, spec, spec.rideable, fireArgs));
  }
  members.push(...batch2Members(context, file, spec, field));
  if (spec.sounds !== undefined) members.push(...soundMembers(file, spec.sounds));
  if (spec.lootTable !== undefined) {
    const resourceKey = file.use('net.minecraft.resources.ResourceKey');
    const registries = file.use('net.minecraft.core.registries.Registries');
    members.push(
      '',
      "/** The definition's loot_table instead of the default entities/<path>. */",
      '@Override',
      `protected void dropFromLootTable(${serverLevel()} level, ${damageSource()} source, boolean playerKill) {`,
      `    dropFromLootTable(level, source, playerKill, ${resourceKey}.create(${registries}.LOOT_TABLE, ${identifierExpression(file, spec.lootTable)}));`,
      '}',
    );
  }

  if (drawn) {
    members.push(...drawnMembers(context, file, spec));
  } else {
    // GeckoLib controllers, as MsmGeoEntity.registerControllers.
    const controllerRegistrar = file.use(
      'com.geckolib.animatable.manager.AnimatableManager',
      'ControllerRegistrar',
    );
    const animationController = file.use('com.geckolib.animation.AnimationController');
    const rawAnimation = file.use('com.geckolib.animation.RawAnimation');
    const playState = file.use('com.geckolib.animation.object.PlayState');
    const triggers = triggerable(spec);
    const loop = (value: string | undefined) =>
      value === undefined ? 'null' : `${rawAnimation}.begin().thenLoop(${javaString(value)})`;
    // ADR 0071 D6 (GeoControllers.loop): sit while sitting (animal bodies), swim while moving in
    // water, fly while moving in the air (mode fly); a state without its animation falls through.
    const states: { name: string; animation: string; condition: string }[] = [];
    if (spec.base === 'animal' && spec.model.sit !== undefined) {
      states.push({ name: 'sit', animation: spec.model.sit, condition: 'isInSittingPose()' });
    }
    if (spec.model.swim !== undefined) {
      states.push({
        name: 'swim',
        animation: spec.model.swim,
        condition: 'test.isMoving() && isInWater()',
      });
    }
    if (mode === 'fly' && spec.model.fly !== undefined) {
      states.push({
        name: 'fly',
        animation: spec.model.fly,
        condition: 'test.isMoving() && !onGround() && !isInWater()',
      });
    }
    const mainLoop =
      states.length === 0
        ? [`    ${rawAnimation} loop = test.isMoving() && walk != null ? walk : idle;`]
        : [
            `    ${rawAnimation} loop;`,
            ...states.map(
              (state, i) =>
                `    ${i === 0 ? '' : '} else '}if (${state.condition}) {\n        loop = ${state.name};`,
            ),
            '    } else {',
            '        loop = test.isMoving() && walk != null ? walk : idle;',
            '    }',
          ];
    const controllers: string[] = [
      `${rawAnimation} idle = ${loop(spec.model.idle)};`,
      `${rawAnimation} walk = ${loop(spec.model.walk)};`,
      ...states.map((state) => `${rawAnimation} ${state.name} = ${loop(state.animation)};`),
      `${animationController}<${name}> main = new ${animationController}<>(${javaString(MAIN_CONTROLLER)}, ${javaInt(spec.model.transitionTicks)}, test -> {`,
      ...mainLoop.flatMap((line) => line.split('\n')),
      `    return loop == null ? ${playState}.STOP : test.setAndContinue(loop);`,
      '});',
    ];
    for (const anim of triggers.get(MAIN_CONTROLLER) ?? []) {
      controllers.push(
        `main.triggerableAnim(${javaString(anim)}, ${rawAnimation}.begin().thenPlay(${javaString(anim)}));`,
      );
    }
    controllers.push('controllers.add(main);');
    const controllerNames = new NameTable();
    controllerNames.reserve(
      'main',
      'idle',
      'walk',
      'sit',
      'swim',
      'fly',
      'controllers',
      'aim',
      'aimLoop',
    );
    const aims = aimsWithBow(spec);
    for (const [controller, anims] of triggers) {
      if (controller === MAIN_CONTROLLER) continue;
      if (aims && controller === 'msm_aim') continue;
      const variable = controllerNames.take(
        controller === TRIGGERED_CONTROLLER ? 'triggered' : 'controller',
        (v) => [v],
        '',
      );
      controllers.push(
        `${animationController}<${name}> ${variable} = new ${animationController}<>(${javaString(controller)}, 0, test -> ${playState}.STOP);`,
      );
      for (const anim of anims) {
        controllers.push(
          `${variable}.triggerableAnim(${javaString(anim)}, ${rawAnimation}.begin().thenPlay(${javaString(anim)}));`,
        );
      }
      controllers.push(`controllers.add(${variable});`);
    }
    if (aims) {
      // ADR 0142 D6 (GeoControllers.register): msm_aim, registered last so it wins over the loops on the bones it
      // moves, loops the aim animation while the mob draws its bow and its animation file has one.
      context.mobShared.add('MobAim');
      controllers.push(
        `${rawAnimation} aimLoop = ${rawAnimation}.begin().thenLoop(MobAim.AIM);`,
        `${animationController}<${name}> aim = new ${animationController}<>(MobAim.AIM_CONTROLLER, ${javaInt(spec.model.transitionTicks)},`,
        `        test -> test.getDataOrDefault(MobAim.AIM_CLIP, false) ? test.setAndContinue(aimLoop) : ${playState}.STOP);`,
        ...(triggers.get('msm_aim') ?? []).map(
          (anim) =>
            `aim.triggerableAnim(${javaString(anim)}, ${rawAnimation}.begin().thenPlay(${javaString(anim)}));`,
        ),
        'controllers.add(aim);',
      );
    }
    members.push(
      '',
      states.length === 0
        ? '/** msm_main loops walk while moving and idle otherwise; the other controllers play animations on request. */'
        : `/** msm_main loops ${states.map((state) => state.name).join(', ')} in that order of precedence, then walk while moving and idle otherwise; the other controllers play animations on request. */`,
      '@Override',
      `public void registerControllers(${controllerRegistrar} controllers) {`,
      ...indent(controllers),
      '}',
      '',
      '@Override',
      `public ${instanceCache} getAnimatableInstanceCache() {`,
      '    return cache;',
      '}',
    );
  }
  members.push(...eventMethods(file, spec.events, 'entity', actions));

  const interfaces = [drawn ? file.use(drawnMobClass(context)) : geoEntity];
  if (spec.ranged !== undefined) {
    interfaces.push(file.use('net.minecraft.world.entity.monster.RangedAttackMob'));
  }
  if (spec.rideable !== undefined) {
    interfaces.push(file.use('net.minecraft.world.entity.PlayerRideableJumping'));
  }
  if (spec.bucketable !== undefined) {
    interfaces.push(file.use('net.minecraft.world.entity.Bucketable'));
  }
  if (spec.movement.mode === 'phase') interfaces.push('PhaseChargeGoal.Charging');
  if (spec.storage !== undefined) {
    interfaces.push(file.use('net.minecraft.world.entity.HasCustomInventoryScreen'));
  }
  if (spec.trader !== undefined) {
    interfaces.push(file.use('net.minecraft.world.item.trading.Merchant'), 'MobTrader.Trading');
  }
  if (spec.shoulder !== undefined) interfaces.push('MobShoulder.Pet');
  if (spec.variants !== undefined) {
    context.mobShared.add('VariantMob');
    interfaces.push('VariantMob');
  }
  mergeSaveAndSync(file, members, spec);
  if (drawn) defineAnimData(file, members);
  const kind = { mob: '', animal: ' (base animal)', monster: ' (base monster)' }[spec.base];
  const lines = [
    `/** The entity {@code ${spec.input.id}}${kind}, animated with ${drawn ? "MCSuperMods' renderer" : 'GeckoLib'}. */`,
    `public class ${name} extends ${baseClass} implements ${interfaces.join(', ')} {`,
    ...indent(trimBlank(members)),
    '}',
  ];
  context.files.push({ path: classPath(context, 'entity', name), contents: file.render(lines) });
}

/**
 * The constructor tail of `MobMovement.afterConstruct` (ADR 0070 D3): the controls, gravity,
 * path costs and the goals a mode adds besides `msm:ai_goals`.
 */
function movementConstructor(file: JavaFile, spec: EntitySpec): string[] {
  const pathType = () => file.use('net.minecraft.world.level.pathfinder.PathType');
  switch (spec.movement.mode) {
    case 'walk':
      return [];
    case 'fly':
    case 'hover':
    case 'phase':
      return [
        spec.movement.mode === 'fly'
          ? "// msm:movement mode fly: a bee's flight (no gravity; a bee's and a parrot's path costs)."
          : `// msm:movement mode ${spec.movement.mode}: ${spec.movement.mode === 'hover' ? `hovers ${spec.movement.hoverHeight} blocks over the ground` : 'flies through walls while it charges'} (ADR 0109 D3); otherwise a bee's flight.`,
        spec.movement.mode === 'hover'
          ? `moveControl = new HoverMoveControl(this, ${javaFloat(spec.movement.hoverHeight)});`
          : `moveControl = new ${file.use('net.minecraft.world.entity.ai.control.FlyingMoveControl')}<>(this, ${javaInt(FLY_MAX_TURN)}, ${spec.movement.hovers});`,
        'setNoGravity(true);',
        `setPathfindingMalus(${pathType()}.FIRE, -1.0f);`,
        `setPathfindingMalus(${pathType()}.FIRE_IN_NEIGHBOR, -1.0f);`,
        `setPathfindingMalus(${pathType()}.WATER, -1.0f);`,
        `setPathfindingMalus(${pathType()}.WATER_BORDER, 16.0f);`,
      ];
    case 'swim': {
      const lines = [
        "// msm:movement mode swim: a dolphin's controls.",
        `moveControl = new ${file.use('net.minecraft.world.entity.ai.control.SmoothSwimmingMoveControl')}<>(this, 85, 10, 0.02f, 0.1f, true);`,
        `lookControl = new ${file.use('net.minecraft.world.entity.ai.control.SmoothSwimmingLookControl')}(this, 10);`,
        `setPathfindingMalus(${pathType()}.WATER, 0.0f);`,
      ];
      if (spec.movement.breathesAir) {
        lines.push(
          '// breathes_air: surface for air and look for water when stranded, as a dolphin.',
          `goalSelector.addGoal(0, new ${file.use('net.minecraft.world.entity.ai.goal.BreathAirGoal')}(this));`,
          `goalSelector.addGoal(0, new ${file.use('net.minecraft.world.entity.ai.goal.TryFindLiquidGoal')}(this, ${file.use('net.minecraft.tags.FluidTags')}.WATER));`,
        );
      } else {
        lines.push(`setAirSupply(${javaInt(spec.movement.dryOutTicks)});`);
      }
      return lines;
    }
    case 'amphibious':
      return [
        '// msm:movement mode amphibious: walks on land and paths through water.',
        `setPathfindingMalus(${pathType()}.WATER, 0.0f);`,
      ];
  }
}

/** The movement overrides of `MobMovement` (ADR 0070 D3) for the definition's mode. */
function movementMembers(file: JavaFile, spec: EntitySpec): string[] {
  const { mode, breathesAir, dryOutTicks } = spec.movement;
  if (mode === 'walk') return [];
  const level = file.use('net.minecraft.world.level.Level');
  const pathNavigation = file.use('net.minecraft.world.entity.ai.navigation.PathNavigation');
  const members: string[] = [''];
  if (fliesIn(mode)) {
    const flying = file.use('net.minecraft.world.entity.ai.navigation.FlyingPathNavigation');
    const damageSource = file.use('net.minecraft.world.damagesource.DamageSource');
    members.push(
      '/** Flies along paths through the air: no doors, floats. */',
      '@Override',
      `protected ${pathNavigation} createNavigation(${level} level) {`,
      `    ${flying} navigation = new ${flying}(this, level);`,
      '    navigation.setCanOpenDoors(false);',
      '    navigation.setCanFloat(true);',
      '    return navigation;',
      '}',
      '',
      "/** Fliers take no fall damage (a bee's and a parrot's). */",
      '@Override',
      `public boolean causeFallDamage(double fallDistance, float multiplier, ${damageSource} source) {`,
      '    return false;',
      '}',
    );
    return members;
  }
  if (mode === 'amphibious') {
    members.push(
      '/** Paths over land and through water. */',
      '@Override',
      `protected ${pathNavigation} createNavigation(${level} level) {`,
      `    return new ${file.use('net.minecraft.world.entity.ai.navigation.AmphibiousPathNavigation')}(this, level);`,
      '}',
      '',
      '/** Breathes both air and water. */',
      '@Override',
      'public boolean canBreatheUnderwater() {',
      '    return true;',
      '}',
    );
    return members;
  }
  const vec3 = file.use('net.minecraft.world.phys.Vec3');
  const moverType = file.use('net.minecraft.world.entity.MoverType');
  const serverLevel = file.use('net.minecraft.server.level.ServerLevel');
  const randomSource = file.use('net.minecraft.util.RandomSource');
  const soundEvents = file.use('net.minecraft.sounds.SoundEvents');
  members.push(
    '/** Paths only through water. */',
    '@Override',
    `protected ${pathNavigation} createNavigation(${level} level) {`,
    `    return new ${file.use('net.minecraft.world.entity.ai.navigation.WaterBoundPathNavigation')}(this, level);`,
    '}',
    '',
    "/** In water, moves as a dolphin: the move control's speed, friction 0.9, a slow sink without a target. */",
    '@Override',
    `public void travel(${vec3} input) {`,
    '    if (isInWater()) {',
    '        moveRelative(getSpeed(), input);',
    `        move(${moverType}.SELF, getDeltaMovement());`,
    '        setDeltaMovement(getDeltaMovement().scale(0.9));',
    '        if (getTarget() == null) {',
    '            setDeltaMovement(getDeltaMovement().add(0.0, -0.005, 0.0));',
    '        }',
    '        return;',
    '    }',
    '    super.travel(input);',
    '}',
    '',
    breathesAir
      ? '/** breathes_air: runs out of air under water, as a dolphin. */'
      : '/** Breathes water. */',
    '@Override',
    'public boolean canBreatheUnderwater() {',
    `    return ${!breathesAir};`,
    '}',
    '',
    '/** Not pushed by currents, as vanilla water animals. */',
    '@Override',
    'public boolean isPushedByFluid() {',
    '    return false;',
    '}',
    '',
    breathesAir
      ? '/** Out of water it flops on the ground. */'
      : `/** Out of water it flops on the ground and dries out: the first hurt (2 drowning damage) comes ${dryOutTicks} + 20 ticks after leaving the water, then every 20 ticks. */`,
    '@Override',
    'public void baseTick() {',
    ...(breathesAir ? [] : ['    int air = getAirSupply();']),
    '    super.baseTick();',
    `    if (!(level() instanceof ${serverLevel} level) || !isAlive()) {`,
    '        return;',
    '    }',
    '    boolean inWater = isInWater();',
    '    if (!inWater && onGround() && verticalCollision) {',
    `        ${randomSource} random = getRandom();`,
    '        setDeltaMovement(getDeltaMovement().add((random.nextFloat() * 2.0f - 1.0f) * 0.05f, 0.4,',
    '                (random.nextFloat() * 2.0f - 1.0f) * 0.05f));',
    '        setOnGround(false);',
    `        makeSound(${soundEvents}.${breathesAir ? 'DOLPHIN_JUMP' : 'COD_FLOP'});`,
    '    }',
  );
  if (!breathesAir) {
    members.push(
      '    if (inWater) {',
      `        setAirSupply(${javaInt(dryOutTicks)});`,
      '    } else {',
      '        air--;',
      '        if (air <= -20) {',
      '            air = 0;',
      '            hurtServer(level, damageSources().drown(), 2.0f);',
      '        }',
      '        setAirSupply(air);',
      '    }',
    );
  }
  members.push('}');
  return members;
}

/**
 * `RangedAttackMob.performRangedAttack` as `MobRanged.performRangedAttack` (ADR 0070 D4): the
 * projectile's kind is known when generating, so only its branch is written.
 */
function rangedMembers(
  file: JavaFile,
  spec: EntitySpec,
  ranged: RangedAttack,
  fireArgs: (player: string, other?: string) => string,
): string[] {
  const livingEntity = file.use('net.minecraft.world.entity.LivingEntity');
  const serverLevel = file.use('net.minecraft.server.level.ServerLevel');
  const itemStack = file.use('net.minecraft.world.item.ItemStack');
  const builtIn = file.use('net.minecraft.core.registries.BuiltInRegistries');
  const projectileClass = file.use('net.minecraft.world.entity.projectile.Projectile');
  const speed = javaFloat(ranged.speed);
  const inaccuracy = javaFloat(ranged.inaccuracy);
  const body = [
    `if (!(level() instanceof ${serverLevel} level)) {`,
    '    return;',
    '}',
    `${itemStack} stack = new ${itemStack}(${builtIn}.ITEM.getValue(${identifierExpression(file, ranged.projectile)}));`,
  ];
  let what: string;
  switch (ranged.kind) {
    case 'arrow': {
      const arrow = file.use('net.minecraft.world.entity.projectile.arrow.AbstractArrow');
      what = 'an arrow, with a bow as the weapon and damage as the base damage';
      body.push(
        `${arrow} projectile = ${file.use('net.minecraft.world.entity.projectile.ProjectileUtil')}.getMobArrow(this, stack, power, new ${itemStack}(${file.use('net.minecraft.world.item.Items')}.BOW));`,
        `projectile.setBaseDamage(${javaFloat(ranged.damage)});`,
      );
      break;
    }
    case 'throwable': {
      const thrown = file.use(`${file.javaPackage}.ThrownItemEntity`);
      what =
        'the project throwable, with the mob as thrower (its damage, gravity and hit events apply; the copy never drops or returns)';
      body.push(
        `${thrown} projectile = new ${thrown}(level, this, stack.copy());`,
        'projectile.setCarriesItem(false);',
      );
      break;
    }
    case 'item': {
      const projectileItem = file.use('net.minecraft.world.item.ProjectileItem');
      what = 'the vanilla projectile item, through its asProjectile and its own shoot';
      body.push(
        `${projectileItem} item = (${projectileItem}) stack.getItem();`,
        `${projectileClass} projectile = item.asProjectile(level, new ${file.use('net.minecraft.world.phys.Vec3')}(getX(), getEyeY() - 0.1, getZ()), stack, getDirection());`,
        'projectile.setOwner(this);',
      );
      break;
    }
  }
  body.push(
    'double dx = target.getX() - getX();',
    'double dz = target.getZ() - getZ();',
    `double dy = target.getY(1.0 / 3.0) - projectile.getY() + projectileDrop(Math.sqrt(dx * dx + dz * dz), ${speed}, projectile.getGravity());`,
    ranged.kind === 'item'
      ? `${projectileClass}.spawnProjectile(projectile, level, stack, p -> item.shoot(p, dx, dy, dz, ${speed}, ${inaccuracy}));`
      : `${projectileClass}.spawnProjectileUsingShoot(projectile, level, stack, dx, dy, dz, ${speed}, ${inaccuracy});`,
    `${builtIn}.SOUND_EVENT.getOptional(${identifierExpression(file, ranged.sound)}).ifPresent(sound ->`,
    '        playSound(sound, 1.0f, 1.0f / (getRandom().nextFloat() * 0.4f + 0.8f)));',
  );
  if (spec.model.shoot !== undefined) {
    body.push(`triggerAnim(${javaString(TRIGGERED_CONTROLLER)}, ${javaString(spec.model.shoot)});`);
  }
  if (ranged.onShoot !== undefined) {
    body.push(
      fireCall(
        ranged.onShoot,
        fireArgs(
          `target instanceof ${file.use('net.minecraft.world.entity.player.Player')} p ? p : null`,
          'target',
        ),
      ),
    );
  }
  return [
    '',
    `/** msm:ranged_attack: one shot of ${what}, aimed at a third of the target's height and raised by the projectile's fall; then the sound${spec.model.shoot === undefined ? '' : ', the shoot animation'}${ranged.onShoot === undefined ? '' : ' and on_shoot (other = the target)'}. */`,
    '@Override',
    `public void performRangedAttack(${livingEntity} target, float power) {`,
    ...indent(body),
    '}',
    '',
    '/** How far a projectile falls over {@code horizontal} blocks at {@code speed} blocks per tick: g * t * (t + 1) / 2 (drag left out). */',
    'private static double projectileDrop(double horizontal, double speed, double gravity) {',
    '    double ticks = horizontal / speed;',
    '    return gravity * ticks * (ticks + 1) / 2;',
    '}',
  ];
}

/** The static tables and synched data of `msm:variants` (ADR 0071 D4). */
/** Whether any variant has its own geometry, animations or scale (ADR 0142 D7). */
function variantModels(variants: Variants): {
  geometry: boolean;
  animations: boolean;
  scale: boolean;
} {
  return {
    geometry: variants.variants.some((v) => v.geometry !== undefined),
    animations: variants.variants.some((v) => v.animations !== undefined),
    scale: variants.variants.some((v) => v.scale !== 1),
  };
}

function variantFields(file: JavaFile, variants: Variants, name: string, modId: string): string[] {
  const accessor = file.use('net.minecraft.network.syncher.EntityDataAccessor');
  const synched = file.use('net.minecraft.network.syncher.SynchedEntityData');
  const serializers = file.use('net.minecraft.network.syncher.EntityDataSerializers');
  const identifier = file.use('net.minecraft.resources.Identifier');
  const lines = [
    '',
    '/** msm:variants, in definition order: ids (saved as Variant), textures and weights. */',
    `private static final String[] VARIANT_IDS = {${variants.variants.map((v) => javaString(v.id)).join(', ')}};`,
    `private static final ${identifier}[] VARIANT_TEXTURES = {`,
    ...variants.variants.map(
      (v, i) =>
        `    ${identifierExpression(file, v.texture)}${i === variants.variants.length - 1 ? '' : ','}`,
    ),
    '};',
    `private static final int[] VARIANT_WEIGHTS = {${variants.variants.map((v) => javaInt(v.weight)).join(', ')}};`,
  ];
  const own = variantModels(variants);
  const ids = (key: 'geometry' | 'animations', what: string): void => {
    lines.push(
      `/** Each variant's own ${what} (ADR 0142 D7), as msm:animated_model names it; null for the mob's. */`,
      `private static final ${identifier}[] VARIANT_${key.toUpperCase()} = {`,
      ...variants.variants.map((v, i) => {
        const value = v[key];
        return `    ${value === undefined ? 'null' : identifierExpression(file, value)}${i === variants.variants.length - 1 ? '' : ','}`;
      }),
      '};',
    );
  };
  if (own.geometry) ids('geometry', 'geometry');
  if (own.animations) ids('animations', 'animations');
  if (own.scale) {
    lines.push(
      "/** Each variant's size (ADR 0142 D7), a permanent modifier on minecraft:scale; 1 removes it. */",
      `private static final float[] VARIANT_SCALES = {${variants.variants.map((v) => javaFloat(v.scale)).join(', ')}};`,
      "/** The id of the minecraft:scale modifier a variant's scale sets (MobVariants.SCALE_MODIFIER). */",
      `private static final ${identifier} VARIANT_SCALE = ${identifierExpression(file, `${modId}:variant_scale`)};`,
    );
  }
  if (variants.biome) {
    lines.push(
      '/** Where each variant is picked: biome ids or #biome tags; none = the fallback pool. */',
      `private static final String[][] VARIANT_BIOMES = {${variants.variants
        .map((v) => `{${v.biomes.map(javaString).join(', ')}}`)
        .join(', ')}};`,
    );
  }
  lines.push(
    `private static final ${accessor}<Integer> DATA_VARIANT = ${synched}.defineId(${name}.class, ${serializers}.INT);`,
    '/** Set once a variant came from saved data, a parent or a pick, so a later finalizeSpawn keeps it. */',
    'private boolean variantChosen;',
  );
  return lines;
}

/** Whether the mob draws a bow (ADR 0142 D6): a `ranged_attack` goal shooting arrows, so `MobLauncherGoal` runs. */
export function aimsWithBow(spec: EntitySpec): boolean {
  return (
    spec.ranged?.kind === 'arrow' &&
    spec.goals.some((goal) => goal.optionalString('type') === 'ranged_attack')
  );
}

/**
 * The `HELD_ITEMS` field of a mob with `msm:held_items` (ADR 0142 D6), decoded at class load with the
 * copied closed Codec, and the copied `MobHeldItems` that equips them.
 */
function heldItemFields(context: GenerationContext, file: JavaFile, spec: EntitySpec): string[] {
  writeRuntimeStandIn(context);
  const components = file.use(copyClientComponents(context, () => noteParticleSpecs(context)));
  copyRuntime(context, 'registry/mob/MobHeldItems.java', {
    cuts: [
      {
        start:
          '    /** Gives {@code mob} its {@code msm:held_items}; nothing without the component. */\n',
        end: '        ClientComponents.HeldItems items = held.get();\n',
        to: `    /** Gives {@code body}, a mob of {@code owner}, its {@code msm:held_items}. */
    public static void equip(Mob body, Identifier owner, ClientComponents.HeldItems items, HolderLookup.Provider registries) {
`,
      },
    ],
    edits: [
      [`import ${RUNTIME_PACKAGE}.loader.EntityDefinition;\n`, ''],
      [`import ${RUNTIME_PACKAGE}.registry.MsmMob;\n`, ''],
      ['mob.definitionId()', 'owner', 'all'],
    ],
  });
  return [
    '',
    "/** msm:held_items (ADR 0142 D6), read with msm_runtime's closed Codec. */",
    `private static final ${components}.HeldItems HELD_ITEMS = ${decodeExpression(context, file, `${components}.HeldItems.CODEC`, spec.heldItems, `${spec.input.id}: components: msm:held_items`)};`,
  ];
}

/** The variant methods of `MobVariants` (ADR 0071 D4). */
function variantMembers(file: JavaFile, variants: Variants): string[] {
  const synched = file.use('net.minecraft.network.syncher.SynchedEntityData');
  const identifier = file.use('net.minecraft.resources.Identifier');
  const own = variantModels(variants);
  const attributeInstance = own.scale
    ? file.use('net.minecraft.world.entity.ai.attributes.AttributeInstance')
    : '';
  const attributeModifier = own.scale
    ? file.use('net.minecraft.world.entity.ai.attributes.AttributeModifier')
    : '';
  const attributes = own.scale
    ? file.use('net.minecraft.world.entity.ai.attributes.Attributes')
    : '';
  const valueOutput = file.use('net.minecraft.world.level.storage.ValueOutput');
  const valueInput = file.use('net.minecraft.world.level.storage.ValueInput');
  const predicate = file.use('java.util.function.Predicate');
  const randomSource = file.use('net.minecraft.util.RandomSource');
  const list = file.use('java.util.List');
  const arrayList = file.use('java.util.ArrayList');
  const members = [
    '',
    '@Override',
    `protected void defineSynchedData(${synched}.Builder builder) {`,
    '    super.defineSynchedData(builder);',
    '    builder.define(DATA_VARIANT, 0);',
    '}',
    '',
    '/** The variant index (synched; out of range reads as the first). */',
    'public int variant() {',
    '    int index = getEntityData().get(DATA_VARIANT);',
    '    return index < 0 || index >= VARIANT_IDS.length ? 0 : index;',
    '}',
    '',
    '/** The current variant id. */',
    'public String variantId() {',
    '    return VARIANT_IDS[variant()];',
    '}',
    '',
    '/** The texture drawn in place of msm:animated_model.texture. */',
    `public ${identifier} variantTexture() {`,
    '    return VARIANT_TEXTURES[variant()];',
    '}',
    '',
    ...(own.geometry
      ? [
          "/** The current variant's own geometry (ADR 0142 D7), or null for the mob's. */",
          `public ${identifier} variantGeometry() {`,
          '    return VARIANT_GEOMETRY[variant()];',
          '}',
          '',
        ]
      : []),
    ...(own.animations
      ? [
          "/** The current variant's own animations (ADR 0142 D7), or null for the mob's. */",
          `public ${identifier} variantAnimations() {`,
          '    return VARIANT_ANIMATIONS[variant()];',
          '}',
          '',
        ]
      : []),
    own.scale
      ? '/** Sets the variant by index (out of range: the first), with its size (ADR 0142 D7). */'
      : '/** Sets the variant by index (out of range: the first). */',
    'public void setVariant(int index) {',
    '    getEntityData().set(DATA_VARIANT, index < 0 || index >= VARIANT_IDS.length ? 0 : index);',
    '    variantChosen = true;',
    ...(own.scale ? ['    applyVariantScale(VARIANT_SCALES[variant()]);'] : []),
    '}',
    ...(own.scale
      ? [
          '',
          '/**',
          " * The variant's size as a permanent minecraft:scale modifier multiplying the attribute (a total multiplier of",
          ' * scale - 1); server side only, since vanilla syncs the attribute. Scale 1 removes the modifier.',
          ' */',
          'private void applyVariantScale(float scale) {',
          '    if (level().isClientSide()) {',
          '        return;',
          '    }',
          `    ${attributeInstance} attribute = getAttribute(${attributes}.SCALE);`,
          '    if (attribute == null) {',
          '        return;',
          '    }',
          '    if (scale == 1.0f) {',
          '        attribute.removeModifier(VARIANT_SCALE);',
          '    } else {',
          `        attribute.addOrReplacePermanentModifier(new ${attributeModifier}(VARIANT_SCALE, scale - 1.0,`,
          `                ${attributeModifier}.Operation.ADD_MULTIPLIED_TOTAL));`,
          '    }',
          '}',
        ]
      : []),
    '',
    '/** set_variant (ADR 0142 D12): the variant {@code id}, or one picked by weight over every variant when null. */',
    '@Override',
    'public boolean chooseVariant(String id) {',
    variants.biome
      ? '    int index = id == null ? pickVariant(null, getRandom()) : java.util.Arrays.asList(VARIANT_IDS).indexOf(id);'
      : '    int index = id == null ? pickVariant(getRandom()) : java.util.Arrays.asList(VARIANT_IDS).indexOf(id);',
    '    if (index < 0) {',
    '        return false;',
    '    }',
    '    setVariant(index);',
    '    return true;',
    '}',
    '',
    '/** Sets the variant by id; an unknown id selects the first. */',
    'public void setVariantById(String id) {',
    '    int index = 0;',
    '    for (int i = 0; i < VARIANT_IDS.length; i++) {',
    '        if (VARIANT_IDS[i].equals(id)) {',
    '            index = i;',
    '            break;',
    '        }',
    '    }',
    '    setVariant(index);',
    '}',
    '',
    '@Override',
    `protected void addAdditionalSaveData(${valueOutput} output) {`,
    '    super.addAdditionalSaveData(output);',
    '    output.putString("Variant", variantId());',
    '}',
    '',
    '/** A saved Variant wins (unknown: the first); without the key the mob keeps its index. */',
    '@Override',
    `protected void readAdditionalSaveData(${valueInput} input) {`,
    '    super.readAdditionalSaveData(input);',
    '    input.getString("Variant").ifPresent(this::setVariantById);',
    '}',
    '',
    variants.biome
      ? '/** A weighted pick among the variants whose biomes match; none: those without biomes; none of those: every variant. */'
      : '/** A weighted pick over every variant. */',
    variants.biome
      ? `private static int pickVariant(${predicate}<String> matches, ${randomSource} random) {`
      : `private static int pickVariant(${randomSource} random) {`,
    `    ${list}<Integer> pool = new ${arrayList}<>();`,
  ];
  if (variants.biome) {
    members.push(
      '    if (matches != null) {',
      '        for (int i = 0; i < VARIANT_IDS.length; i++) {',
      '            for (String entry : VARIANT_BIOMES[i]) {',
      '                if (matches.test(entry)) {',
      '                    pool.add(i);',
      '                    break;',
      '                }',
      '            }',
      '        }',
      '        if (pool.isEmpty()) {',
      '            for (int i = 0; i < VARIANT_IDS.length; i++) {',
      '                if (VARIANT_BIOMES[i].length == 0) {',
      '                    pool.add(i);',
      '                }',
      '            }',
      '        }',
      '    }',
    );
  }
  members.push(
    ...(variants.biome
      ? [
          '    if (pool.isEmpty()) {',
          '        for (int i = 0; i < VARIANT_IDS.length; i++) {',
          '            pool.add(i);',
          '        }',
          '    }',
        ]
      : ['    for (int i = 0; i < VARIANT_IDS.length; i++) {', '        pool.add(i);', '    }']),
    '    int total = 0;',
    '    for (int i : pool) {',
    '        total += VARIANT_WEIGHTS[i];',
    '    }',
    '    int roll = random.nextInt(total);',
    '    for (int i : pool) {',
    '        roll -= VARIANT_WEIGHTS[i];',
    '        if (roll < 0) {',
    '            return i;',
    '        }',
    '    }',
    '    return pool.getLast();',
    '}',
  );
  if (variants.biome) {
    const holder = file.use('net.minecraft.core.Holder');
    const biome = file.use('net.minecraft.world.level.biome.Biome');
    const tagKey = file.use('net.minecraft.tags.TagKey');
    const registries = file.use('net.minecraft.core.registries.Registries');
    members.push(
      '',
      '/** Matches a biomes entry (#biome tag or biome id) against one biome. */',
      `private static ${predicate}<String> biomeMatcher(${holder}<${biome}> biome) {`,
      '    return entry -> {',
      `        ${identifier} id = ${identifier}.tryParse(entry.startsWith("#") ? entry.substring(1) : entry);`,
      '        if (id == null) {',
      '            return false;',
      '        }',
      `        return entry.startsWith("#") ? biome.is(${tagKey}.create(${registries}.BIOME, id)) : biome.is(id);`,
      '    };',
      '}',
    );
  }
  return members;
}

/** The boss event of `MobBossBar` (ADR 0071 D5), the wither's rule. */
function bossBarMembers(file: JavaFile, bar: BossBar, shoulder: boolean): string[] {
  const bossEvent = file.use('net.minecraft.server.level.ServerBossEvent');
  const serverLevel = file.use('net.minecraft.server.level.ServerLevel');
  const serverPlayer = file.use('net.minecraft.server.level.ServerPlayer');
  const component = file.use('net.minecraft.network.chat.Component');
  const mth = file.use('net.minecraft.util.Mth');
  const bossEventBase = file.use('net.minecraft.world.BossEvent');
  const members = [
    '',
    '/** The boss event, named by the display name, progress health / max health; null on the client. */',
    `private ${bossEvent} bossEvent() {`,
    `    if (bossEvent == null && level() instanceof ${serverLevel}) {`,
    `        bossEvent = new ${bossEvent}(${mth}.createInsecureUUID(getRandom()), getDisplayName(),`,
    `                ${bossEventBase}.BossBarColor.${bar.colour}, ${bossEventBase}.BossBarOverlay.${bar.overlay});`,
    `        bossEvent.setDarkenScreen(${bar.darkenSky});`,
    `        bossEvent.setPlayBossMusic(${bar.music});`,
    `        bossEvent.setCreateWorldFog(${bar.fog});`,
    '        bossEvent.setProgress(bossProgress());',
    '    }',
    '    return bossEvent;',
    '}',
    '',
    'private float bossProgress() {',
    '    return Math.clamp(getHealth() / getMaxHealth(), 0.0f, 1.0f);',
    '}',
    '',
    '/** Whether the mob may show its bar: alive, not dying and not removed. */',
    'private boolean showsBossBar() {',
    '    return isAlive() && !isDeadOrDying() && !isRemoved();',
    '}',
    '',
    `private void tickBossBar(${serverLevel} level) {`,
    `    ${bossEvent} bar = bossEvent();`,
    '    if (bar == null) {',
    '        return;',
    '    }',
    `    ${component} name = getDisplayName();`,
    '    if (!name.equals(bar.getName())) {',
    '        bar.setName(name);',
    '    }',
    '    bar.setProgress(bossProgress());',
  ];
  if (bar.range !== undefined) {
    const arrayList = file.use('java.util.ArrayList');
    members.push(
      '    if ((level.getGameTime() + getId()) % 10 == 0) {',
      '        updateBossRange(level, bar);',
      '    }',
      '}',
      '',
      `/** range: the players of the level within ${bar.range} blocks, checked every 10 ticks. */`,
      `private void updateBossRange(${serverLevel} level, ${bossEvent} bar) {`,
      `    double max = (double) ${javaFloat(bar.range)} * ${javaFloat(bar.range)};`,
      `    for (${serverPlayer} player : new ${arrayList}<>(bar.getPlayers())) {`,
      '        if (player.isRemoved() || player.level() != level || player.distanceToSqr(this) > max) {',
      '            bar.removePlayer(player);',
      '        }',
      '    }',
      '    if (!showsBossBar()) {',
      '        return;',
      '    }',
      `    for (${serverPlayer} player : level.players()) {`,
      '        if (!player.isRemoved() && player.distanceToSqr(this) <= max) {',
      '            bar.addPlayer(player);',
      '        }',
      '    }',
      '}',
    );
  } else {
    members.push(
      '}',
      '',
      '/** Players tracking the boss see its bar. */',
      '@Override',
      `public void startSeenByPlayer(${serverPlayer} player) {`,
      '    super.startSeenByPlayer(player);',
      '    if (!showsBossBar()) {',
      '        return;',
      '    }',
      `    ${bossEvent} bar = bossEvent();`,
      '    if (bar != null) {',
      '        bar.setProgress(bossProgress());',
      '        bar.addPlayer(player);',
      '    }',
      '}',
      '',
      '@Override',
      `public void stopSeenByPlayer(${serverPlayer} player) {`,
      '    super.stopSeenByPlayer(player);',
      '    if (bossEvent != null) {',
      '        bossEvent.removePlayer(player);',
      '    }',
      '}',
    );
  }
  const removalReason = file.use('net.minecraft.world.entity.Entity', 'RemovalReason');
  members.push(
    '',
    '/** Killed, discarded, unloaded or changed dimension: nobody sees the bar any more. */',
    '@Override',
    `public void remove(${removalReason} reason) {`,
    '    super.remove(reason);',
    '    if (bossEvent != null) {',
    '        bossEvent.removeAllPlayers();',
    '    }',
    ...(shoulder ? ['    shoulder().remove(reason);'] : []),
    '}',
    '',
    '/** A boss never despawns. */',
    '@Override',
    'public boolean requiresCustomPersistence() {',
    '    return true;',
    '}',
  );
  return members;
}

/**
 * The animal callbacks of `MsmAnimal` and `MobBreeding` (ADR 0071 D2): without `msm:breedable`
 * no breeding food; with it the food, the breeding step of a right click, the baby's scale and
 * grow-up time and `on_breed`. A spawn egg used on an adult makes a baby of the same type either
 * way, which takes a parent's variant.
 */
function animalMembers(
  file: JavaFile,
  spec: EntitySpec,
  name: string,
  food: string | undefined,
  tamingFood: string | undefined,
): string[] {
  const itemStack = file.use('net.minecraft.world.item.ItemStack');
  const ageableMob = file.use('net.minecraft.world.entity.AgeableMob');
  const serverLevel = file.use('net.minecraft.server.level.ServerLevel');
  const reason = file.use('net.minecraft.world.entity.EntitySpawnReason');
  const { breedable, tameable } = spec;
  const offspring = [
    `${ageableMob} child = getType().create(level, ${reason}.BREEDING) instanceof ${ageableMob} made ? made : null;`,
  ];
  if (spec.variants !== undefined) {
    offspring.push(
      `if (child instanceof ${name} baby) {`,
      "    // A random parent's variant (partner is this mob for a spawn egg used on an adult).",
      `    ${name} parent = partner instanceof ${name} other && baby.getRandom().nextInt(2) == 1 ? other : this;`,
      '    baby.setVariant(parent.variant());',
      '}',
    );
  }
  if (tameable !== undefined) {
    offspring.push(
      "// A tamed parent's baby belongs to the same owner, tamed (Wolf.getBreedOffspring); no sitting, hearts or on_tame.",
      `if (child instanceof ${name} baby && isTame()) {`,
      '    baby.setOwnerReference(getOwnerReference());',
      '    baby.setTame(true, true);',
      ...(tameable.tamedHealth !== undefined ? ['    baby.applyTamedHealth();'] : []),
      '}',
    );
  }
  if (breedable !== undefined) offspring.push('lastOffspring = child;');
  offspring.push('return child;');
  if (breedable === undefined || food === undefined) {
    return [
      ...tamedHealthMember(file, spec),
      '',
      '/** No breeding food without msm:breedable. */',
      '@Override',
      `public boolean isFood(${itemStack} stack) {`,
      '    return false;',
      '}',
      '',
      '/** A new mob of the same type (a spawn egg used on an adult makes a baby). */',
      '@Override',
      `public ${ageableMob} getBreedOffspring(${serverLevel} level, ${ageableMob} partner) {`,
      ...indent(offspring),
      '}',
    ];
  }
  const interactionResult = file.use('net.minecraft.world.InteractionResult');
  const interactionHand = file.use('net.minecraft.world.InteractionHand');
  const player = file.use('net.minecraft.world.entity.player.Player');
  const serverPlayer = file.use('net.minecraft.server.level.ServerPlayer');
  const animal = file.use('net.minecraft.world.entity.animal.Animal');
  const members = [
    ...tamedHealthMember(file, spec),
    '',
    '/** The child getBreedOffspring made last, read back by spawnChildFromBreeding. */',
    `private ${ageableMob} lastOffspring;`,
    '',
    tameable === undefined
      ? '/** msm:breedable items. */'
      : "/** msm:breedable items, none while the mob is wild: an untamed pet does not breed (as wolves and cats), and vanilla's Animal.mobInteract cannot put it in love either. */",
    '@Override',
    `public boolean isFood(${itemStack} stack) {`,
    `    return ${food}.test(stack)${tameable === undefined ? '' : ' && isTame()'};`,
    '}',
    '',
    tameable === undefined
      ? "/** The breeding step of a right click: vanilla's feeding (love mode for a grown mob, growth for a baby), before msm:on_interact. Null passes on. */"
      : "/** The breeding step of a right click: vanilla's feeding (love mode for a grown mob, growth for a baby), before msm:on_interact. A wild mob gets no love mode: its taming food passes on to taming (a shared food tames), and its breeding food only grows a baby. Null passes on. */",
    `private ${interactionResult} breedingInteract(${player} player, ${interactionHand} hand) {`,
    `    ${itemStack} stack = player.getItemInHand(hand);`,
    `    if (!${food}.test(stack)) {`,
    '        return null;',
    '    }',
  ];
  if (tameable !== undefined) {
    members.push(
      '    boolean wild = !isTame();',
      `    if (wild && ${tamingFood}.test(stack)) {`,
      '        return null;',
      '    }',
    );
  }
  const wildAnd = tameable === undefined ? '' : '!wild && ';
  members.push(
    '    int age = getAge();',
    `    if (${wildAnd}player instanceof ${serverPlayer} && age == 0 && canFallInLove()) {`,
    '        stack.consume(1, player);',
    '        setInLove(player);',
    `        return ${interactionResult}.SUCCESS_SERVER;`,
    '    }',
    '    if (canAgeUp()) {',
    '        stack.consume(1, player);',
    `        ageUp(${ageableMob}.getSpeedUpSecondsWhenFeeding(-age), true);`,
    `        return ${interactionResult}.SUCCESS;`,
    '    }',
    `    return level().isClientSide()${tameable === undefined ? '' : ' && !wild'} ? ${interactionResult}.CONSUME : null;`,
    '}',
    '',
    '/** A new mob of the same type (also for a spawn egg used on an adult, where the partner is this mob). */',
    '@Override',
    `public ${ageableMob} getBreedOffspring(${serverLevel} level, ${ageableMob} partner) {`,
    ...indent(offspring),
    '}',
  );
  const after: string[] = [
    `${ageableMob} child = lastOffspring;`,
    'lastOffspring = null;',
    'if (child == null || child.isRemoved() || !child.isBaby()) {',
    '    return;',
    '}',
  ];
  if (breedable.growUpTicks !== VANILLA_GROW_UP_TICKS) {
    after.push(`child.setAge(${javaInt(-breedable.growUpTicks)});`);
  }
  if (breedable.onBreed !== undefined) {
    after.push(
      `if (child instanceof ${name} baby) {`,
      `    baby.${fireCall(breedable.onBreed, `level, baby.blockPosition(), baby.position(), cause, baby${spec.events.otherParameter ? ', cause' : ''}`)}`,
      '}',
    );
  }
  const what = [
    breedable.growUpTicks !== VANILLA_GROW_UP_TICKS ? 'the grow-up time' : undefined,
    breedable.onBreed !== undefined
      ? 'on_breed (self the baby, player the one who fed a parent)'
      : undefined,
  ].filter((part) => part !== undefined);
  members.push(
    '',
    `/** Vanilla's breeding (the baby, the cooldowns, hearts, experience), refused between two types${tameable === undefined ? '' : " and while either parent is wild (a wolf's and a cat's canMate)"}${what.length > 0 ? `; then ${what.join(' and ')}` : ''}. */`,
    '@Override',
    `public void spawnChildFromBreeding(${serverLevel} level, ${animal} partner) {`,
    tameable === undefined
      ? '    if (partner.getType() != getType()) {'
      : `    if (partner.getType() != getType() || !isTame() || !(partner instanceof ${name} other && other.isTame())) {`,
    '        resetLove();',
    '        partner.resetLove();',
    '        return;',
    '    }',
    ...(breedable.onBreed !== undefined
      ? [
          `    ${serverPlayer} cause = getLoveCause() != null ? getLoveCause() : partner.getLoveCause();`,
        ]
      : []),
    '    lastOffspring = null;',
    '    super.spawnChildFromBreeding(level, partner);',
    ...indent(after),
    '}',
    '',
    `/** baby_scale for a baby (also its hitbox). */`,
    '@Override',
    'public float getAgeScale() {',
    `    return isBaby() ? ${javaFloat(breedable.babyScale)} : super.getAgeScale();`,
    '}',
    '',
    '/** -grow_up_ticks, so spawn-egg and summoned babies grow up as bred ones do. */',
    '@Override',
    'protected int getBabyStartAge() {',
    `    return ${javaInt(-breedable.growUpTicks)};`,
    '}',
  );
  return members;
}

/** `tamed_health`, healed to full (`MobTaming.applyTamedHealth`): on taming and on a tamed parent's baby. */
function tamedHealthMember(file: JavaFile, spec: EntitySpec): string[] {
  const health = spec.tameable?.tamedHealth;
  if (health === undefined) return [];
  const attributeInstance = file.use('net.minecraft.world.entity.ai.attributes.AttributeInstance');
  const attributes = file.use('net.minecraft.world.entity.ai.attributes.Attributes');
  return [
    '',
    '/** tamed_health, healed to full. */',
    'private void applyTamedHealth() {',
    `    ${attributeInstance} max = getAttribute(${attributes}.MAX_HEALTH);`,
    '    if (max != null) {',
    `        max.setBaseValue(${javaFloat(health)});`,
    '    }',
    '    setHealth(getMaxHealth());',
    '}',
  ];
}

/** The taming members of `MobTaming` (ADR 0071 D1), a wolf's taming. */
function tamingMembers(
  file: JavaFile,
  spec: EntitySpec,
  tameable: Tameable,
  food: string,
  fireArgs: (player: string, other?: string) => string,
): string[] {
  const interactionResult = file.use('net.minecraft.world.InteractionResult');
  const interactionHand = file.use('net.minecraft.world.InteractionHand');
  const player = file.use('net.minecraft.world.entity.player.Player');
  const itemStack = file.use('net.minecraft.world.item.ItemStack');
  const serverLevel = file.use('net.minecraft.server.level.ServerLevel');
  const livingEntity = file.use('net.minecraft.world.entity.LivingEntity');
  const tamableAnimal = file.use('net.minecraft.world.entity.TamableAnimal');
  const rideable = spec.rideable !== undefined;
  const members = [
    '',
    tameable.sit
      ? `/** The taming step of a right click: the taming food on a wild mob, then the owner's empty main hand toggling sitting${rideable ? ' while sneaking (an empty hand mounts)' : ''}. Null passes on. */`
      : '/** The taming step of a right click: the taming food on a wild mob. Null passes on. */',
    `private ${interactionResult} tamingInteract(${player} player, ${interactionHand} hand) {`,
    `    ${itemStack} stack = player.getItemInHand(hand);`,
    '    if (!isTame()) {',
    `        if (!${food}.test(stack)) {`,
    '            return null;',
    '        }',
    `        if (!(level() instanceof ${serverLevel} level)) {`,
    `            return ${interactionResult}.SUCCESS;`,
    '        }',
    '        stack.consume(1, player);',
    `        if (getRandom().nextFloat() < ${javaFloat(tameable.chance)}) {`,
    '            tameWithFood(level, player);',
    '        } else {',
    '            level.broadcastEntityEvent(this, (byte) 6); // smoke',
    '        }',
    `        return ${interactionResult}.SUCCESS_SERVER;`,
    '    }',
  ];
  if (tameable.sit) {
    members.push(
      `    if (isOwnedBy(player) && hand == ${interactionHand}.MAIN_HAND && stack.isEmpty()${rideable ? ' && player.isSecondaryUseActive()' : ''}) {`,
      `        if (!(level() instanceof ${serverLevel})) {`,
      `            return ${interactionResult}.SUCCESS;`,
      '        }',
      '        setOrderedToSit(!isOrderedToSit());',
      '        setJumping(false);',
      '        getNavigation().stop();',
      '        setTarget(null);',
      `        return ${interactionResult}.SUCCESS_SERVER;`,
      '    }',
    );
  }
  members.push('    return null;', '}');
  const tame = ['tame(player);'];
  if (tameable.tamedHealth !== undefined) tame.push('applyTamedHealth();');
  tame.push('getNavigation().stop();', 'setTarget(null);');
  if (tameable.sit) tame.push('setOrderedToSit(true);');
  tame.push('level.broadcastEntityEvent(this, (byte) 7); // hearts');
  if (tameable.onTame !== undefined) tame.push(fireCall(tameable.onTame, fireArgs('player')));
  const tameDoc = [
    'the owner',
    tameable.tamedHealth !== undefined ? 'tamed_health (healed to full)' : undefined,
    tameable.sit ? 'sitting' : undefined,
    'hearts',
    tameable.onTame !== undefined ? 'on_tame' : undefined,
  ].filter((part) => part !== undefined);
  members.push(
    '',
    `/** A wolf's taming: ${tameDoc.join(', ')}. */`,
    `private void tameWithFood(${serverLevel} level, ${player} player) {`,
    ...indent(tame),
    '}',
    '',
    "/** Asked by the owner target goals: never the owner, another pet of the same owner, or a player the owner may not hurt (a wolf's rule). */",
    '@Override',
    `public boolean wantsToAttack(${livingEntity} target, ${livingEntity} owner) {`,
    '    if (!super.wantsToAttack(target, owner) || target == owner) {',
    '        return false;',
    '    }',
    `    if (target instanceof ${tamableAnimal} pet && pet.isTame() && pet.getOwner() == owner) {`,
    '        return false;',
    '    }',
    `    return !(target instanceof ${player} targetPlayer && owner instanceof ${player} ownerPlayer && !ownerPlayer.canHarmPlayer(targetPlayer));`,
    '}',
  );
  if (spec.movement.mode === 'fly') {
    members.push(
      '',
      '/** Mode fly: teleports to an owner in the air. */',
      '@Override',
      'protected boolean canFlyToOwner() {',
      '    return true;',
      '}',
    );
  }
  if (spec.bossBar === undefined) {
    members.push(
      '',
      '/** A tamed mob is kept. */',
      '@Override',
      'public boolean requiresCustomPersistence() {',
      '    return super.requiresCustomPersistence() || isTame();',
      '}',
    );
  }
  return members;
}

/** The riding members of `MobRiding` (ADR 0071 D3) and `PlayerRideableJumping`. */
function ridingMembers(
  file: JavaFile,
  spec: EntitySpec,
  rideable: Rideable,
  fireArgs: (player: string, other?: string) => string,
): string[] {
  const interactionResult = file.use('net.minecraft.world.InteractionResult');
  const interactionHand = file.use('net.minecraft.world.InteractionHand');
  const player = file.use('net.minecraft.world.entity.player.Player');
  const itemStack = file.use('net.minecraft.world.item.ItemStack');
  const serverLevel = file.use('net.minecraft.server.level.ServerLevel');
  const livingEntity = file.use('net.minecraft.world.entity.LivingEntity');
  const entity = file.use('net.minecraft.world.entity.Entity');
  const equipmentSlot = file.use('net.minecraft.world.entity.EquipmentSlot');
  const entityDimensions = file.use('net.minecraft.world.entity.EntityDimensions');
  const vec3 = file.use('net.minecraft.world.phys.Vec3');
  const mth = file.use('net.minecraft.util.Mth');
  const attributes = file.use('net.minecraft.world.entity.ai.attributes.Attributes');
  const { mode } = spec.movement;
  const animal = spec.base === 'animal';
  const { dash } = rideable;
  const canJump =
    (rideable.jump > 0 || dash !== undefined) && (mode === 'walk' || mode === 'amphibious');
  // ADR 0109 D4: with a dash the bar charges the dash instead of the jump (MobRiding.onPlayerJump).
  const dashes = canJump && dash !== undefined;
  const steerable = rideable.saddle ? 'isSaddled()' : undefined;
  const members: string[] = [];
  if (dashes) {
    members.push(
      '',
      `/** dash: the forward speed at a full bar and power 1, and the lift, in blocks a tick (MobRiding.DASH_SPEED, DASH_LIFT). */`,
      `private static final double DASH_SPEED = ${javaFloat(DASH_SPEED)};`,
      `private static final double DASH_LIFT = ${javaFloat(DASH_LIFT)};`,
      '',
      "/** The bar's scale for a dash, from onPlayerJump on the rider's client, used by tickRidden on the ground. */",
      'private float pendingDash;',
      '/** Ticks until the next dash, on both sides. */',
      'private int dashCooldown;',
    );
  } else if (canJump) {
    members.push(
      '',
      "/** The jump bar's scale, from onPlayerJump on the rider's client, used by tickRidden on the ground. */",
      'private float pendingJump;',
    );
  }
  if (rideable.ownerOnly) {
    members.push(
      '',
      animal
        ? '/** controlled_by owner: only the owner of the tamed mob (no owner, nobody). */'
        : '/** controlled_by owner without base animal: there is never an owner, so nobody steers (as msm_runtime). */',
      `private boolean allowedToSteer(${player} player) {`,
      `    return ${animal ? 'isTame() && isOwnedBy(player)' : 'false'};`,
      '}',
    );
  }
  // Mounting.
  const interact = [
    '    if (player.isSecondaryUseActive()) {',
    '        return null;',
    '    }',
    `    ${itemStack} stack = player.getItemInHand(hand);`,
    '    if (!stack.isEmpty()) {',
  ];
  if (rideable.saddle) {
    interact.push(
      `        boolean saddle = !isSaddled() && isEquippableInSlot(stack, ${equipmentSlot}.SADDLE);`,
      `        return saddle ? ${interactionResult}.PASS : null;`,
    );
  } else {
    interact.push('        return null;');
  }
  interact.push(
    '    }',
    `    if (isBaby() || hasPassenger(player) || getPassengers().size() >= ${javaInt(rideable.passengers)}) {`,
    '        return null;',
    '    }',
  );
  if (rideable.ownerOnly) {
    interact.push(
      '    if (getPassengers().isEmpty() && !allowedToSteer(player)) {',
      '        return null;',
      '    }',
    );
  }
  if (rideable.onMount === undefined) {
    interact.push(
      `    if (level() instanceof ${serverLevel} && !player.startRiding(this)) {`,
      '        return null;',
      '    }',
    );
  } else {
    interact.push(
      `    if (level() instanceof ${serverLevel} level) {`,
      '        if (!player.startRiding(this)) {',
      '            return null;',
      '        }',
      `        ${fireCall(rideable.onMount, fireArgs('player'))}`,
      '    }',
    );
  }
  interact.push(`    return ${interactionResult}.SUCCESS;`, '}');
  members.push(
    '',
    `/** The mounting step of a right click: an empty hand mounts (sneaking passes, as vanilla dismounts)${rideable.saddle ? "; a saddle the mob can take passes to vanilla's item use, which equips it" : ''}${rideable.ownerOnly ? "; the first seat is the owner's" : ''}; a full mob or a baby passes on${rideable.onMount === undefined ? '' : '; on_mount fires once per mount by right click (not for /ride)'}. Null passes on. */`,
    `private ${interactionResult} ridingInteract(${player} player, ${interactionHand} hand) {`,
    ...interact,
  );
  // Who steers.
  const conditions = [steerable, rideable.ownerOnly ? 'allowedToSteer(player)' : undefined].filter(
    (part) => part !== undefined,
  );
  members.push(
    '',
    `/** The first passenger steers when it is a player${rideable.saddle ? ' and the mob is saddled' : ''}${rideable.ownerOnly ? ' and it is the owner' : ''}; another player passenger only sits. */`,
    '@Override',
    `public ${livingEntity} getControllingPassenger() {`,
    `    if (getFirstPassenger() instanceof ${player} player) {`,
    conditions.length === 0
      ? '        return player;'
      : `        return ${conditions.join(' && ')} ? player : null;`,
    '    }',
    '    return super.getControllingPassenger();',
    '}',
    '',
    `/** passengers: ${rideable.passengers} seat${rideable.passengers === 1 ? '' : 's'}. */`,
    '@Override',
    `protected boolean canAddPassenger(${entity} passenger) {`,
    `    return getPassengers().size() < ${javaInt(rideable.passengers)};`,
    '}',
    '',
    rideable.saddle
      ? "/** The saddle slot exists on a grown, living mount (the pig's rule): vanilla's saddle equips it, shears take it off, it drops on death. */"
      : '/** saddle false: no saddle slot. */',
    '@Override',
    `public boolean canUseSlot(${equipmentSlot} slot) {`,
    `    if (slot != ${equipmentSlot}.SADDLE) {`,
    '        return super.canUseSlot(slot);',
    '    }',
    `    return ${rideable.saddle ? 'isAlive() && !isBaby()' : 'false'};`,
    '}',
  );
  // Seats.
  const offset = rideable.riderOffset;
  members.push(
    '',
    `/** Seat i at ${offset === undefined ? 'the top of the hitbox' : 'rider_offset (blocks from the feet, times the scale)'}, each further seat ${SEAT_SPACING} blocks behind the one before; turned with the mob. */`,
    '@Override',
    `protected ${vec3} getPassengerAttachmentPoint(${entity} passenger, ${entityDimensions} dimensions, float scale) {`,
    '    int index = Math.max(0, getPassengers().indexOf(passenger));',
    offset === undefined
      ? `    ${vec3} seat = new ${vec3}(0, dimensions.height(), 0);`
      : `    ${vec3} seat = new ${vec3}(${javaFloat(offset[0])} * scale, ${javaFloat(offset[1])} * scale, ${javaFloat(offset[2])} * scale);`,
    '    if (index > 0) {',
    `        seat = seat.add(0, 0, -${SEAT_SPACING} * index * scale);`,
    '    }',
    `    return seat.yRot(-getYRot() * ${mth}.DEG_TO_RAD);`,
    '}',
  );
  // Steering.
  const ridden = [
    'super.tickRidden(rider, input);',
    'setYRot(rider.getYRot() % 360.0f);',
    'setXRot((rider.getXRot() * 0.5f) % 360.0f);',
    'yRotO = getYRot();',
    'yBodyRot = getYRot();',
    'yHeadRot = getYRot();',
  ];
  if (dashes) {
    ridden.push(
      'if (isLocalInstanceAuthoritative() && onGround()) {',
      '    if (pendingDash > 0) {',
      '        dash(pendingDash);',
      '    }',
      '    pendingDash = 0;',
      '}',
    );
  } else if (canJump) {
    ridden.push(
      'if (isLocalInstanceAuthoritative() && onGround()) {',
      '    if (pendingJump > 0) {',
      '        rideJump(pendingJump, input);',
      '    }',
      '    pendingJump = 0;',
      '}',
    );
  }
  members.push(
    '',
    `/** The mob faces the rider's view (half the pitch, as horses)${dashes ? ', then a pending dash on the ground' : canJump ? ', then a pending jump on the ground' : ''}. */`,
    '@Override',
    `protected void tickRidden(${player} rider, ${vec3} input) {`,
    ...indent(ridden),
    '}',
  );
  if (dashes) {
    members.push(
      '',
      "/** The dash at the bar's scale (0 to 1): forward along the mob's facing and a little up, then the cooldown (where the mob is moved). */",
      'public void dash(float scale) {',
      `    ${vec3} look = ${vec3}.directionFromRotation(0, getYRot());`,
      `    double power = DASH_SPEED * ${javaFloat(dash.power)} * scale;`,
      '    setDeltaMovement(getDeltaMovement().add(look.x * power, DASH_LIFT * scale, look.z * power));',
      '    needsSync = true;',
      `    dashCooldown = ${javaInt(dash.cooldownTicks)};`,
      '}',
    );
  } else if (canJump) {
    members.push(
      '',
      "/** The horse's jump: jump_strength times the bar's scale and the block's jump factor, plus jump boost. */",
      `private void rideJump(float scale, ${vec3} input) {`,
      `    double power = getAttributeValue(${attributes}.JUMP_STRENGTH) * scale * getBlockJumpFactor() + getJumpBoostPower();`,
      `    ${vec3} motion = getDeltaMovement();`,
      '    setDeltaMovement(motion.x, power, motion.z);',
      '    needsSync = true;',
      '    if (input.z > 0) {',
      `        float sin = ${mth}.sin(getYRot() * ${mth}.DEG_TO_RAD);`,
      `        float cos = ${mth}.cos(getYRot() * ${mth}.DEG_TO_RAD);`,
      '        setDeltaMovement(getDeltaMovement().add(-0.4f * sin * scale, 0, 0.4f * cos * scale));',
      '    }',
      '}',
    );
  }
  const horse = [
    'float strafe = rider.xxa * 0.5f;',
    'float forward = rider.zza <= 0 ? rider.zza * 0.25f : rider.zza;',
    `return new ${vec3}(strafe, 0, forward);`,
  ];
  const view = (rise: boolean): string[] => [
    'float forward = 0;',
    'float up = 0;',
    'if (rider.zza != 0) {',
    `    float factor = rider.zza < 0 ? -0.5f : 1.0f;`,
    `    forward = ${mth}.cos(rider.getXRot() * ${mth}.DEG_TO_RAD) * factor;`,
    `    up = -${mth}.sin(rider.getXRot() * ${mth}.DEG_TO_RAD) * factor;`,
    '}',
    ...(rise ? ['if (rider.isJumping()) {', '    up += 0.5f;', '}'] : []),
    `return new ${vec3}(rider.xxa, up, forward);`,
  ];
  let input: string[];
  let inputDoc: string;
  switch (mode) {
    case 'fly':
      input = view(true);
      inputDoc =
        "Mode fly: the happy ghast's input, along the rider's view (backwards at half), rising while jump is held";
      break;
    case 'swim':
      input = view(false);
      inputDoc = "Mode swim: along the rider's view (backwards at half)";
      break;
    case 'amphibious':
      input = ['if (isInWater()) {', ...indent(view(false)), '}', ...horse];
      inputDoc =
        "Mode amphibious: along the rider's view in water (backwards at half), else the horse's input (strafe at half, backwards at a quarter)";
      break;
    default:
      input = horse;
      inputDoc = "The horse's input: strafe at half, backwards at a quarter";
  }
  members.push(
    '',
    `/** ${inputDoc}. */`,
    '@Override',
    `protected ${vec3} getRiddenInput(${player} rider, ${vec3} input) {`,
    ...indent(input),
    '}',
    '',
    '/** The movement_speed attribute times speed. */',
    '@Override',
    `protected float getRiddenSpeed(${player} rider) {`,
    `    return (float) (getAttributeValue(${attributes}.MOVEMENT_SPEED) * ${javaFloat(rideable.speed)});`,
    '}',
  );
  // Jump bar.
  if (dashes) {
    members.push(
      '',
      "/** On the rider's client: the bar's charge to a scale through vanilla's default curve, for the dash. */",
      '@Override',
      'public void onPlayerJump(int strength) {',
      '    if (!canJump()) {',
      '        return;',
      '    }',
      '    pendingDash = getPlayerJumpPendingScale(Math.max(0, strength));',
      '}',
      '',
      `/** A jump bar while ${steerable === undefined ? 'ridden (no saddle needed)' : 'saddled'} and the dash cooldown is over. */`,
      '@Override',
      'public boolean canJump() {',
      `    return ${steerable === undefined ? '' : `${steerable} && `}dashCooldown == 0;`,
      '}',
      '',
      '/** On the server when the rider releases the bar: the dash starts its cooldown here too, so both sides agree. */',
      '@Override',
      'public void handleStartJump(int strength) {',
      `    dashCooldown = ${javaInt(dash.cooldownTicks)};`,
      '}',
      '',
      "/** Vanilla's jump bar shows the dash cooldown. */",
      '@Override',
      'public int getJumpCooldown() {',
      '    return dashCooldown;',
      '}',
      '',
      '@Override',
      'public void handleStopJump() {}',
    );
  } else if (canJump) {
    members.push(
      '',
      "/** On the rider's client: the bar's charge to a scale through vanilla's default curve. */",
      '@Override',
      'public void onPlayerJump(int strength) {',
      '    if (!canJump()) {',
      '        return;',
      '    }',
      '    pendingJump = getPlayerJumpPendingScale(Math.max(0, strength));',
      '}',
      '',
      `/** A jump bar while ${steerable === undefined ? 'ridden (no saddle needed)' : 'saddled'}. */`,
      '@Override',
      'public boolean canJump() {',
      `    return ${steerable ?? 'true'};`,
      '}',
    );
  } else {
    members.push(
      '',
      mode === 'fly' || mode === 'swim'
        ? `/** Mode ${mode} rises with the jump key instead: no jump bar. */`
        : '/** jump 0: no jump bar. */',
      '@Override',
      'public void onPlayerJump(int strength) {}',
      '',
      '@Override',
      'public boolean canJump() {',
      '    return false;',
      '}',
    );
  }
  if (!dashes) {
    members.push(
      '',
      "/** On the server when the rider releases the bar; the jump itself comes with the rider's movement. */",
      '@Override',
      'public void handleStartJump(int strength) {}',
      '',
      '@Override',
      'public void handleStopJump() {}',
    );
  }
  if (rideable.saddleBone !== undefined) {
    members.push(
      '',
      `/** saddle_bone: the model bone hidden while the saddle slot is empty${rideable.saddle ? '' : ' (saddle false: always)'}; read by the GeckoLib model. */`,
      'public String hiddenBone() {',
      `    return isSaddled() ? null : ${javaString(rideable.saddleBone)};`,
      '}',
    );
  }
  return members;
}

/**
 * The mob sound overrides of `MsmEntity` (ADR 0057 D6): each configured id when it names a
 * registered sound event, else vanilla's sound; a configured step sound replaces the block's at
 * volume 0.15; `ambient_interval_ticks` replaces vanilla's interval.
 */
function soundMembers(file: JavaFile, sounds: Sounds): string[] {
  const soundEvent = file.use('net.minecraft.sounds.SoundEvent');
  const members: string[] = [];
  const configured = (id: string, signature: string, superCall: string, doc: string): string[] => [
    '',
    doc,
    '@Override',
    `${signature} {`,
    `    ${soundEvent} sound = sound(${javaString(id)});`,
    `    return sound != null ? sound : ${superCall};`,
    '}',
  ];
  if (sounds.ambient !== undefined) {
    members.push(
      ...configured(
        sounds.ambient,
        `protected ${soundEvent} getAmbientSound()`,
        'super.getAmbientSound()',
        '/** sounds.ambient, when registered; else the vanilla sound. */',
      ),
    );
  }
  if (sounds.ambientIntervalTicks !== undefined) {
    members.push(
      '',
      '/** sounds.ambient_interval_ticks. */',
      '@Override',
      'public int getAmbientSoundInterval() {',
      `    return ${javaInt(sounds.ambientIntervalTicks)};`,
      '}',
    );
  }
  if (sounds.hurt !== undefined) {
    const damageSource = file.use('net.minecraft.world.damagesource.DamageSource');
    members.push(
      ...configured(
        sounds.hurt,
        `protected ${soundEvent} getHurtSound(${damageSource} source)`,
        'super.getHurtSound(source)',
        '/** sounds.hurt, when registered; else the vanilla sound. */',
      ),
    );
  }
  if (sounds.death !== undefined) {
    members.push(
      ...configured(
        sounds.death,
        `protected ${soundEvent} getDeathSound()`,
        'super.getDeathSound()',
        '/** sounds.death, when registered; else the vanilla sound. */',
      ),
    );
  }
  if (sounds.step !== undefined) {
    const blockPos = file.use('net.minecraft.core.BlockPos');
    const blockState = file.use('net.minecraft.world.level.block.state.BlockState');
    members.push(
      '',
      "/** sounds.step, when registered, at the volume most vanilla mobs use (0.15); else the block's step sound. */",
      '@Override',
      `protected void playStepSound(${blockPos} pos, ${blockState} state) {`,
      `    ${soundEvent} sound = sound(${javaString(sounds.step)});`,
      '    if (sound != null) {',
      '        playSound(sound, 0.15f, 1.0f);',
      '    } else {',
      '        super.playStepSound(pos, state);',
      '    }',
      '}',
    );
  }
  if (soundIds(sounds).length > 0) {
    const builtIn = file.use('net.minecraft.core.registries.BuiltInRegistries');
    const identifier = file.use('net.minecraft.resources.Identifier');
    members.push(
      '',
      '/** The registered sound event {@code id}, or null (the vanilla sound then stays). */',
      `private static ${soundEvent} sound(String id) {`,
      `    return ${builtIn}.SOUND_EVENT.getOptional(${identifier}.parse(id)).orElse(null);`,
      '}',
    );
  }
  return members;
}

/**
 * The fields of batch 2's mob parts (ADR 0109; B537b): the synched roosting and playing dead flags
 * and the lazily made `MobHabits` (goals are registered inside the `Mob` constructor, before field
 * initialisers run, so the field has none), the `phase` charge flag and the fish bucket flag.
 */
function batch2Fields(
  context: GenerationContext,
  file: JavaFile,
  spec: EntitySpec,
  name: string,
): string[] {
  const out: string[] = [];
  if (spec.habits !== undefined) {
    const accessor = file.use('net.minecraft.network.syncher.EntityDataAccessor');
    const synched = file.use('net.minecraft.network.syncher.SynchedEntityData');
    const serializers = file.use('net.minecraft.network.syncher.EntityDataSerializers');
    context.mobShared.add('MobHabits');
    context.mobShared.add('HabitGoal');
    out.push(
      '',
      '/** Synched habit flags (ADR 0109 D3, D4): hanging under a block, and playing dead. */',
      `private static final ${accessor}<Boolean> DATA_ROOSTING = ${synched}.defineId(${name}.class, ${serializers}.BOOLEAN);`,
      `private static final ${accessor}<Boolean> DATA_PLAYING_DEAD = ${synched}.defineId(${name}.class, ${serializers}.BOOLEAN);`,
      '/** Made on first use: registerGoals runs in the Mob constructor, before this class sets its fields. */',
      'private MobHabits habits;',
    );
  }
  if (spec.movement.mode === 'phase') {
    out.push(
      '',
      '/** phase: set by its charge goal while it charges. */',
      'private boolean charging;',
    );
  }
  if (spec.storage !== undefined) {
    const { rows, needsChest, openSound, closeSound } = spec.storage;
    context.mobShared.add('MobStorage');
    const optional = file.use('java.util.Optional');
    const sound = (id: string | undefined) =>
      id === undefined
        ? `${optional}.empty()`
        : `${optional}.of(${identifierExpression(file, id)})`;
    out.push(
      '',
      '/** msm:storage (ADR 0098 D5): the store, its contents saved with the mob. */',
      `private static final MobStorage.Storage STORAGE = new MobStorage.Storage(${javaInt(rows)}, ${needsChest}, ${sound(openSound)}, ${sound(closeSound)});`,
      `private final MobStorage mobStorage = new MobStorage(this, ${spec.tameable !== undefined}, STORAGE);`,
    );
  }
  if (spec.bucketable !== undefined) {
    out.push(
      '',
      "/** msm:bucketable: whether the mob came from a bucket (it then stays, as vanilla's fish). */",
      'private boolean fromBucket;',
    );
  }
  if (spec.trader !== undefined) out.push(...traderFields(context, file, spec, spec.trader));
  if (spec.shoulder !== undefined) {
    const accessor = file.use('net.minecraft.network.syncher.EntityDataAccessor');
    const synched = file.use('net.minecraft.network.syncher.SynchedEntityData');
    const serializers = file.use('net.minecraft.network.syncher.EntityDataSerializers');
    context.mobShared.add('MobShoulder');
    context.mobShared.add('PerchOnOwnerGoal');
    out.push(
      '',
      "/** msm:shoulder_riding (ADR 0098 D4, ADR 0109 D2): the pet sits on its owner's shoulder, and on which (true for the left). */",
      `private static final ${accessor}<Boolean> DATA_PERCHED = ${synched}.defineId(${name}.class, ${serializers}.BOOLEAN);`,
      `private static final ${accessor}<Boolean> DATA_PERCH_LEFT = ${synched}.defineId(${name}.class, ${serializers}.BOOLEAN);`,
      '/** Made on first use: registerGoals runs in the Mob constructor, before this class sets its fields. */',
      'private MobShoulder shoulder;',
    );
  }
  return out;
}

/**
 * The trader's fields (ADR 0098 D1, ADR 0107 D1 to D3): `msm:trader` as the shared `Trader`
 * record and the `MobTrader` behind the `Merchant` methods, with the base, the work site goal's
 * priority (after the fighting goals) and the `on_trade` event method.
 */
function traderFields(
  context: GenerationContext,
  file: JavaFile,
  spec: EntitySpec,
  trader: TraderSpec,
): string[] {
  context.mobShared.add('Trader');
  context.mobShared.add('MobTrader');
  context.mobShared.add('TraderReputation');
  context.mobShared.add('RestockAtWorkSiteGoal');
  const list = file.use('java.util.List');
  const optional = file.use('java.util.Optional');
  const opt = (value: string | undefined): string =>
    value === undefined ? `${optional}.empty()` : `${optional}.of(${value})`;
  const levels = trader.tradeSets.map(
    (level, i) =>
      `        new Trader.TradeLevel(${identifierExpression(file, level.tradeSet)}, ${opt(level.xpToNext === undefined ? undefined : javaInt(level.xpToNext))})${i === trader.tradeSets.length - 1 ? '),' : ','}`,
  );
  const r = trader.reputation;
  const reputation =
    r === undefined
      ? `${optional}.empty()`
      : `${optional}.of(new Trader.Reputation(${javaInt(r.hurt)}, ${javaInt(r.trade)}, ${opt(r.giftItem === undefined ? undefined : javaString(r.giftItem))}, ${javaInt(r.gift)}, ${javaInt(r.decayPerDay)}, ${opt(r.priceStep === undefined ? undefined : javaInt(r.priceStep))}))`;
  return [
    '',
    '/** msm:trader (ADR 0098 D1, ADR 0107 D1 to D3): the levels, restocking, reputation, demand and work site. */',
    `private static final Trader TRADER = new Trader(${list}.of(`,
    ...levels,
    `        ${trader.levels}, Trader.Restock.${trader.restock}, ${opt(trader.tradeSound === undefined ? undefined : identifierExpression(file, trader.tradeSound))},`,
    `        ${reputation},`,
    `        ${trader.demand}, ${opt(trader.workSite === undefined ? undefined : javaString(trader.workSite))});`,
    `private final MobTrader mobTrader = new MobTrader(this, ${spec.base === 'monster'}, ${javaInt(afterFighting(spec))}, TRADER, ${trader.onTrade === undefined ? 'null' : 'this::tradeEvent'});`,
  ];
}

/** The `MobHabits` record argument of one habit, or `null` without it. */
function habitArgument(record: string, args: readonly string[] | undefined): string {
  return args === undefined ? 'null' : `new HabitGoal.${record}(${args.join(', ')})`;
}

/**
 * The members of batch 2's mob parts (ADR 0109; B537b), as the runtime's `MobHabits`, `MobMovement`
 * (`phase`), `MobBuckets` and the tick of `MobDriver`: the habits' accessor and hooks, the charge
 * flag and the phasing tick, the dash cooldown, and the fish bucket's `Bucketable` methods and
 * right click step.
 */
function batch2Members(
  context: GenerationContext,
  file: JavaFile,
  spec: EntitySpec,
  field: string,
): string[] {
  const out: string[] = [];
  const habits = spec.habits;
  if (habits !== undefined) {
    const { roost, playDead, collect, dig, barter } = habits;
    const list = (values: readonly string[]) =>
      `${file.use('java.util.List')}.of(${values.map(javaString).join(', ')})`;
    const args = [
      'this',
      javaString(spec.input.id),
      'DATA_ROOSTING',
      'DATA_PLAYING_DEAD',
      String(fliesIn(spec.movement.mode)),
      habitArgument(
        'Roost',
        roost && [String(roost.daylight), String(roost.whenIdle), javaInt(roost.range)],
      ),
      habitArgument(
        'PlayDead',
        playDead && [
          javaFloat(playDead.belowHealth),
          javaInt(playDead.ticks),
          String(playDead.regenerates),
        ],
      ),
      habitArgument(
        'CollectItems',
        collect && [javaFloat(collect.speed), javaFloat(collect.range), String(collect.noteBlocks)],
      ),
      habitArgument(
        'DigItems',
        dig && [
          list(dig.digBlocks),
          identifierExpression(file, dig.lootTable),
          javaInt(dig.intervalTicks),
          javaFloat(dig.speed),
        ],
      ),
      habitArgument(
        'Barter',
        barter && [
          javaString(barter.item),
          identifierExpression(file, barter.lootTable),
          javaInt(barter.ticks),
          String(barter.fromGround),
        ],
      ),
    ];
    const interactionResult = file.use('net.minecraft.world.InteractionResult');
    const interactionHand = file.use('net.minecraft.world.InteractionHand');
    const player = file.use('net.minecraft.world.entity.player.Player');
    out.push(
      '',
      '/** The habits of ADR 0109 D4 (the first goal of each), made on first use. */',
      'public MobHabits habits() {',
      '    if (habits == null) {',
      `        habits = new MobHabits(${args.slice(0, 5).join(', ')},`,
      ...args.slice(5).map((arg, i) => `                ${arg}${i === 4 ? ');' : ','}`),
      '    }',
      '    return habits;',
      '}',
    );
    if (collect !== undefined || barter !== undefined) {
      out.push(
        '',
        "/** The habits' step of a right click: giving a collector its item or taking it back, handing a barterer its item. Null passes on. */",
        `private ${interactionResult} habitsInteract(${player} player, ${interactionHand} hand) {`,
        '    return habits().mobInteract(player, hand);',
        '}',
      );
    }
    if (playDead !== undefined) {
      out.push(
        '',
        "/** play_dead: a mob playing dead is not seen as an enemy, as an axolotl's. */",
        '@Override',
        'public boolean canBeSeenAsEnemy() {',
        '    return habits().canBeSeenAsEnemy(super.canBeSeenAsEnemy());',
        '}',
      );
    }
    if (collect?.noteBlocks === true) {
      const biConsumer = file.use('java.util.function.BiConsumer');
      const listener = file.use('net.minecraft.world.level.gameevent.DynamicGameEventListener');
      const serverLevel = file.use('net.minecraft.server.level.ServerLevel');
      out.push(
        '',
        '/** collect_items with note_blocks: the collector hears note blocks within 16 blocks. */',
        '@Override',
        `public void updateDynamicGameEventListener(${biConsumer}<${listener}<?>, ${serverLevel}> consumer) {`,
        '    super.updateDynamicGameEventListener(consumer);',
        '    habits().updateDynamicGameEventListener(consumer);',
        '}',
      );
    }
  }
  if (spec.storage !== undefined) {
    const interactionResult = file.use('net.minecraft.world.InteractionResult');
    const interactionHand = file.use('net.minecraft.world.InteractionHand');
    const player = file.use('net.minecraft.world.entity.player.Player');
    out.push(
      '',
      '/** The first step of a right click: a chest adds the store (needs_chest), a sneaking use opens it. Null passes on. */',
      `private ${interactionResult} storageInteract(${player} player, ${interactionHand} hand) {`,
      '    return mobStorage.mobInteract(player, hand);',
      '}',
      '',
      '/** The rider pressing the inventory key opens the store. */',
      '@Override',
      `public void openCustomInventoryScreen(${player} player) {`,
      '    mobStorage.openCustomInventoryScreen(player);',
      '}',
    );
  }
  const phase = spec.movement.mode === 'phase';
  if (phase) {
    context.mobShared.add('PhaseChargeGoal');
    out.push(
      '',
      '/** phase: the charge goal starts and ends a charge. */',
      '@Override',
      'public void setCharging(boolean charging) {',
      '    this.charging = charging;',
      '}',
      '',
      '/** Whether the mob passes through blocks this tick: charging, or still inside the block it charged into. */',
      'public boolean phasing() {',
      '    return charging || !level().noCollision(this, getBoundingBox());',
      '}',
    );
  }
  if (spec.movement.mode === 'hover') context.mobShared.add('HoverMoveControl');
  const dashes =
    spec.rideable?.dash !== undefined &&
    (spec.movement.mode === 'walk' || spec.movement.mode === 'amphibious');
  const roosts = habits?.roost !== undefined;
  const perches = spec.shoulder !== undefined;
  if (phase || dashes || roosts || perches) {
    const lines: string[] = [];
    if (phase) {
      lines.push(
        '// A phasing mob runs vanilla tick without physics (ADR 0109 D3 as amended: vex-like).',
        'if (noPhysics || !phasing()) {',
        '    super.tick();',
        '} else {',
        '    noPhysics = true;',
        '    try {',
        '        super.tick();',
        '    } finally {',
        '        noPhysics = false;',
        '    }',
        '}',
      );
    } else {
      lines.push('super.tick();');
    }
    if (perches) lines.push('shoulder().tick();');
    if (dashes) lines.push('if (dashCooldown > 0) {', '    dashCooldown--;', '}');
    if (roosts) lines.push('habits().tick();');
    out.push(
      '',
      `/** Vanilla's tick${phase ? ' (without physics while phasing)' : ''}${perches ? ', then a perched pet keeps to its shoulder' : ''}${dashes ? ', then the dash cooldown runs down' : ''}${roosts ? ', then a roosting mob stays where it hangs' : ''}; on both sides. */`,
      '@Override',
      'public void tick() {',
      ...indent(lines),
      '}',
    );
  }
  if (spec.trader !== undefined) out.push(...traderMembers(file, spec));
  if (spec.shoulder !== undefined) out.push(...shoulderMembers(file, spec));
  const bucket = spec.bucketable;
  if (bucket !== undefined) {
    const itemStack = file.use('net.minecraft.world.item.ItemStack');
    const bucketable = file.use('net.minecraft.world.entity.Bucketable');
    const compoundTag = file.use('net.minecraft.nbt.CompoundTag');
    const soundEvent = file.use('net.minecraft.sounds.SoundEvent');
    const soundEvents = file.use('net.minecraft.sounds.SoundEvents');
    const interactionResult = file.use('net.minecraft.world.InteractionResult');
    const interactionHand = file.use('net.minecraft.world.InteractionHand');
    const player = file.use('net.minecraft.world.entity.player.Player');
    const items = file.use('net.minecraft.world.item.Items');
    const modEntities = file.use(`${context.input.javaPackage}.ModEntities`);
    const save = [`${bucketable}.saveDefaultDataToBucketTag(this, stack);`];
    const load = [`${bucketable}.loadDefaultDataFromBucketTag(this, tag);`];
    if (spec.variants !== undefined) {
      const customData = file.use('net.minecraft.world.item.component.CustomData');
      const dataComponents = file.use('net.minecraft.core.component.DataComponents');
      save.push(
        `${customData}.update(${dataComponents}.BUCKET_ENTITY_DATA, stack, tag -> tag.putString("Variant", variantId()));`,
      );
      load.push('tag.getString("Variant").ifPresent(this::setVariantById);');
    }
    const take = bucket.water
      ? [
          `if (!held.is(${items}.WATER_BUCKET)) {`,
          '    return null;',
          '}',
          `return ${bucketable}.bucketMobPickup(player, hand, this).orElse(null);`,
        ]
      : [
          `if (!held.is(${items}.BUCKET) || !isAlive()) {`,
          '    return null;',
          '}',
          'playSound(getPickupSound(), 1.0f, 1.0f);',
          `${itemStack} bucket = getBucketItemStack();`,
          'saveToBucketTag(bucket);',
          `player.setItemInHand(hand, ${file.use('net.minecraft.world.item.ItemUtils')}.createFilledResult(held, player, bucket, false));`,
          `if (level() instanceof ${file.use('net.minecraft.server.level.ServerLevel')}) {`,
          '    discard();',
          '}',
          `return ${interactionResult}.SUCCESS;`,
        ];
    out.push(
      '',
      '@Override',
      'public boolean fromBucket() {',
      '    return fromBucket;',
      '}',
      '',
      '@Override',
      'public void setFromBucket(boolean from) {',
      '    fromBucket = from;',
      '}',
      '',
      `/** Vanilla's default bucket data (name, health, persistence and the other mob flags)${spec.variants === undefined ? '' : ', plus the variant id'}. */`,
      '@Override',
      `public void saveToBucketTag(${itemStack} stack) {`,
      ...indent(save),
      '}',
      '',
      '@Override',
      `public void loadFromBucketTag(${compoundTag} tag) {`,
      ...indent(load),
      '}',
      '',
      '@Override',
      `public ${itemStack} getBucketItemStack() {`,
      `    return new ${itemStack}(${modEntities}.${field}_BUCKET);`,
      '}',
      '',
      '@Override',
      `public ${soundEvent} getPickupSound() {`,
      `    return ${soundEvents}.BUCKET_FILL_FISH;`,
      '}',
      '',
      bucket.water
        ? '/** The first step of a right click (ADR 0109 D1): a water bucket takes the mob, as a fish. Null passes on. */'
        : '/** The first step of a right click (ADR 0109 D1): an empty bucket takes the mob (it lives without water). Null passes on. */',
      `private ${interactionResult} bucketInteract(${player} player, ${interactionHand} hand) {`,
      `    ${itemStack} held = player.getItemInHand(hand);`,
      ...indent(take),
      '}',
    );
  }
  return out;
}

/**
 * A trader's members (ADR 0098 D1): the `Merchant` methods delegating to `MobTrader`, as the
 * runtime's `MsmMob` defaults, its right click step and the `on_trade` event.
 */
function traderMembers(file: JavaFile, spec: EntitySpec): string[] {
  const player = file.use('net.minecraft.world.entity.player.Player');
  const offers = file.use('net.minecraft.world.item.trading.MerchantOffers');
  const offer = file.use('net.minecraft.world.item.trading.MerchantOffer');
  const itemStack = file.use('net.minecraft.world.item.ItemStack');
  const soundEvent = file.use('net.minecraft.sounds.SoundEvent');
  const interactionResult = file.use('net.minecraft.world.InteractionResult');
  const interactionHand = file.use('net.minecraft.world.InteractionHand');
  const delegate = (signature: string, call: string, returns: boolean): string[] => [
    '',
    '@Override',
    `public ${signature} {`,
    `    ${returns ? 'return ' : ''}mobTrader.${call};`,
    '}',
  ];
  const out = [
    '',
    '/** The trading behind the Merchant methods (MobTrader.Trading; the hurt listener of the reputation reads it). */',
    '@Override',
    'public MobTrader mobTrader() {',
    '    return mobTrader;',
    '}',
    '',
    "/** The trader's step of a right click: a gift of the gift item, or the menu. Null passes on. */",
    `private ${interactionResult} traderInteract(${player} player, ${interactionHand} hand) {`,
    '    return mobTrader.mobInteract(player, hand);',
    '}',
    '',
    "// Merchant (ADR 0098 D1): the mob is its menu's merchant, because vanilla's menu treats the merchant as an entity.",
    ...delegate(`void setTradingPlayer(${player} player)`, 'setTradingPlayer(player)', false),
    ...delegate(`${player} getTradingPlayer()`, 'getTradingPlayer()', true),
    ...delegate(`${offers} getOffers()`, 'getOffers()', true),
    ...delegate(`void overrideOffers(${offers} offers)`, 'overrideOffers(offers)', false),
    ...delegate(`void notifyTrade(${offer} offer)`, 'notifyTrade(offer)', false),
    ...delegate(`void notifyTradeUpdated(${itemStack} stack)`, 'notifyTradeUpdated(stack)', false),
    ...delegate('int getVillagerXp()', 'getVillagerXp()', true),
    ...delegate('void overrideXp(int xp)', 'overrideXp(xp)', false),
    ...delegate('boolean showProgressBar()', 'showProgressBar()', true),
    ...delegate(`${soundEvent} getNotifyTradeSound()`, 'getNotifyTradeSound()', true),
    ...delegate('boolean canRestock()', 'canRestock()', true),
    ...delegate('boolean isClientSide()', 'isClientSide()', true),
    ...delegate(`boolean stillValid(${player} player)`, 'stillValid(player)', true),
  ];
  const onTrade = spec.trader?.onTrade;
  if (onTrade !== undefined) {
    const serverLevel = file.use('net.minecraft.server.level.ServerLevel');
    const args = `level, blockPosition(), position(), player, this${spec.events.otherParameter ? ', player' : ''}`;
    out.push(
      '',
      '/** msm:trader on_trade: after each trade, the mob as self and the player as other. */',
      `private void tradeEvent(${serverLevel} level, ${player} player) {`,
      `    ${fireCall(onTrade, args)}`,
      '}',
    );
  }
  return out;
}

/**
 * A shoulder pet's members (ADR 0098 D4, ADR 0109 D2), as `MsmAnimal` and `MobDriver` call
 * `MobShoulder`: the lazily made module, no pushing or suffocating while perched, and, without a
 * boss bar's, the `remove` hook.
 */
function shoulderMembers(file: JavaFile, spec: EntitySpec): string[] {
  const entity = file.use('net.minecraft.world.entity.Entity');
  const sides = spec.shoulder?.sides ?? 'EITHER';
  const out = [
    '',
    '/** The shoulder perch (MobShoulder.Pet), made on first use. */',
    '@Override',
    'public MobShoulder shoulder() {',
    '    if (shoulder == null) {',
    `        shoulder = new MobShoulder(this, DATA_PERCHED, DATA_PERCH_LEFT, ${spec.tameable !== undefined}, MobShoulder.Sides.${sides});`,
    '    }',
    '    return shoulder;',
    '}',
    '',
    '/** A perched pet is not pushed, pushes nothing and does not suffocate in a low ceiling. */',
    '@Override',
    'public boolean isPushable() {',
    '    return shoulder().isPushable(super.isPushable());',
    '}',
    '',
    '@Override',
    `protected void doPush(${entity} entity) {`,
    '    shoulder().doPush(entity, () -> super.doPush(entity));',
    '}',
    '',
    '@Override',
    'public boolean isInWall() {',
    '    return shoulder().isInWall(super::isInWall);',
    '}',
  ];
  if (spec.bossBar === undefined) {
    const removalReason = file.use('net.minecraft.world.entity.Entity', 'RemovalReason');
    out.push(
      '',
      '/** Killed, discarded, unloaded or changed dimension: the pet leaves its seat. */',
      '@Override',
      `public void remove(${removalReason} reason) {`,
      '    super.remove(reason);',
      '    shoulder().remove(reason);',
      '}',
    );
  }
  return out;
}

/**
 * Adds batch 2's synched data, saved data and persistence to the entity's members (ADR 0109; the
 * runtime's `MobDriver`): into the methods the variants, boss bar or taming already wrote, else as
 * new overrides.
 */
function mergeSaveAndSync(file: JavaFile, members: string[], spec: EntitySpec): void {
  const habits = spec.habits !== undefined;
  const bucket = spec.bucketable !== undefined;
  const storage = spec.storage !== undefined;
  const trader = spec.trader !== undefined;
  const shoulder = spec.shoulder !== undefined;
  if (!habits && !bucket && !storage && !trader && !shoulder) return;
  const extend = (header: string, doc: string, open: string, lines: string[]): void => {
    const at = members.findIndex((line) => line.includes(header));
    if (at >= 0) {
      const close = members.indexOf('}', at);
      members.splice(close, 0, ...indent(lines));
      return;
    }
    members.push('', doc, '@Override', open, ...indent(lines), '}');
  };
  if (habits) {
    const synched = file.use('net.minecraft.network.syncher.SynchedEntityData');
    extend(
      'void defineSynchedData(',
      '/** The habit flags (ADR 0109 D3, D4). */',
      `protected void defineSynchedData(${synched}.Builder builder) {`,
      [
        'super.defineSynchedData(builder);',
        'builder.define(DATA_ROOSTING, false);',
        'builder.define(DATA_PLAYING_DEAD, false);',
      ].slice(members.some((line) => line.includes('void defineSynchedData(')) ? 1 : 0),
    );
  }
  if (shoulder) {
    const synched = file.use('net.minecraft.network.syncher.SynchedEntityData');
    extend(
      'void defineSynchedData(',
      "/** The shoulder pet's perch flags (ADR 0098 D4, ADR 0109 D2). */",
      `protected void defineSynchedData(${synched}.Builder builder) {`,
      [
        'super.defineSynchedData(builder);',
        'builder.define(DATA_PERCHED, false);',
        'builder.define(DATA_PERCH_LEFT, false);',
      ].slice(members.some((line) => line.includes('void defineSynchedData(')) ? 1 : 0),
    );
    const accessor = file.use('net.minecraft.network.syncher.EntityDataAccessor');
    extend(
      'void onSyncedDataUpdated(',
      '/** A perched pet has no physics, on both sides. */',
      `public void onSyncedDataUpdated(${accessor}<?> accessor) {`,
      ['super.onSyncedDataUpdated(accessor);', 'shoulder().onSyncedDataUpdated(accessor);'].slice(
        members.some((line) => line.includes('void onSyncedDataUpdated(')) ? 1 : 0,
      ),
    );
  }
  const valueOutput = file.use('net.minecraft.world.level.storage.ValueOutput');
  const valueInput = file.use('net.minecraft.world.level.storage.ValueInput');
  const saving = members.some((line) => line.includes('void addAdditionalSaveData('));
  const save = [
    ...(saving ? [] : ['super.addAdditionalSaveData(output);']),
    ...(trader ? ['mobTrader.addAdditionalSaveData(output);'] : []),
    ...(storage ? ['mobStorage.addAdditionalSaveData(output);'] : []),
    ...(shoulder ? ['shoulder().addAdditionalSaveData(output);'] : []),
    ...(bucket ? ['output.putBoolean("FromBucket", fromBucket);'] : []),
    ...(habits ? ['habits().addAdditionalSaveData(output);'] : []),
  ];
  extend(
    'void addAdditionalSaveData(',
    `/** Saved with the mob: ${[trader ? 'the offers, levels and standings' : undefined, storage ? 'the store' : undefined, shoulder ? 'the perch' : undefined, bucket ? 'FromBucket' : undefined, habits ? "the habits' state" : undefined].filter((part) => part !== undefined).join(' and ')}. */`,
    `protected void addAdditionalSaveData(${valueOutput} output) {`,
    save,
  );
  const reading = members.some((line) => line.includes('void readAdditionalSaveData('));
  const read = [
    ...(reading ? [] : ['super.readAdditionalSaveData(input);']),
    ...(trader ? ['mobTrader.readAdditionalSaveData(input);'] : []),
    ...(storage ? ['mobStorage.readAdditionalSaveData(input);'] : []),
    ...(shoulder ? ['shoulder().readAdditionalSaveData(input);'] : []),
    ...(bucket ? ['fromBucket = input.getBooleanOr("FromBucket", false);'] : []),
    ...(habits ? ['habits().readAdditionalSaveData(input);'] : []),
  ];
  extend(
    'void readAdditionalSaveData(',
    '/** Reads what addAdditionalSaveData saved. */',
    `protected void readAdditionalSaveData(${valueInput} input) {`,
    read,
  );
  if (bucket) {
    const at = members.findIndex((line) => line.includes('boolean requiresCustomPersistence()'));
    if (at >= 0) {
      const ret = members.findIndex((line, i) => i > at && line.trimStart().startsWith('return '));
      members[ret] = (members[ret] as string).replace(/return (.*);$/, 'return $1 || fromBucket;');
    } else {
      members.push(
        '',
        "/** A mob from a bucket stays (vanilla's fish rule). */",
        '@Override',
        'public boolean requiresCustomPersistence() {',
        '    return super.requiresCustomPersistence() || fromBucket;',
        '}',
      );
    }
  }
}

/**
 * The bucket item of a bucketable mob (ADR 0109 D1), as `MobBuckets.itemFor`: `<id>_bucket`, one
 * per stack with empty bucket data, named by `item_name` when given; vanilla's `MobBucketItem`
 * (releasing places water) or, with `water: false`, the shared `DryBucketItem`.
 */
function bucketItemLines(
  context: GenerationContext,
  file: JavaFile,
  spec: EntitySpec,
  field: string,
): string[] {
  const bucket = spec.bucketable;
  if (bucket === undefined) return [];
  const registry = file.use('net.minecraft.core.Registry');
  const builtIn = file.use('net.minecraft.core.registries.BuiltInRegistries');
  const registries = file.use('net.minecraft.core.registries.Registries');
  const resourceKey = file.use('net.minecraft.resources.ResourceKey');
  const item = file.use('net.minecraft.world.item.Item');
  const dataComponents = file.use('net.minecraft.core.component.DataComponents');
  const customData = file.use('net.minecraft.world.item.component.CustomData');
  const properties = [
    `new ${item}.Properties().setId(${field}_BUCKET_KEY).stacksTo(1).component(${dataComponents}.BUCKET_ENTITY_DATA, ${customData}.EMPTY)`,
  ];
  if (bucket.itemName !== undefined) {
    properties[0] += `.overrideDescription(${javaString(bucket.itemName)})`;
  }
  let made: string;
  if (bucket.water) {
    const mobBucket = file.use('net.minecraft.world.item.MobBucketItem');
    const fluids = file.use('net.minecraft.world.level.material.Fluids');
    const soundEvents = file.use('net.minecraft.sounds.SoundEvents');
    made = `new ${mobBucket}(${field}, ${fluids}.WATER, ${soundEvents}.BUCKET_EMPTY_FISH, ${properties[0]})`;
  } else {
    context.mobShared.add('DryBucketItem');
    const dry = file.use(`${packageOf(context, 'entity')}.DryBucketItem`);
    made = `new ${dry}(${field}, ${properties[0]})`;
  }
  return [
    `/** msm:bucketable: the bucket that takes {@code ${spec.input.id}}. */`,
    `public static final ${resourceKey}<${item}> ${field}_BUCKET_KEY = ${resourceKey}.create(${registries}.ITEM, ${identifierExpression(file, `${spec.input.id}_bucket`)});`,
    `public static final ${item} ${field}_BUCKET = ${registry}.register(${builtIn}.ITEM, ${field}_BUCKET_KEY,`,
    `        ${made});`,
  ];
}

// The runtime's renderer (ADR 0157 D5 as amended after B1340) ----------------------------------

/** The fully qualified name of the generated `DrawnMob`, beside the copied renderer (`msm/mob/`). */
export function drawnMobClass(context: GenerationContext): string {
  return copiedClass(context, 'mob/DrawnMob.java');
}

/**
 * Writes `msm/mob/DrawnMob.java` once: what the copied `MsmVanillaRenderer` reads of a mob (the
 * runtime's `MsmMob` and its driver, as a plain interface), with the triggered animations'
 * encoding of the runtime's `MobAnimations`. A mob class of the project implements it.
 */
function writeDrawnMob(context: GenerationContext): void {
  const fqcn = drawnMobClass(context);
  const pkg = fqcn.slice(0, fqcn.lastIndexOf('.'));
  const file = new JavaFile(pkg, 'the project');
  const accessor = file.use('net.minecraft.network.syncher.EntityDataAccessor');
  const identifier = file.use('net.minecraft.resources.Identifier');
  const list = file.use('java.util.List');
  const optional = file.use('java.util.Optional');
  context.files.push({
    path: `${context.javaRoot}/${COPY_PACKAGE}/mob/DrawnMob.java`,
    contents: file.render([
      '/**',
      " * What MCSuperMods' vanilla renderer ({@code msm/client/vanilla/MsmVanillaRenderer}, copied from its runtime) reads",
      " * of a mob of this project: the runtime's mob body and driver as a plain interface (ADR 0157 D5). Triggered",
      " * animations go through the synched {@link #animData()} as the runtime's {@code DATA_ANIM}: the index in",
      ' * {@link #triggerable()} shifted left by 8, joined with a counter in the low byte.',
      ' */',
      'public interface DrawnMob {',
      '    /** One triggerable animation: the controller and the animation name. */',
      '    record Triggered(String controller, String animation) {}',
      '',
      '    /** The synched triggered animation value. */',
      `    ${accessor}<Integer> animData();`,
      '',
      "    /** The mob's triggerable animations in {@link #animData()} index order. */",
      `    ${list}<Triggered> triggerable();`,
      '',
      '    /** Plays a triggerable animation; a name not in {@link #triggerable()} does nothing. */',
      '    void triggerAnim(String controller, String animation);',
      '',
      '    /** The variant index (msm:variants; 0 without). */',
      '    default int drawnVariant() {',
      '        return 0;',
      '    }',
      '',
      "    /** The texture file drawn in place of msm:animated_model.texture (a variant's), if any. */",
      `    default ${optional}<${identifier}> drawnTexture() {`,
      `        return ${optional}.empty();`,
      '    }',
      '',
      '    /** Whether the mob flies (msm:movement mode fly, hover or phase). */',
      '    default boolean drawnFlies() {',
      '        return false;',
      '    }',
      '',
      '    /** Whether the saddle bone is drawn (the saddle slot holds an item). */',
      '    default boolean drawnSaddleVisible() {',
      '        return false;',
      '    }',
      '',
      '    /** Whether the mob roosts, drawn upside down (the roost goal). */',
      '    default boolean drawnRoosting() {',
      '        return false;',
      '    }',
      '',
      '    /** Whether the mob plays dead, drawn fallen over (the play_dead goal). */',
      '    default boolean drawnPlayingDead() {',
      '        return false;',
      '    }',
      '',
      '    /** Packs an index and a counter into an {@link #animData()} value. */',
      '    static int encode(int index, int counter) {',
      '        return (index << 8) | (counter & 0xFF);',
      '    }',
      '',
      '    /** The animation index of an {@link #animData()} value. */',
      '    static int index(int value) {',
      '        return value >>> 8;',
      '    }',
      '}',
    ]),
  });
}

/** The triggerable animations of `spec` in `DATA_ANIM` index order, controller by controller. */
export function triggerableList(spec: EntitySpec): [string, string][] {
  return [...triggerable(spec)].flatMap(([controller, names]) =>
    names.map((name): [string, string] => [controller, name]),
  );
}

/** The fields of a mob drawn by the runtime's renderer: `DATA_ANIM` and `TRIGGERABLE`. */
function drawnFields(
  context: GenerationContext,
  file: JavaFile,
  spec: EntitySpec,
  name: string,
): string[] {
  const drawnMob = file.use(drawnMobClass(context));
  const accessor = file.use('net.minecraft.network.syncher.EntityDataAccessor');
  const serializers = file.use('net.minecraft.network.syncher.EntityDataSerializers');
  const synched = file.use('net.minecraft.network.syncher.SynchedEntityData');
  const list = file.use('java.util.List');
  const entries = triggerableList(spec);
  return [
    '',
    "/** The triggered animation: its index in {@link #TRIGGERABLE} shifted left by 8, joined with a counter (the runtime's DATA_ANIM). */",
    `private static final ${accessor}<Integer> DATA_ANIM = ${synched}.defineId(${name}.class, ${serializers}.INT);`,
    '/** The animations triggerAnim plays, in DATA_ANIM index order, as the renderer reads them. */',
    entries.length === 0
      ? `private static final ${list}<${drawnMob}.Triggered> TRIGGERABLE = ${list}.of();`
      : `private static final ${list}<${drawnMob}.Triggered> TRIGGERABLE = ${list}.of(`,
    ...(entries.length === 0
      ? []
      : entries.map(
          ([controller, animation], i) =>
            `        new ${drawnMob}.Triggered(${javaString(controller)}, ${javaString(animation)})${i === entries.length - 1 ? ');' : ','}`,
        )),
  ];
}

/** The `DrawnMob` members of a mob drawn by the runtime's renderer. */
function drawnMembers(context: GenerationContext, file: JavaFile, spec: EntitySpec): string[] {
  const drawnMob = file.use(drawnMobClass(context));
  const accessor = file.use('net.minecraft.network.syncher.EntityDataAccessor');
  const list = file.use('java.util.List');
  const members = [
    '',
    '@Override',
    `public ${accessor}<Integer> animData() {`,
    '    return DATA_ANIM;',
    '}',
    '',
    '@Override',
    `public ${list}<${drawnMob}.Triggered> triggerable() {`,
    '    return TRIGGERABLE;',
    '}',
    '',
    "/** Plays a triggerable animation (the runtime's MobAnimations.play): DATA_ANIM moves to it, its counter on by one. */",
    '@Override',
    'public void triggerAnim(String controller, String animation) {',
    `    int index = TRIGGERABLE.indexOf(new ${drawnMob}.Triggered(controller, animation));`,
    '    if (index >= 0) {',
    `        getEntityData().set(DATA_ANIM, ${drawnMob}.encode(index, (getEntityData().get(DATA_ANIM) & 0xFF) + 1));`,
    '    }',
    '}',
  ];
  if (spec.variants !== undefined) {
    const optional = file.use('java.util.Optional');
    const identifier = file.use('net.minecraft.resources.Identifier');
    members.push(
      '',
      '@Override',
      'public int drawnVariant() {',
      '    return variant();',
      '}',
      '',
      '@Override',
      `public ${optional}<${identifier}> drawnTexture() {`,
      `    return ${optional}.of(variantTexture());`,
      '}',
    );
  }
  if (fliesIn(spec.movement.mode)) {
    members.push('', '@Override', 'public boolean drawnFlies() {', '    return true;', '}');
  }
  if (spec.rideable?.saddleBone !== undefined) {
    members.push(
      '',
      '@Override',
      'public boolean drawnSaddleVisible() {',
      '    return isSaddled();',
      '}',
    );
  }
  if (spec.habits !== undefined) {
    members.push(
      '',
      '@Override',
      'public boolean drawnRoosting() {',
      '    return getEntityData().get(DATA_ROOSTING);',
      '}',
      '',
      '@Override',
      'public boolean drawnPlayingDead() {',
      '    return getEntityData().get(DATA_PLAYING_DEAD);',
      '}',
    );
  }
  return members;
}

/** Defines `DATA_ANIM` in the mob's `defineSynchedData`, written when the mob has none yet. */
function defineAnimData(file: JavaFile, members: string[]): void {
  const at = members.findIndex((line) => line.includes('void defineSynchedData('));
  if (at >= 0) {
    members.splice(members.indexOf('}', at), 0, '    builder.define(DATA_ANIM, 0);');
    return;
  }
  const synched = file.use('net.minecraft.network.syncher.SynchedEntityData');
  members.push(
    '',
    '/** The triggered animation value the renderer follows. */',
    '@Override',
    `protected void defineSynchedData(${synched}.Builder builder) {`,
    '    super.defineSynchedData(builder);',
    '    builder.define(DATA_ANIM, 0);',
    '}',
  );
}
