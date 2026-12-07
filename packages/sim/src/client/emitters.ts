/**
 * Particle emitters of the client batch (ADR 0142 D8): the `Emitter` shape of `msm:particles` on
 * mobs, `msm:held_particles` on items and a throwable's `trail`, read from the lowered
 * definitions, and {@link EmitterRunner}, which spawns their particles a tick as the runtime's
 * client does: `rate` particles a tick (a fraction is carried to the next tick, so 0.05 is one a
 * second), from the anchor plus `offset`, anywhere in the box `spread` around it, starting with
 * `motion`, and never more than the target's `ClientFacts.emitters.maxPerTick` (250) together in
 * one tick; the rest of that tick's particles are dropped and counted.
 *
 * Shared by the Studios' previews (the mob, item and throw path views) and Try it's area, so both
 * show the same counts. Pure and deterministic: the random place in `spread` comes from a seeded
 * source.
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import { mixSeed, SimRandom } from '../entities/wander.js';
import type { Vec3 } from '../types.js';

/** When an emitter on a mob spawns (the format's `EmitterWhen`). */
export type EmitterWhen = 'always' | 'moving' | 'still' | 'angry' | 'in_water' | 'burning';

/** Every `when` in the format's order. */
export const EMITTER_WHENS: readonly EmitterWhen[] = Object.freeze([
  'always',
  'moving',
  'still',
  'angry',
  'in_water',
  'burning',
]);

/** The format's lowest and highest `rate` (particles a tick). */
export const EMITTER_RATE_MIN = 0.05;
export const EMITTER_RATE_MAX = 20;

/** One emitter with its defaults resolved (ADR 0142 D8). */
export interface EmitterSpec {
  /** The particle: a type id, or a vanilla options object (`{ type, ... }`). */
  readonly particle: string | JsonObject;
  /** The particle type id (`particle` itself, or its options' `type`). */
  readonly particleType: string;
  /** Particles a tick, clamped to 0.05..20. */
  readonly rate: number;
  readonly offset: Vec3;
  readonly spread: Vec3;
  readonly motion: Vec3;
  /** When it spawns on a mob; items and thrown items ignore it. */
  readonly when: EmitterWhen;
}

const ZERO: Vec3 = Object.freeze({ x: 0, y: 0, z: 0 });

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `[x, y, z]` as a vector; anything else is zero. */
export function readVec3(value: Json | undefined): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) return ZERO;
  const [x, y, z] = value.map((part) =>
    typeof part === 'number' && Number.isFinite(part) ? part : 0,
  );
  return Object.freeze({ x: x ?? 0, y: y ?? 0, z: z ?? 0 });
}

/** One emitter of a definition, or `undefined` when it names no particle. */
export function readEmitter(value: Json | undefined): EmitterSpec | undefined {
  if (!isRecord(value)) return undefined;
  const particle = value.particle;
  let particleType: string | undefined;
  if (typeof particle === 'string' && particle !== '') particleType = particle;
  else if (isRecord(particle) && typeof particle.type === 'string' && particle.type !== '') {
    particleType = particle.type;
  }
  if (particleType === undefined) return undefined;
  const raw = typeof value.rate === 'number' && Number.isFinite(value.rate) ? value.rate : 1;
  const when =
    typeof value.when === 'string' && (EMITTER_WHENS as readonly string[]).includes(value.when)
      ? (value.when as EmitterWhen)
      : 'always';
  return Object.freeze({
    particle: particle as string | JsonObject,
    particleType,
    rate: Math.min(EMITTER_RATE_MAX, Math.max(EMITTER_RATE_MIN, raw)),
    offset: readVec3(value.offset),
    spread: readVec3(value.spread),
    motion: readVec3(value.motion),
    when,
  });
}

/** Every readable emitter of a list. */
export function readEmitters(value: Json | undefined): EmitterSpec[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const emitter = readEmitter(entry);
    return emitter === undefined ? [] : [emitter];
  });
}

/** What a mob is doing, for `when` (absent fields are false). */
export interface EmitterSourceState {
  readonly moving?: boolean;
  readonly angry?: boolean;
  readonly inWater?: boolean;
  readonly burning?: boolean;
}

/** Whether an emitter with `when` spawns for a mob in `state`. */
export function emitterRuns(when: EmitterWhen, state: EmitterSourceState): boolean {
  switch (when) {
    case 'always':
      return true;
    case 'moving':
      return state.moving === true;
    case 'still':
      return state.moving !== true;
    case 'angry':
      return state.angry === true;
    case 'in_water':
      return state.inWater === true;
    case 'burning':
      return state.burning === true;
  }
}

/** Something that emits: a mob, a held item or a thrown item, at an anchor this tick. */
export interface EmitterSource {
  /** Stays the same while the thing exists (its fractions are carried by it). */
  readonly key: string;
  readonly emitters: readonly EmitterSpec[];
  /** Where the emitters' offsets start, in blocks. */
  readonly anchor: Vec3;
  /** A mob's state for `when`; absent (items, thrown items): every emitter runs. */
  readonly state?: EmitterSourceState;
}

/** One particle an emitter spawned. */
export interface EmittedParticle {
  readonly particle: string | JsonObject;
  readonly particleType: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly xd: number;
  readonly yd: number;
  readonly zd: number;
  /** The source's key. */
  readonly source: string;
}

/** What one tick of {@link EmitterRunner} spawned. */
export interface EmitterTick {
  readonly spawned: readonly EmittedParticle[];
  /** Particles past the cap this tick, not spawned. */
  readonly dropped: number;
}

/** Options of {@link EmitterRunner}. */
export interface EmitterRunnerOptions {
  /** The cap over every source a tick: the target's `client.emitters.maxPerTick`. */
  readonly maxPerTick: number;
  /** The seed of the places inside `spread`. Default 1. */
  readonly seed?: number;
}

/** Spawns emitters' particles a tick; see the module comment. */
export class EmitterRunner {
  private readonly maxPerTick: number;
  private readonly seed: number;
  private random: SimRandom;
  private readonly carried = new Map<string, number>();
  private droppedTotal = 0;
  private spawnedTotal = 0;

  constructor(options: EmitterRunnerOptions) {
    this.maxPerTick = Math.max(0, Math.floor(options.maxPerTick));
    this.seed = options.seed ?? 1;
    this.random = new SimRandom(mixSeed(this.seed, 0x0e01));
  }

  /** Particles spawned and dropped since the start (or the last {@link reset}). */
  get totals(): { spawned: number; dropped: number } {
    return { spawned: this.spawnedTotal, dropped: this.droppedTotal };
  }

  /** Forgets every carried fraction and the totals; the places start again from the seed. */
  reset(): void {
    this.carried.clear();
    this.droppedTotal = 0;
    this.spawnedTotal = 0;
    this.random = new SimRandom(mixSeed(this.seed, 0x0e01));
  }

  /** One tick over `sources`, in their order; a source not given this tick loses its fractions. */
  tick(sources: readonly EmitterSource[]): EmitterTick {
    const spawned: EmittedParticle[] = [];
    let dropped = 0;
    const seen = new Set<string>();
    for (const source of sources) {
      source.emitters.forEach((emitter, index) => {
        const key = `${source.key}#${index}`;
        seen.add(key);
        if (source.state !== undefined && !emitterRuns(emitter.when, source.state)) {
          this.carried.delete(key);
          return;
        }
        const total = (this.carried.get(key) ?? 0) + emitter.rate;
        const count = Math.floor(total + 1e-9);
        this.carried.set(key, total - count);
        for (let i = 0; i < count; i += 1) {
          if (spawned.length >= this.maxPerTick) {
            dropped += 1;
            continue;
          }
          spawned.push(this.spawn(source, emitter));
        }
      });
    }
    for (const key of [...this.carried.keys()]) if (!seen.has(key)) this.carried.delete(key);
    this.spawnedTotal += spawned.length;
    this.droppedTotal += dropped;
    return { spawned, dropped };
  }

  private spawn(source: EmitterSource, emitter: EmitterSpec): EmittedParticle {
    const jitter = (size: number): number => (size === 0 ? 0 : (this.random.next() - 0.5) * size);
    return {
      particle: emitter.particle,
      particleType: emitter.particleType,
      x: source.anchor.x + emitter.offset.x + jitter(emitter.spread.x),
      y: source.anchor.y + emitter.offset.y + jitter(emitter.spread.y),
      z: source.anchor.z + emitter.offset.z + jitter(emitter.spread.z),
      xd: emitter.motion.x,
      yd: emitter.motion.y,
      zd: emitter.motion.z,
      source: source.key,
    };
  }
}

/** Particles a second of a list of emitters at full run (rates times 20 ticks). */
export function particlesPerSecond(emitters: readonly EmitterSpec[]): number {
  return emitters.reduce((sum, emitter) => sum + emitter.rate * 20, 0);
}
