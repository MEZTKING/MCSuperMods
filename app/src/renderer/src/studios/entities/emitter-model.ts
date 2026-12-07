/**
 * Pure helpers of particle emitters (ADR 0142 D8; B1011), shared by the Mob Studio's
 * **Particles**, the Item Studio's **Particles in the hand** and **Trail**, and their preview:
 * edits of an emitter list, and the preview's own little world, the simulation's
 * `EmitterRunner` (the same cap as Try it, the target's `client.emitters.maxPerTick`) spawning
 * particles that `particle-sim.ts` moves and fades. No React.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { EmitterRunner, type EmitterSource, type EmitterSpec, readEmitters } from '@msm/sim';
import { type ParticleSpec, resolveSpec, step } from '../blocks-items/particle-sim';

type JsonObject = { [key: string]: Json };

/** The cap without a target's facts (B1000: both targets). */
export const DEFAULT_MAX_PER_TICK = 250;

/** When an emitter on a mob spawns, in words. */
export const WHEN_LABELS: Readonly<Record<string, string>> = Object.freeze({
  always: 'Always',
  moving: 'While it moves',
  still: 'While it stands still',
  angry: 'While it is angry',
  in_water: 'While it is in water',
  burning: 'While it burns',
});

/** The emitters of a list value, as objects. */
export function emitterEntries(list: Json | undefined): JsonObject[] {
  return Array.isArray(list)
    ? list.filter(
        (entry): entry is JsonObject =>
          typeof entry === 'object' && entry !== null && !Array.isArray(entry),
      )
    : [];
}

/** A new emitter: one flame a tick at the anchor. */
export function newEmitter(): JsonObject {
  return { particle: 'minecraft:flame', rate: 0.2 };
}

/** The list after adding an emitter (nothing past `max`). */
export function withEmitterAdded(list: Json | undefined, max: number): JsonObject[] {
  const entries = emitterEntries(list);
  return entries.length >= max ? entries : [...entries, newEmitter()];
}

/** The list after removing emitter `index`. */
export function withEmitterRemoved(list: Json | undefined, index: number): JsonObject[] {
  return emitterEntries(list).filter((_, at) => at !== index);
}

/** The list after setting one field of emitter `index` (`undefined` removes it). */
export function withEmitterField(
  list: Json | undefined,
  index: number,
  key: string,
  value: Json | undefined,
): JsonObject[] {
  return emitterEntries(list).map((entry, at) => {
    if (at !== index) return entry;
    const next = { ...entry };
    if (value === undefined) delete next[key];
    else next[key] = value;
    return next;
  });
}

/** One axis of a `[x, y, z]` field (0 when absent). */
export function axisOf(value: Json | undefined, axis: 0 | 1 | 2): number {
  return Array.isArray(value) && typeof value[axis] === 'number' ? (value[axis] as number) : 0;
}

/** A `[x, y, z]` field after setting one axis; all zeros removes it. */
export function withAxis(
  value: Json | undefined,
  axis: 0 | 1 | 2,
  next: number,
): number[] | undefined {
  const out = [axisOf(value, 0), axisOf(value, 1), axisOf(value, 2)];
  out[axis] = next;
  return out.every((part) => part === 0) ? undefined : out;
}

/** A particle of the preview. */
export interface PreviewParticle {
  x: number;
  y: number;
  z: number;
  xd: number;
  yd: number;
  zd: number;
  age: number;
  life: number;
  spec: ParticleSpec;
}

/** The preview's state after a tick. */
export interface PreviewTick {
  readonly particles: readonly PreviewParticle[];
  readonly spawned: number;
  readonly dropped: number;
}

/**
 * The preview's world: emitters at an anchor (that can move along a path for a thrown item),
 * spawned by the simulation's runner within `maxPerTick`, moved and aged by `particle-sim.ts`.
 * `particleLook` gives a project particle's definition (`msm:particle` data), else vanilla's
 * look is a plain spec.
 */
export class EmitterPreview {
  private readonly runner: EmitterRunner;
  private live: PreviewParticle[] = [];
  private emitters: EmitterSpec[] = [];

  private readonly particleLook: (type: string) => Json | undefined;

  constructor(
    maxPerTick: number,
    particleLook: (type: string) => Json | undefined = () => undefined,
  ) {
    this.particleLook = particleLook;
    this.runner = new EmitterRunner({ maxPerTick, seed: 7 });
  }

  /** Sets the emitter list (`[Emitter]` data); counts carry over. */
  setEmitters(list: Json | undefined): void {
    this.emitters = readEmitters(list);
  }

  /** One tick with the anchor at `anchor`; `copies` sources stand side by side. */
  tick(anchor: { x: number; y: number; z: number }, copies = 1): PreviewTick {
    const sources: EmitterSource[] = Array.from({ length: copies }, (_unused, index) => ({
      key: `preview-${index}`,
      emitters: this.emitters,
      anchor: { x: anchor.x + index, y: anchor.y, z: anchor.z },
    }));
    const result = this.runner.tick(sources);
    const next: PreviewParticle[] = [];
    for (const particle of this.live) {
      const moved = step(particle, particle.spec);
      const age = particle.age + 1;
      if (age < particle.life) next.push({ ...particle, ...moved, age });
    }
    for (const spawned of result.spawned) {
      const spec = resolveSpec(this.particleLook(spawned.particleType));
      next.push({
        x: spawned.x,
        y: spawned.y,
        z: spawned.z,
        xd: spawned.xd,
        yd: spawned.yd,
        zd: spawned.zd,
        age: 0,
        life: Math.max(1, Math.round((spec.lifetimeMin + spec.lifetimeMax) / 2)),
        spec,
      });
    }
    this.live = next;
    return { particles: next, spawned: result.spawned.length, dropped: result.dropped };
  }

  /** Starts again: no particles, no carried fractions. */
  reset(): void {
    this.live = [];
    this.runner.reset();
  }
}

/** The preview's line under the canvas: particles a second, and the cap when it bites. */
export function emitterWords(perSecond: number, dropped: number, maxPerTick: number): string {
  const rate = Math.round(perSecond * 10) / 10;
  const base = `About ${rate} particle${rate === 1 ? '' : 's'} a second.`;
  return dropped > 0
    ? `${base} The game draws at most ${maxPerTick} a tick from every emitter in view; ${dropped} were left out.`
    : base;
}
