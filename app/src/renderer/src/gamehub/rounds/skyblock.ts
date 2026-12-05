/**
 * Skyblock's practice round (ADR 0132 D10; B887): an endless game that starts with the world, so
 * there is no lobby and no win; the practice players join one after another. With **An island
 * each** (`own_islands`, the B880 spike's K43) each gets an island of their own on the game's grid
 * as they join, told to them by the game ("Ann, this is your island: island 2."); Sam then leaves and
 * comes back to the same island, and with `/trigger home` on goes home by it. Without it they all
 * land on the shared start island the world setup places.
 *
 * The islands, their grid and the home trigger are the game's own; {@link islandOwnersOf} reads
 * who got which island from the round's lines, for the **An island each** section's live view.
 */

import { hasHome, mechanicOf, posOf, type RoundFacts, type WorldPos } from './facts';
import type { RoundScript, RoundScriptStep } from './script';

/** Whether the round is registered: `true` since B887 makes Skyblock a game type. */
export const SKYBLOCK_ROUND_LISTED = true;

/** Ticks between two players joining. */
const JOIN_EVERY = 40;

/** An `own_islands` grid as the round and the Studio read it (the schema's limits). */
export interface IslandGrid {
  readonly origin: WorldPos;
  readonly step: number;
  readonly columns: number;
  readonly spawn: WorldPos;
  readonly per: 'player' | 'team';
}

const whole = (value: unknown, fallback: number, low: number, high: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(high, Math.max(low, Math.trunc(value)))
    : fallback;

/** The grid of an `own_islands` mechanic's data, with the lowering's defaults. */
export function islandGridOf(data: { readonly [key: string]: unknown }): IslandGrid {
  return {
    origin: posOf(data.origin as never) ?? [0, 64, 0],
    step: whole(data.step, 1000, 16, 10_000),
    columns: whole(data.columns, 10, 1, 1000),
    spawn: posOf(data.spawn as never) ?? [0, 1, 0],
    per: data.per === 'team' ? 'team' : 'player',
  };
}

/** The corner of island `n` (1 for the first), as the game lays them. */
export function islandCornerOf(grid: IslandGrid, n: number): WorldPos {
  const i = Math.max(0, n - 1);
  const [x, y, z] = grid.origin;
  return [x + (i % grid.columns) * grid.step, y, z + Math.floor(i / grid.columns) * grid.step];
}

/** Where the players of island `n` stand: its corner moved by the spawn. */
export function islandSpawnOf(grid: IslandGrid, n: number): WorldPos {
  const [x, y, z] = islandCornerOf(grid, n);
  return [x + grid.spawn[0], y + grid.spawn[1], z + grid.spawn[2]];
}

/**
 * Who got which island in a played round, from the game's own words to each player ("Ann, this is
 * your island: island 2.", with "To Ann: " before it when others are online); a team's player is
 * told of their team's island the same way.
 */
export function islandOwnersOf(lines: readonly string[]): Map<number, string[]> {
  const out = new Map<number, string[]>();
  for (const line of lines) {
    const found = /^(?:To .+?: )?(.+), this is your (?:team’s )?island: island (\d+)\.$/.exec(line);
    if (found?.[1] === undefined || found[2] === undefined) continue;
    const n = Number(found[2]);
    const names = out.get(n) ?? [];
    if (!names.includes(found[1])) names.push(found[1]);
    out.set(n, names);
  }
  return out;
}

/** The practice players, in the order they join. */
const PLAYERS = ['Ann', 'Sam', 'Kai', 'Lee'] as const;

export const SKYBLOCK_ROUND: RoundScript = {
  type: 'skyblock',
  starter: 'skyblock',
  players: [...PLAYERS],
  focus(facts: RoundFacts): readonly WorldPos[] {
    const own = mechanicOf(facts, 'own_islands');
    if (own === undefined) return [];
    const grid = islandGridOf(own);
    return [islandCornerOf(grid, 1), islandSpawnOf(grid, 1)];
  },
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const own = mechanicOf(facts, 'own_islands');
    const steps: RoundScriptStep[] = PLAYERS.map((who, k) => ({
      at: k * JOIN_EVERY,
      action: { do: 'join', who },
      caption:
        own === undefined
          ? `${who} joins and lands on the shared island`
          : `${who} joins and gets an island of their own`,
    }));
    if (facts.round.start === 'command') steps.unshift({ at: 0, action: { do: 'start' } });
    if (own === undefined) return steps;
    let t = PLAYERS.length * JOIN_EVERY + 20;
    steps.push({
      at: t,
      action: { do: 'leave', who: 'Sam' },
      caption: 'Sam leaves the game',
    });
    t += JOIN_EVERY;
    steps.push({
      at: t,
      action: { do: 'join', who: 'Sam' },
      caption: 'Sam comes back to the same island',
    });
    if (hasHome(facts)) {
      t += JOIN_EVERY;
      steps.push({
        at: t,
        action: { do: 'go_home', who: 'Sam' },
        caption: 'Sam types /trigger home and is back on that island',
      });
    }
    return steps;
  },
};
