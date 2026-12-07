/**
 * Carver files (`worldgen/carver`) read from the data format's fields (ADR 0139 D19; B1030
 * S24, S25). The game has two carver types on both targets (`minecraft:cave`, which vanilla's
 * `nether_cave` file uses too, and `minecraft:canyon`); 26.x carver files carry no `lava_level`
 * and no `replaceable` field, so none is read. Any other type is left out and named by the stage.
 *
 * Cave fields: `probability`, `y` (a height provider), `count` (an int provider),
 * `thickness`, `horizontal_radius_multiplier`, `vertical_radius_multiplier`, `floor_level`
 * (float providers), `room_vertical_radius_multiplier` and `start_vertical_radius_multiplier`
 * (float providers, optional), `weird_thickness_bias`. Canyon fields: `probability`, `y`,
 * `vertical_rotation` and the `shape`'s `distance_factor`, `thickness`,
 * `horizontal_radius_factor` (float providers), `y_scale` and `width_smoothness`.
 */

/** The carver types the stage draws (the rest are named, not drawn). */
export const CARVER_TYPES: readonly string[] = Object.freeze([
  'minecraft:cave',
  'minecraft:canyon',
]);

export interface CaveCarver {
  readonly kind: 'cave';
  readonly probability: number;
  readonly y: unknown;
  readonly count: unknown;
  readonly thickness: unknown;
  readonly horizontal: unknown;
  readonly vertical: unknown;
  readonly floor: unknown;
  readonly room: unknown;
  readonly start: unknown;
  readonly weird: boolean;
}

export interface CanyonCarver {
  readonly kind: 'canyon';
  readonly probability: number;
  readonly y: unknown;
  readonly rotation: unknown;
  readonly distance: unknown;
  readonly thickness: unknown;
  readonly horizontal: unknown;
  readonly yScale: number;
  readonly smoothness: number;
}

export type CarverConfig = CaveCarver | CanyonCarver;

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A carver file's type with the `minecraft` namespace, or '' when it has none. */
export function carverType(json: unknown): string {
  if (!isObject(json) || typeof json.type !== 'string') return '';
  return json.type.includes(':') ? json.type : `minecraft:${json.type}`;
}

/** A carver file as the stage draws it; undefined for a type it does not draw. */
export function readCarver(json: unknown): CarverConfig | undefined {
  if (!isObject(json)) return undefined;
  const type = carverType(json);
  const probability = Math.min(1, Math.max(0, num(json.probability, 0)));
  if (type === 'minecraft:cave') {
    return {
      kind: 'cave',
      probability,
      y: json.y,
      count: json.count ?? 0,
      thickness: json.thickness ?? 1,
      horizontal: json.horizontal_radius_multiplier ?? 1,
      vertical: json.vertical_radius_multiplier ?? 1,
      floor: json.floor_level ?? -0.7,
      room: json.room_vertical_radius_multiplier ?? 0.5,
      start: json.start_vertical_radius_multiplier ?? 1,
      weird: json.weird_thickness_bias === true,
    };
  }
  if (type === 'minecraft:canyon') {
    const shape = isObject(json.shape) ? json.shape : {};
    return {
      kind: 'canyon',
      probability,
      y: json.y,
      rotation: json.vertical_rotation ?? 0,
      distance: shape.distance_factor ?? 1,
      thickness: shape.thickness ?? 2,
      horizontal: shape.horizontal_radius_factor ?? 1,
      yScale: num(shape.y_scale, 3),
      smoothness: Math.max(1, num(shape.width_smoothness, 3)),
    };
  }
  return undefined;
}
