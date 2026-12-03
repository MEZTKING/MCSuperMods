/**
 * Try it tools (ADR 0137 D2 `tryItTools`): a tool on Try it's hotbar strip, named with the
 * plugin, that answers a use with actions from the simulator's fixed list. Since 1.31.0.
 *
 * The list of actions is what `@msm/sim` exposes publicly (verify at implementation, B856); an
 * unknown action is refused.
 *
 * @packageDocumentation
 */

import type { MaybePromise } from '../async';
import type { JsonObject, ResourceLocation } from '../json';
import type { PluginContext } from './context';

/**
 * A block position.
 *
 * @experimental
 */
export interface TryItPosition {
  /** East. */
  x: number;
  /** Up. */
  y: number;
  /** South. */
  z: number;
}

/**
 * What the player used the tool on.
 *
 * @experimental
 */
export interface TryItHit {
  /** Where the player stands. */
  player: TryItPosition;
  /** The block aimed at, with its id and the face hit, if any. */
  block?: TryItPosition & {
    id: string;
    face: 'up' | 'down' | 'north' | 'south' | 'east' | 'west';
  };
  /** The mob or thing aimed at, with its type, if any. */
  entity?: TryItPosition & { type: string };
}

/**
 * One action a Try it tool asks for; the simulator does it and What happened names the plugin.
 *
 * - `place_block`: put a block (a block state such as `minecraft:oak_log[axis=x]`).
 * - `break_block`: break the block there, dropping it unless `drop` is `false`.
 * - `summon`: summon a mob or thing, with optional data.
 * - `run_function`: run one of the project's functions.
 * - `lightning`: strike lightning.
 * - `say`: a line in What happened.
 *
 * @experimental
 */
export type TryItAction =
  | ({ type: 'place_block'; block: string } & TryItPosition)
  | ({ type: 'break_block'; drop?: boolean } & TryItPosition)
  | ({ type: 'summon'; entity: string; data?: JsonObject } & TryItPosition)
  | { type: 'run_function'; function: ResourceLocation }
  | ({ type: 'lightning' } & TryItPosition)
  | { type: 'say'; text: string };

/**
 * A tool on Try it's strip.
 *
 * @example
 * ```ts
 * const tool: TryItToolContribution = {
 *   id: 'sample.greetings.wave',
 *   name: 'Wave',
 *   use: () => [{ type: 'say', text: 'Hello there!' }],
 * };
 * ```
 *
 * @experimental
 */
export interface TryItToolContribution {
  /** Unique in the plugin, starting with the plugin's namespace. */
  id: string;
  /** The tool's name, in plain words. */
  name: string;
  /** A PNG in the plugin's package, at most 64 KB; the host draws a stand-in when absent. */
  picture?: string;
  /**
   * Answers one use; at most 64 actions ({@link APP_PLUGIN_LIMITS}`.tryItActionsPerUse`).
   *
   * @param hit - What the tool was used on.
   * @param context - The plugin's context.
   * @returns The actions, in order.
   */
  use(hit: TryItHit, context: PluginContext): MaybePromise<TryItAction[]>;
}
