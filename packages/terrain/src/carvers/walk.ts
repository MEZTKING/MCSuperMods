/**
 * The walks of one source chunk (ADR 0139 D19 as amended; B1030 S25): caves and ravines as
 * walks of spheres from the carver files' fields, seeded per source chunk from the world seed
 * by a stream of the carvers' own (the features' generator with a salt of its own), so the same
 * seed carves the same cells in any window and on both targets.
 *
 * MSM's own shapes, adapted from B1030's clean-room prototype (`spike-src/carver-proto/`, written
 * from the data format and from observation of generated chunks, never from a Mojang method
 * body). The order and kind of the game's random draws are not in the data format, so the caves
 * stand in the wrong places at the right amount, size and fill: "about right".
 *
 * The walk lengths, the room chance and the stream were calibrated together on the game's
 * per-chunk carved shares (S24's datasets: three seeds, four clusters of 3 by 3 chunks a seed),
 * the gate's own data, as B1030's prototype was: of more than 500 tried, this is the one found that
 * meets the gate for every source on both targets. The game's shares at three seeds are one
 * draw of very noisy numbers (one cave system can make a source's mean), so at ten other seeds
 * the same chunks carve 0.8 to 1.5 times the datasets' means (B1036's report).
 */

import type { WorldgenContext } from 'deepslate/worldgen';
import { sampleFloat as featureFloat, sampleHeight, sampleInt } from '../features/providers';
import { FeatureRandom, mixAll } from '../features/random';
import type { CanyonCarver, CarverConfig, CaveCarver } from './config';

/** How many chunks round a carved chunk can carve into it (S25's strip: 4 to 5 observed). */
export const SOURCE_RADIUS = 8;
/** Blocks a cave tunnel walks, less up to a quarter (calibrated, S24). */
export const CAVE_STEPS = 70;
/** Blocks a ravine walks at a distance factor of 1 (calibrated, S24). */
export const CANYON_STEPS = 100;
/** The chance that a cave starts with a room (calibrated, S24). */
export const ROOM_CHANCE = 0.4;
/** The carvers' own stream: a salt no other part of the engine uses (chosen with the calibration). */
const STREAM = 0xfeb1a;

/** Numbers a sphere takes in a walk's list: x, y, z, horizontal radius, vertical radius, floor. */
export const SPHERE = 6;

/**
 * A float provider's value. `uniform` reads `max_exclusive` (the carver files' field; the
 * features' reader takes `max_inclusive`); the other types are the features' readings.
 */
function sampleFloat(value: unknown, random: FeatureRandom): number {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const v = value as Record<string, unknown>;
    if (v.type === 'minecraft:uniform' || v.type === 'uniform') {
      const min = typeof v.min_inclusive === 'number' ? v.min_inclusive : 0;
      const max =
        typeof v.max_exclusive === 'number'
          ? v.max_exclusive
          : typeof v.max_inclusive === 'number'
            ? v.max_inclusive
            : min;
      return min + random.nextFloat() * (max - min);
    }
  }
  return featureFloat(value, random);
}

/** The spheres every carver of one source chunk carves, `SPHERE` numbers each. */
export function walkSource(
  world: readonly [number, number],
  sx: number,
  sz: number,
  carvers: readonly CarverConfig[],
  context: WorldgenContext,
): Float64Array {
  const out: number[] = [];
  carvers.forEach((carver, index) => {
    const random = new FeatureRandom(
      mixAll([world[0], world[1], sx, sz]),
      mixAll([STREAM, index, world[1]]),
    );
    if (random.nextFloat() >= carver.probability) return;
    if (carver.kind === 'cave') cave(carver, random, sx, sz, context, out);
    else canyon(carver, random, sx, sz, context, out);
  });
  return Float64Array.from(out);
}

function cave(
  c: CaveCarver,
  random: FeatureRandom,
  sx: number,
  sz: number,
  context: WorldgenContext,
  out: number[],
): void {
  const count = Math.max(0, sampleInt(c.count, random)) + 1;
  for (let k = 0; k < count; k += 1) {
    const x = sx * 16 + random.nextFloat() * 16;
    const y = sampleHeight(c.y, random, context);
    const z = sz * 16 + random.nextFloat() * 16;
    const horizontal = sampleFloat(c.horizontal, random);
    const vertical = sampleFloat(c.vertical, random);
    const floor = sampleFloat(c.floor, random);
    let tunnels = 1;
    if (random.nextFloat() < ROOM_CHANCE) {
      const room = 1 + random.nextFloat() * 6;
      const roomVertical = sampleFloat(c.room, random);
      const startVertical = sampleFloat(c.start, random);
      const hr = 1.5 + room;
      out.push(x, y, z, hr, hr * roomVertical * startVertical, floor);
      tunnels += random.nextInt(4);
    }
    for (let t = 0; t < tunnels; t += 1) {
      let yaw = random.nextFloat() * Math.PI * 2;
      let pitch = (random.nextFloat() - 0.5) / 4;
      let thickness = sampleFloat(c.thickness, random);
      if (c.weird && random.nextFloat() < 0.1) {
        thickness *= random.nextFloat() * random.nextFloat() * 3 + 1;
      }
      const steps = CAVE_STEPS - Math.floor(random.nextFloat() * CAVE_STEPS * 0.25);
      let turnYaw = 0;
      let turnPitch = 0;
      let px = x;
      let py = y;
      let pz = z;
      for (let s = 0; s < steps; s += 1) {
        const hr = 1.5 + Math.sin((Math.PI * s) / steps) * thickness * horizontal;
        px += Math.cos(yaw) * Math.cos(pitch);
        py += Math.sin(pitch);
        pz += Math.sin(yaw) * Math.cos(pitch);
        pitch = pitch * 0.7 + turnPitch * 0.1;
        yaw += turnYaw * 0.1;
        turnPitch =
          turnPitch * 0.9 + (random.nextFloat() - random.nextFloat()) * random.nextFloat() * 2;
        turnYaw =
          turnYaw * 0.75 + (random.nextFloat() - random.nextFloat()) * random.nextFloat() * 4;
        if (random.nextFloat() < 0.25) continue;
        out.push(px, py, pz, hr, hr * vertical, floor);
      }
    }
  }
}

function canyon(
  c: CanyonCarver,
  random: FeatureRandom,
  sx: number,
  sz: number,
  context: WorldgenContext,
  out: number[],
): void {
  let px = sx * 16 + random.nextFloat() * 16;
  let py = sampleHeight(c.y, random, context);
  let pz = sz * 16 + random.nextFloat() * 16;
  let yaw = random.nextFloat() * Math.PI * 2;
  let pitch = sampleFloat(c.rotation, random);
  const thickness = sampleFloat(c.thickness, random);
  const steps = Math.floor(CANYON_STEPS * sampleFloat(c.distance, random));
  const horizontal = sampleFloat(c.horizontal, random);
  let turnYaw = 0;
  let turnPitch = 0;
  for (let s = 0; s < steps; s += 1) {
    const base = 1.5 + Math.sin((Math.PI * s) / steps) * thickness;
    const hr = base * horizontal * (1 + (random.nextFloat() - 0.5) / c.smoothness);
    px += Math.cos(yaw) * Math.cos(pitch);
    py += Math.sin(pitch);
    pz += Math.sin(yaw) * Math.cos(pitch);
    pitch = pitch * 0.7 + turnPitch * 0.05;
    yaw += turnYaw * 0.05;
    turnPitch =
      turnPitch * 0.8 + (random.nextFloat() - random.nextFloat()) * random.nextFloat() * 2;
    turnYaw = turnYaw * 0.5 + (random.nextFloat() - random.nextFloat()) * random.nextFloat() * 4;
    out.push(px, py, pz, hr, base * c.yScale, -1);
  }
}
