/**
 * Prison's practice round (ADR 0132 D10; B888): Alex and Sam wait by the yard's north wall and
 * walk to Mine A. Alex mines most of it and Sam a little; with half the mine gone the game moves
 * everyone off it and fills it again. Sam tries to rank up with nothing sold and is refused (rank
 * B costs more), then walks onto Mine B and is put back at its exit (it is for rank B and up).
 * Alex sells on the sell pad, ranks up to B, mines Mine B twice and sells by `/trigger`, ranks up
 * to C, mines Mine C three times, sells and ranks up to Free: the game sends him to the gold pad.
 * The round ends there, with one player at the last rank.
 *
 * Practice players mine in one go and cannot climb (`@msm/sim`), so each pass of the pickaxe is
 * one `mine` step of many blocks, always taken from the mine's top. The Game tab's live round has
 * no building, so the script first lays a stand-in floor level with the mines' tops where no
 * block is (`fill ... keep`; the game's first fill of each mine replaces it there, and in Try it,
 * where the yard is placed, nothing changes).
 *
 * The mines, their exits, the sell area, the ranks and the free place are the game's own; a mine
 * of the game is copied its area's corners and its ores' templates here ({@link withMineCorners},
 * {@link mineTemplatesOf}), as the games plugin's project expander and lowering make them, so the
 * live round fills the mines as an export does.
 */

import type { Json } from '@msm/core';
import type { StructureTemplateBlocks } from '@msm/sim';
import {
  minesOf,
  posOf,
  type RoundElement,
  type RoundFacts,
  ranksOf,
  sellingOf,
  splitId,
  type WorldBox,
  type WorldPos,
} from './facts';
import type { RoundScript, RoundScriptStep } from './script';

/** Whether the round is registered: `true` since B888 lists the Prison starter. */
export const PRISON_ROUND_LISTED = true;

/** The largest side of a mine the game fills (the lowering's bound, K39). */
const MOST_MINE_SIDE = 32;

type JsonRecord = { readonly [key: string]: Json };

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isPos = (value: unknown): value is readonly [number, number, number] =>
  Array.isArray(value) && value.length === 3 && value.every((n) => Number.isInteger(n));

/**
 * A `mines` mechanic with each mine's corners copied from its area when it has none (as the games
 * plugin's project expander copies them before an export); any other mechanic as it is.
 */
export function withMineCorners(
  mechanic: Json,
  areaOf: (id: string) => { readonly from?: Json; readonly to?: Json } | undefined,
): Json {
  if (!isRecord(mechanic) || mechanic.type !== 'mines' || !Array.isArray(mechanic.mines)) {
    return mechanic;
  }
  let changed = false;
  const mines = mechanic.mines.map((mine): Json => {
    if (!isRecord(mine) || (isPos(mine.from) && isPos(mine.to))) return mine;
    const area = typeof mine.area === 'string' ? areaOf(mine.area) : undefined;
    if (area === undefined || !isPos(area.from) || !isPos(area.to)) return mine;
    changed = true;
    return { ...mine, from: area.from, to: area.to };
  });
  return changed ? { ...mechanic, mines } : mechanic;
}

/** The blocks a mine's data names, as the lowering reads them (stone when none). */
function mineBlocks(mine: JsonRecord): string[] {
  const list = Array.isArray(mine.blocks) ? mine.blocks : [];
  const blocks = list.flatMap((one) =>
    isRecord(one) && typeof one.block === 'string' && one.block.includes(':') ? [one.block] : [],
  );
  return blocks.length === 0 ? ['minecraft:stone'] : blocks;
}

/**
 * The ore templates of every mine of the games in `elements` whose corners are set, by the ids
 * the lowering places them by (`<ns>:msm_games/game/<path>/mines/<i>_<k>`, every block after the
 * first): each a box of the mine's size full of that one block, as the lowering writes it.
 */
export function mineTemplatesOf(
  elements: readonly RoundElement[],
): Map<string, StructureTemplateBlocks> {
  const out = new Map<string, StructureTemplateBlocks>();
  for (const game of elements) {
    if (game.kind !== 'msm:game' || !isRecord(game.data)) continue;
    const { namespace, path } = splitId(game.id);
    const mechanics = Array.isArray(game.data.mechanics) ? game.data.mechanics : [];
    for (const mechanic of mechanics) {
      if (!isRecord(mechanic) || mechanic.type !== 'mines' || !Array.isArray(mechanic.mines)) {
        continue;
      }
      mechanic.mines.forEach((mine, i) => {
        if (!isRecord(mine) || !isPos(mine.from) || !isPos(mine.to)) return;
        const from = mine.from;
        const to = mine.to;
        const size = [0, 1, 2].map((axis) => Math.abs((from[axis] ?? 0) - (to[axis] ?? 0)) + 1);
        if (size.some((side) => side > MOST_MINE_SIDE)) return;
        const [sx = 1, sy = 1, sz = 1] = size;
        const cells: [number, number, number, number][] = [];
        for (let y = 0; y < sy; y += 1) {
          for (let z = 0; z < sz; z += 1) {
            for (let x = 0; x < sx; x += 1) cells.push([x, y, z, 0]);
          }
        }
        mineBlocks(mine).forEach((block, k) => {
          if (k === 0) return;
          out.set(`${namespace}:msm_games/game/${path}/mines/${i}_${k}`, {
            size: [sx, sy, sz],
            palette: [block],
            blocks: cells,
          });
        });
      });
    }
  }
  return out;
}

const low = (box: WorldBox, axis: 0 | 1 | 2): number => Math.min(box.from[axis], box.to[axis]);
const high = (box: WorldBox, axis: 0 | 1 | 2): number => Math.max(box.from[axis], box.to[axis]);

/** Where a free player is sent (the ranks' `free_at`), when the game sets one. */
export function freePlace(facts: RoundFacts): WorldPos | undefined {
  const ranks = facts.mechanics.find((one) => one.type === 'ranks');
  return ranks === undefined ? undefined : posOf(ranks.free_at);
}

/** The places a headless round fits in the test area: the lobby, mines, exits, pad and free place. */
export function prisonFocus(facts: RoundFacts): readonly WorldPos[] {
  const out: WorldPos[] = [];
  if (facts.lobbySpawn !== undefined) out.push(facts.lobbySpawn);
  for (const mine of minesOf(facts)) {
    if (mine.box !== undefined) out.push(mine.box.from, mine.box.to);
    if (mine.exit !== undefined) out.push(mine.exit);
  }
  const area = sellingOf(facts)?.area;
  if (area !== undefined) out.push(area.from, area.to);
  const free = freePlace(facts);
  if (free !== undefined) out.push(free);
  return out;
}

/**
 * The stand-in floor: polished andesite level with the mines' tops over every place of the round
 * (two blocks round them), where no block is.
 */
export function prisonFloorLine(facts: RoundFacts): string | undefined {
  const boxes = minesOf(facts).flatMap((one) => (one.box === undefined ? [] : [one.box]));
  const top = boxes.length === 0 ? undefined : Math.max(...boxes.map((box) => high(box, 1)));
  const places = prisonFocus(facts);
  if (top === undefined || places.length === 0) return undefined;
  const xs = places.map((one) => Math.floor(one[0]));
  const zs = places.map((one) => Math.floor(one[2]));
  const [x0, x1] = [Math.min(...xs) - 2, Math.max(...xs) + 2];
  const [z0, z1] = [Math.min(...zs) - 2, Math.max(...zs) + 2];
  return `fill ${x0} ${top} ${z0} ${x1} ${top} ${z1} minecraft:polished_andesite keep`;
}

/** A place a step off a mine: its exit, else beside its north side. */
function exitOf(mine: {
  readonly box: WorldBox | undefined;
  readonly exit?: WorldPos | undefined;
}): WorldPos {
  if (mine.exit !== undefined) return [mine.exit[0] + 0.5, mine.exit[1], mine.exit[2] + 0.5];
  const box = mine.box as WorldBox;
  return [(low(box, 0) + high(box, 0)) / 2, high(box, 1) + 1, low(box, 2) - 2];
}

/** The blocks of a mine's box. */
const volumeOf = (box: WorldBox): number =>
  (high(box, 0) - low(box, 0) + 1) *
  (high(box, 1) - low(box, 1) + 1) *
  (high(box, 2) - low(box, 2) + 1);

/** Ticks given to a walk across the yard. */
const WALK = 90;
/** Ticks between a pass of the pickaxe and the sale after it. */
const DIG = 5;
/** Ticks between a sale and the next pass: the game fills a mine once a second. */
const PASS = 25;
/** Ticks between a rank-up and the next step. */
const BEAT = 30;
/** The most passes the round makes in one mine. */
const MOST_PASSES = 12;

/** What a block of a mine sells for on average, by the game's weights and prices. */
export function mineWorth(facts: RoundFacts, name: string): number {
  const mechanic = facts.mechanics.find((one) => one.type === 'mines');
  const mine = (Array.isArray(mechanic?.mines) ? mechanic.mines : []).find(
    (one) => isRecord(one) && one.name === name,
  );
  if (!isRecord(mine)) return 0;
  const prices = new Map(sellingOf(facts)?.prices.map((one) => [one.item, one.price]) ?? []);
  let total = 0;
  let worth = 0;
  for (const one of Array.isArray(mine.blocks) ? mine.blocks : []) {
    if (!isRecord(one) || typeof one.block !== 'string') continue;
    const weight = typeof one.weight === 'number' && one.weight > 0 ? one.weight : 1;
    total += weight;
    worth += weight * (prices.get(one.block) ?? 0);
  }
  return total === 0 ? 0 : worth / total;
}

export const PRISON_ROUND: RoundScript = {
  type: 'prison',
  starter: 'prison',
  players: ['Alex', 'Sam'],
  focus: prisonFocus,
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const lobby = facts.lobbySpawn;
    const at = (dx: number) =>
      lobby === undefined
        ? {}
        : { at: { pos: [lobby[0] + dx + 0.5, lobby[1], lobby[2] + 0.5] as WorldPos } };
    const steps: RoundScriptStep[] = [
      { at: 0, action: { do: 'join', who: 'Alex', ...at(0) } },
      { at: 0, action: { do: 'join', who: 'Sam', ...at(1) } },
    ];
    if (facts.round.start === 'command') steps.push({ at: 0, action: { do: 'start' } });
    const floor = prisonFloorLine(facts);
    if (floor !== undefined) {
      // Before anyone falls; the game fills the mines over it as the round starts.
      steps.push({
        at: 0,
        action: { do: 'type', who: 'Alex', line: floor },
        caption: 'A floor is laid where your yard’s is missing (your yard brings its own)',
      });
    }
    const mines = minesOf(facts).filter((one) => one.box !== undefined);
    const ranks = ranksOf(facts);
    const selling = sellingOf(facts);
    const first = mines[0];
    if (first?.box === undefined || selling === undefined || ranks.length < 2) return steps;
    let t = 20;
    // A quarter of a mine at a time, sold at once (a practice player holds a hotbar's worth).
    const quarter = (box: WorldBox): number => Math.max(1, Math.ceil(volumeOf(box) / 4) + 1);
    /** Alex's passes in `mine` until what he sold pays `goal`, counting `money` he has. */
    const dig = (mine: (typeof mines)[number], goal: number, money: number): number => {
      const box = mine.box as WorldBox;
      const count = quarter(box);
      const pass = mineWorth(facts, mine.name) * count;
      // A third over what the weights say, for an unlucky fill.
      const passes =
        pass <= 0 ? 1 : Math.min(MOST_PASSES, Math.max(1, Math.ceil((goal * 1.35 - money) / pass)));
      for (let p = 0; p < passes; p += 1) {
        steps.push({
          at: t,
          action: { do: 'mine', who: 'Alex', at: { mine: mine.name }, count },
          caption: `Alex mines ${count} blocks of ${mine.name}`,
        });
        steps.push({
          at: t + DIG,
          action: { do: 'sell', who: 'Alex' },
          caption: 'Alex sells what he mined by /trigger',
        });
        t += PASS;
      }
      return money + passes * pass - goal;
    };
    // Both walk to Mine A and mine half of it between them, so the game fills it up again (and
    // nobody falls into the pit on the way to the pad); Sam asks to rank up with nothing sold.
    const [ex, ey, ez] = exitOf(first);
    steps.push({ at: t, action: { do: 'walk', who: 'Alex', to: { pos: [ex, ey, ez] } } });
    steps.push({ at: t, action: { do: 'walk', who: 'Sam', to: { pos: [ex + 1, ey, ez] } } });
    t += WALK;
    const opening = quarter(first.box);
    const samShare = Math.max(1, Math.ceil(volumeOf(first.box) / 2) - opening + 2);
    steps.push({
      at: t,
      action: { do: 'mine', who: 'Alex', at: { mine: first.name }, count: opening },
      caption: `Alex mines ${opening} blocks of ${first.name}`,
    });
    steps.push({
      at: t + DIG,
      action: { do: 'mine', who: 'Sam', at: { mine: first.name }, count: samShare },
      caption: `Sam mines ${samShare} blocks of ${first.name}`,
    });
    t += PASS;
    const next = ranks[1] as (typeof ranks)[number];
    steps.push({
      at: t,
      action: { do: 'rank_up', who: 'Sam' },
      caption: `Sam asks to rank up before selling: rank ${next.name} costs ${next.price}`,
    });
    t += BEAT;
    // Alex sells on the pad and walks back (or sells by /trigger when the game has no pad).
    let money = mineWorth(facts, first.name) * opening;
    if (selling.ways.includes('area') && selling.area !== undefined) {
      steps.push({
        at: t,
        action: { do: 'sell', who: 'Alex', by: 'area' },
        caption: 'Alex walks onto the sell pad',
      });
      steps.push({ at: t + DIG, action: { do: 'sell', who: 'Sam' } });
      t += WALK + BEAT;
      steps.push({ at: t, action: { do: 'walk', who: 'Alex', to: { pos: [ex, ey, ez] } } });
      t += WALK;
    } else {
      steps.push({ at: t, action: { do: 'sell', who: 'Alex' } });
      steps.push({ at: t + DIG, action: { do: 'sell', who: 'Sam' } });
      t += BEAT;
    }
    // Then on through the mines, a rank at a time, to the last.
    money = dig(first, next.price, money);
    for (let r = 1; r < ranks.length; r += 1) {
      const rank = ranks[r] as (typeof ranks)[number];
      steps.push({
        at: t,
        action: { do: 'rank_up', who: 'Alex' },
        caption:
          r === ranks.length - 1
            ? `Alex ranks up to ${rank.name}, the last rank`
            : `Alex ranks up to ${rank.name}`,
      });
      t += BEAT;
      const mine = mines[r];
      const goal = ranks[r + 1]?.price;
      if (goal === undefined || mine?.box === undefined) continue;
      if (r === 1) {
        // Sam walks onto the mine Alex has just opened, and is put back at its exit.
        steps.push({
          at: t,
          action: { do: 'walk', who: 'Sam', to: { mine: mine.name } },
          caption: `Sam walks onto ${mine.name}, which is for rank ${rank.name} and up`,
        });
      }
      steps.push({ at: t, action: { do: 'walk', who: 'Alex', to: { pos: exitOf(mine) } } });
      t += WALK;
      money = dig(mine, goal, money);
    }
    return steps;
  },
};
