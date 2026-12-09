/**
 * A project mob's own sounds in Try it (ADR 0147 D8; B1164): `sounds.ambient` now and then,
 * `sounds.hurt` and `sounds.death` when it is hurt or dies (B1167's effects call
 * {@link MobSounds.hurt} and {@link MobSounds.death}).
 *
 * The ambient timer is about right: each tick a mob's chance grows by one in a thousand, and once
 * it plays the chance starts again {@link DEFAULT_AMBIENT_INTERVAL} ticks (or the definition's
 * `ambient_interval_ticks`) below zero, so a mob speaks about every four to five seconds. A mob
 * without its own sounds is silent here (the game's defaults for its base are not known to Try it).
 * Seeded: the same area plays the same sounds.
 *
 * {@link MobSteps} counts each mob's walk for the sculk sensors (ADR 0138 D21 as amended, the
 * B1184 probe's R49; plan brief B1089): a mob that walks on sends a step every `mob` blocks of the
 * target's `vibrations.stepCadence`, to the host's sink (which sends `step` at its feet to the
 * redstone engine). The paths differ between runs in the game, so when a step falls is about
 * right (RL19); a mob's hurt and death are `entities/life.ts`'s.
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import { readJsonFile } from '../blocks/catalogue.js';
import type { EntitySnapshot, SimEffect, SimFiles } from '../types.js';

/** Ticks between a mob's ambient sounds without `ambient_interval_ticks` (vanilla's default). */
export const DEFAULT_AMBIENT_INTERVAL = 80;
/** The chance's scale: a mob plays when a roll below this falls under its count. */
const AMBIENT_ROLL = 1000;

/** A mob's own sounds. */
export interface MobSoundFacts {
  readonly ambient?: string;
  readonly hurt?: string;
  readonly death?: string;
  readonly step?: string;
  readonly ambientInterval: number;
}

const ENTITY_PATH = /^msm\/([a-z0-9_.-]+)\/entity\/(.+)\.json$/;

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const nonEmpty = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/** The project's mobs' own sounds, by entity type, from the lowered definitions. */
export function mobSoundsFromFiles(files: SimFiles): Map<string, MobSoundFacts> {
  const out = new Map<string, MobSoundFacts>();
  for (const path of files.keys()) {
    const match = ENTITY_PATH.exec(path);
    if (match === null) continue;
    const definition = readJsonFile(files, path);
    if (!isRecord(definition) || !isRecord(definition.sounds)) continue;
    const sounds = definition.sounds;
    const interval = sounds.ambient_interval_ticks;
    const facts: MobSoundFacts = {
      ambientInterval:
        typeof interval === 'number' && interval >= 1 ? interval : DEFAULT_AMBIENT_INTERVAL,
    };
    const named: Record<string, string> = {};
    for (const key of ['ambient', 'hurt', 'death', 'step'] as const) {
      const id = nonEmpty(sounds[key]);
      if (id !== undefined) named[key] = id;
    }
    out.set(`${match[1]}:${match[2]}`, { ...facts, ...named });
  }
  return out;
}

/** A seeded number in [0, 1) (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The mobs' own sounds of one area; see the module comment. */
export class MobSounds {
  private files: SimFiles;
  private sounds: Map<string, MobSoundFacts>;
  private readonly random: () => number;
  /** Each mob's ambient count, by entity id. */
  private readonly counts = new Map<number, number>();

  constructor(options: { files: SimFiles; seed?: number }) {
    this.files = options.files;
    this.sounds = mobSoundsFromFiles(options.files);
    this.random = seeded((options.seed ?? 1) ^ 0x50de);
  }

  /** New lowered files. */
  setFiles(files: SimFiles): void {
    if (files === this.files) return;
    this.files = files;
    this.sounds = mobSoundsFromFiles(files);
  }

  /** A mob type's own sounds, or `undefined`. */
  of(type: string): MobSoundFacts | undefined {
    return this.sounds.get(type);
  }

  /** One tick of the mobs after they moved: the ambient sounds that play. */
  tick(entities: readonly EntitySnapshot[]): SimEffect[] {
    const out: SimEffect[] = [];
    const seen = new Set<number>();
    for (const entity of entities) {
      seen.add(entity.id);
      const own = this.sounds.get(entity.type);
      if (own?.ambient === undefined) continue;
      const count = this.counts.get(entity.id) ?? 0;
      if (Math.floor(this.random() * AMBIENT_ROLL) < count) {
        this.counts.set(entity.id, -own.ambientInterval);
        out.push(this.effect(entity, own.ambient, '/sounds/ambient'));
      } else {
        this.counts.set(entity.id, count + 1);
      }
    }
    for (const id of [...this.counts.keys()]) if (!seen.has(id)) this.counts.delete(id);
    return out;
  }

  /** A mob's hurt sound, or `null` when it has none. */
  hurt(entity: EntitySnapshot): SimEffect | null {
    const id = this.sounds.get(entity.type)?.hurt;
    if (id === undefined) return null;
    // Being hurt starts the ambient count again, as a mob that just cried out.
    const interval = this.sounds.get(entity.type)?.ambientInterval ?? DEFAULT_AMBIENT_INTERVAL;
    this.counts.set(entity.id, -interval);
    return this.effect(entity, id, '/sounds/hurt');
  }

  /** A mob's death sound, or `null` when it has none. */
  death(entity: EntitySnapshot): SimEffect | null {
    const id = this.sounds.get(entity.type)?.death;
    this.counts.delete(entity.id);
    return id === undefined ? null : this.effect(entity, id, '/sounds/death');
  }

  /** Forgets every mob's count (a new ground, Clear the area). */
  reset(): void {
    this.counts.clear();
  }

  private effect(entity: EntitySnapshot, id: string, pointer: string): SimEffect {
    return {
      kind: 'sound',
      id,
      position: { x: entity.position.x, y: entity.position.y + 1, z: entity.position.z },
      volume: 1,
      // A mob's voice varies a little, as in the game.
      pitch: (this.random() - this.random()) * 0.2 + 1,
      origin: { elementId: entity.type, pointer },
    };
  }
}

/** Where a mob's steps go (the host sends `step` at its feet to the redstone engine). */
export type MobStepSink = (entity: EntitySnapshot) => void;

/** A vertical move bigger than this in a tick is a fall or a jump, not a walk. */
const WALK_RISE = 0.6;

/** Each mob's walk, counted into steps (see the module comment). */
export class MobSteps {
  private readonly walked = new Map<number, number>();
  private readonly every: number;

  /** `every`: blocks between two steps (the target's `vibrations.stepCadence.mob`). */
  constructor(every: number) {
    this.every = every > 0 ? every : 1;
  }

  /** One tick of the mobs after they moved: each that walked a step on tells `sink`. */
  tick(entities: readonly EntitySnapshot[], sink: MobStepSink): void {
    const seen = new Set<number>();
    for (const entity of entities) {
      seen.add(entity.id);
      const from = entity.previousPosition;
      const to = entity.position;
      if (entity.walking !== true || Math.abs(to.y - from.y) > WALK_RISE) continue;
      const walked = (this.walked.get(entity.id) ?? 0) + Math.hypot(to.x - from.x, to.z - from.z);
      if (walked >= this.every) {
        this.walked.set(entity.id, walked - this.every);
        sink(entity);
      } else this.walked.set(entity.id, walked);
    }
    for (const id of [...this.walked.keys()]) if (!seen.has(id)) this.walked.delete(id);
  }

  /** Forgets every mob's walk (a new ground, Clear the area). */
  reset(): void {
    this.walked.clear();
  }
}
