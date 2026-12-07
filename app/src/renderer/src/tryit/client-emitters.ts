/**
 * Try it's emitters (ADR 0142 D8; B1011): every tick, the mobs' `msm:particles` and the held
 * item's `msm:held_particles` spawn particles into the particle field through the simulation's
 * `EmitterRunner`, capped by the target's `client.emitters.maxPerTick` over all of them, as the
 * game does. A mob's emitters start at its feet, or at the top of its hitbox when they follow a
 * bone (Try it does not pose bones); `when` reads the mob's walking (angry, in water and burning
 * are not simulated, so those emitters stay quiet). A held item's start at the player's right
 * hand. A thrown item's trail is not drawn: Try it has no thrown items in flight.
 *
 * @packageDocumentation
 */

import {
  EmitterRunner,
  type EmitterSource,
  type EntityCatalogue,
  type EntitySnapshot,
  heldParticlesShowIn,
  type ItemClientLook,
  readItemClientLooks,
  type SimFiles,
} from '@msm/sim';
import type { ParticleSink } from './render/particles';

/** The cap without a target's facts (B1000: both targets). */
export const DEFAULT_EMITTER_CAP = 250;

/** What a tick of {@link TryItEmitters} read. */
export interface EmitterInputs {
  readonly entities: readonly EntitySnapshot[];
  readonly catalogue: EntityCatalogue;
  /** The item in the player's hand, if any. */
  readonly heldItem: string | undefined;
  /** The player's eye and yaw (degrees). */
  readonly eye: { x: number; y: number; z: number };
  readonly yaw: number;
}

/** The emitters of the test area; see the module comment. */
export class TryItEmitters {
  private runner: EmitterRunner;
  private items: Map<string, ItemClientLook>;
  /** Particles spawned and left out over the last tick. */
  lastSpawned = 0;
  lastDropped = 0;

  constructor(files: SimFiles, maxPerTick: number | undefined) {
    this.runner = new EmitterRunner({ maxPerTick: maxPerTick ?? DEFAULT_EMITTER_CAP });
    this.items = readItemClientLooks(files);
  }

  /** New files or target after an edit. */
  setFiles(files: SimFiles, maxPerTick: number | undefined): void {
    this.items = readItemClientLooks(files);
    this.runner = new EmitterRunner({ maxPerTick: maxPerTick ?? DEFAULT_EMITTER_CAP });
  }

  /** The emitter sources of one tick. */
  sources(inputs: EmitterInputs): EmitterSource[] {
    const out: EmitterSource[] = [];
    for (const entity of inputs.entities) {
      const kind = inputs.catalogue.get(entity.type);
      const look = kind?.client;
      if (kind === undefined || look === undefined || look.emitters.length === 0) continue;
      const lift = look.emitterBone === undefined ? 0 : kind.height;
      out.push({
        key: `mob-${entity.id}`,
        emitters: look.emitters,
        anchor: { x: entity.position.x, y: entity.position.y + lift, z: entity.position.z },
        state: { moving: entity.walking === true },
      });
    }
    const item = inputs.heldItem === undefined ? undefined : this.items.get(inputs.heldItem);
    const held = item?.held;
    if (item !== undefined && held !== undefined && heldParticlesShowIn(item, 'main')) {
      const yaw = (inputs.yaw * Math.PI) / 180;
      // The right hand: a little in front, to the right and below the eye.
      const right = { x: -Math.cos(yaw), z: -Math.sin(yaw) };
      const forward = { x: -Math.sin(yaw), z: Math.cos(yaw) };
      out.push({
        key: 'player-main-hand',
        emitters: held.emitters,
        anchor: {
          x: inputs.eye.x + forward.x * 0.5 + right.x * 0.35,
          y: inputs.eye.y - 0.45,
          z: inputs.eye.z + forward.z * 0.5 + right.z * 0.35,
        },
      });
    }
    return out;
  }

  /** One tick: spawns into `sink`. */
  tick(inputs: EmitterInputs, sink: ParticleSink): void {
    const sources = this.sources(inputs);
    if (sources.length === 0) {
      this.lastSpawned = 0;
      this.lastDropped = 0;
      return;
    }
    const result = this.runner.tick(sources);
    for (const particle of result.spawned) {
      sink(particle.particle, {
        x: particle.x,
        y: particle.y,
        z: particle.z,
        xd: particle.xd,
        yd: particle.yd,
        zd: particle.zd,
      });
    }
    this.lastSpawned = result.spawned.length;
    this.lastDropped = result.dropped;
  }
}
