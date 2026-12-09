/**
 * The mobs' goals in Try it (B1168, ADR 0147 D5): goals by priority with the definition's
 * fields, tempting, fleeing, panicking, chasing round a wall, blows and shots as chips, looks,
 * following another mob, flyers, swimmers and mobs without goals as before, and the lines said
 * once.
 */
import { describe, expect, it } from 'vitest';
import { buildCatalogue, readGoalSet, type SimEntity } from '../../src/index.js';
import { boxesOverlap, collectObstacles } from '../../src/player/collide.js';
import { FAKE_TARGET, testFiles, testLog } from '../blocks/helpers.js';
import { flatDistance, goalArea, goalMob, play, spawnAt } from './goals-helpers.js';

const chips = (effects: readonly { kind: string; id: string }[]) =>
  effects.filter((e) => e.kind === 'chip').map((e) => e.id);

describe('reading goals', () => {
  it('sorts goals by priority, keeps the format defaults and drops attacks without their component', () => {
    const set = readGoalSet({
      components: {
        'msm:ai_goals': {
          goals: [
            { type: 'wander' },
            { type: 'panic', priority: 0 },
            { type: 'melee_attack' },
            { type: 'tempt', items: ['a:b'] },
            { type: 'roost' },
            { type: 'spin' },
          ],
        },
      },
    });
    expect(set?.goals.map((g) => `${g.type}@${g.priority}`)).toEqual([
      'panic@0',
      'wander@1',
      'tempt@4',
    ]);
    expect(set?.goals[0]).toMatchObject({ speed: 1.25 });
    expect(set?.habits).toEqual(['roost']);
    expect(set?.unknown).toEqual(['spin']);
    expect(readGoalSet({ components: {} })).toBeUndefined();
  });
});

describe('tempt', () => {
  it('follows the player holding its item, and stops when the item is put away', () => {
    const { entities } = goalArea();
    const pig = spawnAt(entities, 'pig', 20, 20);
    const player = { x: 25.5, y: 0, z: 20.5 };
    play(entities, 120, player, goalMob('carrot'));
    expect(flatDistance(pig.position, player)).toBeLessThan(3.2);
    expect(pig.goal).toBe('follows your Carrot');
    // Put away: it stands where it is.
    play(entities, 20, player, undefined);
    const stopped = pig.position;
    play(entities, 60, { x: 40.5, y: 0, z: 20.5 }, undefined);
    expect(flatDistance(pig.position, stopped)).toBeLessThan(0.05);
    expect(pig.goal).toBeUndefined();
  });

  it('is tempted by an item of a listed tag, and not by any other item', () => {
    const { entities } = goalArea();
    const pig = spawnAt(entities, 'pig', 20, 20);
    play(entities, 100, { x: 27.5, y: 0, z: 20.5 }, 'minecraft:stick');
    expect(flatDistance(pig.position, { x: 20.5, y: 0, z: 20.5 })).toBeLessThan(0.05);
    play(entities, 100, { x: 27.5, y: 0, z: 20.5 }, goalMob('apple'));
    expect(flatDistance(pig.position, { x: 27.5, y: 0, z: 20.5 })).toBeLessThan(3.2);
  });
});

describe('flee and panic', () => {
  it('a fleeing mob increases its distance from the player', () => {
    const { entities } = goalArea();
    const rabbit = spawnAt(entities, 'rabbit', 24, 24);
    const player = { x: 21.5, y: 0, z: 24.5 };
    const before = flatDistance(rabbit.position, player);
    play(entities, 60, player);
    expect(flatDistance(rabbit.position, player)).toBeGreaterThan(before + 4);
    expect(rabbit.goal).toBe('runs from you');
  });

  it('a hurt mob with panic runs about, then settles', () => {
    const { entities } = goalArea();
    const cow = spawnAt(entities, 'cow', 24, 24);
    const player = { x: 40.5, y: 0, z: 40.5 };
    play(entities, 5, player);
    cow.hurtUntil = entities.tick + 10;
    play(entities, 30, player);
    expect(cow.goal).toBe('panics');
    expect(flatDistance(cow.position, { x: 24.5, y: 0, z: 24.5 })).toBeGreaterThan(2);
    play(entities, 120, player);
    expect(cow.goal).not.toBe('panics');
  });
});

describe('melee_attack', () => {
  it('reaches the player round a wall and hits as a chip and a line, never through the wall', () => {
    const { entities, effects, log, wall, world } = goalArea();
    // A wall three high from x 10 to 34 between the zombie and the player.
    wall({ x: 10, y: 0, z: 24 }, { x: 34, y: 2, z: 24 });
    const zombie = spawnAt(entities, 'zombie', 22, 20);
    const player = { x: 22.5, y: 0, z: 28.5 };
    const shapes = buildCatalogue(testFiles(), FAKE_TARGET, testLog());
    const lookup = (x: number, y: number, z: number) => world.get({ x, y, z });
    let reachedAt = -1;
    for (let tick = 0; tick < 600 && reachedAt < 0; tick++) {
      entities.step({ now: tick, player, held: undefined });
      const inside = collectObstacles(lookup, shapes, zombie.box)
        .slice(6)
        .some((b) => boxesOverlap(b, zombie.box));
      expect(inside).toBe(false);
      if (chips(effects).length > 0) reachedAt = tick;
    }
    expect(reachedAt).toBeGreaterThan(0);
    expect(flatDistance(zombie.position, player)).toBeLessThan(2.2);
    expect(chips(effects)[0]).toBe('Would hit you for 3');
    expect(effects.find((e) => e.kind === 'chip')?.target).toBe(zombie.id);
    expect(log.lines.some((l) => l.includes('would hit you for 3'))).toBe(true);
    expect(log.only.some((l) => l.includes('gz:bit'))).toBe(true);
    // Blows come at the goal's interval.
    play(entities, 40, player);
    expect(chips(effects).length).toBeGreaterThanOrEqual(2);
    expect(chips(effects).length).toBeLessThanOrEqual(4);
  });

  it('with must_see, does not notice a player behind a wall', () => {
    const { entities, wall } = goalArea();
    wall({ x: 10, y: 0, z: 24 }, { x: 34, y: 3, z: 24 });
    const zombie = spawnAt(entities, 'watcher_zombie', 22, 20);
    play(entities, 100, { x: 22.5, y: 0, z: 28.5 });
    expect(zombie.goal).toBeUndefined();
    expect(flatDistance(zombie.position, { x: 22.5, y: 0, z: 20.5 })).toBeLessThan(0.05);
  });

  it('retaliates only once hurt', () => {
    const { entities, effects } = goalArea();
    const golem = spawnAt(entities, 'angry_golem', 20, 20);
    const player = { x: 25.5, y: 0, z: 20.5 };
    play(entities, 60, player);
    expect(chips(effects)).toEqual([]);
    golem.hurtUntil = entities.tick + 10;
    play(entities, 80, player);
    expect(chips(effects)[0]).toBe('Would hit you for 7.5');
  });

  it('leaps at the player during a chase', () => {
    const { entities } = goalArea(3);
    const spider = spawnAt(entities, 'spider', 20, 20);
    let leapt = false;
    for (let tick = 0; tick < 200 && !leapt; tick++) {
      entities.step({ now: tick, player: { x: 20.5, y: 0, z: 30.5 }, held: undefined });
      if (spider.position.y > 0.3) leapt = true;
    }
    expect(leapt).toBe(true);
  });
});

describe('ranged_attack', () => {
  it('keeps its distance and shoots arrows as a particle trail and a chip', () => {
    const { entities, effects } = goalArea();
    const skeleton = spawnAt(entities, 'skeleton', 20, 20);
    const player = { x: 20.5, y: 0, z: 30.5 };
    play(entities, 120, player);
    expect(chips(effects)).toContain('Would shoot you for 4');
    expect(effects.some((e) => e.kind === 'particle' && e.id === 'minecraft:crit')).toBe(true);
    expect(skeleton.goal).toBe('shoots at you');
    // Too near: it backs away.
    const near = { x: skeleton.position.x + 2, y: 0, z: skeleton.position.z };
    const before = flatDistance(skeleton.position, near);
    play(entities, 30, near);
    expect(flatDistance(skeleton.position, near)).toBeGreaterThan(before + 1);
  });

  it('throws another projectile with its look as particles', () => {
    const { entities, effects } = goalArea();
    spawnAt(entities, 'snow_thrower', 20, 20);
    play(entities, 80, { x: 20.5, y: 0, z: 28.5 });
    expect(chips(effects)).toContain('Would hit you with Snowball');
    const trail = effects.find((e) => e.kind === 'particle');
    expect(trail?.options).toEqual({ type: 'minecraft:item', item: { id: 'minecraft:snowball' } });
  });
});

describe('looks, following, flyers and the rest', () => {
  it('looks at a near player now and then while it stands', () => {
    const { entities } = goalArea();
    const owl = spawnAt(entities, 'owl', 20, 20);
    const player = { x: 25.5, y: 0, z: 20.5 };
    let looked = false;
    for (let tick = 0; tick < 400 && !looked; tick++) {
      entities.step({ now: tick, player, held: undefined });
      // Facing east (towards +x) is a yaw of -90 (270).
      if (Math.abs((((owl.yaw % 360) + 360) % 360) - 270) < 1) looked = true;
    }
    expect(looked).toBe(true);
    expect(owl.goal).toBe('looks at you');
  });

  it('follows another mob of a listed type and stops near it', () => {
    const { entities } = goalArea();
    const duck = spawnAt(entities, 'duck', 30, 20);
    const duckling = spawnAt(entities, 'duckling', 20, 20);
    play(entities, 150, { x: 5.5, y: 0, z: 40.5 });
    expect(flatDistance(duckling.position, duck.position)).toBeLessThan(2.6);
    expect(duckling.goal).toBe('follows Duck');
  });

  it('flies straight at the player and says its habits once', () => {
    const { entities, log } = goalArea();
    const bat = spawnAt(entities, 'bat', 20, 20);
    const player = { x: 30.5, y: 0, z: 20.5 };
    const before = flatDistance(bat.position, player);
    play(entities, 60, player);
    expect(flatDistance(bat.position, player)).toBeLessThan(before - 4);
    spawnAt(entities, 'bat', 10, 10);
    play(entities, 5, player);
    expect(log.only.filter((l) => l.includes('roosting under blocks'))).toHaveLength(1);
  });

  it('leaves swimmers, mobs without goals and plain wanderers to their own wander', () => {
    const { entities } = goalArea();
    const context = { now: 0, player: { x: 21.5, y: 0, z: 20.5 }, held: undefined };
    for (const type of ['fish', 'no_goals', 'plain_walker']) {
      const mob = spawnAt(entities, type, 20, 20);
      expect(entities.goals.step(mob, context)).toBe(false);
    }
  });

  it('says the habits once and what paths do not do, and leaves an unknown goal out', () => {
    const { entities, log } = goalArea();
    spawnAt(entities, 'odd', 20, 20);
    spawnAt(entities, 'zombie', 30, 30);
    play(entities, 3, { x: 5.5, y: 0, z: 5.5 });
    expect(entities.goals.goalsOf(goalMob('odd'))?.unknown).toEqual(['dance']);
    expect(log.only.filter((l) => l.includes('digging for items'))).toHaveLength(1);
    expect(log.only.some((l) => l.includes('opening doors on its way'))).toBe(true);
  });

  it('gives the same walks for the same actions', () => {
    const run = () => {
      const { entities, wall } = goalArea(5);
      wall({ x: 12, y: 0, z: 26 }, { x: 30, y: 1, z: 26 });
      const mobs: SimEntity[] = [];
      for (const [i, type] of [
        'zombie',
        'pig',
        'rabbit',
        'cow',
        'skeleton',
        'roaming_pig',
      ].entries()) {
        mobs.push(spawnAt(entities, type, 10 + i * 4, 18));
      }
      play(
        entities,
        300,
        (t) => ({ x: 20.5 + Math.sin(t / 30) * 8, y: 0, z: 32.5 }),
        goalMob('carrot'),
      );
      return JSON.stringify(entities.snapshots());
    };
    expect(run()).toBe(run());
  });
});
