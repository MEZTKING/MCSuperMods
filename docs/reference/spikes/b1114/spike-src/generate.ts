/**
 * B1114 spike (throwaway): a deterministic generator from a building plan (ADR 0145 D6) to
 * blocks. Rough on purpose; B1120 writes the real one with stairs and slabs placed by facing.
 */
import { nearestBlock, WOODS } from './palette.ts';
import type { BuildingPlan, Mass, Material } from './schema.ts';

export type Shape = 'full' | 'slab';
export interface PlacedBlock {
  id: string;
  shape: Shape;
}
export type Blocks = Map<string, PlacedBlock>;

type Side = 'front' | 'back' | 'left' | 'right';
interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
const ckey = (x: number, z: number) => `${x},${z}`;

function materialId(m: Material, stairsOnly: boolean): string {
  if (m.block !== undefined) return m.block.replace(/^minecraft:/, '');
  return nearestBlock(m.colour as string, stairsOnly).id;
}

function footprintCells(mass: Mass): { cells: Set<string>; rects: Rect[]; round: boolean } {
  const f = mass.footprint;
  const cells = new Set<string>();
  const rects: Rect[] = [];
  const addRect = (r: Rect) => {
    rects.push(r);
    for (let x = r.x0; x < r.x1; x++) for (let z = r.z0; z < r.z1; z++) cells.add(ckey(x, z));
  };
  switch (f.shape) {
    case 'rectangle':
      addRect({ x0: 0, z0: 0, x1: f.width, z1: f.depth });
      break;
    case 'l': {
      const cutFront = f.cutCorner.startsWith('front');
      const cutLeft = f.cutCorner.endsWith('left');
      const zKeep = cutFront ? { z0: 0, z1: f.depth - f.cutDepth } : { z0: f.cutDepth, z1: f.depth };
      const xKeep = cutLeft ? { x0: f.cutWidth, x1: f.width } : { x0: 0, x1: f.width - f.cutWidth };
      addRect({ x0: 0, x1: f.width, ...zKeep });
      addRect({ ...xKeep, z0: 0, z1: f.depth });
      break;
    }
    case 't': {
      const sx = Math.floor((f.width - f.stemWidth) / 2);
      addRect({ x0: 0, z0: 0, x1: f.width, z1: f.barDepth });
      addRect({ x0: sx, z0: 0, x1: sx + f.stemWidth, z1: f.depth });
      break;
    }
    case 'u': {
      const cx = Math.floor((f.width - f.courtWidth) / 2);
      addRect({ x0: 0, z0: 0, x1: f.width, z1: f.depth - f.courtDepth });
      addRect({ x0: 0, z0: 0, x1: cx, z1: f.depth });
      addRect({ x0: cx + f.courtWidth, z0: 0, x1: f.width, z1: f.depth });
      break;
    }
    case 'circle': {
      const r = f.diameter / 2;
      for (let x = 0; x < f.diameter; x++)
        for (let z = 0; z < f.diameter; z++)
          if ((x + 0.5 - r) ** 2 + (z + 0.5 - r) ** 2 <= r * r + 0.25) cells.add(ckey(x, z));
      return { cells, rects, round: true };
    }
    case 'polygon': {
      const c = f.corners;
      let maxX = 0;
      let maxZ = 0;
      for (const [x, z] of c) {
        maxX = Math.max(maxX, x);
        maxZ = Math.max(maxZ, z);
      }
      for (let x = 0; x < maxX; x++)
        for (let z = 0; z < maxZ; z++) {
          const px = x + 0.5;
          const pz = z + 0.5;
          let inside = false;
          for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
            const [xi, zi] = c[i] as [number, number];
            const [xj, zj] = c[j] as [number, number];
            if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
          }
          if (inside) cells.add(ckey(x, z));
        }
      return { cells, rects, round: false };
    }
  }
  return { cells, rects, round: false };
}

const DIRS: Record<Side, [number, number]> = {
  front: [0, 1],
  back: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

function parse(k: string): [number, number] {
  const [a, b] = k.split(',');
  return [Number(a), Number(b)];
}

function bounds(cells: Set<string>) {
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const k of cells) {
    const [x, z] = parse(k);
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x + 1);
    z1 = Math.max(z1, z + 1);
  }
  return { x0, z0, x1, z1 };
}

/** The perimeter cells of a side, in order along it. */
function sideCells(cells: Set<string>, round: boolean, side: Side): [number, number][] {
  const b = bounds(cells);
  const cx = (b.x0 + b.x1) / 2;
  const cz = (b.z0 + b.z1) / 2;
  const out: [number, number][] = [];
  for (const k of cells) {
    const [x, z] = parse(k);
    const outside = (Object.keys(DIRS) as Side[]).filter((s) => {
      const [dx, dz] = DIRS[s];
      return !cells.has(ckey(x + dx, z + dz));
    });
    if (outside.length === 0) continue;
    if (round) {
      const dx = x + 0.5 - cx;
      const dz = z + 0.5 - cz;
      const s: Side =
        Math.abs(dz) >= Math.abs(dx) ? (dz > 0 ? 'front' : 'back') : dx > 0 ? 'right' : 'left';
      if (s === side) out.push([x, z]);
    } else if (outside.length === 1 && outside[0] === side) out.push([x, z]);
  }
  const along = side === 'front' || side === 'back' ? 0 : 1;
  if (round) {
    out.sort((a, c) => Math.atan2(a[1] + 0.5 - cz, a[0] + 0.5 - cx) - Math.atan2(c[1] + 0.5 - cz, c[0] + 0.5 - cx));
  } else out.sort((a, c) => a[along] - c[along] || a[1 - along] - c[1 - along]);
  return out;
}

function pickRuns(n: number, count: number, width: number): number[] {
  const idx: number[] = [];
  if (count <= 0 || n <= 0) return idx;
  for (let i = 0; i < count; i++) {
    const centre = ((i + 0.5) * n) / count;
    const start = Math.max(0, Math.min(n - width, Math.round(centre - width / 2)));
    for (let w = 0; w < width; w++) idx.push(start + w);
  }
  return [...new Set(idx)];
}

function dilate(cells: Set<string>, by: number): Set<string> {
  if (by === 0) return new Set(cells);
  const out = new Set<string>();
  for (const k of cells) {
    const [x, z] = parse(k);
    for (let dx = -by; dx <= by; dx++) for (let dz = -by; dz <= by; dz++) out.add(ckey(x + dx, z + dz));
  }
  return out;
}

function bfsRun(cells: Set<string>): Map<string, number> {
  const dist = new Map<string, number>();
  let frontier: string[] = [];
  for (const k of cells) {
    const [x, z] = parse(k);
    for (const [dx, dz] of Object.values(DIRS))
      if (!cells.has(ckey(x + dx, z + dz))) {
        dist.set(k, 1);
        frontier.push(k);
        break;
      }
  }
  let d = 1;
  while (frontier.length > 0) {
    d++;
    const next: string[] = [];
    for (const k of frontier) {
      const [x, z] = parse(k);
      for (const [dx, dz] of Object.values(DIRS)) {
        const n = ckey(x + dx, z + dz);
        if (cells.has(n) && !dist.has(n)) {
          dist.set(n, d);
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return dist;
}

/** Height above the roof base for every column of the (dilated) roof outline. */
function roofProfile(
  mass: Mass,
  roofCells: Set<string>,
  rects: Rect[],
  round: boolean,
  ov: number,
): Map<string, number> {
  const roof = mass.roof;
  const slope = Math.tan(((roof.pitch ?? 40) * Math.PI) / 180);
  const ridgeAcross = (roof.ridge ?? 'across') === 'across';
  const out = new Map<string, number>();
  const b = bounds(roofCells);
  const hip = bfsRun(roofCells);
  const gableRun = (x: number, z: number): number => {
    if (rects.length > 0) {
      let best = 0;
      rects.forEach((r0, i) => {
        const r = { x0: r0.x0 - ov, z0: r0.z0 - ov, x1: r0.x1 + ov, z1: r0.z1 + ov };
        if (x < r.x0 || x >= r.x1 || z < r.z0 || z >= r.z1) return;
        const w = r.x1 - r.x0;
        const d = r.z1 - r.z0;
        const alongX = i === 0 && rects.length === 1 ? ridgeAcross : w === d ? ridgeAcross : w > d;
        const run = alongX ? Math.min(z - r.z0, r.z1 - 1 - z) + 1 : Math.min(x - r.x0, r.x1 - 1 - x) + 1;
        best = Math.max(best, run);
      });
      return best;
    }
    // Circles and polygons: runs along the axis across the ridge.
    let a = 0;
    let c = 0;
    const [dx, dz] = ridgeAcross ? [0, 1] : [1, 0];
    while (roofCells.has(ckey(x - dx * (a + 1), z - dz * (a + 1)))) a++;
    while (roofCells.has(ckey(x + dx * (c + 1), z + dz * (c + 1)))) c++;
    return Math.min(a, c) + 1;
  };
  let maxRun = 0;
  const runs = new Map<string, number>();
  for (const k of roofCells) {
    const [x, z] = parse(k);
    let run: number;
    switch (roof.shape) {
      case 'gable':
      case 'gambrel':
        run = gableRun(x, z);
        break;
      case 'shed':
        run = ridgeAcross ? b.z1 - z : b.x1 - x;
        break;
      case 'cone':
      case 'dome': {
        const r = Math.min(b.x1 - b.x0, b.z1 - b.z0) / 2;
        const dist = Math.hypot(x + 0.5 - (b.x0 + b.x1) / 2, z + 0.5 - (b.z0 + b.z1) / 2);
        run = Math.max(0.5, r - dist + 0.5);
        break;
      }
      default:
        run = hip.get(k) ?? 1;
    }
    runs.set(k, run);
    maxRun = Math.max(maxRun, run);
  }
  for (const [k, run0] of runs) {
    const run = run0 - 0.5;
    let h: number;
    switch (roof.shape) {
      case 'flat':
        h = 0;
        break;
      case 'dome': {
        const r = maxRun;
        h = Math.sqrt(Math.max(0, r * r - (r - run0) ** 2));
        break;
      }
      case 'gambrel':
      case 'mansard': {
        const lower = Math.tan((Math.min((roof.pitch ?? 40) + 25, 78) * Math.PI) / 180);
        const upper = Math.tan((Math.max((roof.pitch ?? 40) - 20, 12) * Math.PI) / 180);
        const kRun = (maxRun - 0.5) * 0.45;
        h = run <= kRun ? run * lower : kRun * lower + (run - kRun) * upper;
        break;
      }
      default:
        h = run * slope;
    }
    void round;
    out.set(k, h);
  }
  return out;
}

export interface Generated {
  blocks: Blocks;
  stats: { blocks: number; byId: Record<string, number>; size: [number, number, number] };
}

export function generate(plan: BuildingPlan, opts: { sails?: { length: number; face: Side }[] } = {}): Generated {
  const blocks: Blocks = new Map();
  const set = (x: number, y: number, z: number, id: string, shape: Shape = 'full') =>
    blocks.set(key(x, y, z), { id, shape });
  const setIfEmpty = (x: number, y: number, z: number, id: string, shape: Shape = 'full') => {
    if (!blocks.has(key(x, y, z))) set(x, y, z, id, shape);
  };

  // A mass standing on another caps the lower roof under its floor (a skirt roof, as on a pagoda).
  const meta = plan.masses.map((m) => {
    const base = (m.at?.y ?? 0) + (m.extras?.porch?.steps ?? 0);
    return { base, wallTop: base + m.floors * (m.floorHeight ?? 4) - 1 };
  });
  plan.masses.forEach((mass, mi) => {
    let cap = Number.POSITIVE_INFINITY;
    plan.masses.forEach((other, oi) => {
      const o = meta[oi];
      const me = meta[mi];
      if (oi === mi || !o || !me || o.base <= me.wallTop) return;
      cap = Math.min(cap, o.base - 1);
    });
    const ox = mass.at?.x ?? 0;
    const oy = mass.at?.y ?? 0;
    const oz = mass.at?.z ?? 0;
    const { cells, rects, round } = footprintCells(mass);
    const fh = mass.floorHeight ?? 4;
    const lift = mass.extras?.porch?.steps ?? 0;
    const base = oy + lift;
    const wallTop = base + mass.floors * fh - 1;
    const wallId = materialId(mass.walls, true);
    const bandId = mass.band ? materialId(mass.band, true) : undefined;
    const postId = mass.cornerPosts ? materialId(mass.cornerPosts, true) : undefined;
    const roofId = materialId(mass.roof.material, true);
    const wallHex = mass.walls.colour ?? '#a2834f';
    const wood = nearestBlockAmong(wallHex);
    const outsideCount = (x: number, z: number) =>
      Object.values(DIRS).filter(([dx, dz]) => !cells.has(ckey(x + dx, z + dz))).length;
    const isCorner = (x: number, z: number) => {
      const l = !cells.has(ckey(x - 1, z));
      const r = !cells.has(ckey(x + 1, z));
      const f = !cells.has(ckey(x, z + 1));
      const k = !cells.has(ckey(x, z - 1));
      return (l || r) && (f || k);
    };

    // Foundation under a raised ground floor.
    for (const k of cells) {
      const [x, z] = parse(k);
      for (let y = oy; y < base; y++) set(ox + x, y, oz + z, 'stone_bricks');
    }
    // Walls, bands, corner posts, floors.
    for (const k of cells) {
      const [x, z] = parse(k);
      const perimeter = outsideCount(x, z) > 0;
      for (let f = 0; f < mass.floors; f++) {
        const fy = base + f * fh;
        if (!perimeter) set(ox + x, fy, oz + z, 'spruce_planks');
      }
      if (!perimeter) continue;
      for (let y = base; y <= wallTop; y++) {
        const line = (y - base) % fh === 0 && y !== base;
        let id = wallId;
        if (line && bandId) id = bandId;
        if (postId && !round && isCorner(x, z)) id = postId;
        set(ox + x, y, oz + z, id);
      }
    }
    // A ladder between floors, by the back-left inside corner.
    if (mass.floors > 1) {
      const inside = [...cells].map(parse).filter(([x, z]) => outsideCount(x, z) === 0);
      inside.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
      const l = inside[0];
      if (l) for (let y = base + 1; y <= wallTop; y++) set(ox + l[0], y, oz + l[1], 'ladder');
    }
    // Windows.
    for (const w of mass.windows ?? []) {
      const sides = w.sides ?? (['front', 'back', 'left', 'right'] as Side[]);
      const floors =
        w.floors === undefined || w.floors === 'all'
          ? Array.from({ length: mass.floors }, (_, i) => i + 1)
          : w.floors === 'ground'
            ? [1]
            : w.floors === 'upper'
              ? Array.from({ length: mass.floors - 1 }, (_, i) => i + 2)
              : w.floors.filter((f) => f <= mass.floors);
      const width = w.width ?? 1;
      const height = w.height ?? 2;
      const sill = w.sill ?? 1;
      for (const s of sides) {
        const run = sideCells(cells, round, s);
        for (const i of pickRuns(run.length, w.count, width)) {
          const c = run[i];
          if (!c) continue;
          for (const f of floors) {
            const fy = base + (f - 1) * fh;
            for (let y = fy + 1 + sill; y < fy + 1 + sill + height && y < fy + fh; y++)
              set(ox + c[0], y, oz + c[1], 'glass_pane');
          }
        }
      }
    }
    // Doors.
    for (const d of mass.doors ?? []) {
      const run = sideCells(cells, round, d.side);
      if (run.length === 0) continue;
      const width = d.width ?? 1;
      const place = d.place ?? 'centre';
      const at = place === 'left' ? 0.25 : place === 'right' ? 0.75 : 0.5;
      const start = Math.max(0, Math.min(run.length - width, Math.round(run.length * at - width / 2)));
      for (let i = start; i < start + width; i++) {
        const c = run[i];
        if (!c) continue;
        for (let y = base + 1; y <= base + (d.height ?? 2); y++) set(ox + c[0], y, oz + c[1], `door:${wood}`);
      }
    }
    // Roof.
    const ov = mass.roof.overhang ?? (mass.roof.shape === 'flat' ? 0 : 1);
    const roofCells = dilate(cells, mass.roof.shape === 'flat' ? 0 : ov);
    const profile = roofProfile(mass, roofCells, rects, round, ov);
    const slope = Math.tan(((mass.roof.pitch ?? 40) * Math.PI) / 180);
    const yBase = wallTop + 1 - Math.min(ov, Math.round(ov * slope));
    const top = new Map<string, number>();
    for (const [k, h] of profile) top.set(k, Math.min(cap, Math.round((yBase + h) * 2) / 2));
    const surface = (k: string) => {
      const t = top.get(k);
      return t === undefined ? undefined : Math.floor(t);
    };
    for (const [k, t] of top) {
      const [x, z] = parse(k);
      const y = Math.floor(t);
      let lowest = y;
      for (const [dx, dz] of Object.values(DIRS)) {
        const n = surface(ckey(x + dx, z + dz));
        lowest = Math.min(lowest, n === undefined ? yBase - 1 : n);
      }
      const from = Math.max(yBase, Math.min(y, lowest + 1));
      for (let yy = from; yy <= y; yy++) set(ox + x, yy, oz + z, roofId);
      if (t - y >= 0.5) set(ox + x, y + 1, oz + z, roofId, 'slab');
      // Gable ends: wall up to the underside of the roof.
      if (cells.has(k) && outsideCount(x, z) > 0)
        for (let yy = wallTop + 1; yy < from; yy++) setIfEmpty(ox + x, yy, oz + z, wallId);
    }
    if (mass.roof.shape === 'flat') {
      const parapet = mass.roof.parapet ?? 0;
      const crenels = mass.extras?.battlements === true;
      const ph = Math.max(parapet, crenels ? 1 : 0);
      for (const k of cells) {
        const [x, z] = parse(k);
        if (outsideCount(x, z) === 0) continue;
        for (let y = yBase + 1; y <= yBase + ph; y++) set(ox + x, y, oz + z, wallId);
        if (crenels && (x + z) % 2 === 0) set(ox + x, yBase + ph + 1, oz + z, wallId);
      }
    } else if (mass.extras?.battlements === true) {
      // Battlements on a sloped roof: a crenellated ring at the wall top.
      for (const k of cells) {
        const [x, z] = parse(k);
        if (outsideCount(x, z) === 0) continue;
        set(ox + x, wallTop + 1, oz + z, wallId);
        if ((x + z) % 2 === 0) set(ox + x, wallTop + 2, oz + z, wallId);
      }
    }
    // Chimneys.
    for (const c of mass.extras?.chimneys ?? []) {
      const k = ckey(c.x, c.z);
      const t = surface(k) ?? wallTop;
      const id = c.material ? materialId(c.material, true) : 'bricks';
      for (let y = base; y <= t + c.above; y++) set(ox + c.x, y, oz + c.z, id);
    }
    // Porch.
    const porch = mass.extras?.porch;
    if (porch) {
      const run = sideCells(cells, round, porch.side);
      const [dx, dz] = DIRS[porch.side];
      const mid = run[Math.floor(run.length / 2)];
      if (mid) {
        const half = Math.floor(porch.width / 2);
        const alongX = porch.side === 'front' || porch.side === 'back';
        for (let a = -half; a < porch.width - half; a++)
          for (let d = 1; d <= porch.depth; d++) {
            const x = mid[0] + (alongX ? a : dx * d);
            const z = mid[1] + (alongX ? dz * d : a);
            for (let y = oy; y <= base; y++) set(ox + x, y, oz + z, 'oak_planks');
            const outer = d === porch.depth && (a === -half || a === porch.width - half - 1);
            if (outer && porch.roofed !== false)
              for (let y = base + 1; y <= base + 3; y++) set(ox + x, y, oz + z, 'oak_log');
            if (porch.roofed !== false) set(ox + x, base + 4, oz + z, roofId, 'slab');
          }
        for (let s = 1; s <= porch.steps; s++)
          for (let a = -1; a <= 1; a++) {
            const d = porch.depth + s;
            const x = mid[0] + (alongX ? a : dx * d);
            const z = mid[1] + (alongX ? dz * d : a);
            const y = base - s;
            set(ox + x, y, oz + z, 'oak_planks', 'slab');
          }
      }
    }
    // The proposed sails extra (not in D6).
    const sails = opts.sails?.[mi];
    if (sails) {
      const run = sideCells(cells, round, sails.face);
      const mid = run[Math.floor(run.length / 2)];
      if (mid) {
        const [, dz] = DIRS[sails.face];
        const cy = wallTop - 1;
        const zf = oz + mid[1] + dz * 2;
        set(ox + mid[0], cy, zf - dz, 'spruce_planks');
        set(ox + mid[0], cy, zf, 'spruce_planks');
        for (let i = 1; i <= sails.length; i++)
          for (const [sx, sy] of [
            [1, 1],
            [1, -1],
            [-1, 1],
            [-1, -1],
          ] as const) {
            set(ox + mid[0] + sx * i, cy + sy * i, zf, 'spruce_planks');
            if (i > 2) {
              setIfEmpty(ox + mid[0] + sx * i - sx, cy + sy * i, zf, 'white_wool');
              setIfEmpty(ox + mid[0] + sx * i, cy + sy * i - sy, zf, 'white_wool');
            }
          }
      }
    }
  });

  const byId: Record<string, number> = {};
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const [k, b] of blocks) {
    byId[b.id] = (byId[b.id] ?? 0) + 1;
    const [x, y, z] = k.split(',').map(Number) as [number, number, number];
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);
  }
  const sorted = Object.fromEntries(Object.entries(byId).sort(([a], [b]) => a.localeCompare(b)));
  return {
    blocks,
    stats: { blocks: blocks.size, byId: sorted, size: [maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1] },
  };
}

function nearestBlockAmong(hex: string): string {
  // The door is of the wall's wood: the nearest plank colour.
  const ids = WOODS.map((w) => w.id);
  const n = nearestBlock(hex, true).id;
  return ids.includes(n) ? n : 'spruce_planks';
}
