/**
 * **Make this, again** (ADR 0132 D10, E5; plan `docs/PLAN-game-studio.md` B889): a game type added
 * to a mod that has a game already, as one undo step. Pure: it turns the type's starter bundle
 * (built in the mod's namespace with the new game's name) into change items the host applies at
 * once (`applyChanges`, one undo step):
 *
 * - **Ids come from the game's name**, as each starter makes them (`<ns>:<game>/...`), so two
 *   types never share an id; an element whose id the mod has already is left out (a tag or a
 *   language file is merged), as are the mod's one-of-a-kind things (its pack).
 * - **Arenas placed apart** (GL44): every starter builds at the origin, so the new game's places
 *   (its game, areas, story and world setup positions, and the absolute positions in its
 *   functions' lines) are moved along x past everything the mod places already, by a whole number
 *   of chunks. The mod keeps one world setup: the new game's start building becomes its lobby's
 *   building (placed when its lobby waits), and its other world settings are left out.
 * - **The main lobby**: made when the mod has none (a walled platform with a grid of twelve pads,
 *   its pads given to the games in order, players choosing by walking onto a pad, everyone back
 *   here after a round), or the new game added to the one the mod has, with the next free pad.
 *   The main lobby's expander then writes each game's `behind` (B886).
 *
 * @packageDocumentation
 */

import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import type { ContentBundle, ContentBundleElement, ProjectStarter } from '@msm/plugin-api';
import type { ChangeItem } from '../changeset/changeset';
import { isMergeableKind, mergeShared, SINGLETON_KINDS } from '../session/element-defaults';
import { gamesOf, mainLobbyOf } from './hub-model';

/**
 * The values a game type's starter is built with by **Make this** (B903): each question's default,
 * the name (`game_name`) the dialog asked, and its answers to the starter's yes-or-no questions
 * (an answer to a question the starter does not ask, or that is not yes-or-no, is left out).
 */
export function starterValues(
  starter: Pick<ProjectStarter, 'parameters'>,
  name: string,
  answers: Readonly<Record<string, boolean>> = {},
): Record<string, Json> {
  const values: Record<string, Json> = {};
  for (const parameter of starter.parameters ?? []) {
    if (parameter.default !== undefined) values[parameter.id] = parameter.default as Json;
    if (parameter.id === 'game_name') values.game_name = name;
    else if (parameter.type === 'boolean' && typeof answers[parameter.id] === 'boolean') {
      values[parameter.id] = answers[parameter.id] as boolean;
    }
  }
  return values;
}

/** The kinds this plan reads and writes. */
export const ADD_GAME_KINDS = Object.freeze({
  game: 'msm:game',
  area: 'msm:area',
  worldSetup: 'msm:world_setup',
  mainLobby: 'msm:main_lobby',
  structure: 'minecraft:structure_template',
  function: 'minecraft:function',
});

/** The games kinds whose data holds block positions (every `[x, y, z]` of three whole numbers). */
const PLACED_KINDS: ReadonlySet<string> = new Set([
  'msm:game',
  'msm:area',
  'msm:world_setup',
  'msm:story',
  'msm:one_block',
  'msm:main_lobby',
]);

/** Blocks left between the mod's places and the new game's (GL44). */
export const GAME_GAP = 32;

/** The most games a main lobby lists (the kind's `games` @ 2..12). */
export const MAIN_LOBBY_MOST_GAMES = 12;

/** The main lobby's platform: its size and the grid of pads on it. */
export const MAIN_LOBBY_PLATFORM = Object.freeze({
  /** Blocks across (x), up and deep (z). */
  size: [24, 3, 22] as const,
  /** Where players arrive, from the platform's corner. */
  spawn: [12, 1, 3] as const,
  /** Pad columns and rows (4 by 3: twelve pads). */
  columns: 4,
  rows: 3,
  /** The first pad's corner from the platform's corner, and the step between pads. */
  first: [2, 8] as const,
  step: [6, 5] as const,
  /** A pad is 3 by 3 blocks. */
  pad: 3,
});

/** The height the main lobby's platform floor is built at. */
export const MAIN_LOBBY_FLOOR_Y = 100;

/** The item each game type is shown with in the main lobby's menu and on its cards. */
export const GAME_TYPE_ICONS: Readonly<Record<string, string>> = Object.freeze({
  lifesteal: 'minecraft:red_dye',
  manhunt: 'minecraft:compass',
  bed_wars: 'minecraft:red_bed',
  sky_battles: 'minecraft:feather',
  spleef: 'minecraft:diamond_shovel',
  tnt_run: 'minecraft:tnt',
  hide_and_seek: 'minecraft:ender_eye',
  murder_mystery: 'minecraft:iron_sword',
  build_battle: 'minecraft:bricks',
  parkour: 'minecraft:leather_boots',
  survival_games: 'minecraft:chest',
  uhc: 'minecraft:golden_apple',
  capture_the_flag: 'minecraft:white_banner',
  king_of_the_hill: 'minecraft:golden_helmet',
  duels: 'minecraft:shield',
  skyblock: 'minecraft:grass_block',
  one_block: 'minecraft:oak_log',
  prison: 'minecraft:iron_pickaxe',
});

/** The icon of a game (its type's, else a compass). */
export function gameIcon(game: Element | ContentBundleElement): string {
  const type = asObject(game.data)?.type;
  return (typeof type === 'string' && GAME_TYPE_ICONS[type]) || 'minecraft:compass';
}

type JsonObject = { [key: string]: Json };

const asObject = (value: Json | undefined): JsonObject | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonObject)
    : undefined;

const isWhole = (value: Json | undefined): value is number =>
  typeof value === 'number' && Number.isInteger(value);

const isPos = (value: Json | undefined): value is [number, number, number] =>
  Array.isArray(value) && value.length === 3 && value.every(isWhole);

/** A box of x and z, both ends inside. */
export interface FlatBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const grow = (box: FlatBox | null, x: number, z: number): FlatBox =>
  box === null
    ? { minX: x, maxX: x, minZ: z, maxZ: z }
    : {
        minX: Math.min(box.minX, x),
        maxX: Math.max(box.maxX, x),
        minZ: Math.min(box.minZ, z),
        maxZ: Math.max(box.maxZ, z),
      };

/** Every `[x, y, z]` inside `value`, with the key it is under. */
function positionsIn(value: Json | undefined, out: [number, number, number][] = []) {
  if (isPos(value)) out.push(value);
  else if (Array.isArray(value)) for (const inner of value) positionsIn(inner, out);
  else {
    const object = asObject(value);
    if (object !== undefined) for (const inner of Object.values(object)) positionsIn(inner, out);
  }
  return out;
}

/** The size of a structure template, when the elements hold it. */
function structureSize(
  elements: readonly { id: string; kind: string; data: Json }[],
  id: Json | undefined,
): [number, number, number] | undefined {
  const found = elements.find(
    (one) => one.id === id && one.kind === ADD_GAME_KINDS.structure,
  )?.data;
  const size = asObject(found)?.size;
  return isPos(size) ? size : undefined;
}

/**
 * The x and z the elements place things over (GL44): every position of the games kinds, and the
 * buildings placed at a position (a world setup's start, a lobby's building) to their far side.
 */
export function placedBox(elements: readonly { id: string; kind: string; data: Json }[]) {
  let box: FlatBox | null = null;
  const building = (value: Json | undefined): void => {
    const object = asObject(value);
    const at = object?.at;
    if (!isPos(at)) return;
    const size = structureSize(elements, object?.structure);
    if (size !== undefined) box = grow(box, at[0] + size[0] - 1, at[2] + size[2] - 1);
  };
  for (const one of elements) {
    if (!PLACED_KINDS.has(one.kind)) continue;
    for (const [x, , z] of positionsIn(one.data)) box = grow(box, x, z);
    const data = asObject(one.data);
    building(data?.start);
    building(data?.building);
    building(asObject(data?.lobby)?.building);
  }
  return box as FlatBox | null;
}

/** A copy of `value` with every position moved by `dx` and `dz` (and a border's `centre`). */
export function shiftData(value: Json, dx: number, dz: number, key?: string): Json {
  if (isPos(value)) return [value[0] + dx, value[1], value[2] + dz];
  if (
    key === 'centre' &&
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((part) => typeof part === 'number')
  ) {
    return [(value[0] as number) + dx, (value[1] as number) + dz];
  }
  if (Array.isArray(value)) return value.map((inner) => shiftData(inner, dx, dz));
  const object = asObject(value);
  if (object === undefined) return value;
  return Object.fromEntries(
    Object.entries(object).map(([name, inner]) => [name, shiftData(inner, dx, dz, name)]),
  );
}

const NUMBER = /^-?\d+(?:\.\d+)?$/;

const moved = (token: string | undefined, by: number): string | undefined => {
  if (token === undefined || !NUMBER.test(token) || by === 0) return token;
  const value = Number(token) + by;
  return token.includes('.') ? String(Number(value.toFixed(6))) : String(value);
};

/** Moves the position (x y z) at `at` of `tokens`. */
function movePos(tokens: string[], at: number, dx: number, dz: number): void {
  const [x, y, z] = [tokens[at], tokens[at + 1], tokens[at + 2]];
  if (x === undefined || y === undefined || z === undefined) return;
  if (!NUMBER.test(x) || !NUMBER.test(y) || !NUMBER.test(z)) return;
  tokens[at] = moved(x, dx) as string;
  tokens[at + 2] = moved(z, dz) as string;
}

/** Moves the column (x z) at `at` of `tokens`. */
function moveColumn(tokens: string[], at: number, dx: number, dz: number): void {
  const [x, z] = [tokens[at], tokens[at + 1]];
  if (x === undefined || z === undefined || !NUMBER.test(x) || !NUMBER.test(z)) return;
  tokens[at] = moved(x, dx) as string;
  tokens[at + 1] = moved(z, dz) as string;
}

/** Moves the positions of the command starting at `start` of `tokens`. */
function moveCommand(tokens: string[], start: number, dx: number, dz: number): void {
  const head = tokens[start];
  switch (head) {
    case 'fill':
    case 'setblock':
      movePos(tokens, start + 1, dx, dz);
      if (head === 'fill') movePos(tokens, start + 4, dx, dz);
      return;
    case 'clone':
      movePos(tokens, start + 1, dx, dz);
      movePos(tokens, start + 4, dx, dz);
      movePos(tokens, start + 7, dx, dz);
      return;
    case 'tp':
    case 'teleport': {
      // The first three numbers in a row after the targets are the place.
      for (let at = start + 1; at + 2 < tokens.length; at += 1) {
        if ([0, 1, 2].every((n) => NUMBER.test(tokens[at + n] ?? ''))) {
          movePos(tokens, at, dx, dz);
          return;
        }
      }
      return;
    }
    case 'summon':
      movePos(tokens, start + 2, dx, dz);
      return;
    case 'place':
      movePos(tokens, start + (tokens[start + 1] === 'jigsaw' ? 5 : 3), dx, dz);
      return;
    case 'spawnpoint':
      movePos(tokens, start + 2, dx, dz);
      return;
    case 'setworldspawn':
      movePos(tokens, start + 1, dx, dz);
      return;
    case 'spreadplayers':
      moveColumn(tokens, start + 1, dx, dz);
      return;
    case 'forceload':
      if (tokens[start + 1] === 'add' || tokens[start + 1] === 'remove') {
        moveColumn(tokens, start + 2, dx, dz);
        moveColumn(tokens, start + 4, dx, dz);
      }
      return;
    case 'execute':
      for (let at = start + 1; at < tokens.length; at += 1) {
        if (tokens[at] === 'positioned') movePos(tokens, at + 1, dx, dz);
        if (tokens[at] === 'run') {
          moveCommand(tokens, at + 1, dx, dz);
          return;
        }
      }
      return;
    default:
      return;
  }
}

/**
 * A function line with its absolute positions moved by `dx` and `dz` (GL44): the places of
 * `fill`, `setblock`, `clone`, `tp`, `summon`, `place`, `spawnpoint`, `setworldspawn`,
 * `spreadplayers`, `forceload` and `execute positioned`, and the `x=` and `z=` of selectors.
 * Relative (`~`) and local (`^`) places stay; comments stay.
 */
export function shiftLine(line: string, dx: number, dz: number): string {
  if ((dx === 0 && dz === 0) || line.trimStart().startsWith('#')) return line;
  const selectors = line.replace(
    /([[,]\s*)([xz])=(-?\d+(?:\.\d+)?)/g,
    (_all, before: string, axis: string, value: string) =>
      `${before}${axis}=${moved(value, axis === 'x' ? dx : dz)}`,
  );
  const tokens = selectors.split(' ');
  const lead = tokens.findIndex((token) => token !== '');
  if (lead >= 0) moveCommand(tokens, lead.valueOf(), dx, dz);
  return tokens.join(' ');
}

/** A whole number of chunks at least `blocks` (rounded away from zero). */
const wholeChunks = (blocks: number): number =>
  Math.sign(blocks) * Math.ceil(Math.abs(blocks) / 16) * 16;

/** The plan of adding a game type to a mod (see the module comment). */
export interface AddGamePlan {
  /** The change items, applied as one undo step. */
  readonly items: ChangeItem[];
  /** The new game's id. */
  readonly gameId: string;
  /** The main lobby's id (made or changed). */
  readonly mainLobbyId: string;
  /** Whether the main lobby was made by this plan. */
  readonly madeMainLobby: boolean;
  /** How far the new game was moved along x and z (GL44). */
  readonly moved: { readonly x: number; readonly z: number };
  /** The bundle's ids left out: one-of-a-kind things the mod has, and ids it has already. */
  readonly left: readonly string[];
}

/** Why a game type cannot be added. */
export class AddGameError extends Error {}

let counter = 0;
const itemId = (): string => {
  counter += 1;
  return `add-game-${counter}`;
};

/** A change item that makes an element (accepted). */
export const createItem = (one: {
  id: string;
  kind: string;
  data: Json;
  notes?: string;
  tags?: string[];
}): ChangeItem => ({
  itemId: itemId(),
  op: 'create',
  elementId: one.id as ResourceLocation,
  kind: one.kind,
  after: structuredClone(one.data),
  ...(one.notes === undefined && one.tags === undefined
    ? {}
    : {
        meta: {
          ...(one.notes === undefined ? {} : { notes: one.notes }),
          ...(one.tags === undefined ? {} : { tags: [...one.tags] }),
        },
      }),
  accepted: true,
  problems: [],
});

/** A change item that changes an element's data (accepted). */
export const updateItem = (element: Element, after: Json): ChangeItem => ({
  itemId: itemId(),
  op: 'update',
  elementId: element.id,
  kind: element.kind,
  before: structuredClone(element.data),
  after,
  accepted: true,
  problems: [],
});

/** The pad box of the main lobby's `n`-th pad (from 0), from the platform's corner `at`. */
export function padBox(at: readonly [number, number, number], n: number) {
  const p = MAIN_LOBBY_PLATFORM;
  const column = n % p.columns;
  const row = Math.floor(n / p.columns);
  const x = at[0] + p.first[0] + column * p.step[0];
  const z = at[2] + p.first[1] + row * p.step[1];
  const y = at[1] + 1;
  return {
    from: [x, y, z] as [number, number, number],
    to: [x + p.pad - 1, y, z + p.pad - 1] as [number, number, number],
  };
}

/** The main lobby's platform as a structure template: a floor, glass walls and twelve pad spots. */
export function platformTemplate(): Json {
  const [sx, sy, sz] = MAIN_LOBBY_PLATFORM.size;
  const palette = ['minecraft:smooth_stone', 'minecraft:polished_andesite', 'minecraft:glass'];
  const pads = new Set<string>();
  for (let n = 0; n < MAIN_LOBBY_MOST_GAMES; n += 1) {
    const { from, to } = padBox([0, 0, 0], n);
    for (let x = from[0]; x <= to[0]; x += 1) {
      for (let z = from[2]; z <= to[2]; z += 1) pads.add(`${x},${z}`);
    }
  }
  const blocks: Json[] = [];
  for (let x = 0; x < sx; x += 1) {
    for (let z = 0; z < sz; z += 1) {
      blocks.push([x, 0, z, pads.has(`${x},${z}`) ? 1 : 0]);
      const edge = x === 0 || z === 0 || x === sx - 1 || z === sz - 1;
      if (edge) for (let y = 1; y < sy; y += 1) blocks.push([x, y, z, 2]);
    }
  }
  return { size: [sx, sy, sz], palette, blocks };
}

/** The game's place in a path: `<ns>:snow_pit` gives `snow_pit`, `<ns>:a/b` gives `a_b`. */
const pathWord = (id: string): string =>
  id.slice(id.indexOf(':') + 1).replaceAll(/[^a-z0-9_]+/g, '_');

/** The id of the next free name `<ns>:main_lobby/<base>`, `<base>_2`... among `taken`. */
function freeId(namespace: string, base: string, taken: ReadonlySet<string>): string {
  let id = `${namespace}:main_lobby/${base}`;
  for (let n = 2; taken.has(id); n += 1) id = `${namespace}:main_lobby/${base}_${n}`;
  return id;
}

/** The main lobby's free pad numbers (from 0), given the pads it uses (their areas' boxes). */
function freePads(
  at: readonly [number, number, number],
  used: readonly { from: Json | undefined }[],
): number[] {
  const taken = new Set(used.flatMap(({ from }) => (isPos(from) ? [`${from[0]},${from[2]}`] : [])));
  return Array.from({ length: MAIN_LOBBY_MOST_GAMES }, (_unused, n) => n).filter((n) => {
    const { from } = padBox(at, n);
    return !taken.has(`${from[0]},${from[2]}`);
  });
}

/**
 * Adds the starter `bundle` (built in the mod's namespace with the new game's name) to `project`
 * beside its games; see the module comment. Throws {@link AddGameError} when the bundle has no
 * game, or the mod has the most games a main lobby lists.
 */
export function addGamePlan(
  project: Project,
  bundle: ContentBundle,
  namespace: string,
): AddGamePlan {
  const existing = project.namespaces.flatMap((one) => one.elements);
  const byId = new Map(existing.map((one) => [one.id as string, one]));
  const games = gamesOf(project);
  if (games.length >= MAIN_LOBBY_MOST_GAMES) {
    throw new AddGameError(`A main lobby lists at most ${MAIN_LOBBY_MOST_GAMES} games.`);
  }
  const newGame = bundle.elements.find((one) => one.kind === ADD_GAME_KINDS.game);
  if (newGame === undefined) throw new AddGameError('This game type makes no game.');
  if (byId.has(newGame.id)) {
    throw new AddGameError('A game with this name is in this mod already: pick another name.');
  }
  const left: string[] = [];
  const hasWorldSetup = existing.some((one) => one.kind === ADD_GAME_KINDS.worldSetup);

  // GL44: past everything the mod places already, by whole chunks.
  const before = placedBox(existing);
  const after = placedBox(bundle.elements);
  const dx =
    before === null || after === null ? 0 : wholeChunks(before.maxX + GAME_GAP - after.minX);
  const dz = 0;

  const items: ChangeItem[] = [];
  let worldStart: JsonObject | undefined;
  for (const one of bundle.elements) {
    if (SINGLETON_KINDS.includes(one.kind)) {
      left.push(one.id);
      continue;
    }
    if (one.kind === ADD_GAME_KINDS.worldSetup && hasWorldSetup) {
      // The mod keeps its world setup; the start building goes to the game's lobby.
      worldStart = asObject(asObject(one.data)?.start);
      left.push(one.id);
      continue;
    }
    const found = byId.get(one.id);
    if (found !== undefined) {
      if (found.kind === one.kind && isMergeableKind(one.kind)) {
        const merged = mergeShared(one.kind, found.data, one.data);
        if (JSON.stringify(merged) !== JSON.stringify(found.data)) {
          items.push(updateItem(found, merged));
        }
      }
      left.push(one.id);
      continue;
    }
    let data = one.data;
    if (PLACED_KINDS.has(one.kind)) data = shiftData(data, dx, dz);
    if (one.kind === ADD_GAME_KINDS.function) {
      const lines = asObject(data)?.lines;
      if (Array.isArray(lines)) {
        data = {
          ...(asObject(data) as JsonObject),
          lines: lines.map((line) => (typeof line === 'string' ? shiftLine(line, dx, dz) : line)),
        };
      }
    }
    items.push(
      createItem({
        id: one.id,
        kind: one.kind,
        data,
        ...(one.notes === undefined ? {} : { notes: one.notes }),
        ...(one.tags === undefined ? {} : { tags: one.tags }),
      }),
    );
  }

  for (const asset of bundle.assets) {
    items.push({
      itemId: itemId(),
      op: 'asset',
      asset: { namespace: asset.namespace, path: asset.path, bytes: asset.bytes },
      accepted: true,
      problems: [],
    });
  }

  // The new game's start building, placed when its lobby waits.
  const gameItem = items.find((item) => item.elementId === newGame.id);
  const gameData = asObject(gameItem?.after);
  const lobby = asObject(gameData?.lobby);
  const startAt = worldStart?.at;
  if (
    gameItem !== undefined &&
    lobby !== undefined &&
    lobby.building === undefined &&
    typeof worldStart?.structure === 'string' &&
    isPos(startAt)
  ) {
    gameItem.after = {
      ...(gameData as JsonObject),
      lobby: {
        ...lobby,
        building: {
          structure: worldStart.structure,
          at: shiftData(startAt, dx, dz) as Json,
        },
      },
    };
  }

  // The main lobby: the mod's, with the new game, or a new one listing every game.
  const taken = new Set([...byId.keys(), ...items.flatMap((item) => item.elementId ?? [])]);
  const mainLobby = mainLobbyOf(project);
  if (mainLobby !== null) {
    const data = asObject(mainLobby.data) ?? {};
    const listed = Array.isArray(data.games) ? data.games : [];
    if (listed.length >= MAIN_LOBBY_MOST_GAMES) {
      throw new AddGameError(`A main lobby lists at most ${MAIN_LOBBY_MOST_GAMES} games.`);
    }
    const building = asObject(data.building);
    const at = isPos(building?.at) ? building.at : undefined;
    const entry: JsonObject = { game: newGame.id, icon: gameIcon(newGame) };
    if (at !== undefined) {
      const used = listed.flatMap((value) => {
        const pad = asObject(value)?.pad;
        const area = typeof pad === 'string' ? byId.get(pad) : undefined;
        return area === undefined ? [] : [{ from: asObject(area.data)?.from }];
      });
      const n = freePads(at, used)[0];
      if (n !== undefined) {
        const padId = freeId(namespace, `pad_${pathWord(newGame.id)}`, taken);
        items.push(
          createItem({
            id: padId,
            kind: ADD_GAME_KINDS.area,
            data: {
              name: `Pad of ${nameOf(newGame)}`,
              dimension: 'minecraft:overworld',
              ...padBox(at, n),
            },
          }),
        );
        entry.pad = padId;
      }
    }
    items.push(updateItem(mainLobby, { ...data, games: [...listed, entry] }));
    return {
      items,
      gameId: newGame.id,
      mainLobbyId: mainLobby.id,
      madeMainLobby: false,
      moved: { x: dx, z: dz },
      left,
    };
  }

  // A new main lobby past the new game; the world's start goes to the mod's first game.
  items.push(...startHandOver(existing, games[0]));
  const made = newMainLobbyItems(
    [
      ...existing,
      ...items.flatMap((item) =>
        item.op === 'create' && item.elementId !== undefined && item.kind !== undefined
          ? [{ id: item.elementId as string, kind: item.kind, data: item.after as Json }]
          : [],
      ),
    ],
    [...games, newGame],
    namespace,
    taken,
  );
  items.push(...made.items);
  return {
    items,
    gameId: newGame.id,
    mainLobbyId: made.mainLobbyId,
    madeMainLobby: true,
    moved: { x: dx, z: dz },
    left,
  };
}

/**
 * A new main lobby listing `games` in order, past everything `placed` places (GL44): its
 * platform, a pad area a game and the main lobby itself, players choosing by walking onto a pad.
 */
function newMainLobbyItems(
  placed: readonly { id: string; kind: string; data: Json }[],
  games: readonly (Element | ContentBundleElement)[],
  namespace: string,
  taken: Set<string>,
): { items: ChangeItem[]; mainLobbyId: string } {
  const items: ChangeItem[] = [];
  const all = placedBox(placed);
  const corner: [number, number, number] = [
    all === null ? 0 : wholeChunks(all.maxX + GAME_GAP),
    MAIN_LOBBY_FLOOR_Y,
    all === null ? 0 : wholeChunks(all.minZ) || 0,
  ];
  const platformId = freeId(namespace, 'platform', taken);
  taken.add(platformId);
  items.push(
    createItem({
      id: platformId,
      kind: ADD_GAME_KINDS.structure,
      data: platformTemplate(),
      notes:
        'The main lobby’s platform: a smooth stone floor with glass walls and twelve pad spots, placed when players first arrive.',
    }),
  );
  const entries: JsonObject[] = games.slice(0, MAIN_LOBBY_MOST_GAMES).map((game, n) => {
    const padId = freeId(namespace, `pad_${pathWord(game.id)}`, taken);
    taken.add(padId);
    items.push(
      createItem({
        id: padId,
        kind: ADD_GAME_KINDS.area,
        data: {
          name: `Pad of ${nameOf(game)}`,
          dimension: 'minecraft:overworld',
          ...padBox(corner, n),
        },
      }),
    );
    return { game: game.id, icon: gameIcon(game), pad: padId };
  });
  let mainLobbyId = `${namespace}:main_lobby`;
  for (let n = 2; taken.has(mainLobbyId); n += 1) mainLobbyId = `${namespace}:main_lobby_${n}`;
  taken.add(mainLobbyId);
  const [sx, , sz] = MAIN_LOBBY_PLATFORM.spawn;
  items.push(
    createItem({
      id: mainLobbyId,
      kind: ADD_GAME_KINDS.mainLobby,
      data: {
        name: 'Main lobby',
        spawn: [corner[0] + sx, corner[1] + 1, corner[2] + sz],
        building: { structure: platformId, at: corner },
        games: entries,
        choose: 'walk',
        after_round: 'back_here',
        welcome: 'Walk onto a game’s pad to choose it.',
      },
      notes:
        'Where players choose the next game: they arrive here, walk onto a game’s pad, play its round and come back.',
    }),
  );
  return { items, mainLobbyId };
}

/**
 * **Make a main lobby** (the Lobby tab, B889) for a mod with two or more games and none: its
 * platform, a pad a game and the main lobby listing every game, as one undo step; `null` when
 * the mod has a main lobby or fewer than two games.
 */
export function mainLobbyPlan(
  project: Project,
  namespace: string,
): { items: ChangeItem[]; mainLobbyId: string } | null {
  const games = gamesOf(project);
  if (games.length < 2 || mainLobbyOf(project) !== null) return null;
  const existing = project.namespaces.flatMap((one) => one.elements);
  const made = newMainLobbyItems(
    existing,
    games,
    namespace,
    new Set(existing.map((one) => one.id)),
  );
  return {
    items: [...startHandOver(existing, games[0]), ...made.items],
    mainLobbyId: made.mainLobbyId,
  };
}

/**
 * When a mod gets a main lobby, its world setup's start (a building placed for the first player,
 * the world spawn set on it and that player teleported there) would take the first player away
 * from the main lobby's welcome, and the main lobby, which counts them as arrived, would never
 * send them back (B891's parity). So the start's building becomes `game`'s lobby building, placed
 * when its lobby waits, and the world setup loses its start. Nothing changes when `game` has no
 * lobby or a lobby building of its own (the start is then kept, and the report names the case).
 */
function startHandOver(existing: readonly Element[], game: Element | undefined): ChangeItem[] {
  const setup = existing.find((one) => one.kind === ADD_GAME_KINDS.worldSetup);
  const setupData = asObject(setup?.data);
  const start = asObject(setupData?.start);
  if (setup === undefined || setupData === undefined || start === undefined || game === undefined) {
    return [];
  }
  if (typeof start.structure !== 'string') return [];
  const gameData = asObject(game.data);
  const lobby = asObject(gameData?.lobby);
  if (gameData === undefined || lobby === undefined || lobby.building !== undefined) return [];
  const at: Json = isPos(start.at) ? start.at : [0, 64, 0];
  const { start: _dropped, ...rest } = setupData;
  return [
    updateItem(game, {
      ...gameData,
      lobby: { ...lobby, building: { structure: start.structure, at } },
    }),
    updateItem(setup, rest),
  ];
}

/** A game's name as players see it. */
function nameOf(game: Element | ContentBundleElement): string {
  const name = asObject(game.data)?.name;
  return typeof name === 'string' && name !== '' ? name : pathWord(game.id).replaceAll('_', ' ');
}

/** The endless game **Turn this into a game** adds (E6), or `null` when there is nothing to turn. */
export interface TurnedGame {
  readonly id: ResourceLocation;
  readonly kind: 'msm:game';
  readonly data: Json;
}

/**
 * **Turn this into a game** (E6; B887's game): a mod with a world setup or a magic block and no
 * game gets one endless game beside it (`<that thing's id>/game`), started when the world starts,
 * with no lobby, no win and no mechanic: One block's type with a magic block, Skyblock's in an
 * empty sky, else a game of its own. Nothing the mod has is changed.
 */
export function turnIntoGame(project: Project | null): TurnedGame | null {
  if (project === null || gamesOf(project).length > 0) return null;
  const elements = project.namespaces.flatMap((one) => one.elements);
  const magic = elements.find((one) => one.kind === 'msm:one_block');
  const setup = elements.find((one) => one.kind === ADD_GAME_KINDS.worldSetup);
  const base = magic ?? setup;
  if (base === undefined) return null;
  const world = asObject(asObject(setup?.data)?.world)?.type;
  const type = magic !== undefined ? 'one_block' : world === 'void' ? 'skyblock' : 'custom';
  const taken = new Set(elements.map((one) => one.id as string));
  let id = `${base.id}/game`;
  for (let n = 2; taken.has(id); n += 1) id = `${base.id}/game_${n}`;
  return {
    id: id as ResourceLocation,
    kind: 'msm:game',
    data: {
      type,
      name: project.name.trim() === '' ? 'My game' : project.name.trim().slice(0, 32),
      players: { min: 1, max: 8 },
      round: { kind: 'endless', start: 'world_start', countdown: 0, win: [], after: 'stay' },
      mechanics: [],
    },
  };
}
