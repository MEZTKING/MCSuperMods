/**
 * B1180 (ADR 0147 D7, D13, A1, A15): drawn as the game draws it, and quick enough. Particles lit
 * by their cell's light, a fixed time of day drawn at that time, offset plants drawn at their
 * offset with the outline moving only where the facts say, and the mobs' boxes and plates, the
 * practice players and the items gathered into one batched draw.
 */
import type { BlockPos, BlockState, Box, Vec3 } from '@msm/sim';
import { Vector } from 'deepslate/math';
import { Mesh, Quad } from 'deepslate/render';
import { mat4 } from 'gl-matrix';
import { describe, expect, it } from 'vitest';
import {
  type LightReader,
  levelBrightness,
  lightLookAt,
} from '../../../src/renderer/src/tryit/render/light';
import {
  FLOATS_PER_VERTEX,
  ParticleField,
  particleQuads,
  type QuadBatch,
  QuadCollector,
  type QuadRun,
} from '../../../src/renderer/src/tryit/render/particles';
import {
  anyOffsetPlant,
  drawnOffset,
  type OffsetFacts,
  offsetOutline,
  PlantOffsets,
  stateFactsFor,
} from '../../../src/renderer/src/tryit/render/plant-offsets';
import { flushOwnQuads, quadsFor } from '../../../src/renderer/src/tryit/render/players';
import {
  MAX_SKY_DARKENING,
  skyAt,
  skyDarkening,
  skyLightOfType,
} from '../../../src/renderer/src/tryit/render/sky';
import type { TryItGrid } from '../../../src/renderer/src/tryit/render/world-structure';

const NOON = 6000;
const MIDNIGHT = 18000;

describe('particles lit by their cell (B1180)', () => {
  const particle = (emissive: boolean) => ({
    format: 1,
    textures: ['demo:spark_0'],
    lifetime: { min: 10, max: 10 },
    size: 0.1,
    color: 0xffffff,
    emissive,
  });
  const fieldWith = (emissive: boolean): ParticleField =>
    new ParticleField({
      files: new Map([['msm/demo/particle/spark.json', JSON.stringify(particle(emissive))]]),
    });
  /** Light 4 in the cell 2, 3, 4 and full light everywhere else. */
  const reader: LightReader = {
    brightness: (x, y, z) => (x === 2 && y === 3 && z === 4 ? levelBrightness(4) : 1),
    opaque: () => false,
  };

  it('draws a particle as bright as the light of the cell it is in', () => {
    const field = fieldWith(false);
    field.emit('demo:spark', { x: 2.5, y: 3.5, z: 4.5 });
    const [unlit] = particleQuads(field.particles(), 0);
    const [lit] = particleQuads(field.particles(), 0, reader);
    expect(unlit?.rgba[0]).toBeCloseTo(1, 6);
    expect(lit?.rgba[0]).toBeCloseTo(levelBrightness(4), 6);
    expect(lit?.rgba[1]).toBeCloseTo(levelBrightness(4), 6);
    // Alpha is not light.
    expect(lit?.rgba[3]).toBeCloseTo(unlit?.rgba[3] ?? 0, 6);
  });

  it('reads the cell the particle is in between ticks, full light out of the dark cell', () => {
    const field = fieldWith(false);
    field.emit('demo:spark', { x: 5.5, y: 3.5, z: 4.5 });
    const [quad] = particleQuads(field.particles(), 0, reader);
    expect(quad?.rgba[0]).toBeCloseTo(1, 6);
  });

  it('keeps an emissive particle at its full colour, as the game draws it', () => {
    const field = fieldWith(true);
    field.emit('demo:spark', { x: 2.5, y: 3.5, z: 4.5 });
    const [quad] = particleQuads(field.particles(), 0, reader);
    expect(quad?.rgba[0]).toBeCloseTo(1, 6);
  });
});

describe('a fixed time of day drawn at that time (B1180)', () => {
  it('reads where the sun stands from the sun angle, or an older fixed_time', () => {
    expect(
      skyLightOfType({
        has_fixed_time: true,
        attributes: { 'minecraft:visual/sun_angle': 180 },
      }),
    ).toEqual({ ambient: 0, fixedTime: true, fixedAngle: 0.5, skylight: true });
    expect(
      skyLightOfType({ has_fixed_time: true, attributes: { 'visual/sun_angle': 90 } }).fixedAngle,
    ).toBeCloseTo(0.25, 9);
    expect(skyLightOfType({ fixed_time: MIDNIGHT }).fixedAngle).toBeCloseTo(0.5, 9);
    expect(skyLightOfType({ has_fixed_time: true }).fixedAngle).toBe(0);
    expect(skyLightOfType({ attributes: { 'minecraft:visual/sun_angle': 180 } }).fixedTime).toBe(
      false,
    );
  });

  it('draws the sky light and the sky colour at the fixed time, whatever the clock says', () => {
    const night = skyLightOfType({
      has_fixed_time: true,
      attributes: { 'minecraft:visual/sun_angle': 180 },
    });
    const day = skyLightOfType({ has_fixed_time: true });
    // Fixed at midnight: night by the clock's noon.
    expect(lightLookAt(NOON, night).darken).toBe(MAX_SKY_DARKENING);
    expect(skyDarkening(NOON, night)).toBe(MAX_SKY_DARKENING);
    expect(skyAt([0.5, 0.6, 0.7], NOON, night)).toEqual(skyAt([0.5, 0.6, 0.7], MIDNIGHT));
    // Fixed at noon: day by the clock's midnight.
    expect(lightLookAt(MIDNIGHT, day).darken).toBe(0);
    expect(skyAt([0.5, 0.6, 0.7], MIDNIGHT, day)).toEqual(skyAt([0.5, 0.6, 0.7], NOON));
    // A moving clock is unchanged.
    expect(lightLookAt(MIDNIGHT, null).darken).toBe(MAX_SKY_DARKENING);
    expect(skyAt([0.5, 0.6, 0.7], MIDNIGHT, null)).toEqual(skyAt([0.5, 0.6, 0.7], MIDNIGHT));
  });
});

describe('offset plants drawn at their offset (B1180)', () => {
  const POPPY: BlockState = { name: 'minecraft:poppy', properties: {} };
  const BAMBOO: BlockState = { name: 'minecraft:bamboo', properties: {} };
  const STONE: BlockState = { name: 'minecraft:stone', properties: {} };
  const POPPY_OUTLINE: Box = [0.3125, 0, 0.3125, 0.6875, 0.375, 0.6875];
  const BAMBOO_OUTLINE: Box = [0.40625, 0, 0.40625, 0.59375, 1, 0.59375];
  const MOVE: Vec3 = { x: 0.125, y: 0, z: -0.25 };
  const facts: OffsetFacts = {
    offset: (state: BlockState) => (state.name === 'minecraft:stone' ? { x: 0, y: 0, z: 0 } : MOVE),
    outline: (state: BlockState) =>
      state.name === 'minecraft:poppy'
        ? [POPPY_OUTLINE]
        : state.name === 'minecraft:bamboo'
          ? [BAMBOO_OUTLINE]
          : undefined,
    plantOffset: (id: string) =>
      id === 'minecraft:poppy'
        ? { xz: 0.25 }
        : id === 'minecraft:bamboo'
          ? { xz: 0.25, collision: true, outline: true }
          : undefined,
  };
  const at = (pos: BlockPos) => `${pos.x},${pos.y},${pos.z}`;
  const gridOf = (blocks: Record<string, BlockState>): TryItGrid => ({
    sizeX: 8,
    sizeY: 8,
    sizeZ: 8,
    get: (pos) => blocks[at(pos)] ?? null,
    blocks: () => [],
  });
  const crossMesh = (): Mesh => {
    const mesh = new Mesh();
    mesh.quads.push(
      Quad.fromPoints(
        new Vector(0, 0, 0),
        new Vector(1, 0, 1),
        new Vector(1, 1, 1),
        new Vector(0, 1, 0),
      ),
    );
    return mesh;
  };

  it('moves a plant’s mesh by its offset as the chunk builder finishes it, not a stone’s', () => {
    const grid = gridOf({ '1,1,1': POPPY, '2,1,1': STONE });
    const offsets = new PlantOffsets();
    const builder = {
      finishChunkMesh(mesh: Mesh, pos: number[]) {
        mesh.transform(mat4.fromTranslation(mat4.create(), pos as [number, number, number]));
      },
    };
    offsets.install(builder);
    // No facts yet: drawn in place.
    expect(offsets.follow(grid, null)).toBe(false);
    const before = crossMesh();
    builder.finishChunkMesh(before, [1, 1, 1]);
    expect(before.quads[0]?.v1.pos.x).toBe(1);
    expect(offsets.follow(grid, facts)).toBe(true);
    expect(offsets.follow(grid, facts)).toBe(false);
    const poppy = crossMesh();
    builder.finishChunkMesh(poppy, [1, 1, 1]);
    expect(poppy.quads[0]?.v1.pos.x).toBeCloseTo(1.125, 9);
    expect(poppy.quads[0]?.v1.pos.z).toBeCloseTo(0.75, 9);
    const stone = crossMesh();
    builder.finishChunkMesh(stone, [2, 1, 1]);
    expect(stone.quads[0]?.v1.pos.x).toBe(2);
    expect(offsets.moved).toBe(1);
  });

  it('builds again only for an area holding an offset plant', () => {
    expect(anyOffsetPlant(['minecraft:stone'], facts)).toBe(false);
    expect(anyOffsetPlant(['minecraft:stone', 'minecraft:poppy'], facts)).toBe(true);
    expect(anyOffsetPlant(['minecraft:poppy'], null)).toBe(false);
    expect(drawnOffset(facts, STONE, { x: 0, y: 0, z: 0 })).toBeNull();
    expect(drawnOffset(facts, POPPY, { x: 0, y: 0, z: 0 })).toEqual(MOVE);
  });

  it('moves the outline only where the plant’s facts say its outline moves', () => {
    const grid = gridOf({ '1,1,1': POPPY, '3,1,1': BAMBOO });
    const flower = { pos: { x: 1, y: 1, z: 1 }, boxes: [POPPY_OUTLINE] };
    expect(offsetOutline(flower, grid, facts)).toBe(flower);
    const area: Box = [-2, 0, -2, 4, 1, 4];
    const cane = { pos: { x: 3, y: 1, z: 1 }, boxes: [BAMBOO_OUTLINE, area] };
    const moved = offsetOutline(cane, grid, facts);
    expect(moved?.boxes[0]?.[0]).toBeCloseTo(BAMBOO_OUTLINE[0] + 0.125, 9);
    expect(moved?.boxes[0]?.[5]).toBeCloseTo(BAMBOO_OUTLINE[5] - 0.25, 9);
    // The games' area drawn with it stays where it is.
    expect(moved?.boxes[1]).toBe(area);
    // Without facts, or for another grid, nothing moves.
    expect(offsetOutline(cane, grid, null)).toBe(cane);
    expect(stateFactsFor(grid)).toBeNull();
  });
});

describe('one batched draw for the quads after the mobs (B1180)', () => {
  const fakeBatch = () => {
    const draws: { vertices: number; runs: QuadRun[] }[] = [];
    const white = { name: 'white' } as unknown as WebGLTexture;
    const batch = {
      white,
      dot: {} as WebGLTexture,
      gl: {} as WebGLRenderingContext,
      draw(_clip: ArrayLike<number>, vertices: Float32Array, runs: readonly QuadRun[]) {
        draws.push({
          vertices: vertices.length / FLOATS_PER_VERTEX,
          runs: runs.map((r) => ({ ...r })),
        });
      },
    } as unknown as QuadBatch;
    return { batch, draws, white };
  };

  it('joins runs that draw the same way, draws plates last and uploads once', () => {
    const { batch, draws, white } = fakeBatch();
    const quads = new QuadCollector(batch);
    const plate = {} as WebGLTexture;
    const write = (count: number) => {
      const room = quads.reserve(count);
      return room.offset + count * FLOATS_PER_VERTEX;
    };
    // Mob boxes, a mob's plate, then two practice players' bodies and two plain items.
    quads.add(write(36), white, { cutout: 0.1, depthWrite: true });
    quads.add(write(6), plate, { cutout: 0.004, depthWrite: false, late: true });
    quads.add(write(72), white, { cutout: 0.1, depthWrite: true });
    quads.add(write(6), white, { cutout: 0.1, depthWrite: true });
    quads.add(write(6), white, { cutout: 0.1, depthWrite: true });
    expect(quads.vertexCount).toBe(126);
    expect(quads.runCount).toBe(3);
    expect(quads.flush(mat4.create())).toBe(3);
    expect(draws).toHaveLength(1);
    expect(draws[0]?.vertices).toBe(126);
    expect(draws[0]?.runs.map((run) => [run.first, run.count, run.depthWrite])).toEqual([
      [0, 36, true],
      [42, 84, true],
      [36, 6, false],
    ]);
    // Emptied: the next frame starts again.
    expect(quads.vertexCount).toBe(0);
    expect(quads.flush(mat4.create())).toBe(0);
    expect(draws).toHaveLength(1);
  });

  it('keeps what was written when it grows', () => {
    const { batch } = fakeBatch();
    const quads = new QuadCollector(batch);
    const first = quads.reserve(1);
    first.out[first.offset] = 7;
    quads.add(first.offset + FLOATS_PER_VERTEX, batch.white, { cutout: 0.1, depthWrite: true });
    const big = quads.reserve(10_000);
    expect(big.out[0]).toBe(7);
    expect(big.offset).toBe(FLOATS_PER_VERTEX);
  });

  it('leaves the drawing to the canvas when it gives the pass its collector', () => {
    const { batch, draws } = fakeBatch();
    const quads = new QuadCollector(batch);
    const pass = {
      gl: {} as WebGLRenderingContext,
      projection: mat4.create(),
      view: mat4.create(),
      eye: { x: 0, y: 0, z: 0 },
      partialTick: 0,
      mobs: null,
      quads,
    };
    expect(quadsFor(pass)).toBe(quads);
    quads.add(quads.reserve(6).offset + 6 * FLOATS_PER_VERTEX, batch.white, {
      cutout: 0.1,
      depthWrite: true,
    });
    flushOwnQuads(pass, quads);
    expect(draws).toHaveLength(0);
    quads.flush(mat4.create());
    expect(draws).toHaveLength(1);
  });
});
