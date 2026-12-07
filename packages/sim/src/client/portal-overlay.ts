/**
 * A portal's own overlay (ADR 0142 D9 as amended after the spike B1000): while a player stands in
 * a portal whose `travel.overlay` is an object, the runtime draws its picture over the screen with
 * vanilla's strength curve, measured on both targets (`ClientFacts.portalOverlay.curve`): up
 * `risePerTick` a tick to `max`, down `fallPerTick` a tick after the player leaves. The Portal
 * section's **Play** and Try it run this curve.
 */
import type { ClientPortalCurve, Json, JsonObject } from '@msm/plugin-api';

/** The strength after one tick, inside the portal or not. */
export function stepOverlayStrength(
  strength: number,
  inside: boolean,
  curve: ClientPortalCurve,
): number {
  const next = inside ? strength + curve.risePerTick : strength - curve.fallPerTick;
  return Math.min(curve.max, Math.max(0, next));
}

/**
 * The strength a tick over a stay of `ticksInside` ticks followed by `ticksAfter` ticks outside,
 * from 0: one value per tick, the first after the first tick.
 */
export function overlayStrengths(
  curve: ClientPortalCurve,
  ticksInside: number,
  ticksAfter: number,
): number[] {
  const out: number[] = [];
  let strength = 0;
  for (let tick = 0; tick < ticksInside + ticksAfter; tick += 1) {
    strength = stepOverlayStrength(strength, tick < ticksInside, curve);
    out.push(strength);
  }
  return out;
}

/** Ticks from 0 to the curve's top while inside (64 for 0.0125 a tick to 0.8). */
export function ticksToFull(curve: ClientPortalCurve): number {
  return curve.risePerTick <= 0 ? 0 : Math.ceil(curve.max / curve.risePerTick - 1e-9);
}

/** A portal's own overlay, read from `travel.overlay` (`true`, `false` or an object). */
export interface PortalOverlayLook {
  /** `vanilla`: `true` or absent; `none`: `false`; `own`: an object. */
  readonly kind: 'vanilla' | 'none' | 'own';
  readonly picture?: string;
  /** `0xRRGGBB`. */
  readonly tint?: number;
  readonly sound?: string;
  readonly wobble: boolean;
}

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The overlay of a portal's `travel.overlay` value. */
export function readPortalOverlay(value: Json | undefined): PortalOverlayLook {
  if (value === false) return { kind: 'none', wobble: false };
  if (!isRecord(value)) return { kind: 'vanilla', wobble: true };
  const picture =
    typeof value.picture === 'string' && value.picture !== '' ? value.picture : undefined;
  const sound = typeof value.sound === 'string' && value.sound !== '' ? value.sound : undefined;
  const tint =
    typeof value.tint === 'number' && Number.isInteger(value.tint)
      ? value.tint & 0xffffff
      : undefined;
  return {
    kind: 'own',
    ...(picture === undefined ? {} : { picture }),
    ...(tint === undefined ? {} : { tint }),
    ...(sound === undefined ? {} : { sound }),
    wobble: value.wobble === true,
  };
}
