/**
 * Blockbench cubes to a mesh (ADR 0145 D5): a small adapter over what the existing `.bbmodel`
 * reader of `@msm/interop` (`convertBbmodel`) gives, handed in by the caller, so this package
 * needs no dependency on it. The shapes below are the reader's own (`GeoBone`, `GeoCube`, one
 * entry of a `GeoFile`'s `minecraft:geometry`), declared again by structure.
 *
 * Conventions are Blockbench's, as the app's model preview follows them
 * (`app/src/renderer/src/preview/geo/geometry.ts`): the scene is the file's space with x
 * mirrored, which is also how the model stands in the game (north is -z); pivots have x negated
 * and rest rotations x and y negated; rotations are `Rz * Ry * Rx` in degrees; a bone turns about
 * its pivot inside its parent; inflate grows a cube on every side; box UV lays the six faces out
 * from the cube's floored size.
 */
import { note, refusal } from './codes';
import { FloatList } from './grow';
import { plainMaterial } from './material';
import { identity, type Mat4, multiply, rotationZyx, translation } from './matrix';
import type { ModelMesh, ModelReadResult } from './types';

type V3 = readonly [number, number, number];

/** One face's place on the picture, in pixels. */
export interface ModelCubeFaceUv {
  uv: readonly [number, number];
  uv_size?: readonly [number, number];
  uv_rotation?: number;
}

/** A cube of a bone, as the `.bbmodel` reader writes it. */
export interface ModelCube {
  origin: V3;
  size: V3;
  inflate?: number;
  pivot?: V3;
  rotation?: V3;
  mirror?: boolean;
  uv:
    | readonly [number, number]
    | Partial<Record<'north' | 'east' | 'south' | 'west' | 'up' | 'down', ModelCubeFaceUv>>;
}

/** A bone, as the `.bbmodel` reader writes it. */
export interface ModelCubeBone {
  name: string;
  parent?: string;
  pivot: V3;
  rotation?: V3;
  mirror?: boolean;
  inflate?: number;
  cubes?: readonly ModelCube[];
}

/** One geometry of the `.bbmodel` reader's result: `geometry['minecraft:geometry'][0]`. */
export interface ModelCubes {
  description: { texture_width: number; texture_height: number };
  bones?: readonly ModelCubeBone[];
}

const FACES = ['east', 'west', 'up', 'down', 'south', 'north'] as const;
type Face = (typeof FACES)[number];

interface Rect {
  u1: number;
  v1: number;
  u2: number;
  v2: number;
}

function boxRects(
  size: V3,
  offset: readonly [number, number],
  mirror: boolean,
): Record<Face, Rect> {
  const x = Math.floor(size[0] + 1e-7);
  const y = Math.floor(size[1] + 1e-7);
  const z = Math.floor(size[2] + 1e-7);
  const faces: Record<Face, { from: [number, number]; size: [number, number] }> = {
    east: { from: [0, z], size: [z, y] },
    west: { from: [z + x, z], size: [z, y] },
    up: { from: [z + x, z], size: [-x, -z] },
    down: { from: [z + x * 2, 0], size: [-x, z] },
    south: { from: [z * 2 + x, z], size: [x, y] },
    north: { from: [z, z], size: [x, y] },
  };
  if (mirror) {
    for (const face of FACES) {
      faces[face].from[0] += faces[face].size[0];
      faces[face].size[0] *= -1;
    }
    [faces.east, faces.west] = [faces.west, faces.east];
  }
  const out = {} as Record<Face, Rect>;
  for (const face of FACES) {
    const entry = faces[face];
    out[face] = {
      u1: entry.from[0] + offset[0],
      v1: entry.from[1] + offset[1],
      u2: entry.from[0] + entry.size[0] + offset[0],
      v2: entry.from[1] + entry.size[1] + offset[1],
    };
  }
  return out;
}

function faceRect(face: Face, entry: ModelCubeFaceUv, size: V3): Rect {
  const own: [number, number] =
    face === 'east' || face === 'west'
      ? [size[2], size[1]]
      : face === 'up' || face === 'down'
        ? [size[0], size[2]]
        : [size[0], size[1]];
  const w = entry.uv_size?.[0] ?? own[0];
  const h = entry.uv_size?.[1] ?? own[1];
  const rect = { u1: entry.uv[0], v1: entry.uv[1], u2: entry.uv[0] + w, v2: entry.uv[1] + h };
  return face === 'up' || face === 'down'
    ? { u1: rect.u2, v1: rect.v2, u2: rect.u1, v2: rect.v1 }
    : rect;
}

/** A face's corners: top left, top right, bottom left, bottom right, seen from outside. */
function faceCorners(face: Face, a: V3, b: V3): [V3, V3, V3, V3] {
  const [x0, y0, z0] = a;
  const [x1, y1, z1] = b;
  switch (face) {
    case 'east':
      return [
        [x1, y1, z1],
        [x1, y1, z0],
        [x1, y0, z1],
        [x1, y0, z0],
      ];
    case 'west':
      return [
        [x0, y1, z0],
        [x0, y1, z1],
        [x0, y0, z0],
        [x0, y0, z1],
      ];
    case 'up':
      return [
        [x0, y1, z0],
        [x1, y1, z0],
        [x0, y1, z1],
        [x1, y1, z1],
      ];
    case 'down':
      return [
        [x0, y0, z1],
        [x1, y0, z1],
        [x0, y0, z0],
        [x1, y0, z0],
      ];
    case 'south':
      return [
        [x0, y1, z1],
        [x1, y1, z1],
        [x0, y0, z1],
        [x1, y0, z1],
      ];
    default:
      return [
        [x1, y1, z0],
        [x0, y1, z0],
        [x1, y0, z0],
        [x0, y0, z0],
      ];
  }
}

/** Two triangles a face, anticlockwise seen from outside. */
const TRIANGLES = [0, 2, 1, 2, 3, 1] as const;

const finite = (v: V3 | undefined): v is V3 =>
  Array.isArray(v) && v.length >= 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));

/**
 * Makes a mesh of a Blockbench model's cubes, in blocks' sixteenths, standing as it stands in
 * Blockbench. The mesh has one material with one picture: the model's first texture, which the
 * caller decodes and hands to the voxeliser as picture 0.
 *
 * @param cubes - One geometry of the `.bbmodel` reader's result.
 */
export function meshFromCubes(cubes: ModelCubes): ModelReadResult {
  const width = Math.max(1, Number(cubes.description?.texture_width) || 64);
  const height = Math.max(1, Number(cubes.description?.texture_height) || 64);
  const bones = (cubes.bones ?? []).filter((bone) => bone !== null && typeof bone === 'object');
  const index = new Map<string, number>();
  bones.forEach((bone, i) => {
    if (!index.has(bone.name)) index.set(bone.name, i);
  });
  const scenePivot = (bone: ModelCubeBone): V3 =>
    finite(bone.pivot) ? [-bone.pivot[0], bone.pivot[1], bone.pivot[2]] : [0, 0, 0];

  // Each bone's place in the scene; a bone whose parents loop is a root.
  const world: (Mat4 | undefined)[] = bones.map(() => undefined);
  const matrixOf = (i: number, trail: Set<number>): Mat4 => {
    const known = world[i];
    if (known !== undefined) return known;
    const bone = bones[i] as ModelCubeBone;
    const pivot = scenePivot(bone);
    let parentMatrix = identity();
    let parentPivot: V3 = [0, 0, 0];
    const parent = bone.parent === undefined ? undefined : index.get(bone.parent);
    if (parent !== undefined && parent !== i && !trail.has(parent)) {
      trail.add(i);
      parentMatrix = matrixOf(parent, trail);
      parentPivot = scenePivot(bones[parent] as ModelCubeBone);
    }
    let local = translation(
      pivot[0] - parentPivot[0],
      pivot[1] - parentPivot[1],
      pivot[2] - parentPivot[2],
    );
    if (finite(bone.rotation)) {
      local = multiply(local, rotationZyx(-bone.rotation[0], -bone.rotation[1], bone.rotation[2]));
    }
    const matrix = multiply(parentMatrix, local);
    world[i] = matrix;
    return matrix;
  };

  const positions = new FloatList(1 << 10);
  const uvs = new FloatList(1 << 10);
  let leftOut = 0;
  bones.forEach((bone, i) => {
    const boneMatrix = matrixOf(i, new Set());
    const bonePivot = scenePivot(bone);
    for (const cube of bone.cubes ?? []) {
      if (!finite(cube.origin) || !finite(cube.size)) {
        leftOut += 1;
        continue;
      }
      const inflate = typeof cube.inflate === 'number' ? cube.inflate : (bone.inflate ?? 0);
      const mirror = typeof cube.mirror === 'boolean' ? cube.mirror : bone.mirror === true;
      const x0 = -(cube.origin[0] + cube.size[0]);
      const from: V3 = [x0 - inflate, cube.origin[1] - inflate, cube.origin[2] - inflate];
      const to: V3 = [
        x0 + cube.size[0] + inflate,
        cube.origin[1] + cube.size[1] + inflate,
        cube.origin[2] + cube.size[2] + inflate,
      ];
      // The cube in its bone: about the cube's own pivot when it is turned.
      let local: Mat4;
      if (finite(cube.rotation) && cube.rotation.some((r) => r !== 0)) {
        const pivot: V3 = finite(cube.pivot)
          ? [-cube.pivot[0], cube.pivot[1], cube.pivot[2]]
          : [0, 0, 0];
        local = multiply(
          multiply(
            translation(pivot[0] - bonePivot[0], pivot[1] - bonePivot[1], pivot[2] - bonePivot[2]),
            rotationZyx(-cube.rotation[0], -cube.rotation[1], cube.rotation[2]),
          ),
          translation(-pivot[0], -pivot[1], -pivot[2]),
        );
      } else {
        local = translation(-bonePivot[0], -bonePivot[1], -bonePivot[2]);
      }
      const m = multiply(boneMatrix, local);
      const faces: { face: Face; rect: Rect; turn: number }[] = [];
      if (Array.isArray(cube.uv)) {
        const rects = boxRects(
          cube.size,
          [Number(cube.uv[0]) || 0, Number(cube.uv[1]) || 0],
          mirror,
        );
        for (const face of FACES) faces.push({ face, rect: rects[face], turn: 0 });
      } else if (cube.uv !== null && typeof cube.uv === 'object') {
        const perFace = cube.uv as Partial<Record<Face, ModelCubeFaceUv>>;
        for (const face of FACES) {
          const entry = perFace[face];
          if (entry === undefined || !Array.isArray(entry.uv)) continue;
          faces.push({
            face,
            rect: faceRect(face, entry, cube.size),
            turn: entry.uv_rotation ?? 0,
          });
        }
      } else {
        leftOut += 1;
        continue;
      }
      for (const { face, rect, turn } of faces) {
        const corners = faceCorners(face, from, to);
        let cornerUvs: [number, number][] = [
          [rect.u1, rect.v1],
          [rect.u2, rect.v1],
          [rect.u1, rect.v2],
          [rect.u2, rect.v2],
        ];
        for (let left = turn; left > 0; left -= 90) {
          const [a, b, c, d] = cornerUvs as [
            [number, number],
            [number, number],
            [number, number],
            [number, number],
          ];
          cornerUvs = [c, a, d, b];
        }
        for (const n of TRIANGLES) {
          const [x, y, z] = corners[n] as V3;
          positions.push3(
            (m[0] as number) * x + (m[4] as number) * y + (m[8] as number) * z + (m[12] as number),
            (m[1] as number) * x + (m[5] as number) * y + (m[9] as number) * z + (m[13] as number),
            (m[2] as number) * x + (m[6] as number) * y + (m[10] as number) * z + (m[14] as number),
          );
          const uv = cornerUvs[n] as [number, number];
          uvs.push2(uv[0] / width, uv[1] / height);
        }
      }
    }
  });
  const triangles = positions.length / 9;
  if (triangles === 0) {
    return { problems: [refusal('buildings.model-empty', 'This model has no cubes.')] };
  }
  const material = plainMaterial();
  material.colour = [1, 1, 1];
  material.image = 0;
  material.wrapS = 'clamp';
  material.wrapT = 'clamp';
  const mesh: ModelMesh = {
    triangles,
    positions: positions.done(),
    uvs: uvs.done(),
    materialOf: new Int32Array(triangles),
    materials: [material],
    images: [{ name: 'texture' }],
  };
  return {
    mesh,
    problems:
      leftOut === 0
        ? []
        : [
            note(
              'buildings.model-parts-left-out',
              `${leftOut.toLocaleString('en-GB')} of the model's cubes have no size or no place on the picture and were left out.`,
            ),
          ],
  };
}
