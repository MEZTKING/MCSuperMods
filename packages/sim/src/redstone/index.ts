/**
 * The redstone signal engine (ADR 0138; plan brief B901 made this stub, B902 fills it): until
 * then {@link createRedstoneEngine} returns an engine that does nothing and says nothing, so the
 * view, the showroom and the building views can be wired to it without any behaviour.
 *
 * @packageDocumentation
 */

import type { RedstoneEngine, RedstoneEngineOptions } from './types.js';

export * from './types.js';

/**
 * Makes a redstone engine over one area. The stub ignores its options: no phase does anything,
 * every signal and strength is 0, no use is handled and the trace stays empty.
 */
export function createRedstoneEngine(_options: RedstoneEngineOptions): RedstoneEngine {
  return {
    tick: () => {},
    onBlockChanged: () => {},
    signalAt: () => 0,
    strengthOf: () => 0,
    use: () => false,
    trace: () => [],
  };
}
