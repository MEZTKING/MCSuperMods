/**
 * A whole match for the live views of **A match of several rounds** and **Choosing a kit** (B885):
 * a game with the `series` mechanic is lowered by its own kinds (the real files, as the Round view
 * lowers them, `round-play.ts`) and Duels's match (`gamehub/rounds/duels.ts`) is played on them
 * headless, round after round, until the game names the match's winner. The match is played once
 * per edit for both sections (the last game, project and target played are kept with it), a short
 * pause after the edit, so typing never waits on it.
 *
 * Whether the arena is put back before each round is read from the project: a function on the
 * game's `starting` hook that places a building again (the Duels starter's `reset`).
 *
 * @packageDocumentation
 */

import { type Element, type Project, stableStringify } from '@msm/core';
import type { OutputFile, Target } from '@msm/plugin-api';
import { LocalWorldSource } from '@msm/sim';
import { useEffect, useState } from 'react';
import { cornerFor, focusOf, roundFactsOf } from '../../../gamehub/rounds';
import { DUELS_ROUND, type DuelMatch, playDuelMatch } from '../../../gamehub/rounds/duels';
import { FUNCTION_KIND, findOf, isObject, listOf, objectOf, textOf } from '../games-model';
import { lowerRoundFiles, roundElements } from './round-play';

/** How long after an edit the match is played again (as the sections' round). */
export const MATCH_DEBOUNCE_MS = 120;

/** The match's practice players in the order the strip names them. */
export const MATCH_PLAYERS: readonly string[] = DUELS_ROUND.players.slice(0, 2);

/** A section's match: played, or why not. */
export type SectionMatch =
  | { readonly kind: 'played'; readonly match: DuelMatch }
  | { readonly kind: 'none'; readonly message: string };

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

/** The match of `game` played headless on its lowered files; see the module comment. */
export async function playMatch(
  project: Project,
  game: Element,
  target: Target,
): Promise<SectionMatch> {
  const elements = roundElements(project, game);
  const facts = roundFactsOf(elements, game.id);
  if (facts === undefined) return { kind: 'none', message: 'The game could not be read.' };
  if (facts.type !== DUELS_ROUND.type) {
    return {
      kind: 'none',
      message: 'Practice players play a match only in a game started as Duels for now.',
    };
  }
  const files = await lowerRoundFiles(elements, target);
  const source = new LocalWorldSource({
    files: simFiles(files),
    target: target as never,
    seed: 7,
    logLimit: 20_000,
  });
  source.functions.state.corner = cornerFor(focusOf(DUELS_ROUND, facts));
  source.tick();
  const match = playDuelMatch(source, facts);
  source.practice.removeAll();
  return { kind: 'played', match };
}

/** The last match played, by the objects it was played for. */
let last:
  | {
      readonly project: Project;
      readonly game: Element;
      readonly target: Target;
      readonly match: Promise<SectionMatch>;
    }
  | undefined;

/** The match of `game` in `project` on `target`, played once for every section that asks. */
export function sectionMatch(
  project: Project,
  game: Element,
  target: Target,
): Promise<SectionMatch> {
  if (
    last !== undefined &&
    last.project === project &&
    last.game === game &&
    last.target === target
  ) {
    return last.match;
  }
  const match = playMatch(project, game, target).catch(
    (error: unknown): SectionMatch => ({
      kind: 'none',
      message: error instanceof Error ? error.message : String(error),
    }),
  );
  last = { project, game, target, match };
  return match;
}

/** The match of a game's sections, played again a short pause after each edit; `null` at first. */
export function useSectionMatch(
  project: Project,
  game: Element,
  target: Target,
): SectionMatch | null {
  const [state, setState] = useState<SectionMatch | null>(null);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      sectionMatch(project, game, target).then((match) => {
        if (live) setState(match);
      });
    }, MATCH_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [project, game, target]);
  return state;
}

/** The function tag kind a game's hook is written as. */
const TAG_FUNCTION_KIND = 'minecraft:tag/function';

/**
 * What puts the arena back before each round: the buildings placed again by the functions on the
 * game's `starting` hook (`place template <id> …`), with the function that does it; empty when
 * nothing does.
 */
export function arenaPutBackOf(
  project: Project,
  game: Element,
): readonly { readonly building: string; readonly by: string }[] {
  const at = game.id.indexOf(':');
  const [namespace, path] = [game.id.slice(0, at), game.id.slice(at + 1)];
  const hook = findOf(project, TAG_FUNCTION_KIND, `${namespace}:msm_games/game/${path}/starting`);
  const out: { building: string; by: string }[] = [];
  for (const value of listOf(objectOf(hook?.data).values)) {
    const id = textOf(isObject(value) ? value.id : value).replace(/^#/, '');
    const fn = findOf(project, FUNCTION_KIND, id);
    for (const line of listOf(objectOf(fn?.data).lines)) {
      const placed = /^place template (\S+) /.exec(textOf(line));
      if (placed !== null) out.push({ building: placed[1] as string, by: id });
    }
  }
  return out;
}
