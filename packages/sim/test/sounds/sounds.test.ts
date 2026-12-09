/**
 * B1164: Minecraft's sounds in Try it, on both targets' measured facts (ADR 0147 D8, A2): block
 * sounds by the state's sound type, silent events, doors by their flips, footsteps by distance,
 * landings, and a project mob's own sounds.
 */
import type { PreviewFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  BlockSoundBook,
  FALL_PITCH,
  FALL_VOLUME,
  fromPreviewFacts,
  LocalWorldSource,
  MobSounds,
  NO_STATE_FACTS,
  STEP_VOLUME,
  StepSounds,
  type UseSoundName,
  type VanillaStateFacts,
  type WorldEvent,
} from '../../src/index.js';
import { FAKE_TARGET, testFiles } from '../blocks/helpers.js';

const at = { x: 4, y: 1, z: 4 };
const state = (name: string, properties: Record<string, string> = {}) => ({ name, properties });

/** Each built-in target's measured facts. */
async function targetsFacts(): Promise<{ id: string; facts: VanillaStateFacts }[]> {
  const { builtInTargets } = await import('../lower-fixture.js');
  const out: { id: string; facts: VanillaStateFacts }[] = [];
  for (const target of await builtInTargets()) {
    const load = (target as { loadPreviewFacts?: () => Promise<PreviewFacts> }).loadPreviewFacts;
    if (load === undefined) continue;
    out.push({ id: target.id, facts: fromPreviewFacts(await load.call(target)) });
  }
  return out;
}

const place = (name: string, properties: Record<string, string> = {}): WorldEvent => ({
  type: 'blockSound',
  state: state(name, properties),
  action: 'place',
  pos: at,
});

describe('block sounds by the measured sound types (both targets)', () => {
  it('plays stone, an anvil, a cracked pot and nothing for water', async () => {
    const all = await targetsFacts();
    expect(all.length).toBe(2);
    for (const { id, facts } of all) {
      const files = new Map([
        ['msm/test/block/plate.json', JSON.stringify({ sound_type: 'metal' })],
      ]);
      const book = new BlockSoundBook({ files, facts: () => facts });
      const stone = book.onEvent(place('minecraft:stone'));
      expect(stone, id).toEqual([
        expect.objectContaining({
          kind: 'sound',
          id: 'minecraft:block.stone.place',
          volume: 1,
          pitch: 1,
          position: { x: 4.5, y: 1.5, z: 4.5 },
        }),
      ]);
      const anvil = book.onEvent(place('minecraft:anvil'))[0];
      expect(anvil?.volume, id).toBeCloseTo(0.3, 5);
      expect(anvil?.id, id).toBe('minecraft:block.anvil.place');
      // `metal` at pitch 1.5 (A2), here on a project block of that type.
      const metal = book.resolve(state('test:plate'), 'place');
      expect(metal?.id, id).toBe('minecraft:block.metal.place');
      expect(metal?.pitch, id).toBeCloseTo(1.5, 5);
      expect(book.onEvent(place('minecraft:water')), id).toEqual([]);
      expect(book.onEvent(place('minecraft:lava')), id).toEqual([]);
      // The pot's type follows its state (A2).
      const whole = book.resolve(state('minecraft:decorated_pot', { cracked: 'false' }), 'break');
      const cracked = book.resolve(state('minecraft:decorated_pot', { cracked: 'true' }), 'break');
      expect(whole?.id, id).not.toBe(cracked?.id);
      // Footsteps and landings are quieter.
      const step = book.resolve(state('minecraft:stone'), 'step');
      expect(step?.id, id).toBe('minecraft:block.stone.step');
      expect(step?.volume, id).toBeCloseTo(STEP_VOLUME, 5);
      const fall = book.resolve(state('minecraft:stone'), 'fall');
      expect(fall?.volume, id).toBeCloseTo(FALL_VOLUME, 5);
      expect(fall?.pitch, id).toBeCloseTo(FALL_PITCH, 5);
    }
  });

  it('keeps silent events and unmeasured blocks silent', () => {
    const facts: VanillaStateFacts = {
      ...NO_STATE_FACTS,
      sounds: (s) =>
        s.name === 'minecraft:quiet'
          ? { place: 'minecraft:intentionally_empty', volume: 1, pitch: 1 }
          : undefined,
    };
    const book = new BlockSoundBook({ files: new Map(), facts: () => facts });
    expect(book.onEvent(place('minecraft:quiet'))).toEqual([]);
    expect(book.onEvent(place('minecraft:unknown'))).toEqual([]);
    // A step on a type that leaves the event out.
    expect(book.resolve(state('minecraft:quiet'), 'step')).toBeNull();
  });

  it('gives a project block its sound type, its own events and its own volume', async () => {
    const [first] = await targetsFacts();
    if (first === undefined) throw new Error('no facts');
    const files = testFiles({
      'msm/test/block/glassy.json': { format: 1, sound_type: 'glass' },
      'msm/test/block/loud.json': {
        format: 1,
        block_sounds: { place: 'test:boom', volume: 2 },
      },
    });
    const book = new BlockSoundBook({ files, facts: () => first.facts });
    expect(book.resolve(state('test:cube'), 'place')?.id).toBe('minecraft:block.stone.place');
    expect(book.resolve(state('test:glassy'), 'break')?.id).toBe('minecraft:block.glass.break');
    const loud = book.resolve(state('test:loud'), 'place');
    expect(loud).toEqual(
      expect.objectContaining({ id: 'test:boom', volume: 2, origin: { elementId: 'test:loud' } }),
    );
    // The events it leaves out are its type's.
    expect(book.resolve(state('test:loud'), 'break')?.id).toBe('minecraft:block.stone.break');
  });
});

describe('doors, gates, buttons, levers and containers', () => {
  const named: UseSoundName[] = [];
  const nameUse = (use: UseSoundName) => {
    named.push(use);
    return `minecraft:block.${use.material ?? use.block.slice(10)}_${use.family}.${use.action}`;
  };

  it('sounds a door once when it flips, by its set type, and never on placing', () => {
    named.length = 0;
    const book = new BlockSoundBook({ files: testFiles(), facts: () => NO_STATE_FACTS, nameUse });
    const closed = state('minecraft:oak_door', { half: 'lower', open: 'false' });
    const open = state('minecraft:oak_door', { half: 'lower', open: 'true' });
    expect(book.onChange({ pos: at, previous: null, state: closed })).toEqual([]);
    const opened = book.onChange({ pos: at, previous: closed, state: open });
    expect(opened.map((e) => e.id)).toEqual(['minecraft:block.oak_door.open']);
    expect(named[0]).toEqual({
      family: 'door',
      block: 'minecraft:oak_door',
      material: 'oak',
      action: 'open',
    });
    const upper = (o: string) => state('minecraft:oak_door', { half: 'upper', open: o });
    expect(book.onChange({ pos: at, previous: upper('false'), state: upper('true') })).toEqual([]);
    // A copper door's material is copper, whatever its age and wax.
    book.onChange({
      pos: at,
      previous: state('minecraft:waxed_exposed_copper_trapdoor', { open: 'true' }),
      state: state('minecraft:waxed_exposed_copper_trapdoor', { open: 'false' }),
    });
    expect(named.at(-1)).toEqual(
      expect.objectContaining({ family: 'trapdoor', material: 'copper', action: 'close' }),
    );
    // A lever and a button sound on pressing and letting go.
    const lever = (p: string) => state('minecraft:lever', { powered: p });
    expect(
      book.onChange({ pos: at, previous: lever('false'), state: lever('true') })[0]?.id,
    ).toBeDefined();
    expect(named.at(-1)).toEqual({ family: 'lever', block: 'minecraft:lever', action: 'press' });
    const button = (p: string) => state('minecraft:stone_button', { powered: p });
    book.onChange({ pos: at, previous: button('true'), state: button('false') });
    expect(named.at(-1)).toEqual(
      expect.objectContaining({ family: 'button', material: 'stone', action: 'release' }),
    );
    // A door's open sound from the source's own event is not heard twice.
    expect(book.onEvent({ type: 'blockSound', state: open, action: 'open', pos: at })).toEqual([]);
  });

  it("plays a project door's own set type sounds and a project gate by its wood type", () => {
    named.length = 0;
    const files = testFiles({
      'msm/test/block/squeaky.json': {
        format: 1,
        type: 'door',
        set_type: { base: 'iron', sounds: { open: 'test:squeak' } },
      },
    });
    const book = new BlockSoundBook({ files, facts: () => NO_STATE_FACTS, nameUse });
    const door = (o: string) => state('test:squeaky', { half: 'lower', open: o });
    expect(book.onChange({ pos: at, previous: door('false'), state: door('true') })[0]?.id).toBe(
      'test:squeak',
    );
    book.onChange({ pos: at, previous: door('true'), state: door('false') });
    expect(named.at(-1)).toEqual(
      expect.objectContaining({ family: 'door', material: 'iron', action: 'close' }),
    );
    const gate = (o: string) => state('test:gate', { open: o });
    book.onChange({ pos: at, previous: gate('false'), state: gate('true') });
    expect(named.at(-1)).toEqual(
      expect.objectContaining({ family: 'fence_gate', material: 'oak', action: 'open' }),
    );
  });

  it("plays a container's own sounds, else the target's, else the host's name", () => {
    named.length = 0;
    const files = testFiles({
      'msm/test/block/crate.json': {
        format: 1,
        components: { 'msm:container': { open_sound: 'test:creak' } },
      },
    });
    const target = { blocks: { containerSounds: { open: 'minecraft:o', close: 'minecraft:c' } } };
    const book = new BlockSoundBook({ files, target, facts: () => NO_STATE_FACTS, nameUse });
    const opened = (name: string, action: 'open' | 'close') =>
      book.onEvent({ type: 'blockSound', state: state(name), action, pos: at })[0]?.id;
    expect(opened('test:crate', 'open')).toBe('test:creak');
    expect(opened('test:crate', 'close')).toBe('minecraft:c');
    opened('minecraft:barrel', 'open');
    expect(named.at(-1)).toEqual({
      family: 'container',
      block: 'minecraft:barrel',
      action: 'open',
    });
  });

  it('sounds a project door used by hand in the source once', () => {
    const facts: VanillaStateFacts = NO_STATE_FACTS;
    const source = new LocalWorldSource({ files: testFiles(), target: FAKE_TARGET, seed: 3 });
    const book = new BlockSoundBook({ files: testFiles(), facts: () => facts, nameUse });
    const heard: string[] = [];
    source.world.onChange((change) => {
      for (const effect of book.onChange(change)) heard.push(effect.id);
    });
    source.subscribe((event) => {
      for (const effect of book.onEvent(event)) heard.push(effect.id);
    });
    const up = { x: 0.5, y: 1, z: 0.5 };
    source.act({ type: 'use', pos: { x: 5, y: -1, z: 5 }, face: 'up', hit: up, item: 'test:door' });
    heard.length = 0;
    source.act({ type: 'use', pos: { x: 5, y: 0, z: 5 }, face: 'north', hit: up });
    expect(heard).toEqual(['minecraft:block.wood_door.open']);
  });
});

describe('footsteps and landings', () => {
  const stone = state('minecraft:stone');
  const resolver = (s: { name: string }, action: 'step' | 'fall') => ({
    id: `${s.name}.${action}`,
    volume: 1,
    pitch: 1,
  });

  it('plays a step every 1.67 blocks walked on the ground: 6 in 10 blocks', () => {
    const steps = new StepSounds();
    steps.setResolver(resolver);
    const heard: string[] = [];
    // 10 blocks in 43 ticks of a sprint's speed (about 0.2806 a tick, not a round number).
    const speed = 10 / 43;
    for (let tick = 0; tick <= 43; tick += 1) {
      for (const effect of steps.tick({
        position: { x: 2 + tick * speed, y: 0, z: 2 },
        onGround: true,
        under: stone,
      })) {
        heard.push(effect.id);
      }
    }
    expect(heard.length).toBe(6);
    expect(new Set(heard)).toEqual(new Set(['minecraft:stone.step']));
  });

  it('counts but does not hear steps without a resolver, nor in the air', () => {
    const steps = new StepSounds();
    for (let tick = 0; tick <= 40; tick += 1) {
      const heard = steps.tick({
        position: { x: tick * 0.25, y: 0, z: 0 },
        onGround: true,
        under: stone,
      });
      expect(heard).toEqual([]);
    }
    expect(steps.steps).toBe(6);
    steps.setResolver(resolver);
    for (let tick = 0; tick <= 40; tick += 1) {
      const heard = steps.tick({
        position: { x: 10 + tick * 0.25, y: 5, z: 0 },
        onGround: false,
        under: null,
      });
      expect(heard).toEqual([]);
    }
  });

  it('plays a landing after a fall of more than three blocks, not a hop', () => {
    const steps = new StepSounds();
    steps.setResolver(resolver);
    const fallFrom = (height: number) => {
      const heard: string[] = [];
      steps.reset();
      steps.tick({ position: { x: 0, y: height, z: 0 }, onGround: true, under: stone });
      for (let y = height; y > 0; y -= 0.5) {
        heard.push(
          ...steps
            .tick({ position: { x: 0, y, z: 0 }, onGround: false, under: null })
            .map((e) => e.id),
        );
      }
      heard.push(
        ...steps
          .tick({ position: { x: 0, y: 0, z: 0 }, onGround: true, under: stone })
          .map((e) => e.id),
      );
      return heard;
    };
    expect(fallFrom(5)).toEqual(['minecraft:stone.fall']);
    expect(fallFrom(1)).toEqual([]);
  });

  it('walks the source player over stone and hears footsteps through its seam', async () => {
    const [first] = await targetsFacts();
    if (first === undefined) throw new Error('no facts');
    const source = new LocalWorldSource({
      files: testFiles(),
      target: FAKE_TARGET,
      seed: 3,
      start: { x: 24.5, y: 1, z: 24.5 },
    });
    // A path of project cubes (stone by default) under the walk.
    const up = { x: 0.5, y: 1, z: 0.5 };
    for (let z = 20; z < 47; z += 1) {
      source.act({
        type: 'place',
        pos: { x: 24, y: -1, z },
        face: 'up',
        hit: up,
        block: 'test:cube',
      });
    }
    const book = new BlockSoundBook({ files: testFiles(), facts: () => first.facts });
    source.steps.setResolver((s, action) => book.resolve(s, action));
    const events: WorldEvent[] = [];
    source.subscribe((event) => events.push(event));
    for (let i = 0; i < 40; i += 1) source.tick();
    source.act({
      type: 'move',
      forward: 1,
      strafe: 0,
      jump: false,
      sneak: false,
      toggleFly: false,
      yaw: 0,
      pitch: 0,
    });
    for (let i = 0; i < 40; i += 1) source.tick();
    const steps = events.filter(
      (e) => e.type === 'effect' && e.effect.kind === 'sound' && e.effect.id.endsWith('.step'),
    );
    expect(steps.length).toBeGreaterThan(0);
    for (const step of steps) {
      if (step.type === 'effect') expect(step.effect.id).toBe('minecraft:block.stone.step');
    }
    expect(source.steps.steps).toBe(steps.length);
  });
});

describe("a project mob's own sounds", () => {
  const files = new Map<string, string>([
    [
      'msm/zoo/entity/owl.json',
      JSON.stringify({
        sounds: {
          ambient: 'zoo:hoot',
          hurt: 'zoo:ouch',
          death: 'zoo:gone',
          ambient_interval_ticks: 40,
        },
      }),
    ],
    ['msm/zoo/entity/fish.json', JSON.stringify({})],
  ]);
  const owl = {
    id: 1,
    type: 'zoo:owl',
    position: { x: 3, y: 0, z: 3 },
    previousPosition: { x: 3, y: 0, z: 3 },
    yaw: 0,
    pitch: 0,
  };
  const fish = { ...owl, id: 2, type: 'zoo:fish' };

  it('hoots now and then, the same on every run, and never for a mob without sounds', () => {
    const run = () => {
      const mobs = new MobSounds({ files, seed: 9 });
      const ticks: number[] = [];
      for (let tick = 0; tick < 2000; tick += 1) {
        for (const effect of mobs.tick([owl, fish])) {
          expect(effect.id).toBe('zoo:hoot');
          expect(effect.origin).toEqual({ elementId: 'zoo:owl', pointer: '/sounds/ambient' });
          ticks.push(tick);
        }
      }
      return ticks;
    };
    const first = run();
    expect(first).toEqual(run());
    // About every 40 ticks plus the time the chance takes to win: tens of times in 2000.
    expect(first.length).toBeGreaterThan(10);
    expect(first.length).toBeLessThan(60);
  });

  it('cries when hurt and when it dies', () => {
    const mobs = new MobSounds({ files });
    expect(mobs.hurt(owl)?.id).toBe('zoo:ouch');
    expect(mobs.death(owl)?.id).toBe('zoo:gone');
    expect(mobs.hurt(fish)).toBeNull();
  });
});
