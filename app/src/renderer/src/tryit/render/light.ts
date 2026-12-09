/**
 * Light drawn in Try it (ADR 0147 D7, A4). B1160's scaffold: `TryItCanvas` calls
 * {@link lightPass} after it rebuilds chunk meshes, with the chunks rebuilt; B1163 multiplies their
 * vertex colours by the light (smooth, from `LocalWorldSource.light`). The stub leaves them as
 * they are, which is today's look.
 */
import type { Mesh } from 'deepslate/render';

/** What the light pass sees after a rebuild. */
export interface LightPassInput {
  /** The meshes rebuilt this frame (opaque and see-through). */
  readonly meshes: readonly Mesh[];
  /** Whether **Light** is on in the side panel. */
  readonly on: boolean;
}

/** Lights the rebuilt meshes; returns how many it changed (none in the stub). */
export function lightPass(_input: LightPassInput): number {
  return 0;
}
