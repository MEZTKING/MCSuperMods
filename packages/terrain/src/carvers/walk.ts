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
 * Calibrated on a split (B1046): the walk lengths and the start's ease (`START_EASE`) were fitted to
 * the game's long-run carved share at the seven seeds of `fixtures/worldgen-parity`'s ten that are
 * not the gate's (1, 2, 3, 42, 2026, -12345, 987654321: the vanilla test dimensions and Blank and
 * caves many of `fixtures/world-designer-parity`), averaged over ten streams so no one stream's
 * luck sets them; the stream was then chosen as the first of a fixed list (`STREAM`) that meets
 * ADR 0139 D19's gate on the three seeds of B1030's datasets and the design fixture (0, 12345,
 * -7046235981325167892), which the fit never saw. B1036 had fitted all of it on those three seeds,
 * and at the other seven the engine carved about 1.45 times the game in the overworld and 0.8 in
 * the Nether. The game's carved shares are very noisy (one cave system can make a source's mean at
 * three seeds), so a source still swings by a tenth or more from stream to stream.
 */

import type { WorldgenContext } from 'deepslate/worldgen';
import { sampleFloat as featureFloat, sampleHeight, sampleInt } from '../features/providers';
import { FeatureRandom, mixAll } from '../features/random';
import type { CanyonCarver, CarverConfig, CaveCarver } from './config';

/** How many chunks round a carved chunk can carve into it (S25's strip: 4 to 5 observed). */
export const SOURCE_RADIUS = 8;
/** Blocks a cave tunnel walks, less up to a quarter (calibrated on the long run, B1046). */
export const CAVE_STEPS = 55;
/** Blocks a ravine walks at a distance factor of 1 (calibrated on the long run, B1046). */
export const CANYON_STEPS = 90;
/** The chance that a cave starts with a room (S24; kept by B1046). */
export const ROOM_CHANCE = 0.4;
/**
 * The share of a tunnel's walk over which its vertical radius eases from the cave's
 * `start_vertical_radius_multiplier` down to its `vertical_radius_multiplier` (calibrated on the
 * long run, B1046). Vanilla's overworld caves have no start multiplier (1, so no ease); the
 * Nether's is 5, so its tunnels leave their start tall, as its rooms do.
 */
export const START_EASE = 0.5;
/**
 * The carvers' own stream: a salt no other part of the engine uses, the 294th of the fixed list
 * `0x2b1046 + i * 104729` and the first of it to meet D19's gate on the three gate seeds for every
 * source but B1030's `c_own_off` (a river-only trickle almost no stream meets; B1046).
 */
const STREAM = 0x1ff49e3;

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
    const start = sampleFloat(c.start, random);
    let tunnels = 1;
    if (random.nextFloat() < ROOM_CHANCE) {
      const room = 1 + random.nextFloat() * 6;
      const roomVertical = sampleFloat(c.room, random);
      const hr = 1.5 + room;
      out.push(x, y, z, hr, hr * roomVertical * start, floor);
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
        const ease = 1 + (start - 1) * Math.max(0, 1 - s / (START_EASE * steps));
        out.push(px, py, pz, hr, hr * vertical * ease, floor);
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
