/**
 * TNT run's practice round (ADR 0132 D10; B747): Alex, Sam and Kai wait in the lobby and the
 * game's started hook spreads them over the top floor. Sam and Kai walk to a place and stand still, so the floor
 * under them turns red and drops, floor after floor, until they fall out under the last one; Alex
 * keeps running round the edge of the top floor and, the last one up, wins. The floors, the delay
 * before a stepped block goes and the fall are the game's own.
 *
 * The Game tab's live round lowers the game alone, without your arena's building or the started
 * hook's function, so the script first lays each vanishing floor's box with its block and a
 * square under the lobby where no block is (`fill ... keep`, said in its caption), and Sam and Kai
 * walk to their places on the top floor; in Try it, where the arena is placed, the fills change
 * nothing.
 */

import { floorBox, mechanicOf, type RoundFacts, type WorldBox, type WorldPos } from './facts';
import type { RoundScript, RoundScriptStep } from './script';

/** Whether the round is registered: `true` since B747 lists the TNT run starter. */
export const TNT_RUN_ROUND_LISTED = true;

/**
 * Ticks Alex walks towards the floor's north edge before he turns for the first corner: straight
 * off the lobby's side onto the floor, and never long enough to get there and stop.
 */
const TO_THE_EDGE = 15;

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
    // A moment after the round has started (and the started hook has spread everyone): Sam and
    // Kai walk to a place of their own on the top floor and stop there.
    let t = facts.round.countdown * 20 + 30;
    steps.push({ at: t, action: { do: 'walk', who: 'Sam', to: { pos: onFloor(top, 0.3, 0.6) } } });
    steps.push({ at: t, action: { do: 'walk', who: 'Kai', to: { pos: onFloor(top, 0.7, 0.6) } } });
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
      t += before === undefined ? TO_THE_EDGE : sideTicks(before, pos);
    });
    return steps;
  },
};
