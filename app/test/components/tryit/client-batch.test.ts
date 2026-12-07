// @vitest-environment happy-dom
/**
 * Try it's client batch (ADR 0142 D2, D5 to D8; B1011), read as the simulation's state rather
 * than pixels: mobs drawn in their variant's model, texture and size; held items named on the
 * mob's plate; mobs' and held items' emitters spawning into the particle field within the
 * target's cap; a project fluid's own fog over the view with the eye in it; and a block that
 * opens a project screen saying so on the stand-in screen.
 */
import type { CatalogueEntity, EntitySnapshot, SimFiles } from '@msm/sim';
import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TryItEmitters } from '../../../src/renderer/src/tryit/client-emitters';
import { fluidLooks, viewFog } from '../../../src/renderer/src/tryit/fluids/fluid-pass';
import { ownScreenWords } from '../../../src/renderer/src/tryit/MockScreen';
import {
  MOB_PLATE_LABEL,
  mobPlateLabel,
  variantEntity,
} from '../../../src/renderer/src/tryit/render/mobs';
import { TryItArea } from '../../../src/renderer/src/tryit/session-source';
import { NS, TARGET } from './tryit-fixture';

afterEach(cleanup);

const ARCHER = {
  format: 1,
  category: 'monster',
  size: { width: 0.6, height: 1.8 },
  components: {
    'msm:animated_model': {
      model: `${NS}:entity/archer`,
      texture: `${NS}:entity/archer`,
      hands: { right: 'right_arm' },
    },
    'msm:held_items': { main_hand: { id: 'minecraft:bow' } },
    'msm:particles': { emitters: [{ particle: 'minecraft:flame', rate: 1 }] },
    'msm:variants': {
      variants: [
        { id: 'big', texture: `${NS}:entity/archer_big`, geometry: `${NS}:entity/big`, scale: 2 },
      ],
    },
  },
};

function files(): SimFiles {
  const entries: Record<string, unknown> = {
    [`msm/${NS}/entity/archer.json`]: ARCHER,
    [`msm/${NS}/item/wand.json`]: {
      format: 1,
      components: {
        'msm:held_particles': { emitters: [{ particle: 'minecraft:end_rod', rate: 2 }] },
      },
    },
    [`msm/${NS}/fluid/goo.json`]: { format: 1, fog: { colour: 0x204010, start: 0, end: 12 } },
  };
  return new Map(Object.entries(entries).map(([path, value]) => [path, JSON.stringify(value)]));
}

const spawnArcher = (area: TryItArea) => {
  area.act({
    type: 'use',
    pos: { x: 24, y: -1, z: 20 },
    face: 'up',
    hit: { x: 0.5, y: 1, z: 0.5 },
    item: `${NS}:archer_spawn_egg`,
  });
  const mob = area.source.entities.snapshots()[0];
  if (mob === undefined) throw new Error('no mob');
  return mob;
};

describe('mobs in Try it', () => {
  it('draws a mob in its variant and names what it holds', () => {
    const area = new TryItArea({ files: files(), target: TARGET, seed: 2 });
    const mob = spawnArcher(area);
    expect(mob.variant).toBe('big');
    expect(mob.held).toEqual({ main: 'minecraft:bow' });
    const kind = area.source.mobs.get(mob.type) as CatalogueEntity;
    const drawn = variantEntity(kind, mob.variant);
    expect(drawn?.model).toMatchObject({
      model: `${NS}:entity/big`,
      texture: `${NS}:entity/archer_big`,
      scale: 2,
    });
    expect(variantEntity(kind, undefined)).toBe(kind);
    expect(mobPlateLabel(mob.held)).toBe(`${MOB_PLATE_LABEL}; holds minecraft:bow`);
    expect(mobPlateLabel(undefined)).toBe(MOB_PLATE_LABEL);
    area.dispose();
  });

  it('spawns a mob’s and the held item’s particles into the field each tick', () => {
    const area = new TryItArea({ files: files(), target: TARGET, seed: 2 });
    spawnArcher(area);
    const before = area.particles.size;
    for (let i = 0; i < 20; i += 1) area.clock.step();
    expect(area.emitters.lastDropped).toBe(0);
    expect(area.particles.size).toBeGreaterThan(before);
    area.dispose();
  });

  it('caps every emitter in view at the target’s maxPerTick', () => {
    const emitters = new TryItEmitters(files(), 5);
    const area = new TryItArea({ files: files(), target: TARGET, seed: 2 });
    const snapshots = Array.from({ length: 20 }, (_, id) => spawnArcherShape(id));
    const spawned: unknown[] = [];
    // Twenty archers at one a tick each and the wand at two a tick: 22 wanted, 5 allowed.
    emitters.tick(
      {
        entities: snapshots,
        catalogue: area.source.mobs,
        heldItem: `${NS}:wand`,
        eye: { x: 0, y: 1.6, z: 0 },
        yaw: 0,
      },
      (particle) => spawned.push(particle),
    );
    expect(spawned).toHaveLength(5);
    expect(emitters.lastDropped).toBe(17);
    area.dispose();
  });
});

/** A snapshot of an archer standing at `id`, 0. */
function spawnArcherShape(id: number) {
  return {
    id,
    type: `${NS}:archer`,
    position: { x: id, y: 0, z: 0 },
    previousPosition: { x: id, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    health: 20,
    maxHealth: 20,
  } as unknown as EntitySnapshot;
}

describe('fog and screens', () => {
  it('draws a fluid’s own fog over the view with the eye in it', () => {
    const area = new TryItArea({ files: files(), target: TARGET, seed: 2 });
    const looks = fluidLooks(area.source.fluids.catalogue.all());
    expect(looks.get(`${NS}:goo`)?.fog).toMatchObject({ colour: 0x204010, own: true });
    const inGoo = viewFog({ x: 1.5, y: 1.2, z: 1.5 }, () => ({ name: `${NS}:goo` }), looks);
    expect(inGoo).toEqual({ colour: '#204010', amount: 0.5 });
    expect(viewFog({ x: 0, y: 0, z: 0 }, () => null, looks)).toBeNull();
    // A fluid without its own fog fogs as the vanilla fluid it behaves like.
    const plain = new Map([
      [`${NS}:mud`, { id: `${NS}:mud`, tint: null, behavesLike: 'water' as const }],
    ]);
    expect(viewFog({ x: 0, y: 0, z: 0 }, () => ({ name: `${NS}:mud` }), plain)?.colour).toBe(
      '#050533',
    );
    area.dispose();
  });

  it('says a block opens a project screen', () => {
    expect(ownScreenWords(`${NS}:press`)).toBe(
      `In the game it opens your screen ${NS}:press; Try it shows the standard slots here.`,
    );
  });
});
