/**
 * The generator (ADR 0145 D6, A13): a building plan to blocks. Deterministic: the same plan, block
 * states, colour table and building blocks always give the same blocks.
 *
 * What it builds, a part at a time, in the plan's order: a foundation under a raised ground
 * floor, walls with bands and corner posts, a floor a storey and a ladder between them, windows
 * of glass panes, doors of the wall's wood, the roof (stairs placed by the way the roof rises,
 * slabs on shallow roofs), the walls up to the underside of the roof, a parapet and battlements,
 * chimneys, a porch with stairs to the ground, and sails. Parts that overlap join into one space;
 * a part standing on another cuts the lower roof flat under its floor.
 */
import type { BuildingBlockFacts } from '@msm/plugin-api';
import type { BlockColourTable } from '../colours/table';
import type { TargetBlockStates } from '../model/replace';
import type { CopiedBlocks } from '../model/types';
import {
  DIRECTIONS,
  type Direction,
  hasCell,
  isCornerCell,
  OPPOSITE,
  OUTWARD,
  type Outline,
  openSides,
  outlineOf,
  STEP,
  sideCells,
  spreadAlong,
} from './footprint';
import { CHIMNEY_COLOUR, cachedPlanTarget, type PlanTarget, SAIL_COLOUR } from './materials';
import {
  PIECE_CAP,
  PIECE_FULL,
  PIECE_NONE,
  PIECE_SLAB,
  PIECE_STAIRS,
  type RoofField,
  roofField,
} from './roof';
import { type BlockStore, createBlockStore } from './store';
import type { BuildingPlan, PlanMass, PlanSide } from './types';

/** The block of a window. */
export const WINDOW_BLOCK = 'minecraft:glass_pane';
/** The block between floors. */
export const LADDER_BLOCK = 'minecraft:ladder';
/** The height of a floor whose plan gives none. */
export const DEFAULT_FLOOR_HEIGHT = 4;

const ALL_SIDES: readonly PlanSide[] = ['front', 'back', 'left', 'right'];

/** A part of the plan laid out: where it stands and how high its walls go. */
interface Layout {
  index: number;
  mass: PlanMass;
  /** The world place of the outline's own corner. */
  ox: number;
  oy: number;
  oz: number;
  outline: Outline;
  floorHeight: number;
  /** The y of the ground floor's blocks. */
  base: number;
  /** The y of the walls' top row. */
  wallTop: number;
}

const whole = (value: number | undefined, low: number, high: number, otherwise: number): number =>
  value === undefined || !Number.isFinite(value)
    ? otherwise
    : Math.min(high, Math.max(low, Math.trunc(value)));

function layoutOf(mass: PlanMass, index: number): Layout {
  const outline = outlineOf(mass.footprint);
  const floorHeight = whole(mass.floorHeight, 2, 12, DEFAULT_FLOOR_HEIGHT);
  const oy = whole(mass.at?.y, 0, 256, 0);
  const base = oy + whole(mass.extras?.porch?.steps, 0, 4, 0);
  return {
    index,
    mass,
    ox: whole(mass.at?.x, -128, 128, 0),
    oy,
    oz: whole(mass.at?.z, -128, 128, 0),
    outline,
    floorHeight,
    base,
    wallTop: base + whole(mass.floors, 1, 60, 1) * floorHeight - 1,
  };
}

/** True when a place lies in a part's walls or the space they enclose. */
function inVolume(layout: Layout, x: number, y: number, z: number): boolean {
  return (
    y >= layout.oy && y <= layout.wallTop && hasCell(layout.outline, x - layout.ox, z - layout.oz)
  );
}

/** True when a place lies in the space a part's walls enclose, not in the walls. */
function inInterior(layout: Layout, x: number, y: number, z: number): boolean {
  const lx = x - layout.ox;
  const lz = z - layout.oz;
  return (
    y > layout.base &&
    y <= layout.wallTop &&
    hasCell(layout.outline, lx, lz) &&
    openSides(layout.outline, lx, lz) === 0
  );
}

/** True when one part's outline covers a cell of another's. */
function overlaps(upper: Layout, lower: Layout): boolean {
  const { outline } = upper;
  for (let z = 0; z < outline.depth; z += 1) {
    for (let x = 0; x < outline.width; x += 1) {
      if (
        outline.cells[z * outline.width + x] === 1 &&
        hasCell(lower.outline, x + upper.ox - lower.ox, z + upper.oz - lower.oz)
      ) {
        return true;
      }
    }
  }
  return false;
}

function buildMass(
  layout: Layout,
  layouts: readonly Layout[],
  target: PlanTarget,
  store: BlockStore,
): void {
  const { mass, index, ox, oy, oz, outline, floorHeight, base, wallTop } = layout;
  if (outline.count === 0) return;
  const floors = whole(mass.floors, 1, 60, 1);
  const others = layouts.filter((other) => other !== layout && other.outline.count > 0);
  const inOther = (x: number, y: number, z: number): boolean =>
    others.some((other) => inVolume(other, x, y, z));
  const inOtherInterior = (x: number, y: number, z: number): boolean =>
    others.some((other) => inInterior(other, x, y, z));

  const solid = (name: string, wall = false): number =>
    store.slot({ state: target.state(name), mass: index, solid: true, wall });
  const part = (name: string, properties: Readonly<Record<string, string>>): number =>
    store.slot({ state: target.state(name, properties), mass: index, solid: false, wall: false });
  const stairs = (name: string, facing: Direction): number =>
    store.slot({
      state: target.state(name, { facing, half: 'bottom' }),
      mass: index,
      solid: false,
      wall: false,
      stairs: { name, facing },
    });
  /** Puts a block of an extra: never into another part, never over a block that is there. */
  const add = (x: number, y: number, z: number, slot: number): void => {
    if (y >= oy && !inOther(x, y, z)) store.putIfEmpty(x, y, z, slot);
  };

  const wallName = target.wall(mass.walls);
  const wall = solid(wallName, true);
  const band = mass.band === undefined ? wall : solid(target.wall(mass.band), true);
  const post =
    mass.cornerPosts === undefined ? undefined : solid(target.wall(mass.cornerPosts), true);
  const wood = target.wood(mass.walls);
  const floor = solid(wood?.planks ?? wallName);
  const isWall = (x: number, z: number): boolean =>
    hasCell(outline, x, z) && openSides(outline, x, z) > 0;
  const mine = (x: number, y: number, z: number): boolean => {
    const there = store.at(x, y, z);
    return there !== undefined && there.mass === index && (there.wall || there.pane !== undefined);
  };

  // The foundation, the walls and the floors.
  for (let z = 0; z < outline.depth && !store.isFull(); z += 1) {
    for (let x = 0; x < outline.width; x += 1) {
      if (!hasCell(outline, x, z)) continue;
      for (let y = oy; y < base; y += 1) store.put(ox + x, y, oz + z, wall);
      if (isWall(x, z)) {
        const corner = post !== undefined && !outline.round && isCornerCell(outline, x, z);
        for (let y = base; y <= wallTop; y += 1) {
          if (inOtherInterior(ox + x, y, oz + z)) continue;
          const line = y !== base && (y - base) % floorHeight === 0;
          store.put(ox + x, y, oz + z, corner ? (post as number) : line ? band : wall);
        }
        continue;
      }
      for (let storey = 0; storey < floors; storey += 1) {
        const y = base + storey * floorHeight;
        const there = store.at(ox + x, y, oz + z);
        if (there?.wall === true && there.mass !== index) continue;
        store.put(ox + x, y, oz + z, floor);
      }
    }
  }

  // Windows: glass panes, spread evenly along each chosen side of each chosen floor.
  const pane = target.has(WINDOW_BLOCK)
    ? store.slot({
        state: target.state(WINDOW_BLOCK),
        mass: index,
        solid: false,
        wall: false,
        pane: WINDOW_BLOCK,
      })
    : undefined;
  const open = (x: number, y: number, z: number, slot: number | undefined): void => {
    if (!mine(x, y, z)) return;
    if (slot === undefined) store.clear(x, y, z);
    else store.put(x, y, z, slot);
  };
  for (const pattern of mass.windows ?? []) {
    const storeys =
      pattern.floors === undefined || pattern.floors === 'all'
        ? Array.from({ length: floors }, (_, i) => i + 1)
        : pattern.floors === 'ground'
          ? [1]
          : pattern.floors === 'upper'
            ? Array.from({ length: floors - 1 }, (_, i) => i + 2)
            : [...new Set(pattern.floors)].filter((storey) => storey >= 1 && storey <= floors);
    const width = whole(pattern.width, 1, 8, 1);
    const height = whole(pattern.height, 1, 8, 2);
    const sill = whole(pattern.sill, 0, 4, 1);
    for (const side of ALL_SIDES) {
      if (pattern.sides !== undefined && !pattern.sides.includes(side)) continue;
      const run = sideCells(outline, side);
      for (const at of spreadAlong(run.length, whole(pattern.count, 0, 40, 0), width)) {
        const [x, z] = run[at] as [number, number];
        for (const storey of storeys) {
          const floorY = base + (storey - 1) * floorHeight;
          const from = floorY + 1 + sill;
          for (let y = from; y < from + height && y < floorY + floorHeight; y += 1) {
            open(ox + x, y, oz + z, pane);
          }
        }
      }
    }
  }

  // Doors: of the wall's wood, opening inwards; a pair hinged at its outer edges.
  const doorCells: { side: PlanSide; x: number; z: number }[] = [];
  for (const door of mass.doors ?? []) {
    const run = sideCells(outline, door.side);
    if (run.length === 0) continue;
    const width = whole(door.width, 1, 2, 1);
    const height = whole(door.height, 2, 3, 2);
    const along = door.place === 'left' ? 0.25 : door.place === 'right' ? 0.75 : 0.5;
    const start = Math.max(
      0,
      Math.min(run.length - width, Math.round(run.length * along - width / 2)),
    );
    const facing = OPPOSITE[OUTWARD[door.side]];
    const firstHinge = door.side === 'front' || door.side === 'left' ? 'left' : 'right';
    for (let i = 0; i < width && start + i < run.length; i += 1) {
      const [x, z] = run[start + i] as [number, number];
      const hinge = i === 0 ? firstHinge : firstHinge === 'left' ? 'right' : 'left';
      doorCells.push({ side: door.side, x, z });
      for (const [dy, half] of [
        [1, 'lower'],
        [2, 'upper'],
      ] as const) {
        open(
          ox + x,
          base + dy,
          oz + z,
          wood === undefined ? undefined : part(wood.door, { facing, half, hinge }),
        );
      }
      if (height === 3) open(ox + x, base + 3, oz + z, pane);
    }
  }

  // A ladder between floors, on a stretch of wall with no window or door, clear of the chimneys.
  const chimneys = (mass.extras?.chimneys ?? []).map((chimney) => ({
    ...chimney,
    x: whole(chimney.x, 0, 127, 0),
    z: whole(chimney.z, 0, 127, 0),
  }));
  if (floors > 1 && target.has(LADDER_BLOCK)) {
    const top = base + (floors - 1) * floorHeight;
    ladder: for (let z = 0; z < outline.depth; z += 1) {
      for (let x = 0; x < outline.width; x += 1) {
        if (!hasCell(outline, x, z) || openSides(outline, x, z) > 0) continue;
        if (doorCells.some((door) => Math.abs(door.x - x) + Math.abs(door.z - z) === 1)) continue;
        if (chimneys.some((chimney) => chimney.x === x && chimney.z === z)) continue;
        for (const towards of ['north', 'west', 'east', 'south'] as const) {
          const wx = x + STEP[towards][0];
          const wz = z + STEP[towards][1];
          if (!isWall(wx, wz)) continue;
          let sound = true;
          for (let y = base + 1; y <= top && sound; y += 1) {
            const there = store.at(ox + wx, y, oz + wz);
            sound = there?.solid === true && there.mass === index;
          }
          if (!sound) continue;
          const slot = part(LADDER_BLOCK, { facing: OPPOSITE[towards] });
          for (let y = base + 1; y <= top; y += 1) store.put(ox + x, y, oz + z, slot);
          break ladder;
        }
      }
    }
  }

  // The roof. A part standing on this one cuts it flat under its floor.
  const standing = others.filter((other) => other.oy > wallTop && overlaps(other, layout));
  const capAll = Math.min(Number.POSITIVE_INFINITY, ...standing.map((other) => other.oy));
  const capAt = (x: number, z: number): number => {
    let cap = Number.POSITIVE_INFINITY;
    for (const other of standing) {
      if (hasCell(other.outline, x + ox - other.ox, z + oz - other.oz)) {
        cap = Math.min(cap, other.oy);
      }
    }
    return cap;
  };
  const roofBlocks = target.roof(mass.roof.material);
  const roofFull = solid(roofBlocks.full);
  const roofSlab =
    roofBlocks.slab === undefined ? undefined : part(roofBlocks.slab, { type: 'bottom' });
  const field: RoofField = roofField(mass.roof, outline, wallTop, capAll, capAt);
  const grid = field.grid;
  const roofTopAt = (x: number, z: number): number | undefined => {
    const gx = x + field.overhang;
    const gz = z + field.overhang;
    if (gx < 0 || gz < 0 || gx >= grid.width || gz >= grid.depth) return undefined;
    const i = gz * grid.width + gx;
    return field.piece[i] === PIECE_NONE ? undefined : (field.topY[i] as number);
  };
  for (let gz = 0; gz < grid.depth && !store.isFull(); gz += 1) {
    for (let gx = 0; gx < grid.width; gx += 1) {
      const i = gz * grid.width + gx;
      const piece = field.piece[i] as number;
      if (piece === PIECE_NONE) continue;
      const x = gx - field.overhang;
      const z = gz - field.overhang;
      const own = hasCell(outline, x, z);
      const lay = (y: number, slot: number): void => {
        if (own && y <= wallTop) return;
        if (!inOther(ox + x, y, oz + z)) store.putIfEmpty(ox + x, y, oz + z, slot);
      };
      const topY = field.topY[i] as number;
      for (let y = field.fromY[i] as number; y < topY; y += 1) lay(y, roofFull);
      if (piece === PIECE_FULL) {
        lay(topY, roofFull);
      } else if (piece === PIECE_SLAB) {
        if (roofSlab !== undefined) lay(topY, roofSlab);
      } else if (piece === PIECE_CAP) {
        lay(topY, roofSlab ?? roofFull);
      } else if (piece === PIECE_STAIRS) {
        lay(
          topY,
          roofBlocks.stairs === undefined
            ? roofFull
            : stairs(roofBlocks.stairs, DIRECTIONS[field.facing[i] as number] as Direction),
        );
      }
      // The walls go up to the underside of the roof (a gable's end, a shed's high side).
      if (own && isWall(x, z)) {
        for (let y = wallTop + 1; y < (field.fromY[i] as number); y += 1) {
          if (!inOther(ox + x, y, oz + z)) store.putIfEmpty(ox + x, y, oz + z, wall);
        }
      }
    }
  }

  // A parapet and battlements.
  const battlements = mass.extras?.battlements === true;
  if (mass.roof.shape === 'flat') {
    const height = Math.max(whole(mass.roof.parapet, 0, 3, 0), battlements ? 1 : 0);
    for (let z = 0; z < outline.depth; z += 1) {
      for (let x = 0; x < outline.width; x += 1) {
        if (!isWall(x, z)) continue;
        const top = wallTop + 1 + height;
        // The walls go up through the roof's edge into the parapet.
        for (let y = wallTop + (height > 0 ? 1 : 2); y <= top; y += 1) {
          if (!inOther(ox + x, y, oz + z)) store.put(ox + x, y, oz + z, wall);
        }
        if (battlements && (x + z) % 2 === 0 && !inOther(ox + x, top + 1, oz + z)) {
          store.put(ox + x, top + 1, oz + z, wall);
        }
      }
    }
  } else if (battlements) {
    for (let z = 0; z < outline.depth; z += 1) {
      for (let x = 0; x < outline.width; x += 1) {
        if (!isWall(x, z)) continue;
        if (!inOther(ox + x, wallTop + 1, oz + z)) store.put(ox + x, wallTop + 1, oz + z, wall);
        if ((x + z) % 2 === 0 && !inOther(ox + x, wallTop + 2, oz + z)) {
          store.put(ox + x, wallTop + 2, oz + z, wall);
        }
      }
    }
  }

  // Chimneys: from the ground through the roof.
  for (const chimney of chimneys) {
    const { x, z } = chimney;
    const slot = solid(target.wall(chimney.material ?? { colour: CHIMNEY_COLOUR }));
    const top = (roofTopAt(x, z) ?? wallTop) + whole(chimney.above, 1, 8, 1);
    for (let y = base; y <= top; y += 1) store.put(ox + x, y, oz + z, slot);
  }

  // A porch: a deck level with the ground floor, posts and a roof, stairs down to the ground.
  const porch = mass.extras?.porch;
  const porchRun = porch === undefined ? [] : sideCells(outline, porch.side);
  if (porch !== undefined && porchRun.length > 0) {
    const outward = OUTWARD[porch.side];
    const [dx, dz] = STEP[outward];
    const door = doorCells.find((cell) => cell.side === porch.side);
    const middle =
      door === undefined
        ? (porchRun[Math.floor(porchRun.length / 2)] as [number, number])
        : ([door.x, door.z] as [number, number]);
    const alongX = porch.side === 'front' || porch.side === 'back';
    const width = whole(porch.width, 2, 32, 2);
    const depth = whole(porch.depth, 1, 8, 1);
    const first = -Math.floor(width / 2);
    const last = first + width - 1;
    const deck = solid(wood?.planks ?? wallName);
    const postSlot = wood?.log === undefined ? deck : solid(wood.log);
    const cover =
      roofSlab ?? (wood?.slab === undefined ? undefined : part(wood.slab, { type: 'bottom' }));
    const place = (a: number, d: number): [number, number] => [
      ox + middle[0] + (alongX ? a : dx * d),
      oz + middle[1] + (alongX ? dz * d : a),
    ];
    for (let a = first; a <= last; a += 1) {
      for (let d = 1; d <= depth; d += 1) {
        const [x, z] = place(a, d);
        for (let y = oy; y <= base; y += 1) add(x, y, z, deck);
        if (porch.roofed === false) continue;
        if (d === depth && (a === first || a === last)) {
          for (let y = base + 1; y <= base + 3; y += 1) add(x, y, z, postSlot);
        }
        if (cover !== undefined) add(x, base + 4, z, cover);
      }
    }
    const rise = OPPOSITE[outward];
    const tread = wood?.stairs === undefined ? deck : stairs(wood.stairs, rise);
    for (let step = 1; step <= base - oy + 1; step += 1) {
      const top = base + 1 - step;
      for (let a = Math.max(first, -1); a <= Math.min(last, 1); a += 1) {
        const [x, z] = place(a, depth + step);
        for (let y = oy; y < top; y += 1) add(x, y, z, deck);
        add(x, top, z, tread);
      }
    }
  }

  // Sails: four arms across a hub in front of the wall, cloth along each arm.
  const sails = mass.extras?.sails;
  const sailRun = sails === undefined ? [] : sideCells(outline, sails.face);
  if (sails !== undefined && sailRun.length > 0) {
    const [mx, mz] = sailRun[Math.floor(sailRun.length / 2)] as [number, number];
    const [dx, dz] = STEP[OUTWARD[sails.face]];
    const alongX = sails.face === 'front' || sails.face === 'back';
    const arm = solid(wood?.planks ?? wallName);
    const cloth = solid(target.wall({ colour: SAIL_COLOUR }));
    const hubY = wallTop - 1;
    const hubX = ox + mx + dx * 2;
    const hubZ = oz + mz + dz * 2;
    add(hubX - dx, hubY, hubZ - dz, arm);
    add(hubX, hubY, hubZ, arm);
    const length = whole(sails.length, 4, 16, 4);
    for (let i = 1; i <= length; i += 1) {
      for (const [across, up] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ] as const) {
        const x = hubX + (alongX ? across * i : 0);
        const z = hubZ + (alongX ? 0 : across * i);
        const y = hubY + up * i;
        add(x, y, z, arm);
        if (i > 2) {
          add(x - (alongX ? across : 0), y, z - (alongX ? 0 : across), cloth);
          add(x, y - up, z, cloth);
        }
      }
    }
  }
}

/**
 * Builds a plan.
 *
 * @param plan - A checked plan ({@link checkBuildingPlan}). Numbers a checked plan cannot have
 *   are brought into range, so this never throws on one that was not checked.
 * @param blockStates - The target's block states (the vendored `[properties, defaults]` table).
 * @param colourTable - The block colour table made from the user's own Minecraft files; an empty
 *   table gives the right shape in the first block by name.
 * @param buildingBlocks - The full blocks a building may be made of
 *   (`BuildingFacts.buildingBlocks`).
 * @returns The building, its box cut to its blocks. A plan past the limit of blocks comes back cut
 *   short one block over the limit, so `checkLimits` refuses it; nothing of it is to be used.
 */
export function buildPlan(
  plan: BuildingPlan,
  blockStates: TargetBlockStates,
  colourTable: BlockColourTable,
  buildingBlocks: Pick<BuildingBlockFacts, 'blocks'>,
): CopiedBlocks {
  const target = cachedPlanTarget(blockStates, colourTable, buildingBlocks);
  const store = createBlockStore();
  const layouts = plan.masses.slice(0, 8).map(layoutOf);
  for (const layout of layouts) {
    if (store.isFull()) break;
    buildMass(layout, layouts, target, store);
  }
  const built = store.finish((name, properties) => target.state(name, properties));
  return { ...built, blockEntities: [], entities: [], name: plan.name };
}
