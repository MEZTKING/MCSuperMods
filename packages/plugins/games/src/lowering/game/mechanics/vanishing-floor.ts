/**
 * The mechanic `vanishing_floor` of `msm:game` (ADR 0132 D2; B747, the B740 spike's K23 and limit
 * GL18): a floor that disappears under the runners a moment after they step on it (TNT run).
 *
 * Every tick, four corners of each runner a hair under the feet are tested for the floor's block;
 * a corner that stands on one marks that block at once (it turns to {@link markedBlock}, so it is
 * taken once) and summons a marker in it. Each marker counts ticks on `<ns>.msm_vanish`; at
 * `delay_ticks` (6 by default, K23: a runner who stops falls 6 to 10 ticks after stepping) the
 * block becomes air and the marker goes. With `falling`, a falling block of the marked block drops
 * from it as it goes, a look only that doubles the work each tick (K23, GL18), left out by default.
 *
 * What the mechanic does not do itself, and the type does with batch 1's mechanics: putting out a
 * runner below the last floor (`fall_out`, a full selector box, K23), and building the floors again
 * for every round (`floor`, once a game: its box takes in every floor and a building of the floors
 * is placed in it, or a single floor is filled with the block; it gives a runner no tool in a game
 * with vanishing floors: `floor.ts`). The floors' areas are named for those checks and the Studio; a
 * kind lowers one element at a time, so the step itself tests the block, not the box: any block of
 * the floor's kind under a runner of the round vanishes, wherever it is (keep the block for the
 * floors alone).
 *
 * Functions under `<ns>:msm_games/game/<path>/vanishing_floor/`:
 *
 * - `load` (every load): the marker clock's objective;
 * - `tick` (hook `tick`, in the game's dimension): the markers' clock and their drops first, then
 *   the four corner checks as each runner still in the round, alive and not watching (a marker
 *   summoned by this tick's step counts 1 on the next tick, so its block goes `delay_ticks` ticks
 *   after the step and after it turned red: B753, the tick count of the lowered functions);
 * - `step` (at the stepped block's centre): marks it and summons the marker;
 * - `drop` (as a marker, at it): air in place of the block (and the falling block), the marker gone;
 * - `clear` (hooks `starting`, `ended`, `stopped`): every marker gone, so a rebuilt floor keeps
 *   its blocks.
 */
import type { JsonObject, OutputFile } from '@msm/plugin-api';
import { bool, num } from '../../shared-functions';
import type { MechanicLowering } from './index';
import {
  addGameIds,
  IdList,
  type MechanicBuild,
  type MechanicIds,
  mechanicBuild,
  mechanicObjective,
  namesOf,
} from './kill-pair';

/** Whether the Game Studio offers `vanishing_floor` and its lowering is real (B747). */
export const VANISHING_FLOOR_LISTED = true;

/** The delay K23 measured: a stepped block goes 6 ticks later. */
export const VANISHING_DELAY = 6;

/** The settings of a `vanishing_floor` mechanic, with their defaults. */
export interface VanishingFloorSettings {
  /** The floors' `msm:area` ids, top to bottom. */
  readonly floors: readonly string[];
  readonly block: string;
  readonly delayTicks: number;
  readonly falling: boolean;
}

const ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

/** Reads a `vanishing_floor` mechanic. */
export function readVanishingFloor(mechanic: JsonObject): VanishingFloorSettings {
  const floors = Array.isArray(mechanic.floors)
    ? mechanic.floors.filter((one): one is string => typeof one === 'string' && ID.test(one))
    : [];
  const block =
    typeof mechanic.block === 'string' && ID.test(mechanic.block)
      ? mechanic.block
      : 'minecraft:white_wool';
  return {
    floors,
    block,
    delayTicks: Math.min(100, Math.max(1, Math.trunc(num(mechanic.delay_ticks, VANISHING_DELAY)))),
    falling: bool(mechanic.falling, false),
  };
}

/** The colours whose blocks come in a set (`minecraft:<colour>_wool` and the others). */
const COLOURED =
  /^minecraft:([a-z_]+?)_(wool|concrete|concrete_powder|terracotta|stained_glass|carpet)$/;

/**
 * The block a stepped floor block turns into until it goes (K23 turns white wool red): the red
 * block of the same set (orange for a red floor), else red wool.
 */
export function markedBlock(block: string): string {
  const match = COLOURED.exec(block);
  if (match === null) return 'minecraft:red_wool';
  const [, colour, set] = match as unknown as [string, string, string];
  return `minecraft:${colour === 'red' ? 'orange' : 'red'}_${set}`;
}

/** The four corners K23 tests, a hair under the runner's feet. */
export const CORNERS: readonly (readonly [string, string, string])[] = Object.freeze([
  ['~-0.3', '~-0.01', '~-0.3'],
  ['~0.3', '~-0.01', '~-0.3'],
  ['~-0.3', '~-0.01', '~0.3'],
  ['~0.3', '~-0.01', '~0.3'],
]);

/** The marker's tag below the game's tags. */
const FALL_TAG = 'vanishing_floor.fall';

/** The objective the markers count their ticks on: `<ns>.msm_vanish`. */
export const vanishObjective = (namespace: string): string =>
  mechanicObjective(namespace, 'vanish');

/** The selector of the runners whose steps count: in the round, alive and not watching. */
export function runnersSelector(build: MechanicBuild): string {
  const { names } = build;
  return `@a[tag=${names.tag('in')},tag=!${names.tag('dead')},gamemode=!spectator]`;
}

/** Lowers the `vanishing_floor` mechanic. */
export const lowerVanishingFloor: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { game, names } = build;
  const settings = readVanishingFloor(mechanic);
  const objective = vanishObjective(game.namespace);
  const fall = names.tag(FALL_TAG);
  const marker = `@e[type=minecraft:marker,tag=${fall}]`;
  const inGame = (command: string): string =>
    build.form('in_run', { dimension: game.dimension, command });
  const marked = markedBlock(settings.block);
  // The clock and the drops first (B753): a marker summoned by a step this tick counts 1 on the
  // next tick, so its block goes `delay_ticks` ticks after the step, as the Studio says.
  const tick = [
    build.form('score_add', { holders: marker, objective, score: 1 }),
    build.form('as_at_run', {
      entities: `@e[type=minecraft:marker,tag=${fall},scores={${objective}=${settings.delayTicks}..}]`,
      anchor: '@s',
      command: build.run('vanishing_floor/drop'),
    }),
    ...CORNERS.map(([x, y, z]) =>
      inGame(
        build.form('as_at_positioned_if_block_align_run', {
          entities: runnersSelector(build),
          anchor: '@s',
          x,
          y,
          z,
          block_predicate: settings.block,
          command: build.run('vanishing_floor/step'),
        }),
      ),
    ),
  ];
  const step = [
    build.form('setblock', { x: '~', y: '~', z: '~', block: marked }),
    build.form('summon_with_data', {
      entity_type: 'minecraft:marker',
      x: '~',
      y: '~',
      z: '~',
      entity_data: `{Tags:[${JSON.stringify(fall)}]}`,
    }),
  ];
  const drop = [
    build.form('setblock', { x: '~', y: '~', z: '~', block: 'minecraft:air' }),
    ...(settings.falling
      ? [
          build.form('summon_with_data', {
            entity_type: 'minecraft:falling_block',
            x: '~',
            y: '~-0.5',
            z: '~',
            // K23 and K32: the state by `id` (a `Name` makes sand), no drop, no block left.
            entity_data: `{BlockState:{Name:${JSON.stringify(marked)}},Time:1,DropItem:0b,CancelDrop:1b}`,
          }),
        ]
      : []),
    build.form('kill', { entities: '@s' }),
  ];
  return [
    ...build.loadFiles('vanishing_floor/load', [
      build.form('objective_add', { objective, criterion: 'dummy' }),
    ]),
    build.file('vanishing_floor/tick', tick),
    build.file('vanishing_floor/step', step),
    build.file('vanishing_floor/drop', drop),
    build.file('vanishing_floor/clear', [build.form('kill', { entities: marker })]),
    build.onHook('tick', 'vanishing_floor/tick'),
    build.onHook('starting', 'vanishing_floor/clear'),
    build.onHook('ended', 'vanishing_floor/clear'),
    build.onHook('stopped', 'vanishing_floor/clear'),
  ];
};

/** The ids the `vanishing_floor` mechanic writes, for `gamesGeneratedIds`. */
export const vanishingFloorGeneratedIds: MechanicIds = (_mechanic, element) => {
  const names = namesOf(element);
  return addGameIds(
    new IdList(),
    names,
    ['load', 'tick', 'step', 'drop', 'clear'].map((name) => `vanishing_floor/${name}`),
    ['tick', 'starting', 'ended', 'stopped'],
    true,
  )
    .add('objective', vanishObjective(names.namespace))
    .add('tag', names.tag(FALL_TAG))
    .done();
};
