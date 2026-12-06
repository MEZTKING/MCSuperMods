/**
 * The redstone signal engine's interface (ADR 0138 D1; plan brief B901, filled by B902): one
 * engine, pure and deterministic, that drives Try it, the Redstone showroom, the Structure
 * Studio's **Run its redstone** and command blocks. Every number and block state property it
 * reads comes from the target's `TargetFacts.redstone` (ADR 0138 D3), never from a constant here.
 *
 * @packageDocumentation
 */

import type { RedstoneFacts, RedstonePhaseName } from '@msm/plugin-api';
import type { Actor } from '../events/actions.js';
import type { BlockPos, BlockState } from '../types.js';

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

/** What a {@link RedstoneEngine} is made from. */
export interface RedstoneEngineOptions {
  /**
   * The target's redstone facts. Without them the engine runs nothing (a target with no
   * redstone facts has no redstone in the preview).
   */
  readonly facts: RedstoneFacts | undefined;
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
   * a command or a tool), so it can wake the parts around it.
   */
  onBlockChanged(
    pos: BlockPos,
    before: BlockState | undefined,
    after: BlockState | undefined,
  ): void;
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
}
