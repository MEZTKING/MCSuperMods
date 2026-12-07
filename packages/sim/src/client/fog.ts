/**
 * A fluid's own fog (ADR 0142 D5): the colour and distances the player sees with the camera
 * inside a project fluid. A fluid with `fog` uses its colour, and `start` and `end` when given;
 * the rest come from the vanilla fluid it behaves like (`none` behaves like water). The look is
 * the same on every target (`ClientFacts.fluidFog` `own`), so nothing here depends on the
 * version.
 *
 * The vanilla numbers below are MSM's reading of the game's own fog, observed, not copied: water
 * starts 8 blocks behind the camera and is full at 96 once the eyes have adjusted, in the default
 * water fog colour; lava starts a quarter block away and is full at one block, in its orange
 * (approximations; verify at implementation).
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import type { Vec3 } from '../types.js';

/** The fog the player sees from inside a fluid. */
export interface FluidFogLook {
  /** `0xRRGGBB`. */
  readonly colour: number;
  /** Blocks from the camera where the fog starts (may be behind it, negative). */
  readonly start: number;
  /** Blocks from the camera where the fog is full. */
  readonly end: number;
  /** Whether the colour is the fluid's own (`fog` set) or the vanilla fluid's. */
  readonly own: boolean;
}

/** Water's fog as the preview draws it (approximate; see the module comment). */
export const WATER_FOG: FluidFogLook = Object.freeze({
  colour: 0x050533,
  start: -8,
  end: 96,
  own: false,
});

/** Lava's fog as the preview draws it (approximate; see the module comment). */
export const LAVA_FOG: FluidFogLook = Object.freeze({
  colour: 0x991a00,
  start: 0.25,
  end: 1,
  own: false,
});

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const finite = (value: Json | undefined): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** The fog of a fluid definition's `fog` and `behaves_like`, defaults resolved. */
export function fluidFogOf(fog: Json | undefined, behavesLike: Json | undefined): FluidFogLook {
  const base = behavesLike === 'lava' ? LAVA_FOG : WATER_FOG;
  if (!isRecord(fog)) return base;
  const colour = finite(fog.colour);
  if (colour === undefined) return base;
  const start = finite(fog.start) ?? base.start;
  const end = Math.max(0, finite(fog.end) ?? base.end);
  return Object.freeze({
    colour: Math.min(0xffffff, Math.max(0, Math.round(colour))),
    start,
    end,
    own: true,
  });
}

/**
 * How much of a thing `distance` blocks from the camera the fog hides, 0 to 1: nothing before
 * `start`, all of it from `end`, linear in between (as the game's environmental fog).
 */
export function fogAmount(look: FluidFogLook, distance: number): number {
  if (look.end <= look.start) return distance >= look.end ? 1 : 0;
  return Math.min(1, Math.max(0, (distance - look.start) / (look.end - look.start)));
}

/** The block the camera's eye is in. */
export function eyeBlock(eye: Vec3): { x: number; y: number; z: number } {
  return { x: Math.floor(eye.x), y: Math.floor(eye.y), z: Math.floor(eye.z) };
}

/**
 * The fog the camera sees with its eye at `eye`: the fog of the fluid whose block is there, or
 * `undefined` outside every project fluid. `blockAt` reads the block id at a position.
 */
export function cameraFog(
  eye: Vec3,
  blockAt: (pos: { x: number; y: number; z: number }) => string | null,
  fogs: ReadonlyMap<string, FluidFogLook>,
): FluidFogLook | undefined {
  const id = blockAt(eyeBlock(eye));
  return id === null ? undefined : fogs.get(id);
}
