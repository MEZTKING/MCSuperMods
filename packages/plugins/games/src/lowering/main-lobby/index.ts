/**
 * The lowering of `msm:main_lobby` (ADR 0132 D10, E2 to E4; B886, the B880 spike's K44 and K45):
 * several games in one mod behind one lobby. One game plays at a time: every listed game starts
 * held (its `behind` is written by the main lobby's expander, `expander.ts`, and its own lowering
 * holds it, B883's `held.ts`), and the main lobby runs the chosen game's `choose` and `start`,
 * then its `release` once the round is over.
 *
 * Functions under `<ns>:msm_games/main_lobby/<path>/` (names in `model.ts`):
 *
 * - `load` (every load; the plugin's load tag): the objective, the triggers and statistic of the
 *   way players choose, the board; `first_load` once: nothing chosen, the first visit;
 * - `tick` (the plugin's tick tag): while no game is chosen, `waiting`: a player whose visit number
 *   is not the main lobby's (the first join, or back after missing a round) `arrive`s at the spawn
 *   in adventure mode, the lobby's area keeps its players, the menu is read, and each second
 *   `second` runs: the building, how many are here, and the way players choose;
 * - choosing (`choose`): `walk`, each game's pad by the area's own tag (`<ns>.area.<pad>`), counted
 *   once a second; once anyone stands on a pad the seconds of {@link PICK_SECONDS} run, and the pad
 *   with the most players then wins (a tie keeps the first); `menu`, a carrot on a stick drawn as a
 *   compass (`menu_item` fragment, GL36) kept in a hotbar slot while in the lobby opens a dialog of
 *   the games whose buttons run `/trigger <ns>.msm_pick set <n>`, and the first pick chooses;
 *   `vote`, a dialog with one choice (`single_option`) and a `dynamic/run_command` button
 *   `trigger <ns>.msm_game_vote set $(choice)` shown to everyone once anyone is here, counted when
 *   `vote_seconds` run out (a tie, or no vote, keeps the first); `in_order`, the next game after
 *   {@link PICK_SECONDS};
 * - `game/<n>/choose`: the game is chosen (`#<path>.chosen` is its number), the menu items are
 *   taken back, the board is hidden, then the game's own `choose` and `start` run: the game's own
 *   lobby and its rules (fewest players, ready) take over, and a game started by a command starts;
 * - `game/<n>/back` (added to the game's `lobby` hook, which a round runs once it is over: after
 *   `ended` and the winners' seconds, after `stopped`, at the end of a match, or when a countdown
 *   stopped for too few players): when that game is the chosen one, `game/<n>/over` holds it again
 *   (its `release`) and everyone comes back (`open`), or with `after_round: next_in_order` the next
 *   game in the list is chosen at once;
 * - a player who joins while a game is chosen is that game's: its own late-join rule says whether
 *   they watch or wait (B883, K45).
 *
 * Every command line comes from `target.commands.forms` (and the menu item from
 * `commands.fragments`, the dialogs' parts from `dataForms`); a main lobby with no game lowers
 * nothing but its load.
 */
import type { Element, Json, JsonObject, OutputFile, TargetFacts } from '@msm/plugin-api';
import { fillDataForm } from '../game/mechanics/kill-pair';
import { fillFragment } from '../game/mechanics/tracker';
import { snbtOf } from '../kit';
import {
  areaTag,
  dotted,
  fillForm,
  functionFile,
  gamesFunctionId,
  hookTagFile,
  type SharedContribution,
  sharedFunctionFiles,
  splitId,
  textComponent,
} from '../shared-functions';
import {
  MAIN_LOBBY_DIMENSION,
  type MainLobbyModel,
  type MainLobbyNames,
  mainLobbyNames,
  PICK_SECONDS,
  readMainLobby,
} from './model';

export {
  BOARD_OBJECTIVE_PREFIX,
  DEFAULT_MENU_NAME,
  DEFAULT_MENU_SLOT,
  DEFAULT_VOTE_SECONDS,
  type MainLobbyChoose,
  type MainLobbyGameModel,
  type MainLobbyModel,
  type MainLobbyNames,
  mainLobbyNames,
  PICK_SECONDS,
  readMainLobby,
} from './model';

/**
 * The per-player round score of a game listed on a main lobby, `<ns>.msm_round.<path>` with the
 * path's `/` as `.`: each game behind a main lobby keeps its players' round numbers there in place
 * of the shared `<ns>.msm_game` (K44: one game's round number made another's `late` fire). The
 * game's validator reserves the prefix `msm_round.`.
 */
export function gameRoundObjective(namespace: string, gamePath: string): string {
  return `${namespace}.msm_round.${dotted(gamePath)}`;
}

/** A game's own function `<gns>:msm_games/game/<gpath>/<name>` (B883's `choose`, `release`). */
export const gameFunction = (gameId: string, name: string): string => {
  const { namespace, path } = splitId(gameId);
  return gamesFunctionId(namespace, `game/${path}/${name}`);
};

/** The holders of the main lobby's state, as `#<path>.<name>`. */
export const MAIN_LOBBY_HOLDERS = Object.freeze({
  /** The number of the chosen game, 0 while none is. */
  chosen: 'chosen',
  /** 1 once the world has loaded the main lobby. */
  made: 'made',
  /** The visit number: one more each time everyone comes back. */
  visit: 'visit',
  /** Ticks since the last second. */
  ticks: 'ticks',
  /** The seconds left before a game is chosen. */
  time: 'time',
  /** How many players are online. */
  present: 'present',
  /** The game to choose (its number). */
  pick: 'pick',
  /** The most players on one pad, or votes for one game. */
  best: 'best',
  /** The last game chosen in order (its number). */
  order: 'order',
  /** 1 while a vote runs. */
  voting: 'voting',
  /** 1 once the building is placed. */
  built: 'built',
} as const);

/** What the main lobby's lowering writes with. */
interface LobbyBuild {
  readonly lobby: MainLobbyModel;
  readonly names: MainLobbyNames;
  readonly target: TargetFacts;
  form(name: Parameters<typeof fillForm>[1], values: Parameters<typeof fillForm>[2]): string;
  holder(name: string): string;
  run(name: string): string;
  set(name: string, score: number): string;
  ifHolder(name: string, range: string, command: string): string;
  ifBoth(
    first: string,
    firstRange: string,
    second: string,
    secondRange: string,
    command: string,
  ): string;
  count(name: string, entities: string): string[];
  say(players: string, text: string): string;
  file(name: string, lines: readonly string[]): OutputFile;
}

function lobbyBuild(lobby: MainLobbyModel, target: TargetFacts): LobbyBuild {
  const names = mainLobbyNames(lobby.namespace, lobby.path);
  const form: LobbyBuild['form'] = (name, values) => fillForm(target, name, values);
  const objective = names.objective;
  return {
    lobby,
    names,
    target,
    form,
    holder: names.holder,
    run: (name) => form('run_function', { function: names.fn(name) }),
    set: (name, score) => form('score_set', { holders: names.holder(name), objective, score }),
    ifHolder: (name, range, command) =>
      form('if_score_run', { holder: names.holder(name), objective, range, command }),
    ifBoth: (first, firstRange, second, secondRange, command) =>
      form('if_score_if_score_run', {
        holder: names.holder(first),
        objective,
        range: firstRange,
        holder_2: names.holder(second),
        objective_2: objective,
        range_2: secondRange,
        command,
      }),
    count: (name, entities) => [
      form('score_set', { holders: names.holder(name), objective, score: 0 }),
      form('store_result_score_if_entity', { holder: names.holder(name), objective, entities }),
    ],
    say: (players, text) => form('tellraw', { players, text: textComponent(text) }),
    file: (name, lines) => functionFile(target, lobby.namespace, names.path(name), lines),
  };
}

/** `scoreboard objectives setdisplay sidebar` with no objective: the sidebar emptied. */
function hideSidebar(build: LobbyBuild): string {
  const marker = '\u0000';
  const filled = build.form('objective_display', { slot: 'sidebar', objective: marker });
  return filled.endsWith(marker) ? filled.slice(0, -marker.length).trimEnd() : filled;
}

/** The menu item, as `item replace` and `give` take it. */
const menuItem = (build: LobbyBuild): string =>
  fillFragment(build.target, 'menu_item', {
    text: snbtOf({ text: build.lobby.menuItem.name }),
    key: build.names.menuKey,
  });

/** The menu item's predicate, as `clear` and `execute if items` take it. */
const menuItemPredicate = (build: LobbyBuild): string =>
  fillFragment(build.target, 'menu_item_predicate', { key: build.names.menuKey });

/** The games' dialog of the menu: one button a game, `trigger <ns>.msm_pick set <n>`. */
const menuDialog = (build: LobbyBuild): string => snbtOf(menuDialogData(build));

/** {@link menuDialog} as data. */
function menuDialogData(build: LobbyBuild): JsonObject {
  const { lobby, names, target } = build;
  return {
    type: 'minecraft:multi_action',
    title: { text: lobby.name },
    actions: lobby.games.map((game) =>
      fillDataForm(target, 'dialog_command_button', {
        label: { text: game.name },
        command: build.form('trigger_set', { objective: names.pick, value: game.number }),
      }),
    ),
    can_close_with_escape: true,
    pause: false,
    after_action: 'close',
  };
}

/**
 * The dialog the main lobby's menu shows (`menu/open`), as data: a practice player's screen is
 * not Try it's, so a pick in the live view (B889) and the tests names it.
 */
export function mainLobbyMenuDialog(element: Element, target: TargetFacts): JsonObject {
  return menuDialogData(lobbyBuild(readMainLobby(element), target));
}

/** The vote dialog: one choice of the games and a Vote button. */
function voteDialog(build: LobbyBuild): string {
  const { lobby, names, target } = build;
  const options: Json[] = lobby.games.map((game) =>
    fillDataForm(target, 'dialog_choice_option', {
      id: String(game.number),
      display: { text: game.name },
    }),
  );
  return snbtOf({
    type: 'minecraft:multi_action',
    title: { text: lobby.name },
    inputs: [
      fillDataForm(target, 'dialog_choice_input', {
        key: 'choice',
        label: { text: 'The next game' },
        options,
      }),
    ],
    actions: [
      fillDataForm(target, 'dialog_template_button', {
        label: { text: 'Vote' },
        template: build.form('trigger_set', { objective: names.vote, value: '$(choice)' }),
      }),
    ],
    can_close_with_escape: true,
    pause: false,
    after_action: 'close',
  });
}

/** The lines that send `entities` to the spawn in the main lobby's dimension. */
const toSpawn = (build: LobbyBuild, entities: string): string => {
  const [x, y, z] = build.lobby.spawn;
  return build.form('in_run', {
    dimension: MAIN_LOBBY_DIMENSION,
    command: build.form('teleport', { entities, x: x + 0.5, y, z: z + 0.5 }),
  });
};

/** A countdown on the action bar while the seconds run: "<text> N s". */
const countdownBar = (build: LobbyBuild, text: string): string =>
  build.form('actionbar', {
    players: '@a',
    text: JSON.stringify([
      { text },
      { score: { name: build.holder(MAIN_LOBBY_HOLDERS.time), objective: build.names.objective } },
      { text: ' s' },
    ]),
  });

/** Lowers one `msm:main_lobby` (see the module comment). */
export function lowerMainLobby(element: Element, target: TargetFacts): OutputFile[] {
  const lobby = readMainLobby(element);
  const build = lobbyBuild(lobby, target);
  const { names } = build;
  const H = MAIN_LOBBY_HOLDERS;
  const objective = names.objective;
  const games = lobby.games;
  const files: OutputFile[] = [];
  const op = (holders: string, operation: string, other: string, objective2 = objective): string =>
    build.form('score_operation', {
      holders,
      objective,
      score_operation: operation,
      holder_2: other,
      objective_2: objective2,
    });

  // Every load: the objectives; once, the first state.
  const load = [build.form('objective_add', { objective, criterion: 'dummy' })];
  if (lobby.choose === 'menu') {
    load.push(
      build.form('objective_add', { objective: names.pick, criterion: 'trigger' }),
      build.form('objective_add', {
        objective: names.menu,
        criterion: 'minecraft.used:minecraft.carrot_on_a_stick',
      }),
    );
  }
  if (lobby.choose === 'vote') {
    load.push(build.form('objective_add', { objective: names.vote, criterion: 'trigger' }));
  }
  if (lobby.board !== undefined) {
    load.push(
      build.form('objective_add', {
        objective: names.board,
        criterion: 'dummy',
        display_name: textComponent(lobby.board.title),
      }),
      ...games.map((game) =>
        build.form('score_display_name', {
          holders: names.boardLine(game.number),
          objective: names.board,
          text: textComponent(game.name),
        }),
      ),
    );
  }
  load.push(
    build.form('unless_score_run', {
      holder: build.holder(H.made),
      objective,
      range: '1',
      command: build.run('first_load'),
    }),
  );
  const firstLoad = [
    build.set(H.made, 1),
    build.set(H.chosen, 0),
    build.set(H.visit, 0),
    build.set(H.order, 0),
    build.set(H.voting, 0),
    build.set(H.time, PICK_SECONDS),
    build.set(H.ticks, 0),
    ...(lobby.board === undefined
      ? []
      : [build.form('objective_display', { slot: 'sidebar', objective: names.board })]),
  ];

  // Every tick, while no game is chosen.
  const tick = [
    build.form('unless_score_run', {
      holder: build.holder(H.chosen),
      objective,
      range: '1..',
      command: build.run('waiting'),
    }),
  ];
  const waiting = [
    build.form('score_add', { holders: build.holder(H.ticks), objective, score: 1 }),
    build.form('as_unless_score_compare_run', {
      entities: '@a',
      holder: '@s',
      objective,
      comparison: '=',
      holder_2: build.holder(H.visit),
      objective_2: objective,
      command: build.run('arrive'),
    }),
  ];
  if (lobby.area !== undefined) {
    const [x, y, z] = lobby.spawn;
    waiting.push(
      build.form('in_run', {
        dimension: MAIN_LOBBY_DIMENSION,
        command: build.form('teleport', {
          entities: `@a[tag=!${areaTag(lobby.area)},gamemode=!creative,gamemode=!spectator]`,
          x: x + 0.5,
          y,
          z: z + 0.5,
        }),
      }),
    );
  }
  const n = games.length;
  if (lobby.choose === 'menu') {
    const slot = `hotbar.${lobby.menuItem.slot}`;
    // The item is given back before the picks are read, so a pick's `clear` in `choose` is the
    // last word in that tick and players do not take the item into the round (B891's parity).
    waiting.push(
      build.form('as_unless_items_run', {
        entities: '@a[gamemode=!spectator]',
        item_slot: slot,
        item_predicate: menuItemPredicate(build),
        command: build.form('item_replace_entity', {
          entities: '@s',
          item_slot: slot,
          item: menuItem(build),
          count: 1,
        }),
      }),
      build.form('as_run', {
        entities: `@a[scores={${names.menu}=1..}]`,
        command: build.run('menu/open'),
      }),
      build.form('as_run', {
        entities: `@a[scores={${names.pick}=1..${n}}]`,
        command: build.run('menu/picked'),
      }),
    );
  }
  waiting.push(build.ifHolder(H.ticks, '20..', build.run('second')));

  const arrive = [
    op('@s', '=', build.holder(H.visit)),
    toSpawn(build, '@s'),
    build.form('game_mode', { game_mode: 'adventure', players: '@s' }),
    ...(lobby.welcome === undefined ? [] : [build.say('@s', lobby.welcome)]),
    ...(lobby.choose === 'vote' ? [build.ifHolder(H.voting, '1', build.run('vote/show'))] : []),
  ];

  // Every second while no game is chosen.
  const second = [
    build.set(H.ticks, 0),
    ...(lobby.building === undefined
      ? []
      : [
          build.form('unless_score_run', {
            holder: build.holder(H.built),
            objective,
            range: '1',
            command: build.run('build'),
          }),
        ]),
    ...build.count(H.present, '@a'),
  ];
  if (lobby.choose === 'menu') {
    second.push(
      // A dropped menu item is taken away once a second (K45: every tick costs too much).
      build.form('kill', {
        entities: `@e[type=minecraft:item,nbt={Item:{components:{"minecraft:custom_data":{${names.menuKey}:1b}}}}]`,
      }),
      build.form('score_enable', { holders: '@a', objective: names.pick }),
    );
  }
  if (lobby.choose === 'walk') second.push(build.run('walk'));
  if (lobby.choose === 'vote') second.push(build.run('vote/second'));
  if (lobby.choose === 'in_order') second.push(build.run('order/second'));
  if (lobby.board !== undefined) second.push(build.run('board'));

  // Choosing a game by its number in `#<path>.pick`.
  const pick = games.map((game) =>
    build.ifHolder(H.pick, String(game.number), build.run(`game/${game.number}/choose`)),
  );
  // The best of the counts `#<path>.count<n>` into `#<path>.pick` (strictly more: a tie keeps the
  // first), `#<path>.best` the most.
  const bestOf = (countName: (number: number) => string): string[] => [
    build.set(H.best, 0),
    build.set(H.pick, 1),
    ...games.flatMap((game) => [
      build.form('if_score_compare_run', {
        holder: build.holder(countName(game.number)),
        objective,
        comparison: '>',
        holder_2: build.holder(H.best),
        objective_2: objective,
        command: build.set(H.pick, game.number),
      }),
      build.form('if_score_compare_run', {
        holder: build.holder(countName(game.number)),
        objective,
        comparison: '>',
        holder_2: build.holder(H.best),
        objective_2: objective,
        command: op(build.holder(H.best), '=', build.holder(countName(game.number))),
      }),
    ]),
  ];
  const padCount = (number: number): string => `pad${number}`;
  const voteCount = (number: number): string => `votes${number}`;

  if (lobby.choose === 'walk') {
    const walk = [
      ...games.flatMap((game) =>
        game.pad === undefined
          ? [build.set(padCount(game.number), 0)]
          : build.count(padCount(game.number), `@a[tag=${areaTag(game.pad)}]`),
      ),
      ...bestOf(padCount),
      build.ifHolder(H.best, '0', build.set(H.time, PICK_SECONDS)),
      build.ifHolder(
        H.best,
        '1..',
        build.form('score_remove', { holders: build.holder(H.time), objective, score: 1 }),
      ),
      build.ifBoth(
        H.best,
        '1..',
        H.time,
        '1..',
        countdownBar(build, 'The game with the most players on its pad starts in '),
      ),
      build.ifBoth(H.best, '1..', H.time, '..0', build.run('pick')),
    ];
    files.push(build.file('walk', walk));
  }

  if (lobby.choose === 'menu') {
    files.push(
      build.file('menu/open', [
        build.form('score_set', { holders: '@s', objective: names.menu, score: 0 }),
        build.form('score_enable', { holders: '@s', objective: names.pick }),
        build.form('dialog_show', { players: '@s', dialog: menuDialog(build) }),
      ]),
      build.file('menu/picked', [
        build.form('unless_score_run', {
          holder: build.holder(H.chosen),
          objective,
          range: '1..',
          command: op(build.holder(H.pick), '=', '@s', names.pick),
        }),
        build.form('score_set', { holders: '@s', objective: names.pick, score: 0 }),
        build.form('unless_score_run', {
          holder: build.holder(H.chosen),
          objective,
          range: '1..',
          command: build.run('pick'),
        }),
      ]),
    );
  }

  if (lobby.choose === 'vote') {
    files.push(
      build.file('vote/second', [
        build.ifBoth(H.voting, '0', H.present, '1..', build.run('vote/open')),
        build.ifHolder(
          H.voting,
          '1',
          build.form('score_remove', { holders: build.holder(H.time), objective, score: 1 }),
        ),
        build.ifBoth(H.voting, '1', H.time, '1..', countdownBar(build, 'The vote ends in ')),
        build.ifBoth(H.voting, '1', H.time, '..0', build.run('vote/count')),
      ]),
      build.file('vote/open', [
        build.set(H.voting, 1),
        build.set(H.time, lobby.voteSeconds),
        build.form('score_reset', { holders: '@a', objective: names.vote }),
        build.form('as_run', { entities: '@a', command: build.run('vote/show') }),
      ]),
      build.file('vote/show', [
        build.form('score_enable', { holders: '@s', objective: names.vote }),
        build.form('dialog_show', { players: '@s', dialog: voteDialog(build) }),
      ]),
      build.file('vote/count', [
        ...games.flatMap((game) =>
          build.count(voteCount(game.number), `@a[scores={${names.vote}=${game.number}}]`),
        ),
        ...bestOf(voteCount),
        build.set(H.voting, 0),
        build.run('pick'),
      ]),
    );
  }

  const orderNext = [
    build.form('score_add', { holders: build.holder(H.order), objective, score: 1 }),
    build.ifHolder(H.order, `${n + 1}..`, build.set(H.order, 1)),
    op(build.holder(H.pick), '=', build.holder(H.order)),
    build.run('pick'),
  ];
  if (lobby.choose === 'in_order') {
    files.push(
      build.file('order/second', [
        build.ifHolder(H.present, '0', build.set(H.time, PICK_SECONDS)),
        build.ifHolder(
          H.present,
          '1..',
          build.form('score_remove', { holders: build.holder(H.time), objective, score: 1 }),
        ),
        build.ifBoth(
          H.present,
          '1..',
          H.time,
          '1..',
          countdownBar(build, 'The next game starts in '),
        ),
        build.ifBoth(H.present, '1..', H.time, '..0', build.run('order/next')),
      ]),
    );
  }
  if (lobby.choose === 'in_order' || lobby.afterRound === 'next_in_order') {
    files.push(build.file('order/next', orderNext));
  }

  if (lobby.board !== undefined) {
    const board = games.map((game) => {
      const line = names.boardLine(game.number);
      if (lobby.choose === 'walk') {
        return build.form('score_operation', {
          holders: line,
          objective: names.board,
          score_operation: '=',
          holder_2: build.holder(padCount(game.number)),
          objective_2: objective,
        });
      }
      if (lobby.choose === 'vote') {
        return build.form('store_result_score_if_entity', {
          holder: line,
          objective: names.board,
          entities: `@a[scores={${names.vote}=${game.number}}]`,
        });
      }
      return build.form('score_set', { holders: line, objective: names.board, score: game.number });
    });
    files.push(build.file('board', board));
  }

  if (lobby.building !== undefined) {
    const [bx, by, bz] = lobby.building.at;
    files.push(
      build.file('build', [
        build.form('in_run', {
          dimension: MAIN_LOBBY_DIMENSION,
          command: build.form('store_result_score_run', {
            holder: build.holder(H.built),
            objective,
            command: build.form('place_template', {
              template: lobby.building.structure,
              x: bx,
              y: by,
              z: bz,
            }),
          }),
        }),
      ]),
    );
  }

  // Everyone back in the main lobby, for the next choice.
  const open = [
    build.form('score_add', { holders: build.holder(H.visit), objective, score: 1 }),
    op('@a', '=', build.holder(H.visit)),
    toSpawn(build, '@a'),
    build.form('game_mode', { game_mode: 'adventure', players: '@a' }),
    build.set(H.time, PICK_SECONDS),
    build.set(H.voting, 0),
    build.set(H.ticks, 0),
    ...(lobby.board === undefined
      ? []
      : [build.form('objective_display', { slot: 'sidebar', objective: names.board })]),
    build.say('@a', `Back in ${lobby.name}.`),
  ];

  for (const game of games) {
    const number = game.number;
    const choose = [
      build.set(H.chosen, number),
      build.set(H.order, number),
      build.set(H.voting, 0),
      ...(lobby.choose === 'menu'
        ? [build.form('clear_all', { players: '@a', item_predicate: menuItemPredicate(build) })]
        : []),
      ...(lobby.board === undefined ? [] : [hideSidebar(build)]),
      build.say('@a', `Next game: ${game.name}.`),
      build.form('run_function', { function: gameFunction(game.game, 'choose') }),
      build.form('run_function', { function: gameFunction(game.game, 'start') }),
    ];
    const back = [build.ifHolder(H.chosen, String(number), build.run(`game/${number}/over`))];
    const over = [
      // Nothing is chosen first, so the hook `release` runs again (through `stop`) finds no game.
      build.set(H.chosen, 0),
      build.form('run_function', { function: gameFunction(game.game, 'release') }),
      build.run('open'),
      ...(lobby.afterRound === 'next_in_order' ? [build.run('order/next')] : []),
    ];
    const { namespace: gameNs, path: gamePath } = splitId(game.game);
    files.push(
      build.file(`game/${number}/choose`, choose),
      build.file(`game/${number}/back`, back),
      build.file(`game/${number}/over`, over),
      hookTagFile(target, gameNs, `game/${gamePath}/lobby`, [names.fn(`game/${number}/back`)]),
    );
  }

  const contributions: SharedContribution[] = [
    { phase: 'load', path: names.path('load'), lines: load },
    { phase: 'tick', path: names.path('tick'), lines: tick },
  ];
  files.unshift(
    ...sharedFunctionFiles(target, lobby.namespace, contributions),
    build.file('first_load', firstLoad),
    build.file('waiting', waiting),
    build.file('arrive', arrive),
    build.file('second', second),
    build.file('pick', pick),
    build.file('open', open),
  );
  return files;
}

/**
 * The ids a main lobby's lowering writes, for `gamesGeneratedIds`: its functions and function
 * tags (read from the lowering with a stand-in target, as a game's are), its objectives and the
 * games' `lobby` hooks it joins.
 */
export function mainLobbyGeneratedIds(
  element: Element,
  add: (category: string, ...ids: string[]) => void,
): void {
  const lobby = readMainLobby(element);
  const names = mainLobbyNames(lobby.namespace, lobby.path);
  for (const file of lowerMainLobby(element, STAND_IN)) {
    const fn = /^data\/([^/]+)\/function\/(.+)\.mcfunction$/.exec(file.path);
    if (fn !== null) add('function', `${fn[1]}:${fn[2]}`);
    const tag = /^data\/([^/]+)\/tags\/function\/(.+)\.json$/.exec(file.path);
    if (tag !== null) add('tag/function', `${tag[1]}:${tag[2]}`);
  }
  add('objective', names.objective);
  if (lobby.choose === 'menu') add('objective', names.pick, names.menu);
  if (lobby.choose === 'vote') add('objective', names.vote);
  if (lobby.board !== undefined) add('objective', names.board);
}

/** A stand-in target that lowers a main lobby's files without any version's facts. */
const STAND_IN: TargetFacts = {
  id: 'msm-generated-ids',
  folders: { data: { function: 'function', tags: 'tags' } },
  commands: {
    forms: new Proxy({} as Record<string, string>, {
      get: (_forms, name) => (typeof name === 'string' ? '[command]' : undefined),
    }),
    fragments: new Proxy({} as Record<string, string>, {
      get: (_forms, name) => (typeof name === 'string' ? '[fragment]' : undefined),
    }),
  },
  dataForms: new Proxy({} as Record<string, Json>, {
    get: (_forms, name) => (typeof name === 'string' ? {} : undefined),
  }),
} as unknown as TargetFacts;
