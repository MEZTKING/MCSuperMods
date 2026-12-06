/**
 * **What it is made of** (B732; plan section 12): the files the game and the pieces it names
 * lower to, counted in plain words, "Plays without mods: a data pack with 41 functions, 1
 * recipe, 2 advancements and 6 scores.", or what needs MSM's mod; the files themselves in More
 * options. B883: one more line says what a round puts back when it ends ("When a round ends it
 * puts back: the border, 3 game rules, health under names."), read from the lowered files.
 *
 * @packageDocumentation
 */

import type { Element } from '@msm/core';
import type { OutputFile } from '@msm/plugin-api';
import { useMemo } from 'react';
import { MoreOptions } from '../../../components/ui/MoreOptions';
import { madeOf, madeOfWords, modPartsOf } from './game-model';
import { handBackWords } from './hand-back-words';

const decoder = new TextDecoder();

/** **What it is made of**. */
export function MadeOf(props: {
  files: readonly OutputFile[];
  elements: readonly Element[];
  /** The mod's whole list of elements: its commands, HUD lines and scripts naming the game. */
  projectElements?: readonly Element[];
}) {
  const read = useMemo(
    () =>
      props.files.map((file) => ({
        path: file.path,
        layer: file.layer,
        ...(file.language === 'mcfunction' && file.contents instanceof Uint8Array
          ? { text: decoder.decode(file.contents) }
          : {}),
      })),
    [props.files],
  );
  const made = useMemo(() => {
    const roundIds = new Set(props.elements.map((one) => one.id));
    const modParts = modPartsOf(read, roundIds, props.projectElements ?? []);
    return madeOf(read, props.elements.filter((one) => one.kind === 'msm:timer').length, modParts);
  }, [read, props.elements, props.projectElements]);
  // B883: what a round puts back, read from the lowered `hand_back` functions.
  const handBack = useMemo(() => {
    const game = props.elements.find((one) => one.kind === 'msm:game');
    const round = (game?.data as { round?: { kind?: unknown } } | undefined)?.round;
    return handBackWords(read, round?.kind === 'endless');
  }, [read, props.elements]);
  return (
    <section
      aria-label="What it is made of"
      className="flex flex-col gap-1 border-border border-t pt-2"
      data-testid="game-made-of"
      data-without-mods={made.withoutMods}
    >
      <h4 className="font-medium text-xs">What it is made of</h4>
      <p className="text-sm" data-testid="game-made-of-words">
        {madeOfWords(made)}
      </p>
      {handBack !== null && (
        <p className="text-sm" data-testid="game-made-of-hand-back">
          {handBack}
        </p>
      )}
      <MoreOptions storageKey="game-made-of">
        <ul className="flex flex-col gap-0.5 font-mono text-xs" data-testid="game-made-of-files">
          {made.paths.map((path) => (
            <li key={path} className="[overflow-wrap:anywhere]">
              {path}
            </li>
          ))}
        </ul>
      </MoreOptions>
    </section>
  );
}
