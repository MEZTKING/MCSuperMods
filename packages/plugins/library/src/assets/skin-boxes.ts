/**
 * The geometry of box skins (ADR 0073 D1, ADR 0141 D2): where each face of a model's box-UV
 * cube lies on its texture, how much lighter or darker each side is, the humanoid boxes of the
 * Custom mob starter's own model and {@link boxesOfGeoModel}, which reads the boxes of any
 * `msm:geo_model` geometry. The Mob Studio and Make a skin with AI use it; the placeholder box
 * skins (`boxSkinPng`) draw on it. Nothing here draws a picture.
 *
 * @packageDocumentation
 */

import type { JsonObject } from '@msm/plugin-api';
import { bipedGeometry } from '../content/entities';
import type { SkinBox } from './png';

/** A side of a box. */
export type BoxSide = 'top' | 'bottom' | 'east' | 'front' | 'west' | 'back';

/** One face of a box on its texture: where it lies and which side of the box it is. */
export interface BoxFace {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly side: BoxSide;
}

/**
 * The six faces of a box-UV cube on its texture, in the order the game unfolds them: the top
 * and bottom above, then east, front (north), west and back in a row below. East is left of
 * the front face and west right of it.
 */
export function boxFaces(box: Pick<SkinBox, 'u' | 'v' | 'w' | 'h' | 'd'>): BoxFace[] {
  const { u, v, w, h, d } = box;
  return [
    { x: u + d, y: v, w, h: d, side: 'top' },
    { x: u + d + w, y: v, w, h: d, side: 'bottom' },
    { x: u, y: v + d, w: d, h, side: 'east' },
    { x: u + d, y: v + d, w, h, side: 'front' },
    { x: u + d + w, y: v + d, w: d, h, side: 'west' },
    { x: u + 2 * d + w, y: v + d, w, h, side: 'back' },
  ];
}

/**
 * How many shades lighter (or, below zero, darker) each side is than the front (ADR 0092 D8):
 * the top one lighter, the bottom and the sides one darker; the back, turned away from the
 * light, as dark as the sides.
 */
export const SIDE_SHADE: Readonly<Record<BoxSide, number>> = Object.freeze({
  top: 1,
  bottom: -1,
  east: -1,
  front: 0,
  west: -1,
  back: -1,
});

/** How much a pixel faces the light within a face: 1 at its top-left corner, -1 at the other. */
export function faceLean(fx: number, fy: number, w: number, h: number): number {
  return ((w - 1) / 2 - fx) / Math.max(1, w - 1) + ((h - 1) / 2 - fy) / Math.max(1, h - 1);
}

/** The bone whose first cube gets the eyes, as the mob presets name it. */
const FACE_BONE = 'head';

/**
 * The box-UV cubes of an `msm:geo_model` geometry (Bedrock geometry, `minecraft:geometry`, or
 * the older `geometry.<name>` form), as its skin unfolds them: the first cube of the `head`
 * bone is a `face` (eyes on its front), cubes of a bone whose name has `saddle` in it are the
 * saddle, the rest `plain`. Sizes are rounded down to whole pixels, as box UV lays them out.
 * Gives `null` when any cube maps its faces one by one (per-face UV), or when the data is not a
 * geometry at all, since then there are no boxes to shade (plan limit A4); a geometry without
 * cubes gives an empty list.
 *
 * @param geometry - The data of an `msm:geo_model` element.
 */
export function boxesOfGeoModel(geometry: JsonObject): SkinBox[] | null {
  const entry = geometryEntry(geometry);
  if (entry === undefined) return null;
  const bones = entry.bones;
  if (bones === undefined) return [];
  if (!Array.isArray(bones)) return null;
  const boxes: SkinBox[] = [];
  for (const bone of bones) {
    if (bone === null || typeof bone !== 'object' || Array.isArray(bone)) return null;
    const name = typeof bone.name === 'string' ? bone.name : '';
    const cubes = bone.cubes;
    if (cubes === undefined) continue;
    if (!Array.isArray(cubes)) return null;
    let first = true;
    for (const cube of cubes) {
      if (cube === null || typeof cube !== 'object' || Array.isArray(cube)) return null;
      const uv = cube.uv ?? [0, 0];
      const size = cube.size ?? [0, 0, 0];
      if (!isNumbers(uv, 2) || !isNumbers(size, 3)) return null;
      const [u = 0, v = 0] = uv;
      const [w = 0, h = 0, d = 0] = size;
      const role: SkinBox['role'] = /saddle/i.test(name)
        ? 'saddle'
        : name === FACE_BONE && first
          ? 'face'
          : 'plain';
      first = false;
      boxes.push({
        u: Math.floor(u),
        v: Math.floor(v),
        w: Math.floor(Math.abs(w)),
        h: Math.floor(Math.abs(h)),
        d: Math.floor(Math.abs(d)),
        role,
      });
    }
  }
  return boxes;
}

/** Whether a value is an array of `count` finite numbers. */
function isNumbers(value: unknown, count: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === count &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

/** The geometry object with the bones: the first `minecraft:geometry` entry or the old form. */
function geometryEntry(geometry: JsonObject): { bones?: unknown } | undefined {
  const list = geometry['minecraft:geometry'];
  if (Array.isArray(list)) {
    const first = list[0];
    return first !== null && typeof first === 'object' && !Array.isArray(first)
      ? (first as { bones?: unknown })
      : undefined;
  }
  const old = Object.keys(geometry)
    .filter((key) => key.startsWith('geometry.'))
    .sort()[0];
  if (old === undefined) return undefined;
  const value = geometry[old];
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as { bones?: unknown })
    : undefined;
}

/**
 * The humanoid boxes of the Custom mob starter's own model (`bipedGeometry` in
 * `content/entities.ts`, the 64 by 64 player-skin layout without the second layer): body, head
 * (the face), two arms and two legs. Read from MSM's model, not from a vanilla file.
 */
export const HUMANOID_SKIN_BOXES: readonly Readonly<SkinBox>[] = Object.freeze(
  (boxesOfGeoModel(bipedGeometry('humanoid')) ?? []).map((box) => Object.freeze(box)),
);
