/**
 * B1030 S25 (throwaway): a carver prototype written from the carver files' data format (fields `probability`,
 * `count`, `y`, `thickness`, `horizontal_radius_multiplier`, `vertical_radius_multiplier`, `floor_level`,
 * `room_vertical_radius_multiplier`, `start_vertical_radius_multiplier`, `weird_thickness_bias` of `minecraft:cave`;
 * `vertical_rotation` and `shape` of `minecraft:canyon`) and what S24 observed (which chunks carve into a chunk,
 * the fill by depth). No game code: the random numbers are the prototype's own (a hash of seed, chunk and carver
 * index), so it can only be "about right"; the walk constants (STEPS, ROOM_CHANCE and the like) are calibrated to
 * S24's per-chunk carved shares. The carver files are read from the user's jar at run time, never committed.
 */

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Obj = { [key: string]: Json };

/** A small deterministic random stream (splitmix64 on two 32-bit halves, in plain numbers). */
export class Stream {
  private a: number;
  private b: number;
  constructor(...keys: number[]) {
    let h1 = 0x9e3779b9 | 0;
    let h2 = 0x85ebca6b | 0;
    for (const k of keys) {
      const lo = k | 0;
      const hi = Math.floor(k / 4294967296) | 0;
      h1 = Math.imul(h1 ^ lo, 0x27d4eb2d) ^ (h2 >>> 15);
      h2 = Math.imul(h2 ^ hi ^ h1, 0x165667b1) ^ (h1 >>> 13);
    }
    this.a = h1 | 1;
    this.b = h2 | 0;
    for (let i = 0; i < 4; i++) this.next();
  }
  next(): number {
    // xorshift128-ish on two words, returns [0, 1).
    let s1 = this.a;
    const s0 = this.b;
    this.a = s0;
    s1 ^= s1 << 23;
    s1 ^= s1 >>> 17;
    s1 ^= s0 ^ (s0 >>> 26);
    this.b = s1;
    return ((this.a + this.b) >>> 0) / 4294967296;
  }
}

/** A float provider: a number, `uniform` (min_inclusive, max_exclusive) or `trapezoid` (min, max, plateau). */
export function floatOf(p: Json, r: Stream): number {
  if (typeof p === 'number') return p;
  const o = p as Obj;
  switch (o.type) {
    case 'minecraft:uniform':
      return (o.min_inclusive as number) + r.next() * ((o.max_exclusive as number) - (o.min_inclusive as number));
    case 'minecraft:trapezoid': {
      const min = o.min as number;
      const max = o.max as number;
      const plateau = o.plateau as number;
      const ramp = (max - min - plateau) / 2;
      return min + r.next() * (max - min - ramp) + r.next() * ramp;
    }
    default:
      throw new Error(`float provider ${String(o.type)}`);
  }
}

/** An int provider: a number, `uniform`, `very_biased_to_bottom` (a deeper bias than biased_to_bottom). */
export function intOf(p: Json, r: Stream): number {
  if (typeof p === 'number') return p;
  const o = p as Obj;
  const min = o.min_inclusive as number;
  const max = o.max_inclusive as number;
  switch (o.type) {
    case 'minecraft:uniform':
      return min + Math.floor(r.next() * (max - min + 1));
    case 'minecraft:biased_to_bottom':
      return min + Math.floor(r.next() * (Math.floor(r.next() * (max - min + 1)) + 1));
    case 'minecraft:very_biased_to_bottom': {
      const a = Math.floor(r.next() * (max - min + 1));
      const b = Math.floor(r.next() * (a + 1));
      return min + Math.floor(r.next() * (b + 1));
    }
    default:
      throw new Error(`int provider ${String(o.type)}`);
  }
}

/** A vertical anchor: absolute, above_bottom or below_top. */
function anchor(a: Json, minY: number, height: number): number {
  const o = a as Obj;
  if ('absolute' in o) return o.absolute as number;
  if ('above_bottom' in o) return minY + (o.above_bottom as number);
  return minY + height - 1 - (o.below_top as number);
}
export function heightOf(p: Json, r: Stream, minY: number, height: number): number {
  const o = p as Obj;
  if (o.type !== 'minecraft:uniform') throw new Error(`height provider ${String(o.type)}`);
  const lo = anchor(o.min_inclusive as Json, minY, height);
  const hi = anchor(o.max_inclusive as Json, minY, height);
  return lo + Math.floor(r.next() * (hi - lo + 1));
}

/** What a chunk's carving reads: classes before carving (0 solid, 1 water, 2 lava, 3 air) by cell. */
export interface ChunkCells {
  readonly minY: number;
  readonly height: number;
  /** Class of a cell in the target chunk, local x and z 0..15, y absolute. */
  before(lx: number, y: number, lz: number): number;
}

export interface Tuning {
  /** Chunks round a chunk whose carvers reach it (S25's strip). */
  readonly radius: number;
  /** Steps of a cave tunnel and of a canyon (blocks walked); calibrated. */
  readonly caveSteps: number;
  readonly canyonSteps: number;
  readonly roomChance: number;
  /** Cells at or below minY + lavaAbove become lava (S26). */
  readonly lavaAbove: number;
}
export const DEFAULT_TUNING: Tuning = { radius: 8, caveSteps: 90, canyonSteps: 90, roomChance: 0.25, lavaAbove: 8 };

/**
 * The cells the prototype carves in chunk (cx, cz): carvers(sx, sz) gives the carver files of the biome a source
 * chunk carves with. Returns the cells (index (lx * 16 + lz) * height + (y - minY)) and the class each becomes.
 */
export function carveChunk(
  seed: number,
  cx: number,
  cz: number,
  cells: ChunkCells,
  carvers: (sx: number, sz: number) => readonly Obj[],
  tuning: Tuning = DEFAULT_TUNING,
  /** Only the cells a view needs (absolute bounds, inclusive): a Side cut's plane, Try it's window. */
  window?: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number },
): Map<number, number> {
  const out = new Map<number, number>();
  const { minY, height } = cells;
  const x0 = cx * 16;
  const z0 = cz * 16;
  const carve = (x: number, y: number, z: number, hr: number, vr: number, floor: number) => {
    const xa = Math.max(x0, window?.x0 ?? x0, Math.floor(x - hr - 1));
    const xb = Math.min(x0 + 15, window?.x1 ?? x0 + 15, Math.floor(x + hr + 1));
    const za = Math.max(z0, window?.z0 ?? z0, Math.floor(z - hr - 1));
    const zb = Math.min(z0 + 15, window?.z1 ?? z0 + 15, Math.floor(z + hr + 1));
    if (xa > xb || za > zb) return;
    const ya = Math.max(minY + 1, window?.y0 ?? minY, Math.floor(y - vr - 1));
    const yb = Math.min(minY + height - 2, window?.y1 ?? minY + height, Math.floor(y + vr + 1));
    if (ya > yb) return;
    for (let bx = xa; bx <= xb; bx++) {
      const dx = (bx + 0.5 - x) / hr;
      for (let bz = za; bz <= zb; bz++) {
        const dz = (bz + 0.5 - z) / hr;
        if (dx * dx + dz * dz >= 1) continue;
        for (let by = ya; by <= yb; by++) {
          const dy = (by + 0.5 - y) / vr;
          if (dy <= floor) continue;
          if (dx * dx + dz * dz + dy * dy >= 1) continue;
          const lx = bx - x0;
          const lz = bz - z0;
          const was = cells.before(lx, by, lz);
          if (was !== 0) continue;
          const idx = (lx * 16 + lz) * height + (by - minY);
          out.set(idx, by <= minY + tuning.lavaAbove ? 2 : 3);
        }
      }
    }
  };
  const near = (x: number, z: number, reach: number) =>
    x > x0 - reach && x < x0 + 16 + reach && z > z0 - reach && z < z0 + 16 + reach;

  for (let sx = cx - tuning.radius; sx <= cx + tuning.radius; sx++) {
    for (let sz = cz - tuning.radius; sz <= cz + tuning.radius; sz++) {
      const list = carvers(sx, sz);
      const key = `${seed},${sx},${sz},${minY},${height},${tuning.caveSteps},${tuning.canyonSteps},${tuning.roomChance},${list.map((c) => `${String(c.type)}${String(c.probability)}`).join()}`;
      let spheres = WALKS.get(key);
      if (spheres === undefined) {
        spheres = walk(seed, sx, sz, list, minY, height, tuning);
        if (WALKS.size > 20000) WALKS.clear();
        WALKS.set(key, spheres);
      }
      for (let k = 0; k < spheres.length; k += 6) {
        const hr = spheres[k + 3] as number;
        if (near(spheres[k] as number, spheres[k + 2] as number, hr + 2)) {
          carve(spheres[k] as number, spheres[k + 1] as number, spheres[k + 2] as number, hr, spheres[k + 4] as number, spheres[k + 5] as number);
        }
      }
    }
  }
  return out;
}

/** Each source chunk's walks, kept: the spheres (x, y, z, horizontal and vertical radius, floor) it carves. */
const WALKS = new Map<string, number[]>();
export function forgetWalks(): void {
  WALKS.clear();
}

function walk(seed: number, sx: number, sz: number, list: readonly Obj[], minY: number, height: number, tuning: Tuning): number[] {
  const spheres: number[] = [];
      list.forEach((c, i) => {
        const r = new Stream(seed, sx, sz, i);
        if (r.next() >= (c.probability as number)) return;
        if (c.type === 'minecraft:cave') {
          const count = intOf(c.count as Json, r) + 1;
          for (let k = 0; k < count; k++) {
            const x = sx * 16 + r.next() * 16;
            const y = heightOf(c.y as Json, r, minY, height);
            const z = sz * 16 + r.next() * 16;
            const hm = floatOf(c.horizontal_radius_multiplier as Json, r);
            const vm = floatOf(c.vertical_radius_multiplier as Json, r);
            const floor = floatOf(c.floor_level as Json, r);
            let tunnels = 1;
            if (r.next() < tuning.roomChance) {
              const room = 1 + r.next() * 6;
              const roomV = c.room_vertical_radius_multiplier === undefined ? 0.5 : floatOf(c.room_vertical_radius_multiplier as Json, r);
              const startV = c.start_vertical_radius_multiplier === undefined ? 1 : floatOf(c.start_vertical_radius_multiplier as Json, r);
              const hr = 1.5 + room;
              spheres.push(x, y, z, hr, hr * roomV * startV, floor);
              tunnels += Math.floor(r.next() * 4);
            }
            for (let t = 0; t < tunnels; t++) {
              let yaw = r.next() * Math.PI * 2;
              let pitch = (r.next() - 0.5) / 4;
              let thickness = floatOf(c.thickness as Json, r);
              if (c.weird_thickness_bias === true && r.next() < 0.1) thickness *= r.next() * r.next() * 3 + 1;
              const steps = tuning.caveSteps - Math.floor(r.next() * tuning.caveSteps * 0.25);
              let dyaw = 0;
              let dpitch = 0;
              let px = x;
              let py = y;
              let pz = z;
              for (let s = 0; s < steps; s++) {
                const hr = 1.5 + Math.sin((Math.PI * s) / steps) * thickness * hm;
                const vr = hr * vm;
                px += Math.cos(yaw) * Math.cos(pitch);
                py += Math.sin(pitch);
                pz += Math.sin(yaw) * Math.cos(pitch);
                pitch *= 0.7;
                pitch += dpitch * 0.1;
                yaw += dyaw * 0.1;
                dpitch = dpitch * 0.9 + (r.next() - r.next()) * r.next() * 2;
                dyaw = dyaw * 0.75 + (r.next() - r.next()) * r.next() * 4;
                if (r.next() < 0.25) continue;
                spheres.push(px, py, pz, hr, vr, floor);
              }
            }
          }
        } else if (c.type === 'minecraft:canyon') {
          const shape = c.shape as Obj;
          let px = sx * 16 + r.next() * 16;
          let py = heightOf(c.y as Json, r, minY, height);
          let pz = sz * 16 + r.next() * 16;
          let yaw = r.next() * Math.PI * 2;
          let pitch = floatOf(c.vertical_rotation as Json, r);
          const thickness = floatOf(shape.thickness as Json, r);
          const steps = Math.floor(tuning.canyonSteps * floatOf(shape.distance_factor as Json, r));
          const yScale = shape.y_scale as number;
          const hf = floatOf(shape.horizontal_radius_factor as Json, r);
          const smooth = shape.width_smoothness as number;
          let dyaw = 0;
          let dpitch = 0;
          for (let s = 0; s < steps; s++) {
            const base = 1.5 + Math.sin((Math.PI * s) / steps) * thickness;
            const hr = base * hf * (1 + (r.next() - 0.5) / smooth);
            const vr = base * yScale;
            px += Math.cos(yaw) * Math.cos(pitch);
            py += Math.sin(pitch);
            pz += Math.sin(yaw) * Math.cos(pitch);
            pitch *= 0.7;
            pitch += dpitch * 0.05;
            yaw += dyaw * 0.05;
            dpitch = dpitch * 0.8 + (r.next() - r.next()) * r.next() * 2;
            dyaw = dyaw * 0.5 + (r.next() - r.next()) * r.next() * 4;
            spheres.push(px, py, pz, hr, vr, -1);
          }
        }
      });
  return spheres;
}
