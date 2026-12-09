/**
 * Practice players drawn in Try it (ADR 0147 D13; reserve B914). B1160's scaffold: `TryItCanvas`
 * calls {@link drawPlayers} after the mobs, with the depth buffer kept; B1173 draws them as MSM's
 * own body in the team's colour (the mob field can carry what to draw). The stub draws none.
 */
import type { mat4 } from 'gl-matrix';
import type { MobField } from './mobs';

/** What a pass drawn after the mobs gets each frame. */
export interface AfterMobsPass {
  readonly gl: WebGLRenderingContext;
  readonly projection: mat4;
  readonly view: mat4;
  readonly eye: { readonly x: number; readonly y: number; readonly z: number };
  readonly partialTick: number;
  readonly mobs: MobField | null;
}

/** Draws the practice players; returns how many were drawn (none in the stub). */
export function drawPlayers(_pass: AfterMobsPass): number {
  return 0;
}
