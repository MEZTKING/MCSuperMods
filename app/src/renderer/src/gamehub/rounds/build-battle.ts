/**
 * Build battle's practice round (ADR 0132 D10; B748): Alex and Sam wait in the lobby; when the
 * round starts each is sent to a plot of their own in creative mode and a theme is picked. Each
 * builds (a block beside them) and says they are done with `/trigger <ns>.msm_built`, so judging
 * starts before the build time is up. Then each plot is judged in turn: the other player votes
 * in the vote dialog (Alex's plot the highest, Sam's a low number), the builder's own vote left
 * out, and Alex, with the most points, wins. The plots, the highest vote and the countdown are
 * the game's own.
 *
 * A practice player's screen is not Try it's, so a pick names the dialog it answers: the game's
 * vote dialog as `@msm/plugin-games` writes it (`voting.ts`, `voteDialogData`), of which the
 * pick reads the run command's template and the choice's key.
 */

import { mechanicOf, type RoundFacts, type WorldPos } from './facts';
import { numberIn, type RoundScript, type RoundScriptStep } from './script';

/** Whether the round is registered: `true` since B748 lists the Build battle starter. */
export const BUILD_BATTLE_ROUND_LISTED = true;

/** The places of a game's plots, as the `plots` mechanic lays them. */
export interface PlotGrid {
  readonly origin: WorldPos;
  readonly size: number;
  readonly height: number;
  readonly count: number;
  readonly perRow: number;
  readonly gap: number;
}

const whole = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, Math.trunc(value)));

/** The plots of a `plots` mechanic's data, with its defaults (as `plots.ts` reads them). */
export function plotGridOf(data: unknown): PlotGrid {
  const origin = (data as { origin?: unknown } | undefined)?.origin;
  const numbers =
    Array.isArray(origin) && origin.length === 3
      ? origin.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
      : [];
  const [x = 0, y = 64, z = 0] = numbers.length === 3 ? numbers : [];
  const pos: WorldPos = [Math.floor(x), Math.floor(y), Math.floor(z)];
  return {
    origin: pos,
    size: whole(numberIn(data, 'size', 16), 4, 64),
    height: whole(numberIn(data, 'height', 32), 4, 128),
    count: whole(numberIn(data, 'count', 8), 1, 64),
    perRow: whole(numberIn(data, 'per_row', 4), 1, 16),
    gap: whole(numberIn(data, 'gap', 4), 0, 32),
  };
}

/** The lowest corner of plot `k` (1 to `count`): its floor's first block. */
export function plotCornerOf(grid: PlotGrid, k: number): WorldPos {
  const pitch = grid.size + 2 + grid.gap;
  const i = k - 1;
  return [
    grid.origin[0] + (i % grid.perRow) * pitch,
    grid.origin[1],
    grid.origin[2] + Math.floor(i / grid.perRow) * pitch,
  ];
}

/** The plot (1 to `count`) whose floor is under world x and z, or `undefined`. */
export function plotAt(grid: PlotGrid, x: number, z: number): number | undefined {
  for (let k = 1; k <= grid.count; k += 1) {
    const [cx, , cz] = plotCornerOf(grid, k);
    if (x >= cx && x < cx + grid.size && z >= cz && z < cz + grid.size) return k;
  }
  return undefined;
}

/** The vote dialog of a game in `namespace` whose votes go up to `highest`. */
export function voteDialogOf(namespace: string, highest: number): Record<string, unknown> {
  return {
    type: 'minecraft:multi_action',
    title: { text: 'Plot $(plot) of $(count)' },
    inputs: [
      {
        type: 'minecraft:single_option',
        key: 'choice',
        label: { text: 'Your vote' },
        options: Array.from({ length: highest }, (_unused, i) => ({
          id: String(i + 1),
          display: { text: String(i + 1) },
        })),
      },
    ],
    actions: [
      {
        label: { text: 'Vote' },
        action: {
          type: 'minecraft:dynamic/run_command',
          template: `trigger ${namespace}.msm_vote set $(choice)`,
        },
      },
    ],
    pause: false,
    after_action: 'close',
  };
}

/** The places a headless round fits: the lobby and the first two plots. */
export function buildFocus(facts: RoundFacts): readonly WorldPos[] {
  const plots = mechanicOf(facts, 'plots');
  const out: WorldPos[] = facts.lobbySpawn === undefined ? [] : [facts.lobbySpawn];
  if (plots === undefined) return out;
  const grid = plotGridOf(plots);
  for (let k = 1; k <= Math.min(2, grid.count); k += 1) {
    const [x, y, z] = plotCornerOf(grid, k);
    out.push([x - 1, y, z - 1], [x + grid.size, y, z + grid.size]);
  }
  return out;
}

export const BUILD_BATTLE_ROUND: RoundScript = {
  type: 'build_battle',
  starter: 'build-battle',
  players: ['Alex', 'Sam'],
  focus: buildFocus,
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const voting = mechanicOf(facts, 'voting');
    const highest = whole(numberIn(voting, 'highest', 5), 2, 10);
    const dialog = voteDialogOf(facts.namespace, highest);
    const lobby = facts.lobbySpawn;
    const at = (dx: number) =>
      lobby === undefined ? {} : { at: { pos: [lobby[0] + dx, lobby[1], lobby[2]] as WorldPos } };
    const steps: RoundScriptStep[] = [
      { at: 0, action: { do: 'join', who: 'Alex', ...at(0) } },
      { at: 0, action: { do: 'join', who: 'Sam', ...at(1) } },
    ];
    if (facts.round.start === 'command') steps.push({ at: 0, action: { do: 'start' } });
    let t = facts.round.countdown * 20 + 30;
    steps.push({
      at: t,
      action: {
        do: 'place',
        who: 'Alex',
        at: { near: 'Alex', dx: 1 },
        block: 'minecraft:oak_planks',
      },
      caption: 'Each builder builds on their own plot',
    });
    steps.push({
      at: t,
      action: {
        do: 'place',
        who: 'Sam',
        at: { near: 'Sam', dx: 1 },
        block: 'minecraft:cobblestone',
      },
    });
    if (voting === undefined) return steps;
    // Both say they are done, so judging starts before the build time is up.
    t += 20;
    const built = `${facts.namespace}.msm_built`;
    steps.push({
      at: t,
      action: { do: 'trigger', who: 'Alex', objective: built, value: 1 },
      caption: 'Both builders say they are done',
    });
    steps.push({ at: t, action: { do: 'trigger', who: 'Sam', objective: built, value: 1 } });
    // Plot 1 (Alex's, the first dealt) is judged first: Sam votes the highest.
    t += 50;
    steps.push({
      at: t,
      action: { do: 'pick', who: 'Sam', choice: highest, dialog, for: 'Alex' },
    });
    // Then plot 2 (Sam's): Alex votes low. The most points win.
    t += 50;
    steps.push({
      at: t,
      action: { do: 'pick', who: 'Alex', choice: 2, dialog, for: 'Sam' },
    });
    return steps;
  },
};
