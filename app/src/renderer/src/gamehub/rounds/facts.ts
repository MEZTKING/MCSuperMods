/**
 * What a round script reads of a game (B728): the `msm:game` element and the pieces it names,
 * with the names its lowering gives them, and its lobby's team areas, ready rule and board (B745). The games plugin's names (`lowering/game/names.ts`,
 * `shared-functions.ts`) are repeated here because the renderer does not import the plugin; the
 * round scripts' test plays them on the real lowered files, so a name that drifts fails there.
 *
 * B882 adds batch 3's readers (the flags, hills, mines, selling, ranks, kit choice, islands and
 * the main lobby, as `games.mcdoc` has them since B881) and the round's marks
 * ({@link roundMarks}): who carries which flag, who holds each hill and how full each mine is,
 * read from the world as the game left it, with the lines What happened says when they change
 * ({@link marksLines}). Try it's panel and the hub's round view read the same marks.
 */

import type { Json } from '@msm/plugin-api';
import type { LocalWorldSource } from '@msm/sim';

/** A games element as Try it and the hub hold it. */
export interface RoundElement {
  readonly id: string;
  readonly kind: string;
  readonly data: Json;
}

/** A world position. */
export type WorldPos = readonly [number, number, number];

/** A box of world positions, corners included. */
export interface WorldBox {
  readonly from: WorldPos;
  readonly to: WorldPos;
}

/** A team's place in the lobby (B745): walking into its box puts a player on the team. */
export interface LobbyTeamAreaFacts {
  /** The team's element id. */
  readonly teamId: string;
  /** The team's scoreboard name. */
  readonly team: string;
  /** The area's element id. */
  readonly areaId: string;
  /** The area's box, when the project has it. */
  readonly box: WorldBox | undefined;
}

/** The lobby as a round script reads it (B745's team areas, ready rule and board). */
export interface LobbyFacts {
  readonly spawn: WorldPos | undefined;
  /** The lobby's own area, when it names one the project has. */
  readonly area: WorldBox | undefined;
  readonly teamAreas: readonly LobbyTeamAreaFacts[];
  /** How many must be ready before a round starts; `undefined` when nobody is asked. */
  readonly ready:
    | { readonly needed: 'all' }
    | { readonly needed: 'count'; readonly count: number }
    | undefined;
  /** The board: its objective's scoreboard name and element id, and what its numbers mean. */
  readonly board:
    | {
        readonly objective: string;
        readonly objectiveId: string;
        readonly shows: 'time' | 'number';
      }
    | undefined;
}

/** One mechanic's data, as the game holds it. */
export type MechanicData = { readonly type: string } & { readonly [key: string]: Json };

/** A game as a round script reads it. */
export interface RoundFacts {
  readonly id: string;
  readonly namespace: string;
  /** The game's id path (`lifesteal`, `games/spleef`). */
  readonly path: string;
  readonly name: string;
  /** The game type (`lifesteal`, `bed_wars`, ...). */
  readonly type: string;
  readonly round: {
    readonly kind: 'rounds' | 'endless';
    readonly start: 'command' | 'enough_players' | 'world_start';
    readonly countdown: number;
  };
  readonly mechanics: readonly MechanicData[];
  /** The lobby's spawn, when the game has a lobby. */
  readonly lobbySpawn: WorldPos | undefined;
  /** The lobby's team areas, ready rule and board (B745), when the game has a lobby. */
  readonly lobby: LobbyFacts | undefined;
  /** The project's areas by id. */
  readonly areas: ReadonlyMap<string, WorldBox>;
  /** The teams' scoreboard names by element id. */
  readonly teams: ReadonlyMap<string, string>;
  /** The game's role ids, in order. */
  readonly roles: readonly string[];
  /** B882: the project's areas' names by id (an area with no name is left out). */
  readonly areaNames?: ReadonlyMap<string, string>;
  /** B882: the project's kits' names by id (a kit with no name is left out). */
  readonly kitNames?: ReadonlyMap<string, string>;
}

const isRecord = (value: Json | undefined): value is { readonly [key: string]: Json } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: Json | undefined, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;

const num = (value: Json | undefined, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** A world position from `[x, y, z]`, or `undefined`. */
export function posOf(value: Json | undefined): WorldPos | undefined {
  if (!Array.isArray(value) || value.length !== 3) return undefined;
  const out = value.map((axis) => (typeof axis === 'number' ? axis : Number.NaN));
  return out.every(Number.isFinite) ? (out as unknown as WorldPos) : undefined;
}

/** `<ns>` and `<path>` of an id. */
export function splitId(id: string): { readonly namespace: string; readonly path: string } {
  const at = id.indexOf(':');
  return at < 0
    ? { namespace: 'minecraft', path: id }
    : { namespace: id.slice(0, at), path: id.slice(at + 1) };
}

/** A path with `/` as `.`, as the games plugin names holders and tags. */
export const dotted = (path: string): string => path.replaceAll('/', '.');

/** A team's (or objective's) scoreboard name: `<ns>.<path>` with `/` as `.`. */
export const teamName = (id: string): string => {
  const { namespace, path } = splitId(id);
  return `${namespace}.${dotted(path)}`;
};

/** A function of the game: `<ns>:msm_games/game/<path>/<name>`. */
export const gameFunction = (facts: RoundFacts, name: string): string =>
  `${facts.namespace}:msm_games/game/${facts.path}/${name}`;

/** An entity tag of the game: `<ns>.game.<path>.<name>`. */
export const gameTag = (facts: RoundFacts, name: string): string =>
  `${facts.namespace}.game.${dotted(facts.path)}.${name}`;

/** The game's state objective (`<ns>.msm_game`) and a holder on it (`#<path>.<name>`). */
export const gameObjective = (facts: RoundFacts): string => `${facts.namespace}.msm_game`;
export const gameHolder = (facts: RoundFacts, name: string): string =>
  `#${dotted(facts.path)}.${name}`;

/** The trigger players say ready with: `<ns>.msm_ready` (the games plugin's `readyObjective`). */
export const readyObjective = (facts: RoundFacts): string => `${facts.namespace}.msm_ready`;

/** The tag of a player who said ready: `<ns>.game.<path>.ready`. */
export const readyTag = (facts: RoundFacts): string => gameTag(facts, 'ready');

/**
 * Whether a round of this game starts from its lobby's own steps (B745): players walk into team
 * areas, or say ready, before the round's clock starts.
 */
export const startsFromLobby = (facts: RoundFacts): boolean =>
  facts.lobby !== undefined &&
  (facts.lobby.teamAreas.length > 0 || facts.lobby.ready !== undefined);

/** The team area a team (scoreboard name or element id) walks into, or `undefined`. */
export function teamAreaOf(facts: RoundFacts, team: string): LobbyTeamAreaFacts | undefined {
  return facts.lobby?.teamAreas.find((one) => one.team === team || one.teamId === team);
}

/** A time in ticks as the board writes it: `m:ss.cc` (the games plugin's `lobby/board/time`). */
export function boardTime(ticks: number): string {
  const t = Math.abs(Math.trunc(ticks));
  const m = Math.floor(t / 1200);
  const s = Math.floor(t / 20) % 60;
  const c = (t % 20) * 5;
  return `${m}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

/** The round's states as `#<path>.state` holds them. */
export const ROUND_STATES = Object.freeze({ waiting: 0, countdown: 1, playing: 2, ending: 3 });

/** A mechanic of the game by type, or `undefined`. */
export function mechanicOf(facts: RoundFacts, type: string): MechanicData | undefined {
  return facts.mechanics.find((one) => one.type === type);
}

/**
 * The facts of a game among the project's elements: the one named, else the first `msm:game`;
 * `undefined` when there is none.
 */
export function roundFactsOf(
  elements: readonly RoundElement[],
  gameId?: string,
): RoundFacts | undefined {
  const game = elements.find(
    (one) => one.kind === 'msm:game' && (gameId === undefined || one.id === gameId),
  );
  if (game === undefined || !isRecord(game.data)) return undefined;
  const data = game.data;
  const round = isRecord(data.round) ? data.round : {};
  const lobby = isRecord(data.lobby) ? data.lobby : undefined;
  const areas = new Map<string, WorldBox>();
  const teams = new Map<string, string>();
  const areaNames = new Map<string, string>();
  const kitNames = new Map<string, string>();
  for (const one of elements) {
    if (!isRecord(one.data)) continue;
    if (one.kind === 'msm:area') {
      const from = posOf(one.data.from);
      const to = posOf(one.data.to);
      if (from !== undefined && to !== undefined) areas.set(one.id, { from, to });
      if (text(one.data.name) !== '') areaNames.set(one.id, text(one.data.name));
    } else if (one.kind === 'msm:team') teams.set(one.id, teamName(one.id));
    else if (one.kind === 'msm:kit' && text(one.data.name) !== '') {
      kitNames.set(one.id, text(one.data.name));
    }
  }
  const { namespace, path } = splitId(game.id);
  const mechanics = Array.isArray(data.mechanics)
    ? data.mechanics.filter(
        (one): one is MechanicData => isRecord(one) && typeof one.type === 'string',
      )
    : [];
  const roles = Array.isArray(data.roles)
    ? data.roles.flatMap((one) => (isRecord(one) && typeof one.id === 'string' ? [one.id] : []))
    : [];
  const kind = text(round.kind) === 'endless' ? 'endless' : 'rounds';
  const lobbyFacts = lobby === undefined ? undefined : readLobby(lobby, areas);
  const start = text(round.start, 'command');
  return {
    id: game.id,
    namespace,
    path,
    name: text(data.name, path),
    type: text(data.type, 'custom'),
    round: {
      kind,
      start: start === 'enough_players' || start === 'world_start' ? start : 'command',
      countdown: num(round.countdown, 0),
    },
    mechanics,
    lobbySpawn: lobby === undefined ? undefined : posOf(lobby.spawn),
    lobby: lobbyFacts,
    areas,
    teams,
    roles,
    areaNames,
    kitNames,
  };
}

/** The lobby's team areas, ready rule and board from its data. */
function readLobby(
  lobby: { readonly [key: string]: Json },
  areas: ReadonlyMap<string, WorldBox>,
): LobbyFacts {
  const teamAreas: LobbyTeamAreaFacts[] = [];
  if (Array.isArray(lobby.team_areas)) {
    for (const one of lobby.team_areas) {
      if (!isRecord(one)) continue;
      const teamId = text(one.team);
      const areaId = text(one.area);
      if (teamId === '' || areaId === '') continue;
      teamAreas.push({ teamId, team: teamName(teamId), areaId, box: areas.get(areaId) });
    }
  }
  const readyData = isRecord(lobby.ready) ? lobby.ready : undefined;
  const count = Math.trunc(num(readyData?.count, 0));
  const ready: LobbyFacts['ready'] =
    readyData === undefined
      ? undefined
      : readyData.needed === 'count' && count >= 1
        ? { needed: 'count', count }
        : { needed: 'all' };
  const boardData = isRecord(lobby.board) ? lobby.board : undefined;
  const objectiveId = text(boardData?.objective);
  const board: LobbyFacts['board'] =
    objectiveId === ''
      ? undefined
      : {
          objective: teamName(objectiveId),
          objectiveId,
          shows: boardData?.shows === 'time' ? 'time' : 'number',
        };
  return {
    spawn: posOf(lobby.spawn),
    area: areas.get(text(lobby.area)),
    teamAreas,
    ready,
    board,
  };
}

/** The middle of a box on its lowest blocks, where a player walking into it stands. */
export function boxMiddle(box: WorldBox): WorldPos {
  const low = (i: 0 | 1 | 2) => Math.min(box.from[i], box.to[i]);
  const high = (i: 0 | 1 | 2) => Math.max(box.from[i], box.to[i]);
  return [
    Math.floor((low(0) + high(0)) / 2) + 0.5,
    low(1),
    Math.floor((low(2) + high(2)) / 2) + 0.5,
  ];
}

/** Every world position a game names (lobby, areas, bases, generators, shops), for fitting. */
export function placesOf(facts: RoundFacts): WorldPos[] {
  const out: WorldPos[] = [];
  if (facts.lobbySpawn !== undefined) out.push(facts.lobbySpawn);
  for (const one of facts.lobby?.teamAreas ?? []) {
    if (one.box !== undefined) out.push(one.box.from, one.box.to);
  }
  for (const one of flagsOf(facts)) {
    out.push(one.at);
    if (one.base !== undefined) out.push(one.base.from, one.base.to);
  }
  for (const one of [...hillsOf(facts), ...minesOf(facts)]) {
    if (one.box !== undefined) out.push(one.box.from, one.box.to);
  }
  const sellArea = sellingOf(facts)?.area;
  if (sellArea !== undefined) out.push(sellArea.from, sellArea.to);
  for (const mechanic of facts.mechanics) {
    const floor = floorBox(facts, mechanic);
    if (floor !== undefined) out.push(floor.from, floor.to);
    for (const key of ['bases', 'generators', 'shops'] as const) {
      const list = mechanic[key];
      if (!Array.isArray(list)) continue;
      for (const one of list) {
        if (!isRecord(one)) continue;
        for (const field of ['bed', 'spawn', 'at'] as const) {
          const pos = posOf(one[field]);
          if (pos !== undefined) out.push(pos);
        }
      }
    }
  }
  return out;
}

/** A floor mechanic's box: its own `from` and `to`, else its area's. */
export function floorBox(facts: RoundFacts, mechanic: MechanicData): WorldBox | undefined {
  if (mechanic.type !== 'floor') return undefined;
  const from = posOf(mechanic.from);
  const to = posOf(mechanic.to);
  if (from !== undefined && to !== undefined) return { from, to };
  return facts.areas.get(text(mechanic.area));
}

/** The team bases of a `team_base` mechanic, in order. */
export function basesOf(
  facts: RoundFacts,
): { readonly team: string; readonly bed: WorldPos; readonly spawn: WorldPos }[] {
  const mechanic = mechanicOf(facts, 'team_base');
  const bases = mechanic?.bases;
  if (!Array.isArray(bases)) return [];
  return bases.flatMap((one) => {
    if (!isRecord(one)) return [];
    const bed = posOf(one.bed);
    const spawn = posOf(one.spawn);
    const team = text(one.team);
    return bed === undefined || spawn === undefined || team === ''
      ? []
      : [{ team: facts.teams.get(team) ?? teamName(team), bed, spawn }];
  });
}

// ---- Batch 3 (B882): the mechanics' places and the round's marks ------------------------------

/** A trigger of the game's namespace: `<ns>.<name>` (`msm_sell`, `msm_rankup`, `msm_home`). */
export const gameTrigger = (facts: RoundFacts, name: string): string =>
  `${facts.namespace}.${name}`;

/** A list of a mechanic's data, under the first of `keys` that holds one. */
function listIn(mechanic: MechanicData | undefined, ...keys: string[]): readonly Json[] {
  if (mechanic === undefined) return [];
  for (const key of keys) {
    const value = mechanic[key];
    if (Array.isArray(value)) return value;
  }
  return [];
}

/** An area's box: by id, or a `from` and `to` of its own. */
function boxIn(facts: RoundFacts, value: Json | undefined): WorldBox | undefined {
  if (typeof value === 'string') return facts.areas.get(value);
  if (!isRecord(value)) return undefined;
  const from = posOf(value.from);
  const to = posOf(value.to);
  return from === undefined || to === undefined ? undefined : { from, to };
}

/** An area's name in words: its own, else the last part of its id with spaces. */
export function areaWords(facts: RoundFacts, id: string): string {
  const own = facts.areaNames?.get(id);
  if (own !== undefined) return own;
  const path = splitId(id).path;
  return path.slice(path.lastIndexOf('/') + 1).replaceAll('_', ' ');
}

/** One team's flag (the `flag` mechanic, K35). */
export interface FlagFacts {
  /** The team's element id and scoreboard name. */
  readonly teamId: string;
  readonly team: string;
  /** Where the flag's banner stands at home. */
  readonly at: WorldPos;
  /** The team's base: a player of another team takes the flag by walking in. */
  readonly baseId: string;
  readonly base: WorldBox | undefined;
}

/** The flags of a game's `flag` mechanic, in order. */
export function flagsOf(facts: RoundFacts): FlagFacts[] {
  return listIn(mechanicOf(facts, 'flag'), 'flags', 'teams').flatMap((one) => {
    if (!isRecord(one)) return [];
    const teamId = text(one.team);
    const at = posOf(one.at) ?? posOf(one.place);
    const baseValue = one.base ?? one.area;
    if (teamId === '' || at === undefined) return [];
    return [
      {
        teamId,
        team: facts.teams.get(teamId) ?? teamName(teamId),
        at,
        baseId: typeof baseValue === 'string' ? baseValue : '',
        base: boxIn(facts, baseValue),
      },
    ];
  });
}

/** One hill (the `hill` mechanic, K36). */
export interface HillFacts {
  readonly id: string;
  readonly name: string;
  readonly box: WorldBox | undefined;
}

/** The hills of a game's `hill` mechanic, and whether they are held by teams. */
export function hillsOf(facts: RoundFacts): HillFacts[] {
  return listIn(mechanicOf(facts, 'hill'), 'hills', 'areas').flatMap((one) => {
    const id = typeof one === 'string' ? one : isRecord(one) ? text(one.area) : '';
    if (id === '') return [];
    return [{ id, name: areaWords(facts, id), box: facts.areas.get(id) }];
  });
}

/** Whether a game's hills are held by players (`by: players`) rather than teams. */
export const hillsByPlayers = (facts: RoundFacts): boolean =>
  mechanicOf(facts, 'hill')?.by === 'players';

/** One mine (the `mines` mechanic, K39). */
export interface MineFacts {
  readonly name: string;
  readonly areaId: string;
  readonly box: WorldBox | undefined;
  readonly exit: WorldPos | undefined;
}

/** The mines of a game's `mines` mechanic, in order. */
export function minesOf(facts: RoundFacts): MineFacts[] {
  return listIn(mechanicOf(facts, 'mines'), 'mines').flatMap((one) => {
    if (!isRecord(one)) return [];
    const areaId = text(one.area);
    const name = text(one.name, areaId === '' ? 'Mine' : areaWords(facts, areaId));
    const box = boxIn(facts, one.area);
    return box === undefined && areaId === '' ? [] : [{ name, areaId, box, exit: posOf(one.exit) }];
  });
}

/** What a game's `selling` mechanic sells (K40). */
export interface SellingFacts {
  /** The money's scoreboard name. */
  readonly money: string;
  readonly prices: readonly { readonly item: string; readonly price: number }[];
  readonly ways: readonly string[];
  /** The sell area, for the way `area`. */
  readonly area: WorldBox | undefined;
}

/** The game's selling, or `undefined`. */
export function sellingOf(facts: RoundFacts): SellingFacts | undefined {
  const mechanic = mechanicOf(facts, 'selling');
  if (mechanic === undefined) return undefined;
  const money = text(mechanic.money);
  const prices = listIn(mechanic, 'prices').flatMap((one) =>
    isRecord(one) && text(one.item) !== ''
      ? [{ item: text(one.item), price: num(one.price, 1) }]
      : [],
  );
  const ways = listIn(mechanic, 'ways').flatMap((one) => (typeof one === 'string' ? [one] : []));
  return {
    money: money === '' ? gameTrigger(facts, 'msm_money') : teamName(money),
    prices,
    ways: ways.length === 0 ? ['trigger'] : ways,
    area: boxIn(facts, mechanic.area),
  };
}

/** The ranks of a game's `ranks` mechanic, in order (K41). */
export function ranksOf(
  facts: RoundFacts,
): { readonly id: string; readonly name: string; readonly price: number }[] {
  return listIn(mechanicOf(facts, 'ranks'), 'ranks').flatMap((one) =>
    isRecord(one) && text(one.id) !== ''
      ? [{ id: text(one.id), name: text(one.name, text(one.id)), price: num(one.price, 0) }]
      : [],
  );
}

/** The kits a game's `kit_choice` mechanic offers, in its menu's order (K38). */
export function kitChoicesOf(facts: RoundFacts): { readonly kit: string; readonly name: string }[] {
  return listIn(mechanicOf(facts, 'kit_choice'), 'kits').flatMap((one) => {
    if (!isRecord(one) || text(one.kit) === '') return [];
    const kit = text(one.kit);
    const words = splitId(kit).path.replaceAll('/', ' ').replaceAll('_', ' ');
    return [{ kit, name: text(one.name, facts.kitNames?.get(kit) ?? words) }];
  });
}

/** Whether a game sends players home by `/trigger` (the `own_islands` mechanic's `home`, K43). */
export const hasHome = (facts: RoundFacts): boolean =>
  mechanicOf(facts, 'own_islands')?.home === true;

/** A main lobby (`msm:main_lobby`, K45) as a script chooses a game on it. */
export interface MainLobbyFacts {
  readonly id: string;
  readonly namespace: string;
  readonly choose: 'walk' | 'menu' | 'vote' | 'in_order';
  readonly games: readonly {
    readonly game: string;
    readonly name: string;
    readonly padId: string;
    readonly pad: WorldBox | undefined;
  }[];
}

/** The project's main lobby, or `undefined`. */
export function mainLobbyOf(elements: readonly RoundElement[]): MainLobbyFacts | undefined {
  const lobby = elements.find((one) => one.kind === 'msm:main_lobby');
  if (lobby === undefined || !isRecord(lobby.data)) return undefined;
  const areas = new Map<string, WorldBox>();
  const names = new Map<string, string>();
  for (const one of elements) {
    if (!isRecord(one.data)) continue;
    if (one.kind === 'msm:area') {
      const from = posOf(one.data.from);
      const to = posOf(one.data.to);
      if (from !== undefined && to !== undefined) areas.set(one.id, { from, to });
    } else if (one.kind === 'msm:game') names.set(one.id, text(one.data.name));
  }
  const choose = text(lobby.data.choose, 'walk');
  const games = Array.isArray(lobby.data.games) ? lobby.data.games : [];
  return {
    id: lobby.id,
    namespace: splitId(lobby.id).namespace,
    choose: choose === 'menu' || choose === 'vote' || choose === 'in_order' ? choose : 'walk',
    games: games.flatMap((one) => {
      if (!isRecord(one) || text(one.game) === '') return [];
      const game = text(one.game);
      const padId = text(one.pad);
      const own = names.get(game);
      return [
        {
          game,
          name: text(one.name, own === undefined || own === '' ? splitId(game).path : own),
          padId,
          pad: areas.get(padId),
        },
      ];
    }),
  };
}

/** What the round shows of batch 3's mechanics now (the live view's marks). */
export interface RoundMarks {
  readonly flags: readonly {
    /** The flag's team: scoreboard name, name in words and chat colour. */
    readonly team: string;
    readonly words: string;
    readonly colour: string | null;
    /** Whether its banner stands at home (`undefined` when its place is outside the area). */
    readonly home: boolean | undefined;
    /** Who carries it, or `null`. */
    readonly carrier: string | null;
  }[];
  readonly hills: readonly {
    readonly id: string;
    readonly name: string;
    /** The teams (scoreboard names) or players standing on it. */
    readonly on: readonly string[];
    /** The one holding it alone, in words, and its colour; `null` when nobody or contested. */
    readonly holder: string | null;
    readonly colour: string | null;
  }[];
  readonly mines: readonly {
    readonly name: string;
    /** The blocks left and the blocks it holds in the test area. */
    readonly left: number;
    readonly size: number;
  }[];
}

/** Chat colours to the dye a banner of that colour is made of. */
const BANNER_DYES: Readonly<Record<string, string>> = Object.freeze({
  black: 'black',
  dark_blue: 'blue',
  dark_green: 'green',
  dark_aqua: 'cyan',
  dark_red: 'red',
  dark_purple: 'purple',
  gold: 'orange',
  gray: 'light_gray',
  dark_gray: 'gray',
  blue: 'blue',
  green: 'lime',
  aqua: 'light_blue',
  red: 'red',
  light_purple: 'magenta',
  yellow: 'yellow',
  white: 'white',
});

/** Whether a player's feet stand in a box (its blocks, corners included). */
function standsIn(pos: readonly [number, number, number], box: WorldBox): boolean {
  for (const i of [0, 1, 2] as const) {
    const low = Math.min(box.from[i], box.to[i]);
    const high = Math.max(box.from[i], box.to[i]) + 1;
    if (pos[i] < low || pos[i] >= high) return false;
  }
  return true;
}

/** The marks of a round now: flags, hills and mines read from the world (B882). */
export function roundMarks(source: LocalWorldSource, facts: RoundFacts): RoundMarks {
  const { state } = source.functions;
  const { corner } = state;
  const cell = (pos: WorldPos) => ({
    x: Math.floor(pos[0] - corner.x),
    y: Math.floor(pos[1] - corner.y),
    z: Math.floor(pos[2] - corner.z),
  });
  const views = source.practice
    .views()
    .filter((one) => one.online && !one.dead && one.gameMode !== 'spectator');
  const teamWords = (team: string): string =>
    state.teams.get(team)?.displayName ?? splitId(team.replace('.', ':')).path;
  const teamColour = (team: string): string | null => {
    const colour = state.teams.get(team)?.colour;
    return colour === undefined || colour === 'reset' ? null : colour;
  };
  const heads = new Map<string, string>();
  for (const view of views) {
    const head = state.games.slots.get(view.name)?.get('armor.head');
    if (head?.id.endsWith('_banner') === true) heads.set(view.name, head.id);
  }
  const taken = new Set<string>();
  const flags = flagsOf(facts).map((flag) => {
    const at = cell(flag.at);
    const block = source.world.inBounds(at) ? source.world.get(at) : null;
    const home = source.world.inBounds(at) ? block?.name.endsWith('banner') === true : undefined;
    const colour = teamColour(flag.team);
    const dye = colour === null ? undefined : BANNER_DYES[colour];
    let carrier: string | null = null;
    for (const [name, banner] of heads) {
      if (taken.has(name) || state.teamOf.get(name) === flag.team) continue;
      if (dye !== undefined && banner !== `minecraft:${dye}_banner`) continue;
      carrier = name;
      break;
    }
    if (carrier !== null) taken.add(carrier);
    return { team: flag.team, words: teamWords(flag.team), colour, home, carrier };
  });
  const byPlayers = hillsByPlayers(facts);
  const hills = hillsOf(facts).map((hill) => {
    const on = new Set<string>();
    if (hill.box !== undefined) {
      for (const view of views) {
        if (!standsIn(view.pos, hill.box)) continue;
        const team = state.teamOf.get(view.name);
        if (byPlayers || team === undefined) on.add(view.name);
        else on.add(team);
      }
    }
    const list = [...on].sort();
    const one = list.length === 1 ? (list[0] as string) : null;
    const isTeam = one !== null && state.teams.has(one);
    return {
      id: hill.id,
      name: hill.name,
      on: list,
      holder: one === null ? null : isTeam ? teamWords(one) : one,
      colour: one !== null && isTeam ? teamColour(one) : null,
    };
  });
  const mines = minesOf(facts).map((mine) => {
    let left = 0;
    let size = 0;
    const box = mine.box;
    if (box !== undefined) {
      const low = cell([
        Math.min(box.from[0], box.to[0]),
        Math.min(box.from[1], box.to[1]),
        Math.min(box.from[2], box.to[2]),
      ]);
      const high = cell([
        Math.max(box.from[0], box.to[0]),
        Math.max(box.from[1], box.to[1]),
        Math.max(box.from[2], box.to[2]),
      ]);
      for (let y = low.y; y <= high.y; y += 1) {
        for (let z = low.z; z <= high.z; z += 1) {
          for (let x = low.x; x <= high.x; x += 1) {
            const pos = { x, y, z };
            if (!source.world.inBounds(pos)) continue;
            size += 1;
            if (source.world.get(pos) !== null) left += 1;
          }
        }
      }
    }
    return { name: mine.name, left, size };
  });
  return { flags, hills, mines };
}

/** A mine's share left in quarters (0 to 4), or -1 when it is not in the test area. */
const quarters = (mine: RoundMarks['mines'][number]): number =>
  mine.size === 0 ? -1 : Math.floor((mine.left / mine.size) * 4);

/**
 * What What happened says when the marks change (B882): "Ann took the red flag.", "Ann captured
 * the red flag.", "The red flag is home.", "Blue holds the Hill.", "Mine A is 50 % full.". The
 * first marks of a round (`before` undefined) say nothing.
 */
export function marksLines(
  before: RoundMarks | undefined,
  after: RoundMarks,
  facts: RoundFacts,
  teamOf: (name: string) => string | undefined,
  standsAt: (name: string) => readonly [number, number, number] | undefined,
): string[] {
  if (before === undefined) return [];
  const out: string[] = [];
  after.flags.forEach((flag, index) => {
    const was = before.flags[index];
    if (was === undefined || was.team !== flag.team) return;
    const words = `the ${flag.words.toLowerCase()} flag`;
    if (was.carrier === null && flag.carrier !== null) {
      out.push(`${flag.carrier} took ${words}.`);
    } else if (was.carrier !== null && flag.carrier === null) {
      const team = teamOf(was.carrier);
      const base = flagsOf(facts).find((one) => one.team === team)?.base;
      const at = standsAt(was.carrier);
      if (base !== undefined && at !== undefined && standsIn(at, base)) {
        out.push(`${was.carrier} captured ${words}.`);
      } else if (flag.home === true) out.push(`${capital(words)} is home.`);
      else out.push(`${was.carrier} dropped ${words}.`);
    } else if (flag.carrier === null && was.home === false && flag.home === true) {
      out.push(`${capital(words)} is home.`);
    }
  });
  after.hills.forEach((hill, index) => {
    const was = before.hills[index];
    if (was === undefined || was.id !== hill.id) return;
    if (was.on.join('\n') === hill.on.join('\n')) return;
    if (hill.holder !== null && hill.holder !== was.holder) {
      out.push(`${hill.holder} holds ${hill.name}.`);
    } else if (hill.on.length > 1 && was.on.length <= 1) out.push(`${hill.name} is contested.`);
    else if (hill.on.length === 0 && was.on.length > 0) out.push(`Nobody holds ${hill.name}.`);
  });
  after.mines.forEach((mine, index) => {
    const was = before.mines[index];
    if (was === undefined || was.name !== mine.name) return;
    const now = quarters(mine);
    const then = quarters(was);
    if (now < 0 || then < 0) return;
    if (now < then) out.push(`${mine.name} is ${now * 25} % full.`);
    else if (now > then && mine.left - was.left >= mine.size / 4) {
      out.push(`${mine.name} filled up again.`);
    }
  });
  return out;
}

const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);
