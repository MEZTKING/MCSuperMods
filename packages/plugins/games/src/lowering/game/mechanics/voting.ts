/**
 * The mechanic `voting` of `msm:game` (ADR 0132 D2; B748, the B740 spike's K25 and K28, limit
 * GL21): once building ends, everyone judges each plot of the `plots` mechanic in turn, one vote
 * each, from 1 to `highest`.
 *
 * Building ends when the round's `length` is up (the `most_points` win hands the round's time-up
 * to `voting/time_up`) or sooner, once every builder has said they are done
 * (`/trigger <ns>.msm_built`). Then, for each plot dealt in turn (`#<path>.vote_plot`):
 *
 * - its builder is tagged `judged` (a plot whose builder has left is passed over);
 * - everyone in the round is sent to the plot's front edge in adventure mode, and the vote trigger
 *   `<ns>.msm_vote` is reset and enabled for every voter (K28: one vote each per `enable`), the
 *   builder left out with `skip_own`;
 * - a vote dialog is shown to the voters, written by a macro so that it can say "Plot 2 of 5" (K28:
 *   a dialog does not fill in score text): a `minecraft:multi_action` dialog with a
 *   `minecraft:single_option` input (`choice`, 1 to `highest`) and a button whose
 *   `minecraft:dynamic/run_command` template is `trigger <ns>.msm_vote set $(choice)` (players
 *   may run `/trigger`, not `/function` or `/dialog`). It has `pause: false` (K28, GL21: a dialog
 *   that pauses must unpause on its action, or the pack does not load) and closes after the vote;
 * - after `seconds_per_plot`, or once every voter has voted, the votes from 1 to `highest` are
 *   added up (out-of-range values are left out, K25) and given to the builder on the points
 *   objective: the game's `most_points` objective, or `<ns>.msm_points` when it has none; the
 *   sum is said in the chat;
 * - after the last plot, the round ends (`most_points` names the winner).
 *
 * The macro's own `$(choice)` must reach the dialog as written, so the storage it reads holds the
 * text `$(choice)` under `choice` (a macro fills its lines once).
 *
 * Under `<ns>:msm_games/game/<path>/voting/`: `load`, `starting`, `player_in`, `second`,
 * `ready`, `time_up`, `begin`, `next`, `plot`, `judge`, `show` (the macro), `count`, `tally`,
 * `stop`. Storage `<ns>:msm_games/game/<path>/voting`.
 */
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { snbtOf } from '../../kit';
import { isRecord, num, objectiveName } from '../../shared-functions';
import { refOrUndefined } from '../names';
import type { MechanicLowering } from './index';
import {
  addGameIds,
  IdList,
  type MechanicIds,
  mechanicBuild,
  mechanicObjective,
  namesOf,
} from './kill-pair';
import {
  PLOTS_BUILDING_HOLDER,
  PLOTS_DEALT_HOLDER,
  plotObjective,
  plotsOf,
  plotViewSpot,
} from './plots';

/**
 * Whether the Game Studio offers `voting` and its lowering is real (B748).
 */
export const VOTING_LISTED = true;

/** A `voting` mechanic read, with its defaults and the schema's limits. */
export interface VotingSettings {
  readonly highest: number;
  readonly secondsPerPlot: number;
  readonly skipOwn: boolean;
}

/** Reads a `voting` mechanic. */
export function readVoting(mechanic: JsonObject): VotingSettings {
  return {
    highest: Math.min(10, Math.max(2, Math.trunc(num(mechanic.highest, 5)))),
    secondsPerPlot: Math.min(120, Math.max(5, Math.trunc(num(mechanic.seconds_per_plot, 20)))),
    skipOwn: mechanic.skip_own !== false,
  };
}

/** The vote trigger: `<ns>.msm_vote`. */
export const voteTrigger = (namespace: string): string => mechanicObjective(namespace, 'vote');

/** The trigger a builder says they are done with: `<ns>.msm_built`. */
export const builtTrigger = (namespace: string): string => mechanicObjective(namespace, 'built');

/** The points objective of a game without a `most_points` win: `<ns>.msm_points`. */
export const ownPointsObjective = (namespace: string): string =>
  mechanicObjective(namespace, 'points');

/** The objective the votes are added to: the game's first `most_points` win's, else its own. */
export function pointsObjectiveOf(
  wins: readonly JsonObject[],
  namespace: string,
): { readonly objective: string; readonly own: boolean } {
  for (const win of wins) {
    if (win.type !== 'most_points') continue;
    const ref = refOrUndefined(win.objective);
    if (ref !== undefined) return { objective: objectiveName(ref), own: false };
  }
  return { objective: ownPointsObjective(namespace), own: true };
}

/** The holder of whether plots are being judged (1) or built (0). */
export const VOTE_ON_HOLDER = 'vote_on';

/** The holder of the plot being judged (1 to the plots dealt). */
export const VOTE_PLOT_HOLDER = 'vote_plot';

/** The holder of the last plot's sum of votes. */
export const VOTE_SUM_HOLDER = 'vote_sum';

/** The vote dialog of a plot, as SNBT, with `$(plot)`, `$(count)` and `$(choice)` left in. */
export const voteDialog = (namespace: string, settings: VotingSettings): string =>
  snbtOf(voteDialogData(namespace, settings));

/** The vote dialog of a plot, as data, with `$(plot)`, `$(count)` and `$(choice)` left in. */
export function voteDialogData(namespace: string, settings: VotingSettings): JsonObject {
  const options: Json[] = Array.from({ length: settings.highest }, (_unused, i) => ({
    id: String(i + 1),
    display: { text: String(i + 1) },
    ...(i === 0 ? { initial: true } : {}),
  }));
  return {
    type: 'minecraft:multi_action',
    title: { text: 'Plot $(plot) of $(count)' },
    body: {
      type: 'minecraft:plain_message',
      contents: {
        text: `How good is this build? 1 is the lowest, ${settings.highest} the highest.`,
      },
    },
    inputs: [
      {
        type: 'minecraft:single_option',
        key: 'choice',
        label: { text: 'Your vote' },
        options,
      },
    ],
    actions: [
      {
        label: { text: 'Vote' },
        action: {
          type: 'minecraft:dynamic/run_command',
          template: `trigger ${voteTrigger(namespace)} set $(choice)`,
        },
      },
    ],
    can_close_with_escape: true,
    pause: false,
    after_action: 'close',
  };
}

/** Lowers the `voting` mechanic; nothing when the game has no plots to judge. */
export const lowerVoting: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { names, form, game } = build;
  const plots = plotsOf(game.mechanics);
  if (plots === undefined) return [];
  const settings = readVoting(mechanic);
  const ns = game.namespace;
  const vote = voteTrigger(ns);
  const built = builtTrigger(ns);
  const plot = plotObjective(ns);
  const points = pointsObjectiveOf(game.wins, ns);
  const objective = names.objective;
  const holder = names.holder;
  const storage = build.storage('voting');
  const fn = (name: string): string => `voting/${name}`;
  const run = (name: string): string => build.run(fn(name));
  const inTag = names.tag('in');
  const judged = names.tag('judged');
  const players = `@a[tag=${inTag}]`;
  const voters = settings.skipOwn ? `@a[tag=${inTag},tag=!${judged}]` : players;
  const voted = (filter: string): string =>
    `${filter.slice(0, -1)},scores={${vote}=1..${settings.highest}}]`;

  const load = [
    form('objective_add', { objective: vote, criterion: 'trigger' }),
    form('objective_add', { objective: built, criterion: 'trigger' }),
    ...(points.own
      ? [form('objective_add', { objective: points.objective, criterion: 'dummy' })]
      : []),
  ];
  const starting = [
    build.setHolder(VOTE_ON_HOLDER, 0),
    build.setHolder(VOTE_PLOT_HOLDER, 0),
    form('tag_remove', { entities: '@a', tag: judged }),
    ...(points.own ? [form('score_reset', { holders: '@a', objective: points.objective })] : []),
  ];
  const playerIn = [
    form('score_set', { holders: '@s', objective: built, score: 0 }),
    form('score_enable', { holders: '@s', objective: built }),
    build.tell('@s', [
      { text: 'When your build is done, type ' },
      { text: `/trigger ${built}`, color: 'yellow' },
      { text: ' (judging starts once every builder is done, or when the time is up).' },
    ]),
  ];
  const second = [
    build.ifHolder(VOTE_ON_HOLDER, '0', run('ready')),
    build.ifHolder(VOTE_ON_HOLDER, '1', run('count')),
  ];
  // Everyone building is done: judging starts before the time is up.
  const ready = [
    ...build.count('vote_builders', `@a[tag=${inTag},scores={${plot}=1..}]`),
    ...build.count('vote_done', `@a[tag=${inTag},scores={${plot}=1..,${built}=1..}]`),
    form('if_score_if_score_run', {
      holder: holder('vote_builders'),
      objective,
      range: '1..',
      holder_2: holder('vote_done'),
      objective_2: objective,
      range_2: '1..',
      command: form('if_score_compare_run', {
        holder: holder('vote_done'),
        objective,
        comparison: '>=',
        holder_2: holder('vote_builders'),
        objective_2: objective,
        command: run('begin'),
      }),
    }),
  ];
  const timeUp = [build.ifHolder(VOTE_ON_HOLDER, '0', run('begin'))];
  const begin = [
    build.setHolder(VOTE_ON_HOLDER, 1),
    build.setHolder(VOTE_PLOT_HOLDER, 0),
    build.setHolder(PLOTS_BUILDING_HOLDER, 0),
    form('game_mode', { game_mode: 'adventure', players }),
    build.say('@a', 'Building is over: now everyone judges each plot in turn.'),
    run('next'),
  ];
  const next = [
    form('score_add', { holders: holder(VOTE_PLOT_HOLDER), objective, score: 1 }),
    form('if_score_compare_run', {
      holder: holder(VOTE_PLOT_HOLDER),
      objective,
      comparison: '>',
      holder_2: holder(PLOTS_DEALT_HOLDER),
      objective_2: objective,
      command: build.run('end'),
    }),
    form('unless_score_compare_run', {
      holder: holder(VOTE_PLOT_HOLDER),
      objective,
      comparison: '>',
      holder_2: holder(PLOTS_DEALT_HOLDER),
      objective_2: objective,
      command: run('plot'),
    }),
  ];
  const plotLines = [
    form('tag_remove', { entities: '@a', tag: judged }),
    form('as_if_score_compare_run', {
      entities: players,
      holder: '@s',
      objective: plot,
      comparison: '=',
      holder_2: holder(VOTE_PLOT_HOLDER),
      objective_2: objective,
      command: form('tag_add', { entities: '@s', tag: judged }),
    }),
    ...build.count('vote_builder', `@a[tag=${judged}]`),
    build.ifHolder('vote_builder', '1..', run('judge')),
    build.ifHolder('vote_builder', '0', run('next')),
  ];
  const judge = [
    form('score_reset', { holders: '@a', objective: vote }),
    form('score_enable', { holders: voters, objective: vote }),
    build.setHolder('vote_left', settings.secondsPerPlot),
    ...Array.from({ length: plots.count }, (_unused, i) => {
      const [x, y, z] = plotViewSpot(plots, i + 1);
      return build.ifHolder(
        VOTE_PLOT_HOLDER,
        String(i + 1),
        form('in_run', {
          dimension: game.dimension,
          command: form('teleport', { entities: players, x, y, z }),
        }),
      );
    }),
    build.tell('@a', [
      { text: 'Judging the plot of ' },
      { selector: `@a[tag=${judged}]` },
      { text: `: vote from 1 to ${settings.highest}.` },
    ]),
    form('store_result_storage_run', {
      storage,
      nbt_path: 'plot',
      scale: 1,
      command: form('score_get', { holder: holder(VOTE_PLOT_HOLDER), objective }),
    }),
    form('store_result_storage_run', {
      storage,
      nbt_path: 'count',
      scale: 1,
      command: form('score_get', { holder: holder(PLOTS_DEALT_HOLDER), objective }),
    }),
    form('storage_set_value', { storage, nbt_path: 'choice', nbt: JSON.stringify('$(choice)') }),
    form('function_with_storage', { function: build.names.fn(fn('show')), storage }),
  ];
  const show = [`$${form('dialog_show', { players: voters, dialog: voteDialog(ns, settings) })}`];
  const count = [
    form('score_remove', { holders: holder('vote_left'), objective, score: 1 }),
    ...build.count('vote_voters', voters),
    ...build.count('vote_cast', voted(voters)),
    form('if_score_compare_run', {
      holder: holder('vote_cast'),
      objective,
      comparison: '>=',
      holder_2: holder('vote_voters'),
      objective_2: objective,
      command: build.setHolder('vote_left', 0),
    }),
    build.ifHolder('vote_left', '..0', run('tally')),
  ];
  const tally = [
    build.setHolder(VOTE_SUM_HOLDER, 0),
    form('as_run', {
      entities: voted(voters),
      command: form('score_operation', {
        holders: holder(VOTE_SUM_HOLDER),
        objective,
        score_operation: '+=',
        holder_2: '@s',
        objective_2: vote,
      }),
    }),
    form('score_operation', {
      holders: `@a[tag=${judged}]`,
      objective: points.objective,
      score_operation: '+=',
      holder_2: holder(VOTE_SUM_HOLDER),
      objective_2: objective,
    }),
    build.tell('@a', [
      { selector: `@a[tag=${judged}]` },
      { text: ' got ' },
      { score: { name: holder(VOTE_SUM_HOLDER), objective } },
      { text: ' points for their plot.' },
    ]),
    form('score_reset', { holders: '@a', objective: vote }),
    run('next'),
  ];
  const stop = [
    build.setHolder(VOTE_ON_HOLDER, 0),
    form('tag_remove', { entities: '@a', tag: judged }),
    form('score_reset', { holders: '@a', objective: vote }),
  ];

  return [
    ...build.loadFiles(fn('load'), load),
    build.file(fn('starting'), starting),
    build.onHook('starting', fn('starting')),
    build.file(fn('player_in'), playerIn),
    build.onHook('player_in', fn('player_in')),
    build.file(fn('second'), second),
    build.onHook('second', fn('second')),
    build.file(fn('ready'), ready),
    build.file(fn('time_up'), timeUp),
    build.file(fn('begin'), begin),
    build.file(fn('next'), next),
    build.file(fn('plot'), plotLines),
    build.file(fn('judge'), judge),
    build.file(fn('show'), show),
    build.file(fn('count'), count),
    build.file(fn('tally'), tally),
    build.file(fn('stop'), stop),
    build.onHook('ended', fn('stop')),
    build.onHook('stopped', fn('stop')),
  ];
};

/** Whether a game's mechanics hold a `voting` that lowers (it needs `plots`). */
export const votingLowers = (mechanics: readonly JsonObject[]): boolean =>
  mechanics.some((one) => one.type === 'voting') && plotsOf(mechanics) !== undefined;

/** The game function the round's time-up runs when building ends by the clock. */
export const VOTING_TIME_UP = 'voting/time_up';

/** The ids the `voting` mechanic of a game writes. */
export const votingGeneratedIds: MechanicIds = (_mechanic, element) => {
  const names = namesOf(element);
  const data = isRecord(element.data) ? element.data : {};
  const mechanics = (Array.isArray(data.mechanics) ? data.mechanics : []).filter(isRecord);
  if (plotsOf(mechanics) === undefined) return {};
  const round = isRecord(data.round) ? data.round : {};
  const wins = (Array.isArray(round.win) ? round.win : []).filter(isRecord);
  const points = pointsObjectiveOf(wins, names.namespace);
  const list = addGameIds(
    new IdList(),
    names,
    [
      'load',
      'starting',
      'player_in',
      'second',
      'ready',
      'time_up',
      'begin',
      'next',
      'plot',
      'judge',
      'show',
      'count',
      'tally',
      'stop',
    ].map((name) => `voting/${name}`),
    ['starting', 'player_in', 'second', 'ended', 'stopped'],
    true,
  )
    .add('objective', voteTrigger(names.namespace), builtTrigger(names.namespace))
    .add('tag', names.tag('judged'));
  if (points.own) list.add('objective', points.objective);
  return list.done();
};
