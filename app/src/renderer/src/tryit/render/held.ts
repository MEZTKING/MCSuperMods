/**
 * Held items at a mob's hand, thrown things' trails and `msm:display` items drawn in Try it (ADR
 * 0147 D13). B1160's scaffold: `TryItCanvas` calls {@link drawHeld} after the practice players;
 * B1173 fills it. The stub draws none.
 */
import type { AfterMobsPass } from './players';

/** Draws held and displayed items; returns how many were drawn (none in the stub). */
export function drawHeld(_pass: AfterMobsPass): number {
  return 0;
}
