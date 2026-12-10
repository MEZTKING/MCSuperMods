/**
 * The checks of the `mines` mechanic of `msm:game` (ADR 0132 D12; B888, K39, GL27). Codes:
 *
 * - `games.mines.unknown-area` (error): a mine whose area is not one of the project's areas.
 * - `games.mines.too-big` (error): a mine of more than 32,768 blocks (32 by 32 by 32: one `fill`
 *   and the game rule `max_block_modifications`, GL27).
 * - `games.mines.unknown-rank` (error): a lowest rank that is not one of the game's ranks (or the
 *   game has no `ranks`).
 * - `games.mines.other-dimension` (warning): the mine's area is in another dimension than the game.
 * - `games.mines.exit-inside` (warning): the exit is inside the mine, so a player moved there is
 *   buried by the refill.
 * - `games.mines.overlap` (warning): two mines share blocks, so each refill spoils the other.
 */
import type { Element, JsonObject, Problem } from '@msm/plugin-api';
import { areaBox } from '../lowering/area';
import { MOST_MINE_BLOCKS, readMine } from '../lowering/game/mechanics/mines';
import { readRanks } from '../lowering/game/mechanics/ranks';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';

/** Every code the mines check reports. */
export const MINES_PROBLEM_CODES = Object.freeze([
  'games.mines.unknown-area',
  'games.mines.too-big',
  'games.mines.unknown-rank',
  'games.mines.other-dimension',
  'games.mines.exit-inside',
  'games.mines.overlap',
] as const);

type Code = (typeof MINES_PROBLEM_CODES)[number];

/** An area's dimension, the Overworld when it names none. */
const dimensionOf = (area: Element): string => {
  const value = (area.data as { dimension?: unknown } | null)?.dimension;
  return typeof value === 'string' ? value : 'minecraft:overworld';
};

type Box = { min: number[]; max: number[] };

const inside = (box: Box, at: readonly number[]): boolean =>
  at.every((n, k) => n >= (box.min[k] as number) && n <= (box.max[k] as number));

const overlaps = (a: Box, b: Box): boolean =>
  a.min.every((n, k) => n <= (b.max[k] as number) && (a.max[k] as number) >= (b.min[k] as number));

/** Checks one `mines` mechanic. */
export const checkMines: MechanicCheck = (
  mechanic: JsonObject,
  { game, path, input },
): Problem[] => {
  const problems: Problem[] = [];
  const report = (severity: Problem['severity'], code: Code, at: string, message: string) => {
    problems.push({
      severity,
      code,
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}${at}`,
      message,
    });
  };
  const model = readGame(game);
  const ranksMechanic = model.mechanics.find((one) => one.type === 'ranks');
  const rankIds =
    ranksMechanic === undefined ? [] : readRanks(ranksMechanic).ranks.map((one) => one.id);
  const boxes: { name: string; box: Box; at: number }[] = [];
  const list = Array.isArray(mechanic.mines) ? mechanic.mines : [];
  list.forEach((raw, i) => {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return;
    const mine = readMine(raw as JsonObject, i);
    const area = input.elements.find((one) => one.kind === 'msm:area' && one.id === mine.area);
    if (mine.leastRank !== undefined && !rankIds.includes(mine.leastRank)) {
      report(
        'error',
        'games.mines.unknown-rank',
        `/mines/${i}/least_rank`,
        ranksMechanic === undefined
          ? `${mine.name} is for rank ${JSON.stringify(mine.leastRank)}, but this game has no ranks: add Ranks, or let anyone mine here.`
          : `${mine.name} is for rank ${JSON.stringify(mine.leastRank)}, which is not one of this game's ranks.`,
      );
    }
    if (area === undefined) {
      report(
        'error',
        'games.mines.unknown-area',
        `/mines/${i}/area`,
        `The area ${JSON.stringify(mine.area)} is not one of your project's areas. Pick the mine's area, or make it first.`,
      );
      return;
    }
    const box = areaBox(area.data);
    const volume = box.max.reduce((product, n, k) => product * (n - (box.min[k] as number) + 1), 1);
    if (volume > MOST_MINE_BLOCKS) {
      report(
        'error',
        'games.mines.too-big',
        `/mines/${i}/area`,
        `${mine.name} holds ${volume} blocks; a mine fills up again in one go, which Minecraft allows for at most ${MOST_MINE_BLOCKS} (32 by 32 by 32). Make its area smaller, or split it into two mines.`,
      );
    }
    if (dimensionOf(area) !== model.dimension) {
      report(
        'warning',
        'games.mines.other-dimension',
        `/mines/${i}/area`,
        `${mine.name} is in ${dimensionOf(area)}, but the game is played in ${model.dimension}: it is filled there all the same, but players of the game will not find it.`,
      );
    }
    if (inside(box, mine.exit)) {
      report(
        'warning',
        'games.mines.exit-inside',
        `/mines/${i}/exit`,
        `${mine.name}'s exit is inside the mine, so players moved there before it fills up are buried. Put the exit just outside it.`,
      );
    }
    for (const other of boxes) {
      if (overlaps(other.box, box)) {
        report(
          'warning',
          'games.mines.overlap',
          `/mines/${i}/area`,
          `${mine.name} shares blocks with ${other.name}, so each fills over the other. Give them areas that do not touch.`,
        );
        break;
      }
    }
    boxes.push({ name: mine.name, box, at: i });
  });
  return problems;
};
