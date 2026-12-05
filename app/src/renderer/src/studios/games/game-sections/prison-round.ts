/**
 * Prison's practice round as its three sections draw it (B888): **Mines**, **Selling** and
 * **Ranks** read one round of the type's script (`gamehub/rounds/prison.ts`) played on the game's
 * real lowered files by `@msm/sim` headless, as the Round view plays it (`round-play.ts`), with a
 * moment kept each second and at each thing said: how full each mine is and the seconds to its
 * next refill (the game's own clock), and each practice player's money and rank (the game's own
 * scores). The lines of the sales and rank-ups are picked from what the round said.
 *
 * The round is played once per edit for the three sections (the last game, project and target
 * played are kept with their round), a short pause after the edit, so typing never waits on it.
 *
 * @packageDocumentation
 */

import { type Element, type Project, stableStringify } from '@msm/core';
import type { OutputFile, Target } from '@msm/plugin-api';
import { LocalWorldSource } from '@msm/sim';
import { useEffect, useState } from 'react';
import {
  cornerFor,
  focusOf,
  gameTrigger,
  minesOf,
  type RoundFacts,
  RoundPlayer,
  ranksOf,
  roundFactsOf,
  sellingOf,
  splitId,
} from '../../../gamehub/rounds';
import { mineTemplatesOf, PRISON_ROUND } from '../../../gamehub/rounds/prison';
import { lowerRoundFiles, ROUND_MAX_TICKS, roundElements } from './round-play';

/** How long after an edit the round is played again (as the Round view's). */
export const PRISON_ROUND_DEBOUNCE_MS = 120;

/** The most moments a round keeps. */
const MAX_MOMENTS = 120;

/** One mine at a moment of the round. */
export interface MineMoment {
  readonly name: string;
  /** The blocks left and the blocks it holds (in the test area). */
  readonly left: number;
  readonly size: number;
  /** Seconds to its next refill by its clock, or `undefined` when the clock is not running. */
  readonly refillIn: number | undefined;
}

/** One practice player at a moment of the round. */
export interface PrisonPlayerMoment {
  readonly name: string;
  readonly money: number;
  /** The rank's place in the list (0 is the first) and its name. */
  readonly rank: number;
  readonly rankName: string;
}

/** One moment of the round. */
export interface PrisonMoment {
  /** Ticks since the players joined. */
  readonly tick: number;
  readonly mines: readonly MineMoment[];
  readonly players: readonly PrisonPlayerMoment[];
  /** What the step played last shows. */
  readonly caption: string | undefined;
}

/** A sale, a rank-up or a refused rank-up, as the round said it. */
export interface PrisonEvent {
  readonly kind: 'sale' | 'rank' | 'refused' | 'free';
  readonly who: string;
  readonly line: string;
}

/** A Prison round played for the sections. */
export interface PrisonPlay {
  readonly moments: readonly PrisonMoment[];
  readonly events: readonly PrisonEvent[];
  readonly lines: readonly string[];
  readonly ticks: number;
  /** The players at the last rank when the round ended. */
  readonly atLastRank: readonly string[];
}

/** The sections' round: played, or why not. */
export type PrisonRound =
  | { readonly kind: 'played'; readonly play: PrisonPlay }
  | { readonly kind: 'none'; readonly message: string };

/** The objective a mine's clock is kept on (the lowering's `<ns>.msm_mined`). */
const minedObjective = (facts: RoundFacts): string => `${facts.namespace}.msm_mined`;

/** A mine's refill clock holder (the lowering's `#<path>.mine<i>.clock`). */
const clockHolder = (facts: RoundFacts, index: number): string =>
  `#${facts.path.replaceAll('/', '.')}.mine${index}.clock`;

/** Each mine's refill seconds, as the lowering reads them (30 to 3,600, 300 when unset). */
export function refillSecondsOf(facts: RoundFacts): number[] {
  const mechanic = facts.mechanics.find((one) => one.type === 'mines');
  const list = Array.isArray(mechanic?.mines) ? mechanic.mines : [];
  return list.map((one) => {
    const value =
      typeof one === 'object' && one !== null && !Array.isArray(one) ? one.refill_seconds : 300;
    return Math.min(3600, Math.max(30, Math.trunc(typeof value === 'number' ? value : 300)));
  });
}

/** The sales, rank-ups and refusals the round said, in order. */
export function prisonEvents(lines: readonly string[]): PrisonEvent[] {
  const out: PrisonEvent[] = [];
  for (const line of lines) {
    const sale = /^(\S+) sold .+ for \d+\.$/.exec(line);
    if (sale?.[1] !== undefined) {
      out.push({ kind: 'sale', who: sale[1], line });
      continue;
    }
    const rank = /^(\S+) is now (.+)\.$/.exec(line);
    if (rank?.[1] !== undefined && !line.includes(' is now rank ')) {
      out.push({ kind: 'rank', who: rank[1], line });
      continue;
    }
    const refused = /^To (\S+): (Rank .+ costs \d+: sell more to rank up\.)$/.exec(line);
    if (refused?.[1] !== undefined && refused[2] !== undefined) {
      out.push({ kind: 'refused', who: refused[1], line: `${refused[1]}: ${refused[2]}` });
      continue;
    }
    const free = /^To (\S+): You are free!/.exec(line);
    if (free?.[1] !== undefined)
      out.push({ kind: 'free', who: free[1], line: `${free[1]} is free.` });
  }
  return out;
}

/** The lowered files as the simulation reads them: JSON as text, bytes as bytes. */
function simFiles(files: readonly OutputFile[]): Map<string, string | Uint8Array> {
  const out = new Map<string, string | Uint8Array>();
  for (const file of files) {
    out.set(
      file.path,
      file.contents instanceof Uint8Array ? file.contents : stableStringify(file.contents),
    );
  }
  return out;
}

/** Plays Prison's round on `files` headless with the moments the sections draw. */
export function playPrisonRound(input: {
  readonly files: readonly OutputFile[];
  readonly elements: readonly Element[];
  readonly gameId: string;
  readonly target: Target;
}): PrisonRound {
  const facts = roundFactsOf(input.elements, input.gameId);
  if (facts === undefined) return { kind: 'none', message: 'The game could not be read.' };
  try {
    const source = new LocalWorldSource({
      files: simFiles(input.files),
      target: input.target as never,
      seed: 7,
      logLimit: 20_000,
      games: { elements: [], templates: mineTemplatesOf(input.elements) },
    });
    const corner = cornerFor(focusOf(PRISON_ROUND, facts));
    source.functions.state.corner = corner;
    source.tick();
    const player = new RoundPlayer(source, PRISON_ROUND, facts);
    player.begin();
    const start = source.ticksRun;
    const { state } = source.functions;
    const mines = minesOf(facts);
    const refills = refillSecondsOf(facts);
    const ranks = ranksOf(facts);
    const money = sellingOf(facts)?.money;
    const rankObjective = gameTrigger(facts, 'msm_rank');
    const names = new Set(PRISON_ROUND.players);
    const moments: PrisonMoment[] = [];
    let lastKey = '';
    const snap = (force: boolean): void => {
      const tick = source.ticksRun - start;
      const players = source.practice
        .views()
        .filter((view) => names.has(view.name) && view.online)
        .map((view): PrisonPlayerMoment => {
          const rank = state.score(view.name, rankObjective) ?? 0;
          return {
            name: view.name,
            money: money === undefined ? 0 : (state.score(view.name, money) ?? 0),
            rank,
            rankName: ranks[rank]?.name ?? String(rank),
          };
        });
      const key = JSON.stringify([player.lines.length, players]);
      if (!force && key === lastKey && tick % 20 !== 0) return;
      lastKey = key;
      const cell = (x: number, y: number, z: number) => ({
        x: Math.floor(x - corner.x),
        y: Math.floor(y - corner.y),
        z: Math.floor(z - corner.z),
      });
      const mineMoments = mines.map((mine, index): MineMoment => {
        let left = 0;
        let size = 0;
        const box = mine.box;
        if (box !== undefined) {
          const [x0, x1] = [Math.min(box.from[0], box.to[0]), Math.max(box.from[0], box.to[0])];
          const [y0, y1] = [Math.min(box.from[1], box.to[1]), Math.max(box.from[1], box.to[1])];
          const [z0, z1] = [Math.min(box.from[2], box.to[2]), Math.max(box.from[2], box.to[2])];
          for (let y = y0; y <= y1; y += 1) {
            for (let z = z0; z <= z1; z += 1) {
              for (let x = x0; x <= x1; x += 1) {
                const at = cell(x, y, z);
                if (!source.world.inBounds(at)) continue;
                size += 1;
                const block = source.world.get(at);
                if (block !== null && !block.name.endsWith('air')) left += 1;
              }
            }
          }
        }
        const clock = state.score(clockHolder(facts, index), minedObjective(facts));
        const every = refills[index] ?? 300;
        return {
          name: mine.name,
          left,
          size,
          refillIn: clock === undefined ? undefined : Math.max(0, every - clock),
        };
      });
      moments.push({ tick, mines: mineMoments, players, caption: player.caption });
    };
    snap(true);
    for (let i = 0; i < ROUND_MAX_TICKS && !player.done; i += 1) {
      source.tick();
      player.afterTick();
      snap(false);
    }
    snap(true);
    const lines = [...player.lines];
    const ticks = source.ticksRun - start;
    player.stop();
    const last = ranks.length - 1;
    const end = moments.at(-1);
    return {
      kind: 'played',
      play: {
        moments: thin(moments),
        events: prisonEvents(lines),
        lines,
        ticks,
        atLastRank:
          last < 1
            ? []
            : (end?.players.filter((one) => one.rank >= last).map((one) => one.name) ?? []),
      },
    };
  } catch (error) {
    return { kind: 'none', message: error instanceof Error ? error.message : String(error) };
  }
}

/** At most {@link MAX_MOMENTS}: the first, the last and evenly between. */
function thin(moments: readonly PrisonMoment[]): PrisonMoment[] {
  if (moments.length <= MAX_MOMENTS) return [...moments];
  const step = (moments.length - 1) / (MAX_MOMENTS - 1);
  return Array.from(
    { length: MAX_MOMENTS },
    (_, at) => moments[Math.round(at * step)] as PrisonMoment,
  );
}

/** The last round played, by the objects it was played for. */
let last:
  | {
      readonly project: Project;
      readonly game: Element;
      readonly target: Target;
      readonly round: Promise<PrisonRound>;
    }
  | undefined;

/** The Prison round of `game` in `project` on `target`, played once for every section that asks. */
export function prisonRound(project: Project, game: Element, target: Target): Promise<PrisonRound> {
  if (last?.project === project && last.game === game && last.target === target) return last.round;
  const round = (async (): Promise<PrisonRound> => {
    const elements = roundElements(project, game);
    const files = await lowerRoundFiles(elements, target);
    return playPrisonRound({ files, elements, gameId: game.id, target });
  })().catch(
    (error: unknown): PrisonRound => ({
      kind: 'none',
      message: error instanceof Error ? error.message : String(error),
    }),
  );
  last = { project, game, target, round };
  return round;
}

/** The Prison round of a game's sections, played again a short pause after each edit. */
export function usePrisonRound(
  project: Project,
  game: Element,
  target: Target,
): PrisonRound | null {
  const [state, setState] = useState<PrisonRound | null>(null);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      prisonRound(project, game, target).then((round) => {
        if (live) setState(round);
      });
    }, PRISON_ROUND_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [project, game, target]);
  return state;
}

/** An item or block id in words: `minecraft:coal_ore` to "Coal ore". */
export function itemName(id: string): string {
  const path = splitId(id).path;
  const words = path.slice(path.lastIndexOf('/') + 1).replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
