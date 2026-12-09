/**
 * The sky behind Try it's area (B483, ADR 0100 D4, ADR 0101 D5). By default it is MSM's own
 * plain blue-grey, on purpose not Minecraft's (ADR 0085 D7). A project dimension pointing at a
 * dimension type of the project's own (the Dimension flow's "Give it its own sky and rules", or
 * the Dimension Type Studio) offers its sky instead: the sky colour of the type's swatch
 * (`skySwatch`, B471), as one flat colour. No sun, moon, stars, fog or clouds are drawn.
 *
 * Night (ADR 0147 D7, B1163): with **Light** on, the colour darkens towards night by the area's
 * clock ({@link skyAt}), and the blocks' sky light is drawn that many levels darker
 * ({@link skyDarkening}: the game's sky angle and darkening for a clear sky, the same curve the
 * daylight detector reads in `@msm/sim`). A chosen sky also brings its dimension type's
 * `ambient_light`, `has_fixed_time` and `has_skylight` ({@link skyLightOf}). A fixed time (B1180)
 * is drawn at that time, the sky colour and the sky light both: the sun where the type's
 * `visual/sun_angle` stands it (noon when unset), or an older type's `fixed_time` in ticks.
 *
 * Part of the lazy Try it chunk.
 */

import type { Project } from '@msm/core';
import { attributeValue, readNumber, skySwatch } from '../../studios/worldgen/dimension-type-model';

/** MSM's own sky, the view's default. */
export const PREVIEW_SKY: readonly [number, number, number] = [0.58, 0.66, 0.74];

/** A sky the view can show. */
export interface SkyChoice {
  /** The dimension's id. */
  readonly dimension: string;
  /** The dimension's name in plain words, from its id. */
  readonly name: string;
  /** The project dimension type it uses. */
  readonly dimensionType: string;
  /** The sky colour, `#rrggbb`. */
  readonly hex: string;
  /** The same as 0..1 RGB. */
  readonly rgb: readonly [number, number, number];
}

/** What a dimension type says about light (ADR 0147 D7). */
export interface SkyLight {
  /** `ambient_light`, 0 to 1: the darkest a cell is drawn. */
  readonly ambient: number;
  /** `has_fixed_time` (or a `fixed_time`): the clock does not move. */
  readonly fixedTime: boolean;
  /**
   * With a fixed time, where the sun stands as a share of a turn (0 noon, 0.25 sunset, 0.5
   * midnight): drawn at that time. Absent: noon.
   */
  readonly fixedAngle?: number;
  /** `has_skylight`: false draws no sky light at all. */
  readonly skylight: boolean;
}

/** The overworld's: no ambient light, the clock moving, sky light. */
export const OVERWORLD_SKY_LIGHT: SkyLight = { ambient: 0, fixedTime: false, skylight: true };

/** The dimension type's light read from its data; the overworld's for anything missing. */
export function skyLightOfType(data: unknown): SkyLight {
  const object =
    typeof data === 'object' && data !== null && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  const ambient = typeof object.ambient_light === 'number' ? object.ambient_light : 0;
  const light = {
    ambient: Math.min(1, Math.max(0, ambient)),
    fixedTime: false,
    skylight: object.has_skylight !== false,
  };
  const angle = fixedAngleOfType(object);
  return angle === undefined ? light : { ...light, fixedTime: true, fixedAngle: angle };
}

/**
 * Where a dimension type with a fixed time stands the sun, as a share of a turn; `undefined` when
 * its clock moves. An older type's `fixed_time` (ticks) wins; else `has_fixed_time` with the
 * `visual/sun_angle` attribute (degrees, 0 noon), noon when unset.
 */
function fixedAngleOfType(object: Record<string, unknown>): number | undefined {
  const ticks = object.fixed_time;
  if (typeof ticks === 'number' && Number.isFinite(ticks)) return sunAngle(ticks);
  if (object.has_fixed_time !== true) return undefined;
  const attributes =
    typeof object.attributes === 'object' &&
    object.attributes !== null &&
    !Array.isArray(object.attributes)
      ? (object.attributes as Parameters<typeof attributeValue>[0])
      : {};
  const degrees = readNumber(attributeValue(attributes, 'minecraft:visual/sun_angle')) ?? 0;
  return (((degrees / 360) % 1) + 1) % 1;
}

/**
 * The light of the sky choices made by {@link projectSkies}, by their `rgb` tuple: the view hands
 * the canvas only the colour (`sky={sky.rgb}`), so the canvas finds the rest here.
 */
const LIGHT_BY_RGB = new WeakMap<readonly [number, number, number], SkyLight>();

/** The light of a sky colour handed out by {@link projectSkies}; `null` for MSM's own sky. */
export function skyLightOf(rgb: readonly [number, number, number] | null): SkyLight | null {
  return rgb === null ? null : (LIGHT_BY_RGB.get(rgb) ?? null);
}

/** Ticks in a day. */
const DAY_TICKS = 24000;

/** The sun's angle, 0 to 1, at a time of day (the game's curve: noon 0, midnight 0.5). */
function sunAngle(timeOfDay: number): number {
  const t = ((timeOfDay % DAY_TICKS) + DAY_TICKS) % DAY_TICKS;
  const d = (((t / DAY_TICKS - 0.25) % 1) + 1) % 1;
  const e = 0.5 - Math.cos(d * Math.PI) / 2;
  return (d * 2 + e) / 3;
}

/**
 * The sun's angle drawn for a time of day under a sky (0 to 1): the fixed angle of a sky with a
 * fixed time, else the clock's.
 */
export function drawnSunAngle(timeOfDay: number, sky?: SkyLight | null): number {
  return sky?.fixedTime === true ? (sky.fixedAngle ?? 0) : sunAngle(timeOfDay);
}

/** How bright a clear sky is with the sun at an angle (0 to 1, noon 0), 0 (night) to 1 (day). */
export function skyBrightnessAtAngle(angle: number): number {
  const f = Math.cos(angle * Math.PI * 2) * 2 + 0.5;
  return Math.min(1, Math.max(0, f));
}

/** How bright a clear sky is at a time of day, 0 (night) to 1 (day); a fixed time's sky at its time. */
export function skyBrightness(timeOfDay: number, sky?: SkyLight | null): number {
  return skyBrightnessAtAngle(drawnSunAngle(timeOfDay, sky));
}

/** The most levels night takes off sky light (the game's 11). */
export const MAX_SKY_DARKENING = 11;

/**
 * How many levels the time of day takes off sky light: 0 by day to 11 at night; under a sky with
 * a fixed time, at that time.
 */
export function skyDarkening(timeOfDay: number, sky?: SkyLight | null): number {
  return Math.floor((1 - skyBrightness(timeOfDay, sky)) * MAX_SKY_DARKENING);
}

/** The darkest the sky colour goes at night, as a share of its daytime colour. */
const NIGHT_SKY = 0.1;

/**
 * The sky colour at a time of day: the daytime colour darkened towards night; under a sky with a
 * fixed time, at that time.
 */
export function skyAt(
  rgb: readonly [number, number, number],
  timeOfDay: number,
  sky?: SkyLight | null,
): [number, number, number] {
  const f = NIGHT_SKY + (1 - NIGHT_SKY) * skyBrightness(timeOfDay, sky);
  return [rgb[0] * f, rgb[1] * f, rgb[2] * f];
}

const KIND_DIMENSION = 'minecraft:dimension';
const KIND_DIMENSION_TYPE = 'minecraft:dimension_type';

/** `[r, g, b]` (0..1) from `#rrggbb`; `null` for anything else. */
export function hexToRgb(hex: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (match === null) return null;
  const value = Number.parseInt(match[1] as string, 16);
  return [((value >> 16) & 0xff) / 255, ((value >> 8) & 0xff) / 255, (value & 0xff) / 255];
}

/** `Ruby Realm` from `mymod:ruby_realm`. */
function plainName(id: string): string {
  const path = id.slice(id.indexOf(':') + 1);
  return (path.split('/').at(-1) ?? path)
    .split('_')
    .filter((word) => word !== '')
    .map((word) => (word[0] ?? '').toUpperCase() + word.slice(1))
    .join(' ');
}

/** The skies of the project's dimensions that use a dimension type of the project, by id. */
export function projectSkies(project: Project | null): SkyChoice[] {
  // A session's project may be a partial one (a view test's); no namespaces, no skies.
  const namespaces: Project['namespaces'] | undefined = project?.namespaces;
  if (namespaces === undefined) return [];
  const elements = namespaces.flatMap((namespace) => namespace.elements);
  const types = new Map(
    elements
      .filter((element) => element.kind === KIND_DIMENSION_TYPE)
      .map((element) => [element.id as string, element.data] as const),
  );
  const out: SkyChoice[] = [];
  for (const element of elements) {
    if (element.kind !== KIND_DIMENSION) continue;
    const data = element.data;
    const type =
      typeof data === 'object' && data !== null && !Array.isArray(data) ? data.type : undefined;
    if (typeof type !== 'string' || !types.has(type)) continue;
    const hex = skySwatch(types.get(type)).top;
    const rgb = hexToRgb(hex);
    if (rgb === null) continue;
    LIGHT_BY_RGB.set(rgb, skyLightOfType(types.get(type)));
    out.push({ dimension: element.id, name: plainName(element.id), dimensionType: type, hex, rgb });
  }
  return out.sort((a, b) => (a.dimension < b.dimension ? -1 : a.dimension > b.dimension ? 1 : 0));
}
