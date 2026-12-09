// @vitest-environment happy-dom
/**
 * B1163, light drawn (ADR 0147 D7, A4): the brightness of a level by day and night, the smooth
 * vertex colours, the chunks a light change reaches, the drawing's rebuild marks, the sky by
 * the clock and a dimension type's light, and the side panel's switch and line. The light engine
 * here is a fake of `@msm/sim`'s `LightEngine` (B1162 fills the real one).
 */
import type { Element, Project } from '@msm/core';
import type { BlockPos, BlockState, LightEngine } from '@msm/sim';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Vector } from 'deepslate/math';
import { Mesh, Quad } from 'deepslate/render';
import { afterEach, describe, expect, it } from 'vitest';
import { LightPanel } from '../../../src/renderer/src/tryit/panels/LightPanel';
import {
  allChunks,
  cellBrightness,
  chunksReadingCells,
  DAY_LOOK,
  drawnLevel,
  LightDrawing,
  type LightReader,
  type LightTargetStructure,
  type LitChunkSource,
  levelBrightness,
  lightHereText,
  lightLookAt,
  lightPass,
  lightSourceFor,
  MIN_BRIGHTNESS,
  vertexBrightness,
} from '../../../src/renderer/src/tryit/render/light';
import {
  MAX_SKY_DARKENING,
  projectSkies,
  skyAt,
  skyDarkening,
  skyLightOf,
  skyLightOfType,
} from '../../../src/renderer/src/tryit/render/sky';
import type { TryItArea } from '../../../src/renderer/src/tryit/session-source';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';

const NOON = 6000;
const MIDNIGHT = 18000;
const SIZE: [number, number, number] = [48, 32, 48];
const key = (p: BlockPos): string => `${p.x},${p.y},${p.z}`;

/**
 * A fake light engine over a 48 by 32 by 48 area: sky light 15 above the highest opaque cell of
 * each column, and block light flooding from lamps (a level dropping by one a block, stopped by
 * opaque cells), worked out again whole on each change; `changedSince` lists the cells whose
 * levels changed, as B1162's engine does.
 */
class FakeLight implements LightEngine {
  private readonly blocks = new Map<string, number>();
  private readonly sky = new Map<string, number>();
  readonly lamps = new Map<string, BlockPos>();
  readonly solid = new Set<string>();
  private history: { version: number; cells: BlockPos[] }[] = [];
  private count = 0;

  constructor() {
    this.recompute();
    this.history = [];
  }
  blockLight(pos: BlockPos): number {
    return this.blocks.get(key(pos)) ?? 0;
  }
  skyLight(pos: BlockPos): number {
    return this.sky.get(key(pos)) ?? 15;
  }
  changed(_pos: BlockPos): void {}
  endOfTick(): void {
    this.recompute();
  }
  get version(): number {
    return this.count;
  }
  changedSince(version: number): readonly BlockPos[] | 'all' {
    return this.history.filter((one) => one.version > version).flatMap((one) => one.cells);
  }
  reset(): void {}

  private recompute(): void {
    const before = new Map(this.blocks);
    const skyBefore = new Map(this.sky);
    this.blocks.clear();
    this.sky.clear();
    for (let x = 0; x < SIZE[0]; x += 1)
      for (let z = 0; z < SIZE[2]; z += 1) {
        let open = true;
        for (let y = SIZE[1] - 1; y >= 0; y -= 1) {
          if (this.solid.has(`${x},${y},${z}`)) open = false;
          if (!open) this.sky.set(`${x},${y},${z}`, 0);
        }
      }
    const queue: [BlockPos, number][] = [...this.lamps.values()].map((p) => [p, 15]);
    while (queue.length > 0) {
      const [p, level] = queue.shift() as [BlockPos, number];
      const k = key(p);
      if ((this.blocks.get(k) ?? 0) >= level) continue;
      this.blocks.set(k, level);
      if (level <= 1) continue;
      for (const [dx, dy, dz] of [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ] as const) {
        const n = { x: p.x + dx, y: p.y + dy, z: p.z + dz };
        if (n.x < 0 || n.y < 0 || n.z < 0 || n.x >= SIZE[0] || n.y >= SIZE[1] || n.z >= SIZE[2])
          continue;
        if (this.solid.has(key(n))) continue;
        queue.push([n, level - 1]);
      }
    }
    const cells: BlockPos[] = [];
    for (const k of new Set([...before.keys(), ...this.blocks.keys()]))
      if ((before.get(k) ?? 0) !== (this.blocks.get(k) ?? 0)) cells.push(parse(k));
    for (const k of new Set([...skyBefore.keys(), ...this.sky.keys()]))
      if ((skyBefore.get(k) ?? 15) !== (this.sky.get(k) ?? 15)) cells.push(parse(k));
    if (cells.length > 0) {
      this.count += 1;
      this.history.push({ version: this.count, cells });
    }
  }
}

const parse = (k: string): BlockPos => {
  const [x, y, z] = k.split(',').map(Number) as [number, number, number];
  return { x, y, z };
};

/** The structure the drawing reads: the grid and its size. */
function fakeStructure(blocks: Map<string, BlockState> = new Map()): LightTargetStructure {
  return {
    grid: {
      sizeX: SIZE[0],
      sizeY: SIZE[1],
      sizeZ: SIZE[2],
      get: (pos: BlockPos) => blocks.get(key(pos)) ?? null,
      blocks: () => [],
    },
    getSize: () => SIZE,
  };
}

/** A fake chunk builder: one mesh a chunk, each with a top quad, and the colour uploads counted. */
function fakeChunks(): LitChunkSource & { uploads: number; mesh(at: string): Mesh } {
  const meshes = new Map<string, { mesh: Mesh; transparentMesh: Mesh }>();
  const out = {
    uploads: 0,
    getChunk(pos: [number, number, number]) {
      const k = pos.join(',');
      let chunk = meshes.get(k);
      if (chunk === undefined) {
        const mesh = new Mesh();
        mesh.quads.push(topQuad(pos[0] * 8 + 4, pos[1] * 8, pos[2] * 8 + 4));
        mesh.rebuild = () => {
          out.uploads += 1;
          return mesh;
        };
        chunk = { mesh, transparentMesh: new Mesh() };
        meshes.set(k, chunk);
      }
      return chunk;
    },
    mesh: (at: string) => meshes.get(at)?.mesh as Mesh,
  };
  return out;
}

const GL = {} as WebGLRenderingContext;

/** A quad on the top face of the block at `pos` (deepslate's corner order), one shared colour. */
function topQuad(x: number, y: number, z: number): Quad {
  const quad = Quad.fromPoints(
    new Vector(x, y + 1, z),
    new Vector(x, y + 1, z + 1),
    new Vector(x + 1, y + 1, z + 1),
    new Vector(x + 1, y + 1, z),
  ).setColor([1, 1, 1]);
  const normal = quad.normal();
  quad.forEach((v) => {
    v.normal = normal;
  });
  return quad;
}

afterEach(() => {
  cleanup();
  useTryItStore.getState().setLight(true);
});

describe('how bright a level is drawn (B1163)', () => {
  it('runs from the darkest floor at 0 to full at 15, darker than a straight line between', () => {
    expect(levelBrightness(15)).toBeCloseTo(1, 9);
    expect(levelBrightness(0)).toBeCloseTo(MIN_BRIGHTNESS, 9);
    for (let level = 1; level <= 15; level += 1)
      expect(levelBrightness(level)).toBeGreaterThan(levelBrightness(level - 1));
    expect(levelBrightness(7)).toBeLessThan(7 / 15);
    // A dimension type's ambient light raises the floor.
    expect(levelBrightness(0, 0.5)).toBeCloseTo(0.5, 9);
    expect(levelBrightness(15, 0.5)).toBeCloseTo(1, 9);
  });

  it('takes the higher of block light and the sky light the night leaves', () => {
    expect(drawnLevel(12, 15, DAY_LOOK)).toBe(15);
    const night = lightLookAt(MIDNIGHT, null);
    expect(night.darken).toBe(MAX_SKY_DARKENING);
    expect(drawnLevel(12, 15, night)).toBe(12);
    expect(drawnLevel(0, 15, night)).toBe(4);
    expect(cellBrightness(0, 15, night)).toBeLessThan(cellBrightness(0, 15, DAY_LOOK));
    // Without sky light, only blocks light the area.
    expect(drawnLevel(3, 15, { ...DAY_LOOK, skylight: false })).toBe(3);
  });

  it('darkens the sky by the clock, by whole levels, and its colour with it', () => {
    expect(skyDarkening(NOON)).toBe(0);
    expect(skyDarkening(1000)).toBe(0);
    expect(skyDarkening(MIDNIGHT)).toBe(MAX_SKY_DARKENING);
    let last = 0;
    for (let t = NOON; t <= MIDNIGHT; t += 100) {
      const d = skyDarkening(t);
      expect(Number.isInteger(d)).toBe(true);
      expect(d).toBeGreaterThanOrEqual(last);
      last = d;
    }
    const day = skyAt([0.5, 0.6, 0.7], NOON);
    const night = skyAt([0.5, 0.6, 0.7], MIDNIGHT);
    expect(day[0]).toBeCloseTo(0.5, 9);
    expect(night[0]).toBeLessThan(day[0] / 5);
    // A fixed time with the sun where no angle moves it (noon) is drawn as day (B1180).
    expect(lightLookAt(MIDNIGHT, { ambient: 0, fixedTime: true, skylight: true }).darken).toBe(0);
  });

  it("reads a chosen sky's ambient light, fixed time and sky light from its dimension type", () => {
    expect(
      skyLightOfType({ ambient_light: 0.1, has_fixed_time: true, has_skylight: false }),
    ).toEqual({ ambient: 0.1, fixedTime: true, fixedAngle: 0, skylight: false });
    expect(skyLightOfType(undefined)).toEqual({ ambient: 0, fixedTime: false, skylight: true });
    const element = (id: string, kind: string, data: unknown): Element =>
      ({ id, kind, data, formatVersion: 1, meta: {} }) as unknown as Element;
    const project = {
      namespaces: [
        {
          namespace: 'demo',
          elements: [
            element('demo:dusk', 'minecraft:dimension', { type: 'demo:dusk_type' }),
            element('demo:dusk_type', 'minecraft:dimension_type', {
              ambient_light: 0.25,
              has_skylight: true,
            }),
          ],
        },
      ],
    } as unknown as Project;
    const [sky] = projectSkies(project);
    expect(skyLightOf(sky?.rgb ?? null)).toEqual({
      ambient: 0.25,
      fixedTime: false,
      skylight: true,
    });
    expect(skyLightOf([0.1, 0.2, 0.3])).toBeNull();
    expect(skyLightOf(null)).toBeNull();
  });
});

describe('smooth vertex colours (B1163)', () => {
  /** Light 15 for x >= 5, 0 below; nothing opaque but the cells listed. */
  const reader = (opaque = new Set<string>()): LightReader => ({
    brightness: (x) => (x >= 5 ? 1 : MIN_BRIGHTNESS),
    opaque: (x, y, z) => opaque.has(`${x},${y},${z}`),
  });

  it('averages the four cells around a vertex on the side its face looks to', () => {
    // The top face of the block at 4,0,0: its corners at x 4 read cells 3 and 4 (dark); at x 5,
    // cells 4 and 5 (half lit).
    expect(vertexBrightness(reader(), [4, 1, 0], 1, 1)).toBeCloseTo(MIN_BRIGHTNESS, 9);
    expect(vertexBrightness(reader(), [5, 1, 0], 1, 1)).toBeCloseTo((1 + MIN_BRIGHTNESS) / 2, 9);
    // Opaque cells are left out, so a corner by a wall is not darkened by it (no occlusion).
    const walled = reader(new Set(['4,1,-1', '4,1,0']));
    expect(vertexBrightness(walled, [5, 1, 0], 1, 1)).toBeCloseTo(1, 9);
  });

  it('reads the slab’s own cell for a face inside its block, the next cell for a full face', () => {
    const levels: LightReader = {
      brightness: (_x, y) => (y === 0 ? 0.5 : 1),
      opaque: () => false,
    };
    expect(vertexBrightness(levels, [0, 0.5, 0], 1, 1)).toBeCloseTo(0.5, 9);
    expect(vertexBrightness(levels, [0, 1, 0], 1, 1)).toBeCloseTo(1, 9);
  });

  it('multiplies each vertex colour once, giving each vertex its own colour', () => {
    const mesh = new Mesh();
    const quad = topQuad(4, 0, 0);
    mesh.quads.push(quad);
    const shared = quad.v1.color;
    expect(lightPass({ meshes: [mesh], on: true, reader: reader() })).toBe(1);
    expect(shared).toEqual([1, 1, 1]);
    const colours = quad.vertices().map((v) => v.color[0] as number);
    expect(Math.min(...colours)).toBeCloseTo(MIN_BRIGHTNESS, 9);
    expect(Math.max(...colours)).toBeCloseTo((1 + MIN_BRIGHTNESS) / 2, 9);
    // Light off, or no light source: today's look.
    const plain = topQuad(4, 0, 0);
    const other = new Mesh();
    other.quads.push(plain);
    expect(lightPass({ meshes: [other], on: false, reader: reader() })).toBe(0);
    expect(lightPass({ meshes: [other], on: true, reader: null })).toBe(0);
    expect(plain.vertices().every((v) => v.color[0] === 1)).toBe(true);
  });
});

describe('what a light change lights again (B1163)', () => {
  it('reaches the chunks of the blocks around each changed cell, inside the area', () => {
    expect(chunksReadingCells([{ x: 12, y: 12, z: 12 }], SIZE)).toEqual([[1, 1, 1]]);
    expect(chunksReadingCells([{ x: 8, y: 8, z: 8 }], SIZE)).toHaveLength(8);
    expect(chunksReadingCells([{ x: 0, y: 0, z: 0 }], SIZE)).toEqual([[0, 0, 0]]);
    expect(chunksReadingCells([{ x: 47, y: 31, z: 47 }], SIZE)).toEqual([[5, 3, 5]]);
  });

  it('lights all once, then again in place only the chunks a lamp switched on or off reaches', () => {
    const engine = new FakeLight();
    // A floor of stone, the lamp on it.
    const blocks = new Map<string, BlockState>();
    for (let x = 0; x < 48; x += 1)
      for (let z = 0; z < 48; z += 1) {
        engine.solid.add(`${x},0,${z}`);
        blocks.set(`${x},0,${z}`, { name: 'minecraft:stone', properties: {} });
      }
    engine.endOfTick();
    const structure = fakeStructure(blocks);
    const chunks = fakeChunks();
    let time = NOON;
    const drawing = new LightDrawing((id) => id === 'minecraft:stone');
    const source = { light: engine, timeOfDay: () => time };
    const follow = () => drawing.follow({ on: true, source, sky: null, structure });

    const first = follow();
    expect(first.all).toBe(true);
    expect(drawing.relight(GL, chunks, first)).toBe(allChunks(SIZE).length);
    expect(drawing.relight(GL, chunks, first)).toBe(144);
    expect(drawing.current).not.toBeNull();
    expect(follow()).toEqual({ all: false, chunks: [] });

    // The lamp goes on: the chunks whose blocks touch a changed cell, and no others.
    const lamp = { x: 20, y: 1, z: 20 };
    engine.lamps.set(key(lamp), lamp);
    engine.endOfTick();
    const changed = engine.changedSince(engine.version - 1);
    expect(Array.isArray(changed) && changed.length).toBeGreaterThan(100);
    const on = follow();
    const expected = chunksReadingCells(changed as BlockPos[], SIZE);
    expect(on.all).toBe(false);
    expect(on.chunks).toEqual(expected);
    // A level 15 lamp reaches 14 blocks: a handful of the 144 chunks.
    expect(on.chunks.length).toBeLessThanOrEqual(36);
    chunks.uploads = 0;
    expect(drawing.relight(GL, chunks, on)).toBe(expected.length);
    // Only the colours of those chunks' meshes are uploaded again.
    expect(chunks.uploads).toBe(expected.length);
    // The chunk under the lamp is lit by it, from its unlit colours (lighting twice keeps it).
    const near = chunks.mesh('2,0,2').quads[0]?.v1.color[0] as number;
    drawing.relight(GL, chunks, on);
    expect(chunks.mesh('2,0,2').quads[0]?.v1.color[0]).toBe(near);

    // Reading lit cells: the lamp's floor is bright, far away is the sky's (day: full).
    const reader = drawing.current as LightReader;
    expect(reader.brightness(20, 1, 20)).toBeCloseTo(1, 9);
    expect(reader.opaque(20, 0, 20)).toBe(true);
    expect(reader.opaque(20, 1, 20)).toBe(false);

    // Off again: the same chunks.
    engine.lamps.clear();
    engine.endOfTick();
    expect(follow().chunks).toEqual(expected);

    // The clock: the same darkening step lights nothing again; the next step lights all.
    time = NOON + 1000;
    expect(follow()).toEqual({ all: false, chunks: [] });
    time = MIDNIGHT;
    const night = follow();
    expect(night.all).toBe(true);
    drawing.relight(GL, chunks, night);
    const far = chunks.mesh('5,0,5').quads[0]?.v1.color[0] as number;
    expect(far).toBeCloseTo(levelBrightness(4), 9);
    expect(drawing.floorShade).toBeLessThan(0.5);

    // The switch off puts the unlit colours back everywhere; on again lights all.
    const off = drawing.follow({ on: false, source, sky: null, structure });
    expect(off.all).toBe(true);
    expect(drawing.current).toBeNull();
    drawing.relight(GL, chunks, off);
    expect(chunks.mesh('5,0,5').quads[0]?.v1.color).toEqual([1, 1, 1]);
    expect(drawing.floorShade).toBe(1);
    expect(drawing.follow({ on: false, source, sky: null, structure })).toEqual({
      all: false,
      chunks: [],
    });
    expect(follow().all).toBe(true);
    // A new grid is lit whole again.
    follow();
    expect(drawing.follow({ on: true, source, sky: null, structure: fakeStructure() }).all).toBe(
      true,
    );
  });

  it('lights each block mesh as the chunk builder finishes it', () => {
    const engine = new FakeLight();
    const structure = fakeStructure();
    const drawing = new LightDrawing(() => false);
    const finished: Mesh[] = [];
    const builder = {
      finishChunkMesh(mesh: Mesh, _pos: number[]) {
        finished.push(mesh);
      },
    };
    drawing.install(builder);
    const mesh = new Mesh();
    mesh.quads.push(topQuad(0, 0, 0));
    // Nothing to light yet: today's colours.
    builder.finishChunkMesh(mesh, [0, 0, 0]);
    expect(mesh.quads[0]?.v1.color).toEqual([1, 1, 1]);
    drawing.follow({
      on: true,
      source: { light: engine, timeOfDay: () => MIDNIGHT },
      sky: null,
      structure,
    });
    const night = new Mesh();
    night.quads.push(topQuad(0, 0, 0));
    builder.finishChunkMesh(night, [0, 0, 0]);
    expect(finished).toHaveLength(2);
    expect(night.quads[0]?.v1.color[0]).toBeCloseTo(levelBrightness(4), 9);
    expect(drawing.litMeshes).toBe(1);
  });

  it('tells the engine a chosen Sky has no sky light, and gives it back after', () => {
    const told: boolean[] = [];
    const engine = Object.assign(new FakeLight(), {
      setSkylight: (on: boolean) => told.push(on),
    });
    const drawing = new LightDrawing(() => false);
    const source = { light: engine, timeOfDay: () => NOON };
    const structure = fakeStructure();
    const follow = (sky: { ambient: number; fixedTime: boolean; skylight: boolean } | null) =>
      drawing.follow({ on: true, source, sky, structure });
    follow(null);
    expect(told).toEqual([]);
    const nether = { ambient: 0.1, fixedTime: true, skylight: false };
    follow(nether);
    follow(nether);
    expect(told).toEqual([false]);
    follow(null);
    expect(told).toEqual([false, true]);
    follow(null);
    expect(told).toEqual([false, true]);
  });

  it('finds no light source for a grid that is not the store’s area', () => {
    expect(lightSourceFor(fakeStructure().grid)).toBeNull();
  });
});

describe('the Light panel (B1163)', () => {
  it('switches light and night off and on, and reads the light at the feet', async () => {
    let block = 12;
    const light = {
      blockLight: () => block,
      skyLight: () => 15,
    } as unknown as LightEngine;
    const area = {
      source: { light, player: { position: { x: 3.5, y: 1, z: 4.2 } } },
    } as unknown as TryItArea;
    let changed = 0;
    render(<LightPanel area={area} onChanged={() => (changed += 1)} />);
    const line = screen.getByTestId('tryit-light-here');
    expect(line.textContent).toBe('Light here: 12 from blocks, 15 from the sky');
    expect(lightHereText({ block: 0, sky: 4 })).toBe('Light here: 0 from blocks, 4 from the sky');
    const box = screen.getByTestId('tryit-light') as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(useTryItStore.getState().light).toBe(false);
    expect(changed).toBe(1);
    block = 7;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    expect(line.dataset.block).toBe('7');
  });
});
