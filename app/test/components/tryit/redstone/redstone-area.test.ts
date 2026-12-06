/**
 * Redstone in Try it (plan brief B904), headless: Try it's own area (`TryItArea`) with the
 * default target's redstone facts and no client jar (F7). Parts are placed by hand as the picker
 * does, the clock is stepped one tick at a time as **Step one tick** does, and the signal labels
 * are the ones **Signal strength** draws.
 */

import type { RedstoneFacts } from '@msm/plugin-api';
import type { BlockPos, BlockState, Face } from '@msm/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { TryItArea, toSimFiles } from '../../../../src/renderer/src/tryit/session-source';
import { demoOutputs, TARGET } from '../tryit-fixture';

const FACTS = TARGET.redstone as RedstoneFacts;
const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });
const areas: TryItArea[] = [];

afterEach(() => {
  for (const one of areas.splice(0)) one.dispose();
});

function area(): TryItArea {
  const made = new TryItArea({
    files: toSimFiles(demoOutputs()),
    target: TARGET,
    vanillaData: null,
  });
  made.clock.pause();
  areas.push(made);
  return made;
}

/** Turns the player to `yaw` (180 looks north) and `pitch`, for one tick. */
function look(one: TryItArea, yaw: number, pitch = 0): void {
  one.act({
    type: 'move',
    forward: 0,
    strafe: 0,
    jump: false,
    sneak: false,
    toggleFly: false,
    yaw,
    pitch,
  });
  one.clock.step();
}

/** Places `block` against `face` of `pos`, as the picker's held part does. */
function place(one: TryItArea, block: string, pos: BlockPos, face: Face = 'up'): void {
  one.act({ type: 'place', pos, face, hit: { x: 0.5, y: 0.5, z: 0.5 }, block });
}

/** Places `block` on the floor at (x, 0, z). */
function onFloor(one: TryItArea, block: string, x: number, z: number): void {
  place(one, block, at(x, -1, z), 'up');
}

function use(one: TryItArea, pos: BlockPos, face: Face = 'up'): void {
  one.act({ type: 'use', pos, face, hit: { x: 0.5, y: 0.5, z: 0.5 } });
}

const steps = (one: TryItArea, count: number): void => {
  for (let i = 0; i < count; i++) one.clock.step();
};
const get = (one: TryItArea, pos: BlockPos): BlockState | null => one.source.world.get(pos);
const prop = (one: TryItArea, pos: BlockPos, name: string): string | undefined =>
  get(one, pos)?.properties[name];
const lines = (one: TryItArea): string[] => one.whatHappened.map((entry) => entry.text);

describe('redstone in Try it, headless', () => {
  it('has the target facts it needs', () => {
    expect(FACTS.dust.max).toBe(15);
    expect(FACTS.timing.lampOff).toBeGreaterThan(0);
  });

  it('carries a lever along 15 dust to a lamp: the numbers 15 to 1, the lamp lit at once and off after its delay', () => {
    const one = area();
    look(one, 90); // looking west
    onFloor(one, 'minecraft:lever', 2, 4);
    for (let x = 3; x <= 17; x++) onFloor(one, 'minecraft:redstone_wire', x, 4);
    onFloor(one, 'minecraft:redstone_lamp', 18, 4);
    one.clock.step();
    expect(one.redstone.count).toBe(17);
    expect(prop(one, at(10, 0, 4), 'east')).toBe('side');
    expect(prop(one, at(10, 0, 4), 'west')).toBe('side');

    use(one, at(2, 0, 4));
    expect(prop(one, at(2, 0, 4), 'powered')).toBe('true');
    one.clock.step();
    expect(prop(one, at(18, 0, 4), 'lit')).toBe('true');
    const strengths = [];
    for (let x = 3; x <= 17; x++) strengths.push(one.redstone.engine.strengthOf(at(x, 0, 4)));
    expect(strengths).toEqual([15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(Number(prop(one, at(3, 0, 4), 'power'))).toBe(15);

    const labels = one.redstone.labels({ x: 10, y: 3, z: 4 });
    const numbers = labels
      .filter((label) => label.kind === 'strength')
      .sort((a, b) => a.pos.x - b.pos.x)
      .map((label) => label.text);
    expect(numbers).toEqual([
      '15',
      '14',
      '13',
      '12',
      '11',
      '10',
      '9',
      '8',
      '7',
      '6',
      '5',
      '4',
      '3',
      '2',
      '1',
    ]);
    expect(labels.some((label) => label.kind === 'powered' && Math.floor(label.pos.x) === 18)).toBe(
      true,
    );
    expect(one.redstone.wordsAt(at(3, 0, 4))).toBe('Redstone Dust, signal 15');
    expect(one.redstone.wordsAt(at(18, 0, 4))).toContain('lit');

    use(one, at(2, 0, 4));
    expect(prop(one, at(2, 0, 4), 'powered')).toBe('false');
    steps(one, FACTS.timing.lampOff - 1);
    expect(prop(one, at(18, 0, 4), 'lit')).toBe('true');
    one.clock.step();
    expect(prop(one, at(18, 0, 4), 'lit')).toBe('false');
    expect(one.redstone.labels({ x: 10, y: 3, z: 4 })).toEqual([]);
    expect(lines(one).some((line) => /lever/i.test(line))).toBe(true);
  });

  it('opens an iron door with a stone button and closes it after the button time', () => {
    const one = area();
    look(one, 180);
    onFloor(one, 'minecraft:iron_door', 5, 4);
    expect(prop(one, at(5, 1, 4), 'half')).toBe('upper');
    onFloor(one, 'minecraft:stone_button', 6, 4);
    one.clock.step();
    // By hand the iron door stays shut.
    use(one, at(5, 0, 4));
    expect(prop(one, at(5, 0, 4), 'open')).toBe('false');
    use(one, at(6, 0, 4));
    expect(prop(one, at(6, 0, 4), 'powered')).toBe('true');
    one.clock.step();
    expect(prop(one, at(5, 0, 4), 'open')).toBe('true');
    expect(prop(one, at(5, 1, 4), 'open')).toBe('true');
    let shut = 0;
    for (let tick = 2; tick <= FACTS.timing.buttonStone + 2; tick++) {
      one.clock.step();
      if (prop(one, at(5, 0, 4), 'open') === 'false') {
        shut = tick;
        break;
      }
    }
    expect(shut).toBe(FACTS.timing.buttonStone);
    expect(prop(one, at(6, 0, 4), 'powered')).toBe('false');
  });

  it('works a sticky piston door: the block goes out, slides over two ticks and comes back', () => {
    const one = area();
    look(one, 270); // looking east: a piston faces back at the player, so turn round
    onFloor(one, 'minecraft:stone', 6, 4);
    look(one, 90); // looking west: the piston faces east
    onFloor(one, 'minecraft:sticky_piston', 5, 4);
    expect(prop(one, at(5, 0, 4), 'facing')).toBe('east');
    onFloor(one, 'minecraft:lever', 5, 5);
    one.clock.step();
    use(one, at(5, 0, 5));
    one.clock.step();
    const moving = one.redstone.engine.movingPistons?.() ?? [];
    expect(moving).toHaveLength(1);
    expect(moving[0]?.extending).toBe(true);
    expect(get(one, at(7, 0, 4))?.name).toBe('minecraft:moving_piston');
    steps(one, FACTS.timing.pistonMove + 1);
    expect(get(one, at(7, 0, 4))?.name).toBe('minecraft:stone');
    expect(get(one, at(6, 0, 4))?.name).toBe('minecraft:piston_head');
    expect(one.redstone.engine.movingPistons?.() ?? []).toHaveLength(0);

    use(one, at(5, 0, 5));
    steps(one, FACTS.timing.pistonMove + 2);
    expect(get(one, at(6, 0, 4))?.name).toBe('minecraft:stone');
    expect(get(one, at(7, 0, 4))).toBeNull();
    expect(prop(one, at(5, 0, 4), 'extended')).toBe('false');
  });

  it('runs a command block from a plate the player stands on, through dust', () => {
    const one = area();
    one.source.chat('/scoreboard objectives add n dummy');
    one.source.chat(
      '/setblock 9 0 4 minecraft:command_block{Command:"scoreboard players add #t n 1"}',
    );
    look(one, 90);
    onFloor(one, 'minecraft:stone_pressure_plate', 2, 4);
    for (let x = 3; x <= 8; x++) onFloor(one, 'minecraft:redstone_wire', x, 4);
    one.clock.step();
    one.source.player.teleport({ x: 2.5, y: 0, z: 4.5 });
    steps(one, 4);
    expect(prop(one, at(2, 0, 4), 'powered')).toBe('true');
    expect(one.redstone.engine.strengthOf(at(8, 0, 4))).toBe(10);
    expect(one.redstone.engine.signalAt(at(9, 0, 4))).toBeGreaterThan(0);
    expect(one.source.functions.state.score('#t', 'n')).toBe(1);
    expect(one.redstone.wordsAt(at(9, 0, 4))).toContain('Command Block');
  });

  it('settles a build placed at once (a lever already on, dust and a lamp)', () => {
    const one = area();
    const { catalogue } = one.source;
    const lever = catalogue.blockFor('minecraft:lever')?.defaultState as BlockState;
    one.source.world.set(
      at(2, 0, 4),
      catalogue.withProperties(lever, { face: 'floor', powered: 'true' }),
    );
    const dust = catalogue.blockFor('minecraft:redstone_wire')?.defaultState as BlockState;
    for (let x = 3; x <= 5; x++) one.source.world.set(at(x, 0, 4), dust);
    const lamp = catalogue.blockFor('minecraft:redstone_lamp')?.defaultState as BlockState;
    one.source.world.set(at(6, 0, 4), lamp);
    one.redstone.engine.settle?.([at(2, 0, 4), at(3, 0, 4), at(4, 0, 4), at(5, 0, 4), at(6, 0, 4)]);
    expect(prop(one, at(6, 0, 4), 'lit')).toBe('true');
    expect(one.redstone.engine.strengthOf(at(5, 0, 4))).toBe(13);
  });
});

describe('using each part by hand', () => {
  /** A fresh area with `block` on the floor at (5, 0, 5), looking north. */
  function withPart(block: string): TryItArea {
    const one = area();
    look(one, 180);
    onFloor(one, block, 5, 5);
    one.clock.step();
    return one;
  }
  const P = at(5, 0, 5);

  it('a lever flips on and off', () => {
    const one = withPart('minecraft:lever');
    use(one, P);
    expect(prop(one, P, 'powered')).toBe('true');
    use(one, P);
    expect(prop(one, P, 'powered')).toBe('false');
  });

  it('a stone button and an oak button stay pressed for their times', () => {
    for (const [block, time] of [
      ['minecraft:stone_button', FACTS.timing.buttonStone],
      ['minecraft:oak_button', FACTS.timing.buttonWood],
    ] as const) {
      const one = withPart(block);
      use(one, P);
      expect(prop(one, P, 'powered')).toBe('true');
      steps(one, time - 1);
      expect(prop(one, P, 'powered')).toBe('true');
      steps(one, 2);
      expect(prop(one, P, 'powered')).toBe('false');
    }
  });

  it('a repeater steps its delay from 1 to 4 and back to 1', () => {
    const one = withPart('minecraft:repeater');
    const seen = [];
    for (let i = 0; i < 4; i++) {
      use(one, P);
      seen.push(prop(one, P, 'delay'));
    }
    expect(seen).toEqual(['2', '3', '4', '1']);
    expect(one.redstone.wordsAt(P)).toContain('set to 1');
  });

  it('a comparator switches between compare and subtract', () => {
    const one = withPart('minecraft:comparator');
    use(one, P);
    expect(prop(one, P, 'mode')).toBe('subtract');
    use(one, P);
    expect(prop(one, P, 'mode')).toBe('compare');
  });

  it('a daylight detector turns inverted', () => {
    const one = withPart('minecraft:daylight_detector');
    use(one, P);
    expect(prop(one, P, 'inverted')).toBe('true');
  });

  it('an oak door, trapdoor and fence gate open and shut by hand; an iron trapdoor does not', () => {
    for (const block of [
      'minecraft:oak_door',
      'minecraft:oak_trapdoor',
      'minecraft:oak_fence_gate',
    ]) {
      const one = withPart(block);
      use(one, P);
      expect(prop(one, P, 'open'), block).toBe('true');
      use(one, P);
      expect(prop(one, P, 'open'), block).toBe('false');
    }
    const iron = withPart('minecraft:iron_trapdoor');
    use(iron, P);
    expect(prop(iron, P, 'open')).toBe('false');
    expect(lines(iron).some((line) => line.includes('only with a redstone signal'))).toBe(true);
  });

  it('a note block goes up one note', () => {
    const one = withPart('minecraft:note_block');
    const before = Number(prop(one, P, 'note') ?? '0');
    use(one, P);
    expect(Number(prop(one, P, 'note'))).toBe(before + 1);
  });

  it('a lone piece of dust switches between a dot and a cross', () => {
    const one = withPart('minecraft:redstone_wire');
    const before = prop(one, P, 'north');
    use(one, P);
    expect(prop(one, P, 'north')).not.toBe(before);
  });

  it('a trapped chest gives a signal while its screen is open and stops when it closes', () => {
    const one = withPart('minecraft:trapped_chest');
    onFloor(one, 'minecraft:redstone_lamp', 5, 4);
    one.clock.step();
    use(one, P);
    expect(one.redstone.openChest).toEqual(P);
    one.clock.step();
    expect(one.redstone.engine.signalAt(at(5, 0, 4))).toBeGreaterThan(0);
    expect(prop(one, at(5, 0, 4), 'lit')).toBe('true');
    one.closeTrappedChest();
    expect(one.redstone.openChest).toBeNull();
    steps(one, FACTS.timing.lampOff + 1);
    expect(prop(one, at(5, 0, 4), 'lit')).toBe('false');
  });
});

describe('what Try it says', () => {
  it('says each "Only in Minecraft" line once, when the player first puts a part of its kind down', () => {
    const one = area();
    look(one, 180);
    onFloor(one, 'minecraft:stone_pressure_plate', 2, 2);
    onFloor(one, 'minecraft:oak_pressure_plate', 3, 2);
    onFloor(one, 'minecraft:tnt', 4, 2);
    onFloor(one, 'minecraft:bell', 5, 2);
    steps(one, 2);
    const all = lines(one);
    const plates = all.filter((line) => /plate/i.test(line) && /item|arrow/i.test(line));
    expect(plates).toHaveLength(1);
    expect(all.some((line) => /TNT/i.test(line))).toBe(true);
    expect(all.some((line) => /bell/i.test(line))).toBe(true);
  });

  it('says nothing for parts a command or a clip puts in the area', () => {
    const one = area();
    one.source.chat('/setblock 5 0 5 minecraft:bell');
    one.source.chat('/setblock 6 0 5 minecraft:tnt');
    steps(one, 2);
    expect(one.redstone.count).toBe(2);
    const only = one.whatHappened.filter((entry) => entry.kind === 'onlyInMinecraft');
    expect(only.map((entry) => entry.text).filter((text) => /bell|TNT/i.test(text))).toEqual([]);
    // The same parts put down by hand do say it.
    look(one, 180);
    onFloor(one, 'minecraft:bell', 8, 8);
    const after = one.whatHappened.filter((entry) => entry.kind === 'onlyInMinecraft');
    expect(after.some((entry) => /bell/i.test(entry.text))).toBe(true);
  });
});
