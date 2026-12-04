/**
 * One practice round shared by a game's sections (B748): **Disguises**, **Build plots**,
 * **Themes** and **Voting** each draw what their part did in a round (who was found and by
 * whom, who built on which plot, the theme picked, the votes as they came), so they read the
 * lines and pictures of the type's round script played on the game's real lowered files, as the
 * Round view plays it (`round-play.ts`). The round is played once per edit for all of them: the
 * last game, project and target played are kept with their round, so three sections of one game
 * share one play. It runs a short pause after an edit, so typing never waits on it.
 *
 * The small map from above they draw on ({@link AboveView}) and the words and colours of a block
 * or mob are here too.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { type ReactNode, useEffect, useState } from 'react';
import {
  isRoundPlay,
  lowerRoundFiles,
  type NoRound,
  playRound,
  type RoundPlay,
  roundElements,
} from './round-play';

/** How long after an edit the sections' round is played again (as the Round view's). */
export const SECTION_ROUND_DEBOUNCE_MS = 120;

/** A section's round: played, or why not. */
export type SectionRound =
  | { readonly kind: 'played'; readonly play: RoundPlay }
  | { readonly kind: 'none'; readonly message: string };

/** The last round played, by the objects it was played for. */
let last:
  | {
      readonly project: Project;
      readonly game: Element;
      readonly target: Target;
      readonly round: Promise<SectionRound>;
    }
  | undefined;

/** The round of `game` in `project` on `target`, played once for every section that asks. */
export function sectionRound(
  project: Project,
  game: Element,
  target: Target,
): Promise<SectionRound> {
  if (
    last !== undefined &&
    last.project === project &&
    last.game === game &&
    last.target === target
  ) {
    return last.round;
  }
  const round = (async (): Promise<SectionRound> => {
    const elements = roundElements(project, game);
    const files = await lowerRoundFiles(elements, target);
    const play: RoundPlay | NoRound = playRound({ files, elements, gameId: game.id, target });
    if (isRoundPlay(play)) return { kind: 'played', play };
    return {
      kind: 'none',
      message:
        play.reason === 'failed'
          ? play.message
          : 'Practice players do not play this type of game yet.',
    };
  })().catch(
    (error: unknown): SectionRound => ({
      kind: 'none',
      message: error instanceof Error ? error.message : String(error),
    }),
  );
  last = { project, game, target, round };
  return round;
}

/** The round of a game's sections, played again a short pause after each edit; `null` at first. */
export function useSectionRound(
  project: Project,
  game: Element,
  target: Target,
): SectionRound | null {
  const [state, setState] = useState<SectionRound | null>(null);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      sectionRound(project, game, target).then((round) => {
        if (live) setState(round);
      });
    }, SECTION_ROUND_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [project, game, target]);
  return state;
}

/** The lines of a played round that match `pattern`, with the first group of each. */
export function linesMatching(play: RoundPlay, pattern: RegExp): string[][] {
  return play.lines.flatMap((line) => {
    const found = pattern.exec(line);
    return found === null ? [] : [found.slice(1)];
  });
}

/** A box from above, in world x and z. */
export interface AboveBox {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
}

/** The view round `points` and `boxes`, a little wider than them, never smaller than 16 blocks. */
export function aboveBox(
  points: readonly (readonly [number, number])[],
  boxes: readonly AboveBox[] = [],
): AboveBox {
  const xs: number[] = [];
  const zs: number[] = [];
  for (const [x, z] of points) {
    xs.push(x);
    zs.push(z);
  }
  for (const box of boxes) {
    xs.push(box.x, box.x + box.w);
    zs.push(box.z, box.z + box.d);
  }
  if (xs.length === 0) return { x: -8, z: -8, w: 16, d: 16 };
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  const side = Math.max(16, x1 - x0, z1 - z0) * 1.15;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  return { x: cx - side / 2, z: cz - side / 2, w: side, d: side };
}

/**
 * A map from above: world x to the right, world z down; `children` draws in world blocks and is
 * given the size of a dot that reads at this scale.
 */
export function AboveView(props: {
  view: AboveBox;
  label: string;
  testId: string;
  children(dot: number): ReactNode;
}) {
  const { view } = props;
  const dot = Math.max(0.6, view.w / 40);
  return (
    <svg
      viewBox={`${view.x} ${view.z} ${view.w} ${view.d}`}
      className="aspect-square w-full max-w-64 rounded border border-border bg-[#5d7f3a]"
      role="img"
      aria-label={props.label}
      data-testid={props.testId}
    >
      {props.children(dot)}
    </svg>
  );
}

/** A block or mob id in words: `minecraft:oak_leaves` to "oak leaves". */
export function thingWords(id: string): string {
  if (id === '') return 'nothing yet';
  return id
    .slice(id.indexOf(':') + 1)
    .replaceAll('/', ' ')
    .replaceAll('_', ' ');
}

/** Colours a block's or mob's name suggests, first match wins. */
const LOOK_COLOURS: readonly (readonly [RegExp, string])[] = [
  [/leaves|grass|moss|bush|fern|vine|azalea|cactus/, '#4e8a2c'],
  [/stone|cobble|andesite|gravel|ore|deepslate/, '#8a8a8a'],
  [/log|plank|wood|barrel|chest|crafting|bookshelf|hay/, '#9a6b3a'],
  [/sand|bone/, '#d8c890'],
  [/snow|quartz|white|sheep|ghast/, '#ececec'],
  [/water|ice|squid|cod|salmon|dolphin/, '#3f76e4'],
  [/lava|magma|red|fox|mooshroom/, '#c0392b'],
  [/pig|pink/, '#f0a0a8'],
  [/cow|dirt|brown|horse/, '#6b4a2b'],
  [/chicken|yellow|gold|bee/, '#f4d03f'],
  [/black|wither|coal|obsidian/, '#2c2c2c'],
];

/** A colour for a block or mob, from its name (grey when nothing matches). */
export function lookColour(id: string): string {
  const name = id.slice(id.indexOf(':') + 1);
  return LOOK_COLOURS.find(([pattern]) => pattern.test(name))?.[1] ?? '#9aa4ae';
}
