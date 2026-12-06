/**
 * The mechanic `selling` of `msm:game` (ADR 0132 D12; B888, the B880 spike's K40 and limits GL31,
 * GL40): items sold for money (Prison).
 *
 * A sale takes every priced item a player holds and adds what they are worth to the money
 * objective (`money`, a project objective): each item by `execute store result score ... run clear
 * @s <item>` (the count taken), times its price. The ways to sell, any of them:
 *
 * - `trigger`: `/trigger <ns>.msm_sell` (B882's contract: set 1), handed over each tick and enabled
 *   again after each use;
 * - `area`: standing in the sell area (one of the project's areas, its own tag), checked once a
 *   second (GL31: every tick costs 0.7 ms with 20 players in it);
 * - `person`: using or hitting a trader who stands still at `person` (a villager that does nothing,
 *   with an `interaction` box over it that takes the click; the box is made again after each use,
 *   which clears its memory of the player, as the `shop`'s menus do).
 *
 * Money shows where `shows` says: the sidebar or under names (the objective shown there when a round
 * starts), and the action bar, sent as each player once a second (GL40).
 *
 * Functions under `<ns>:msm_games/game/<path>/selling/`:
 *
 * - `load` (every load): the sell trigger, the prices as holders of the game's objective;
 * - `join` (hook `player_in`, as each player): their money set to 0 if they have none, the trigger
 *   enabled;
 * - `sell` (as a player): the sale; `#<path>.got` holds what it made, and a sale that made money says
 *   so;
 * - `by_trigger`, `by_person` (as the player): a sale asked for, and a line when there was nothing to
 *   sell;
 * - `tick` (hook `tick`, with the trigger or a trader): the trigger's and the trader's uses;
 * - `second` (hook `second`, with the area or the action bar): the area's sales, the money above the
 *   hotbar;
 * - `start` (hook `starting`): money shown, the trader made; `stop` (hooks `ended`, `stopped`, with a
 *   trader): the trader taken away; the slots money shows in are emptied by the round's own
 *   `hand_back` (an endless game's when it is stopped; {@link sellingDisplaySlots}, B903);
 * - `person`, `remake` (as the trader's box): who used it, and the box made again.
 */
import type { JsonObject, OutputFile } from '@msm/plugin-api';
import { areaTag, blockPos, isRecord, num } from '../../shared-functions';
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
import { moneyObjective } from './ranks';

/**
 * Whether the Game Studio offers `selling` and its lowering is real: `true` since B888.
 */
export const SELLING_LISTED = true;

/** A way to sell. */
export type SellWay = 'trigger' | 'area' | 'person';

/** Where money shows. */
export type MoneyShows = 'sidebar' | 'below_name' | 'action_bar';

/** One item's price. */
export interface ItemPriceSettings {
  readonly item: string;
  readonly price: number;
}

/** A `selling` mechanic, with its defaults. */
export interface SellingSettings {
  readonly prices: readonly ItemPriceSettings[];
  /** The money's `msm:objective` id, or `undefined` (the check reports it). */
  readonly money: string | undefined;
  readonly ways: readonly SellWay[];
  readonly area: string | undefined;
  readonly person: readonly [number, number, number] | undefined;
  readonly shows: readonly MoneyShows[];
}

const ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;
const WAYS: readonly SellWay[] = ['trigger', 'area', 'person'];
const SHOWS: readonly MoneyShows[] = ['sidebar', 'below_name', 'action_bar'];

/** Reads a `selling` mechanic. */
export function readSelling(mechanic: JsonObject): SellingSettings {
  const prices = (Array.isArray(mechanic.prices) ? mechanic.prices : []).flatMap((one) =>
    isRecord(one) && typeof one.item === 'string' && ID.test(one.item)
      ? [{ item: one.item, price: Math.min(1000000, Math.max(1, Math.trunc(num(one.price, 1)))) }]
      : [],
  );
  const ways = [
    ...new Set(
      (Array.isArray(mechanic.ways) ? mechanic.ways : []).filter((one): one is SellWay =>
        WAYS.includes(one as SellWay),
      ),
    ),
  ];
  const shows = [
    ...new Set(
      (Array.isArray(mechanic.shows) ? mechanic.shows : []).filter((one): one is MoneyShows =>
        SHOWS.includes(one as MoneyShows),
      ),
    ),
  ];
  const area = refOrUndefined(mechanic.area);
  return {
    prices,
    money: refOrUndefined(mechanic.money),
    ways: ways.length === 0 ? ['trigger'] : ways,
    area,
    person: Array.isArray(mechanic.person) ? blockPos(mechanic.person) : undefined,
    shows,
  };
}

/**
 * The display slots a `selling` mechanic fills when a round starts (`shows` but the action bar), so
 * the round's `hand_back` can empty them (B903); none without a price, as nothing is lowered.
 */
export function sellingDisplaySlots(mechanic: JsonObject): MoneyShows[] {
  const settings = readSelling(mechanic);
  if (settings.prices.length === 0) return [];
  return settings.shows.filter((slot) => slot !== 'action_bar');
}

/** The trigger players sell with: `<ns>.msm_sell` (B882's contract: set 1). */
export const sellTrigger = (namespace: string): string => mechanicObjective(namespace, 'sell');

/** The tag of the trader's box below the game's tags. */
const SELLER_TAG = 'selling.trader';
/** The tag of the trader's look below the game's tags. */
const SELLER_LOOK_TAG = 'selling.trader_look';
/** The tag of a player who used the trader this tick. */
const SELLING_TAG = 'selling.by';

/** The trader's box over the villager: a block wide, two high, answering a click. */
const BOX_DATA = (tag: string): string =>
  `{Tags:[${JSON.stringify(tag)}],width:1.0f,height:2.0f,response:1b}`;

/** A price's name as a holder of the game's objective: `#<path>.price<i>`. */
const priceHolder = (i: number): string => `price${i}`;

/** Lowers the `selling` mechanic. */
export const lowerSelling: MechanicLowering = (mechanic, context): OutputFile[] => {
  const settings = readSelling(mechanic);
  if (settings.prices.length === 0) return [];
  const build = mechanicBuild(context);
  const { game, names } = build;
  const objective = names.objective;
  const money = moneyObjective(game.namespace, game.mechanics);
  const trigger = sellTrigger(game.namespace);
  const byTrigger = settings.ways.includes('trigger');
  const byArea = settings.ways.includes('area') && settings.area !== undefined;
  const byPerson = settings.ways.includes('person') && settings.person !== undefined;
  const got = names.holder('got');
  const sold = names.holder('sold');
  const inGame = (command: string): string =>
    build.form('in_run', { dimension: game.dimension, command });
  const nothing = build.say('@s', 'You have nothing to sell here.');
  const ifNothing = build.form('if_score_run', {
    holder: got,
    objective,
    range: '0',
    command: nothing,
  });

  const load = [
    build.form('objective_add', { objective: trigger, criterion: 'trigger' }),
    // Without a project objective for the money (the check reports it), the game's own.
    ...(settings.money === undefined
      ? [build.form('objective_add', { objective: money, criterion: 'dummy' })]
      : []),
    ...settings.prices.flatMap((one, i) =>
      one.price === 1
        ? []
        : [
            build.form('score_set', {
              holders: names.holder(priceHolder(i)),
              objective,
              score: one.price,
            }),
          ],
    ),
  ];
  const sell = [build.form('score_set', { holders: got, objective, score: 0 })];
  settings.prices.forEach((one, i) => {
    sell.push(
      build.form('store_result_score_run', {
        holder: sold,
        objective,
        command: build.form('clear_all', { players: '@s', item_predicate: one.item }),
      }),
    );
    if (one.price !== 1) {
      sell.push(
        build.form('score_operation', {
          holders: sold,
          objective,
          score_operation: '*=',
          holder_2: names.holder(priceHolder(i)),
          objective_2: objective,
        }),
      );
    }
    sell.push(
      build.form('score_operation', {
        holders: got,
        objective,
        score_operation: '+=',
        holder_2: sold,
        objective_2: objective,
      }),
    );
  });
  sell.push(
    build.form('score_operation', {
      holders: '@s',
      objective: money,
      score_operation: '+=',
      holder_2: got,
      objective_2: objective,
    }),
    build.form('if_score_run', {
      holder: got,
      objective,
      range: '1..',
      command: build.form('tellraw', {
        players: '@s',
        text: JSON.stringify([
          { text: 'Sold for ' },
          { score: { name: got, objective } },
          { text: '.' },
        ]),
      }),
    }),
  );

  const files: OutputFile[] = [
    ...build.loadFiles('selling/load', load),
    build.file('selling/sell', sell),
    build.file('selling/join', [
      build.form('score_add', { holders: '@s', objective: money, score: 0 }),
      build.form('score_enable', { holders: '@s', objective: trigger }),
    ]),
    build.onHook('player_in', 'selling/join'),
  ];

  const tick: string[] = [];
  if (byTrigger) {
    tick.push(
      build.form('as_run', {
        entities: `@a[scores={${trigger}=1..}]`,
        command: build.run('selling/by_trigger'),
      }),
    );
    files.push(
      build.file('selling/by_trigger', [
        build.form('score_set', { holders: '@s', objective: trigger, score: 0 }),
        build.form('score_enable', { holders: '@s', objective: trigger }),
        build.run('selling/sell'),
        ifNothing,
      ]),
    );
  }

  const start: string[] = [];
  for (const slot of settings.shows) {
    if (slot === 'action_bar') continue;
    start.push(build.form('objective_display', { slot, objective: money }));
  }
  const stop: string[] = [];
  if (byPerson) {
    const [x, y, z] = settings.person as readonly [number, number, number];
    const box = names.tag(SELLER_TAG);
    const look = names.tag(SELLER_LOOK_TAG);
    const by = names.tag(SELLING_TAG);
    const gone = [
      inGame(build.form('kill', { entities: `@e[type=minecraft:interaction,tag=${box}]` })),
      inGame(build.form('kill', { entities: `@e[type=minecraft:villager,tag=${look}]` })),
    ];
    start.push(
      ...gone,
      inGame(
        build.form('summon_trader', {
          x: x + 0.5,
          y,
          z: z + 0.5,
          tag: look,
          profession: 'minecraft:none',
          villager_type: 'minecraft:plains',
          offers: '',
        }),
      ),
      inGame(
        build.form('summon_with_data', {
          entity_type: 'minecraft:interaction',
          x: x + 0.5,
          y,
          z: z + 0.5,
          entity_data: BOX_DATA(box),
        }),
      ),
    );
    stop.push(...gone);
    tick.push(
      build.form('as_at_run', {
        entities: `@e[type=minecraft:interaction,tag=${box}]`,
        anchor: '@s',
        command: build.run('selling/person'),
      }),
    );
    files.push(
      build.file('selling/person', [
        build.form('on_attacker_run', {
          command: build.form('tag_add', { entities: '@s', tag: by }),
        }),
        build.form('on_target_run', {
          command: build.form('tag_add', { entities: '@s', tag: by }),
        }),
        build.form('if_entity_run', {
          entities: `@a[tag=${by}]`,
          command: build.run('selling/remake'),
        }),
        build.form('as_run', {
          entities: `@a[tag=${by}]`,
          command: build.run('selling/by_person'),
        }),
      ]),
      build.file('selling/remake', [
        build.form('summon_with_data', {
          entity_type: 'minecraft:interaction',
          x: '~',
          y: '~',
          z: '~',
          entity_data: BOX_DATA(box),
        }),
        build.form('kill', { entities: '@s' }),
      ]),
      build.file('selling/by_person', [
        build.form('tag_remove', { entities: '@s', tag: by }),
        build.run('selling/sell'),
        ifNothing,
      ]),
    );
  }

  const second: string[] = [];
  if (byArea) {
    second.push(
      build.form('as_run', {
        entities: `@a[tag=${areaTag(settings.area as string)}]`,
        command: build.run('selling/sell'),
      }),
    );
  }
  if (settings.shows.includes('action_bar')) {
    second.push(
      build.form('as_run', {
        entities: `@a[tag=${names.tag('in')}]`,
        command: build.form('actionbar', {
          players: '@s',
          text: JSON.stringify([{ text: 'Money: ' }, { score: { name: '@s', objective: money } }]),
        }),
      }),
    );
  }

  if (tick.length > 0)
    files.push(build.file('selling/tick', tick), build.onHook('tick', 'selling/tick'));
  if (second.length > 0) {
    files.push(build.file('selling/second', second), build.onHook('second', 'selling/second'));
  }
  if (start.length > 0) {
    files.push(build.file('selling/start', start), build.onHook('starting', 'selling/start'));
  }
  if (stop.length > 0) {
    files.push(
      build.file('selling/stop', stop),
      build.onHook('ended', 'selling/stop'),
      build.onHook('stopped', 'selling/stop'),
    );
  }
  return files;
};

/** The ids the `selling` mechanic writes, for `gamesGeneratedIds`. */
export const sellingGeneratedIds: MechanicIds = (mechanic, element) => {
  const settings = readSelling(mechanic);
  if (settings.prices.length === 0) return {};
  const names = namesOf(element);
  const byTrigger = settings.ways.includes('trigger');
  const byArea = settings.ways.includes('area') && settings.area !== undefined;
  const byPerson = settings.ways.includes('person') && settings.person !== undefined;
  const functions = ['selling/load', 'selling/sell', 'selling/join'];
  const hooks = ['player_in'];
  if (byTrigger) functions.push('selling/by_trigger');
  if (byPerson) functions.push('selling/person', 'selling/remake', 'selling/by_person');
  if (byTrigger || byPerson) {
    functions.push('selling/tick');
    hooks.push('tick');
  }
  if (byArea || settings.shows.includes('action_bar')) {
    functions.push('selling/second');
    hooks.push('second');
  }
  if (byPerson || settings.shows.some((one) => one !== 'action_bar')) {
    functions.push('selling/start');
    hooks.push('starting');
  }
  if (byPerson) {
    functions.push('selling/stop');
    hooks.push('ended', 'stopped');
  }
  const list = addGameIds(new IdList(), names, functions, hooks, true).add(
    'objective',
    sellTrigger(names.namespace),
  );
  if (settings.money === undefined)
    list.add('objective', mechanicObjective(names.namespace, 'money'));
  if (byPerson) {
    list.add('tag', names.tag(SELLER_TAG), names.tag(SELLER_LOOK_TAG), names.tag(SELLING_TAG));
  }
  return list.done();
};
