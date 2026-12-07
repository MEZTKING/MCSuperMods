/**
 * The carvers stage (B1036, ADR 0139 D19 as amended): hand-written worlds (the hills of
 * `fixture.ts` with carver files of MSM's own, no vanilla file). What it promises:
 * - off by default: every request draws what it drew before B1036;
 * - the `carvers` stage, `features` with `carve`, the Side cut and the heights carve the same
 *   cells, whatever the window, and the same seed carves the same cells every time;
 * - only solid cells are carved (never air, water or bedrock), each filled from the fluid rules
 *   (air above the sea, water or lava below as the aquifer says, lava below the lava line);
 * - the source chunk's biome decides, so carving reaches a few chunks into a biome without
 *   carvers and no farther than the source radius;
 * - a cave's `start_vertical_radius_multiplier` lifts its start (room and the first part of each
 *   tunnel, B1046): above 1 it carves more cells, at 1 (or absent) the same as before;
 * - a carver type it does not draw, a missing carver file and an unknown biome list are named in
 *   the notes, and every carving request carries the "about right" note.
 */

import { describe, expect, it } from 'vitest';
import {
  buildColumns,
  createTerrainWorld,
  sampleHeights,
  sampleSlice,
  type TerrainWorld,
} from '../src/api';
import {
  CANYON_STEPS,
  CARVED_ABOUT_RIGHT,
  CARVER_TYPES,
  SOURCE_RADIUS,
  START_EASE,
} from '../src/carvers';
import { carvedCells } from '../src/columns';
import type { EngineWorld } from '../src/world';
import { hills, hillsFiles, input } from './fixture';

/** A cave carver of MSM's own that always carves, low in the hills (y 8 to 40). */
const CAVE = {
  type: 'minecraft:cave',
  probability: 1,
  count: { type: 'minecraft:uniform', min_inclusive: 2, max_inclusive: 4 },
  y: { type: 'minecraft:uniform', min_inclusive: { absolute: 8 }, max_inclusive: { absolute: 40 } },
  thickness: { type: 'minecraft:trapezoid', min: 0, max: 3, plateau: 1 },
  horizontal_radius_multiplier: {
    type: 'minecraft:uniform',
    min_inclusive: 0.7,
    max_exclusive: 1.4,
  },
  vertical_radius_multiplier: { type: 'minecraft:uniform', min_inclusive: 0.8, max_exclusive: 1.3 },
  floor_level: { type: 'minecraft:uniform', min_inclusive: -1, max_exclusive: -0.4 },
  room_vertical_radius_multiplier: {
    type: 'minecraft:uniform',
    min_inclusive: 0.1,
    max_exclusive: 0.9,
  },
  weird_thickness_bias: true,
};

const CANYON = {
  type: 'minecraft:canyon',
  probability: 0.3,
  y: {
    type: 'minecraft:uniform',
    min_inclusive: { absolute: 20 },
    max_inclusive: { absolute: 60 },
  },
  vertical_rotation: { type: 'minecraft:uniform', min_inclusive: -0.125, max_exclusive: 0.125 },
  shape: {
    distance_factor: { type: 'minecraft:uniform', min_inclusive: 0.75, max_exclusive: 1 },
    thickness: { type: 'minecraft:trapezoid', min: 0, max: 6, plateau: 2 },
    horizontal_radius_factor: { type: 'minecraft:uniform', min_inclusive: 0.75, max_exclusive: 1 },
    vertical_radius_center_factor: 0,
    vertical_radius_default_factor: 1,
    width_smoothness: 3,
    y_scale: 3,
  },
};

/** The hills with biomes that carve (`msm:meadow`) and one that does not (`msm:beach`). */
function carving(
  biomeSource: Record<string, unknown> = { type: 'minecraft:fixed', biome: 'msm:meadow' },
  extra: Record<string, Record<string, unknown>> = {},
  settings: Record<string, unknown> = {},
) {
  return hillsFiles(biomeSource, {
    'worldgen/biome': {
      'msm:meadow': { carvers: ['msm:cave', 'msm:canyon'] },
      'msm:beach': { carvers: [] },
    },
    'worldgen/carver': { 'msm:cave': CAVE, 'msm:canyon': CANYON },
    'worldgen/noise_settings': { 'msm:hills': hills(settings) },
    ...extra,
  });
}

function world(project = carving(), seed = 7n): TerrainWorld {
  return createTerrainWorld(input(project, seed));
}

/** Carved cells of a chunk as `x,y,z=class` strings. */
function cells(w: TerrainWorld, cx: number, cz: number): Map<string, string> {
  const out = new Map<string, string>();
  carvedCells(w as EngineWorld, cx, cz, (x, y, z, _b, after) => {
    out.set(`${x},${y},${z}`, after.getName().toString());
  });
  return out;
}

const WINDOW = { x0: 0, z0: 0, y0: 0, sizeX: 48, sizeY: 80, sizeZ: 48 };

function blockAt(g: ReturnType<typeof buildColumns>, x: number, y: number, z: number): string {
  const i = ((y - WINDOW.y0) * g.size.z + (z - WINDOW.z0)) * g.size.x + (x - WINDOW.x0);
  return g.palette[g.blocks[i] as number] as string;
}

describe('carvers (B1036)', () => {
  it('draws the two carver types the game has', () => {
    expect(CARVER_TYPES).toEqual(['minecraft:cave', 'minecraft:canyon']);
    expect(SOURCE_RADIUS).toBe(8);
    expect(CANYON_STEPS).toBeGreaterThan(0);
  });

  it('is off by default: the surface, features, Side cut and heights are unchanged', () => {
    const w = world();
    const plain = buildColumns(w, WINDOW, 'surface');
    const carved = buildColumns(w, WINDOW, 'carvers');
    expect([...carved.blocks]).not.toEqual([...plain.blocks]);
    expect(buildColumns(w, WINDOW, 'features').blocks).toEqual(
      buildColumns(w, WINDOW, 'features', { carve: false }).blocks,
    );
    const cut = { axis: 'x' as const, at: 8, from: -64, to: 64, step: 1, yStep: 1 };
    expect(sampleSlice(w, cut).cells).toEqual(sampleSlice(w, cut, { carve: false }).cells);
    const square = { x0: 0, z0: 0, width: 48, depth: 48, step: 1 };
    expect(sampleHeights(w, square, 'surface')).toEqual(
      sampleHeights(w, square, 'surface', { carve: false }),
    );
    expect(plain.notes).not.toContainEqual(CARVED_ABOUT_RIGHT);
  });

  it('carves only solid cells, filled from the fluid rules', () => {
    const w = world();
    const plain = buildColumns(w, WINDOW, 'surface');
    const carved = buildColumns(w, WINDOW, 'carvers');
    let changed = 0;
    for (let y = 0; y < WINDOW.sizeY; y += 1) {
      for (let z = 0; z < WINDOW.sizeZ; z += 1) {
        for (let x = 0; x < WINDOW.sizeX; x += 1) {
          const before = blockAt(plain, x, y, z);
          const after = blockAt(carved, x, y, z);
          if (before === after) continue;
          changed += 1;
          expect(before).not.toMatch(/air|water|lava|bedrock/);
          // No aquifer in the hills: air above the sea level of 60, water below it.
          expect(after).toMatch(y >= 60 ? /^minecraft:air$/ : /^minecraft:water/);
        }
      }
    }
    expect(changed).toBeGreaterThan(100);
  });

  it('fills cells below the lava line with lava', () => {
    // The overworld's lava line (lava below y -54, min_y + 10 there): a deeper world shows it.
    const caveDeep = {
      ...CAVE,
      y: {
        type: 'minecraft:uniform',
        min_inclusive: { absolute: -60 },
        max_inclusive: { absolute: -40 },
      },
    };
    const deep = {
      ...carving(undefined, {}, { noise: { min_y: -64, height: 192 } }),
      dimension_type: { 'msm:hills': { min_y: -64, height: 192 } },
      'worldgen/carver': { 'msm:cave': caveDeep, 'msm:canyon': CANYON },
    };
    const w = world(deep);
    let lava = 0;
    for (const [key, block] of cells(w, 0, 0)) {
      const y = Number(key.split(',')[1]);
      if (y <= -55) {
        expect(block).toMatch(/^minecraft:lava/);
        lava += 1;
      } else expect(block).not.toMatch(/lava/);
    }
    expect(lava).toBeGreaterThan(0);
  });

  it('carves the same cells in any window, for every way of asking', () => {
    const w = world();
    const whole = buildColumns(w, WINDOW, 'carvers');
    const part = buildColumns(
      w,
      { x0: 17, z0: 5, y0: 20, sizeX: 20, sizeY: 30, sizeZ: 30 },
      'carvers',
    );
    for (let y = 20; y < 50; y += 1) {
      for (let z = 5; z < 35; z += 1) {
        for (let x = 17; x < 37; x += 1) {
          const i = ((y - 20) * 30 + (z - 5)) * 20 + (x - 17);
          expect(part.palette[part.blocks[i] as number]).toBe(blockAt(whole, x, y, z));
        }
      }
    }
    // The Side cut with carving shows the window's carved cells.
    const cut = sampleSlice(
      w,
      { axis: 'x', at: 20, from: 0, to: 48, step: 1, yStep: 1 },
      { carve: true },
    );
    for (let y = 0; y < 80; y += 1) {
      for (let x = 0; x < 48; x += 1) {
        const name = cut.palette[cut.cells[y * 48 + x] as number] ?? 'minecraft:air';
        expect(name, `${x},${y}`).toBe(blockAt(whole, x, y, 20));
      }
    }
    // features with carve carves first.
    const withFeatures = buildColumns(w, WINDOW, 'features', { carve: true });
    expect(withFeatures.notes).toContainEqual(CARVED_ABOUT_RIGHT);
  });

  it('is deterministic for the same files and seed, and moves with the seed', () => {
    const a = cells(world(), 1, 1);
    const b = cells(world(), 1, 1);
    expect([...a]).toEqual([...b]);
    expect(a.size).toBeGreaterThan(0);
    const other = cells(world(carving(), 8n), 1, 1);
    expect([...other]).not.toEqual([...a]);
  });

  it("eases each tunnel from the cave's start multiplier (B1046)", () => {
    expect(START_EASE).toBeGreaterThan(0);
    expect(START_EASE).toBeLessThanOrEqual(1);
    const withStart = (start: number | undefined) =>
      world(
        carving(undefined, {
          'worldgen/carver': {
            'msm:cave': {
              ...CAVE,
              ...(start === undefined ? {} : { start_vertical_radius_multiplier: start }),
            },
            'msm:canyon': { ...CANYON, probability: 0 },
          },
        }),
      );
    const count = (w: TerrainWorld) => {
      let n = 0;
      for (let cx = 0; cx < 3; cx += 1)
        for (let cz = 0; cz < 3; cz += 1) n += cells(w, cx, cz).size;
      return n;
    };
    const plain = count(withStart(undefined));
    expect(plain).toBeGreaterThan(0);
    expect(count(withStart(1))).toBe(plain);
    expect(count(withStart(3))).toBeGreaterThan(plain);
  });

  it("follows the source chunk's biome, within the source radius", () => {
    // A checkerboard of squares of 64 chunks (scale 6): along z chunks 20 to 23 (sources 12 to
    // 31, all in the first row of squares), meadow (carves) on x chunks 0 to 63, beach (no
    // carvers) on 64 to 127.
    const board = carving({
      type: 'minecraft:checkerboard',
      scale: 6,
      biomes: ['msm:meadow', 'msm:beach'],
    });
    const w = world(board, 3n);
    const carvedAt = (cx: number) => {
      let n = 0;
      for (let cz = 20; cz < 24; cz += 1) n += cells(w, cx, cz).size;
      return n;
    };
    expect(carvedAt(60)).toBeGreaterThan(0);
    expect(carvedAt(64 + SOURCE_RADIUS + 1)).toBe(0);
    expect(carvedAt(100)).toBe(0);
  });

  it('heights with carving drop where a ravine opens the top', () => {
    const open = carving(undefined, {
      'worldgen/carver': {
        'msm:cave': { ...CAVE, probability: 0 },
        'msm:canyon': {
          ...CANYON,
          probability: 1,
          y: {
            type: 'minecraft:uniform',
            min_inclusive: { absolute: 56 },
            max_inclusive: { absolute: 72 },
          },
        },
      },
    });
    const w = world(open, 7n);
    const square = { x0: -64, z0: -64, width: 128, depth: 128, step: 1 };
    const plain = sampleHeights(w, square, 'ocean_floor');
    const carved = sampleHeights(w, square, 'ocean_floor', { carve: true });
    let lower = 0;
    for (let i = 0; i < plain.length; i += 1) {
      expect(carved[i] as number).toBeLessThanOrEqual(plain[i] as number);
      if ((carved[i] as number) < (plain[i] as number)) lower += 1;
    }
    expect(lower).toBeGreaterThan(0);
  });

  it('names what it does not draw, and labels every carving request', () => {
    const odd = carving(undefined, {
      'worldgen/biome': { 'msm:meadow': { carvers: ['msm:cave', 'msm:odd', 'msm:gone'] } },
      'worldgen/carver': { 'msm:cave': CAVE, 'msm:odd': { type: 'msm:spiral', probability: 1 } },
    });
    const notes = buildColumns(world(odd), WINDOW, 'carvers').notes;
    expect(notes).toContainEqual(CARVED_ABOUT_RIGHT);
    expect(CARVED_ABOUT_RIGHT.aboutRight).toBe(true);
    expect(notes).toContainEqual(
      expect.objectContaining({ kind: 'carver', type: 'msm:spiral', where: 'msm:odd' }),
    );
    expect(notes).toContainEqual(
      expect.objectContaining({ kind: 'file', type: 'worldgen/carver/msm:gone' }),
    );
    // Tags of carvers resolve.
    const tagged = carving(undefined, {
      'worldgen/biome': { 'msm:meadow': { carvers: '#msm:caves' } },
      'tags/worldgen/carver': { 'msm:caves': { values: ['msm:cave'] } },
    });
    expect(cells(world(tagged), 0, 0).size).toBeGreaterThan(0);
  });

  it('carves nothing while the biome list is unknown, and says why', () => {
    const files = carving({ type: 'minecraft:multi_noise', preset: 'msm:unknown' });
    const w = world(files);
    expect(w.biomesKnown).toBe(false);
    expect(cells(w, 0, 0).size).toBe(0);
    const notes = buildColumns(w, WINDOW, 'carvers').notes;
    expect(notes).toContainEqual(
      expect.objectContaining({ kind: 'carver', type: 'biomes_unknown' }),
    );
  });

  it('never carves a flat world', () => {
    const flat = createTerrainWorld(
      input({
        dimension: {
          'msm:test': {
            type: 'msm:hills',
            generator: {
              type: 'minecraft:flat',
              settings: { biome: 'msm:meadow', layers: [{ block: 'minecraft:stone', height: 10 }] },
            },
          },
        },
        dimension_type: { 'msm:hills': { min_y: 0, height: 128 } },
      }),
    );
    const g = buildColumns(
      flat,
      { x0: 0, z0: 0, y0: 0, sizeX: 16, sizeY: 16, sizeZ: 16 },
      'carvers',
    );
    expect(g.notes).not.toContainEqual(CARVED_ABOUT_RIGHT);
  });
});
