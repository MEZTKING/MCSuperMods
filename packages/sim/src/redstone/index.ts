/**
 * The redstone signal engine (ADR 0138; plan brief B902): {@link createRedstoneEngine} makes the
 * engine over an area when it has the target's facts and the area's blocks, and one that does
 * nothing otherwise (a target without redstone facts has no redstone in the preview).
 *
 * @packageDocumentation
 */

import { RedstoneEngineImpl } from './engine.js';
import type { RedstoneEngine, RedstoneEngineOptions, RedstoneWorld } from './types.js';

export { partProperties } from './defaults.js';
export * from './dispense.js';
export { RedstoneEngineImpl } from './engine.js';
export { frameBoxInCell, RedstoneFactsIndex } from './facts.js';
export { RedstoneFlow } from './flow.js';
export {
  type FrameHandOutcome,
  type FramePlacing,
  type FrameTickContext,
  framePoint,
  frameSignal,
  frameSound,
  frameSupport,
  framesFromTemplate,
  GLOW_ITEM_FRAME,
  type HandItemFrame,
  hangFrameByHand,
  hitFrameByHand,
  ITEM_FRAME,
  ItemFrames,
  isGlowFrame,
  useFrameByHand,
} from './frames.js';
export { PART_COVERAGE, PARTS } from './parts/index.js';
export {
  type MovedBlock,
  resolveStructure,
  type StructurePlan,
  type StructureStop,
  type StructureWorld,
} from './parts/piston-structure.js';
export { daylightSignal } from './parts/sources.js';
export { type PartPlacement, partFamilyOf, partPlacement } from './placement.js';
export { RedstoneThings } from './things.js';
export { asSpikeTrace, netChanges, parseTraceState, type SpikeTrace, traceState } from './trace.js';
export * from './types.js';
export { Vibrations } from './vibrations.js';

/** An engine that does nothing: every signal is 0, no use is taken, the trace stays empty. */
function idleEngine(): RedstoneEngine {
  return {
    tick: () => {},
    onBlockChanged: () => {},
    signalAt: () => 0,
    strengthOf: () => 0,
    use: () => false,
    trace: () => [],
    powered: () => false,
  };
}

/** Makes a redstone engine over one area (see the file's comment). */
export function createRedstoneEngine(options: RedstoneEngineOptions): RedstoneEngine {
  if (options.facts === undefined || options.world === undefined) return idleEngine();
  return new RedstoneEngineImpl(
    options as RedstoneEngineOptions & { readonly world: RedstoneWorld },
  );
}
