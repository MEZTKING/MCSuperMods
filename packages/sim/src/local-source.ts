/**
 * The local world source (ADR 0085 D14, B390): the one `WorldSource` of Try it. It owns the area
 * (`SimWorld`), the block and mob catalogues built from the lowered files, the player, the mobs
 * and the button and plate timers, and turns player actions into changes. Block changes, entity
 * snapshots and log lines go out to its listeners; the view reads the world, player and mobs
 * directly to draw them.
 *
 * One tick (call {@link LocalWorldSource.tick} once per `SimClock` tick):
 * 1. the player moves with the last `move` input (`toggleFly` counts once);
 * 2. every mob steps, and the snapshots go out as an `entities` event;
 * 3. the timers run with the player's and the mobs' boxes (buttons let go, plates press);
 * 4. the tick triggers (B396): steps, entities inside blocks, mobs' timers, random ticks.
 *
 * Vehicles (B428, `vehicles/`): the vehicles tick before the player; while the player sits in
 * one, the vehicle carries them and their keys drive it (Shift gets out), so the player does not
 * walk that tick. A vehicle's item places it; a right click or hit on a vehicle goes to it.
 *
 * The view's own per-tick work (ambient particles, the particle field) follows the tick.
 * Triggers and actions (B396, `events/`) fire where `use`, `interact`, `place`, `break`, `hit`,
 * the Power tool and the tick make their changes; their effects (particles, sounds, chips,
 * animations) go out as `effect` events, and every step is in {@link LocalWorldSource.trace}.
 *
 * Keys and the HUD (B429, `controls/`): {@link LocalWorldSource.controls} fires the project's
 * key binds (the view sends `controls.keys.press` and `release` with the game's key names) and
 * keeps the HUD the `show_hud`, `hide_hud` and `set_hud` actions change; held keys run
 * `msm:while_held` at the end of each tick.
 *
 * Screens (B398): using a container or machine block opens its screen ({@link
 * LocalWorldSource.screen}, which the view draws as a mock-up, ADR 0085 L11) and sets the block's
 * `open` property as the game does; {@link LocalWorldSource.closeScreen} closes it and fires the
 * container's `on_close`. Breaking the block, clearing the area or an edit that takes the screen
 * away closes it too.
 *
 * Vanilla parity 2 (B463, `blocks/types2/area.ts`): {@link LocalWorldSource.parity2} holds sign
 * text and the sign editor, weathering (each tick and {@link LocalWorldSource.timeLapse}), the
 * place and explosion rules (asked before placing and by the Explode tool), the chat box
 * ({@link LocalWorldSource.chat}) and the bag screens ({@link LocalWorldSource.useItem}).
 *
 * Batch 2 (B483): {@link LocalWorldSource.traders} opens a trader mob's merchant screen (a
 * mock-up) before its `msm:on_interact`, and {@link LocalWorldSource.fluids} pours a project
 * fluid from its bucket (drawn, not flowing) and fires its `on_entity_inside`.
 *
 * Vanilla parity 3, batch 2 (B540): traders remember the player (gifts, trades and hits move
 * the prices; a hit on such a trader counts and keeps it, a sneaking hit removes it), restock
 * with demand and at their work site; {@link LocalWorldSource.mobs2} catches fish in buckets and
 * lets them out, and seats shoulder pets on both shoulders; `hover` mobs keep their height;
 * project boats are vehicles of the preview (`entities/boats.ts`); vanilla water and lava
 * buckets pour props; cauldrons fill and empty, glass bottles fill from a source, a fluid's
 * bottle is drunk with its `on_drink`, and mixing runs after every action and tick.
 *
 * Scripts (B400, `script/`): with {@link LocalSourceOptions.scripts} the project's scripts run
 * through a {@link ScriptBridge} ({@link LocalWorldSource.scripts}; the app loads them with
 * {@link LocalWorldSource.loadScripts} once they are transpiled). Their Script API events fire
 * where the simulation does the thing: `block.interact` first on a right click on a block,
 * `block.break` before breaking, `block.place` before a held block is placed, `entity.interact`
 * before a mob's own use, `item.use` before a held item's use in the air, `world.explosion`
 * before the Explode tool breaks blocks (the six wait for the scripts' answer and stop when one
 * cancels), and `entity.death` after a hit, `command` after a project command, `player.chat`
 * after a chat line, `server.tick` and `player.tick` each tick, `server.started` and
 * `player.join` after the first load. `run_script` actions call their handlers. The place,
 * explosion and command rules B463 read from the script text are then the scripts' own answer.
 *
 * Functions (B606, ADR 0120 D8, `commands/functions.ts`): {@link LocalWorldSource.functions}
 * runs the project's functions with the game's own commands the preview honours: the load tag
 * at the first tick (and after an edit to the functions, or "Clear the area"), the tick tag and
 * due schedules at the start of every tick, before the player moves, all within 10,000 commands
 * a tick; {@link LocalWorldSource.runFunction} is the Function editor's "Run in Try it", and the
 * chat box runs the game's own commands and project commands' functions through it.
 *
 * Redstone (B902, ADR 0138, `redstone/`): {@link LocalWorldSource.redstone} runs the target's
 * redstone facts over the area. A tick runs the facts' phases in the game's order (the B900
 * spike's R1): the player's actions, the tick function, the world's time, then command blocks
 * (they read the engine's signal, R19), the scheduled block ticks and block events; then the
 * player and mobs move and the engine's entities phase feels their boxes (plates, strings);
 * then the block entities (pistons finish, hoppers move items). Every block change the engine
 * did not make (a block placed or broken, a command, a tool) is told to it; a ground or template
 * placed at once settles as the game settles a build. Using a vanilla part by hand and the Power
 * tool on a part go through the engine; a project block with `msm:redstone` `emit` gives a
 * signal, and its `on_powered` and `on_unpowered` fire on a real signal (F10).
 */

import type {
  Json,
  JsonObject,
  PreviewFacts,
  RedstoneFacts,
  RedstonePhaseName,
  ShapeBox,
  TargetFacts,
} from '@msm/plugin-api';
import { AdvancementCriteria } from './advancements/criteria.js';
import { type BlockCatalogue, buildCatalogue, type CatalogueTarget } from './blocks/catalogue.js';
import { openedLine, useBlock, useVanillaPart } from './blocks/interact.js';
import { breakBlock, placeBlock } from './blocks/placement.js';
import { type ScreenSpec, screensFromFiles, vanillaScreenOf } from './blocks/screens.js';
import { fromPreviewFacts, NO_STATE_FACTS, type VanillaStateFacts } from './blocks/state-facts.js';
import { Types2Area } from './blocks/types2/area.js';
import { isType2 } from './blocks/types2/facts.js';
import { placeType2 } from './blocks/types2/placement.js';
import { EXPLODE_TOOL, EXPLOSION_RADIUS } from './blocks/types2/tools.js';
import { Types3Area, vanillaChestHalves } from './blocks/types3/area.js';
import { isType3 } from './blocks/types3/facts.js';
import { placeType3 } from './blocks/types3/placement.js';
import { TIME_LAPSE_TICKS } from './blocks/weathering.js';
import { commandBlockKind, readTemplateBlockEntities } from './command-blocks/data.js';
import { CommandBlockEngine, type CommandBlockStatus } from './command-blocks/engine.js';
import type { CommandsTarget } from './commands/catalogue.js';
import {
  containerItems,
  containerSize,
  itemsWords,
  pendingLootTable,
  unpackLootTable,
} from './commands/containers.js';
import { FunctionEngine, type FunctionRun } from './commands/functions.js';
import { FIRST_THING_ID } from './commands/games-commands.js';
import { PREVIEW_PLAYER_NAME } from './commands/parse.js';
import { type PlaceOptions, turned } from './commands/placing.js';
import type { ChatLine } from './commands/run.js';
import {
  FALLING_BLOCK,
  INTERACTION,
  interactionBoxes,
  type ThingView,
  thingViews,
  tickThings,
  touchInteraction,
} from './commands/things.js';
import {
  countKill,
  holdsData,
  mobUuid,
  PREVIEW_PLAYER_UUID,
  parseSnbt,
} from './commands/vanilla.js';
import { type ControlsTarget, SimControls } from './controls/controls.js';
import { readBoats, withBoats } from './entities/boats.js';
import { buildEntityCatalogue, type EntityCatalogue } from './entities/catalogue.js';
import { EntityWorld } from './entities/entity-world.js';
import { Mobs2Area } from './entities/mobs2.js';
import type { EntityHit } from './entities/spawn.js';
import { pickEntityBox, rayHitsBox } from './entities/spawn.js';
import { SimRandom } from './entities/wander.js';
import {
  type EventContext,
  type Firing,
  type ItemStack,
  PLAYER,
  type SimInventory,
} from './events/actions.js';
import { type RuleBookInfo, readEventDefinitions } from './events/definitions.js';
import { SimTrace, type TraceEntry } from './events/trace.js';
import { type ChanceMode, TriggerEngine } from './events/triggers.js';
import { BOTTLE_DRINK_SECONDS, FluidArea } from './fluids/area.js';
import { addFluidBlocks, readFluids } from './fluids/catalogue.js';
import {
  BUCKET,
  GLASS_BOTTLE,
  LAVA_BUCKET,
  WATER_BLOCK,
  WATER_BUCKET,
} from './fluids/cauldrons.js';
import { pourVanillaSource } from './fluids/index.js';
import { type GamesProject, NO_GAMES } from './games/data.js';
import { GamesArea } from './games/games-area.js';
import { applyGroundExtras, type GroundExtras } from './grounds/extras.js';
import {
  emptyGround,
  GROUND_AIR,
  type GroundBlocks,
  type GroundKind,
  groundState,
} from './grounds/ground.js';
import { HeldItems } from './items/held.js';
import type { LightEngine } from './light/engine.js';
import { VanillaLight } from './light/flood.js';
import { catalogueLightRules } from './light/rules.js';
import { applyItemModifier, rollLoot } from './loot/api.js';
import type { BlockLookup } from './player/collide.js';
import { REACH } from './player/constants.js';
import { IDLE_INPUT, PlayerController, type PlayerInput } from './player/controller.js';
import { adjacentPos, lookDirection, type PickResult, pick } from './player/pick.js';
import type { CommandActor } from './players/actor.js';
import { practiceActor } from './players/actor.js';
import { entityConditionMatches, PracticePlayers } from './players/practice.js';
import { type EvalContext, type Situation, testPredicate } from './predicates/api.js';
import { unsupportedWords } from './predicates/words.js';
import { partProperties } from './redstone/defaults.js';
import { type DispenseHost, readDispenseBook } from './redstone/dispense.js';
import { frameBoxInCell, RedstoneFactsIndex } from './redstone/facts.js';
import {
  type FrameHandOutcome,
  frameItemKind,
  framePoint,
  frameSound,
  frameSupport,
  framesFromTemplate,
  type HandItemFrame,
  hangFrameByHand,
  hitFrameByHand,
  useFrameByHand,
} from './redstone/frames.js';
import { createRedstoneEngine } from './redstone/index.js';
import { projectRedstoneBlocks } from './redstone/project-blocks.js';
import type {
  RedstoneChangeCause,
  RedstoneEngine,
  RedstoneEntity,
  RedstoneGameEventSource,
  RedstoneItemFrame,
  RedstoneProjectBlocks,
  RedstoneThingSummon,
} from './redstone/types.js';
import { CRAFTING_TABLE, ScreenInventories } from './screens/index.js';
import type { ScriptApiDescription } from './script/api.js';
import {
  ScriptBridge as Bridge,
  blockValue,
  itemValue,
  mobValue,
  PLAYER_VALUE,
  posValue,
  type ScriptBridge,
  type ScriptDecision,
} from './script/bridge.js';
import type { EncodedValue } from './script/protocol.js';
import type { ScriptRunner } from './script/runner.js';
import type { CompiledScript, ScriptProblem } from './script/sources.js';
import { MobSteps } from './sounds/mobs.js';
import { StepSounds } from './sounds/steps.js';
import type { DataLookup } from './tags/api.js';
import { filesLookup, layeredLookup } from './tags/lookup.js';
import { createTagResolver } from './tags/resolve.js';
import { BONE_MEAL, GROW_TOOL, type TreeGrower } from './tick/growth.js';
import { POWER_TOOL, powerBlock } from './tick/power.js';
import { BlockTimers } from './tick/timers.js';
import { applyTool } from './tick/tools.js';
import { TraderArea } from './traders/area.js';
import type { TradersTarget } from './traders/catalogue.js';
import { PortalTravel, type TravelRequest } from './travel/index.js';
import type {
  BlockPos,
  BlockShapes,
  BlockState,
  Box,
  Face,
  PlayerAction,
  SimFiles,
  SimGameWords,
  SimLog,
  SimLogLine,
  SimOrigin,
  Vec3,
  WorldEvent,
  WorldListener,
  WorldSource,
} from './types.js';
import { buildVehicleCatalogue, type VehicleCatalogue } from './vehicles/catalogue.js';
import { type VehicleHit, VehicleWorld } from './vehicles/vehicle-world.js';
import { SimWorld, sameState, stateKey, type WorldChange } from './world/sim-world.js';

/**
 * What the local source reads from a target: folder names, the block names of the version and,
 * when it has them, the runtime's vehicle keys (B429).
 */
export type LocalSourceTarget = CatalogueTarget &
  ControlsTarget &
  CommandsTarget &
  TradersTarget &
  // ADR 0149 D4 (B1212): the dispense behaviours, where the target has them.
  Partial<Pick<TargetFacts, 'items'>>;

/** The size of a summoned thing the redstone engine feels (B902), by type; others are mob-sized. */
const THING_SIZES: Readonly<Record<string, { readonly width: number; readonly height: number }>> = {
  'minecraft:armor_stand': { width: 0.5, height: 1.975 },
  'minecraft:item': { width: 0.25, height: 0.25 },
  'minecraft:arrow': { width: 0.5, height: 0.5 },
};
const THING_SIZE = { width: 0.6, height: 1.8 };
/**
 * Summoned things the redstone engine runs itself when the target has `things` facts (B1084,
 * ADR 0138 D13): they fall, press, strike and explode in its entities phase, and their places
 * come back to the summoned things.
 */
const ENGINE_THINGS: Readonly<Record<string, RedstoneThingSummon['kind']>> = {
  'minecraft:item': 'item',
  'minecraft:arrow': 'arrow',
  'minecraft:minecart': 'minecart',
  'minecraft:tnt': 'tnt',
  'minecraft:lightning_bolt': 'lightning_bolt',
};

/** A summoned thing's `Motion`, when it has three numbers. */
/** The item a summoned `minecraft:item` is (`Item.id`), for dampening its landing (R52). */
function itemOf(data: JsonObject): string | undefined {
  const item = data.Item;
  if (item === null || typeof item !== 'object' || Array.isArray(item)) return undefined;
  const id = (item as JsonObject).id;
  return typeof id === 'string' ? (id.includes(':') ? id : `minecraft:${id}`) : undefined;
}

/** A block's centre, where the game sends a block's game event from. */
function centreOf(pos: BlockPos): Vec3 {
  return { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 };
}

/**
 * Whether a vanilla block sends `container_open` and `container_close` when its screen opens and
 * closes (the game's openers counter, R48 measured on a chest): chests of every kind, the barrel
 * and the shulker boxes.
 */
function sendsContainerEvents(name: string): boolean {
  if (!name.startsWith('minecraft:')) return false;
  const id = name.slice('minecraft:'.length);
  return /(^|_)chest$/.test(id) || id === 'barrel' || /(^|_)shulker_box$/.test(id);
}

/**
 * Ticks from the use of food or a drink to its `eat` or `drink` and `item_interact_finish`
 * (R48: used at 10, finished at 41; the game's 1.6 seconds of use less the tick it starts in).
 */
const CONSUME_EVENT_TICKS = Math.round(BOTTLE_DRINK_SECONDS * 20) - 1;

function motionOf(data: JsonObject): Vec3 | undefined {
  const motion = data.Motion;
  if (!Array.isArray(motion) || motion.length !== 3) return undefined;
  const [x, y, z] = motion;
  if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') return undefined;
  return { x, y, z };
}

/** Things that press nothing: markers, displays, interactions and falling blocks. */
const NOT_PRESSING: ReadonlySet<string> = new Set([
  'minecraft:marker',
  'minecraft:interaction',
  'minecraft:text_display',
  'minecraft:block_display',
  'minecraft:item_display',
  'minecraft:falling_block',
]);

/** Options of a {@link LocalWorldSource}. */
export interface LocalSourceOptions {
  /** The lowered files (ADR 0085 D3). */
  readonly files: SimFiles;
  /** The target they were lowered for. */
  readonly target: LocalSourceTarget;
  /** Vanilla block state definitions by id, for props from the picker. */
  readonly vanillaBlockstates?: ReadonlyMap<string, string>;
  /** The seed of the mobs' wander; the same seed walks the same way. Default 1. */
  readonly seed?: number;
  /** Where the player starts (feet); default the middle of the area on the floor. */
  readonly start?: Vec3;
  /** The most log lines kept for {@link LocalWorldSource.lines}; default {@link LOG_LIMIT}. */
  readonly logLimit?: number;
  /** How trigger chances are decided (B396); default `random` (seeded by `seed`). */
  readonly chance?: ChanceMode;
  /** The project's rule books, to name the rule behind each plain action (B396). */
  readonly ruleBooks?: readonly RuleBookInfo[];
  /** Runs the project's scripts (B400); without it scripts are said to run only in the game. */
  readonly scripts?: LocalSourceScripts;
  /**
   * Vanilla's data files from the user's jar (B603), for block and function tags and predicates
   * in functions (B606); without it only the project's files are read.
   */
  readonly vanillaData?: DataLookup;
  /** The project's games elements and structure templates (B558); none by default. */
  readonly games?: GamesProject;
  /**
   * The structure templates' own data by template id (B744): their `block_entities` are written
   * where `place template` puts them (a command block keeps its command).
   */
  readonly templateData?: ReadonlyMap<string, unknown>;
}

/** How the local source runs scripts (B400). */
export interface LocalSourceScripts {
  /** Where they run: the app's worker, or in process. */
  readonly runner: ScriptRunner;
  /** The Script API description (`script-api-v1.json`). */
  readonly api: ScriptApiDescription;
  /** `msm.version`. */
  readonly version?: string;
}

// Item frames by hand for the view (B1091); `redstone/index.ts` is the place for them at merge.

/** The most log lines the source keeps. */
export const LOG_LIMIT = 200;

/**
 * What the player points at: a block (or the floor), a mob, a vehicle or an item frame (B1091),
 * whichever is nearer. A frame's `block` is the block it hangs on, the face its facing.
 */
export type PointedAt =
  | { readonly kind: 'block'; readonly block: PickResult }
  | { readonly kind: 'frame'; readonly frame: HandItemFrame; readonly block: PickResult }
  | { readonly kind: 'entity'; readonly entity: EntityHit; readonly block: PickResult | null }
  | { readonly kind: 'vehicle'; readonly vehicle: VehicleHit; readonly block: PickResult | null }
  | null;

/** A screen the player has open (B398). */
export interface OpenScreen {
  /** The block that opened it. */
  readonly pos: BlockPos;
  /** Its id and name in plain words. */
  readonly block: string;
  readonly displayName: string;
  /** The slots to draw. */
  readonly spec: ScreenSpec;
  /** Where log lines about the block point. */
  readonly origin: SimOrigin;
}

/**
 * A ground with the item frames that hang in it (B1094): a building ground's template frames
 * (`structureGround`'s `frames`), in area coordinates. The area hangs them quietly each time the
 * ground is filled in (R35).
 */
export type GroundWithFrames = GroundBlocks & {
  readonly frames?: readonly RedstoneItemFrame[];
};

/** What {@link LocalWorldSource.loadGround} did. */
export interface GroundLoadResult {
  /** Cells filled. */
  readonly blocks: number;
  /** Kinds of vanilla blocks in the ground (each a prop). */
  readonly props: number;
  /** Blocks left out because neither the project nor Minecraft has them (another mod's), by id. */
  readonly leftOut: ReadonlyMap<string, number>;
  /** Where the player now stands (feet). */
  readonly start: Vec3;
}

/** The id the floor reports in a pick result's state readouts. */
export const FLOOR_NAME = 'msm:try_it_floor';

/** The look the view passes for picking: its own, smoother yaw and pitch, and the alpha. */
export interface PickLook {
  readonly alpha?: number;
  readonly yaw?: number;
  readonly pitch?: number;
}

/**
 * The block the ray from `origin` along `direction` hits on the floor (the top face of the layer
 * below the area), within `reach` and inside the area; `null` otherwise.
 */
export function pickFloor(
  world: Pick<SimWorld, 'isFloor'>,
  origin: Vec3,
  direction: Vec3,
  reach: number = REACH,
): PickResult | null {
  const length = Math.hypot(direction.x, direction.y, direction.z);
  if (length === 0 || direction.y >= 0 || origin.y < 0) return null;
  const d = { x: direction.x / length, y: direction.y / length, z: direction.z / length };
  const t = origin.y / -d.y;
  if (t > reach) return null;
  const point = { x: origin.x + d.x * t, y: 0, z: origin.z + d.z * t };
  const pos = { x: Math.floor(point.x), y: -1, z: Math.floor(point.z) };
  if (!world.isFloor(pos)) return null;
  return {
    pos,
    face: 'up',
    hit: { x: point.x - pos.x, y: 1, z: point.z - pos.z },
    point,
    distance: t,
    box: 0,
  };
}

/** Practice players are told to scripts with ids from here (as players that are gone, B728). */
const PRACTICE_SCRIPT_ID = 900_000;

const samePos = (a: BlockPos, b: BlockPos): boolean => a.x === b.x && a.y === b.y && a.z === b.z;

/** A machine's `on_start` and `on_finish` (ADR 0075), fired by the working screens (B1165). */
const MACHINE_START = 'block:msm:machine.on_start';
const MACHINE_FINISH = 'block:msm:machine.on_finish';

/** A machine's own event runs at the machine, with no player behind it. */
const machineContext = (pos: BlockPos): EventContext => ({
  source: 'block',
  base: pos,
  origin: { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 },
  player: false,
  block: pos,
});

/** The local simulation behind Try it; see the module comment. */
export class LocalWorldSource implements WorldSource {
  /** The blocks of the area. */
  readonly world: SimWorld;
  /** The player. */
  readonly player: PlayerController;
  /** The mobs. */
  readonly entities: EntityWorld;
  /** The vehicles (B428). */
  readonly vehicles: VehicleWorld;
  /** Key binds, the HUD and the vehicle dashboard (B429). */
  readonly controls: SimControls;
  /** Signs, weathering, the place and explosion rules, the chat box and bags (B463). */
  readonly parity2: Types2Area;
  /**
   * Vanilla parity 3, batch 1 (B519): pots and berries by hand, dripleaves tilting, the blocks'
   * own sounds as captions, double and per-player chests.
   */
  readonly parity3: Types3Area;
  /** Project fluids: buckets, drawing, `on_entity_inside` (B483). */
  readonly fluids: FluidArea;
  /** Trader mobs and the merchant screen (B483). */
  readonly traders: TraderArea;
  /** Fish buckets and shoulder pets (B540). */
  readonly mobs2: Mobs2Area;
  /** The area's scripts (B400), or `null` when they run only in the game. */
  readonly scripts: ScriptBridge | null;
  /** Functions and the game's own commands (B606). */
  readonly functions: FunctionEngine;
  /**
   * Game modes (B558, ADR 0117 D4): the games grounds' corner, the mock first join, `place
   * template`, the game mode, the mock generator and the side panel's status.
   */
  readonly games: GamesArea;
  /**
   * Practice players (B728, ADR 0132 D10): up to seven stand-in players commands see, moved and
   * acted for from the panel "Your game" and by round scripts.
   */
  readonly practice: PracticePlayers;

  // --- B742: advancement criteria from what players do (a story's steps; `advancements/`). ---
  private criteriaNow: AdvancementCriteria | undefined;

  /** The advancement criteria granted from players' actions (B742; made on first use). */
  get storyCriteria(): AdvancementCriteria {
    this.criteriaNow ??= new AdvancementCriteria({
      functions: this.functions,
      log: this.log,
      evalContext: () => this.evalContext(),
      players: () =>
        this.practice
          .views()
          .filter((view) => view.online && !view.dead)
          .map((view) => ({
            actor: view.name === PREVIEW_PLAYER_NAME ? PLAYER : practiceActor(view.name),
            pos: view.pos,
          })),
    });
    return this.criteriaNow;
  }

  /**
   * A player uses a thing (B742): an interaction standing in front of a story's person, by you
   * or a practice player (`as`). Grants its `player_interacted_with_entity` criteria and answers
   * the advancements granted; false when there is no such thing.
   */
  useThing(id: number, as?: string): readonly string[] | false {
    const thing = this.functions.state.games.things.get(id);
    if (thing === undefined) return false;
    const actor = as === undefined || as === PREVIEW_PLAYER_NAME ? PLAYER : practiceActor(as);
    const tags = [...(this.functions.state.tags.get(mobUuid(id)) ?? [])];
    return this.storyCriteria.interacted(actor, { type: thing.type, tags, data: thing.data });
  }
  // --- end of B742's block. ---

  private files: SimFiles;
  private target: LocalSourceTarget;
  private vanillaBlockstates: ReadonlyMap<string, string> | undefined;
  private blockCatalogue: BlockCatalogue;
  private entityCatalogue: EntityCatalogue;
  private readonly timers: BlockTimers;
  private readonly triggers: TriggerEngine;
  private readonly traceNow: SimTrace;
  private readonly listeners = new Set<WorldListener>();
  private readonly logLines: SimLogLine[] = [];
  private readonly logLimit: number;
  private readonly said = new Set<string>();
  private input: PlayerInput = IDLE_INPUT;
  /** The item in hand as the last click had it (scripts' `Player.heldItem`). */
  private heldNow: string | undefined;
  /** The redstone facts indexed for item frames' hanging rule (B1091), made on first use. */
  private frameIndexNow: RedstoneFactsIndex | undefined;
  /** The item frame lines said once (B1091: RL18 and the hand's gaps). */
  private readonly frameSaid = new Set<string>();
  private screens: Map<string, ScreenSpec>;
  private screenNow: OpenScreen | null = null;
  private ticks = 0;
  /** What the tools leave to chance: bone meal counts and the bolt's walks (B519). */
  private readonly toolRandom: SimRandom;
  private readonly unsubscribeWorld: () => void;
  private groundKind: GroundKind = 'grid';
  private groundBlocks: GroundWithFrames = emptyGround();
  /** Vanilla ids of the loaded ground: summed up in one line, not one line each. */
  private groundIds = new Set<string>();
  private vanillaData: DataLookup | undefined;
  /** Command blocks (B744). */
  private readonly commandBlocksNow: CommandBlockEngine;
  /** Each structure template's block entities, by template id (B744). */
  private templateEntities = new Map<
    string,
    { readonly pos: BlockPos; readonly data: JsonObject }[]
  >();
  private evalNow: { readonly files: SimFiles; readonly ctx: EvalContext } | null = null;
  /** The redstone engine (B902); made again when the target changes. */
  private redstoneNow!: RedstoneEngine;
  /** The project's blocks as the engine meets them, read again after an edit. */
  private redstoneProject: RedstoneProjectBlocks = {};
  /** The facts the engine was made with. */
  private redstoneFacts: RedstoneFacts | undefined;
  /** Above 0 while the engine runs: its own block changes are not told back to it. */
  private redstoneBusy = 0;
  /** Summoned things the engine runs (B1084), by their thing id, with the engine's id. */
  private readonly engineThings = new Map<number, string>();
  /** The mobs' boxes at the last entities phase: a mob gone since leaves its body (R37). */
  private mobBoxes = new Map<number, Box>();
  /** The mobs' steps for the sculk sensors (R49), counted by the target's cadence (B1089b). */
  private mobSteps = new MobSteps(0);
  /** The player moved by a command this tick (`/tp` sends no game event, R48). */
  private teleported = false;
  /** Game events the player's use sends later: eating and drinking finish (R48, B1089b). */
  private laterEvents: { tick: number; name: string }[] = [];
  /** True while a ground fills the area: the engine settles it once afterwards. */
  private filling = false;
  /** What is changing blocks now, told to the engine with each change (R39). */
  private changeCause: RedstoneChangeCause | undefined;
  /** True while `place template` puts its blocks: they wake nothing (R35, `placedQuietly`). */
  private placingQuietly = false;
  /** The cells come in as land while {@link loadQuietly} runs (B1093), else `null`. */
  private landLoaded: BlockPos[] | null = null;
  /** The structure templates' files by id, for the item frames among their entities (R35). */
  private templateFiles: ReadonlyMap<string, unknown> = new Map();
  /** Minecraft's measured state facts (B1160); none until the app hands them in. */
  private stateFactsNow: VanillaStateFacts = NO_STATE_FACTS;
  /** The facts last handed to {@link setStateFacts}, so the same ones again change nothing. */
  private stateFactsGiven: PreviewFacts | VanillaStateFacts | undefined;
  /**
   * The state key each ground palette slot was laid as (B1243), so facts arriving after the
   * ground re-read its untouched cells from the ground's own text; empty on the grid.
   */
  private groundLaidKeys: readonly string[] = [];
  /** The area's light (B1160's seam; B1162's engine). */
  readonly light: LightEngine = new VanillaLight({
    cells: () => this.world,
    rules: catalogueLightRules(() => this.blockCatalogue),
  });
  /** The player's footsteps (B1160's seam; B1164's). */
  readonly steps = new StepSounds();
  /** Held and worn items' events (B1160's seam; B1166's). */
  readonly held = new HeldItems();
  /** Portal travel (B1160's seam; B1169's). */
  readonly travel = new PortalTravel();
  /** The working screens of containers and machines (B1160's seam; B1165's). */
  readonly screenItems: ScreenInventories;
  /** The bag whose working screen is open (B1165), by item id, or `null`. */
  private bagShown: string | null = null;
  /** The view's held hotbar slot (B1165), for a bag's locked slot. */
  private heldSlotNow: number | undefined;
  /** The look of the frame the next click was made in (B1174); taken by the next action. */
  private clickLookNext: { readonly yaw: number; readonly pitch: number } | null = null;
  /** The look the action being handled was made with (B1174); the player's own between them. */
  private clickLook: { readonly yaw: number; readonly pitch: number } | null = null;
  private readonly travelListeners = new Set<(travel: TravelRequest) => void>();
  private treeGrower: TreeGrower | undefined;

  /** The log every part of the simulation writes to; lines go out as `log` events. */
  readonly log: SimLog = {
    info: (text, origin, game) => this.writeLine(text, false, origin, game),
    onlyInMinecraft: (what, origin) => {
      // A rebuilt catalogue says its lines again; the panel shows each one once.
      if (this.said.has(what)) return;
      this.said.add(what);
      this.writeLine(what, true, origin);
    },
  };

  /** Shapes that always ask the current catalogue, so the player survives a live edit. */
  private readonly shapes: BlockShapes = {
    collision: (state) => this.blockCatalogue.collision(state),
    outline: (state) => this.blockCatalogue.outline(state),
  };

  constructor(options: LocalSourceOptions) {
    this.files = options.files;
    this.target = options.target;
    this.vanillaBlockstates = options.vanillaBlockstates;
    this.logLimit = options.logLimit ?? LOG_LIMIT;
    this.world = new SimWorld();
    this.blockCatalogue = this.buildBlocks();
    this.entityCatalogue = buildEntityCatalogue(this.files, this.target, this.log);
    this.screens = screensFromFiles(this.files);
    const lookup: BlockLookup = (x, y, z) => this.world.get({ x, y, z });
    const start = options.start ?? {
      x: this.world.sizeX / 2 + 0.5,
      y: 0,
      z: this.world.sizeZ / 2 + 0.5,
    };
    this.player = new PlayerController(lookup, this.shapes, start);
    this.entities = new EntityWorld(this.world, this.shapes, this.entityCatalogue, this.log, {
      ...(options.seed === undefined ? {} : { seed: options.seed }),
      hooks: {
        now: () => this.ticks,
        scriptEvent: (name, payload) => this.scriptEvent(name, payload),
        rollLoot: (id, situation) => this.rollTable(id, situation),
        stateFacts: () => this.stateFactsNow,
        // The mobs' life (B1167): a definition's health, a project item's damage, the hurt and
        // death sounds and `msm:on_hurt` from a hit that lands.
        files: () => this.files,
        // The hotbar's main hand (B1179): a change the view made is seen at the next tick.
        heldItem: () => this.held.mainOr(this.heldNow),
        effect: (effect) => this.emit({ type: 'effect', effect }),
        mobHurt: (mob) => {
          const at = mob.position;
          this.triggers.fireTrigger(
            'entity',
            mob.kind.id,
            'entity:msm:on_hurt',
            {
              source: 'entity',
              base: { x: Math.floor(at.x), y: Math.floor(at.y), z: Math.floor(at.z) },
              origin: at,
              player: true,
              entity: mob.id,
              other: PLAYER,
            },
            `${mob.kind.displayName} was hurt`,
          );
        },
        // A mob hurt or killed is heard by the sculk sensors (R49, B1089b).
        gameEvent: (name, mob) =>
          this.redstoneNow.gameEvent?.(name, mob.position, {
            kind: 'mob',
            id: String(mob.id),
            type: mob.kind.id,
          }),
      },
    });
    // The mobs' goals (B1168) read the definitions and tags and show their chips and shots.
    this.entities.goals.setFiles(this.files);
    this.entities.goals.connect({
      log: this.log,
      effect: (effect) => this.emit({ type: 'effect', effect }),
      resolveTag: (registry, id) => this.evalContext().resolveTag(registry, id),
    });
    // The working screens' host (B1165): the area's blocks, the hotbar, the project's recipes and
    // machines, vanilla's tags and fuel, comparators and the machines' own triggers.
    this.screenItems = new ScreenInventories({
      log: this.log,
      now: () => this.ticks,
      world: this.world,
      inventory: () => this.triggers.inventory,
      files: () => this.files,
      target: () => this.target,
      vanillaData: () => this.vanillaData,
      stateFacts: () => this.stateFactsNow,
      stackSize: (item) => this.triggers.stackSizeOf(item),
      itemName: (item) => this.itemName(item),
      dataChanged: (pos) => this.withRedstone((engine) => engine.dataChanged?.(pos)),
      powered: (pos) =>
        this.target.redstone !== undefined &&
        this.withRedstone((engine) => engine.powered?.(pos) === true),
      scriptEvent: (name, payload) => this.scriptEvent(name, payload),
      machineEvent: (pos, block, event) => {
        const name = this.blockCatalogue.blockFor(block)?.displayName ?? this.itemName(block);
        this.triggers.fireTrigger(
          'block',
          block,
          event === 'on_start' ? MACHINE_START : MACHINE_FINISH,
          machineContext(pos),
          event === 'on_start' ? `${name} started a recipe` : `${name} made an output`,
        );
      },
    });
    this.timers = new BlockTimers(this.world, this.blockCatalogue);
    this.vehicles = new VehicleWorld(
      {
        world: this.world,
        shapes: this.shapes,
        player: this.player,
        log: this.log,
        // Boats float on water-like project fluids too (ADR 0108 D4, B540).
        isWater: (state) =>
          state.name === 'minecraft:water' ||
          state.properties.waterlogged === 'true' ||
          this.fluids?.catalogue.get(state.name)?.behavesLike === 'water',
        fire: (owner, eventId, ctx, sentence) =>
          this.triggers.fireOwned(owner, eventId, ctx, sentence),
        effect: (effect) => this.emit({ type: 'effect', effect }),
      },
      this.vehicleTypes(),
    );
    this.unsubscribeWorld = this.world.onChange((change: WorldChange) => {
      // A change the engine did not make wakes the parts around it (B902).
      if (this.redstoneBusy === 0 && !this.filling && this.redstoneNow !== undefined) {
        if (this.landLoaded !== null) {
          this.redstoneNow.loaded?.(
            change.pos,
            change.previous ?? undefined,
            change.state ?? undefined,
          );
          this.landLoaded.push(change.pos);
        } else if (this.placingQuietly) {
          this.redstoneNow.placedQuietly?.(
            change.pos,
            change.previous ?? undefined,
            change.state ?? undefined,
          );
        } else {
          this.redstoneNow.onBlockChanged(
            change.pos,
            change.previous ?? undefined,
            change.state ?? undefined,
            this.changeCause,
          );
        }
      }
      this.light.changed(change.pos);
      this.emit({ type: 'blockChanged', pos: change.pos, state: change.state });
    });
    this.traceNow = new SimTrace(this.log, () => this.ticks);
    this.ruleBooksNow = options.ruleBooks ?? [];
    this.scripts =
      options.scripts === undefined
        ? null
        : new Bridge(
            {
              world: this.world,
              catalogue: () => this.blockCatalogue,
              player: this.player,
              entities: this.entities,
              inventory: () => this.triggers.inventory,
              trace: this.traceNow,
              effect: (effect) => this.emit({ type: 'effect', effect }),
              now: () => this.ticks,
              itemName: (id) => this.triggers.nameOfItem(id),
              heldItem: () => this.heldNow,
              ruleName: (book, key) => this.ruleNameOf(book, key),
              chance: () => this.triggers.chance,
            },
            {
              runner: options.scripts.runner,
              api: options.scripts.api,
              seed: options.seed ?? 1,
              ...(options.scripts.version === undefined
                ? {}
                : { version: options.scripts.version }),
            },
          );
    const bridge = this.scripts;
    this.controls = new SimControls(this.files, this.target, {
      now: () => this.ticks,
      player: this.player,
      vehicles: this.vehicles,
      screenOpen: () =>
        this.screenNow !== null ||
        this.parity2.bag !== null ||
        this.parity2.signEditing !== null ||
        this.traders.open !== null,
      fire: (owner, eventId, ctx, sentence) =>
        this.triggers.fireOwned(owner, eventId, ctx, sentence),
      trace: this.traceNow,
      log: this.log,
    });
    this.triggers = new TriggerEngine(readEventDefinitions(this.files, this.target), {
      world: this.world,
      catalogue: () => this.blockCatalogue,
      player: this.player,
      entities: this.entities,
      trace: this.traceNow,
      now: () => this.ticks,
      effect: (effect) => this.emit({ type: 'effect', effect }),
      seed: options.seed ?? 1,
      ...(options.chance === undefined ? {} : { chance: options.chance }),
      ...(options.ruleBooks === undefined ? {} : { ruleBooks: options.ruleBooks }),
      hud: this.controls.hudActions,
      // B613: an event's run_function runs the project's function (the engine is made below).
      functions: {
        exists: (id) => this.functions.all.has(id),
        macro: (id) => this.functions.all.get(id)?.macro === true,
        run: (id, as, at, origin) => {
          this.functions.runFunction(id, { as, at, quiet: true, origin });
        },
      },
      ...(bridge === null
        ? {}
        : {
            scripts: {
              defines: (handler: string) => bridge.defines(handler),
              run: (handler: string, firing: Firing, eventId: string) => {
                bridge.runAction(handler, this.actionData(firing, eventId));
              },
            },
          }),
    });
    // B1166: held and worn items fire through the trigger engine; key binds and vehicles reach scripts.
    this.held.connect({ triggers: this.triggers, feet: () => this.player.position, log: this.log });
    this.controls.keys.sendScriptEvents((name, payload) => this.scriptEvent(name, payload));
    this.vehicles.sendScriptEvents((name, payload) => this.scriptEvent(name, payload));
    this.parity2 = new Types2Area(this.files, this.target, {
      world: this.world,
      catalogue: () => this.blockCatalogue,
      player: this.player,
      triggers: () => this.triggers,
      trace: this.traceNow,
      log: this.log,
      sayOnce: (key, what, origin) => this.blockCatalogue.sayOnce(key, what, origin),
      closeOtherScreens: () => this.closeScreen(),
      seed: options.seed ?? 1,
      ruleName: (book, key) => this.ruleNameOf(book, key),
      ...(bridge === null
        ? {}
        : {
            commandUsed: (id, _sentence, used) => {
              bridge.fire('command', {
                id,
                name: used.name,
                source: PLAYER_VALUE,
                args: commandArgs(used.args),
              });
              return true;
            },
            chatSaid: (text) => bridge.fire('player.chat', { player: PLAYER_VALUE, message: text }),
          }),
    });
    this.toolRandom = new SimRandom(((options.seed ?? 1) ^ 0x5bd1e995) >>> 0);
    this.parity3 = new Types3Area(this.files, {
      world: this.world,
      catalogue: () => this.blockCatalogue,
      log: this.log,
      sayOnce: (key, what, origin) => this.blockCatalogue.sayOnce(key, what, origin),
      effect: (effect) => this.emit({ type: 'effect', effect }),
      give: (id, count) => {
        this.triggers.inventory.give(id, count);
      },
      standing: () => [this.player.box, ...this.entities.boxes()],
      now: () => this.ticks,
    });
    this.fluids = new FluidArea(this.files, this.target, {
      world: this.world,
      actors: () => [
        { actor: PLAYER, box: this.player.box, name: 'You' },
        ...this.entities.entities().map((mob) => ({
          actor: { kind: 'mob' as const, id: mob.id },
          box: mob.box,
          name: mob.kind.displayName,
        })),
      ],
      triggers: () => this.triggers,
      log: this.log,
      now: () => this.ticks,
      give: (id, count) => {
        this.triggers.inventory.give(id, count);
      },
      nameOf: (id) => this.nameOf(id),
      stateOf: (id) =>
        this.blockCatalogue.blockFor(id)?.defaultState ?? { name: id, properties: {} },
    });
    this.traders = new TraderArea(this.files, this.target, {
      entities: this.entities,
      triggers: () => this.triggers,
      log: this.log,
      effect: (effect) => this.emit({ type: 'effect', effect }),
      seed: options.seed ?? 1,
      world: this.world,
    });
    this.mobs2 = new Mobs2Area({
      entities: this.entities,
      catalogue: () => this.entityCatalogue,
      player: this.player,
      log: this.log,
      give: (id, count) => {
        this.triggers.inventory.give(id, count);
      },
      pourWater: (pos) => {
        if (!this.world.inBounds(pos) || this.world.get(pos) !== null) return false;
        const water = this.blockCatalogue.blockFor(WATER_BLOCK);
        if (water === undefined) return false;
        this.world.set(pos, water.defaultState);
        return true;
      },
      now: () => this.ticks,
    });
    this.vanillaData = options.vanillaData;
    const seed = options.seed ?? 1;
    this.functions = new FunctionEngine(
      {
        log: this.log,
        world: this.world,
        catalogue: () => this.blockCatalogue,
        player: this.player,
        entities: this.entities,
        inventory: () => this.triggers.inventory,
        effect: (effect) => this.emit({ type: 'effect', effect }),
        itemName: (id) => this.itemName(id),
        random: new SimRandom((seed ^ 0x2c1b3c6d) >>> 0),
        now: () => this.ticks,
        timeOfDay: () => this.traders.timeOfDay,
        passTime: (ticks) => this.traders.passTime(ticks),
        predicate: (id, situation) => this.tryPredicate(id, situation),
        blockTag: (id) => {
          const tag = this.evalContext().resolveTag('block', id);
          return tag.dropped ? undefined : tag.members.map((member) => member.id);
        },
        data: () => this.evalContext().lookup,
        placeTemplate: (id, corner, origin, options) =>
          this.placeTemplate(id, corner, origin, options),
        worldgen: (registry, id) =>
          this.evalContext().lookup(`${this.target.folders.data.worldgen}/${registry}`, id),
        rollLoot: (id, situation) => this.rollTable(id, situation),
        modifyItem: (modifier, stack) => this.modifyItem(modifier, stack),
        // B728: deaths are settled by the practice players' controller after the action or tick.
        playerDied: (victim, killer) => this.practice.died(victim, killer),
        afterRun: () => this.practice?.settle(),
        // B1095: each command's block changes and the neighbour updates they send go through the
        // engine before the next command's, as the game updates neighbours at each command (a
        // piston set and then a redstone block set two above it stays in, R25).
        commandRan: () => this.commandRan(),
      },
      this.files,
      this.target,
    );
    this.games = new GamesArea({
      world: this.world,
      catalogue: () => this.blockCatalogue,
      player: this.player,
      functions: this.functions,
      log: this.log,
      now: () => this.ticks,
      inventory: () => this.triggers.inventory,
    });
    this.games.setProject(options.games ?? NO_GAMES);
    this.practice = new PracticePlayers({
      world: this.world,
      shapes: this.shapes,
      functions: this.functions,
      log: this.log,
      now: () => this.ticks,
      area: (id) => {
        const view = this.games.areas().find((one) => one.id === id);
        return view?.min == null || view.max == null ? undefined : { min: view.min, max: view.max };
      },
      playerPosition: () => this.player.position,
      teleportPlayer: (pos) => {
        this.player.teleport(pos);
        this.teleported = true;
      },
      blockName: (id) => this.nameOf(id),
      died: (victim, killer) => this.playerDeath(victim, killer),
    });
    const games = this.functions.state.games;
    this.commandBlocksNow = new CommandBlockEngine({
      world: this.world,
      log: this.log,
      trace: this.traceNow,
      now: () => this.ticks,
      run: (command, at) =>
        this.functions.runLine(command, { as: null, at, quiet: true }).result === 'ran',
      rule: (name) => games.rule(name),
      // The target's rule names are set with the files (`games.rules`), so they are read late.
      get knownRules() {
        return games.rules.known;
      },
      effect: (effect) => this.emit({ type: 'effect', effect }),
      // A travelling signal powers a command block (B902, R19), and a comparator reads it.
      signal: (pos) =>
        this.target.redstone === undefined
          ? undefined
          : this.withRedstone((engine) => engine.powered?.(pos) === true),
      outputChanged: (pos) => this.withRedstone((engine) => engine.dataChanged?.(pos)),
    });
    this.redstoneProject = this.readRedstoneProject();
    this.redstoneNow = this.makeRedstone();
    this.redstoneFacts = this.target.redstone;
    this.wireGameEvents();
    this.setTemplateData(options.templateData ?? new Map());
    this.parity2.commands.useFunctions({
      runLine: (line) => this.functions.runChatLine(line),
      runFunction: (id, args, origin) => this.functions.runFunction(id, { args, origin }).answer,
    });
  }

  /** The redstone engine of the area (B902): its signals, strengths, moving pistons and trace. */
  get redstone(): RedstoneEngine {
    return this.redstoneNow;
  }

  /** Runs `then` with the block changes it makes told to the engine as made by `cause` (R39). */
  private causedBy<T>(cause: RedstoneChangeCause, then: () => T): T {
    const was = this.changeCause;
    this.changeCause = cause;
    try {
      return then();
    } finally {
      this.changeCause = was;
    }
  }

  /** One command has run (B1095): the engine settles its changes before the next command. */
  private commandRan(): void {
    const engine = this.redstoneNow as RedstoneEngine | undefined;
    if (engine === undefined || this.redstoneBusy > 0) return;
    this.withRedstone(() => engine.commandDone?.());
  }

  /** Runs `then` on the engine without telling the engine of its own changes. */
  private withRedstone<T>(then: (engine: RedstoneEngine) => T): T {
    this.redstoneBusy += 1;
    try {
      return then(this.redstoneNow);
    } finally {
      this.redstoneBusy -= 1;
    }
  }

  /** Runs one phase of the redstone tick. */
  private redstonePhase(phase: RedstonePhaseName): void {
    // A frame falls at its check in the entities phase (R43): its sound is played here.
    const frames = phase === 'entities' ? this.redstoneNow.frames?.() : undefined;
    this.withRedstone((engine) => engine.tick(phase));
    if (frames !== undefined && frames.length > 0) this.framesFell(frames);
  }

  /** Plays the `fall` sound of each of `frames` that no longer hangs (B1091). */
  private framesFell(frames: readonly HandItemFrame[]): void {
    const facts = this.frameFacts();
    if (facts === undefined) return;
    for (const frame of frames) {
      if (this.redstoneNow.frameAt?.(frame.pos, frame.facing) !== undefined) continue;
      const sound = frameSound(facts, 'fall', frame);
      if (sound !== undefined) {
        this.frameSoundOf({ action: 'fall', sound, at: framePoint(frame, facts.offset) });
      }
    }
  }

  /** Item frames by hand (`PreviewFacts.frames`), once Minecraft's measured facts are in. */
  private frameFacts() {
    return this.stateFactsNow.facts?.frames;
  }

  /** The redstone facts indexed for the frames' hanging rule; `undefined` without them. */
  private frameIndex(): RedstoneFactsIndex | undefined {
    const facts = this.target.redstone;
    if (facts === undefined) return undefined;
    if (this.frameIndexNow?.facts !== facts) this.frameIndexNow = new RedstoneFactsIndex(facts);
    return this.frameIndexNow;
  }

  /** Plays a frame action's sound at its point (B1164's sound path). */
  private frameSoundOf(outcome: FrameHandOutcome): void {
    if (outcome.sound === undefined) return;
    this.emit({
      type: 'effect',
      effect: {
        kind: 'sound',
        id: `minecraft:${outcome.sound}`,
        ...(outcome.at === undefined ? {} : { position: outcome.at }),
      },
    });
  }

  /** Says a line about item frames once in the area's life (B1091). */
  private sayFrameOnce(key: string, what: string): void {
    if (this.frameSaid.has(key)) return;
    this.frameSaid.add(key);
    this.log.onlyInMinecraft(what);
  }

  /**
   * Whether the frame facts are in; says once why a frame cannot be used by hand without them.
   */
  private frameHandReady(): boolean {
    if (this.frameFacts() !== undefined && this.target.redstone !== undefined) return true;
    this.sayFrameOnce(
      'facts',
      "item frames hung and used by hand (here they wait for Minecraft's measured block facts: set up your Minecraft folder)",
    );
    return false;
  }

  /** After a hand action on a frame: its sound, and RL18's line once. */
  private frameDone(outcome: FrameHandOutcome): void {
    this.frameSoundOf(outcome);
    if (outcome.action === 'fill' || outcome.action === 'empty' || outcome.action === 'take_down') {
      this.sayFrameOnce(
        'creative',
        "an item frame using up the item put in, and dropping it or itself when taken out or down (here the hand is a creative player's: nothing is used up or dropped)",
      );
    }
  }

  /**
   * A frame item used on a face (B1091, ADR 0138 D20 as amended): the frame hangs in the cell in
   * front when R41's rule lets it and no frame hangs on that face. The block's own use came
   * first (as Try it runs it); a block whose use Try it does not run lets the frame hang there
   * without sneaking, which is said once.
   */
  private hangFrameFrom(action: Extract<PlayerAction, { type: 'use' }>, glow: boolean): void {
    if (!this.frameHandReady()) return;
    const facts = this.frameFacts();
    const index = this.frameIndex();
    if (facts === undefined || index === undefined) return;
    const behind = this.world.get(action.pos);
    const cell = adjacentPos(action.pos, action.face);
    if (behind === null || !this.world.inBounds(cell)) {
      this.log.info('An item frame hangs on a block; there is none to hang it on there.');
      return;
    }
    const front = this.world.get(cell);
    const frontBoxes =
      front === null
        ? []
        : this.blockCatalogue
            .collision(front)
            .map((box) => box.map((n) => n * 16) as unknown as ShapeBox);
    const taken = this.redstoneNow.frameAt?.(cell, action.face) !== undefined;
    let hangs = taken
      ? false
      : index.frameHangs(behind, action.face, this.stateFactsNow.facts, frontBoxes);
    if (hangs === undefined) {
      // A block Minecraft's facts do not measure (a project's own): it hangs on a solid face.
      this.sayFrameOnce(
        `unmeasured:${behind.name}`,
        `whether an item frame hangs on ${this.nameOf(behind.name)} is known only in Minecraft (here it hangs on any face of it)`,
      );
      hangs = frontBoxes.length === 0;
    }
    if (!hangs) {
      this.log.info(
        taken
          ? 'An item frame already hangs there.'
          : 'An item frame cannot hang there: the game would not let it.',
      );
      return;
    }
    if (!this.player.sneaking) {
      this.sayFrameOnce(
        'plain-use',
        'a frame item used on a block with a use of its own (a barrel, a cake, a note block) uses the block unless you sneak; here a block whose use the preview does not run takes the frame',
      );
    }
    const outcome = this.withRedstone((engine) =>
      hangFrameByHand(engine, facts, cell, action.face, glow, { sneaking: this.player.sneaking }),
    );
    this.frameDone(outcome);
  }

  /** Uses the frame on `facing` in the cell `pos` with the hand's item (B1091). */
  private useFrame(action: Extract<PlayerAction, { type: 'useFrame' }>): void {
    if (!this.frameHandReady()) return;
    const facts = this.frameFacts();
    if (facts === undefined) return;
    const outcome = this.withRedstone((engine) =>
      useFrameByHand(engine, facts, action.pos, action.facing, action.item, {
        sneaking: this.player.sneaking,
      }),
    );
    this.frameDone(outcome);
  }

  /** Hits the frame on `facing` in the cell `pos` (B1091). */
  private hitFrame(action: Extract<PlayerAction, { type: 'hitFrame' }>): void {
    if (!this.frameHandReady()) return;
    const facts = this.frameFacts();
    if (facts === undefined) return;
    const outcome = this.withRedstone((engine) =>
      hitFrameByHand(engine, facts, action.pos, action.facing, {
        sneaking: this.player.sneaking,
      }),
    );
    this.frameDone(outcome);
  }

  /**
   * The nearest item frame the ray meets within `reach` (its measured box, R41), with the hit
   * as a pick of the block it hangs on; `null` for none or without the frame facts.
   */
  private pickFrame(
    eye: Vec3,
    direction: Vec3,
    reach: number,
  ): { readonly frame: HandItemFrame; readonly block: PickResult } | null {
    const frames = this.redstoneNow.frames?.() ?? [];
    const facts = frames.length === 0 ? undefined : this.frameFacts();
    if (facts === undefined) return null;
    let best: { frame: HandItemFrame; t: number } | null = null;
    for (const frame of frames) {
      const px = frameBoxInCell(facts.box, frame.facing);
      const box: Box = [
        frame.pos.x + px[0] / 16,
        frame.pos.y + px[1] / 16,
        frame.pos.z + px[2] / 16,
        frame.pos.x + px[3] / 16,
        frame.pos.y + px[4] / 16,
        frame.pos.z + px[5] / 16,
      ];
      const t = rayHitsBox(eye, direction, box, reach);
      if (t !== null && (best === null || t < best.t)) best = { frame, t };
    }
    if (best === null) return null;
    const len = Math.hypot(direction.x, direction.y, direction.z) || 1;
    const point = {
      x: eye.x + (direction.x / len) * best.t,
      y: eye.y + (direction.y / len) * best.t,
      z: eye.z + (direction.z / len) * best.t,
    };
    const pos = frameSupport(best.frame);
    return {
      frame: best.frame,
      block: {
        pos,
        face: best.frame.facing,
        hit: { x: point.x - pos.x, y: point.y - pos.y, z: point.z - pos.z },
        point,
        distance: best.t,
        box: 0,
      },
    };
  }

  /** The project's blocks for the engine, from the current files (F10). */
  private readRedstoneProject(): RedstoneProjectBlocks {
    return projectRedstoneBlocks(this.files, this.screens, (pos, on) => {
      // The block's events change the world as any action does: those changes are told.
      const busy = this.redstoneBusy;
      this.redstoneBusy = 0;
      try {
        this.triggers.signalChanged(pos, on);
      } finally {
        this.redstoneBusy = busy;
      }
    });
  }

  /** A redstone engine over the area with the target's facts (none without them). */
  /**
   * Hands the player's and the mobs' movement to the redstone engine's sculk sensors (R48, R49;
   * B1089b), by the target's `vibrations.stepCadence`; again whenever the engine is remade.
   */
  private wireGameEvents(): void {
    const cadence = this.target.redstone?.vibrations?.stepCadence;
    this.steps.setEvents(
      (name, at, under) => this.redstoneNow.gameEvent?.(name, at, this.playerSource(), under),
      cadence === undefined ? undefined : { walk: cadence.walk, swim: cadence.swim },
    );
    this.mobSteps = new MobSteps(cadence?.mob ?? 0);
  }

  /** The player as the source of a game event (sneaking silences some, R48). */
  private playerSource(): RedstoneGameEventSource {
    return { kind: 'player', sneaking: this.player.sneaking };
  }

  /** A game event the player's use of a block or an item sends at `at` (R48, B1089b). */
  private playerEvent(name: string, at: Vec3): void {
    this.redstoneNow.gameEvent?.(name, at, this.playerSource());
  }

  /**
   * A vanilla container opened or closed by hand (R48): a chest, a trapped, ender or copper
   * chest, a barrel or a shulker box sends `container_open` or `container_close` at its centre,
   * a double chest at both halves; other screens (a furnace, a crafting table) send none.
   */
  private containerEvent(name: 'container_open' | 'container_close', pos: BlockPos): void {
    const state = this.world.get(pos);
    if (state === null || !sendsContainerEvents(state.name)) return;
    const halves = vanillaChestHalves(this.world, pos, state) ?? [pos];
    for (const half of halves) this.playerEvent(name, centreOf(half));
  }

  /**
   * Food or a drink used (R48): `eat` or `drink` and `item_interact_finish` go out
   * {@link CONSUME_EVENT_TICKS} later from where the player is then (the preview uses it up at
   * once).
   */
  private finishUse(name: 'eat' | 'drink'): void {
    const tick = this.ticks + CONSUME_EVENT_TICKS;
    this.laterEvents.push({ tick, name }, { tick, name: 'item_interact_finish' });
  }

  /** Sends the player's later events whose tick has come. */
  private sendLaterEvents(): void {
    if (this.laterEvents.length === 0) return;
    const due = this.laterEvents.filter((one) => one.tick <= this.ticks);
    if (due.length === 0) return;
    this.laterEvents = this.laterEvents.filter((one) => one.tick > this.ticks);
    for (const one of due) this.playerEvent(one.name, this.player.position);
  }

  private makeRedstone(): RedstoneEngine {
    const project: RedstoneProjectBlocks = {
      emit: (state) => this.redstoneProject.emit?.(state),
      listens: (state) => this.redstoneProject.listens?.(state) === true,
      machine: (state) => this.redstoneProject.machine?.(state) === true,
      containerSlots: (state) => this.redstoneProject.containerSlots?.(state),
      powerChanged: (pos, on) => this.redstoneProject.powerChanged?.(pos, on),
      // ADR 0149 D4 (B1212): the project's dispense behaviours on a target that has them.
      dispense: () => this.dispenseHost(),
    };
    return createRedstoneEngine({
      facts: this.target.redstone,
      world: this.world,
      startTick: this.ticks,
      log: {
        info: (text) => this.log.info(text),
        onlyInMinecraft: (what) => this.log.onlyInMinecraft(what),
      },
      maxStackOf: (item) => this.triggers.stackSizeOf(item),
      entities: () => this.redstoneEntities(),
      timeOfDay: () => this.traders.timeOfDay,
      positionOf: (actor) =>
        actor.kind === 'player' ? this.player.position : this.entities.entity(actor.id)?.position,
      project,
      // Item frames' hanging rule and checks read Minecraft's measured facts (B1091).
      previewFacts: () => this.stateFactsNow.facts,
    });
  }

  /** The dispense behaviours read from the current files, once per set of files (B1212). */
  private dispenseNow: { files: SimFiles; host: DispenseHost | undefined } | undefined;

  /**
   * What dispensers and droppers do with an item (ADR 0149 D4): the project's behaviours over
   * the target's, and the block an item places (a project block, or Minecraft's default state once
   * the preview facts are loaded); `undefined` on a target without dispense behaviours.
   */
  private dispenseHost(): DispenseHost | undefined {
    if (this.dispenseNow?.files === this.files) return this.dispenseNow.host;
    const book = readDispenseBook(
      this.files,
      this.target.items?.dispenseBehaviours,
      this.target.folders.dataSince?.dispense_behavior,
    );
    const host: DispenseHost | undefined =
      book === undefined
        ? undefined
        : {
            book,
            blockOf: (item) => {
              const id = this.blockCatalogue.blockOfItem(item) ?? item;
              const own = this.blockCatalogue.get(id);
              if (own !== undefined) return own.defaultState;
              if (!id.startsWith('minecraft:')) return null;
              const rows = this.stateFactsNow.properties?.(id);
              if (rows !== undefined) return { name: id, properties: rows.defaults };
              return this.stateFactsNow.facts === undefined ? undefined : null;
            },
          };
    this.dispenseNow = { files: this.files, host };
    return host;
  }

  /** The player, the mobs and the vehicles as things that press plates and trip strings. */
  private redstoneEntities(): RedstoneEntity[] {
    const out: RedstoneEntity[] = [];
    if (this.games.mayTouch()) out.push({ kind: 'player', box: this.player.box });
    for (const box of this.entities.boxes()) out.push({ kind: 'mob', box });
    for (const box of this.vehicles.boxes()) out.push({ kind: 'mob', box });
    // Things summoned by commands (an armour stand, a dropped item, an arrow) press plates too;
    // those the engine runs (B1084) it feels itself.
    const engineRuns = this.runsThings();
    for (const thing of this.functions.state.games.things.values()) {
      if (engineRuns && ENGINE_THINGS[thing.type] !== undefined) continue;
      const size =
        THING_SIZES[thing.type] ?? (NOT_PRESSING.has(thing.type) ? undefined : THING_SIZE);
      if (size === undefined) continue;
      const half = size.width / 2;
      const { x, y, z } = thing.pos;
      out.push({
        kind:
          thing.type === 'minecraft:item'
            ? 'item'
            : thing.type === 'minecraft:arrow'
              ? 'arrow'
              : 'mob',
        box: [x - half, y, z - half, x + half, y + size.height, z + half],
      });
    }
    return out;
  }

  /** Whether the engine runs summoned things itself (the target's `things` facts, B1084). */
  private runsThings(): boolean {
    return this.target.redstone?.things !== undefined && this.redstoneNow.summon !== undefined;
  }

  /**
   * Before the engine's entities phase (B1084): summoned items, arrows, minecarts, lit TNT and
   * lightning go to the engine, things taken out (`kill`) leave it, and a mob gone since the last
   * tick (hit, or `kill`ed) leaves its body for `things.mobBodyTicks` (R37).
   */
  private thingsToEngine(): void {
    if (!this.runsThings()) return;
    const engine = this.redstoneNow;
    const things = this.functions.state.games.things;
    for (const [id, engineId] of [...this.engineThings]) {
      if (things.has(id)) continue;
      this.engineThings.delete(id);
      this.withRedstone(() => engine.removeThing?.(engineId));
    }
    for (const thing of things.values()) {
      const kind = ENGINE_THINGS[thing.type];
      if (kind === undefined || this.engineThings.has(thing.id)) continue;
      const motion = motionOf(thing.data);
      const fuse = thing.data.fuse;
      const item = kind === 'item' ? itemOf(thing.data) : undefined;
      const made = this.withRedstone(() =>
        engine.summon?.({
          id: `thing-${thing.id}`,
          kind,
          pos: { ...thing.pos },
          ...(motion === undefined ? {} : { motion }),
          ...(typeof fuse === 'number' ? { fuse } : {}),
          ...(item === undefined ? {} : { item }),
        }),
      );
      if (made !== undefined) this.engineThings.set(thing.id, made);
    }
    const boxes = new Map<number, Box>();
    for (const mob of this.entities.entities()) boxes.set(mob.id, mob.box);
    for (const [id, box] of this.mobBoxes) {
      if (!boxes.has(id)) this.withRedstone(() => engine.bodyLeft?.(box));
    }
    this.mobBoxes = boxes;
  }

  /**
   * After the engine's entities phase (B1084): the things it runs take their new places, and the
   * ones it is done with (lit TNT that exploded, a bolt that struck) are gone.
   */
  private thingsFromEngine(): void {
    if (this.engineThings.size === 0) return;
    const views = new Map((this.redstoneNow.thingViews?.() ?? []).map((one) => [one.id, one]));
    const things = this.functions.state.games.things;
    for (const [id, engineId] of [...this.engineThings]) {
      const thing = things.get(id);
      const view = views.get(engineId);
      if (thing === undefined) continue;
      if (view === undefined) {
        this.engineThings.delete(id);
        things.delete(id);
        this.functions.state.tags.delete(mobUuid(id));
        continue;
      }
      thing.pos = { ...view.pos };
    }
  }

  /**
   * Whether the engine runs the block at `pos` (a vanilla part, or a project block that gives or
   * hears a signal); not a command block, whose Power tool toggle stays its own (B744).
   */
  private redstonePart(pos: BlockPos): boolean {
    const state = this.world.get(pos);
    if (state === null || this.target.redstone === undefined) return false;
    if (commandBlockKind(state.name) !== undefined) return false;
    if (state.name.startsWith('minecraft:')) {
      return partProperties(this.target.redstone, state.name) !== undefined;
    }
    return (
      this.redstoneProject.emit?.(state) !== undefined ||
      this.redstoneProject.listens?.(state) === true
    );
  }

  /**
   * Sets blocks as land coming in, not as changes (B1093): `fill` sets them (a generated
   * ground's later stage, put in cell by cell so the mobs and everything else stay). The redstone
   * engine notes each block and wakes nothing, so the water and lava of the land stay still as in
   * a world the game loads or generates; the parts among the cells settle once at the end, as a
   * ground's do. Only a real change (a player, a command, a piston, a bucket) makes them flow.
   */
  loadQuietly<T>(fill: () => T): T {
    if (this.landLoaded !== null) return fill();
    const loaded: BlockPos[] = [];
    this.landLoaded = loaded;
    try {
      return fill();
    } finally {
      this.landLoaded = null;
      if (loaded.length > 0) this.withRedstone((engine) => engine.settle?.(loaded));
    }
  }

  /**
   * Settles the redstone parts of the whole area at once (a ground or template placed). A
   * ground's item frames hang quietly first (R35), so the parts settle with them in place.
   */
  private settleRedstone(frames: readonly RedstoneItemFrame[] = []): void {
    const parts: BlockPos[] = [];
    for (const { pos } of this.world.blocks()) parts.push(pos);
    this.withRedstone((engine) => {
      engine.reset?.();
      for (const frame of frames) engine.hangFrame?.(frame, { quiet: true });
      engine.settle?.(parts);
    });
  }

  /**
   * Runs a function now as and at the player (the Function editor's "Run in Try it", B606),
   * with macro arguments when it has macro lines.
   */
  runFunction(id: string, args?: Readonly<Record<string, Json>>): FunctionRun {
    return this.causedBy('command', () =>
      this.functions.runFunction(id, args === undefined ? {} : { args: { ...args } }),
    );
  }

  /**
   * Vanilla's data files for the evaluators, given after the area is made (B613: Try it reads
   * them from the jar cache once it opens), or `undefined` to read the project's files only.
   */
  setVanillaData(vanillaData: DataLookup | undefined): void {
    this.vanillaData = vanillaData;
    this.evalNow = null;
  }

  /**
   * An item modifier on a stack (B727's `item modify`) through the loot evaluator, or
   * `undefined` when the modifier is not a compound, a list or an id.
   */
  private modifyItem(
    modifier: Json,
    stack: ItemStack,
  ): { stack: ItemStack; unsupported: string[] } | undefined {
    if (typeof modifier !== 'string' && (modifier === null || typeof modifier !== 'object')) {
      return undefined;
    }
    const ctx = this.evalContext();
    const situation: Situation = {
      // The game's context set for an item modifier run by a command (once `command`, before Mojang split it in two).
      context: 'minecraft:command_modifier',
      position: [this.player.position.x, this.player.position.y, this.player.position.z],
      dimension: 'minecraft:overworld',
      weather: { raining: false, thundering: false },
      time: { clock: 'minecraft:overworld', ticks: this.traders.timeOfDay },
    };
    const result = applyItemModifier(
      modifier as JsonObject | readonly Json[] | string,
      {
        id: stack.id,
        count: stack.count,
        ...(stack.components === undefined ? {} : { components: stack.components }),
      },
      situation,
      ctx,
    );
    const after = result.item;
    return {
      stack: {
        id: after.id,
        count: after.count,
        ...(after.components === undefined || Object.keys(after.components).length === 0
          ? {}
          : { components: after.components }),
      },
      unsupported: result.unsupported.map(unsupportedWords),
    };
  }

  /** What the evaluators read: the project's files over vanilla's, the area's seed (B606). */
  private evalContext(): EvalContext {
    if (this.evalNow?.files === this.files) return this.evalNow.ctx;
    const project = filesLookup(this.files);
    const lookup =
      this.vanillaData === undefined ? project : layeredLookup(project, this.vanillaData);
    const tagsFolder = this.target.folders.data.tags;
    const ctx: EvalContext = {
      random: new SimRandom(0x51ed270b),
      lookup,
      resolveTag: createTagResolver(lookup, { tagsFolder }),
      types: { folders: this.target.folders } as unknown as TargetFacts,
    };
    this.evalNow = { files: this.files, ctx };
    return ctx;
  }

  private tryPredicate(
    id: string,
    situation: Situation,
  ): { answer: 'yes' | 'no' | 'unknown'; why: string[] } | undefined {
    const ctx = this.evalContext();
    const file = ctx.lookup(this.target.folders.data.predicate, id);
    if (file === undefined) return undefined;
    const result = testPredicate(file, situation, ctx);
    return { answer: result.answer, why: result.unsupported.map(unsupportedWords) };
  }

  /** The project's vehicles and boats (B540). */
  private vehicleTypes(): VehicleCatalogue {
    return withBoats(
      buildVehicleCatalogue(this.files, this.target, (text, origin) => this.log.info(text, origin)),
      readBoats(this.files, this.target),
    );
  }

  private ruleBooksNow: readonly RuleBookInfo[] = [];

  private ruleNameOf(book: string, key: string): string | undefined {
    return this.ruleBooksNow.find((one) => one.id === book)?.rules.find((rule) => rule.key === key)
      ?.name;
  }

  private buildBlocks(): BlockCatalogue {
    const catalogue = buildCatalogue(this.files, this.target, this.log, {
      ...(this.vanillaBlockstates === undefined
        ? {}
        : { vanillaBlockstates: this.vanillaBlockstates }),
      // Command blocks act in the preview (B744): they are no props for looks only.
      quietProps: (id) => this.groundIds.has(id) || commandBlockKind(id) !== undefined,
    });
    // Project fluids' liquid blocks (B483).
    addFluidBlocks(catalogue, readFluids(this.files, this.target));
    catalogue.setStateFacts(this.stateFactsNow);
    return catalogue;
  }

  /** The ground the area was last loaded with (B405). */
  get ground(): GroundKind {
    return this.groundKind;
  }

  /**
   * Replaces the whole area with a ground (B405, ADR 0087 D1): blocks, mobs, timers, the open
   * screen and the trace go, the ground's blocks come in, and the player stands on the surface
   * at the centre. Vanilla states become props through the catalogue (unknown properties
   * dropped, missing ones set to their defaults); blocks neither the project nor Minecraft has
   * (another mod's) are left out with a line. "Clear the area" later brings this ground back.
   */
  loadGround(
    kind: GroundKind,
    ground: GroundWithFrames = emptyGround(),
    extras?: GroundExtras,
  ): GroundLoadResult {
    // A save's frames go to the engine as a ground's own do (B1160's seam, B1170).
    if (extras !== undefined && extras.frames.length > 0) {
      ground = { ...ground, frames: [...(ground.frames ?? []), ...extras.frames] };
    }
    this.groundKind = kind;
    // A games ground (B558) takes the plan `games.prepare` gave it: its corner in the world.
    this.games.groundLoaded(kind);
    this.groundBlocks = ground;
    const ids = new Set<string>();
    for (const text of ground.palette) {
      const id = groundState(text).name;
      if (id.startsWith('minecraft:') && id !== GROUND_AIR) ids.add(id);
    }
    this.groundIds = ids;
    // A save's block entities and mobs go in before the redstone settles, so the parts read
    // them as they settle (a comparator's saved `OutputSignal` among them, B1169b).
    const result = this.fillGround(
      extras === undefined
        ? undefined
        : () =>
            applyGroundExtras(
              {
                log: this.log,
                setBlockEntity: (pos, data) => this.world.setBlockEntity(pos, data),
                spawnMob: (mob) =>
                  this.entities.spawn(mob.type, {
                    pos: {
                      x: Math.floor(mob.position.x),
                      y: Math.floor(mob.position.y) - 1,
                      z: Math.floor(mob.position.z),
                    },
                    face: 'up',
                  }).spawned,
              },
              extras,
            ),
    );
    // The redstone settles a loaded ground as it stands (comparators keep their saved output),
    // so each container brought in is a change of its data: a comparator beside a chest whose
    // saved output is out of date reads it on its own timing, as after an item put in by hand.
    if (extras !== undefined) {
      this.withRedstone((engine) => {
        for (const { pos } of extras.blockEntities) engine.dataChanged?.(pos);
      });
    }
    this.traceNow.clear();
    if (kind !== 'grid') {
      if (result.props > 0) {
        this.log.onlyInMinecraft(
          `The ground's Minecraft blocks (${result.props} kind${result.props === 1 ? '' : 's'}) are props here: drawn and solid, nothing more`,
        );
      }
      if ([...ids].some((id) => this.blockCatalogue.isLiquid({ name: id, properties: {} }))) {
        this.log.onlyInMinecraft('You walk through water and lava as through air');
      }
      for (const [id, count] of result.leftOut) {
        this.log.info(
          `${count} block${count === 1 ? '' : 's'} of ${id} ${count === 1 ? 'was' : 'were'} left out: neither your project nor Minecraft has that block.`,
        );
      }
    }
    return result;
  }

  /**
   * Empties the area and fills it with the current ground; `extras` (a save's block entities and
   * mobs) runs once the blocks are in, before the redstone settles.
   */
  private fillGround(extras?: () => void): GroundLoadResult {
    // The engine is not told block by block: the ground settles once when it is in (B902).
    this.filling = true;
    let result: GroundLoadResult;
    try {
      result = this.fillGroundNow();
      extras?.();
    } finally {
      this.filling = false;
    }
    this.settleRedstone(this.groundBlocks.frames ?? []);
    return result;
  }

  private fillGroundNow(): GroundLoadResult {
    this.scripts?.resync();
    this.screenNow = null;
    this.vehicles.clear();
    this.timers.clear();
    this.entities.clear();
    this.world.clear();
    this.triggers.clear();
    this.controls.clear();
    this.parity2.clear();
    this.parity3.clear();
    this.fluids.clear();
    this.traders.clear();
    this.mobs2.clear();
    this.functions.clear();
    this.games.clear();
    this.resetSeams();
    this.emit({ type: 'entities', entities: [] });
    const ground = this.groundBlocks;
    const { size } = ground;
    // One state per palette entry, through the catalogue.
    const { states, leftOutBySlot } = this.groundStates(ground);
    this.groundLaidKeys = states.map((state) => (state === null ? '' : stateKey(state)));
    const leftOut = new Map<string, number>();
    let blocks = 0;
    const sizeX = Math.min(size.x, this.world.sizeX);
    const sizeY = Math.min(size.y, this.world.sizeY);
    const sizeZ = Math.min(size.z, this.world.sizeZ);
    for (let y = 0; y < sizeY; y += 1) {
      for (let z = 0; z < sizeZ; z += 1) {
        for (let x = 0; x < sizeX; x += 1) {
          const slot = ground.blocks[(y * size.z + z) * size.x + x] as number;
          if (slot === 0) continue;
          const state = states[slot] ?? null;
          if (state === null) {
            const id = leftOutBySlot.get(slot);
            if (id !== undefined) leftOut.set(id, (leftOut.get(id) ?? 0) + 1);
            continue;
          }
          this.world.set({ x, y, z }, state);
          blocks += 1;
        }
      }
    }
    const start = this.surfaceStart();
    this.player.teleport(start);
    this.player.setFlying(false);
    return { blocks, props: this.groundIds.size, leftOut, start };
  }

  /** A ground's palette as states through the catalogue, and the slots no block answers. */
  private groundStates(ground: GroundBlocks): {
    states: (BlockState | null)[];
    leftOutBySlot: Map<number, string>;
  } {
    const leftOutBySlot = new Map<number, string>();
    const states = ground.palette.map((text, slot): BlockState | null => {
      if (slot === 0) return null;
      const parsed = groundState(text);
      if (parsed.name === GROUND_AIR) return null;
      const normal = this.blockCatalogue.normalise(parsed);
      if (normal === null) leftOutBySlot.set(slot, parsed.name);
      return normal;
    });
    return { states, leftOutBySlot };
  }

  /**
   * Reads the area's blocks again after the state facts changed (B1243): a vanilla block's
   * properties come from the facts once they are in, so a block placed before them would keep
   * the catalogue's earlier answer while the same block placed later took the facts'. A cell still
   * holding what the ground laid takes the ground's own text again (properties the earlier
   * catalogue did not know come back); any other block is normalised as it stands. Nothing is
   * woken: the cells are the same blocks, read as they would have been laid.
   */
  private restateBlocks(): void {
    const ground = this.groundBlocks;
    const laid = this.groundLaidKeys;
    const fresh = laid.length === 0 ? null : this.groundStates(ground).states;
    const keyOf = new Map<BlockState, string>();
    const key = (state: BlockState): string => {
      let known = keyOf.get(state);
      if (known === undefined) {
        known = stateKey(state);
        keyOf.set(state, known);
      }
      return known;
    };
    const normalOf = new Map<BlockState, BlockState>();
    const changes: { pos: BlockPos; state: BlockState }[] = [];
    const { size } = ground;
    for (const { pos, state } of this.world.blocks()) {
      let next: BlockState | undefined;
      if (fresh !== null && pos.x < size.x && pos.y < size.y && pos.z < size.z) {
        const slot = ground.blocks[(pos.y * size.z + pos.z) * size.x + pos.x] ?? 0;
        if (slot !== 0 && laid[slot] === key(state)) next = fresh[slot] ?? undefined;
      }
      if (next === undefined) {
        next = normalOf.get(state);
        if (next === undefined) {
          next = this.blockCatalogue.normalise(state) ?? state;
          normalOf.set(state, next);
        }
      }
      if (key(next) !== key(state)) changes.push({ pos, state: next });
    }
    if (fresh !== null) {
      this.groundLaidKeys = fresh.map((state) => (state === null ? '' : stateKey(state)));
    }
    if (changes.length === 0) return;
    this.filling = true;
    try {
      for (const change of changes) this.world.set(change.pos, change.state);
    } finally {
      this.filling = false;
    }
  }

  /** Feet on the highest block something can stand on in the centre column (or the floor). */
  private surfaceStart(): Vec3 {
    const x = Math.floor(this.world.sizeX / 2);
    const z = Math.floor(this.world.sizeZ / 2);
    let top = 0;
    for (let y = this.world.sizeY - 1; y >= 0; y -= 1) {
      const state = this.world.get({ x, y, z });
      if (state === null) continue;
      const boxes = this.blockCatalogue.collision(state);
      if (boxes.length === 0) continue;
      top = y + Math.max(...boxes.map((box) => box[4]));
      break;
    }
    return { x: x + 0.5, y: top, z: z + 0.5 };
  }

  /** The block catalogue of the current files. */
  get catalogue(): BlockCatalogue {
    return this.blockCatalogue;
  }

  /** The mob catalogue of the current files. */
  /** The item in hand as the last click had it (B1011: Try it's particles in the hand). */
  get heldItem(): string | undefined {
    return this.heldNow;
  }

  get mobs(): EntityCatalogue {
    return this.entityCatalogue;
  }

  /** The current lowered files. */
  get sourceFiles(): SimFiles {
    return this.files;
  }

  /** Ticks run since the source was made. */
  get ticksRun(): number {
    return this.ticks;
  }

  /** Buttons and plates waiting to let go. */
  get pendingTimers(): number {
    return this.timers.pending;
  }

  /** The log lines kept, oldest first. */
  get lines(): readonly SimLogLine[] {
    return this.logLines;
  }

  /** The "What happened" trace (B396): triggers, actions and "Only in Minecraft" entries. */
  get trace(): readonly TraceEntry[] {
    return this.traceNow.entries;
  }

  /** The simple hotbar inventory `give_item` fills (B396). */
  get inventory(): SimInventory {
    return this.triggers.inventory;
  }

  /** How trigger chances are decided now. */
  get chance(): ChanceMode {
    return this.triggers.chance;
  }

  /** A command block with what it did last (B744; the app's chip), or `undefined`. */
  commandBlockAt(pos: BlockPos): CommandBlockStatus | undefined {
    return this.commandBlocksNow.status(pos);
  }

  /** How many commands command blocks have run (B744). */
  get commandBlockRuns(): number {
    return this.commandBlocksNow.runs;
  }

  /** The displays, interactions and falling blocks commands summoned, as the view draws them (B744). */
  get things(): readonly ThingView[] {
    return thingViews(this.functions.state.games);
  }

  /**
   * The structure templates' own data by template id (B744): their `block_entities` are written
   * where `place template` and the games' templates put them.
   */
  setTemplateData(templates: ReadonlyMap<string, unknown>): void {
    this.templateFiles = templates;
    this.templateEntities = new Map();
    for (const [id, data] of templates) {
      const entities = readTemplateBlockEntities(data, parseSnbt);
      if (entities.length > 0) this.templateEntities.set(id, entities);
    }
  }

  /** `place template` (B558) and then the template's block entities (B744, K29). */
  private placeTemplate(
    id: string,
    corner: BlockPos,
    origin: SimOrigin | undefined,
    options: PlaceOptions = {},
  ): number | undefined {
    // A template's blocks and item frames wake nothing (R35): a comparator reads a frame only
    // after a neighbour update reaches it.
    const quiet = this.placingQuietly;
    this.placingQuietly = true;
    let placed: number | undefined;
    try {
      placed = this.games.placeTemplate(id, corner, origin, options);
    } finally {
      this.placingQuietly = quiet;
    }
    if (placed === undefined) return placed;
    // The frames hang where the template's own layout puts them, turned and mirrored with it.
    const place = {
      ...(options.rotation === undefined ? {} : { rotation: options.rotation }),
      ...(options.mirror === undefined ? {} : { mirror: options.mirror }),
    };
    for (const frame of framesFromTemplate(this.templateFiles.get(id), corner, place)) {
      this.withRedstone((engine) => engine.hangFrame?.(frame, { quiet: true }));
    }
    for (const one of this.templateEntities.get(id) ?? []) {
      const shift = turned(one.pos, options.rotation, options.mirror);
      const pos = { x: corner.x + shift.x, y: corner.y + shift.y, z: corner.z + shift.z };
      if (this.world.get(pos) === null) continue;
      const known = this.world.blockEntity(pos) ?? {};
      this.world.setBlockEntity(pos, { ...known, ...(structuredClone(one.data) as JsonObject) });
      this.withRedstone((engine) => engine.dataChanged?.(pos));
    }
    return placed;
  }

  /** Rolls a loot table with the preview's own loot (B744's `loot` and containers, K27). */
  private rollTable(
    id: string,
    situation: Situation,
  ): { stacks: ItemStack[]; unsupported: string[] } | undefined {
    const ctx = this.evalContext();
    const file = ctx.lookup(this.target.folders.data.loot_table, id);
    if (file === undefined) return undefined;
    const roll = rollLoot(file, situation, ctx);
    return {
      stacks: roll.stacks.map((stack) => {
        const components: Record<string, Json> = { ...(stack.components ?? {}) };
        if (stack.enchantments !== undefined && Object.keys(stack.enchantments).length > 0) {
          components['minecraft:enchantments'] = { ...stack.enchantments };
        }
        return {
          id: stack.id,
          count: stack.count,
          ...(Object.keys(components).length === 0 ? {} : { components }),
        };
      }),
      unsupported: roll.unsupported.map(unsupportedWords),
    };
  }

  /**
   * A block whose kept data holds items (a chest, barrel, ...): its loot table is rolled the first
   * time it is opened (K27), and its items said in words. `undefined` for any other block.
   */
  private openContainerData(pos: BlockPos, state: BlockState): string | undefined {
    const data = this.world.blockEntity(pos);
    if (data === undefined || !holdsData(state.name)) return undefined;
    const name = this.nameOf(state.name);
    const size = containerSize(state.name);
    const pending = pendingLootTable(data);
    if (pending !== undefined) {
      const situation: Situation = {
        context: 'minecraft:chest',
        position: [pos.x + 0.5, pos.y + 0.5, pos.z + 0.5],
        dimension: 'minecraft:overworld',
        weather: { raining: false, thundering: false },
        time: { clock: 'minecraft:overworld', ticks: this.traders.timeOfDay },
      };
      const unpacked = unpackLootTable(data, size, (table) => {
        const roll = this.rollTable(table, situation);
        for (const why of roll?.unsupported ?? []) this.log.onlyInMinecraft(why);
        return roll?.stacks;
      });
      if (unpacked !== undefined && unpacked.stacks === undefined) {
        this.log.onlyInMinecraft(`the loot table ${unpacked.table} (no file of it is known here)`);
      } else if (unpacked !== undefined) {
        this.log.info(`${name} rolled its loot table ${unpacked.table} as you opened it.`);
      }
    }
    if (data.Items === undefined && pending === undefined) return undefined;
    const words = itemsWords(containerItems(data), (id) => this.itemName(id));
    return `${name} holds ${words}.`;
  }

  /** Falling blocks fall and land (B744). */
  private tickThings(): void {
    const games = this.functions.state.games;
    if (games.things.size === 0) return;
    let falling = false;
    for (const thing of games.things.values()) {
      if (thing.type === FALLING_BLOCK) {
        falling = true;
        break;
      }
    }
    if (!falling) return;
    tickThings(games, this.world, (pos, block) => {
      const normal = this.blockCatalogue.normalise(block);
      return normal !== null && this.world.set(pos, normal);
    });
  }

  /**
   * You hit or used a thing (B744): an interaction keeps who it was (`attack` or `interaction`)
   * and the project's advancements for hitting or using one are granted.
   */
  private touchThing(id: number, how: 'attack' | 'interaction'): void {
    const games = this.functions.state.games;
    const thing = games.things.get(id);
    if (thing === undefined || thing.type !== INTERACTION) return;
    touchInteraction(thing, how, PLAYER, PREVIEW_PLAYER_UUID, this.ticks);
    this.log.info(how === 'attack' ? 'You hit the interaction.' : 'You used the interaction.');
    const trigger =
      how === 'attack' ? 'minecraft:player_hurt_entity' : 'minecraft:player_interacted_with_entity';
    for (const advancement of this.functions.projectAdvancements()) {
      for (const [criterion, one] of Object.entries(advancement.triggers ?? {})) {
        if (one.trigger !== trigger) continue;
        if (!entityConditionMatches(one.conditions.entity, INTERACTION, this.log)) continue;
        this.functions.runLine(
          `advancement grant ${PREVIEW_PLAYER_NAME} only ${advancement.id} ${criterion}`,
          { as: null, quiet: true },
        );
      }
    }
  }

  /** `always` ("Run every time"), `never` or `random` (seeded) for trigger chances. */
  setChanceMode(mode: ChanceMode): void {
    this.triggers.setChanceMode(mode);
  }

  /** The project's rule books, to name the rule behind each plain action (B396). */
  setRuleBooks(books: readonly RuleBookInfo[]): void {
    this.ruleBooksNow = books;
    this.triggers.setRuleBooks(books);
  }

  /** The screen the player has open, or `null` (B398). */
  get screen(): OpenScreen | null {
    return this.screenNow;
  }

  /** A display name for an item or block id, as the trace names it (the inventory row). */
  itemName(id: string): string {
    return this.triggers.nameOfItem(id);
  }

  /**
   * Closes the open screen (B398): the block's `open` property goes back and the container's
   * `on_close` fires. Nothing happens without an open screen.
   */
  closeScreen(): void {
    const screen = this.screenNow;
    if (screen === null) return;
    this.screenNow = null;
    this.screenItems.closed();
    const state = this.world.get(screen.pos);
    if (state === null || state.name !== screen.block) return;
    if (state.properties.open === 'true') {
      this.world.set(screen.pos, {
        name: state.name,
        properties: { ...state.properties, open: 'false' },
      });
    }
    this.blockSound(this.world.get(screen.pos), 'close', screen.pos);
    this.containerEvent('container_close', screen.pos);
    this.triggers.blockClosed(screen.pos);
  }

  /** Minecraft's measured state facts the area uses (B1160); none until {@link setStateFacts}. */
  get stateFacts(): VanillaStateFacts {
    return this.stateFactsNow;
  }

  /**
   * Takes Minecraft's measured state facts (plugin API 1.47.0's `PreviewFacts`, loaded by the
   * app with `Target.loadPreviewFacts`), or forgets them with `undefined`. The catalogue keeps
   * them; what uses them comes with the briefs after B1160.
   */
  setStateFacts(facts: PreviewFacts | VanillaStateFacts | undefined): void {
    if (facts === this.stateFactsGiven) return;
    this.stateFactsGiven = facts;
    this.stateFactsNow =
      facts === undefined
        ? NO_STATE_FACTS
        : 'blockStates' in facts
          ? fromPreviewFacts(facts)
          : facts;
    this.blockCatalogue.setStateFacts(this.stateFactsNow);
    // Blocks already in the area read as they would have been laid with these facts (B1243).
    this.restateBlocks();
  }

  /** Sends a Script API event to the scripts, when the area runs any (B1160's route). */
  scriptEvent(name: string, payload: Readonly<Record<string, EncodedValue>>): void {
    this.scripts?.fire(name, payload);
  }

  /**
   * Listens for portal travel (B1160's seam, B1169): the view makes the destination's land.
   * Returns a function that stops it.
   */
  onTravel(listener: (travel: TravelRequest) => void): () => void {
    this.travelListeners.add(listener);
    return () => {
      this.travelListeners.delete(listener);
    };
  }

  /**
   * Who grows a sapling at its last stage into a tree (B1160's seam, B1172: the terrain worker);
   * without one the Grow tool says it, as before.
   */
  setTreeGrower(grower: TreeGrower | undefined): void {
    this.treeGrower = grower;
  }

  /** Empties the seams' state with the area (a new ground, Clear the area). */
  private resetSeams(): void {
    this.light.reset();
    this.steps.reset();
    this.mobSteps.reset();
    this.laterEvents = [];
    this.teleported = false;
    this.held.clear();
    this.travel.clear();
    this.screenItems.clear();
    this.bagShown = null;
  }

  /** Closes the bag screen (its `on_close`) and gives back what its working screen held (B1165). */
  closeBag(): void {
    this.parity2.closeBag();
    this.syncBagScreen();
  }

  /** Tells the view of a block's sound (B1160's seam; heard from B1164). */
  private blockSound(
    state: BlockState | null,
    action: 'place' | 'break' | 'open' | 'close',
    pos: BlockPos,
  ): void {
    if (state !== null) this.emit({ type: 'blockSound', state, action, pos });
  }

  subscribe(listener: WorldListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  act(action: PlayerAction): void {
    // A click is placed with the look of the frame it was made in, not the last tick's (B1174).
    this.clickLook = action.type === 'move' ? null : this.clickLookNext;
    this.clickLookNext = null;
    try {
      this.actNow(action);
    } finally {
      this.clickLook = null;
    }
    // Mixing the action started (B540).
    this.fluids.settle();
    this.syncBagScreen();
  }

  /**
   * The hotbar slot the view holds now (B1165): a bag opened from it keeps that slot locked
   * while its screen is open, as the game does (B450).
   */
  setHeldSlot(slot: number | undefined): void {
    this.heldSlotNow = slot;
  }

  /**
   * The look of the frame the next click is made in (B1174, ADR 0147 D14): the view calls it just
   * before a `use`, `place` or `tool` action, so a block faces the way the player looked when
   * clicking, not the way the last tick's move left the player. The next action takes it.
   */
  setClickLook(look: { readonly yaw: number; readonly pitch: number }): void {
    this.clickLookNext =
      Number.isFinite(look.yaw) && Number.isFinite(look.pitch)
        ? { yaw: look.yaw, pitch: look.pitch }
        : null;
  }

  /** The look an action is placed with: its click's frame, else the player's (B1174). */
  private lookNow(): { readonly yaw: number; readonly pitch: number } {
    return this.clickLook ?? { yaw: this.player.yaw, pitch: this.player.pitch };
  }

  /** Opens or closes the bag's working screen as the bag screen opened or closed (B1165). */
  private syncBagScreen(): void {
    const bag = this.parity2.bag;
    const now = bag === null ? null : bag.item;
    if (now === this.bagShown) return;
    if (this.bagShown !== null) this.screenItems.closed();
    if (bag !== null) this.screenItems.openedBag(bag.item, bag.spec, this.heldSlotNow);
    this.bagShown = now;
  }

  private actNow(action: PlayerAction): void {
    // B727: a spectator (`gamemode spectator`) or a dead player cannot touch anything.
    if (action.type !== 'move' && action.type !== 'tool' && action.type !== 'clear') {
      if (!this.games.mayTouch()) return;
    }
    switch (action.type) {
      case 'move':
        this.input = {
          forward: action.forward,
          strafe: action.strafe,
          jump: action.jump,
          sneak: action.sneak,
          toggleFly: action.toggleFly || this.input.toggleFly,
          yaw: action.yaw,
          pitch: action.pitch,
          ...(action.sprint === undefined ? {} : { sprint: action.sprint }),
        };
        return;
      case 'place':
        // An item of another name places its block (berries, beans, seeds; B1179).
        this.placeHeld(
          action.pos,
          action.face,
          action.hit,
          this.blockCatalogue.blockOfItem(action.block) ?? action.block,
        );
        return;
      case 'break': {
        const target = this.world.get(action.pos);
        if (target === null || this.scripts === null) {
          this.breakNow(action.pos);
          return;
        }
        // `block.break` (`PlayerBlockBreakEvents.BEFORE`) may keep the block.
        this.scripts.ask(
          'block.break',
          { block: blockValue(action.pos, stateKey(target)), player: PLAYER_VALUE },
          (decision) => {
            if (decision.cancelled) {
              this.log.info(`A script stopped the breaking of ${this.nameOf(target.name)}.`);
              return;
            }
            this.breakNow(action.pos);
          },
        );
        return;
      }
      case 'use':
        this.heldNow = action.item;
        this.use(action);
        return;
      case 'hit':
        if (action.item !== undefined) this.heldNow = action.item;
        this.hit(action.entity);
        return;
      case 'useFrame':
        this.heldNow = action.item;
        this.useFrame(action);
        return;
      case 'hitFrame':
        if (action.item !== undefined) this.heldNow = action.item;
        this.hitFrame(action);
        return;
      case 'screen':
        this.screenItems.act(action.click);
        return;
      case 'interact':
        this.heldNow = action.item;
        this.interact(action.entity);
        return;
      case 'useVehicle':
        this.vehicles.use(action.vehicle, action.item);
        return;
      case 'hitVehicle':
        this.vehicles.hit(action.vehicle, this.player.sneaking);
        return;
      case 'tool': {
        if (action.tool === EXPLODE_TOOL) {
          if (this.scripts === null) {
            this.parity2.explode(action.pos);
            return;
          }
          // `world.explosion`: the scripts' answer, not the script text (B400).
          const pos = action.pos;
          this.scripts.ask(
            'world.explosion',
            {
              pos: posValue({ x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 }),
              radius: EXPLOSION_RADIUS,
              source: null,
              cause: 'block',
            },
            (decision) => this.parity2.explode(pos, decision),
          );
          return;
        }
        // The Power tool on a part the engine runs gives it a lever's signal (B902).
        if (action.tool === POWER_TOOL && this.redstonePart(action.pos)) {
          this.withRedstone((engine) =>
            powerBlock(this.world, this.blockCatalogue, this.log, action.pos, engine),
          );
          return;
        }
        const before = this.world.get(action.pos);
        applyTool(
          this.world,
          this.blockCatalogue,
          this.log,
          action.tool,
          action.pos,
          () => this.toolRandom.next(),
          // The Lightning tool's bolt goes to the engine, which powers a lightning rod (B1094).
          this.runsThings()
            ? (at) =>
                this.withRedstone((engine) => engine.summon?.({ kind: 'lightning_bolt', pos: at }))
            : undefined,
          this.treeGrower,
        );
        this.triggers.powerChanged(action.pos, before, this.world.get(action.pos));
        return;
      }
      case 'clear':
        this.clear();
        return;
    }
  }

  /**
   * The player's input with the attributes games set (B727): a movement speed of 0 holds the
   * player still (a head start), a jump strength of 0 stops jumping; a dead player stands still.
   */
  private heldInput(): PlayerInput {
    const games = this.functions.state.games;
    const still =
      games.dead.has(PREVIEW_PLAYER_NAME) ||
      (games.attribute(PREVIEW_PLAYER_NAME, 'minecraft:movement_speed') ?? 1) <= 0;
    const grounded = (games.attribute(PREVIEW_PLAYER_NAME, 'minecraft:jump_strength') ?? 1) <= 0;
    if (!still && !grounded) return this.input;
    return {
      ...this.input,
      ...(still ? { forward: 0, strafe: 0, jump: false } : {}),
      ...(grounded ? { jump: false } : {}),
    };
  }

  /** Runs one tick; see the module comment. */
  tick(): void {
    this.ticks += 1;
    // Redstone (B902): the facts' phases in the game's order around the area's own work (R1).
    this.redstonePhase('player_actions');
    this.causedBy('command', () => this.functions.tick());
    this.redstonePhase('server_functions_tick');
    this.redstonePhase('world_time');
    // B744 (K29): command blocks run after the tick function, before the redstone engine's
    // scheduled ticks (R19); then things fall.
    this.causedBy('command', () => this.commandBlocksNow.tick());
    this.redstonePhase('scheduled_block_ticks');
    this.redstonePhase('fluid_ticks');
    this.redstonePhase('random_ticks_and_chunks');
    this.redstonePhase('spawners');
    this.redstonePhase('block_events');
    this.tickThings();
    // The games' join and generator follow the functions (B558); then the practice players walk
    // and fall, and deaths are settled (B728).
    this.games.tick();
    this.practice.tick();
    this.storyCriteria.tick();
    const wasRiding = this.vehicles.riding !== null;
    const gotOut = this.vehicles.tick(this.input);
    if (!wasRiding) this.player.step(this.heldInput());
    else if (gotOut) this.input = { ...this.input, sneak: false };
    if (this.input.toggleFly) this.input = { ...this.input, toggleFly: false };
    // Shoulder pets get off before the mobs step (B540).
    this.mobs2.tick();
    const snapshots = this.entities.step({
      now: this.ticks,
      player: this.player.position,
      held: this.heldNow,
    });
    this.emit({ type: 'entities', entities: snapshots });
    // Each mob's steps are heard by the sculk sensors (R49, B1089b).
    this.mobSteps.tick(snapshots, (mob) => {
      const under = this.world.get({
        x: Math.floor(mob.position.x),
        y: Math.floor(mob.position.y - 0.2),
        z: Math.floor(mob.position.z),
      });
      this.redstoneNow.gameEvent?.(
        'step',
        mob.position,
        { kind: 'mob', id: String(mob.id), type: mob.type },
        under,
      );
    });
    this.timers.tick([this.player.box, ...this.entities.boxes(), ...this.vehicles.boxes()]);
    // Plates and strings feel the boxes that moved; then pistons finish and hoppers move items.
    // Summoned things fall and press in the engine's entities phase (B1084).
    this.thingsToEngine();
    this.redstonePhase('entities');
    this.thingsFromEngine();
    this.redstonePhase('block_entities');
    this.redstonePhase('network');
    this.triggers.tick();
    this.controls.tick();
    this.parity2.tick();
    this.parity3.tick();
    this.fluids.tick();
    this.traders.tick();
    this.scripts?.tick();
    this.fluids.settle();
    // B1160's seams, each a stub until its brief: held and worn items, screens, footsteps,
    // portal travel, and the light applied at the end of the tick (A3).
    this.held.tick({ now: this.ticks, main: this.heldNow });
    this.syncBagScreen();
    this.screenItems.tick();
    const feet = this.player.position;
    const under = this.world.get({
      x: Math.floor(feet.x),
      y: Math.floor(feet.y - 0.2),
      z: Math.floor(feet.z),
    });
    const inside = this.world.get({
      x: Math.floor(feet.x),
      y: Math.floor(feet.y),
      z: Math.floor(feet.z),
    });
    // A move by `/tp` sends no game event (R48): its tick is counted as a sneaking one.
    for (const effect of this.steps.tick({
      position: feet,
      onGround: this.player.onGround,
      under,
      sneaking: this.player.sneaking || this.teleported,
      inWater: inside?.name === 'minecraft:water',
    })) {
      this.emit({ type: 'effect', effect });
    }
    this.teleported = false;
    this.sendLaterEvents();
    const travel = this.travel.tick({
      now: this.ticks,
      position: feet,
      inPortal: inside?.name,
    });
    if (travel !== undefined) for (const listener of [...this.travelListeners]) listener(travel);
    this.light.endOfTick();
  }

  /** A time-lapse step of weathering: one in-game day of random ticks at once (B463). */
  timeLapse(): void {
    this.parity2.timeLapse();
    this.traders.passTime(TIME_LAPSE_TICKS);
  }

  /** Runs a line typed in the chat box (B463). */
  chat(line: string): ChatLine {
    return this.causedBy('command', () => this.parity2.chat(line));
  }

  /**
   * `then`, to run once the scripts answer, with the player's sneaking as it is now: the game
   * decides a use (a sneaking use of a bag, a block or a mob, a sneaking placement) in the tick
   * it is made, so letting go of Shift before the answer must not change it.
   */
  private asOfNow(then: (decision: ScriptDecision) => void): (decision: ScriptDecision) => void {
    const sneaking = this.player.sneaking;
    return (decision) => this.player.asOfUse(sneaking, () => then(decision));
  }

  /**
   * Uses the held item with nothing pointed at (B463): a bag opens its screen. Returns false
   * when the item has no use in the air here.
   */
  useItem(item: string): boolean {
    this.heldNow = item;
    const scripts = this.scripts;
    if (scripts?.hears('item.use') === true) {
      // `item.use` (`UseItemCallback`) first; a cancel stops the item's own use.
      scripts.ask(
        'item.use',
        { item: itemValue(item), player: PLAYER_VALUE, hand: 'main' },
        this.asOfNow((decision) => {
          if (decision.cancelled) {
            this.log.info(`A script stopped the use of ${this.itemName(item)}.`);
            return;
          }
          if (!this.parity2.useItem(item)) this.triggers.itemUsed(item);
          this.syncBagScreen();
        }),
      );
      return true;
    }
    if (this.parity2.useItem(item)) {
      this.syncBagScreen();
      return true;
    }
    if (this.useBatch2Item(item)) return true;
    return this.triggers.itemUsed(item).fired;
  }

  /**
   * Batch 2 items used in the air or past a block that did not take the click (B540): a fluid's
   * bottle is drunk, a glass bottle fills from a source in sight. True when one did something.
   */
  private useBatch2Item(item: string): boolean {
    if (this.fluids.drink(item, this.player.position)) {
      this.finishUse('drink');
      return true;
    }
    if (item === GLASS_BOTTLE) {
      const pos = this.liquidInSight();
      if (pos !== null && this.fluids.fillBottle(item, pos)) return true;
    }
    return false;
  }

  /** The first liquid cell along the look within reach, before any solid block (B540). */
  private liquidInSight(): BlockPos | null {
    const eye = this.player.eyePosition();
    const d = lookDirection(this.player.yaw, this.player.pitch);
    for (let t = 0; t <= REACH; t += 0.1) {
      const pos = {
        x: Math.floor(eye.x + d.x * t),
        y: Math.floor(eye.y + d.y * t),
        z: Math.floor(eye.z + d.z * t),
      };
      const state = this.world.get(pos);
      if (state === null) continue;
      if (this.blockCatalogue.isLiquid(state)) return pos;
      if (this.blockCatalogue.collision(state).length > 0) return null;
    }
    return null;
  }

  /**
   * Loads the project's scripts, transpiled (B400); `problems` are those that could not be. Does
   * nothing without {@link LocalSourceOptions.scripts}.
   */
  loadScripts(scripts: readonly CompiledScript[], problems: readonly ScriptProblem[] = []): void {
    this.scripts?.load(scripts, problems);
  }

  /**
   * What the player points at with `look` (the view's smoother look by default the player's):
   * the nearer of the block (or floor) and the mob.
   */
  pointedAt(look: PickLook = {}): PointedAt {
    const alpha = look.alpha ?? 1;
    const yaw = look.yaw ?? this.player.yaw;
    const pitch = look.pitch ?? this.player.pitch;
    const eye = this.player.eyePosition(alpha);
    const direction = lookDirection(yaw, pitch);
    const lookup: BlockLookup = (x, y, z) => this.world.get({ x, y, z });
    const blockHit = pick(lookup, this.shapes, eye, direction, REACH);
    const floorHit = pickFloor(this.world, eye, direction, REACH);
    const block =
      blockHit === null
        ? floorHit
        : floorHit === null || blockHit.distance <= floorHit.distance
          ? blockHit
          : floorHit;
    const mob = this.entities.pick(eye, direction, REACH);
    // B744: an interaction can be pointed at, hit and used like a mob (its id is a thing's).
    const touchable = pickEntityBox(
      interactionBoxes(this.functions.state.games),
      eye,
      direction,
      REACH,
    );
    const entity =
      touchable !== null && (mob === null || touchable.distance < mob.distance) ? touchable : mob;
    const vehicle = this.vehicles.pick(eye, direction, REACH);
    // An item frame in front of the block it hangs on is met first (B1091).
    const frame = this.pickFrame(eye, direction, REACH);
    if (
      frame !== null &&
      (block === null || frame.block.distance <= block.distance) &&
      (entity === null || frame.block.distance < entity.distance) &&
      (vehicle === null || frame.block.distance < vehicle.distance)
    ) {
      return { kind: 'frame', frame: frame.frame, block: frame.block };
    }
    if (
      vehicle !== null &&
      (block === null || vehicle.distance < block.distance) &&
      (entity === null || vehicle.distance < entity.distance)
    ) {
      return { kind: 'vehicle', vehicle, block };
    }
    if (entity !== null && (block === null || entity.distance < block.distance)) {
      return { kind: 'entity', entity, block };
    }
    return block === null ? null : { kind: 'block', block };
  }

  /**
   * New lowered files after an edit (ADR 0085 D4): the catalogues are built again and the world
   * kept. A block the project no longer has is taken out with a log line; a state the block no
   * longer has falls back to its default; mobs follow `EntityWorld.setCatalogue`.
   */
  setFiles(
    files: SimFiles,
    target: LocalSourceTarget = this.target,
    vanillaBlockstates: ReadonlyMap<string, string> | undefined = this.vanillaBlockstates,
  ): void {
    if (
      files === this.files &&
      target === this.target &&
      vanillaBlockstates === this.vanillaBlockstates
    ) {
      return;
    }
    const before = this.blockCatalogue;
    this.files = files;
    this.target = target;
    this.vanillaBlockstates = vanillaBlockstates;
    this.blockCatalogue = this.buildBlocks();
    this.entityCatalogue = buildEntityCatalogue(files, target, this.log);
    this.screens = screensFromFiles(files);
    const removed = new Map<string, string>();
    // The world shares one frozen object per state, so each is looked at once (a ground holds
    // tens of thousands of blocks of a few dozen states).
    const memo = new Map<BlockState, BlockState | null | 'same'>();
    for (const { pos, state } of [...this.world.blocks()]) {
      let next = memo.get(state);
      if (next === undefined) {
        const block = this.blockCatalogue.blockFor(state.name);
        if (block === undefined) {
          next = null;
          removed.set(state.name, before.get(state.name)?.displayName ?? state.name);
        } else {
          const normal = this.blockCatalogue.normalise(state);
          next = normal === null || sameState(normal, state) ? 'same' : normal;
        }
        memo.set(state, next);
      }
      if (next !== 'same') this.world.set(pos, next);
    }
    for (const [id, name] of removed) {
      this.log.info(`${name} is no longer in the project; it was taken out of the preview.`, {
        elementId: id,
      });
    }
    this.entities.setCatalogue(this.entityCatalogue, this.shapes);
    this.entities.goals.setFiles(files);
    this.vehicles.setCatalogue(this.vehicleTypes());
    this.timers.setCatalogue(this.blockCatalogue);
    this.triggers.setDefinitions(readEventDefinitions(files, target));
    this.controls.setFiles(files, target);
    this.parity2.setFiles(files, target);
    this.parity3.setFiles(files);
    this.fluids.setFiles(files, target);
    this.traders.setFiles(files, target);
    this.functions.setFiles(files, target);
    this.redstoneProject = this.readRedstoneProject();
    if (this.redstoneNow === undefined || target.redstone !== this.redstoneFacts) {
      this.redstoneNow = this.makeRedstone();
      this.redstoneFacts = target.redstone;
      this.engineThings.clear();
      this.wireGameEvents();
    }
    const open = this.screenNow;
    if (open !== null) {
      const spec = this.screenSpecOf(open.block);
      if (spec === undefined || this.world.get(open.pos)?.name !== open.block)
        this.screenNow = null;
      else this.screenNow = { ...open, spec: { ...spec, ...rowsOf(open.spec) } };
    }
  }

  /**
   * "Clear the area": blocks, mobs and timers go. On the grid the player stays; on another
   * ground (B405) the ground comes back as it was loaded and the player stands on it again.
   */
  clear(): void {
    if (this.groundKind !== 'grid') {
      this.fillGround();
      this.traceNow.clear();
      this.log.info('You cleared the area; the ground is back as it was.');
      return;
    }
    this.screenNow = null;
    this.vehicles.clear();
    this.timers.clear();
    this.entities.clear();
    this.filling = true;
    try {
      this.world.clear();
    } finally {
      this.filling = false;
    }
    this.triggers.clear();
    this.controls.clear();
    this.parity2.clear();
    this.parity3.clear();
    this.fluids.clear();
    this.traders.clear();
    this.mobs2.clear();
    this.functions.clear();
    this.games.clear();
    this.commandBlocksNow.reset();
    this.withRedstone((engine) => engine.reset?.());
    this.engineThings.clear();
    this.mobBoxes.clear();
    this.traceNow.clear();
    this.resetSeams();
    this.emit({ type: 'entities', entities: [] });
    this.log.info('You cleared the area.');
  }

  /** Stops listening to the world; the source should not be used afterwards. */
  dispose(): void {
    this.unsubscribeWorld();
    this.triggers.dispose();
    this.commandBlocksNow.dispose();
    this.scripts?.dispose();
    this.listeners.clear();
  }

  /**
   * A right click on a block, in the order of the runtime (see `events/triggers.ts`): the block
   * first (its use by hand, then `msm:on_interact`) unless the player sneaks with something in
   * hand; then the held item on the block (`msm:on_use_on_block`, a block placed, an egg
   * hatched); then the item's own `msm:on_use` when nothing took the click.
   */
  private use(action: Extract<PlayerAction, { type: 'use' }>): void {
    const target = this.world.get(action.pos);
    if (target !== null && this.scripts?.hears('block.interact') === true) {
      // `block.interact` (`UseBlockCallback`) comes before anything else of the click.
      this.scripts.ask(
        'block.interact',
        {
          block: blockValue(action.pos, stateKey(target)),
          player: PLAYER_VALUE,
          hand: 'main',
        },
        this.asOfNow((decision) => {
          if (decision.cancelled) {
            this.log.info(
              `A script refused your use of ${this.nameOf(target.name)}; nothing happened.`,
            );
            return;
          }
          this.useNow(action);
        }),
      );
      return;
    }
    this.useNow(action);
  }

  /** {@link use} after the scripts' `block.interact`. */
  private useNow(action: Extract<PlayerAction, { type: 'use' }>): void {
    const item = action.item;
    const target = this.world.get(action.pos);
    const block = target === null ? undefined : this.blockCatalogue.blockFor(target.name);
    const secondaryUse = this.player.sneaking && item !== undefined;
    if (target !== null && !secondaryUse) {
      // Cauldrons and buckets or bottles (B540).
      if (this.fluids.useCauldron(action.pos, item)) return;
      // B744 (K27): a container's kept items, with a loot table rolled when first opened.
      const contents = this.openContainerData(action.pos, target);
      let taken = this.openScreen(action.pos, target);
      // A vanilla container's items are said in words as before (B744), its screen open or not.
      if (contents !== undefined && (!taken || !this.screens.has(target.name))) {
        this.log.info(contents);
        taken = true;
      }
      // Pots, potted plants in project pots and berries first (B519), then vanilla parity 2.
      if (block !== undefined && this.parity3.use(action.pos, target, block, item).taken) {
        taken = true;
      } else if (block !== undefined && this.parity2.use(action.pos, target, block, item).taken) {
        taken = true;
        // A slice of cake eaten sends `eat` from the cake at once (the game's cake).
        if (block.type === 'cake') this.playerEvent('eat', centreOf(action.pos));
      }
      // A vanilla redstone part by hand goes through the redstone engine (B902).
      if (!taken && block?.prop === true) {
        const result = this.withRedstone((engine) =>
          useVanillaPart(this.world, this.blockCatalogue, engine, action.pos, PLAYER),
        );
        if (result.handled) taken = true;
        // A vanilla door, trapdoor or gate opened or closed by hand says so (B1174).
        const open = this.world.get(action.pos)?.properties.open;
        if (result.handled && open !== undefined && open !== target.properties.open) {
          this.log.info(openedLine(block.displayName, open === 'true'), block.origin);
        }
      }
      if (
        block !== undefined &&
        ['door', 'trapdoor', 'fence_gate', 'button'].includes(block.type)
      ) {
        const result = useBlock(this.world, this.blockCatalogue, {
          pos: action.pos,
          yaw: this.lookNow().yaw,
        });
        if (result.handled && result.message !== undefined) {
          this.log.info(result.message, block.origin);
        }
        const used = this.world.get(action.pos);
        if (result.handled && used?.properties.open !== undefined) {
          this.blockSound(used, used.properties.open === 'true' ? 'open' : 'close', action.pos);
        }
        this.timers.afterUse(action.pos, result);
        if (result.handled) this.parity3.usedByHand(action.pos, target);
        taken = result.handled;
      }
      // `{handled: false}` falls through to the block's triggers.
      if (this.triggers.blockUsed(action.pos).fired) taken = true;
      if (taken) return;
    }
    if (item === undefined) return;
    // An item frame or a glow item frame hangs on the face (B1091).
    const frameKind = frameItemKind(item);
    if (frameKind !== undefined) {
      this.hangFrameFrom(action, frameKind === 'glow_item_frame');
      return;
    }
    // A portal's igniter lights its frame, or flint and steel a fire (B1169).
    if (this.travel.useIgniter({ pos: action.pos, face: action.face, item })) return;
    // Bone meal grows what it is used on, as the Grow tool does (B1179).
    if (item === BONE_MEAL && target !== null) {
      this.act({ type: 'tool', tool: GROW_TOOL, pos: action.pos });
      return;
    }
    const point = {
      x: action.pos.x + action.hit.x,
      y: action.pos.y + action.hit.y,
      z: action.pos.z + action.hit.z,
    };
    if (this.triggers.itemUsedOn(item, action.pos, point).fired) return;
    if (this.parity2.useItem(item)) return;
    if (this.useBatch2Item(item)) return;
    // A fish bucket lets its mob out against the face (B540).
    const released = this.mobs2.release(item, action.pos, action.face);
    if (released !== null) {
      if (released.spawned) this.triggers.mobSpawned(released.entity.id);
      return;
    }
    // Vanilla's water and lava buckets pour a source the redstone engine's fluid phase lets
    // flow (B1082's pour, B540: water for boats, fish and mixing).
    if (item === WATER_BUCKET || item === LAVA_BUCKET) {
      const pour = pourVanillaSource(this.world, item, action.pos, action.face);
      if (pour !== undefined) {
        // The catalogue's own state (a target without a fluid's `level` keeps it plain).
        const state = this.blockCatalogue.normalise(pour.state) ?? pour.state;
        this.causedBy('player', () => this.world.set(pour.pos, state));
        this.playerEvent('fluid_place', centreOf(pour.pos));
        this.log.info(pour.line);
      }
      return;
    }
    if (item === BUCKET || item === GLASS_BOTTLE) {
      this.log.info(
        item === BUCKET
          ? 'Use the empty bucket on a full cauldron to fill it (in the preview a bucket does not take a source back).'
          : 'Use the glass bottle on a cauldron with levels, or towards a fluid that has a bottle.',
      );
      return;
    }
    // A project fluid's bucket pours a source of it where a block would go (B483).
    const fluid = this.fluids.bucketOf(item);
    if (fluid !== undefined) {
      const placed = this.place(action.pos, action.face, action.hit, fluid.id);
      if (placed !== null) {
        this.fluids.poured(fluid, placed);
        this.playerEvent('fluid_place', centreOf(placed));
      }
      return;
    }
    if (this.vehicles.isVehicleItem(item)) {
      this.vehicles.place(item, action, this.lookNow().yaw);
      return;
    }
    if (this.entityCatalogue.entityForEgg(item) !== undefined) {
      const spawned = this.entities.spawnFromEgg(item, { pos: action.pos, face: action.face });
      if (spawned.spawned) {
        this.playerEvent('entity_place', spawned.entity.position);
        this.triggers.mobSpawned(spawned.entity.id);
      }
      return;
    }
    const placed = this.blockCatalogue.blockOfItem(item) ?? item;
    if (this.blockCatalogue.blockFor(placed) !== undefined) {
      this.placeHeld(action.pos, action.face, action.hit, placed);
      return;
    }
    if (this.triggers.itemUsed(item).fired) return;
    if (this.triggers.events.get('item', item) !== undefined) {
      this.log.info(
        `You used ${this.triggers.events.get('item', item)?.displayName}; nothing happens.`,
      );
      return;
    }
    this.log.info(`${item} is not a block or a spawn egg of the project`);
  }

  /**
   * Opens the screen of a container or machine block (the game's menu opens before the block's
   * events fire); `false` for a block without one.
   */
  private openScreen(pos: BlockPos, state: BlockState): boolean {
    const spec = this.screenSpecOf(state.name);
    if (spec === undefined) return false;
    if (this.screenNow !== null) this.closeScreen();
    this.parity2.closeBag();
    this.syncBagScreen();
    this.parity2.closeSignEditor();
    // The game's client lets go of every held key when a screen opens (ADR 0088 D4).
    this.controls.keys.releaseAll();
    const block = this.blockCatalogue.blockFor(state.name);
    const displayName = block?.displayName ?? this.itemName(state.name);
    const origin: SimOrigin = block?.origin ?? { elementId: state.name };
    // A double chest's halves open as one screen of both (B519).
    const shown: ScreenSpec =
      spec.kind === 'container'
        ? { ...spec, rows: this.parity3.screenRows(state, spec.rows) }
        : spec;
    this.screenNow = { pos, block: state.name, displayName, spec: shown, origin };
    // A vanilla double chest's halves each keep their own 27 items (B1179).
    const halves = block?.prop === true ? vanillaChestHalves(this.world, pos, state) : undefined;
    this.screenItems.opened({
      pos,
      block: state.name,
      ...(shown.kind === 'container' && state.name !== CRAFTING_TABLE
        ? { size: shown.rows * shown.columns }
        : {}),
      ...(halves === undefined ? {} : { halves }),
    });
    if (state.properties.open === 'false') {
      this.world.set(pos, { name: state.name, properties: { ...state.properties, open: 'true' } });
    }
    this.blockSound(this.world.get(pos), 'open', pos);
    this.containerEvent('container_open', pos);
    // The mock-up's line, only where items do not move (B1165's screens say their own).
    if (!this.screenItems.works)
      this.triggers.screenOpened({ id: state.name, displayName, origin });
    return true;
  }

  /**
   * The screen a block opens: a project block's own, else a vanilla block's working screen
   * (B1165's `vanillaScreenOf`). The crafting table's grid is drawn from the screens' view, so
   * its spec only names a three by three container (`OpenScreen.spec` stays a `ScreenSpec`).
   */
  private screenSpecOf(block: string): ScreenSpec | undefined {
    const own = this.screens.get(block);
    if (own !== undefined) return own;
    const vanilla = vanillaScreenOf(block);
    if (vanilla === undefined) return undefined;
    return vanilla.kind === 'crafting'
      ? { kind: 'container', layout: 'chest', rows: 3, columns: 3, keepContents: false }
      : vanilla;
  }

  /**
   * A right click on a mob, in the runtime's order (B474, B479): a sneaking use of a mob's store,
   * the merchant screen of a trader (B483), then its `msm:on_interact`.
   */
  private interact(id: number): void {
    if (id >= FIRST_THING_ID) {
      this.touchThing(id, 'interaction');
      return;
    }
    const mob = this.entities.entity(id);
    if (mob === undefined) return;
    if (this.scripts?.hears('entity.interact') === true) {
      // `entity.interact` (`UseEntityCallback`) comes before the mob's own use.
      this.scripts.ask(
        'entity.interact',
        { entity: mobValue(id), player: PLAYER_VALUE, hand: 'main' },
        this.asOfNow((decision) => {
          if (decision.cancelled) {
            this.log.info(`A script refused your use of ${mob.kind.displayName}.`, mob.kind.origin);
            return;
          }
          this.interactNow(id);
        }),
      );
      return;
    }
    this.interactNow(id);
  }

  /** {@link interact} after the scripts' `entity.interact`. */
  private interactNow(id: number): void {
    const mob = this.entities.entity(id);
    if (mob === undefined) return;
    const item = this.heldNow;
    // A bucket comes first (B540, the runtime's `mobInteract` order).
    if (item !== undefined && this.mobs2.interact(id, item)) return;
    const traded = this.traders.use(id, this.player.sneaking, item);
    if (traded === 'opened') {
      if (this.screenNow !== null) this.closeScreen();
      this.parity2.closeBag();
      this.parity2.closeSignEditor();
      this.controls.keys.releaseAll();
    }
    if (traded !== 'passed') return;
    // A shoulder pet with an empty hand (B540).
    if (item === undefined && this.mobs2.interact(id, undefined)) return;
    if (!this.triggers.mobInteracted(id).fired) {
      this.log.info(
        `You used ${mob.kind.displayName}; nothing happens in the preview.`,
        mob.kind.origin,
      );
    }
  }

  /**
   * A player died (B728): your death fires the scripts' `entity.death` (Rules' "A player dies")
   * with the killer, a practice player standing in as a player that is gone; a practice
   * player's death is said, since scripts in Try it know only you as a player.
   */
  private playerDeath(victim: CommandActor, killer: CommandActor | undefined): void {
    const scripts = this.scripts;
    if (scripts === null) return;
    if (victim.kind !== 'player') {
      this.log.onlyInMinecraft(
        "scripts and Rules on a practice player's death (scripts in Try it know only you as a player)",
      );
      return;
    }
    const killerValue =
      killer === undefined
        ? undefined
        : killer.kind === 'mob'
          ? mobValue(killer.id)
          : killer.kind === 'practice'
            ? this.practiceValue(killer.name)
            : PLAYER_VALUE;
    scripts.fire('entity.death', {
      entity: PLAYER_VALUE,
      ...(killerValue === undefined ? {} : { attacker: killerValue, killer: killerValue }),
    });
  }

  /** A practice player as scripts can see one: a player-type entity that is not theirs to move. */
  private practiceValue(name: string): EncodedValue {
    const one = this.functions.state.games.practice.get(name);
    const index = this.functions.state.games.practice.all().findIndex((p) => p.name === name);
    const at = one?.pos ?? this.player.position;
    return {
      $entity: {
        kind: 'gone',
        mob: {
          id: PRACTICE_SCRIPT_ID + Math.max(0, index),
          type: 'minecraft:player',
          name,
          pos: [at.x, at.y, at.z],
        },
      },
    };
  }

  /** A hit removes the mob (B393) and fires its `msm:on_death`. */
  private hit(id: number): void {
    if (id >= FIRST_THING_ID) {
      this.touchThing(id, 'attack');
      return;
    }
    const mob = this.entities.entity(id);
    if (mob === undefined) return;
    const type = mob.kind.id;
    const position = mob.position;
    const name = mob.kind.displayName;
    // A trader that remembers the player counts the hit and stays (B540).
    if (this.traders.hit(id, this.player.sneaking) === 'counted') return;
    // Its life decides (B1160's seam, B1167): today every hit removes the mob and it dies.
    const outcome = this.entities.hitBy(id, {
      item: this.heldNow,
      sneaking: this.player.sneaking,
    });
    if (outcome !== 'died') return;
    // B727: the kill criteria move (`totalKillCount`, `minecraft.killed:<type>`).
    countKill(this.functions.state, PREVIEW_PLAYER_NAME, type);
    this.storyCriteria.killed(PLAYER, type);
    this.triggers.mobDied(type, id, position);
    this.scripts?.fire('entity.death', {
      entity: {
        $entity: {
          kind: 'gone',
          mob: { id, type, name, pos: [position.x, position.y, position.z] },
        },
      },
      attacker: PLAYER_VALUE,
    });
  }

  /**
   * Places the held block: with scripts, after their `block.place` (a cancel places nothing);
   * else as {@link place}.
   */
  private placeHeld(pos: BlockPos, face: Face, hit: Vec3, block: string): void {
    const scripts = this.scripts;
    // The click's look, kept for a placing a script's answer lets happen later (B1174).
    const look = this.lookNow();
    if (scripts === null) {
      this.place(pos, face, hit, block, look);
      return;
    }
    const target = this.placingAt(pos, face, hit, block, look);
    scripts.ask(
      'block.place',
      {
        pos: posValue(target),
        block,
        item: itemValue(block),
        player: PLAYER_VALUE,
      },
      this.asOfNow((decision: ScriptDecision) => {
        if (decision.cancelled) {
          this.log.info(`${this.nameOf(block)} was not placed: a script stopped the placing.`);
          return;
        }
        this.place(pos, face, hit, block, look);
      }),
    );
  }

  /**
   * Where a block placed against `face` of `pos` goes, for the scripts' `block.place` (B1174):
   * the twenty types and the five types where their own placing puts them (a candle added to
   * the one clicked, scaffolding up its column); a slab doubling the clicked slab in its place;
   * into the clicked block when the game replaces it (grass, one snow layer, a fern; B1161's
   * placing); else beside it. Nothing changes in the world.
   */
  private placingAt(
    pos: BlockPos,
    face: Face,
    hit: Vec3,
    block: string,
    look: { readonly yaw: number; readonly pitch: number },
  ): BlockPos {
    const catalogue = this.blockCatalogue;
    const clicked = this.world.get(pos);
    const own = catalogue.blockFor(block);
    if (own !== undefined && (isType2(own.type) || isType3(own.type))) {
      const input = {
        pos,
        face,
        hit,
        block,
        yaw: look.yaw,
        pitch: look.pitch,
        sneak: this.player.sneaking,
      };
      const placing = isType2(own.type)
        ? placeType2(this.world, catalogue, own, own.type, input)
        : isType3(own.type)
          ? placeType3(this.world, catalogue, own, own.type, input)
          : undefined;
      const first = placing?.placed === true ? placing.sets[0] : undefined;
      if (first !== undefined) return first.pos;
    }
    if (own?.type === 'slab' && clicked?.name === block && slabDoubles(clicked, face, hit.y)) {
      return pos;
    }
    const intoClicked =
      clicked !== null && !catalogue.isLiquid(clicked) && catalogue.replaceable(clicked, 'clicked');
    return intoClicked ? pos : adjacentPos(pos, face);
  }

  /** Places a block as the player; returns where it went, or `null` when it was not placed. */
  private place(
    pos: BlockPos,
    face: Face,
    hit: Vec3,
    block: string,
    look: { readonly yaw: number; readonly pitch: number } = this.lookNow(),
  ): BlockPos | null {
    // `block.place` rules may stop it before anything changes (B463, ADR 0096 D3); with scripts
    // their own answer came before (B400).
    if (this.scripts === null && !this.parity2.placing(block, this.nameOf(block))) return null;
    // Record what was there, so a place that would trap the player or a mob can be undone.
    const previous: { pos: BlockPos; state: BlockState | null }[] = [];
    const stop = this.world.onChange((change) =>
      previous.push({ pos: change.pos, state: change.previous }),
    );
    let result: ReturnType<typeof placeBlock>;
    try {
      result = this.causedBy('player', () =>
        placeBlock(this.world, this.blockCatalogue, {
          pos,
          face,
          hit,
          block,
          yaw: look.yaw,
          pitch: look.pitch,
          sneak: this.player.sneaking,
        }),
      );
    } finally {
      stop();
    }
    if (!result.placed) {
      this.log.info(`${this.nameOf(block)} was not placed: ${result.reason}.`);
      return null;
    }
    const blocked = result.changes.some(
      (change) =>
        change.state !== null &&
        (this.player.wouldOverlap(change.pos, change.state) ||
          this.entities.wouldOverlap(change.pos, change.state)),
    );
    if (blocked) {
      for (const undo of previous.reverse()) this.world.set(undo.pos, undo.state);
      this.log.info(`${this.nameOf(block)} was not placed: you or a mob stand where it would go.`);
      return null;
    }
    this.blockSound(this.world.get(result.pos), 'place', result.pos);
    this.triggers.blockPlaced(result.pos);
    this.parity2.placed(result.pos);
    this.parity3.placed(result.pos);
    this.traders.placed(block, result.pos, (id) => this.nameOf(id));
    return result.pos;
  }

  private nameOf(id: string): string {
    return this.blockCatalogue.blockFor(id)?.displayName ?? id;
  }

  /** Breaks a block as the player: `msm:on_break` fires before it goes (`playerWillDestroy`). */
  private breakNow(pos: BlockPos): void {
    // Adventure mode set by a games join (B558).
    if (!this.games.mayBreak()) return;
    if (this.screenNow !== null && samePos(this.screenNow.pos, pos)) this.closeScreen();
    const was = this.world.get(pos);
    if (was !== null) {
      this.triggers.blockBreaking(pos);
      this.parity3.breaking(pos);
    }
    this.causedBy('block_destroy', () => breakBlock(this.world, this.blockCatalogue, pos));
    if (was !== null && this.world.get(pos) === null) this.blockSound(was, 'break', pos);
  }

  /** A `run_script` firing as the `ActionEvent` scripts get (ADR 0032 D4). */
  private actionData(firing: Firing, eventId: string): Record<string, EncodedValue> {
    const { ctx, owner } = firing;
    const state = ctx.block === undefined ? null : this.world.get(ctx.block);
    const actor = (one: typeof ctx.other): EncodedValue =>
      one === undefined ? null : one.kind === 'player' ? PLAYER_VALUE : mobValue(one.id);
    return {
      owner: owner.id,
      event: eventId,
      pos: posValue(ctx.block ?? ctx.base),
      block:
        ctx.block === undefined || state === null ? null : blockValue(ctx.block, stateKey(state)),
      entity: ctx.entity === undefined ? null : mobValue(ctx.entity),
      player: ctx.player ? PLAYER_VALUE : null,
      other: actor(ctx.other),
    };
  }

  private writeLine(
    text: string,
    onlyInMinecraft: boolean,
    origin?: SimOrigin,
    game?: SimGameWords,
  ): void {
    const line: SimLogLine = {
      tick: this.ticks,
      text,
      onlyInMinecraft,
      ...(origin === undefined ? {} : { origin }),
      ...(game === undefined ? {} : { game }),
    };
    this.logLines.push(line);
    if (this.logLines.length > this.logLimit)
      this.logLines.splice(0, this.logLines.length - this.logLimit);
    this.emit({ type: 'log', line });
  }

  private emit(event: WorldEvent): void {
    for (const listener of [...this.listeners]) listener(event);
  }
}

/**
 * Whether a slab clicked at `face` and `hitY` takes its second half in place (placement.ts's own
 * rule, which that file keeps private): a bottom slab from above or its upper part, a top slab
 * from below or its lower part.
 */
function slabDoubles(slab: BlockState, face: Face, hitY: number): boolean {
  const type = slab.properties.type;
  if (type === 'bottom') return face === 'up' || (face !== 'down' && hitY > 0.5);
  if (type === 'top') return face === 'down' || (face !== 'up' && hitY <= 0.5);
  return false;
}

/** The rows a screen was opened with (a double chest's both halves stay as they were). */
const rowsOf = (spec: ScreenSpec): { rows?: number } =>
  spec.kind === 'container' ? { rows: spec.rows } : {};

/** A command's argument values as event data (positions as `[x, y, z]`, ADR 0096). */
function commandArgs(args: Readonly<Record<string, unknown>>): Record<string, EncodedValue> {
  const out: Record<string, EncodedValue> = {};
  for (const [name, value] of Object.entries(args)) {
    out[name] = Array.isArray(value)
      ? value.map((one) => (typeof one === 'number' ? one : String(one)))
      : typeof value === 'number' || typeof value === 'boolean'
        ? value
        : String(value);
  }
  return out;
}
