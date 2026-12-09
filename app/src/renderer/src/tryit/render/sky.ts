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
 * `ambient_light`, `has_fixed_time` and `has_skylight` ({@link skyLightOf}; a fixed time is drawn
 * as day, about right).
 *
 * Part of the lazy Try it chunk.
 */

import type { Project } from '@msm/core';
import { skySwatch } from '../../studios/worldgen/dimension-type-model';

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
  /** `has_fixed_time`: the clock does not move; drawn as day. */
  readonly fixedTime: boolean;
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
  return {
    ambient: Math.min(1, Math.max(0, ambient)),
    fixedTime: object.has_fixed_time === true,
    skylight: object.has_skylight !== false,
  };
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

/** How bright a clear sky is at a time of day, 0 (night) to 1 (day). */
export function skyBrightness(timeOfDay: number): number {
  const f = Math.cos(sunAngle(timeOfDay) * Math.PI * 2) * 2 + 0.5;
  return Math.min(1, Math.max(0, f));
}

/** The most levels night takes off sky light (the game's 11). */
export const MAX_SKY_DARKENING = 11;

/** How many levels the time of day takes off sky light: 0 by day to 11 at night. */
export function skyDarkening(timeOfDay: number): number {
  return Math.floor((1 - skyBrightness(timeOfDay)) * MAX_SKY_DARKENING);
}

/** The darkest the sky colour goes at night, as a share of its daytime colour. */
const NIGHT_SKY = 0.1;

/** The sky colour at a time of day: the daytime colour darkened towards night. */
export function skyAt(
  rgb: readonly [number, number, number],
  timeOfDay: number,
): [number, number, number] {
  const f = NIGHT_SKY + (1 - NIGHT_SKY) * skyBrightness(timeOfDay);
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
