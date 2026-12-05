/**
 * What the main lobby's tests share (B886): the built community games of
 * `fixtures/sample-community-games` moved into one namespace (`night`, as a mod with several games
 * has them, the B880 spike's K44), a main lobby that lists some of them with a pad each, the main
 * lobby's expander applied to copies as the host applies it, and a headless play-through over the
 * real lowered files in Try it's function engine with practice players.
 *
 * {@link playMainLobby} is the play-through the Main lobby Studio's live view (B889) draws: it
 * returns each step's state (the chosen game, where the players stand, the lines said).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Element, ElementPatch, Json, JsonObject, TargetFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { GAMES_KIND_IDS, mainLobbyPatches } from '../../src/index';
import { floorAreaPatches } from '../../src/lowering/game/mechanics/floor';
import { ENDING_SECONDS } from '../../src/lowering/game/names';
import { mainLobbyMenuDialog } from '../../src/lowering/main-lobby/index';
import { type Play, play } from '../game/mechanics/sim-support';
import { element } from '../pieces-support';

const [BUNDLE] = builtInTargets;
if (BUNDLE === undefined) throw new Error('no built-in target');
const TARGET = BUNDLE.target as TargetFacts;

const REPO_ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const FIXTURES = join(REPO_ROOT, 'fixtures', 'sample-community-games');

/** The one namespace every game is moved into. */
export const NS = 'night';

/** The twelve built games' fixture folders, in the catalogue's order of batches 1 and 2. */
export const TWELVE = [
  'spleef',
  'tnt-run',
  'sky-battles',
  'parkour',
  'bed-wars',
  'build-battle',
  'hide-and-seek',
  'murder-mystery',
  'survival-games',
  'lifesteal',
  'manhunt',
  'uhc',
] as const;

function jsonFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return jsonFiles(path);
    return name.endsWith('.json') ? [path] : [];
  });
}

const KINDS = new Set<string>(GAMES_KIND_IDS);

/**
 * The games kinds' elements of a built community game, moved into {@link NS} (every
 * `msm_sample_<game>` of ids, references and generated names becomes `night`), without its world
 * setup: a mod has one, and the main lobby is where players arrive.
 */
export function fixtureElements(folder: string): Element[] {
  const files = jsonFiles(join(FIXTURES, folder, 'content'));
  return files
    .map((path) => readFileSync(path, 'utf8').replaceAll(/msm_sample_[a-z_]+/g, NS))
    .map((text) => JSON.parse(text) as Element)
    .filter((one) => KINDS.has(one.kind) && one.kind !== 'msm:world_setup');
}

/** The game element of a fixture's elements. */
export const gameOf = (elements: readonly Element[]): Element => {
  const game = elements.find((one) => one.kind === 'msm:game');
  if (game === undefined) throw new Error('no game');
  return game;
};

/** The main lobby's spawn in the play-throughs (in Try it's test area at {@link CORNER}). */
export const SPAWN: readonly [number, number, number] = [0, 110, 16];

/** Where Try it's test area's block 0, 0, 0 stands (the area is 48 by 32 by 48). */
export const CORNER = { x: -24, y: 90, z: -24 };

/** The pad of the n-th game (from 1): a 3 by 1 by 3 box in a row before the spawn. */
export function padBox(n: number): {
  from: [number, number, number];
  to: [number, number, number];
} {
  const x = -10 + (n - 1) * 5;
  return { from: [x, 110, 10], to: [x + 2, 110, 12] };
}

/** The middle of the n-th game's pad, where a practice player stands on it. */
export const padMiddle = (n: number): [number, number, number] => {
  const { from } = padBox(n);
  return [from[0] + 1, from[1], from[2] + 1];
};

/** The pad areas of `count` games, `night:pads/<n>`. */
export const padAreas = (count: number): Element[] =>
  Array.from({ length: count }, (_unused, i) => {
    const { from, to } = padBox(i + 1);
    return element('msm:area', `${NS}:pads/${i + 1}`, {
      name: `Pad ${i + 1}`,
      dimension: 'minecraft:overworld',
      from,
      to,
    });
  });

/** A main lobby `night:lobby` listing `games` (ids), with `extra` data. */
export function mainLobbyElement(
  games: readonly string[],
  extra: Record<string, Json> = {},
): Element {
  return element('msm:main_lobby', `${NS}:lobby`, {
    name: 'Game night',
    spawn: [...SPAWN],
    games: games.map((game, i) => ({
      game,
      icon: 'minecraft:compass',
      pad: `${NS}:pads/${i + 1}`,
    })),
    choose: 'walk',
    after_round: 'back_here',
    ...extra,
  });
}

/** Sets `value` at `path` in a copy of `data` (missing objects made), as the host applies a patch. */
function setAt(data: Json, path: readonly (string | number)[], value: Json): Json {
  if (path.length === 0) return structuredClone(value);
  const copy = structuredClone(data) as JsonObject | Json[];
  let node: JsonObject | Json[] = copy;
  path.slice(0, -1).forEach((key) => {
    const next = (node as Record<string | number, Json>)[key];
    if (typeof next !== 'object' || next === null) {
      (node as Record<string | number, Json>)[key] = {};
    }
    node = (node as Record<string | number, Json>)[key] as JsonObject | Json[];
  });
  (node as Record<string | number, Json>)[path[path.length - 1] as string | number] =
    structuredClone(value);
  return copy;
}

/** Applies patches to copies of the elements they name. */
export function applyPatches(
  elements: readonly Element[],
  patches: readonly ElementPatch[],
): Element[] {
  const byId = new Map(elements.map((one) => [one.id as string, one]));
  for (const patch of patches) {
    const one = byId.get(patch.elementId);
    if (one === undefined) throw new Error(`no element ${patch.elementId}`);
    byId.set(patch.elementId, { ...one, data: setAt(one.data, patch.path, patch.value) });
  }
  return elements.map((one) => byId.get(one.id) as Element);
}

/** The elements as the host lowers them: the floor's and the main lobby's expanders applied. */
export const expanded = (elements: readonly Element[]): Element[] =>
  applyPatches(applyPatches(elements, floorAreaPatches(elements)), mainLobbyPatches(elements));

/** The fixture folders' games and pieces, the pads and a main lobby over them, expanded. */
export function nightOf(
  folders: readonly string[],
  extra: Record<string, Json> = {},
): { elements: Element[]; games: Element[]; lobby: Element } {
  const each = folders.map(fixtureElements);
  const games = each.map(gameOf);
  const lobby = mainLobbyElement(
    games.map((game) => game.id),
    extra,
  );
  const elements = [...each.flat(), ...padAreas(folders.length), lobby];
  return { elements: expanded(elements), games, lobby };
}

/** The practice players of the play-throughs. */
export const PLAYERS = ['Ann', 'Sam', 'Kim', 'Lee'] as const;

/** The main lobby's holders and objective. */
export const LOBBY_OBJECTIVE = `${NS}.msm_game`;
export const lobbyHolder = (name: string): string => `#lobby.${name}`;
/** A game's holder `#<path>.<name>`. */
export const gameHolder = (gameId: string, name: string): string =>
  `#${gameId.slice(gameId.indexOf(':') + 1).replaceAll('/', '.')}.${name}`;

/** Runs a function of the main lobby or a game, as the server. */
export const runFunction = (world: Play, id: string): void => {
  world.source.chat(`/function ${id}`);
};

/** A practice player's position in the world (Try it keeps it in the test area's). */
export const posOf = (world: Play, who: string): { x: number; y: number; z: number } => {
  const one = world.source.practice.all().find((each) => each.name === who);
  if (one === undefined) throw new Error(`no player ${who}`);
  return { x: one.pos.x + CORNER.x, y: one.pos.y + CORNER.y, z: one.pos.z + CORNER.z };
};

/** Whether a practice player stands within two blocks of the main lobby's spawn. */
export const atSpawn = (world: Play, who: string): boolean => {
  const pos = posOf(world, who);
  return Math.abs(pos.x - (SPAWN[0] + 0.5)) <= 2 && Math.abs(pos.z - (SPAWN[2] + 0.5)) <= 2;
};

/** Loads the elements in Try it and joins the four practice players at the main lobby's spawn. */
export async function playNight(elements: readonly Element[]): Promise<Play> {
  const world = await play(elements, CORNER);
  world.source.practice.setUserAway(true);
  // The main lobby's floor, under the spawn and the pads.
  world.source.chat(`/fill -16 ${SPAWN[1] - 1} 6 15 ${SPAWN[1] - 1} 22 minecraft:smooth_stone`);
  world.ticks(2);
  PLAYERS.forEach((who, i) => {
    world.act({ do: 'join', who, at: { pos: [SPAWN[0] + i, SPAWN[1], SPAWN[2]] } });
  });
  world.ticks(30);
  return world;
}

/** One picture of a play-through: the chosen game and where everyone is. */
export interface LobbyStep {
  readonly label: string;
  /** The number of the chosen game, 0 while none is. */
  readonly chosen: number;
  /** The chosen game's round state (`GAME_STATES`), 0 while none is chosen. */
  readonly state: number;
  /** Each practice player's position. */
  readonly players: Readonly<Record<string, { x: number; y: number; z: number }>>;
  /** The lines said since the last step. */
  readonly said: readonly string[];
}

/**
 * The headless play-through the Main lobby Studio's live view draws (B889): the elements loaded,
 * four practice players arrive, `choose` does the main lobby's way of choosing for `game` (walk
 * onto its pad, pick it in the menu or vote for it; in order waits), the chosen game's round is
 * played and ended, and everyone is back in the main lobby. Each step's picture is returned.
 */
export async function playMainLobby(
  elements: readonly Element[],
  game: number,
  way: 'walk' | 'menu' | 'vote' | 'in_order',
  watch?: (label: string, world: Play) => (() => void) | undefined,
): Promise<{ world: Play; steps: LobbyStep[] }> {
  const world = await playNight(elements);
  const steps: LobbyStep[] = [];
  const checks: (() => void)[] = [];
  const ids = gameIds(elements);
  let seen = 0;
  const step = (label: string): void => {
    const said = world.said();
    const number = world.score(lobbyHolder('chosen'), LOBBY_OBJECTIVE) ?? 0;
    const id = ids[number - 1];
    steps.push({
      label,
      chosen: number,
      state: id === undefined ? 0 : (world.score(gameHolder(id, 'state'), LOBBY_OBJECTIVE) ?? 0),
      players: Object.fromEntries(PLAYERS.map((who) => [who, { ...posOf(world, who) }])),
      said: said.slice(seen),
    });
    seen = said.length;
    for (const check of checks) check();
    const check = watch?.(label, world);
    if (check !== undefined) checks.push(check);
  };
  step('arrived');
  if (way === 'walk') {
    for (const who of PLAYERS) world.act({ do: 'walk', who, to: { pos: padMiddle(game) } });
  } else if (way === 'menu') {
    const [first] = PLAYERS;
    world.act({ do: 'use', who: first, item: 'minecraft:carrot_on_a_stick' });
    world.ticks(2);
    // A practice player's screen is not Try it's, so the pick names the menu's dialog.
    const lobby = elements.find((one) => one.kind === 'msm:main_lobby') as Element;
    const dialog = mainLobbyMenuDialog(lobby, TARGET);
    const picked = world.source.practice.act({
      do: 'pick',
      who: first,
      button: game - 1,
      dialog,
    } as never);
    if (!picked.ok) throw new Error(picked.said);
  } else if (way === 'vote') {
    world.ticks(25);
    for (const who of PLAYERS) {
      world.source.practice.act({
        do: 'trigger',
        who,
        objective: `${NS}.msm_game_vote`,
        value: game,
        how: 'set',
      } as never);
    }
  }
  step('choosing');
  const chosen = (): number => world.score(lobbyHolder('chosen'), LOBBY_OBJECTIVE) ?? 0;
  for (let t = 0; t < 60 * 20 && chosen() === 0; t += 1) world.ticks(1);
  step('chosen');
  const gameId = ids[chosen() - 1];
  if (gameId === undefined) return { world, steps };
  const state = (): number | undefined => world.score(gameHolder(gameId, 'state'), LOBBY_OBJECTIVE);
  for (let t = 0; t < 40 * 20 && state() !== 2; t += 1) world.ticks(1);
  step('playing');
  world.ticks(40);
  step('played');
  checks.length = 0;
  runFunction(world, `${gameId.replace(':', ':msm_games/game/')}/end`);
  world.ticks((ENDING_SECONDS + 1) * 20);
  step('back');
  return { world, steps };
}

/** The games a main lobby among `elements` lists, in order. */
export function gameIds(elements: readonly Element[]): string[] {
  const lobby = elements.find((one) => one.kind === 'msm:main_lobby');
  const games = (lobby?.data as JsonObject | undefined)?.games;
  return Array.isArray(games) ? games.map((entry) => String((entry as JsonObject).game)) : [];
}
