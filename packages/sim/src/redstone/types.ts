/**
 * The redstone signal engine's interface (ADR 0138 D1; plan brief B901, filled by B902): one
 * engine, pure and deterministic, that drives Try it, the Redstone showroom, the Structure
 * Studio's **Run its redstone** and command blocks. Every number and block state property it
 * reads comes from the target's `TargetFacts.redstone` (ADR 0138 D3), never from a constant here.
 *
 * @packageDocumentation
 */

import type {
  RedstoneChangeCause as ApiRedstoneChangeCause,
  Json,
  JsonObject,
  RedstoneFacts,
  RedstonePhaseName,
} from '@msm/plugin-api';
import type { Actor } from '../events/actions.js';
import type { BlockPos, BlockState, Box, Vec3 } from '../types.js';

/**
 * One line of a redstone trace: the state a block was left in at the end of a game tick (ADR
 * 0138 D4: the engine is compared with the game tick by tick, not change by change).
 */
export interface RedstoneTraceEntry {
  /** The game tick, counted from the engine's first tick (0). */
  readonly tick: number;
  /** The block's position in the area. */
  readonly pos: BlockPos;
  /** Its state at the end of that tick; `undefined` for air. */
  readonly state: BlockState | undefined;
}

/**
 * The blocks the engine runs on (B902): Try it's `SimWorld` fits it as it is. Positions outside
 * the area hold air; `isFloor` names the drawn floor under the area, a solid block that holds
 * nothing (it conducts like the grass it stands for).
 */
export interface RedstoneWorld {
  readonly sizeX: number;
  readonly sizeY: number;
  readonly sizeZ: number;
  get(pos: BlockPos): BlockState | null;
  set(pos: BlockPos, state: BlockState | null): boolean;
  inBounds(pos: BlockPos): boolean;
  isFloor?(pos: BlockPos): boolean;
  blockEntity(pos: BlockPos): Record<string, Json> | undefined;
  setBlockEntity(pos: BlockPos, data: JsonObject | undefined): boolean;
}

/**
 * A thing that can press a plate or trip a string: the player, a mob (or a killed mob's body), an
 * item, an arrow or a minecart.
 */
export interface RedstoneEntity {
  /** What it is: stone plates feel players and mobs only (R11); detector rails minecarts. */
  readonly kind: 'player' | 'mob' | 'item' | 'arrow' | 'minecart';
  /** Its box in area coordinates (blocks). */
  readonly box: Box;
}

/**
 * The things the engine runs itself (ADR 0138 D13, the B1076 spike's R37; plan brief B1084): an
 * item and an arrow falling straight down, a minecart standing where it was put, lit TNT, a
 * lightning bolt and a killed mob's body.
 */
export type RedstoneThingKind = 'item' | 'arrow' | 'minecart' | 'tnt' | 'lightning_bolt' | 'body';

/** A thing summoned into the area (see {@link RedstoneEngine.summon}). */
export interface RedstoneThingSummon {
  /** The host's own id for it (so it can take it out again); one is made when not given. */
  readonly id?: string;
  /** What it is. A killed mob's body comes from {@link RedstoneEngine.bodyLeft}. */
  readonly kind: Exclude<RedstoneThingKind, 'body'>;
  /** Where it is: the middle of its bottom, in area coordinates (blocks). */
  readonly pos: Vec3;
  /** Its motion in blocks a tick (`Motion`); only the downward part is run (RL15). */
  readonly motion?: Vec3;
  /** Lit TNT's `fuse` in ticks, when the summon gave one. */
  readonly fuse?: number;
}

/** A thing the engine runs, for the view to draw (B1085) and the host to follow. */
export interface RedstoneThingView {
  readonly id: string;
  readonly kind: RedstoneThingKind;
  /** The middle of its bottom, in area coordinates. */
  readonly pos: Vec3;
  /** Its box in area coordinates. */
  readonly box: Box;
  /** Whether it lies still (an item or arrow that landed, a minecart, a body). */
  readonly still: boolean;
  /** Lit TNT: the ticks left before it explodes. */
  readonly fuseLeft?: number;
}

/**
 * The project's own blocks as the engine meets them (F10, R18), answered by the host from the
 * project's lowered block definitions. Every member is optional; a block it does not answer for
 * is a plain block.
 */
/**
 * What changed a block, as the host tells {@link RedstoneEngine.onBlockChanged} and the engine
 * tells the vibrations (R38, R39): the plugin API's `RedstoneChangeCause` names, among them
 * `player` (a player used or placed it), `command` (`setblock` or `fill`), `set_without_event` (a
 * block set with no game event: a build, a tool), `block_destroy` and `piston`.
 */
export type RedstoneChangeCause = ApiRedstoneChangeCause;

export interface RedstoneProjectBlocks {
  /** `msm:redstone` `emit`: the weak signal the block gives on all six sides, or `undefined`. */
  emit?(state: BlockState): number | undefined;
  /**
   * Whether the block hears its own power (`on_powered`, `on_unpowered`, or a machine with power
   * `redstone`): the engine sets its `powered` property (and `lit` for a machine) in the tick
   * the signal changes, and calls {@link powerChanged}.
   */
  listens?(state: BlockState): boolean;
  /** Whether the block is a machine run by redstone (its `lit` follows the signal). */
  machine?(state: BlockState): boolean;
  /** A project container's slots, for a comparator reading it (`undefined` for none). */
  containerSlots?(state: BlockState): number | undefined;
  /** Whether the block conducts (a full, solid block); `undefined` leaves it to the engine. */
  conducts?(state: BlockState): boolean | undefined;
  /**
   * The block's runtime type as `pistons.sweep.project` names it (such as `slab` or
   * `torch_wall`), for what a piston does to it (ADR 0138 D9); `undefined` leaves it to
   * {@link containerSlots} and {@link machine}, and a block none of them names moves.
   */
  blockType?(state: BlockState): string | undefined;
  /** The block's power changed in this tick (the host fires `on_powered` or `on_unpowered`). */
  powerChanged?(pos: BlockPos, on: boolean): void;
}

/**
 * A piston moving its blocks, for the view to draw (R24: `moving_piston` has no model): each
 * block goes from `from` to `to`, `progress` 0 to 1 at the end of the current tick.
 */
export interface MovingPiston {
  /** The piston's base. */
  readonly piston: BlockPos;
  /** True while pushing out, false while pulling back. */
  readonly extending: boolean;
  /** The blocks moving, with where they go. */
  readonly blocks: readonly {
    readonly from: BlockPos;
    readonly to: BlockPos;
    readonly state: BlockState;
  }[];
  /** How far they are, 0 to 1. */
  readonly progress: number;
}

/** The way an item frame faces: away from the block it hangs on (a block state's direction). */
export type RedstoneFrameFacing = 'down' | 'up' | 'north' | 'south' | 'west' | 'east';

/**
 * An item frame in the area (ADR 0138 D11, B1080): a fixed thing the engine holds beside the
 * blocks, read by a comparator through the block it hangs on (`comparator.itemFrame`).
 */
export interface RedstoneItemFrame {
  /** The cell the frame hangs in (an empty cell next to the block it hangs on). */
  readonly pos: BlockPos;
  /** The way it faces, away from the block it hangs on. */
  readonly facing: RedstoneFrameFacing;
  /** The item in it (`minecraft:stone`), or `undefined` for an empty frame. */
  readonly item?: string;
  /** The item's rotation, 0 to 7. */
  readonly rotation: number;
}

/** How a frame is hung or changed (see {@link RedstoneEngine.hangFrame}). */
export interface HangFrameOptions {
  /**
   * Placed with its block by a template (`place template`, B1076 R35): no comparator is told,
   * so the frame is read only when a neighbour update next reaches the comparator.
   */
  readonly quiet?: boolean;
}

/** What a {@link RedstoneEngine} is made from. */
export interface RedstoneEngineOptions {
  /**
   * The target's redstone facts. Without them the engine runs nothing (a target with no
   * redstone facts has no redstone in the preview).
   */
  readonly facts: RedstoneFacts | undefined;
  /** The blocks it runs on (B902). Without a world the engine does nothing. */
  readonly world?: RedstoneWorld;
  /** The number of the first tick (0 by default): the trace counts from it. */
  readonly startTick?: number;
  /** Where plain lines and "Only in Minecraft" lines go (What happened). */
  readonly log?: {
    info(text: string): void;
    onlyInMinecraft(what: string): void;
  };
  /** An item's stack size, for the comparator's fill rule (64 when not given). */
  readonly maxStackOf?: (item: string) => number;
  /** The things that press plates and trip strings, read in the entities phase. */
  readonly entities?: () => readonly RedstoneEntity[];
  /** The time of day (0 to 23999) for daylight detectors; 6000 when not given. */
  readonly timeOfDay?: () => number;
  /** Where a player or mob stands, for a fence gate opening away from them. */
  readonly positionOf?: (actor: Actor) => Vec3 | undefined;
  /** The project's own blocks (F10). */
  readonly project?: RedstoneProjectBlocks;
  /** At most this many trace entries are kept (20,000 by default). */
  readonly traceLimit?: number;
}

/**
 * A redstone signal engine over one area (ADR 0138 D1). The host calls {@link tick} once for
 * each phase of a game tick, in `facts.phases` order, tells it of every block change, and asks
 * it for signals to draw.
 */
export interface RedstoneEngine {
  /** Runs one phase of the current game tick (`player_actions` starts a new tick). */
  tick(phase: RedstonePhaseName): void;
  /**
   * Tells the engine a block changed by something other than the engine (placed, broken, set by
   * a command or a tool), so it can wake the parts around it. `cause` says what changed it (R39):
   * a block set by a command (`command`) updates only its own neighbours (and a diode the
   * neighbours of the block in front), not those of the block it is attached to; without a cause
   * the engine wakes everything near it, as for a player.
   */
  onBlockChanged(
    pos: BlockPos,
    before: BlockState | undefined,
    after: BlockState | undefined,
    cause?: RedstoneChangeCause,
  ): void;
  /**
   * One command has run (B1095): the changes it told the engine settle now, with the neighbour
   * updates they send, before the next command's changes come in, as the game updates neighbours
   * at each `setblock` and `fill`. Without it a tick's commands are read together at the next
   * phase. Optional: the B901 stub has none.
   */
  commandDone?(): void;
  /** The strongest signal reaching the block at `pos` (0 to 15): what powers it. */
  signalAt(pos: BlockPos): number;
  /**
   * The strength a part itself shows (0 to 15): a piece of dust's `power`, a comparator's output,
   * 0 for a block that holds no strength. What the view writes over dust.
   */
  strengthOf(pos: BlockPos): number;
  /**
   * A player or mob uses the block at `pos` (a lever, a button, a repeater's delay, a
   * comparator's mode, a note block, a door). Returns whether the engine handled it.
   */
  use(pos: BlockPos, actor: Actor): boolean;
  /** The trace so far: each changed block's state at the end of each tick, in tick order. */
  trace(): readonly RedstoneTraceEntry[];
  /**
   * A build was placed at once (a template, a contraption, a ground): the engine settles it the
   * way the game does after a build is placed, so every observer in it fires once (R7, RL13).
   * Optional: the B901 stub has none.
   */
  settle?(positions: readonly BlockPos[]): void;
  /** Whether the block at `pos` gets any signal (what a command block or project block hears). */
  powered?(pos: BlockPos): boolean;
  /** The pistons moving now, for the view (R24). */
  movingPistons?(): readonly MovingPiston[];
  /**
   * The Power tool on a part (B902): the block gets a full signal as from a lever beside it, or
   * loses it when it had one. Returns whether it is now powered by hand, or `undefined` for a
   * block that is no part (the tool then keeps its own toggle).
   */
  powerByHand?(pos: BlockPos): boolean | undefined;
  /**
   * Something at `pos` that is no block state changed (a container's items, a command block's
   * `SuccessCount`): a comparator reading it looks again.
   */
  dataChanged?(pos: BlockPos): void;
  /** A container a player held open closed (a trapped chest stops giving its signal). */
  closed?(pos: BlockPos): void;
  /** How many parts the area holds (the view shows **Signal strength** while there are any). */
  partCount?(): number;
  /**
   * A block was set without a neighbour update (a template placed by `place template`, B1076
   * R35): the engine notes the block (its part, the trace) and wakes nothing, so a comparator in
   * the template keeps the output its saved data holds and a comparator beside it does not look
   * until something else updates it.
   */
  placedQuietly?(
    pos: BlockPos,
    before: BlockState | undefined,
    after: BlockState | undefined,
  ): void;
  /**
   * A block came in as land, not as a change (B1093: a generated ground's later stage, put in
   * cell by cell): the engine notes the block (its part) and wakes nothing, not even the water
   * and lava beside it, for a world that is loaded or generated gives settled water no fluid
   * tick in the game; only a real change does (a player, a command, a piston, a bucket, a block
   * breaking). The host settles the cells once afterwards ({@link settle}). Nothing goes into the
   * trace.
   */
  loaded?(pos: BlockPos, before: BlockState | undefined, after: BlockState | undefined): void;
  /**
   * Hangs an item frame, or changes the one on the same face of the same cell (its item, its
   * rotation) (ADR 0138 D11). Unless `quiet`, the comparators reading through the block it hangs
   * on look again (a step's frame is read one tick later, R35).
   */
  hangFrame?(frame: RedstoneItemFrame, options?: HangFrameOptions): void;
  /** Takes the frame in `pos` down (the one facing `facing`, or the first there). */
  takeFrame?(pos: BlockPos, facing?: RedstoneFrameFacing): RedstoneItemFrame | undefined;
  /** The item frames in the area, for the view to draw (B1085). */
  frames?(): readonly RedstoneItemFrame[];
  /**
   * A thing comes into the area (ADR 0138 D13, R37: summoned by a command, dropped, or a step of
   * a case): an item or an arrow falls straight down and presses what it lands in, a minecart
   * stands where it is, lit TNT burns its fuse, a lightning bolt strikes the block under it.
   * Returns its id (the one given, or one made). A target without `things` facts runs none: the
   * thing is said and nothing happens.
   */
  summon?(thing: RedstoneThingSummon): string | undefined;
  /** A mob was killed with its box here: its body stays `things.mobBodyTicks` (R37). */
  bodyLeft?(box: Box): void;
  /** Takes the thing out (`kill`); returns whether there was one. */
  removeThing?(id: string): boolean;
  /** Takes every thing of a kind out (`kill @e[type=item]`); returns how many. */
  removeThings?(kind: RedstoneThingKind): number;
  /** The things the engine runs, for the view (B1085) and the host. */
  thingViews?(): readonly RedstoneThingView[];
  /** Forgets everything waiting (the area was cleared or a ground loaded); the trace too. */
  reset?(): void;
}
