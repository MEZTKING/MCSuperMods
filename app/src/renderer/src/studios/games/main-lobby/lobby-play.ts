/**
 * The Main lobby Studio's live view, headless (B889, ADR 0132 D10; ADR 0119 D1): the main lobby,
 * every game it lists and the pieces they name lowered by their own kinds (the real files, as an
 * export writes them, after the plugin's project expanders: the floors' and mines' corners and each
 * game's `behind`), then a practice visit (`gamehub/rounds/main-lobby.ts`) played on them in
 * `@msm/sim` as fast as it goes: four practice players arrive, choose a game the main lobby's way,
 * its round starts and is ended, and everyone is back. A picture is kept at each step.
 *
 * The chosen game's own round is played beside it the Game Studio's way (`round-play.ts`), so the
 * view can show it small while the visit is at **Its round plays**.
 *
 * The main lobby's building and the games' structures come from the mod's structure templates
 * (Try it reads them the same way); with no building, the visit lays a floor under the spawn and
 * the pads. A test area is 48 blocks across, set around the spawn and the pads: a game's own
 * arena further away is played without its blocks drawn.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project } from '@msm/core';
import type { OutputFile, Target } from '@msm/plugin-api';
import { mainLobbyPatches } from '@msm/plugin-games';
import { LocalWorldSource, readTemplate, type StructureTemplateBlocks } from '@msm/sim';
import { type MainLobbyFacts, mainLobbyOf, type WorldPos } from '../../../gamehub/rounds/facts';
import {
  type ChooseWay,
  type LobbyFrame,
  lobbyCorner,
  MainLobbyRun,
} from '../../../gamehub/rounds/main-lobby';
import { mineTemplatesOf } from '../../../gamehub/rounds/prison';
import {
  lowerRoundFiles,
  playRound,
  type RoundPlay,
  roundElements,
} from '../game-sections/round-play';
import { isObject, objectOf } from '../games-model';

/** A visit played for the live view. */
export interface LobbyPlay {
  readonly frames: readonly LobbyFrame[];
  /** Whether the players chose a game and came back. */
  readonly back: boolean;
  /** The game chosen (from 1), 0 when none was. */
  readonly chosen: number;
  readonly lines: readonly string[];
  /** The test area's corner in world x and z (the scene's top left). */
  readonly corner: { readonly x: number; readonly z: number };
  /** The main lobby as the visit read it. */
  readonly lobby: MainLobbyFacts;
  /** The way the players chose. */
  readonly way: ChooseWay;
  /** The chosen game's own round, played beside the visit, or `null` when it has none. */
  readonly round: RoundPlay | null;
}

/** Why there is no visit to show. */
export interface NoLobbyPlay {
  readonly reason: 'too-few' | 'no-spawn' | 'failed';
  readonly message: string;
}

/** Whether `value` is a visit. */
export const isLobbyPlay = (value: LobbyPlay | NoLobbyPlay | null): value is LobbyPlay =>
  value !== null && 'frames' in value;

const STRUCTURE_TEMPLATE = 'minecraft:structure_template';

/** Every element of the project. */
const allOf = (project: Project): Element[] =>
  project.namespaces.flatMap((one) => one.elements as Element[]);

/**
 * The elements lowered with a main lobby: the lobby, every game it lists with the pieces each
 * names (as the Game Studio's round takes them) and the lobby's own areas (its pads and area).
 */
export function lobbyElements(project: Project, lobby: Element): Element[] {
  const all = allOf(project);
  const data = objectOf(lobby.data);
  const listed = (Array.isArray(data.games) ? data.games : [])
    .filter(isObject)
    .map((one) => (typeof one.game === 'string' ? one.game : ''));
  const byId = new Map<string, Element>();
  for (const id of listed) {
    const game = all.find((one) => one.id === id && one.kind === 'msm:game');
    if (game === undefined) continue;
    for (const one of roundElements(project, game)) byId.set(one.id, one);
  }
  const named = JSON.stringify(lobby.data);
  for (const one of all) {
    if (one.kind === 'msm:area' && named.includes(JSON.stringify(one.id))) byId.set(one.id, one);
  }
  byId.set(lobby.id, lobby);
  return applyPatches([...byId.values()], mainLobbyPatches([...byId.values()] as never));
}

/** Sets `value` at `path` in a copy of `data` (missing objects made), as the host applies a patch. */
function setAt(data: Json, path: readonly (string | number)[], value: Json): Json {
  if (path.length === 0) return structuredClone(value);
  const copy = structuredClone(data) as Record<string | number, Json>;
  let node: Record<string | number, Json> = copy;
  for (const key of path.slice(0, -1)) {
    const next = node[key];
    if (typeof next !== 'object' || next === null) node[key] = {};
    node = node[key] as Record<string | number, Json>;
  }
  node[path[path.length - 1] as string | number] = structuredClone(value);
  return copy as Json;
}

function applyPatches(
  elements: readonly Element[],
  patches: readonly { elementId: string; path: readonly (string | number)[]; value: Json }[],
): Element[] {
  const byId = new Map(elements.map((one) => [one.id as string, one]));
  for (const patch of patches) {
    const one = byId.get(patch.elementId);
    if (one !== undefined)
      byId.set(one.id, { ...one, data: setAt(one.data, patch.path, patch.value) });
  }
  return elements.map((one) => byId.get(one.id) ?? one);
}

/** The project's structure templates as the simulation places them, and the games' mines. */
export function lobbyTemplates(
  project: Project,
  elements: readonly Element[],
): Map<string, StructureTemplateBlocks> {
  const out = new Map<string, StructureTemplateBlocks>();
  for (const one of allOf(project)) {
    if (one.kind !== STRUCTURE_TEMPLATE) continue;
    const template = readTemplate(one.data);
    if (template !== undefined) out.set(one.id, template);
  }
  for (const [id, template] of mineTemplatesOf(elements)) {
    if (!out.has(id)) out.set(id, template);
  }
  return out;
}

/** The lowered files as the simulation reads them. */
function simFiles(files: readonly OutputFile[]): Map<string, string | Uint8Array> {
  const out = new Map<string, string | Uint8Array>();
  for (const file of files) {
    out.set(
      file.path,
      file.contents instanceof Uint8Array ? file.contents : JSON.stringify(file.contents),
    );
  }
  return out;
}

/** The main lobby's spawn, or `undefined` when it has none. */
export function spawnOf(lobby: Element): WorldPos | undefined {
  const spawn = objectOf(lobby.data).spawn;
  if (!Array.isArray(spawn) || spawn.length !== 3) return undefined;
  if (!spawn.every((one) => typeof one === 'number')) return undefined;
  return spawn as unknown as WorldPos;
}

/**
 * Plays a visit of `lobby` on `files` headless; `pick` is the game (from 1) the players choose,
 * `way` how (the main lobby's own way by default).
 */
export function playLobby(input: {
  readonly files: readonly OutputFile[];
  readonly elements: readonly Element[];
  readonly templates: ReadonlyMap<string, StructureTemplateBlocks>;
  readonly lobbyId: string;
  readonly target: Target;
  readonly pick?: number;
  readonly way?: ChooseWay;
}): Omit<LobbyPlay, 'round'> | NoLobbyPlay {
  const lobby = mainLobbyOf(input.elements);
  const element = input.elements.find((one) => one.id === input.lobbyId);
  if (lobby === undefined || element === undefined) {
    return { reason: 'failed', message: 'The main lobby could not be read.' };
  }
  if (lobby.games.length < 2) {
    return { reason: 'too-few', message: 'A main lobby needs two games or more.' };
  }
  const spawn = spawnOf(element);
  if (spawn === undefined) {
    return { reason: 'no-spawn', message: 'Set where players arrive first.' };
  }
  try {
    const source = new LocalWorldSource({
      files: simFiles(input.files),
      target: input.target as never,
      seed: 7,
      logLimit: 20_000,
      games: { elements: [], templates: input.templates },
    });
    const corner = lobbyCorner(lobby, spawn);
    source.functions.state.corner = corner;
    source.tick();
    const run = new MainLobbyRun(source, lobby, spawn, {
      ...(input.pick === undefined ? {} : { pick: input.pick }),
      ...(input.way === undefined ? {} : { way: input.way }),
    });
    run.playToEnd();
    const frames = run.frames;
    const result = {
      frames,
      back: run.step === 'back',
      chosen: frames.reduce((most, frame) => Math.max(most, frame.chosen), 0),
      lines: run.lines,
      corner: { x: corner.x, z: corner.z },
      lobby,
      way: input.way ?? lobby.choose,
    };
    run.stop();
    return result;
  } catch (error) {
    return { reason: 'failed', message: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * The whole live view's work for a main lobby: its elements lowered, the visit played and the
 * chosen game's own round played beside it.
 */
export async function playLobbyOf(input: {
  readonly project: Project;
  readonly lobby: Element;
  readonly target: Target;
  readonly pick?: number;
  readonly way?: ChooseWay;
}): Promise<LobbyPlay | NoLobbyPlay> {
  const elements = lobbyElements(input.project, input.lobby);
  const files = await lowerRoundFiles(elements, input.target);
  const visit = playLobby({
    files,
    elements,
    templates: lobbyTemplates(input.project, elements),
    lobbyId: input.lobby.id,
    target: input.target,
    ...(input.pick === undefined ? {} : { pick: input.pick }),
    ...(input.way === undefined ? {} : { way: input.way }),
  });
  if (!('frames' in visit)) return visit;
  const picked = visit.lobby.games[Math.max(1, visit.chosen || (input.pick ?? 1)) - 1];
  const game = allOf(input.project).find((one) => one.id === picked?.game);
  let round: RoundPlay | null = null;
  if (game !== undefined) {
    const gameElements = roundElements(input.project, game);
    const played = playRound({
      files: await lowerRoundFiles(gameElements, input.target),
      elements: gameElements,
      gameId: game.id,
      target: input.target,
    });
    round = 'frames' in played ? played : null;
  }
  return { ...visit, round };
}
