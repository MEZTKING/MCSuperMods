/**
 * Lowering of a game's lobby and teams (ADR 0132 D1; B724, the spike's K16): where players wait
 * and how they are put into teams.
 *
 * - `lobby/send` (with a lobby): brings every player to the lobby's spawn in adventure mode and,
 *   when players pick their team, says how; `lobby/arrive` does the same for one player the game
 *   has not met yet (no round number), run while it waits; `lobby/build` places the lobby's
 *   building, tried each second while the game waits until it is placed.
 * - `lobby/keep` (with a lobby area, every tick while waiting or counting down): puts back a
 *   player in survival or adventure who walked out of the area (the area's own tick tags who is
 *   inside it).
 * - `teams/split` (when the game splits players into teams, at the round's start): players who
 *   picked a team with `/trigger <ns>.msm_team set <n>` join the n-th team, then everyone still
 *   without a team joins the smallest team one at a time in a random order (`teams/smallest`,
 *   K16: 17 players went 9 and 8, differently each run). A player put on a team by their role
 *   is not split.
 * - `teams/count` (a game with teams): `#<path>.teams`, the number of the game's teams with a
 *   player still in, for last standing by teams.
 *
 * The lobby 2 (B745; ADR 0132 D1, the spike's K23, K26 and K28), lowered only when the lobby has
 * the field ({@link readLobbyTwo}):
 *
 * - **team areas** (`team_areas`): while the game waits or counts down, a player in a team's area
 *   (the area's own tag: its `location_check` tests the whole box, so no selector box can miss a
 *   column, K23) who is not on that team runs `lobby/team/<n>`: joins the team at once, says so,
 *   and keeps the pick on `<ns>.msm_team` as `n`, so `teams/split` puts them on it again when the
 *   round starts (the n-th of the teams the lobby splits players into);
 * - **ready** (`ready`, by `/trigger <ns>.msm_ready`, armed for everyone each second and again
 *   after each use): `1` says ready (tag `ready`, "Sam is ready."), `set 2` takes it back; each
 *   second the lobby counts who waits and who is ready (`#<path>.waiting`, `.ready`, `.short`),
 *   shows "Ready: 2 of 4" on the action bar and starts the round when enough players are in
 *   (`players.min`) and all of them (or `count`) are ready; a countdown stops when that no longer
 *   holds; the ready tags and scores are cleared when the round begins;
 * - **the board** (`board`): the objective shown on the sidebar from the first second; with
 *   `shows: time`, each second every player's score (ticks; a minus sign, as a best time kept
 *   fastest-highest, is dropped) is written as `m:ss.cc` with a fixed number format by a macro
 *   (`lobby/board/time` into the storage `<ns>:msm_games/game/<path>/lobby/board`, then
 *   `lobby/board/write`, K26).
 */
import type { Element, Json, OutputFile } from '@msm/plugin-api';
import { areaTag, dataOf, isRecord, objectiveName, titleOf } from '../shared-functions';
import { type GameBuild, gameBuild } from './build';
import type { GameLoweringContext } from './mechanics/index';
import { type GameModel, refOrUndefined } from './names';

/**
 * Whether the lobby's batch 2 fields, `team_areas`, `ready` and `board` (ADR 0132 D1, K26;
 * B741's format), are offered and lowered: B745 lowers them.
 */
export const LOBBY_2_LISTED = true;

/** The objective paths the lobby makes, which a project objective may not take. */
export const LOBBY_OBJECTIVE_PATHS: readonly string[] = Object.freeze(['msm_ready']);

/** The trigger players say they are ready with: `<ns>.msm_ready`. */
export const readyObjective = (namespace: string): string => `${namespace}.msm_ready`;

/** The value of the ready trigger that takes being ready back (`/trigger ... set 2`). */
export const NOT_READY_VALUE = 2;

/** A team area as the lowering uses it. */
export interface LobbyTeamArea {
  /** The `msm:team` id. */
  readonly team: string;
  /** The `msm:area` id. */
  readonly area: string;
  /** The team's number among the teams the lobby splits players into, from 1. */
  readonly pick: number;
}

/** The lobby's batch 2 fields, read with their defaults. */
export interface LobbyTwo {
  /** Team areas whose team is one the lobby splits players into (the others are left out). */
  readonly teamAreas: readonly LobbyTeamArea[];
  readonly ready:
    | { readonly needed: 'all' }
    | { readonly needed: 'count'; readonly count: number }
    | undefined;
  /** The board: the objective's scoreboard name and what its numbers are. */
  readonly board: { readonly objective: string; readonly shows: 'time' | 'number' } | undefined;
}

/** No lobby 2 fields. */
const NO_LOBBY_TWO: LobbyTwo = Object.freeze({
  teamAreas: [],
  ready: undefined,
  board: undefined,
});

/** Reads the lobby's batch 2 fields of a game element (see the module comment). */
export function readLobbyTwo(element: Element, game: GameModel): LobbyTwo {
  const lobby = dataOf(element.data).lobby;
  if (!LOBBY_2_LISTED || !isRecord(lobby) || game.lobby === undefined) return NO_LOBBY_TWO;
  const teamAreas: LobbyTeamArea[] = [];
  const list: Json[] = Array.isArray(lobby.team_areas) ? lobby.team_areas : [];
  for (const one of list) {
    if (!isRecord(one)) continue;
    const team = refOrUndefined(one.team);
    const area = refOrUndefined(one.area);
    const index = team === undefined ? -1 : game.splitTeams.indexOf(team);
    if (team === undefined || area === undefined || index < 0) continue;
    teamAreas.push({ team, area, pick: index + 1 });
  }
  const readyData = isRecord(lobby.ready) ? lobby.ready : undefined;
  let ready: LobbyTwo['ready'];
  if (readyData !== undefined) {
    const count = typeof readyData.count === 'number' ? Math.trunc(readyData.count) : 0;
    ready =
      readyData.needed === 'count' && count >= 1 ? { needed: 'count', count } : { needed: 'all' };
  }
  const boardData = isRecord(lobby.board) ? lobby.board : undefined;
  const objective = refOrUndefined(boardData?.objective);
  const board =
    objective === undefined
      ? undefined
      : {
          objective: objectiveName(objective),
          shows: boardData?.shows === 'time' ? ('time' as const) : ('number' as const),
        };
  return { teamAreas, ready, board };
}

/** Whether players pick their team (the lobby's `pick`, with teams to pick from). */
export const picksTeams = (game: GameModel): boolean =>
  game.lobby?.teams === 'pick' && game.splitTeams.length > 0;

/**
 * Whether the round reads each player's pick on `<ns>.msm_team` when it splits the teams: they
 * pick with `/trigger`, or by walking into a team's area (B745).
 */
export const readsPicks = (game: GameModel, two: LobbyTwo): boolean =>
  picksTeams(game) || two.teamAreas.length > 0;

/** Whether the lobby keeps its players in its area. */
export const keepsInLobby = (game: GameModel): boolean => game.lobby?.area !== undefined;

/** A team's name in words: the last part of its id in title case. */
const teamWords = (team: string): string => titleOf(team.slice(team.indexOf(':') + 1));

/** The lines that say how to pick a team and say ready, to `players`. */
export function pickInfoLines(build: GameBuild, players: string, two = NO_LOBBY_TWO): string[] {
  const { game, names } = build;
  const lines: string[] = [];
  if (picksTeams(game)) {
    const choices = game.splitTeams
      .map((team, i) => `set ${i + 1} for ${teamWords(team)}`)
      .join(', ');
    lines.push(build.say(players, `Pick a team with /trigger ${names.pick}: ${choices}.`));
  }
  if (two.teamAreas.length > 0) {
    lines.push(build.say(players, 'Walk into a team’s area to join that team.'));
  }
  if (two.ready !== undefined) {
    const ready = readyObjective(game.namespace);
    lines.push(
      build.say(
        players,
        `When you are ready, type /trigger ${ready} (or /trigger ${ready} set ${NOT_READY_VALUE} if you are not).`,
      ),
    );
  }
  return lines;
}

/**
 * The lines run every second while waiting or counting down: the team pick is armed (K5), and
 * the ready trigger (B745).
 */
export function lobbySecondLines(build: GameBuild, two = NO_LOBBY_TWO): string[] {
  const lines = picksTeams(build.game)
    ? [build.form('score_enable', { holders: '@a', objective: build.names.pick })]
    : [];
  if (two.ready !== undefined) {
    lines.push(
      build.form('score_enable', {
        holders: '@a',
        objective: readyObjective(build.game.namespace),
      }),
    );
  }
  return lines;
}

/** The lines run every tick while waiting or counting down: team areas and ready (B745). */
export function lobbyTickLines(build: GameBuild, two: LobbyTwo): string[] {
  const { names } = build;
  const lines = two.teamAreas.map((one) =>
    build.form('as_run', {
      entities: `@a[tag=${areaTag(one.area)},team=!${names.team(one.team)},gamemode=!spectator]`,
      command: build.run(`lobby/team/${one.pick}`),
    }),
  );
  if (two.ready !== undefined) {
    const ready = readyObjective(build.game.namespace);
    lines.push(
      build.form('as_run', {
        entities: `@a[scores={${ready}=1}]`,
        command: build.run('lobby/ready/yes'),
      }),
      build.form('as_run', {
        entities: `@a[scores={${ready}=${NOT_READY_VALUE}..}]`,
        command: build.run('lobby/ready/no'),
      }),
    );
  }
  return lines;
}

/**
 * The lines that count who waits and who is ready, each second (B745): `#<path>.ready`, and for
 * `all`, `#<path>.short` (how many are not ready yet). `#<path>.waiting` is counted by the round.
 */
export function readyCountLines(build: GameBuild, two: LobbyTwo): string[] {
  if (two.ready === undefined) return [];
  const { names } = build;
  const lines = build.count('ready', `@a[tag=${names.tag('ready')}]`);
  if (two.ready.needed === 'all') {
    lines.push(
      build.form('score_operation', {
        holders: names.holder('short'),
        objective: names.objective,
        score_operation: '=',
        holder_2: names.holder('waiting'),
        objective_2: names.objective,
      }),
      build.form('score_operation', {
        holders: names.holder('short'),
        objective: names.objective,
        score_operation: '-=',
        holder_2: names.holder('ready'),
        objective_2: names.objective,
      }),
    );
  }
  return lines;
}

/** "Ready: 2 of 4" on the action bar while the game waits (B745). */
export function readyBarLines(build: GameBuild, two: LobbyTwo): string[] {
  if (two.ready === undefined) return [];
  const { names } = build;
  const score = (name: string): Json => ({
    score: { name: names.holder(name), objective: names.objective },
  });
  const text: Json[] =
    two.ready.needed === 'all'
      ? [{ text: 'Ready: ' }, score('ready'), { text: ' of ' }, score('waiting')]
      : [{ text: 'Ready: ' }, score('ready'), { text: ` of ${two.ready.count} needed` }];
  return [build.form('actionbar', { players: '@a', text: JSON.stringify(text) })];
}

/** Whether everyone needed is ready, as a holder range test: the holder and its range. */
export function readyTest(two: LobbyTwo): { holder: string; range: string } | undefined {
  if (two.ready === undefined) return undefined;
  return two.ready.needed === 'all'
    ? { holder: 'short', range: '..0' }
    : { holder: 'ready', range: `${two.ready.count}..` };
}

/** Whether readiness fell short, as a holder range test (the countdown then stops). */
export function notReadyTest(two: LobbyTwo): { holder: string; range: string } | undefined {
  if (two.ready === undefined) return undefined;
  return two.ready.needed === 'all'
    ? { holder: 'short', range: '1..' }
    : { holder: 'ready', range: `..${two.ready.count - 1}` };
}

/** The lines a round's start runs for the lobby: being ready is cleared (B745). */
export function lobbyBeginLines(build: GameBuild, two: LobbyTwo): string[] {
  if (two.ready === undefined) return [];
  return [
    build.form('tag_remove', { entities: '@a', tag: build.names.tag('ready') }),
    build.form('score_reset', {
      holders: '@a',
      objective: readyObjective(build.game.namespace),
    }),
  ];
}

/**
 * The lines the round's `second` runs for the board (B745): shown on the sidebar once, and with
 * times, each player's time written as text.
 */
export function boardSecondLines(build: GameBuild, two: LobbyTwo): string[] {
  if (two.board === undefined) return [];
  const lines = [
    build.form('unless_score_run', {
      holder: build.names.holder('board_shown'),
      objective: build.names.objective,
      range: '1',
      command: build.run('lobby/board/show'),
    }),
  ];
  if (two.board.shows === 'time') lines.push(build.run('lobby/board/update'));
  return lines;
}

/** The files of the game's lobby and teams; none for a game with neither. */
export function lobbyFiles(context: GameLoweringContext): OutputFile[] {
  const build = gameBuild(context);
  const { game, names } = build;
  const two = readLobbyTwo(context.element, game);
  const files: OutputFile[] = [];
  const inDimension = (command: string): string =>
    build.form('in_run', { dimension: game.dimension, command });

  const lobby = game.lobby;
  if (lobby !== undefined) {
    const [x, y, z] = lobby.spawn;
    const toSpawn = (entities: string): string =>
      inDimension(build.form('teleport', { entities, x: x + 0.5, y, z: z + 0.5 }));
    const send = [
      toSpawn('@a'),
      build.form('game_mode', { game_mode: 'adventure', players: '@a' }),
      ...pickInfoLines(build, '@a', two),
    ];
    const arrive = [
      build.form('score_operation', {
        holders: '@s',
        objective: names.objective,
        score_operation: '=',
        holder_2: names.holder('round'),
        objective_2: names.objective,
      }),
      toSpawn('@s'),
      build.form('game_mode', { game_mode: 'adventure', players: '@s' }),
      ...pickInfoLines(build, '@s', two),
    ];
    files.push(build.file('lobby/arrive', arrive));
    if (lobby.building !== undefined) {
      // `place template` needs its chunks loaded, so the building is tried each second while
      // the game waits until it is placed (`#<path>.built`, 1 once it is).
      const [bx, by, bz] = lobby.building.at;
      files.push(
        build.file('lobby/build', [
          inDimension(
            build.form('store_result_score_run', {
              holder: names.holder('built'),
              objective: names.objective,
              command: build.form('place_template', {
                template: lobby.building.structure,
                x: bx,
                y: by,
                z: bz,
              }),
            }),
          ),
        ]),
      );
    }
    files.push(build.file('lobby/send', send));
    if (lobby.area !== undefined) {
      const inside = areaTag(lobby.area);
      files.push(
        build.file('lobby/keep', [
          inDimension(
            build.form('teleport', {
              entities: `@a[tag=!${inside},gamemode=!creative,gamemode=!spectator]`,
              x: x + 0.5,
              y,
              z: z + 0.5,
            }),
          ),
        ]),
      );
    }
  }

  files.push(...lobbyTwoFiles(build, two));

  if (game.splitTeams.length > 0) {
    const split: string[] = [];
    if (readsPicks(game, two)) {
      game.splitTeams.forEach((team, i) => {
        split.push(
          build.form('team_join', {
            team: names.team(team),
            members: `@a[tag=${names.tag('in')},team=,scores={${names.pick}=${i + 1}}]`,
          }),
        );
      });
      split.push(build.form('score_reset', { holders: '@a', objective: names.pick }));
    }
    split.push(
      build.form('as_run', {
        entities: `@a[tag=${names.tag('in')},team=,sort=random]`,
        command: build.run('teams/smallest'),
      }),
    );
    files.push(build.file('teams/split', split), ...smallestTeamFiles(build));
  }

  if (game.teams.length > 0) {
    const count = [build.setHolder('teams', 0)];
    for (const team of game.teams) {
      count.push(
        build.form('if_entity_run', {
          entities: `@a[tag=${names.tag('in')},team=${names.team(team)}]`,
          command: build.form('score_add', {
            holders: names.holder('teams'),
            objective: names.objective,
            score: 1,
          }),
        }),
      );
    }
    files.push(build.file('teams/count', count));
  }
  return files;
}

/** The files of the lobby 2 (B745): team areas, ready and the board; none without them. */
function lobbyTwoFiles(build: GameBuild, two: LobbyTwo): OutputFile[] {
  const { game, names } = build;
  const files: OutputFile[] = [];
  const self: Json = { selector: '@s' };
  const tell = (players: string, text: Json): string =>
    build.form('tellraw', { players, text: JSON.stringify(text) });

  const picks = new Map<number, string>();
  for (const one of two.teamAreas) picks.set(one.pick, one.team);
  for (const [pick, team] of [...picks].sort(([a], [b]) => a - b)) {
    files.push(
      build.file(`lobby/team/${pick}`, [
        build.form('team_join', { team: names.team(team), members: '@s' }),
        build.form('score_set', { holders: '@s', objective: names.pick, score: pick }),
        tell('@a', [self, { text: ` joined ${teamWords(team)}.` }]),
      ]),
    );
  }

  if (two.ready !== undefined) {
    const ready = readyObjective(game.namespace);
    const rearm = [
      build.form('score_set', { holders: '@s', objective: ready, score: 0 }),
      build.form('score_enable', { holders: '@s', objective: ready }),
    ];
    const readyTag = names.tag('ready');
    files.push(
      build.file('lobby/ready/yes', [
        ...rearm,
        build.form('if_entity_run', {
          entities: `@s[tag=!${readyTag}]`,
          command: build.run('lobby/ready/mark'),
        }),
      ]),
      build.file('lobby/ready/no', [
        ...rearm,
        build.form('if_entity_run', {
          entities: `@s[tag=${readyTag}]`,
          command: build.run('lobby/ready/unmark'),
        }),
      ]),
      build.file('lobby/ready/mark', [
        build.form('tag_add', { entities: '@s', tag: readyTag }),
        tell('@a', [self, { text: ' is ready.' }]),
      ]),
      build.file('lobby/ready/unmark', [
        build.form('tag_remove', { entities: '@s', tag: readyTag }),
        tell('@a', [self, { text: ' is not ready any more.' }]),
      ]),
    );
  }

  const board = two.board;
  if (board !== undefined) {
    files.push(
      build.file('lobby/board/show', [
        build.form('objective_display', { slot: 'sidebar', objective: board.objective }),
        build.setHolder('board_shown', 1),
      ]),
    );
    if (board.shows === 'time') files.push(...boardTimeFiles(build, board.objective));
  }
  return files;
}

/**
 * The board's times as text (K26): each player's score in ticks written as `m:ss.cc` with a fixed
 * number format, by a macro from the storage `<ns>:msm_games/game/<path>/lobby/board`.
 */
function boardTimeFiles(build: GameBuild, objective: string): OutputFile[] {
  const { names } = build;
  const own = names.objective;
  const storage = names.fn('lobby/board');
  const op = (holder: string, operation: string, other: string): string =>
    build.form('score_operation', {
      holders: names.holder(holder),
      objective: own,
      score_operation: operation,
      holder_2: names.holder(other),
      objective_2: own,
    });
  const constants: [string, number][] = [
    ['c_minus', -1],
    ['c_ticks_minute', 1200],
    ['c_ticks_second', 20],
    ['c_sixty', 60],
    ['c_ten', 10],
    ['c_five', 5],
  ];
  const update = [
    ...constants.map(([name, value]) => build.setHolder(name, value)),
    build.form('as_run', {
      entities: `@a[scores={${objective}=-2147483648..}]`,
      command: build.run('lobby/board/time'),
    }),
  ];
  const copy = (name: string, part: string): string =>
    build.form('score_operation', {
      holders: names.holder(name),
      objective: own,
      score_operation: '=',
      holder_2: names.holder(part),
      objective_2: own,
    });
  const time = [
    build.form('score_operation', {
      holders: names.holder('t'),
      objective: own,
      score_operation: '=',
      holder_2: '@s',
      objective_2: objective,
    }),
    build.form('if_score_run', {
      holder: names.holder('t'),
      objective: own,
      range: '..-1',
      command: op('t', '*=', 'c_minus'),
    }),
    copy('m', 't'),
    op('m', '/=', 'c_ticks_minute'),
    copy('s', 't'),
    op('s', '/=', 'c_ticks_second'),
    op('s', '%=', 'c_sixty'),
    copy('s1', 's'),
    op('s1', '/=', 'c_ten'),
    copy('s2', 's'),
    op('s2', '%=', 'c_ten'),
    copy('c', 't'),
    op('c', '%=', 'c_ticks_second'),
    op('c', '*=', 'c_five'),
    copy('c1', 'c'),
    op('c1', '/=', 'c_ten'),
    copy('c2', 'c'),
    op('c2', '%=', 'c_ten'),
    ...['m', 's1', 's2', 'c1', 'c2'].map((part) =>
      build.form('store_result_storage_run', {
        storage,
        nbt_path: part,
        scale: 1,
        command: build.form('score_get', { holder: names.holder(part), objective: own }),
      }),
    ),
    build.form('function_with_storage', { function: names.fn('lobby/board/write'), storage }),
  ];
  const write = [
    `$${build.form('score_number_format', {
      holders: '@s',
      objective,
      number_format: `fixed ${JSON.stringify({ text: '$(m):$(s1)$(s2).$(c1)$(c2)' })}`,
    })}`,
  ];
  return [
    build.file('lobby/board/update', update),
    build.file('lobby/board/time', time),
    build.file('lobby/board/write', write),
  ];
}

/** `teams/smallest`, run as a player: joins the split team with the fewest players still in. */
function smallestTeamFiles(build: GameBuild): OutputFile[] {
  const { game, names } = build;
  const objective = names.objective;
  const teamCount = (i: number): string => names.holder(`team${i}`);
  const min = names.holder('min');
  const lines: string[] = [];
  game.splitTeams.forEach((team, i) => {
    lines.push(...build.count(`team${i}`, `@a[tag=${names.tag('in')},team=${names.team(team)}]`));
  });
  lines.push(
    build.form('score_operation', {
      holders: min,
      objective,
      score_operation: '=',
      holder_2: teamCount(0),
      objective_2: objective,
    }),
  );
  for (let i = 1; i < game.splitTeams.length; i += 1) {
    lines.push(
      build.form('score_operation', {
        holders: min,
        objective,
        score_operation: '<',
        holder_2: teamCount(i),
        objective_2: objective,
      }),
    );
  }
  // Joining sets `#min` to -1, which no count equals, so only the first smallest team is joined.
  const files: OutputFile[] = [];
  game.splitTeams.forEach((team, i) => {
    lines.push(
      build.form('if_score_compare_run', {
        holder: teamCount(i),
        objective,
        comparison: '=',
        holder_2: min,
        objective_2: objective,
        command: build.run(`teams/join/${i}`),
      }),
    );
    files.push(
      build.file(`teams/join/${i}`, [
        build.form('team_join', { team: names.team(team), members: '@s' }),
        build.setHolder('min', -1),
      ]),
    );
  });
  return [build.file('teams/smallest', lines), ...files];
}
