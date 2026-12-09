/**
 * Test helpers for the mobs' goals (B1168): a small project of mobs with goals, an area with the
 * block test project's shapes, the goals connected to a log and an effect list, and a stepper
 * that plays ticks with the player standing (or moving) where a test says.
 */
import type { Json } from '@msm/plugin-api';
import {
  type BlockPos,
  buildCatalogue,
  buildEntityCatalogue,
  EntityWorld,
  type SimEffect,
  SimWorld,
  type Vec3,
} from '../../src/index.js';
import { FAKE_TARGET, type TestLog, testFiles, testLog } from '../blocks/helpers.js';

export const NS = 'gz';

const walker = (
  width: number,
  height: number,
  goals: Json[],
  extra: Record<string, Json> = {},
) => ({
  format: 1,
  category: 'creature',
  size: { width, height },
  components: {
    'msm:movement': { speed: 0.25 },
    'msm:ai_goals': { goals },
    ...extra,
  },
});

/** Mobs with goals, one per subject. */
export const GOAL_MOBS: Readonly<Record<string, Json>> = {
  pig: walker(0.9, 0.9, [{ type: 'tempt', items: [`${NS}:carrot`, '#gz:treats'] }]),
  roaming_pig: walker(0.9, 0.9, [
    { type: 'tempt', items: [`${NS}:carrot`] },
    { type: 'wander' },
    { type: 'look_at_player' },
  ]),
  rabbit: walker(0.4, 0.5, [{ type: 'flee', from: ['minecraft:player'], distance: 8 }]),
  zombie: walker(
    0.6,
    1.95,
    [{ type: 'melee_attack', targets: ['minecraft:player'], must_see: false }, { type: 'wander' }],
    { 'msm:attack': { damage: 3, on_attack: 'gz:bit' } },
  ),
  watcher_zombie: walker(0.6, 1.95, [{ type: 'melee_attack', targets: ['minecraft:player'] }], {
    'msm:attack': { damage: 3 },
  }),
  spider: walker(
    1.4,
    0.9,
    [
      { type: 'leap_at_target', height: 0.4 },
      { type: 'melee_attack', targets: ['minecraft:player'], must_see: false },
    ],
    { 'msm:attack': { damage: 2 } },
  ),
  angry_golem: walker(1.4, 2.7, [{ type: 'melee_attack', retaliate: true }], {
    'msm:attack': { damage: 7.5 },
  }),
  skeleton: walker(
    0.6,
    1.99,
    [{ type: 'ranged_attack', targets: ['minecraft:player'] }, { type: 'wander' }],
    { 'msm:ranged_attack': { projectile: 'minecraft:arrow', interval_ticks: 30 } },
  ),
  snow_thrower: walker(0.7, 1.9, [{ type: 'ranged_attack', targets: ['minecraft:player'] }], {
    'msm:ranged_attack': { projectile: 'minecraft:snowball' },
  }),
  cow: walker(0.9, 1.4, [{ type: 'panic' }, { type: 'wander' }, { type: 'look_around' }]),
  owl: walker(0.5, 0.9, [{ type: 'look_at_player', distance: 8 }]),
  duckling: walker(0.4, 0.6, [{ type: 'follow', entities: [`${NS}:duck`], stop_distance: 2 }]),
  duck: walker(0.6, 0.8, []),
  bat: {
    format: 1,
    category: 'ambient',
    size: { width: 0.5, height: 0.9 },
    components: {
      'msm:movement': { mode: 'fly', flying_speed: 0.6 },
      'msm:ai_goals': {
        goals: [
          { type: 'roost' },
          { type: 'melee_attack', targets: ['minecraft:player'], must_see: false },
        ],
      },
      'msm:attack': { damage: 1 },
    },
  },
  fish: {
    format: 1,
    category: 'water_ambient',
    size: { width: 0.5, height: 0.4 },
    components: {
      'msm:movement': { mode: 'swim' },
      'msm:ai_goals': { goals: [{ type: 'flee', from: ['minecraft:player'] }] },
    },
  },
  plain_walker: walker(0.6, 1.8, [{ type: 'wander' }]),
  no_goals: { format: 1, size: { width: 0.6, height: 1.8 }, components: {} },
  odd: walker(0.6, 1.8, [{ type: 'dance' }, { type: 'wander' }, { type: 'dig_items' }], {}),
};

/** The lowered files of the goal mobs (and an item tag for the pig's treats). */
export function goalFiles(): Map<string, string> {
  const files = new Map<string, string>();
  for (const [path, definition] of Object.entries(GOAL_MOBS)) {
    files.set(`msm/${NS}/entity/${path}.json`, JSON.stringify(definition));
  }
  files.set(`data/${NS}/tags/item/treats.json`, JSON.stringify({ values: [`${NS}:apple`] }));
  return files;
}

/** `gz:<path>`. */
export const goalMob = (path: string): string => `${NS}:${path}`;

/** An area with the goal mobs, connected to a log and an effect list. */
export function goalArea(seed = 1): {
  world: SimWorld;
  entities: EntityWorld;
  log: TestLog;
  effects: SimEffect[];
  wall(from: BlockPos, to: BlockPos): void;
} {
  const log = testLog();
  const blocks = buildCatalogue(testFiles(), FAKE_TARGET, log);
  const files = goalFiles();
  const catalogue = buildEntityCatalogue(files, FAKE_TARGET, log);
  log.lines.length = 0;
  log.only.length = 0;
  const world = new SimWorld();
  const entities = new EntityWorld(world, blocks, catalogue, log, { seed });
  const effects: SimEffect[] = [];
  entities.goals.setFiles(files);
  entities.goals.connect({ log, effect: (effect) => effects.push(effect) });
  const cube = { name: 'test:cube', properties: {} };
  return {
    world,
    entities,
    log,
    effects,
    wall(from, to) {
      for (let x = Math.min(from.x, to.x); x <= Math.max(from.x, to.x); x++) {
        for (let y = Math.min(from.y, to.y); y <= Math.max(from.y, to.y); y++) {
          for (let z = Math.min(from.z, to.z); z <= Math.max(from.z, to.z); z++) {
            world.set({ x, y, z }, cube);
          }
        }
      }
    },
  };
}

/** Spawns a mob of `gz:<type>` with its feet on the floor at the centre of (x, z). */
export function spawnAt(entities: EntityWorld, type: string, x: number, z: number, y = 0) {
  const result = entities.spawn(goalMob(type), {
    pos: { x, y: y - 1, z },
    face: 'up',
  });
  if (!result.spawned) throw new Error(result.reason);
  const mob = entities.entity(result.entity.id);
  if (mob === undefined) throw new Error('no mob');
  return mob;
}

/** Steps `ticks` ticks from tick `start` with the player at `player` (or where `move` puts it). */
export function play(
  entities: EntityWorld,
  ticks: number,
  player: Vec3 | ((tick: number) => Vec3),
  held: string | undefined = undefined,
  start = entities.tick,
): void {
  for (let i = 0; i < ticks; i++) {
    const now = start + i;
    entities.step({ now, player: typeof player === 'function' ? player(now) : player, held });
  }
}

/** The distance along the ground. */
export const flatDistance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
