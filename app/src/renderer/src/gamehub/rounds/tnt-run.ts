/**
 * TNT run's practice round (ADR 0132 D10; B747): Alex, Sam and Kai wait in the lobby and the
 * game's started hook spreads them over the top floor. Sam and Kai stand still where it put them,
 * so the floor under them turns red and drops, floor after floor, until they fall out under the
 * last one; Alex sets off at once and keeps running round the edge of the top floor and, the last
 * one up, wins. The floors, the delay before a stepped block goes and the fall are the game's own.
 * (B753: Sam and Kai no longer walk to places of their own, whose trails crossed Alex's way, and
 * Alex leaves the block the spread put him on before it goes.)
 *
 * The Game tab's live round lowers the game alone, without your arena's building or the started
 * hook's function, so the script first lays each vanishing floor's box with its block and a
 * square under the lobby where no block is (`fill ... keep`, said in its caption); in Try it,
 * where the arena is placed, the fills change nothing.
 */

import { floorBox, mechanicOf, type RoundFacts, type WorldBox, type WorldPos } from './facts';
import type { RoundScript, RoundScriptStep } from './script';

/** Whether the round is registered: `true` since B747 lists the TNT run starter. */
export const TNT_RUN_ROUND_LISTED = true;

/** How many sides of the floor Alex runs: long enough for the others to fall through every floor. */
const SIDES = 9;

/** A practice player's walk a tick (`@msm/sim`'s `PRACTICE_WALK_SPEED`). */
const WALK_A_TICK = 0.28;

/**
 * Ticks to walk most of the way from one corner to the next: he turns for the next one before he
 * gets there (a runner who stops on a stepped block drops with it), cutting the corners.
 */
const sideTicks = (a: WorldPos, b: WorldPos): number =>
  Math.max(1, Math.floor((0.7 * Math.hypot(b[0] - a[0], b[2] - a[2])) / WALK_A_TICK));

/**
 * Ticks Alex walks towards the middle of the floor's north edge before he turns for the first
 * corner: most of the way there from the floor's middle, where the started hook spreads players
 * round (B753: from a place of the spread, a shorter first leg turned him back across his own
 * trail), and never long enough to get there and stop.
 */
const toTheEdge = (middle: WorldPos, edge: WorldPos): number =>
  Math.max(
    1,
    Math.floor((0.8 * Math.hypot(edge[0] - middle[0], edge[2] - middle[2])) / WALK_A_TICK),
  );

/** The vanishing floors' boxes, top to bottom (the areas the game names). */
export function vanishingFloors(facts: RoundFacts): WorldBox[] {
  const floors = mechanicOf(facts, 'vanishing_floor')?.floors;
  if (!Array.isArray(floors)) return [];
  return floors.flatMap((id) => {
    const box = typeof id === 'string' ? facts.areas.get(id) : undefined;
    return box === undefined ? [] : [box];
  });
}

/** The top floor: the first vanishing floor, else the top of the floor's box. */
export function topFloor(facts: RoundFacts): WorldBox | undefined {
  const first = vanishingFloors(facts)[0];
  if (first !== undefined) return first;
  const floor = mechanicOf(facts, 'floor');
  const box = floor === undefined ? undefined : floorBox(facts, floor);
  if (box === undefined) return undefined;
  const top = Math.max(box.from[1], box.to[1]);
  return { from: [box.from[0], top, box.from[2]], to: [box.to[0], top, box.to[2]] };
}

/** A place on a floor: a share of the way across and along it, standing on its top. */
export function onFloor(box: WorldBox, across: number, along: number): WorldPos {
  const x0 = Math.min(box.from[0], box.to[0]);
  const x1 = Math.max(box.from[0], box.to[0]);
  const z0 = Math.min(box.from[2], box.to[2]);
  const z1 = Math.max(box.from[2], box.to[2]);
  return [
    Math.floor(x0 + (x1 - x0) * across) + 0.5,
    Math.max(box.from[1], box.to[1]) + 1,
    Math.floor(z0 + (z1 - z0) * along) + 0.5,
  ];
}

/**
 * The four corners of a floor one block in from its edge, going round it: away from where the
 * others stand, so a runner going round them never steps where another stood.
 */
export function roundTheEdge(box: WorldBox): WorldPos[] {
  const [x0, z0] = [Math.min(box.from[0], box.to[0]) + 1, Math.min(box.from[2], box.to[2]) + 1];
  const [x1, z1] = [Math.max(box.from[0], box.to[0]) - 1, Math.max(box.from[2], box.to[2]) - 1];
  const y = Math.max(box.from[1], box.to[1]) + 1;
  return [
    [x0 + 0.5, y, z0 + 0.5],
    [x1 + 0.5, y, z0 + 0.5],
    [x1 + 0.5, y, z1 + 0.5],
    [x0 + 0.5, y, z1 + 0.5],
  ];
}

/**
 * A stand-in square of smooth stone under a place, `reach` blocks each way, where no block is
 * (the Game tab's live round has no building).
 */
export const standIn = (at: WorldPos, reach: number): string => {
  const [x, y, z] = [Math.floor(at[0]), Math.floor(at[1]) - 1, Math.floor(at[2])];
  return `fill ${x - reach} ${y} ${z - reach} ${x + reach} ${y} ${z + reach} minecraft:smooth_stone keep`;
};

/** The `fill` of a floor's box with its block, keeping every block already there. */
const fillLine = (box: WorldBox, block: string): string =>
  `fill ${box.from.join(' ')} ${box.to.join(' ')} ${block} keep`;

export const TNT_RUN_ROUND: RoundScript = {
  type: 'tnt_run',
  starter: 'tnt-run',
  players: ['Alex', 'Sam', 'Kai'],
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const top = topFloor(facts);
    const block = mechanicOf(facts, 'vanishing_floor')?.block;
    const lobby = facts.lobbySpawn;
    const steps: RoundScriptStep[] = [
      { at: 0, action: { do: 'join', who: 'Alex' } },
      { at: 0, action: { do: 'join', who: 'Sam' } },
      { at: 0, action: { do: 'join', who: 'Kai' } },
    ];
    const lay = (line: string) =>
      steps.push({
        at: 0,
        action: { do: 'type', who: 'Alex', line },
        caption: 'Blocks are laid where your arena’s are missing (your arena brings its own)',
      });
    if (typeof block === 'string') {
      for (const box of vanishingFloors(facts)) lay(fillLine(box, block));
    }
    if (lobby !== undefined) lay(standIn(lobby, 2));
    if (facts.round.start === 'command') steps.push({ at: 0, action: { do: 'start' } });
    if (top === undefined) return steps;
    // While the countdown runs (nothing vanishes before the round), Sam and Kai walk from the
    // lobby to a place of their own on the top floor: there the Game tab's live round, which has
    // no started hook to spread them, finds them; in Try it the spread moves them anyway, so their
    // walks leave no trail across Alex's way (B753).
    const early = Math.min(20, facts.round.countdown * 20);
    steps.push({
      at: early,
      action: { do: 'walk', who: 'Sam', to: { pos: onFloor(top, 0.3, 0.6) } },
    });
    steps.push({
      at: early,
      action: { do: 'walk', who: 'Kai', to: { pos: onFloor(top, 0.7, 0.6) } },
    });
    // As the round starts (the started hook spreads everyone over the top floor), Alex sets off
    // before the block he was put on goes (`delay_ticks` after, 6 by default); Sam and Kai stay.
    let t = facts.round.countdown * 20 + 20;
    // First onto the middle of the floor's north edge (the lobby's side), then round the corners.
    const [nw, ne, se, sw] = roundTheEdge(top) as [WorldPos, WorldPos, WorldPos, WorldPos];
    const path: WorldPos[] = [[Math.floor((nw[0] + ne[0]) / 2) + 0.5, nw[1], nw[2]]];
    while (path.length < SIDES) path.push(...[ne, se, sw, nw]);
    path.slice(0, SIDES).forEach((pos, side) => {
      steps.push({
        at: t,
        action: { do: 'walk', who: 'Alex', to: { pos } },
        ...(side === 0
          ? { caption: 'Alex keeps running round the edge; every block he steps on turns red' }
          : side === 2
            ? { caption: 'Sam and Kai stand still: the floor under them drops away' }
            : {}),
      });
      const before = path[side - 1];
      t += before === undefined ? toTheEdge(onFloor(top, 0.5, 0.5), pos) : sideTicks(before, pos);
    });
    return steps;
  },
};
