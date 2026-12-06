/**
 * The mechanic `checkpoints` of `msm:game` (ADR 0132 D2; B747, the B740 spike's K26): a course of
 * checkpoints reached in order, each setting the runner's spawn point, a clock per runner, ways
 * back to the last checkpoint, a finish and best times (Parkour).
 *
 * The first checkpoint is the start: a runner put into the round (hook `player_in`) is sent there,
 * with its spawn point, the clock at 0 and checkpoint 1 reached. Every tick, one line a checkpoint
 * (K26): a runner in checkpoint `k + 1`'s box who has reached `k` (and no other: in order) reaches
 * it; a runner in the finish's box who has reached the last checkpoint finishes. Boxes are full
 * selector boxes (K23). Each checkpoint's place to come back to is its `spawn`, else the middle of
 * its box on its lowest blocks.
 *
 * The ways back (`back`, K26, all measured): falling into the `fall` box; dying (the spawn point
 * brings the runner back to the checkpoint, at once with the game rule `immediate_respawn` on for
 * the round); using `back_item` (a carrot on a stick by default: `minecraft.used:<item>` rises on
 * use; it is given into the last hotbar slot, GL17); `/trigger <ns>.msm_back`, armed again after
 * each use. Going back is one line a checkpoint (`execute if score @s <ns>.msm_cp matches k run tp
 * ...`, K26's cheaper form).
 *
 * Times are ticks on `<ns>.msm_clock`. A finish is said to everyone as `m:ss.cc` (a macro, as the
 * lobby's board writes it); with `keep_best`, the best time is kept as minus its ticks (the
 * fastest the highest, K26) on the objective {@link bestObjective}, `<ns>.<game path>.best` (the
 * objective of an `msm:objective` `<ns>:<game path>/best`, so the lobby's board can show it with
 * `shows: time`). The first runner to finish in a round carries the tag `checkpoints.first`
 * (the `first_to_finish` win reads it); in an endless game a runner who finishes starts again.
 *
 * Functions under `<ns>:msm_games/game/<path>/checkpoints/`: `load`, `begin` (hook `player_in`),
 * `tick` (hook `tick`), `reach/<k>`, `finish`, `time` and `said` (the finish's words), `back` and
 * `back/item`, `back/trigger`, `clear` (hook `starting`), `start` (hook `started`) and `end` (hooks
 * `ended`, `stopped`).
 */
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { blockPos, bool, isRecord, objectiveName, textComponent } from '../../shared-functions';
import { putBackRule, recordRule } from '../hand-back';
import type { GameModel } from '../names';
import { boxOf, type FloorBox } from './floor';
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

/** Whether the Game Studio offers `checkpoints` and its lowering is real (B747). */
export const CHECKPOINTS_LISTED = true;

/** A way back to the last checkpoint. */
export type CheckpointBack = 'fall' | 'death' | 'item' | 'trigger';

/** The ways back, in the Studio's order. */
export const CHECKPOINT_BACKS: readonly CheckpointBack[] = Object.freeze([
  'fall',
  'death',
  'item',
  'trigger',
]);

/** The game rule a runner who dies comes back at once with. */
const RESPAWN_RULE = 'immediate_respawn';

/** The item used to go back when none is named. */
export const DEFAULT_BACK_ITEM = 'minecraft:carrot_on_a_stick';

/** One checkpoint: its box and where a runner comes back to it. */
export interface CheckpointPlace {
  readonly box: FloorBox;
  /** The block a runner stands on when sent back (feet), and their spawn point. */
  readonly spawn: readonly [number, number, number];
}

/** The settings of a `checkpoints` mechanic, with their defaults. */
export interface CheckpointsSettings {
  readonly checkpoints: readonly CheckpointPlace[];
  readonly finish: FloorBox | undefined;
  readonly fall: FloorBox | undefined;
  readonly back: readonly CheckpointBack[];
  readonly backItem: string;
  readonly keepBest: boolean;
}

const ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

const isPos = (value: Json | undefined): boolean =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((n) => typeof n === 'number' && Number.isInteger(n));

/** A box from a value with `from` and `to`, or `undefined`. */
export function gameBoxOf(value: Json | undefined): FloorBox | undefined {
  if (!isRecord(value) || !isPos(value.from) || !isPos(value.to)) return undefined;
  return boxOf(blockPos(value.from), blockPos(value.to));
}

/** The middle of a box on its lowest blocks, where a runner stands. */
export function lowestMiddle(box: FloorBox): [number, number, number] {
  return [
    Math.floor((box.min[0] + box.max[0]) / 2),
    box.min[1],
    Math.floor((box.min[2] + box.max[2]) / 2),
  ];
}

/** Reads a `checkpoints` mechanic. */
export function readCheckpoints(mechanic: JsonObject): CheckpointsSettings {
  const checkpoints: CheckpointPlace[] = [];
  for (const one of Array.isArray(mechanic.checkpoints) ? mechanic.checkpoints : []) {
    const box = gameBoxOf(one);
    if (box === undefined || !isRecord(one)) continue;
    checkpoints.push({ box, spawn: isPos(one.spawn) ? blockPos(one.spawn) : lowestMiddle(box) });
  }
  const back = CHECKPOINT_BACKS.filter(
    (way) => Array.isArray(mechanic.back) && mechanic.back.includes(way),
  );
  return {
    checkpoints,
    finish: gameBoxOf(mechanic.finish),
    fall: gameBoxOf(mechanic.fall),
    back,
    backItem:
      typeof mechanic.back_item === 'string' && ID.test(mechanic.back_item)
        ? mechanic.back_item
        : DEFAULT_BACK_ITEM,
    keepBest: bool(mechanic.keep_best, true),
  };
}

/** The selector arguments of a full box (K23: all of `x`, `y`, `z` with `dx`, `dy`, `dz`). */
export const boxArguments = (box: FloorBox): string =>
  `x=${box.min[0]},y=${box.min[1]},z=${box.min[2]},dx=${box.max[0] - box.min[0]},dy=${
    box.max[1] - box.min[1]
  },dz=${box.max[2] - box.min[2]}`;

/** The objective of the last checkpoint each runner reached (1 is the start): `<ns>.msm_cp`. */
export const checkpointObjective = (namespace: string): string =>
  mechanicObjective(namespace, 'cp');

/** The objective of each runner's time this round, in ticks: `<ns>.msm_clock`. */
export const clockObjective = (namespace: string): string => mechanicObjective(namespace, 'clock');

/**
 * The statistic that rises when `item` is used, as a criterion: `minecraft.used:` and the item's
 * id with its colon a dot (`minecraft.used:minecraft.carrot_on_a_stick`).
 */
export const usedCriterion = (item: string): string =>
  `minecraft.used:${(item.includes(':') ? item : `minecraft:${item}`).replace(':', '.')}`;

/** The trigger a runner goes back with: `<ns>.msm_back`. */
export const backTrigger = (namespace: string): string => mechanicObjective(namespace, 'back');

/** The objective counting uses of the back item: `<ns>.msm_back_use`. */
export const backUseObjective = (namespace: string): string =>
  mechanicObjective(namespace, 'back_use');

/**
 * The objective of the best times, `<ns>.<game path with . for />.best`: the scoreboard name of
 * the `msm:objective` `<ns>:<game path>/best`, so the lobby's board can show it.
 */
export const bestObjective = (game: Pick<GameModel, 'namespace' | 'path'>): string =>
  objectiveName(`${game.namespace}:${game.path}/best`);

/** The `msm:objective` id whose scoreboard name is {@link bestObjective}. */
export const bestObjectiveId = (game: Pick<GameModel, 'namespace' | 'path'>): string =>
  `${game.namespace}:${game.path}/best`;

/** The tags of the mechanic, below the game's tags. */
export const FINISHED_TAG = 'checkpoints.finished';
export const FIRST_TAG = 'checkpoints.first';

/** The holders the time is cut into for its words (as the lobby's board). */
const TIME_PARTS = ['m', 's1', 's2', 'c1', 'c2'] as const;

/** A tp to the middle of a block a runner stands on. */
const tpLine = (build: MechanicBuild, at: readonly [number, number, number]): string =>
  build.form('teleport', { entities: '@s', x: at[0] + 0.5, y: at[1], z: at[2] + 0.5 });

/** The lines that cut `@s`'s clock into minutes, seconds and hundredths in the storage. */
function timeLines(build: MechanicBuild, clock: string, storage: string): string[] {
  const { names } = build;
  const own = names.objective;
  const holder = (name: string): string => names.holder(`cp.${name}`);
  const op = (name: string, operation: string, other: string): string =>
    build.form('score_operation', {
      holders: holder(name),
      objective: own,
      score_operation: operation,
      holder_2: holder(other),
      objective_2: own,
    });
  const constants: [string, number][] = [
    ['ticks_minute', 1200],
    ['ticks_second', 20],
    ['sixty', 60],
    ['ten', 10],
    ['five', 5],
  ];
  return [
    ...constants.map(([name, value]) =>
      build.form('score_set', { holders: holder(name), objective: own, score: value }),
    ),
    build.form('score_operation', {
      holders: holder('t'),
      objective: own,
      score_operation: '=',
      holder_2: '@s',
      objective_2: clock,
    }),
    op('m', '=', 't'),
    op('m', '/=', 'ticks_minute'),
    op('s', '=', 't'),
    op('s', '/=', 'ticks_second'),
    op('s', '%=', 'sixty'),
    op('s1', '=', 's'),
    op('s1', '/=', 'ten'),
    op('s2', '=', 's'),
    op('s2', '%=', 'ten'),
    op('c', '=', 't'),
    op('c', '%=', 'ticks_second'),
    op('c', '*=', 'five'),
    op('c1', '=', 'c'),
    op('c1', '/=', 'ten'),
    op('c2', '=', 'c'),
    op('c2', '%=', 'ten'),
    ...TIME_PARTS.map((part) =>
      build.form('store_result_storage_run', {
        storage,
        nbt_path: part,
        scale: 1,
        command: build.form('score_get', { holder: holder(part), objective: own }),
      }),
    ),
  ];
}

/** `m:ss.cc` from ticks, as the finish says it (and the lobby's board shows it). */
export function courseTime(ticks: number): string {
  const t = Math.abs(Math.trunc(ticks));
  const seconds = Math.floor(t / 20) % 60;
  const hundredths = (t % 20) * 5;
  return `${Math.floor(t / 1200)}:${String(seconds).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

/** Lowers the `checkpoints` mechanic. */
export const lowerCheckpoints: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { game, names } = build;
  const settings = readCheckpoints(mechanic);
  const places = settings.checkpoints;
  const start = places[0];
  if (start === undefined) return [];
  const count = places.length;
  const cp = checkpointObjective(game.namespace);
  const clock = clockObjective(game.namespace);
  const back = backTrigger(game.namespace);
  const use = backUseObjective(game.namespace);
  const best = bestObjective(game);
  const finished = names.tag(FINISHED_TAG);
  const first = names.tag(FIRST_TAG);
  const ways = new Set(settings.back);
  const byFall = ways.has('fall') && settings.fall !== undefined;
  const byItem = ways.has('item');
  const byTrigger = ways.has('trigger');
  const byDeath = ways.has('death');
  const hasRespawnRule = build.target.gameRules?.forGames?.includes(RESPAWN_RULE) === true;
  const inGame = (command: string): string =>
    build.form('in_run', { dimension: game.dimension, command });
  const running = `tag=${names.tag('in')},tag=!${finished}`;
  const say = (players: string, text: string): string =>
    build.form('actionbar', { players, text: textComponent(text) });

  const load = [
    build.form('objective_add', { objective: cp, criterion: 'dummy' }),
    build.form('objective_add', { objective: clock, criterion: 'dummy' }),
    ...(byTrigger ? [build.form('objective_add', { objective: back, criterion: 'trigger' })] : []),
    ...(byItem
      ? [
          build.form('objective_add', {
            objective: use,
            criterion: usedCriterion(settings.backItem),
          }),
        ]
      : []),
    ...(settings.keepBest
      ? [build.form('objective_add', { objective: best, criterion: 'dummy' })]
      : []),
  ];

  const begin = [
    build.form('tag_remove', { entities: '@s', tag: finished }),
    build.form('score_set', { holders: '@s', objective: cp, score: 1 }),
    build.form('score_set', { holders: '@s', objective: clock, score: 0 }),
    inGame(
      build.form('spawn_point', {
        players: '@s',
        x: start.spawn[0],
        y: start.spawn[1],
        z: start.spawn[2],
      }),
    ),
    inGame(tpLine(build, start.spawn)),
    ...(byTrigger
      ? [
          build.form('score_set', { holders: '@s', objective: back, score: 0 }),
          build.form('score_enable', { holders: '@s', objective: back }),
        ]
      : []),
    ...(byItem
      ? [
          build.form('score_set', { holders: '@s', objective: use, score: 0 }),
          // GL17: into a slot, not by `give`.
          build.form('item_replace_entity', {
            entities: '@s',
            item_slot: 'hotbar.8',
            item: settings.backItem,
            count: 1,
          }),
        ]
      : []),
    say('@s', `Checkpoint 1 of ${count}: run!`),
  ];

  const tick = [build.form('score_add', { holders: `@a[${running}]`, objective: clock, score: 1 })];
  const files: OutputFile[] = [];
  places.forEach((place, i) => {
    if (i === 0) return;
    tick.push(
      inGame(
        build.form('as_run', {
          entities: `@a[${running},${boxArguments(place.box)},scores={${cp}=${i}}]`,
          command: build.run(`checkpoints/reach/${i + 1}`),
        }),
      ),
    );
    files.push(
      build.file(`checkpoints/reach/${i + 1}`, [
        build.form('score_set', { holders: '@s', objective: cp, score: i + 1 }),
        build.form('spawn_point', {
          players: '@s',
          x: place.spawn[0],
          y: place.spawn[1],
          z: place.spawn[2],
        }),
        say('@s', `Checkpoint ${i + 1} of ${count}`),
      ]),
    );
  });
  if (settings.finish !== undefined) {
    tick.push(
      inGame(
        build.form('as_run', {
          entities: `@a[${running},${boxArguments(settings.finish)},scores={${cp}=${count}}]`,
          command: build.run('checkpoints/finish'),
        }),
      ),
    );
  }
  if (byFall && settings.fall !== undefined) {
    tick.push(
      inGame(
        build.form('as_run', {
          entities: `@a[${running},${boxArguments(settings.fall)}]`,
          command: build.run('checkpoints/back'),
        }),
      ),
    );
  }
  if (byItem) {
    tick.push(
      build.form('as_run', {
        entities: `@a[tag=${names.tag('in')},scores={${use}=1..}]`,
        command: build.run('checkpoints/back/item'),
      }),
    );
  }
  if (byTrigger) {
    tick.push(
      build.form('as_run', {
        entities: `@a[tag=${names.tag('in')},scores={${back}=1..}]`,
        command: build.run('checkpoints/back/trigger'),
      }),
    );
  }

  const backLines = places.map((place, i) =>
    build.form('if_score_run', {
      holder: '@s',
      objective: cp,
      range: String(i + 1),
      command: inGame(tpLine(build, place.spawn)),
    }),
  );
  const storage = build.storage('checkpoints/time');
  const finish = [
    build.form('tag_add', { entities: '@s', tag: finished }),
    // The first to finish this round: only while nobody carries the tag.
    build.form('as_unless_entity_run', {
      entities: '@s',
      entities_2: `@a[tag=${first}]`,
      command: build.form('tag_add', { entities: '@s', tag: first }),
    }),
    build.run('checkpoints/time'),
    build.form('function_with_storage', { function: names.fn('checkpoints/said'), storage }),
  ];
  if (settings.keepBest) {
    finish.push(
      build.form('score_set', {
        holders: names.holder('cp.minus'),
        objective: names.objective,
        score: -1,
      }),
      build.form('score_operation', {
        holders: names.holder('cp.lap'),
        objective: names.objective,
        score_operation: '=',
        holder_2: '@s',
        objective_2: clock,
      }),
      build.form('score_operation', {
        holders: names.holder('cp.lap'),
        objective: names.objective,
        score_operation: '*=',
        holder_2: names.holder('cp.minus'),
        objective_2: names.objective,
      }),
      // An unset best takes the lap; a set one keeps the higher (the faster, K26).
      build.form('unless_score_run', {
        holder: '@s',
        objective: best,
        range: '-2147483648..',
        command: build.form('score_operation', {
          holders: '@s',
          objective: best,
          score_operation: '=',
          holder_2: names.holder('cp.lap'),
          objective_2: names.objective,
        }),
      }),
      build.form('score_operation', {
        holders: '@s',
        objective: best,
        score_operation: '>',
        holder_2: names.holder('cp.lap'),
        objective_2: names.objective,
      }),
    );
  }
  if (game.endless) finish.push(build.run('checkpoints/begin'));
  // A macro line: the parts are filled from the storage when the function runs.
  const said = [
    `$${build.form('tellraw', {
      players: '@a',
      text: JSON.stringify([
        { selector: '@s' },
        { text: ' finished in $(m):$(s1)$(s2).$(c1)$(c2).' },
      ]),
    })}`,
  ];

  // B890: the rule is recorded as the round found it and put back so (B883's hand-back); off in
  // vanilla, so a rule never recorded is left as it is.
  const startRules =
    byDeath && hasRespawnRule
      ? [
          recordRule(build, RESPAWN_RULE),
          build.form('game_rule', { rule: RESPAWN_RULE, rule_value: 'true' }),
        ]
      : [];
  const end = [
    build.form('tag_remove', { entities: '@a', tag: finished }),
    ...(startRules.length > 0 ? [build.run('checkpoints/hand_back')] : []),
  ];

  files.push(
    ...build.loadFiles('checkpoints/load', load),
    build.file('checkpoints/begin', begin),
    build.file('checkpoints/tick', tick),
    build.file('checkpoints/back', [...backLines, say('@s', 'Back to your last checkpoint')]),
    build.file('checkpoints/time', timeLines(build, clock, storage)),
    build.file('checkpoints/said', said),
    build.file('checkpoints/clear', [build.form('tag_remove', { entities: '@a', tag: first })]),
    build.file('checkpoints/end', end),
    build.onHook('player_in', 'checkpoints/begin'),
    build.onHook('tick', 'checkpoints/tick'),
    build.onHook('starting', 'checkpoints/clear'),
    build.onHook('ended', 'checkpoints/end'),
    build.onHook('stopped', 'checkpoints/end'),
  );
  if (settings.finish !== undefined) files.push(build.file('checkpoints/finish', finish));
  if (startRules.length > 0) {
    files.push(
      build.file('checkpoints/start', startRules),
      build.file(
        'checkpoints/hand_back',
        putBackRule(build, RESPAWN_RULE, { unrecorded: 'leave' }),
      ),
      build.onHook('started', 'checkpoints/start'),
    );
  }
  if (byItem) {
    files.push(
      build.file('checkpoints/back/item', [
        build.form('score_set', { holders: '@s', objective: use, score: 0 }),
        build.run('checkpoints/back'),
      ]),
    );
  }
  if (byTrigger) {
    files.push(
      build.file('checkpoints/back/trigger', [
        build.form('score_set', { holders: '@s', objective: back, score: 0 }),
        build.form('score_enable', { holders: '@s', objective: back }),
        build.run('checkpoints/back'),
      ]),
    );
  }
  return files;
};

/** The ids the `checkpoints` mechanic writes, for `gamesGeneratedIds`. */
export const checkpointsGeneratedIds: MechanicIds = (mechanic, element) => {
  const names = namesOf(element);
  const settings = readCheckpoints(mechanic);
  const list = new IdList();
  if (settings.checkpoints.length === 0) return list.done();
  const ways = new Set(settings.back);
  const functions = ['load', 'begin', 'tick', 'back', 'time', 'said', 'clear', 'end'];
  const hooks = ['player_in', 'tick', 'starting', 'ended', 'stopped'];
  for (let k = 2; k <= settings.checkpoints.length; k += 1) functions.push(`reach/${k}`);
  if (settings.finish !== undefined) functions.push('finish');
  if (ways.has('death')) {
    functions.push('start', 'hand_back');
    hooks.push('started');
  }
  if (ways.has('item')) functions.push('back/item');
  if (ways.has('trigger')) functions.push('back/trigger');
  addGameIds(
    list,
    names,
    functions.map((name) => `checkpoints/${name}`),
    hooks,
    true,
  );
  const game = { namespace: names.namespace, path: element.id.slice(element.id.indexOf(':') + 1) };
  list.add(
    'objective',
    checkpointObjective(names.namespace),
    clockObjective(names.namespace),
    ...(ways.has('trigger') ? [backTrigger(names.namespace)] : []),
    ...(ways.has('item') ? [backUseObjective(names.namespace)] : []),
    ...(settings.keepBest ? [bestObjective(game)] : []),
  );
  list.add('tag', names.tag(FINISHED_TAG), names.tag(FIRST_TAG));
  return list.done();
};
