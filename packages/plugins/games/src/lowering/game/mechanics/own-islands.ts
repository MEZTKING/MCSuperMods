/**
 * The mechanic `own_islands` of `msm:game` (ADR 0132 D12; B887, the B880 spike's K43 and limits
 * GL28, GL32 and GL33): an island of their own for each player (or each team), placed on a grid
 * the first time they are put in. Island `n` (1, 2, 3 and on, in the order they are given out)
 * has its corner at `origin` moved `(n - 1) % columns` steps along x and `(n - 1) / columns` steps
 * along z; the islands are never taken back, so the next free place is the next number.
 *
 * Placing (K43): the island's chunks are kept loaded (`forceload add`, a box of
 * {@link ISLAND_LOADED} by {@link ISLAND_LOADED} columns from its corner, as the world setup's
 * start keeps its own) only for the tick it is placed by `place template`, then released; without
 * it `place template` in a chunk nobody has loaded fails (GL33). The island's number is kept on
 * the player's score `<ns>.msm_island`, so leaving and a restart keep it, and the player's spawn
 * point is set on it, at `spawn` from its corner (a spawn point inside a block is dropped at the
 * respawn, GL32: the check says so). With `home`, `/trigger <ns>.msm_home` sends a player back.
 *
 * With `per: team`, each of the game's teams (the lobby's split, else every team it names) gets
 * one island, kept on the holder `#<path>.island_team_<k>`, and its players share it; a player
 * on no team gets an island of their own.
 *
 * Functions under `<ns>:msm_games/game/<path>/own_islands/` (the coordinates are worked out on the
 * game's objective, written to the storage `<ns>:msm_games/game/<path>/own_islands` and used by
 * two macro functions):
 *
 * - `load` (every load): the objectives `<ns>.msm_island` and, with `home`, the trigger
 *   `<ns>.msm_home`;
 * - `deal` (hook `player_in`, as the player): a player (or team) with no island yet gets the
 *   next one (`new`, `team/<k>`), then everyone is sent to theirs (`go`);
 * - `new` (as the player): the next number, `where`, then `place` with the storage;
 * - `where` (as the player): the island's corner, its loaded box and the spawn, from the
 *   player's number;
 * - `place` (macro): kept loaded, placed, released, in the game's dimension;
 * - `go` (as the player): `where`, then `send` (macro): to the spawn, and the spawn point set;
 * - with `home`: `tick` (hook `tick`) arms the trigger of everyone with an island and runs `home`
 *   as each who used it.
 */
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { blockPos, bool, num } from '../../shared-functions';
import { START_AREA } from '../../start';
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
import { startSpotTeams } from './start-spots';

/**
 * Whether the Game Studio offers `own_islands` and its lowering is real (B887). While it was
 * `false`, a game that had it lowered nothing for it and its check reported one info problem.
 */
export const OWN_ISLANDS_LISTED = true;

/**
 * The columns kept loaded while an island is placed, from its corner along x and z: the world
 * setup's start area (`START_AREA`, 48), so an island may be as wide as a start.
 */
export const ISLAND_LOADED = START_AREA;

/** An `own_islands` mechanic read, with its defaults and the schema's limits. */
export interface OwnIslandsSettings {
  /** The island's structure template id, or `undefined` when none is set. */
  readonly island: string | undefined;
  readonly per: 'player' | 'team';
  readonly origin: readonly [number, number, number];
  readonly step: number;
  readonly columns: number;
  /** The spawn, from the island's corner. */
  readonly spawn: readonly [number, number, number];
  readonly home: boolean;
}

const ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

const whole = (value: Json | undefined, fallback: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, Math.trunc(num(value, fallback))));

/** Reads an `own_islands` mechanic. */
export function readOwnIslands(mechanic: JsonObject): OwnIslandsSettings {
  const island =
    typeof mechanic.island === 'string' && ID.test(mechanic.island) ? mechanic.island : undefined;
  return {
    island,
    per: mechanic.per === 'team' ? 'team' : 'player',
    origin: blockPos(mechanic.origin),
    step: whole(mechanic.step, 1000, 16, 10_000),
    columns: whole(mechanic.columns, 10, 1, 1000),
    spawn: blockPos(mechanic.spawn),
    home: bool(mechanic.home, true),
  };
}

/** The corner of island `n` (1 for the first). */
export function islandCorner(settings: OwnIslandsSettings, n: number): [number, number, number] {
  const i = Math.max(0, n - 1);
  const [x, y, z] = settings.origin;
  return [
    x + (i % settings.columns) * settings.step,
    y,
    z + Math.floor(i / settings.columns) * settings.step,
  ];
}

/** Where the players of island `n` stand and respawn: its corner moved by `spawn`. */
export function islandSpawn(settings: OwnIslandsSettings, n: number): [number, number, number] {
  const [x, y, z] = islandCorner(settings, n);
  return [x + settings.spawn[0], y + settings.spawn[1], z + settings.spawn[2]];
}

/** The island objective, each player's island number: `<ns>.msm_island`. */
export const islandObjective = (namespace: string): string =>
  mechanicObjective(namespace, 'island');

/** The home trigger: `<ns>.msm_home` (B882's `go_home` step sets it to 1). */
export const homeObjective = (namespace: string): string => mechanicObjective(namespace, 'home');

/** The holder of how many islands were given out (the last island's number). */
export const ISLANDS_HOLDER = 'islands';

/** The holder of team `k`'s island number (`per: team`). */
export const islandTeamHolder = (k: number): string => `island_team_${k}`;

/**
 * What a player is told after their name when they get an island ("Ann, this is your island:
 * island 2."): the name is in the line, so the live views can read who got which island.
 */
export const ISLAND_TOLD = ', this is your island: island ';

/** What a team's player is told after their name when they are put on its island. */
export const TEAM_ISLAND_TOLD = ', this is your team’s island: island ';

/** The game's `own_islands` mechanic, if it has one. */
export const ownIslandsOf = (mechanics: readonly JsonObject[]): OwnIslandsSettings | undefined => {
  const found = mechanics.find((one) => one.type === 'own_islands');
  return found === undefined ? undefined : readOwnIslands(found);
};

/** The holders `where` works the coordinates out on. */
const H = {
  i: 'island_i',
  x: 'island_x',
  z: 'island_z',
  columns: 'island_columns',
  step: 'island_step',
} as const;

/** `scoreboard players add` (or `remove`) of `by` to holder `name`; nothing when `by` is 0. */
function shift(build: MechanicBuild, name: string, by: number): string[] {
  if (by === 0) return [];
  return [
    build.form(by > 0 ? 'score_add' : 'score_remove', {
      holders: build.names.holder(name),
      objective: build.names.objective,
      score: Math.abs(by),
    }),
  ];
}

/** `holder <operation> other` on the game's objective. */
function operate(build: MechanicBuild, holder: string, operation: string, other: string): string {
  const { names } = build;
  return build.form('score_operation', {
    holders: names.holder(holder),
    objective: names.objective,
    score_operation: operation,
    holder_2: names.holder(other),
    objective_2: names.objective,
  });
}

/** Writes holder `name` into the storage at `key`. */
function store(build: MechanicBuild, storage: string, key: string, name: string): string {
  return build.form('store_result_storage_run', {
    storage,
    nbt_path: key,
    scale: 1,
    command: build.form('score_get', {
      holder: build.names.holder(name),
      objective: build.names.objective,
    }),
  });
}

/** The lines of `where`: the player's island's corner, loaded box and spawn into the storage. */
function whereLines(build: MechanicBuild, settings: OwnIslandsSettings, storage: string): string[] {
  const { names, game } = build;
  const island = islandObjective(game.namespace);
  const [ox, , oz] = settings.origin;
  const [sx, , sz] = settings.spawn;
  const edge = ISLAND_LOADED - 1;
  return [
    build.setHolder(H.columns, settings.columns),
    build.setHolder(H.step, settings.step),
    build.form('score_operation', {
      holders: names.holder(H.i),
      objective: names.objective,
      score_operation: '=',
      holder_2: '@s',
      objective_2: island,
    }),
    build.form('score_remove', {
      holders: names.holder(H.i),
      objective: names.objective,
      score: 1,
    }),
    operate(build, H.x, '=', H.i),
    operate(build, H.x, '%=', H.columns),
    operate(build, H.x, '*=', H.step),
    ...shift(build, H.x, ox),
    operate(build, H.z, '=', H.i),
    operate(build, H.z, '/=', H.columns),
    operate(build, H.z, '*=', H.step),
    ...shift(build, H.z, oz),
    store(build, storage, 'x', H.x),
    store(build, storage, 'z', H.z),
    ...shift(build, H.x, edge),
    ...shift(build, H.z, edge),
    store(build, storage, 'x2', H.x),
    store(build, storage, 'z2', H.z),
    ...shift(build, H.x, sx - edge),
    ...shift(build, H.z, sz - edge),
    store(build, storage, 'sx', H.x),
    store(build, storage, 'sz', H.z),
  ];
}

/** Lowers the `own_islands` mechanic. */
export const lowerOwnIslands: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { names, form, game } = build;
  const settings = readOwnIslands(mechanic);
  if (settings.island === undefined) return [];
  const island = islandObjective(game.namespace);
  const home = homeObjective(game.namespace);
  const storage = build.storage('own_islands');
  const fn = (name: string): string => `own_islands/${name}`;
  const run = (name: string): string => build.run(fn(name));
  const inGame = (command: string): string =>
    form('in_run', { dimension: game.dimension, command });
  const y = settings.origin[1];
  const spawnY = y + settings.spawn[1];
  const box = { x1: '$(x)', z1: '$(z)', x2: '$(x2)', z2: '$(z2)' };
  const hasIsland = (command: string, unless = false): string =>
    form(unless ? 'unless_score_run' : 'if_score_run', {
      holder: '@s',
      objective: island,
      range: '1..',
      command,
    });
  const told = (words: string) =>
    build.tell('@s', [
      { selector: '@s' },
      { text: words },
      { score: { name: '@s', objective: island } },
      { text: '.' },
    ]);

  const load = [form('objective_add', { objective: island, criterion: 'dummy' })];
  if (settings.home) load.push(form('objective_add', { objective: home, criterion: 'trigger' }));

  const teams = settings.per === 'team' ? startSpotTeams(context.element) : [];
  const deal = [
    ...teams.map((team, k) =>
      form('if_entity_run', {
        entities: `@s[team=${names.team(team)}]`,
        command: run(`team/${k}`),
      }),
    ),
    hasIsland(run('new'), true),
    run('go'),
  ];
  const fresh = [
    form('score_add', {
      holders: names.holder(ISLANDS_HOLDER),
      objective: names.objective,
      score: 1,
    }),
    form('score_operation', {
      holders: '@s',
      objective: island,
      score_operation: '=',
      holder_2: names.holder(ISLANDS_HOLDER),
      objective_2: names.objective,
    }),
    run('where'),
    form('function_with_storage', { function: names.fn(fn('place')), storage }),
    told(ISLAND_TOLD),
  ];
  // Macro lines: `$(x)` and the others are filled from the storage when the function runs.
  const place = [
    `$${inGame(form('forceload_add', box))}`,
    `$${inGame(form('place_template', { template: settings.island, x: '$(x)', y, z: '$(z)' }))}`,
    `$${inGame(form('forceload_remove', box))}`,
  ];
  const send = [
    `$${inGame(form('teleport', { entities: '@s', x: '$(sx)', y: spawnY, z: '$(sz)' }))}`,
    `$${inGame(form('spawn_point', { players: '@s', x: '$(sx)', y: spawnY, z: '$(sz)' }))}`,
  ];
  const go = [
    run('where'),
    form('function_with_storage', { function: names.fn(fn('send')), storage }),
  ];

  const files: OutputFile[] = [
    ...build.loadFiles(fn('load'), load),
    build.file(fn('deal'), deal),
    build.onHook('player_in', fn('deal')),
    build.file(fn('new'), fresh),
    build.file(fn('where'), whereLines(build, settings, storage)),
    build.file(fn('place'), place),
    build.file(fn('go'), go),
    build.file(fn('send'), send),
  ];
  teams.forEach((_team, k) => {
    const holder = names.holder(islandTeamHolder(k));
    files.push(
      build.file(fn(`team/${k}`), [
        form('unless_score_run', {
          holder,
          objective: names.objective,
          range: '1..',
          command: run(`team/${k}/new`),
        }),
        form('score_operation', {
          holders: '@s',
          objective: island,
          score_operation: '=',
          holder_2: holder,
          objective_2: names.objective,
        }),
        told(TEAM_ISLAND_TOLD),
      ]),
      build.file(fn(`team/${k}/new`), [
        form('score_add', {
          holders: names.holder(ISLANDS_HOLDER),
          objective: names.objective,
          score: 1,
        }),
        form('score_operation', {
          holders: holder,
          objective: names.objective,
          score_operation: '=',
          holder_2: names.holder(ISLANDS_HOLDER),
          objective_2: names.objective,
        }),
        form('score_operation', {
          holders: '@s',
          objective: island,
          score_operation: '=',
          holder_2: holder,
          objective_2: names.objective,
        }),
        run('where'),
        form('function_with_storage', { function: names.fn(fn('place')), storage }),
      ]),
    );
  });
  if (settings.home) {
    files.push(
      build.file(fn('tick'), [
        form('score_enable', { holders: `@a[scores={${island}=1..}]`, objective: home }),
        form('as_run', { entities: `@a[scores={${home}=1..}]`, command: run('home') }),
      ]),
      build.onHook('tick', fn('tick')),
      build.file(fn('home'), [
        form('score_set', { holders: '@s', objective: home, score: 0 }),
        hasIsland(run('go')),
        hasIsland(build.say('@s', 'You are back on your island.')),
      ]),
    );
  }
  return files;
};

/** The ids the `own_islands` mechanic of a game writes. */
export const ownIslandsGeneratedIds: MechanicIds = (mechanic, element) => {
  const settings = readOwnIslands(mechanic);
  if (settings.island === undefined) return {};
  const names = namesOf(element);
  const teams = settings.per === 'team' ? startSpotTeams(element) : [];
  const functions = [
    'load',
    'deal',
    'new',
    'where',
    'place',
    'go',
    'send',
    ...teams.flatMap((_team, k) => [`team/${k}`, `team/${k}/new`]),
    ...(settings.home ? ['tick', 'home'] : []),
  ];
  const list = addGameIds(
    new IdList(),
    names,
    functions.map((name) => `own_islands/${name}`),
    settings.home ? ['player_in', 'tick'] : ['player_in'],
    true,
  ).add('objective', islandObjective(names.namespace));
  if (settings.home) list.add('objective', homeObjective(names.namespace));
  return list.done();
};
