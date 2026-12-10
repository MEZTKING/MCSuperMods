/**
 * The checks of the `vanishing_floor` mechanic of `msm:game` (ADR 0132 D2; B747). Codes:
 *
 * - `games.vanishing-floor.unknown-area` (error): a floor that is not one of the project's areas.
 * - `games.vanishing-floor.not-rebuilt` (warning): a floor the game's `floor` does not rebuild (no
 *   `floor`, or its area does not take in the floor's), so it stays full of holes after the first
 *   round.
 * - `games.vanishing-floor.other-block` (warning): the `floor` fills its box with another block
 *   than the one that disappears (and places no building), so nothing disappears there.
 * - `games.vanishing-floor.no-fall-out` (warning): nothing puts out a runner below the last floor
 *   (`fall_out` missing, or its height not under the lowest floor).
 * - `games.vanishing-floor.falling-cost` (info): falling blocks are a look only that doubles the
 *   work each tick (GL18).
 */
import type { Element, JsonObject, Problem } from '@msm/plugin-api';
import { areaBox } from '../lowering/area';
import { readFallOut } from '../lowering/game/mechanics/fall-out';
import { readFloor } from '../lowering/game/mechanics/floor';
import { readVanishingFloor } from '../lowering/game/mechanics/vanishing-floor';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';

/** An area's dimension, the Overworld when it names none. */
const dimensionOf = (area: Element): string => {
  const value = (area.data as { dimension?: unknown } | null)?.dimension;
  return typeof value === 'string' ? value : 'minecraft:overworld';
};

/** Every code the vanishing floor check reports. */
export const VANISHING_FLOOR_PROBLEM_CODES = Object.freeze([
  'games.vanishing-floor.unknown-area',
  'games.vanishing-floor.not-rebuilt',
  'games.vanishing-floor.other-block',
  'games.vanishing-floor.no-fall-out',
  'games.vanishing-floor.falling-cost',
] as const);

type Code = (typeof VANISHING_FLOOR_PROBLEM_CODES)[number];

/** Checks one `vanishing_floor` mechanic. */
export const checkVanishingFloor: MechanicCheck = (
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
  const settings = readVanishingFloor(mechanic);
  const model = readGame(game);
  const rebuild = model.mechanics.find((one) => one.type === 'floor');
  const rebuildArea =
    rebuild === undefined
      ? undefined
      : input.elements.find((one) => one.kind === 'msm:area' && one.id === rebuild.area);
  const rebuildBox = rebuildArea === undefined ? undefined : areaBox(rebuildArea.data);
  let lowest: number | undefined;
  const list = Array.isArray(mechanic.floors) ? mechanic.floors : [];
  list.forEach((id, i) => {
    const area: Element | undefined = input.elements.find(
      (one) => one.kind === 'msm:area' && one.id === id,
    );
    if (area === undefined) {
      report(
        'error',
        'games.vanishing-floor.unknown-area',
        `/floors/${i}`,
        `The area ${JSON.stringify(id)} is not one of your project's areas. Pick a floor's area, or make it first.`,
      );
      return;
    }
    const box = areaBox(area.data);
    const top = box.max[1] as number;
    lowest = lowest === undefined ? top : Math.min(lowest, top);
    const inside =
      rebuildBox !== undefined &&
      dimensionOf(area) === dimensionOf(rebuildArea as Element) &&
      box.min.every((n, k) => n >= (rebuildBox.min[k] as number)) &&
      box.max.every((n, k) => n <= (rebuildBox.max[k] as number));
    if (!inside) {
      report(
        'warning',
        'games.vanishing-floor.not-rebuilt',
        `/floors/${i}`,
        rebuild === undefined
          ? `Nothing builds the floor ${area.id} again for the next round: add "A floor" around the floors, which builds them before every round.`
          : `"A floor" does not take in the floor ${area.id}, so it stays full of holes after a round: give "A floor" an area around every floor.`,
      );
    }
  });
  if (rebuild !== undefined) {
    const filled = readFloor(rebuild);
    if (filled.structure === undefined && filled.block !== settings.block) {
      report(
        'warning',
        'games.vanishing-floor.other-block',
        '/block',
        `"A floor" fills its box with ${filled.block}, but only ${settings.block} disappears: use the same block for both.`,
      );
    }
  }
  const fallOut = model.mechanics.find((one) => one.type === 'fall_out');
  if (fallOut === undefined) {
    report(
      'warning',
      'games.vanishing-floor.no-fall-out',
      '',
      'Nothing puts out a runner who falls through the last floor: add "Falling out" below it.',
    );
  } else if (lowest !== undefined && readFallOut(fallOut).belowY > lowest + 1) {
    report(
      'warning',
      'games.vanishing-floor.no-fall-out',
      '',
      `Falling out is at height ${readFallOut(fallOut).belowY}, above the lowest floor's top at ${lowest}: runners on it would be out at once. Put it under the lowest floor.`,
    );
  }
  if (settings.falling) {
    report(
      'info',
      'games.vanishing-floor.falling-cost',
      '/falling',
      'Falling blocks are a look only, and they double the work the game does each tick.',
    );
  }
  return problems;
};
