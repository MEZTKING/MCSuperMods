/**
 * The checks of the `own_islands` mechanic of `msm:game` (ADR 0132 D12; B887, the B880 spike's
 * K43 and limits GL28 and GL32). Codes:
 *
 * - `games.own-islands.missing` (error): the island is neither one of the mod's structures nor a
 *   structure the game knows.
 * - `games.own-islands.spawn-in-block` (warning): the spawn stands inside one of the island's
 *   blocks; the game drops such a spawn point at the respawn (GL32) and players respawn at the
 *   world spawn.
 * - `games.own-islands.spawn-outside` (warning): the spawn is off the island's footprint.
 * - `games.own-islands.too-wide` (error): the island is wider than the box kept loaded while it is
 *   placed (`ISLAND_LOADED`, 48 columns): its far part is not placed.
 * - `games.own-islands.overlap` (warning): the islands are closer than their own size, so they
 *   touch or overlap.
 * - `games.own-islands.shared-start` (warning): the mod's world setup still places its shared
 *   start island: players land on it before the game sends them to their own.
 * - `games.own-islands.no-teams` (warning): an island a team, but the game puts nobody on a team.
 * - `games.own-islands.one-block-shared` (info): a One block game, or a mod with a magic block:
 *   the magic block stays one shared block (K43: a block a player needs markers; `msm:one_block`
 *   has one fixed place), so every island's players come to the same block.
 */
import type { Element, Json, JsonObject, Problem } from '@msm/plugin-api';
import {
  ISLAND_LOADED,
  OWN_ISLANDS_LISTED,
  readOwnIslands,
} from '../lowering/game/mechanics/own-islands';
import { startSpotTeams } from '../lowering/game/mechanics/start-spots';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Every code the own islands check reports. */
export const OWN_ISLANDS_PROBLEM_CODES = Object.freeze([
  'games.own-islands.missing',
  'games.own-islands.spawn-in-block',
  'games.own-islands.spawn-outside',
  'games.own-islands.too-wide',
  'games.own-islands.overlap',
  'games.own-islands.shared-start',
  'games.own-islands.no-teams',
  'games.own-islands.one-block-shared',
] as const);

type OwnIslandsCode = (typeof OWN_ISLANDS_PROBLEM_CODES)[number];

const STRUCTURE_TEMPLATE = 'minecraft:structure_template';
const WORLD_SETUP = 'msm:world_setup';
const ONE_BLOCK = 'msm:one_block';

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isPos = (value: Json | undefined): value is [number, number, number] =>
  Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number');

/** A project structure template's size and its filled cells, or `undefined`. */
export function islandShape(
  elements: readonly Element[],
  id: string,
): { size: [number, number, number]; solid: Set<string> } | undefined {
  const template = elements.find((one) => one.kind === STRUCTURE_TEMPLATE && one.id === id);
  if (template === undefined || !isObject(template.data) || !isPos(template.data.size)) {
    return undefined;
  }
  const palette = Array.isArray(template.data.palette) ? template.data.palette : [];
  const solid = new Set<string>();
  for (const cell of Array.isArray(template.data.blocks) ? template.data.blocks : []) {
    if (!Array.isArray(cell) || cell.length < 4) continue;
    const [x, y, z, index] = cell;
    const state = typeof index === 'number' ? palette[index] : undefined;
    const name = typeof state === 'string' ? state.replace(/\[.*$/, '') : '';
    if (name === '' || name === 'minecraft:air' || name === 'minecraft:structure_void') continue;
    solid.add(`${x},${y},${z}`);
  }
  return { size: [...template.data.size] as [number, number, number], solid };
}

/** Checks one `own_islands` mechanic. */
export const checkOwnIslands: MechanicCheck = (mechanic, { game, path, input }): Problem[] => {
  if (!OWN_ISLANDS_LISTED) return [notReady(game.id, `${path}/type`, 'An island each')];
  const problems: Problem[] = [];
  const report = (
    severity: Problem['severity'],
    code: OwnIslandsCode,
    at: string,
    message: string,
  ): void => {
    problems.push({
      severity,
      code,
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}${at}`,
      message,
    });
  };
  const settings = readOwnIslands(mechanic);
  const elements = input.elements;
  const id = settings.island;
  const shape = id === undefined ? undefined : islandShape(elements, id);
  const registry = input.registry as { has?: (registry: string, id: string) => boolean };
  const known =
    shape !== undefined ||
    (id !== undefined && typeof registry?.has === 'function' && registry.has('structure', id));
  if (id !== undefined && !known) {
    report(
      'error',
      'games.own-islands.missing',
      '/island',
      `The island ${id} is not one of your structures. Make it in the Structure Studio, or pick another.`,
    );
  }
  if (shape !== undefined) {
    const [w, h, d] = shape.size;
    const [sx, sy, sz] = settings.spawn;
    if (sx < 0 || sz < 0 || sx >= w || sz >= d || sy < 0 || sy > h) {
      report(
        'warning',
        'games.own-islands.spawn-outside',
        '/spawn',
        `Players start at ${sx} ${sy} ${sz} from the island's corner, off the island, which is ${w} by ${h} by ${d} blocks. Put the spawn on it, one block above its top.`,
      );
    } else if (shape.solid.has(`${sx},${sy},${sz}`) || shape.solid.has(`${sx},${sy + 1},${sz}`)) {
      report(
        'warning',
        'games.own-islands.spawn-in-block',
        '/spawn',
        `The spawn ${sx} ${sy} ${sz} is inside a block of the island. Minecraft drops a spawn point inside a block when the player respawns, and they come back at the world spawn: put it one block above the island's top.`,
      );
    }
    if (w > ISLAND_LOADED || d > ISLAND_LOADED) {
      report(
        'error',
        'games.own-islands.too-wide',
        '/island',
        `The island is ${w} by ${d} blocks across; the game keeps ${ISLAND_LOADED} by ${ISLAND_LOADED} loaded while it places one, so the rest is not placed. Make it smaller.`,
      );
    }
    if (settings.step < Math.max(w, d)) {
      report(
        'warning',
        'games.own-islands.overlap',
        '/step',
        `The islands are ${settings.step} blocks apart but each is ${Math.max(w, d)} across, so they overlap. Put them further apart.`,
      );
    }
  }
  const setup = elements.find((one) => one.kind === WORLD_SETUP);
  if (setup !== undefined && isObject(setup.data) && isObject(setup.data.start)) {
    report(
      'warning',
      'games.own-islands.shared-start',
      '/type',
      'Your world setup still places its shared start island, so players land on it before the game sends them to their own island. Leave the shared island out in The world, or keep it as a place to meet.',
    );
  }
  if (settings.per === 'team' && startSpotTeams(game).length === 0) {
    report(
      'warning',
      'games.own-islands.no-teams',
      '/per',
      'The islands are one a team, but the game puts nobody on a team, so each player gets one. Add teams to the game, or give each player an island.',
    );
  }
  const type = isObject(game.data) ? game.data.type : undefined;
  if (type === 'one_block' || elements.some((one) => one.kind === ONE_BLOCK)) {
    report(
      'info',
      'games.own-islands.one-block-shared',
      '/type',
      'The magic block stays one shared block: it has one place in the world, so the players of every island come to the same block.',
    );
  }
  return problems;
};
