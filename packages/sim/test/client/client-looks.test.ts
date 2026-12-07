/**
 * The client batch in Try it's simulation (ADR 0142 D4 to D9, B1011): emitters within the cap,
 * mobs' variants and held items on their snapshots, displays by block state, a fluid's own fog
 * and the portal overlay's curve. The sim's state, not pixels.
 */
import type { Json } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  blocksInViewBeforeSlow,
  buildCatalogue,
  buildEntityCatalogue,
  cameraFog,
  displayAnimation,
  displaysIn,
  EmitterRunner,
  EntityWorld,
  fluidFogOf,
  LAVA_FOG,
  overlayStrengths,
  pickVariant,
  readDisplay,
  readDisplays,
  readEmitter,
  readEntityClientLook,
  readFluids,
  readItemClientLooks,
  readPortalOverlay,
  SimWorld,
  screenOf,
  stepOverlayStrength,
  ticksToFull,
  WATER_FOG,
} from '../../src/index.js';
import { FAKE_TARGET, testFiles, testLog } from '../blocks/helpers.js';
import { mobFiles, onFloor } from '../entities/helpers.js';
import { evSource, floorAt, UP } from '../events/helpers.js';

const CURVE = { risePerTick: 0.0125, fallPerTick: 0.05, max: 0.8 };

describe('emitters', () => {
  it('reads an emitter with defaults and clamps the rate', () => {
    expect(readEmitter({ particle: 'minecraft:flame', rate: 40 })).toMatchObject({
      particleType: 'minecraft:flame',
      rate: 20,
      offset: { x: 0, y: 0, z: 0 },
      when: 'always',
    });
    expect(
      readEmitter({ particle: { type: 'minecraft:dust', scale: 1 }, rate: 0.01 }),
    ).toMatchObject({
      particleType: 'minecraft:dust',
      rate: 0.05,
    });
    expect(readEmitter({ rate: 1 })).toBeUndefined();
  });

  it('carries fractions: 0.05 a tick is one particle a second', () => {
    const emitter = readEmitter({ particle: 'minecraft:flame', rate: 0.05 });
    if (emitter === undefined) throw new Error('no emitter');
    const runner = new EmitterRunner({ maxPerTick: 250 });
    let count = 0;
    for (let tick = 0; tick < 60; tick += 1) {
      count += runner.tick([{ key: 'a', emitters: [emitter], anchor: { x: 0, y: 0, z: 0 } }])
        .spawned.length;
    }
    expect(count).toBe(3);
  });

  it('never spawns more than the cap a tick and counts the rest', () => {
    const emitter = readEmitter({ particle: 'minecraft:flame', rate: 20 });
    if (emitter === undefined) throw new Error('no emitter');
    const runner = new EmitterRunner({ maxPerTick: 250 });
    const sources = Array.from({ length: 20 }, (_, i) => ({
      key: `mob${i}`,
      emitters: [emitter],
      anchor: { x: i, y: 0, z: 0 },
    }));
    const tick = runner.tick(sources);
    expect(tick.spawned).toHaveLength(250);
    expect(tick.dropped).toBe(150);
    expect(runner.totals).toEqual({ spawned: 250, dropped: 150 });
  });

  it('runs `when` against the mob state and keeps spawns inside the spread box', () => {
    const moving = readEmitter({
      particle: 'minecraft:smoke',
      rate: 2,
      when: 'moving',
      offset: [0, 1, 0],
      spread: [1, 0, 1],
    });
    if (moving === undefined) throw new Error('no emitter');
    const runner = new EmitterRunner({ maxPerTick: 250, seed: 4 });
    const anchor = { x: 10, y: 5, z: 10 };
    expect(runner.tick([{ key: 'm', emitters: [moving], anchor, state: {} }]).spawned).toEqual([]);
    const spawned = runner.tick([
      { key: 'm', emitters: [moving], anchor, state: { moving: true } },
    ]).spawned;
    expect(spawned).toHaveLength(2);
    for (const particle of spawned) {
      expect(particle.y).toBe(6);
      expect(Math.abs(particle.x - 10)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(particle.z - 10)).toBeLessThanOrEqual(0.5);
    }
  });
});

const VARIANT_MOB: Json = {
  format: 1,
  category: 'monster',
  size: { width: 0.6, height: 1.8 },
  components: {
    'msm:animated_model': {
      model: 'zoo:entity/archer',
      texture: 'zoo:entity/archer',
      hands: { right: 'right_arm', left: 'left_arm' },
    },
    'msm:held_items': { main_hand: { id: 'minecraft:bow' }, drop_chance: 0.5 },
    'msm:particles': { emitters: [{ particle: 'minecraft:flame', rate: 1 }], bone: 'head' },
    'msm:variants': {
      variants: [
        { id: 'small', texture: 'zoo:entity/archer_small', scale: 0.5 },
        {
          id: 'big',
          texture: 'zoo:entity/archer_big',
          geometry: 'zoo:entity/archer_big',
          scale: 9,
        },
      ],
    },
  },
};

describe('mobs: variants and held items', () => {
  it('reads hands, held items, emitters and variants with their sizes', () => {
    const look = readEntityClientLook(VARIANT_MOB);
    expect(look).toMatchObject({
      hands: { right: 'right_arm', left: 'left_arm' },
      held: { main: 'minecraft:bow' },
      emitterBone: 'head',
      byBiome: false,
    });
    expect(look?.variants.map((variant) => [variant.id, variant.scale, variant.model])).toEqual([
      ['small', 0.5, undefined],
      ['big', 4, 'zoo:entity/archer_big'],
    ]);
    expect(readEntityClientLook({ components: {} })).toBeUndefined();
  });

  it('picks variants by weight, and only variants without biomes when picked by biome', () => {
    const look = readEntityClientLook({
      components: {
        'msm:variants': {
          choose: 'biome',
          variants: [
            { id: 'snowy', texture: 'a', biomes: ['minecraft:snowy_plains'] },
            { id: 'plain', texture: 'b' },
          ],
        },
      },
    });
    if (look === undefined) throw new Error('no look');
    for (let seed = 0; seed < 20; seed += 1) expect(pickVariant(look, seed)?.id).toBe('plain');
  });

  it('gives each spawned mob its variant and its held items on the snapshot', () => {
    const log = testLog();
    const blocks = buildCatalogue(testFiles(), FAKE_TARGET, log);
    const catalogue = buildEntityCatalogue(
      mobFiles({ 'msm/zoo/entity/archer.json': VARIANT_MOB }),
      FAKE_TARGET,
      log,
    );
    expect(catalogue.get('zoo:archer')?.onlyInMinecraft).toEqual([]);
    const entities = new EntityWorld(new SimWorld(), blocks, catalogue, log);
    const seen = new Set<string>();
    for (let i = 0; i < 8; i += 1) {
      const result = entities.spawn('zoo:archer', onFloor(4 + i * 4, 10));
      if (!result.spawned) throw new Error(result.reason);
      expect(result.entity.held).toEqual({ main: 'minecraft:bow' });
      seen.add(result.entity.variant ?? '');
    }
    expect([...seen].sort()).toEqual(['big', 'small']);
    // The cow has no variants: nothing new on its snapshot.
    const cow = entities.spawn('zoo:cow', onFloor(40, 40));
    if (!cow.spawned) throw new Error(cow.reason);
    expect(cow.entity).not.toHaveProperty('variant');
    expect(cow.entity).not.toHaveProperty('held');
  });
});

describe('items: held particles and trails', () => {
  it('reads both from the item definitions', () => {
    const files = new Map<string, string>([
      [
        'msm/zoo/item/wand.json',
        JSON.stringify({
          components: {
            'msm:held_particles': {
              emitters: [{ particle: 'minecraft:end_rod', rate: 2 }],
              hand: 'main',
            },
          },
        }),
      ],
      [
        'msm/zoo/item/comet.json',
        JSON.stringify({
          components: { 'msm:throwable': { trail: { particle: 'minecraft:end_rod', rate: 1 } } },
        }),
      ],
      ['msm/zoo/item/plain.json', JSON.stringify({ components: {} })],
    ]);
    const looks = readItemClientLooks(files);
    expect([...looks.keys()]).toEqual(['zoo:comet', 'zoo:wand']);
    expect(looks.get('zoo:wand')?.held?.hand).toBe('main');
    expect(looks.get('zoo:comet')?.trail?.particleType).toBe('minecraft:end_rod');
  });
});

describe('displays', () => {
  const component = {
    items: [{ slot: 0, offset: [0.5, 1.1, 0.5], spin: 1 }],
    model: {
      geometry: 'zoo:chest_lid',
      texture: 'zoo:block/chest',
      play: { idle: 'idle', open: 'open', lit: 'work', powered: 'spin' },
    },
  };

  it('reads items with defaults and plays the animation of the block state', () => {
    const look = readDisplay(component);
    if (look === undefined) throw new Error('no display');
    expect(look.items[0]).toMatchObject({ slot: 0, scale: 0.5, how: 'item', spin: 1 });
    const off = { open: false, lit: false, powered: false };
    expect(displayAnimation(look, off)).toBe('idle');
    expect(displayAnimation(look, { ...off, powered: true })).toBe('spin');
    expect(displayAnimation(look, { ...off, lit: true, powered: true })).toBe('work');
    expect(displayAnimation(look, { open: true, lit: true, powered: true })).toBe('open');
  });

  it('lists display blocks in the area with what their slots hold and their animation', () => {
    const files = new Map([
      ['msm/zoo/block/pedestal.json', JSON.stringify({ components: { 'msm:display': component } })],
    ]);
    const looks = readDisplays(files);
    const world = new SimWorld();
    world.set({ x: 3, y: 0, z: 4 }, { name: 'zoo:pedestal', properties: { powered: 'true' } });
    world.setBlockEntity(
      { x: 3, y: 0, z: 4 },
      { Items: [{ Slot: 0, id: 'minecraft:diamond', count: 1 }] },
    );
    const shown = displaysIn(world, looks);
    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatchObject({ block: 'zoo:pedestal', animation: 'spin' });
    expect(shown[0]?.items[0]?.item).toBe('minecraft:diamond');
  });

  it('warns at the target number of shown items in view: 22 blocks of nine', () => {
    expect(blocksInViewBeforeSlow(9, 200)).toBe(22);
    expect(blocksInViewBeforeSlow(1, 200)).toBe(200);
    expect(blocksInViewBeforeSlow(0, 200)).toBeUndefined();
  });
});

describe('fluid fog', () => {
  it('defaults by behaves_like and keeps the own colour and distances', () => {
    expect(fluidFogOf(undefined, 'water')).toBe(WATER_FOG);
    expect(fluidFogOf(undefined, 'lava')).toBe(LAVA_FOG);
    expect(fluidFogOf({ colour: 0x333333, end: 12 }, 'none')).toEqual({
      colour: 0x333333,
      start: WATER_FOG.start,
      end: 12,
      own: true,
    });
  });

  it('is on the fluid catalogue and seen from a camera inside the fluid only', () => {
    const files = new Map([
      [
        'msm/zoo/fluid/murk.json',
        JSON.stringify({ behaves_like: 'none', fog: { colour: 0x333333, start: -8, end: 12 } }),
      ],
    ]);
    const fluids = readFluids(files, FAKE_TARGET as never);
    const murk = fluids.get('zoo:murk');
    expect(murk?.fog).toMatchObject({ colour: 0x333333, end: 12, own: true });
    const fogs = new Map([['zoo:murk', murk?.fog ?? WATER_FOG]]);
    const blockAt = (pos: { x: number; y: number; z: number }) => (pos.y < 2 ? 'zoo:murk' : null);
    expect(cameraFog({ x: 1.5, y: 1.6, z: 1.5 }, blockAt, fogs)?.colour).toBe(0x333333);
    expect(cameraFog({ x: 1.5, y: 2.6, z: 1.5 }, blockAt, fogs)).toBeUndefined();
  });
});

describe('portal overlay', () => {
  it('rises 0.0125 a tick to 0.8 and falls 0.05 a tick', () => {
    expect(ticksToFull(CURVE)).toBe(64);
    const strengths = overlayStrengths(CURVE, 80, 20);
    expect(strengths[0]).toBeCloseTo(0.0125);
    expect(strengths[63]).toBeCloseTo(0.8);
    expect(strengths[79]).toBeCloseTo(0.8);
    expect(strengths[80]).toBeCloseTo(0.75);
    expect(strengths[99]).toBe(0);
    expect(stepOverlayStrength(0, false, CURVE)).toBe(0);
  });

  it('reads the overlay value as vanilla, none or its own', () => {
    expect(readPortalOverlay(undefined).kind).toBe('vanilla');
    expect(readPortalOverlay(true).kind).toBe('vanilla');
    expect(readPortalOverlay(false).kind).toBe('none');
    expect(readPortalOverlay({ picture: 'zoo:misc/swirl', tint: 0xff00ff })).toEqual({
      kind: 'own',
      picture: 'zoo:misc/swirl',
      tint: 0xff00ff,
      wobble: false,
    });
  });
});

describe('screens', () => {
  it('names the project screen a container or machine opens', () => {
    expect(screenOf({ components: { 'msm:container': { screen: 'zoo:crate' } } })).toMatchObject({
      kind: 'container',
      ownScreen: 'zoo:crate',
    });
    expect(screenOf({ components: { 'msm:machine': { screen: 'zoo:press' } } })).toMatchObject({
      kind: 'machine',
      ownScreen: 'zoo:press',
    });
    expect(screenOf({ components: { 'msm:container': {} } })).not.toHaveProperty('ownScreen');
  });
});

describe('the set_variant action (ADR 0142 D12)', () => {
  it('changes the mob of an on_interact event to the named variant', () => {
    const base = VARIANT_MOB as { components: Record<string, Json> };
    const mob = {
      ...base,
      components: { ...base.components, 'msm:on_interact': { event: 'grow' } },
      events: { grow: { actions: [{ type: 'set_variant', variant: 'big' }] } },
    };
    const { source } = evSource({
      files: new Map([['msm/ev/entity/archer.json', JSON.stringify(mob)]]),
    });
    source.act({
      type: 'use',
      pos: floorAt(30, 30),
      face: 'up',
      hit: UP,
      item: 'ev:archer_spawn_egg',
    });
    const id = source.entities.entities()[0]?.id as number;
    source.act({ type: 'interact', entity: id });
    expect(source.entities.entities()[0]?.variant).toBe('big');
    expect(source.trace.some((entry) => entry.text.includes('variant "big"'))).toBe(true);
  });
});
