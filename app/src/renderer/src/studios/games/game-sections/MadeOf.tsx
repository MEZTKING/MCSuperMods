/**
 * **What it is made of** (B732; plan section 12): the files the game and the pieces it names
 * lower to, counted in plain words, "Plays without mods: a data pack with 41 functions, 1
 * recipe, 2 advancements and 6 scores.", or what needs MSM's mod; the files themselves in More
 * options.
 *
 * @packageDocumentation
 */

import type { Element } from '@msm/core';
import type { OutputFile } from '@msm/plugin-api';
import { useMemo } from 'react';
import { MoreOptions } from '../../../components/ui/MoreOptions';
import { madeOf, madeOfWords } from './game-model';

const decoder = new TextDecoder();

/** **What it is made of**. */
export function MadeOf(props: { files: readonly OutputFile[]; elements: readonly Element[] }) {
  const made = useMemo(
    () =>
      madeOf(
        props.files.map((file) => ({
          path: file.path,
          layer: file.layer,
          ...(file.language === 'mcfunction' && file.contents instanceof Uint8Array
            ? { text: decoder.decode(file.contents) }
            : {}),
        })),
        props.elements.filter((one) => one.kind === 'msm:timer').length,
      ),
    [props.files, props.elements],
  );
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
