/**
 * Vanilla water and lava at their levels in Try it (plan brief B1085; ADR 0138 D12, B1082's flow).
 * The redstone engine's fluid phase spreads water and lava through the area as the game does,
 * writing each cell's `level` (0 a source, 1 to 7 flowing further from it, 8 and up falling), so
 * the view draws each flowing level at its height, the game's own: level 1 seven ninths of a block
 * high and each further level one ninth lower. A source and a falling column stay a whole block, as
 * Try it drew water and lava before, so a sea or a lake looks as it did. The colours are MSM's (see
 * `render/fallback-colours.ts`); the look itself is made with the redstone looks' model maker
 * (`render/redstone-looks.ts`), since water and lava always draw with MSM's look in Try it (the
 * game draws them in code, not from a model).
 *
 * Part of the lazy Try it chunk.
 */

/** The vanilla fluids drawn by level. */
export const LEVELLED_FLUIDS: ReadonlySet<string> = new Set(['minecraft:water', 'minecraft:lava']);

/** The highest `level` a fluid block state has. */
export const MAX_FLUID_LEVEL = 15;

/** The level at and above which a fluid is falling (drawn full). */
export const FALLING_LEVEL = 8;

/**
 * A fluid's height at `level` in the game, in sixteenths of a block: a source 8/9, each flowing
 * level one ninth lower, a falling column whole (the view draws a source whole too).
 */
export function fluidHeight(level: number): number {
  if (!Number.isFinite(level) || level < 0) return (8 / 9) * 16;
  if (level >= FALLING_LEVEL) return 16;
  return ((8 - Math.floor(level)) / 9) * 16;
}
