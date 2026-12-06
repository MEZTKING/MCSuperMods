/**
 * The mechanic `ranks` of `msm:game` (ADR 0132 D12; B888, the B880 spike's K41 and limit GL35):
 * ranks bought with the `selling` mechanic's money by `/trigger <ns>.msm_rankup` (Prison).
 *
 * A player's rank is a score, `<ns>.msm_rank`, the rank's index from 0 (everyone starts at the
 * first, which costs nothing). `/trigger <ns>.msm_rankup` buys the next rank when the player has
 * its price: the price is taken from the money, the rank goes up, everyone is told, the rank's kit
 * (if it has one) is given, and at the last rank with `last: free` the player is sent to `free_at`
 * with a title. Below the price the player is told what the next rank costs; at the last rank,
 * that there is none. The rank is shown under the player's name by a fixed number format on the
 * rank objective (`below_name`, K41): a team prefix would collide with a game's teams and players
 * cannot be ridden (GL35). When the `selling` mechanic shows money under names too, that slot is
 * the money's and the rank is said in chat only (the check says so).
 *
 * Functions under `<ns>:msm_games/game/<path>/ranks/`:
 *
 * - `load` (every load): the rank objective and the rank-up trigger;
 * - `start` (hook `starting`): the rank objective shown under names;
 * - `join` (hook `player_in`, as each player): the rank set to the first if the player has none,
 *   the trigger enabled, the rank shown (`show`);
 * - `tick` (hook `tick`): a player who used the trigger is handed to `by_trigger`;
 * - `by_trigger` and `up` (as the player): the trigger enabled again; the next rank bought or
 *   refused;
 * - `to/<i>` (as the player): rank `i` reached;
 * - `show` (as the player): the rank's name and colour under the name.
 */
import type { JsonObject, OutputFile } from '@msm/plugin-api';
import { blockPos, isRecord, num, objectiveName, str } from '../../shared-functions';
import { kitGiveFunction, refOrUndefined } from '../names';
import type { MechanicLowering } from './index';
import {
  addGameIds,
  IdList,
  type MechanicIds,
  mechanicBuild,
  mechanicObjective,
  namesOf,
} from './kill-pair';

/**
 * Whether the Game Studio offers `ranks` and its lowering is real: `true` since B888.
 */
export const RANKS_LISTED = true;

/** One rank, with its defaults. */
export interface RankSettings {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly colour: string;
  readonly kit: string | undefined;
}

/** A `ranks` mechanic, with its defaults. */
export interface RanksSettings {
  readonly ranks: readonly RankSettings[];
  readonly last: 'nothing' | 'free';
  readonly freeAt: readonly [number, number, number] | undefined;
}

const RANK_ID = /^[a-z0-9_]+$/;

/** Reads a `ranks` mechanic: ranks with an id that makes no name, or a second of one id, are left out. */
export function readRanks(mechanic: JsonObject): RanksSettings {
  const seen = new Set<string>();
  const ranks: RankSettings[] = [];
  for (const one of Array.isArray(mechanic.ranks) ? mechanic.ranks : []) {
    if (!isRecord(one)) continue;
    const id = str(one.id, '');
    if (!RANK_ID.test(id) || seen.has(id)) continue;
    seen.add(id);
    ranks.push({
      id,
      name: str(one.name, '') || id,
      price: ranks.length === 0 ? 0 : Math.max(0, Math.trunc(num(one.price, 0))),
      colour: str(one.colour, 'white'),
      kit: refOrUndefined(one.kit),
    });
  }
  const last = mechanic.last === 'free' ? 'free' : 'nothing';
  return {
    ranks,
    last,
    freeAt: Array.isArray(mechanic.free_at) ? blockPos(mechanic.free_at) : undefined,
  };
}

/** The objective a player's rank is kept on: `<ns>.msm_rank` (B882's contract: the rank's index). */
export const rankObjective = (namespace: string): string => mechanicObjective(namespace, 'rank');

/** The trigger players rank up with: `<ns>.msm_rankup`. */
export const rankupTrigger = (namespace: string): string => mechanicObjective(namespace, 'rankup');

/**
 * The objective a game's money is kept on: its `selling` mechanic's `money` objective, or
 * `<ns>.msm_money` when it names none (the check reports a ranks without selling).
 */
export function moneyObjective(namespace: string, mechanics: readonly JsonObject[]): string {
  const selling = mechanics.find((one) => one.type === 'selling');
  const money = selling === undefined ? undefined : refOrUndefined(selling.money);
  return money === undefined ? mechanicObjective(namespace, 'money') : objectiveName(money);
}

/** Whether the game's `selling` shows money under names (the rank is then not shown there). */
export const moneyUnderNames = (mechanics: readonly JsonObject[]): boolean => {
  const selling = mechanics.find((one) => one.type === 'selling');
  return Array.isArray(selling?.shows) && selling.shows.includes('below_name');
};

/**
 * The display slots the game's `ranks` fill when a round starts: `below_name` when the ranks are
 * shown there (not when money is), so the round's `hand_back` can empty it (B903).
 */
export function ranksDisplaySlots(mechanics: readonly JsonObject[]): string[] {
  const ranks = mechanics.find((one) => one.type === 'ranks');
  if (ranks === undefined || readRanks(ranks).ranks.length === 0) return [];
  return moneyUnderNames(mechanics) ? [] : ['below_name'];
}

/** A rank's name as the number format shows it: `{"text":"Rank B","color":"aqua"}`. */
export const rankLook = (rank: RankSettings): string =>
  JSON.stringify(
    rank.colour === 'reset' ? { text: rank.name } : { text: rank.name, color: rank.colour },
  );

/** Lowers the `ranks` mechanic. */
export const lowerRanks: MechanicLowering = (mechanic, context): OutputFile[] => {
  const settings = readRanks(mechanic);
  const { ranks } = settings;
  if (ranks.length === 0) return [];
  const build = mechanicBuild(context);
  const { game } = build;
  const rank = rankObjective(game.namespace);
  const trigger = rankupTrigger(game.namespace);
  const money = moneyObjective(game.namespace, game.mechanics);
  const shown = !moneyUnderNames(game.mechanics);
  const ownMoney = money === mechanicObjective(game.namespace, 'money');
  const lastIndex = ranks.length - 1;
  const files: OutputFile[] = [];

  const show = ranks.map((one, i) =>
    build.form('if_score_run', {
      holder: '@s',
      objective: rank,
      range: String(i),
      command: build.form('score_number_format', {
        holders: '@s',
        objective: rank,
        number_format: `fixed ${rankLook(one)}`,
      }),
    }),
  );
  const up: string[] = [];
  ranks.forEach((one, i) => {
    if (i === 0) return;
    up.push(
      build.form('if_score_if_score_run', {
        holder: '@s',
        objective: rank,
        range: String(i - 1),
        holder_2: '@s',
        objective_2: money,
        range_2: `${one.price}..`,
        command: build.form('return_run', { command: build.run(`ranks/to/${i}`) }),
      }),
    );
  });
  up.push(
    build.form('if_score_run', {
      holder: '@s',
      objective: rank,
      range: `${lastIndex}..`,
      command: build.form('return_run', {
        command: build.say(
          '@s',
          settings.last === 'free' ? 'You are free already.' : 'You are at the last rank already.',
        ),
      }),
    }),
  );
  ranks.forEach((one, i) => {
    if (i === 0) return;
    up.push(
      build.form('if_score_run', {
        holder: '@s',
        objective: rank,
        range: String(i - 1),
        command: build.form('return_run', {
          command: build.say('@s', `Rank ${one.name} costs ${one.price}: sell more to rank up.`),
        }),
      }),
    );
  });
  ranks.forEach((one, i) => {
    if (i === 0) return;
    const free = i === lastIndex && settings.last === 'free';
    const to = [
      build.form('score_remove', { holders: '@s', objective: money, score: one.price }),
      build.form('score_set', { holders: '@s', objective: rank, score: i }),
      build.run('ranks/show'),
      build.form('tellraw', {
        players: '@a',
        text: JSON.stringify([
          { selector: '@s' },
          { text: free ? ` reached ${one.name} and is free!` : ` is now rank ${one.name}.` },
        ]),
      }),
      ...(one.kit === undefined ? [] : [build.runId(kitGiveFunction(one.kit))]),
    ];
    if (free) {
      const at = settings.freeAt;
      if (at !== undefined) {
        to.push(
          build.form('in_run', {
            dimension: game.dimension,
            command: build.form('teleport', {
              entities: '@s',
              x: at[0] + 0.5,
              y: at[1],
              z: at[2] + 0.5,
            }),
          }),
        );
      }
      to.push(
        build.form('title_title', {
          players: '@s',
          text: JSON.stringify({
            text: 'You are free!',
            color: one.colour === 'reset' ? 'white' : one.colour,
          }),
        }),
      );
    }
    files.push(build.file(`ranks/to/${i}`, to));
  });

  files.push(
    ...build.loadFiles('ranks/load', [
      build.form('objective_add', { objective: rank, criterion: 'dummy' }),
      build.form('objective_add', { objective: trigger, criterion: 'trigger' }),
      // Without a `selling` naming its money (the check reports it), the game's own.
      ...(ownMoney ? [build.form('objective_add', { objective: money, criterion: 'dummy' })] : []),
    ]),
    build.file('ranks/join', [
      build.form('score_add', { holders: '@s', objective: rank, score: 0 }),
      build.form('score_add', { holders: '@s', objective: money, score: 0 }),
      build.form('score_enable', { holders: '@s', objective: trigger }),
      build.run('ranks/show'),
    ]),
    build.file('ranks/show', show),
    build.file('ranks/tick', [
      build.form('as_run', {
        entities: `@a[scores={${trigger}=1..}]`,
        command: build.run('ranks/by_trigger'),
      }),
    ]),
    build.file('ranks/by_trigger', [
      build.form('score_set', { holders: '@s', objective: trigger, score: 0 }),
      build.form('score_enable', { holders: '@s', objective: trigger }),
      build.run('ranks/up'),
    ]),
    build.file('ranks/up', up),
    build.onHook('player_in', 'ranks/join'),
    build.onHook('tick', 'ranks/tick'),
  );
  if (shown) {
    files.push(
      build.file('ranks/start', [
        build.form('objective_display', { slot: 'below_name', objective: rank }),
      ]),
      build.onHook('starting', 'ranks/start'),
    );
  }
  return files;
};

/** The ids the `ranks` mechanic writes, for `gamesGeneratedIds`. */
export const ranksGeneratedIds: MechanicIds = (mechanic, element) => {
  const { ranks } = readRanks(mechanic);
  if (ranks.length === 0) return {};
  const names = namesOf(element);
  const data = isRecord(element.data) ? element.data : {};
  const mechanics = (Array.isArray(data.mechanics) ? data.mechanics : []).filter(isRecord);
  const shown = !moneyUnderNames(mechanics);
  const functions = [
    'ranks/load',
    'ranks/join',
    'ranks/show',
    'ranks/tick',
    'ranks/by_trigger',
    'ranks/up',
    ...ranks.slice(1).map((_one, i) => `ranks/to/${i + 1}`),
    ...(shown ? ['ranks/start'] : []),
  ];
  const hooks = ['player_in', 'tick', ...(shown ? ['starting'] : [])];
  const list = addGameIds(new IdList(), names, functions, hooks, true).add(
    'objective',
    rankObjective(names.namespace),
    rankupTrigger(names.namespace),
  );
  const money = moneyObjective(names.namespace, mechanics);
  if (money === mechanicObjective(names.namespace, 'money')) list.add('objective', money);
  return list.done();
};
