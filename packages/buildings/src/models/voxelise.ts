/**
 * The voxeliser (ADR 0145 D5, A7): a model's triangles to blocks at a chosen size.
 *
 * - **The surface.** Each triangle is cut into the layers of blocks it passes through, each layer
 *   into its rows, and a row's piece gives the blocks it crosses: only the blocks a triangle
 *   really touches are visited, so one huge triangle costs what it crosses and not its whole box.
 * - **Inside.** Whatever cannot be reached from outside the box without passing the surface is
 *   inside. **Hollow** fills one more layer behind the surface (a shell two blocks thick);
 *   **Solid** fills all of it.
 * - **Colours.** A block takes the colour of the nearest point of the surface to its middle: the
 *   picture's texel there times the material's colour. A see-through texel (alpha under 8) is
 *   passed over: the block takes the material's own colour when the file gave one, and its
 *   neighbours' colour otherwise. Blocks inside take the colour of the surface nearest to them.
 *   Each colour becomes the nearest block of the chosen set in CIELAB.
 */

import {
  type BlockColourTable,
  createBlockMatcher,
  linearToSrgb,
  MIN_ALPHA,
  srgbToLinear,
} from '../colours';
import { BUILDING_LIMITS } from '../model/limits';
import { note, refusal } from './codes';
import { FloatList, IntList } from './grow';
import type {
  ModelMaterial,
  ModelMesh,
  ModelTexture,
  ModelUp,
  ModelWrap,
  VoxeliseResult,
  VoxelSettings,
} from './types';

/** The size a model is made at when none is chosen, and the sizes that can be. */
export const DEFAULT_MODEL_SIZE = 32;
export const MIN_MODEL_SIZE = 8;
export const MAX_MODEL_SIZE = 256;

/** What {@link voxelise} is handed besides the model. */
export interface VoxeliseOptions extends Pick<VoxelSettings, 'size' | 'up' | 'fill'> {
  /** The block colour table, made from the user's own Minecraft files. */
  colourTable: BlockColourTable;
  /** The blocks to choose from ({@link modelBlockSet}, or the user's own list). */
  blocks: Iterable<string>;
  /**
   * The model's pictures, decoded by the caller, in the order of the mesh's `images`; a picture
   * that could not be decoded is `undefined`, and its surfaces take their material's colour.
   */
  textures?: readonly (ModelTexture | undefined)[];
  /** The building's name. */
  name?: string;
}

/** How each way up turns the model: which of its axes becomes x, y and z, and the signs. */
const TURNS: Readonly<Record<ModelUp, readonly [number, number, number, number, number, number]>> =
  {
    y: [0, 1, 2, 1, 1, 1],
    '-y': [0, 1, 2, 1, -1, -1],
    z: [0, 2, 1, 1, 1, -1],
    '-z': [0, 2, 1, 1, -1, 1],
    x: [1, 0, 2, -1, 1, 1],
    '-x': [1, 0, 2, 1, -1, 1],
  };

const LINEAR = Float64Array.from({ length: 256 }, (_, channel) => srgbToLinear(channel));
const GREY = (128 << 16) | (128 << 8) | 128;
/** A place within this of a whole number of blocks is on it (models drawn on a grid). */
const SNAP = 1e-4;

const EMPTY = 0;
const SURFACE = 1;
const OUTSIDE = 2;
const INSIDE = 3;

function pack(r: number, g: number, b: number): number {
  return (
    (Math.round(linearToSrgb(r)) << 16) |
    (Math.round(linearToSrgb(g)) << 8) |
    Math.round(linearToSrgb(b))
  );
}

function wrap(value: number, mode: ModelWrap): number {
  if (mode === 'clamp') return Math.min(1, Math.max(0, value));
  if (mode === 'mirror') {
    const t = value - Math.floor(value / 2) * 2;
    return t > 1 ? 2 - t : t;
  }
  return value - Math.floor(value);
}

function emptyResult(
  options: VoxeliseOptions,
  problems: VoxeliseResult['problems'],
): VoxeliseResult {
  const blocks: VoxeliseResult['blocks'] = {
    size: [0, 0, 0],
    palette: [],
    blocks: new Int32Array(0),
    blockEntities: [],
    entities: [],
  };
  if (options.name !== undefined) blocks.name = options.name;
  return { blocks, problems, stats: { triangles: 0, surface: 0, inside: 0, blocks: 0 } };
}

/**
 * Which slot each block of the grid has. A small grid has a slot number a block; a large one,
 * where only the model's own blocks are ever asked for, keeps them in a hash table, so the
 * memory follows the model and not the box.
 */
class CellSlots {
  private readonly dense: Int32Array | undefined;
  private keys = new Int32Array(0);
  private values = new Int32Array(0);
  private mask = 0;
  private used = 0;

  constructor(total: number) {
    if (total <= 1 << 21) {
      this.dense = new Int32Array(total);
    } else {
      this.resize(1 << 17);
    }
  }

  private resize(size: number): void {
    const keys = this.keys;
    const values = this.values;
    this.keys = new Int32Array(size);
    this.values = new Int32Array(size);
    this.mask = size - 1;
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i] as number;
      if (key === 0) continue;
      let at = Math.imul(key, 0x9e3779b1) & this.mask;
      while (this.keys[at] !== 0) at = (at + 1) & this.mask;
      this.keys[at] = key;
      this.values[at] = values[i] as number;
    }
  }

  /** A block's slot, or -1. */
  get(cell: number): number {
    if (this.dense !== undefined) return (this.dense[cell] as number) - 1;
    const key = cell + 1;
    let at = Math.imul(key, 0x9e3779b1) & this.mask;
    for (;;) {
      const found = this.keys[at] as number;
      if (found === key) return this.values[at] as number;
      if (found === 0) return -1;
      at = (at + 1) & this.mask;
    }
  }

  /** Gives a block that has none its slot. */
  set(cell: number, slot: number): void {
    if (this.dense !== undefined) {
      this.dense[cell] = slot + 1;
      return;
    }
    if (this.used * 2 >= this.keys.length) this.resize(this.keys.length * 2);
    const key = cell + 1;
    let at = Math.imul(key, 0x9e3779b1) & this.mask;
    while (this.keys[at] !== 0) at = (at + 1) & this.mask;
    this.keys[at] = key;
    this.values[at] = slot;
    this.used += 1;
  }
}

/** One row of the sweep towards higher x, z and y: outside spreads from the blocks before. */
function sweepUp(state: Uint8Array, start: number, dx: number, px: number, plane: number): void {
  for (let cell = start + 1; cell <= start + dx; cell += 1) {
    if (
      state[cell] === EMPTY &&
      (state[cell - 1] === OUTSIDE ||
        state[cell - px] === OUTSIDE ||
        state[cell - plane] === OUTSIDE)
    ) {
      state[cell] = OUTSIDE;
    }
  }
}

/**
 * One row of the sweep back. A block reached here may lie before a block this sweep has passed
 * already and left empty: those are handed to `push`, to be filled from afterwards.
 */
function sweepDown(
  state: Uint8Array,
  start: number,
  dx: number,
  px: number,
  plane: number,
  push: (cell: number) => void,
): void {
  for (let cell = start + dx; cell > start; cell -= 1) {
    if (
      state[cell] === EMPTY &&
      (state[cell + 1] === OUTSIDE ||
        state[cell + px] === OUTSIDE ||
        state[cell + plane] === OUTSIDE)
    ) {
      state[cell] = OUTSIDE;
      if (state[cell + 1] === EMPTY) push(cell + 1);
      if (state[cell + px] === EMPTY) push(cell + px);
      if (state[cell + plane] === EMPTY) push(cell + plane);
    }
  }
}

/**
 * Marks everything that can be reached from the box's faces without passing the surface as
 * outside. Two sweeps through the grid, one each way, reach all of it for most shapes; what they
 * leave (a space reached only round a corner) is filled from there, a run of blocks at a time.
 */
function markOutside(state: Uint8Array, dx: number, dy: number, dz: number): void {
  const px = dx + 2;
  const pz = dz + 2;
  const plane = px * pz;
  // The spare blocks round the grid are outside.
  for (let y = 0; y < dy + 2; y += 1) {
    for (let z = 0; z < pz; z += 1) {
      const start = (y * pz + z) * px;
      if (y === 0 || y === dy + 1 || z === 0 || z === pz - 1) {
        state.fill(OUTSIDE, start, start + px);
      } else {
        state[start] = OUTSIDE;
        state[start + px - 1] = OUTSIDE;
      }
    }
  }
  let seeds = new Int32Array(1 << 10);
  let count = 0;
  const push = (cell: number): void => {
    if (count === seeds.length) {
      const bigger = new Int32Array(seeds.length * 2);
      bigger.set(seeds);
      seeds = bigger;
    }
    seeds[count] = cell;
    count += 1;
  };
  for (let y = 1; y <= dy; y += 1) {
    for (let z = 1; z <= dz; z += 1) sweepUp(state, (y * pz + z) * px, dx, px, plane);
  }
  for (let y = dy; y >= 1; y -= 1) {
    for (let z = dz; z >= 1; z -= 1) sweepDown(state, (y * pz + z) * px, dx, px, plane, push);
  }
  // What the sweeps left, and everything that can be reached from it.
  while (count > 0) {
    count -= 1;
    const seed = seeds[count] as number;
    if (state[seed] !== EMPTY) continue;
    let left = seed;
    while (state[left - 1] === EMPTY) left -= 1;
    let right = seed;
    while (state[right + 1] === EMPTY) right += 1;
    for (let cell = left; cell <= right; cell += 1) state[cell] = OUTSIDE;
    for (let side = 0; side < 4; side += 1) {
      const step = side === 0 ? -px : side === 1 ? px : side === 2 ? -plane : plane;
      let open = false;
      for (let cell = left + step; cell <= right + step; cell += 1) {
        if (state[cell] === EMPTY) {
          if (!open) push(cell);
          open = true;
        } else {
          open = false;
        }
      }
    }
  }
}

/**
 * Turns a model into blocks.
 *
 * @param mesh - The model ({@link readModel} or {@link meshFromCubes}).
 * @param options - The size, which way is up, hollow or solid, the blocks to choose from with
 *   the colour table, and the model's decoded pictures.
 * @returns The blocks as a copy, its box the model's at that size. Never throws.
 */
export function voxelise(mesh: ModelMesh, options: VoxeliseOptions): VoxeliseResult {
  const problems: VoxeliseResult['problems'] = [];
  const wanted = Number.isFinite(options.size)
    ? Math.round(options.size as number)
    : DEFAULT_MODEL_SIZE;
  const size = Math.min(MAX_MODEL_SIZE, Math.max(MIN_MODEL_SIZE, wanted));
  const turn = TURNS[options.up ?? 'y'] ?? TURNS.y;
  const [ix, iy, iz, sx, sy, sz] = turn;
  const positions = mesh.positions;
  const triangles = Math.min(mesh.triangles, Math.floor(positions.length / 9));

  // The blocks to choose from.
  const chosen = [...new Set(options.blocks)].sort();
  if (chosen.length === 0) {
    return emptyResult(options, [
      refusal('buildings.model-no-blocks', 'Choose at least one block to make the model of.'),
    ]);
  }
  const matcher = createBlockMatcher(options.colourTable, chosen);
  if (matcher.blocks.length === 0) {
    problems.push(
      note(
        'buildings.model-no-colours',
        'The colours of these blocks are not known yet, so the whole model is one block. Open Minecraft once from MCSuperMods, then make it again.',
      ),
    );
  }

  // The model's box, turned the right way up.
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < triangles; t += 1) {
    const o = t * 9;
    let sum = 0;
    for (let k = 0; k < 9; k += 1) sum += positions[o + k] as number;
    if (!Number.isFinite(sum)) continue;
    for (let k = 0; k < 9; k += 3) {
      const x = sx * (positions[o + k + ix] as number);
      const y = sy * (positions[o + k + iy] as number);
      const z = sz * (positions[o + k + iz] as number);
      if (x < (min[0] as number)) min[0] = x;
      if (x > (max[0] as number)) max[0] = x;
      if (y < (min[1] as number)) min[1] = y;
      if (y > (max[1] as number)) max[1] = y;
      if (z < (min[2] as number)) min[2] = z;
      if (z > (max[2] as number)) max[2] = z;
    }
  }
  const [minX, minY, minZ] = min as [number, number, number];
  const longest = Math.max(
    (max[0] as number) - minX,
    (max[1] as number) - minY,
    (max[2] as number) - minZ,
  );
  if (!(longest > 0) || !Number.isFinite(longest)) {
    return emptyResult(options, [
      ...problems,
      refusal('buildings.model-empty', 'This model has no surfaces.'),
    ]);
  }
  const scale = size / longest;
  const blocksAlong = (extent: number): number =>
    Math.min(size, Math.max(1, Math.ceil(extent * scale - SNAP)));
  const dx = blocksAlong((max[0] as number) - minX);
  const dy = blocksAlong((max[1] as number) - minY);
  const dz = blocksAlong((max[2] as number) - minZ);
  // The grid, with one spare block all round so that no neighbour is ever off its edge.
  const px = dx + 2;
  const pz = dz + 2;
  const plane = px * pz;
  const total = plane * (dy + 2);
  const state = new Uint8Array(total);
  /** The model's blocks, the surface's first: each has a slot, in the order they were found. */
  const cells = new IntList(1 << 12);
  const slots = new CellSlots(total);
  /** A slot's colour, packed, plus one; 0 for none yet. */
  const colour = new IntList(1 << 12);
  /** The squared distance from a block's middle to the point its colour was taken at. */
  const best = new FloatList(1 << 12);

  // Colours.
  const materials = mesh.materials;
  const fallbackMaterial: ModelMaterial = {
    colour: [LINEAR[128] as number, LINEAR[128] as number, LINEAR[128] as number],
    hasColour: false,
    image: -1,
    wrapS: 'repeat',
    wrapT: 'repeat',
  };
  const uvs = mesh.uvs !== undefined && mesh.uvs.length >= triangles * 6 ? mesh.uvs : undefined;
  const vertexColours =
    mesh.colours !== undefined && mesh.colours.length >= triangles * 9 ? mesh.colours : undefined;
  const textures = options.textures ?? [];
  const textureOf = (material: ModelMaterial): ModelTexture | undefined => {
    if (material.image < 0 || uvs === undefined) return undefined;
    const texture = textures[material.image];
    if (texture === undefined || !(texture.width >= 1) || !(texture.height >= 1)) return undefined;
    return texture.pixels.length >= texture.width * texture.height * 4 ? texture : undefined;
  };
  const materialTexture = materials.map(textureOf);
  /** A material's colour when nothing else has a say, packed; -2 when it has to be sampled. */
  const flat = materials.map((material, index) =>
    materialTexture[index] === undefined && vertexColours === undefined
      ? pack(material.colour[0], material.colour[1], material.colour[2])
      : -2,
  );
  const fallbackFlat = pack(
    fallbackMaterial.colour[0],
    fallbackMaterial.colour[1],
    fallbackMaterial.colour[2],
  );
  const materialOf = mesh.materialOf;

  /** The colour of triangle `t` at a point given by its three weights, packed, or -1 for none. */
  const sample = (t: number, wa: number, wb: number, wc: number): number => {
    const index = materialOf[t] as number;
    const material = materials[index];
    if (material === undefined) return fallbackFlat;
    const known = flat[index] as number;
    if (known !== -2) return known;
    let r = material.colour[0];
    let g = material.colour[1];
    let b = material.colour[2];
    if (vertexColours !== undefined) {
      const o = t * 9;
      r *=
        wa * (vertexColours[o] as number) +
        wb * (vertexColours[o + 3] as number) +
        wc * (vertexColours[o + 6] as number);
      g *=
        wa * (vertexColours[o + 1] as number) +
        wb * (vertexColours[o + 4] as number) +
        wc * (vertexColours[o + 7] as number);
      b *=
        wa * (vertexColours[o + 2] as number) +
        wb * (vertexColours[o + 5] as number) +
        wc * (vertexColours[o + 8] as number);
    }
    const texture = materialTexture[index];
    if (texture !== undefined && uvs !== undefined) {
      const o = t * 6;
      const u = wa * (uvs[o] as number) + wb * (uvs[o + 2] as number) + wc * (uvs[o + 4] as number);
      const v =
        wa * (uvs[o + 1] as number) + wb * (uvs[o + 3] as number) + wc * (uvs[o + 5] as number);
      // `NaN`: this triangle has no place on the picture.
      if (!Number.isNaN(u) && !Number.isNaN(v)) {
        const tx = Math.min(texture.width - 1, Math.floor(wrap(u, material.wrapS) * texture.width));
        const ty = Math.min(
          texture.height - 1,
          Math.floor(wrap(v, material.wrapT) * texture.height),
        );
        const at = (ty * texture.width + tx) * 4;
        const pixels = texture.pixels;
        if ((pixels[at + 3] as number) < MIN_ALPHA) {
          if (!material.hasColour) return -1;
        } else {
          r *= LINEAR[(pixels[at] as number) & 255] as number;
          g *= LINEAR[(pixels[at + 1] as number) & 255] as number;
          b *= LINEAR[(pixels[at + 2] as number) & 255] as number;
        }
      }
    }
    return pack(r, g, b);
  };

  // The triangle being drawn, in blocks.
  let ax = 0;
  let ay = 0;
  let az = 0;
  let bx = 0;
  let by = 0;
  let bz = 0;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  let current = 0;

  /**
   * Finds the nearest point of the current triangle to a point, as the weights of its three
   * corners (by its regions: a corner, an edge or the face).
   */
  let wa = 1;
  let wb = 0;
  let wc = 0;
  const weigh = (mx: number, my: number, mz: number): void => {
    wa = 1;
    wb = 0;
    wc = 0;
    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const acx = cx - ax;
    const acy = cy - ay;
    const acz = cz - az;
    const apx = mx - ax;
    const apy = my - ay;
    const apz = mz - az;
    const d1 = abx * apx + aby * apy + abz * apz;
    const d2 = acx * apx + acy * apy + acz * apz;
    if (d1 <= 0 && d2 <= 0) return;
    const bpx = mx - bx;
    const bpy = my - by;
    const bpz = mz - bz;
    const d3 = abx * bpx + aby * bpy + abz * bpz;
    const d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) {
      wa = 0;
      wb = 1;
      return;
    }
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
      wb = d1 / (d1 - d3);
      wa = 1 - wb;
      return;
    }
    const cpx = mx - cx;
    const cpy = my - cy;
    const cpz = mz - cz;
    const d5 = abx * cpx + aby * cpy + abz * cpz;
    const d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) {
      wa = 0;
      wc = 1;
      return;
    }
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
      wc = d2 / (d2 - d6);
      wa = 1 - wc;
      return;
    }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      wc = (d4 - d3) / (d4 - d3 + (d5 - d6));
      wb = 1 - wc;
      wa = 0;
      return;
    }
    const denominator = 1 / (va + vb + vc);
    wb = vb * denominator;
    wc = vc * denominator;
    wa = 1 - wb - wc;
  };

  /** Marks a block as crossed by the current triangle and offers it the triangle's colour. */
  const touch = (x: number, y: number, z: number): void => {
    const cell = ((y + 1) * pz + z + 1) * px + x + 1;
    let slot: number;
    if (state[cell] === EMPTY) {
      state[cell] = SURFACE;
      slot = cells.length;
      slots.set(cell, slot);
      cells.push(cell);
      colour.push(0);
      best.fill(0, 1);
    } else {
      slot = slots.get(cell);
    }
    const mx = x + 0.5;
    const my = y + 0.5;
    const mz = z + 0.5;
    weigh(mx, my, mz);
    if (Number.isNaN(wa + wb + wc)) {
      // A triangle with no area: any corner will do.
      wa = 1;
      wb = 0;
      wc = 0;
    }
    const qx = wa * ax + wb * bx + wc * cx - mx;
    const qy = wa * ay + wb * by + wc * cy - my;
    const qz = wa * az + wb * bz + wc * cz - mz;
    const distance = qx * qx + qy * qy + qz * qz;
    if (colour.data[slot] === 0 || distance < (best.data[slot] as number)) {
      const packed = sample(current, wa, wb, wc);
      if (packed >= 0) {
        best.data[slot] = distance;
        colour.data[slot] = packed + 1;
      }
    }
  };

  /**
   * The first and last block a stretch from `low` to `high` passes through on an axis of `count`
   * blocks. A stretch that only touches a block's far face from below is not in that block; one
   * lying flat in a face belongs to the block behind it (`facing` is the way its front looks).
   */
  let first = 0;
  let last = 0;
  const span = (low: number, high: number, count: number, facing: number): void => {
    let from = Math.floor(low);
    let to = Math.floor(high);
    if (to === high) {
      if (high > low) to -= 1;
      else if (facing > 0) {
        from -= 1;
        to -= 1;
      }
    }
    first = from < 0 ? 0 : from >= count ? count - 1 : from;
    last = to < first ? first : to >= count ? count - 1 : to;
  };

  /** Cuts a polygon at a plane across `axis`, keeping the side above or below `value`. */
  const clip = (
    source: Float64Array,
    n: number,
    axis: number,
    value: number,
    above: boolean,
    out: Float64Array,
  ): number => {
    let m = 0;
    for (let i = 0; i < n; i += 1) {
      const p = i * 3;
      const q = ((i + 1) % n) * 3;
      const dp = above
        ? (source[p + axis] as number) - value
        : value - (source[p + axis] as number);
      const dq = above
        ? (source[q + axis] as number) - value
        : value - (source[q + axis] as number);
      if (dp >= 0) {
        out[m] = source[p] as number;
        out[m + 1] = source[p + 1] as number;
        out[m + 2] = source[p + 2] as number;
        m += 3;
      }
      if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) {
        const f = dp / (dp - dq);
        out[m] = (source[p] as number) + ((source[q] as number) - (source[p] as number)) * f;
        out[m + 1] =
          (source[p + 1] as number) + ((source[q + 1] as number) - (source[p + 1] as number)) * f;
        out[m + 2] =
          (source[p + 2] as number) + ((source[q + 2] as number) - (source[p + 2] as number)) * f;
        out[m + axis] = value;
        m += 3;
      }
    }
    return m / 3;
  };

  const triangle = new Float64Array(9);
  const scratch = new Float64Array(36);
  const layer = new Float64Array(36);
  const row = new Float64Array(36);
  const snap = (value: number): number => {
    const whole = Math.round(value);
    return Math.abs(value - whole) < SNAP ? whole : value;
  };
  let drawn = 0;

  // The spans of the triangle being drawn, and the piece of it in the layer being drawn.
  let y0 = 0;
  let y1 = 0;
  let z0 = 0;
  let z1 = 0;
  let nx = 0;
  let nz = 0;
  let inLayer = triangle;
  let layerCount = 3;

  /** Draws the blocks of one row of one layer that the triangle's piece there crosses. */
  const drawRow = (y: number, z: number, cut: boolean): void => {
    let inRow = inLayer;
    let rowCount = layerCount;
    if (cut) {
      const kept = clip(inLayer, layerCount, 2, z, true, scratch);
      rowCount = clip(scratch, kept, 2, z + 1, false, row);
      inRow = row;
      if (rowCount === 0) return;
    }
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < rowCount; i += 1) {
      const value = inRow[i * 3] as number;
      if (value < low) low = value;
      if (value > high) high = value;
    }
    span(low, high, dx, nx);
    const to = last;
    for (let x = first; x <= to; x += 1) touch(x, y, z);
  };

  /** Draws one layer: the triangle cut to it, then row by row. */
  const drawLayer = (y: number): void => {
    inLayer = triangle;
    layerCount = 3;
    if (y0 !== y1) {
      const kept = clip(triangle, 3, 1, y, true, scratch);
      layerCount = clip(scratch, kept, 1, y + 1, false, layer);
      inLayer = layer;
      if (layerCount === 0) return;
    }
    let rowFrom = z0;
    let rowTo = z1;
    if (y0 !== y1 && z0 !== z1) {
      let low = Infinity;
      let high = -Infinity;
      for (let i = 0; i < layerCount; i += 1) {
        const value = inLayer[i * 3 + 2] as number;
        if (value < low) low = value;
        if (value > high) high = value;
      }
      span(low, high, dz, nz);
      rowFrom = first;
      rowTo = last;
    }
    const cut = rowFrom !== rowTo || z0 !== z1;
    for (let z = rowFrom; z <= rowTo; z += 1) drawRow(y, z, cut);
  };

  for (let t = 0; t < triangles; t += 1) {
    const o = t * 9;
    ax = snap((sx * (positions[o + ix] as number) - minX) * scale);
    ay = snap((sy * (positions[o + iy] as number) - minY) * scale);
    az = snap((sz * (positions[o + iz] as number) - minZ) * scale);
    bx = snap((sx * (positions[o + 3 + ix] as number) - minX) * scale);
    by = snap((sy * (positions[o + 3 + iy] as number) - minY) * scale);
    bz = snap((sz * (positions[o + 3 + iz] as number) - minZ) * scale);
    cx = snap((sx * (positions[o + 6 + ix] as number) - minX) * scale);
    cy = snap((sy * (positions[o + 6 + iy] as number) - minY) * scale);
    cz = snap((sz * (positions[o + 6 + iz] as number) - minZ) * scale);
    if (!Number.isFinite(ax + ay + az + bx + by + bz + cx + cy + cz)) continue;
    current = t;
    drawn += 1;
    // The way the triangle's front looks.
    nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);

    span(Math.min(ax, bx, cx), Math.max(ax, bx, cx), dx, nx);
    const x0 = first;
    const x1 = last;
    span(Math.min(az, bz, cz), Math.max(az, bz, cz), dz, nz);
    z0 = first;
    z1 = last;
    span(Math.min(ay, by, cy), Math.max(ay, by, cy), dy, ny);
    y0 = first;
    y1 = last;
    if (x0 === x1 && y0 === y1 && z0 === z1) {
      touch(x0, y0, z0);
      continue;
    }
    triangle[0] = ax;
    triangle[1] = ay;
    triangle[2] = az;
    triangle[3] = bx;
    triangle[4] = by;
    triangle[5] = bz;
    triangle[6] = cx;
    triangle[7] = cy;
    triangle[8] = cz;
    for (let y = y0; y <= y1; y += 1) drawLayer(y);
  }
  const surface = cells.length;
  if (surface === 0) {
    return emptyResult(options, [
      ...problems,
      refusal('buildings.model-empty', 'This model has no surfaces.'),
    ]);
  }
  markOutside(state, dx, dy, dz);

  // Inside: all of it, or the one layer behind the surface. Past the limit of a copy the blocks
  // are only counted: the model is refused whole.
  const most = BUILDING_LIMITS.blocks + 1;
  const around = [-1, 1, -px, px, -plane, plane] as const;
  let inside = 0;
  const fillInside = (cell: number): void => {
    state[cell] = INSIDE;
    inside += 1;
    if (cells.length < most) {
      slots.set(cell, cells.length);
      cells.push(cell);
      colour.push(0);
    }
  };
  if (options.fill === 'solid') {
    for (let y = 1; y <= dy; y += 1) {
      for (let z = 1; z <= dz; z += 1) {
        const start = (y * pz + z) * px;
        for (let cell = start + 1; cell <= start + dx; cell += 1) {
          if (state[cell] === EMPTY) fillInside(cell);
        }
      }
    }
  } else {
    for (let slot = 0; slot < surface; slot += 1) {
      const cell = cells.data[slot] as number;
      for (const step of around) if (state[cell + step] === EMPTY) fillInside(cell + step);
    }
  }
  const count = surface + inside;
  const kept = Math.min(count, most);

  // The blocks in the grid's order (not the file's).
  const ordered =
    cells.length <= kept
      ? cells.done().slice().sort()
      : cells.done().slice().sort().subarray(0, kept);

  // Blocks without a colour of their own take the nearest coloured block's, layer by layer.
  if (count < most) {
    const queue = new Int32Array(count);
    let tail = 0;
    for (let i = 0; i < ordered.length; i += 1) {
      const slot = slots.get(ordered[i] as number);
      if (colour.data[slot] !== 0) {
        queue[tail] = slot;
        tail += 1;
      }
    }
    for (let head = 0; head < tail && tail < count; head += 1) {
      const from = queue[head] as number;
      const cell = cells.data[from] as number;
      for (const step of around) {
        const s = state[cell + step];
        if (s !== SURFACE && s !== INSIDE) continue;
        const other = slots.get(cell + step);
        if (colour.data[other] === 0) {
          colour.data[other] = colour.data[from] as number;
          queue[tail] = other;
          tail += 1;
        }
      }
    }
  }

  // Each colour as its nearest block.
  const blocks = new Int32Array(kept * 4);
  const palette: string[] = [];
  const paletteOf = new Map<string, number>();
  const byColour = new Map<number, number>();
  const only = matcher.blocks.length === 0 ? (chosen[0] as string) : undefined;
  for (let i = 0; i < kept; i += 1) {
    const cell = ordered[i] as number;
    const stored = colour.data[slots.get(cell)] as number;
    const packed = stored > 0 ? stored - 1 : GREY;
    let entry = byColour.get(packed);
    if (entry === undefined) {
      const block =
        only ??
        (matcher.nearest((packed >> 16) & 255, (packed >> 8) & 255, packed & 255) as string);
      entry = paletteOf.get(block);
      if (entry === undefined) {
        entry = palette.length;
        palette.push(block);
        paletteOf.set(block, entry);
      }
      byColour.set(packed, entry);
    }
    const at = i * 4;
    blocks[at] = (cell % px) - 1;
    blocks[at + 1] = Math.floor(cell / plane) - 1;
    blocks[at + 2] = (Math.floor(cell / px) % pz) - 1;
    blocks[at + 3] = entry;
  }
  const copy: VoxeliseResult['blocks'] = {
    size: [dx, dy, dz],
    palette,
    blocks,
    blockEntities: [],
    entities: [],
  };
  if (options.name !== undefined) copy.name = options.name;
  return { blocks: copy, problems, stats: { triangles: drawn, surface, inside, blocks: count } };
}
