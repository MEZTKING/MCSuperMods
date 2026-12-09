/**
 * B1089b: the vibration sources wired through Try it's local source (ADR 0138 D21 as amended,
 * the B1184 probe's R48 to R50). The player's steps reach the sculk sensors (none while
 * sneaking, none for `/tp`), a mob's steps, hurt and death, a chest opened and closed by hand,
 * drinking (31 ticks after the use) and a slice of cake, a water bucket poured and a spawn egg
 * used. Each event is caught where the source hands it to the redstone engine, and a placed
 * sensor shows what it heard. On the first built-in target, with its measured facts.
 */

import type { Json, PreviewFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  IDLE_INPUT,
  LocalWorldSource,
  type RedstoneGameEventSource,
  Vibrations,
} from '../../src/index.js';
import type { BlockPos, BlockState, SimFiles, Vec3 } from '../../src/types.js';
import { mobFiles } from '../entities/helpers.js';
import { builtInTargets, lowerFixture } from '../lower-fixture.js';

let target: Target;
let preview: PreviewFacts;
let cakeFiles: SimFiles;

beforeAll(async () => {
  const [first] = (await builtInTargets()) as Target[];
  target = first as Target;
  preview = (await target.loadPreviewFacts?.()) as PreviewFacts;
  cakeFiles = (await lowerFixture('sample-vanilla-blocks', target)).files;
}, 60_000);

const UP = { x: 0.5, y: 1, z: 0.5 };
const floor = (x: number, z: number): BlockPos => ({ x, y: -1, z });

/** The zoo's mobs and a fluid with a bottle (as `fluids/cauldrons.test.ts` has it). */
function files(): SimFiles {
  const out = new Map<string, string>(mobFiles());
  const put = (path: string, json: Json) => out.set(path, JSON.stringify(json));
  put('msm/fl/fluid/goo.json', {
    format: 1,
    behaves_like: 'none',
    bottle: { food: { nutrition: 1, saturation: 0.1 } },
  });
  put('assets/fl/lang/en_us.json', { 'block.fl.goo': 'Goo' });
  return out;
}

interface Sent {
  readonly name: string;
  readonly at: Vec3;
  readonly source: RedstoneGameEventSource | undefined;
  readonly tick: number;
}

/** An area on the first target with its facts; every game event the source sends is kept. */
function area(own: SimFiles = files()) {
  const source = new LocalWorldSource({ files: own, target, seed: 7, logLimit: 10_000 });
  source.setStateFacts(preview);
  const sent: Sent[] = [];
  const engine = source.redstone;
  const send = engine.gameEvent?.bind(engine);
  engine.gameEvent = (name, at, from, affected) => {
    sent.push({ name, at: { ...at }, source: from, tick: source.ticksRun });
    send?.(name, at, from, affected);
  };
  const ticks = (n: number) => {
    for (let i = 0; i < n; i += 1) source.tick();
  };
  const sensor = (pos: BlockPos) => {
    source.world.set(pos, { name: 'minecraft:sculk_sensor', properties: {} } as BlockState);
    return () => Vibrations.lastFrequency(source.world.blockEntity(pos));
  };
  const named = (name: string) => sent.filter((one) => one.name === name);
  return { source, sent, ticks, sensor, named };
}

const frequencyOf = (name: string): number =>
  target.redstone?.vibrations?.events?.find((one) => one.name === name)?.frequency ?? -1;

const walk = (source: LocalWorldSource, sneak = false) =>
  source.act({ type: 'move', ...IDLE_INPUT, forward: 1, sneak });

describe('vibration sources through the local source (B1089b)', () => {
  it('hears the player walking: steps from the player, not sneaking', () => {
    const { source, ticks, sensor, named } = area();
    const heard = sensor({ x: 26, y: 0, z: 28 });
    ticks(5);
    walk(source);
    ticks(30);
    const steps = named('step');
    expect(steps.length).toBeGreaterThan(2);
    for (const step of steps) {
      expect(step.source).toEqual({ kind: 'player', sneaking: false });
    }
    expect(heard()).toBe(frequencyOf('step'));
  });

  it('sends nothing while the player sneaks', () => {
    const { source, ticks, sensor, sent } = area();
    const heard = sensor({ x: 26, y: 0, z: 28 });
    ticks(5);
    walk(source, true);
    ticks(40);
    expect(source.player.position.z).toBeGreaterThan(25.5);
    expect(sent.filter((one) => one.source?.kind === 'player')).toEqual([]);
    expect(heard()).toBe(0);
  });

  it('sends nothing for /tp', () => {
    const { source, ticks, sent } = area();
    ticks(5);
    for (const to of ['24.5 0 25.5', '24.5 0 30.5', '25.5 0 30.5', '24.5 0 24.5']) {
      source.chat(`/tp @s ${to}`);
      ticks(3);
    }
    expect(source.player.position).toMatchObject({ x: 24.5, z: 24.5 });
    expect(sent.filter((one) => one.source?.kind === 'player')).toEqual([]);
  });

  it("hears a spawn egg's mob put down, its steps, its hurt and its death", () => {
    const { source, ticks, named } = area();
    source.act({ type: 'use', pos: floor(28, 28), face: 'up', hit: UP, item: 'zoo:cow_spawn_egg' });
    const [placed] = named('entity_place');
    expect(placed?.source).toEqual({ kind: 'player', sneaking: false });
    const mob = source.entities.entities()[0];
    if (mob === undefined) throw new Error('no cow');
    expect(placed?.at).toEqual(mob.position);
    ticks(400);
    const steps = named('step').filter((one) => one.source?.kind === 'mob');
    expect(steps.length).toBeGreaterThan(0);
    expect(steps[0]?.source).toEqual({ kind: 'mob', id: String(mob.id), type: 'zoo:cow' });
    for (let k = 0; k < 10 && source.entities.entity(mob.id)?.health !== 0; k += 1) {
      source.act({ type: 'hit', entity: mob.id, item: 'minecraft:iron_sword' });
      ticks(25);
    }
    const mobOnly = (name: string) => named(name).filter((one) => one.source?.kind === 'mob');
    expect(mobOnly('entity_damage').length).toBeGreaterThan(1);
    expect(mobOnly('entity_die')).toHaveLength(1);
    const died = mobOnly('entity_die')[0];
    expect(mobOnly('entity_damage').some((one) => one.tick === died?.tick)).toBe(true);
  });

  it('hears a chest opened and closed by hand, at its centre', () => {
    const { source, ticks, sensor, named } = area();
    const chest = { x: 24, y: 0, z: 27 };
    source.world.set(chest, source.catalogue.blockFor('minecraft:chest')?.defaultState ?? null);
    const heard = sensor({ x: 22, y: 0, z: 27 });
    ticks(3);
    source.act({ type: 'use', pos: chest, face: 'north', hit: UP });
    expect(source.screen?.block).toBe('minecraft:chest');
    ticks(3);
    expect(named('container_open').map((one) => [one.at, one.source])).toEqual([
      [
        { x: 24.5, y: 0.5, z: 27.5 },
        { kind: 'player', sneaking: false },
      ],
    ]);
    expect(heard()).toBe(frequencyOf('container_open'));
    source.closeScreen();
    expect(named('container_close')).toHaveLength(1);
  });

  it('hears drinking 31 ticks after the use, with the use finished', () => {
    const { source, ticks, named } = area();
    ticks(2);
    expect(source.useItem('fl:goo_bottle')).toBe(true);
    const used = source.ticksRun;
    ticks(30);
    expect(named('drink')).toEqual([]);
    ticks(1);
    expect(named('drink').map((one) => one.tick)).toEqual([used + 31]);
    expect(named('item_interact_finish').map((one) => one.tick)).toEqual([used + 31]);
  });

  it('hears a slice of cake eaten at the cake', () => {
    const { source, named } = area(cakeFiles);
    source.act({
      type: 'place',
      pos: floor(20, 22),
      face: 'up',
      hit: UP,
      block: 'msm_sample_vanilla_blocks:honey_cake',
    });
    source.act({ type: 'use', pos: { x: 20, y: 0, z: 22 }, face: 'up', hit: UP });
    expect(named('eat').map((one) => one.at)).toEqual([{ x: 20.5, y: 0.5, z: 22.5 }]);
  });

  it('hears a water bucket poured where the water goes', () => {
    const { source, named } = area();
    source.act({
      type: 'use',
      pos: floor(27, 27),
      face: 'up',
      hit: UP,
      item: 'minecraft:water_bucket',
    });
    expect(source.world.get({ x: 27, y: 0, z: 27 })?.name).toBe('minecraft:water');
    expect(named('fluid_place').map((one) => [one.at, one.source])).toEqual([
      [
        { x: 27.5, y: 0.5, z: 27.5 },
        { kind: 'player', sneaking: false },
      ],
    ]);
  });
});
