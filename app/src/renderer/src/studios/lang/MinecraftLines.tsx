/**
 * **Minecraft's lines** (ADR 0150 D5; B1227): the Language Studio's main section for a change of
 * Minecraft's words (a language element of the `minecraft` namespace). Every line of the chosen
 * language from the user's own game (English from the jar, the others from the asset store),
 * searchable by what it says and by what it names, each with Minecraft's text and the user's,
 * and **Put Minecraft's back** per line (one undo step). The element holds only the changed lines:
 * a line typed back to Minecraft's text, or emptied, goes from it. The words' live view draws the
 * line last touched in the game's font beside Minecraft's.
 *
 * A chunk of its own: the Language Studio loads it only for the `minecraft` namespace.
 *
 * Test ids: `lang-lines`, `lang-lines-not-set-up`, `lang-lines-search`, `lang-lines-changed`,
 * `lang-lines-count`, `lang-line-<key>`, `lang-line-text-<key>`, `lang-line-back-<key>`,
 * `lang-lines-more`, `lang-lines-other`.
 *
 * @packageDocumentation
 */

import type { Element, Json } from '@msm/core';
import { lazy, Suspense, useId, useMemo, useState } from 'react';
import { useSoundSources } from '../../audio/provider';
import { openMinecraftFiles } from '../../components/minecraft-files/open';
import { Button } from '../../components/ui/Button';
import { type ChangeOptions, inputClass } from '../../forms';
import { languageName } from '../../minecraft-files/names';
import { useUiStore } from '../../store/ui-store';
import { useBlocksItemsStudioHost } from '../blocks-items/host';
import { Section } from '../worldgen/parts';
import {
  changedCount,
  filterLines,
  type LanguageLine,
  LINES_PAGE,
  languageCodeOf,
  languageLines,
  lineValue,
} from './lines-model';
import { useMinecraftLanguage } from './minecraft-language';

/** The words' live view, a chunk of its own. */
const WordsView = lazy(() => import('../../liveviews/looks/words/WordsView'));

/** The line shown when Minecraft's lines cannot be read. */
export const LINES_NOT_SET_UP_WORDS =
  "Minecraft's lines come from your own Minecraft: set up the Minecraft folder first.";

/** RFC 6901 pointer of a top-level key. */
function keyPointer(key: string): string {
  return `/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
}

/** What a key names, in words ("Stone, a block"), for the list and the search. */
export type KeyWords = (key: string) => { name: string; sort: string | null };

/** Props of {@link MinecraftLines}. */
export interface MinecraftLinesProps {
  readonly element: Element;
  /** The language's name in words ("German"), or `null` to name it from its code. */
  readonly language: string | null;
  readonly keyWords: KeyWords;
  onChange(pointer: string, value: Json | undefined, options?: ChangeOptions): void;
}

/** One line: what it names, Minecraft's text, the user's, Put back. */
function LineRow(props: {
  line: LanguageLine;
  keyWords: KeyWords;
  onText(line: LanguageLine, text: string): void;
  onBack(line: LanguageLine): void;
  onTouch(line: LanguageLine): void;
}) {
  const { line, keyWords, onText, onBack, onTouch } = props;
  const { name, sort } = keyWords(line.key);
  const inputId = useId();
  const changed = line.yours !== null;
  return (
    <li
      className="flex flex-col gap-0.5 border-border border-b pb-1.5"
      data-testid={`lang-line-${line.key}`}
      data-changed={changed ? 'true' : undefined}
    >
      <label htmlFor={inputId} className="text-sm">
        {name}
        {sort !== null && <span className="text-muted">, {sort}</span>}
      </label>
      {line.minecraft !== null && (
        <span className="text-muted text-xs [overflow-wrap:anywhere]">
          Minecraft&apos;s: {line.minecraft}
        </span>
      )}
      <span className="flex flex-wrap items-center gap-2">
        <input
          id={inputId}
          type="text"
          data-testid={`lang-line-text-${line.key}`}
          className={`${inputClass} min-w-48 max-w-120 flex-1 ${changed ? 'border-accent' : ''}`}
          value={line.yours ?? ''}
          placeholder={line.minecraft ?? ''}
          onFocus={() => onTouch(line)}
          onChange={(event) => onText(line, event.target.value)}
        />
        {changed && (
          <Button
            data-testid={`lang-line-back-${line.key}`}
            title="Take your words out, so Minecraft uses its own again. Undo brings them back."
            onClick={() => onBack(line)}
          >
            Put Minecraft&apos;s back
          </Button>
        )}
      </span>
    </li>
  );
}

/** The section. */
export default function MinecraftLines({
  element,
  language,
  keyWords,
  onChange,
}: MinecraftLinesProps) {
  const code = languageCodeOf(element.id);
  const minecraft = useMinecraftLanguage(code);
  const sources = useSoundSources();
  const host = useBlocksItemsStudioHost();
  const project = useUiStore((state) => state.snapshot?.project ?? null);
  const [query, setQuery] = useState('');
  const [changedOnly, setChangedOnly] = useState(false);
  const [shown, setShown] = useState(LINES_PAGE);
  const [touched, setTouched] = useState<string | null>(null);
  const searchId = useId();

  const lines = useMemo(
    () => languageLines(minecraft.state === 'ready' ? minecraft.lines : null, element.data),
    [minecraft, element.data],
  );
  const nameOf = useMemo(() => {
    const words = new Map<string, string>();
    return (key: string) => {
      let found = words.get(key);
      if (found === undefined) {
        found = keyWords(key).name;
        words.set(key, found);
      }
      return found;
    };
  }, [keyWords]);
  const found = useMemo(
    () => filterLines(lines, query, nameOf, changedOnly),
    [lines, query, nameOf, changedOnly],
  );
  const changed = changedCount(lines);

  const setText = (line: LanguageLine, text: string) => {
    setTouched(line.key);
    const pointer = keyPointer(line.key);
    onChange(pointer, lineValue(text, line.minecraft), { coalesce: `typing:${pointer}` });
  };
  const putBack = (line: LanguageLine) => {
    setTouched(line.key);
    onChange(keyPointer(line.key), undefined);
  };
  const touchedLine = lines.find((line) => line.key === touched) ?? null;
  const preview = host?.modelPreview;

  return (
    <Section
      title={`Minecraft's lines in ${language ?? languageName(code)}`}
      testId="lang-names"
      why="Every line of Minecraft's in this language. Change one and the game shows yours; the others stay Minecraft's."
    >
      <div className="flex flex-col gap-2" data-testid="lang-lines">
        {minecraft.state === 'loading' && (
          <p className="text-muted text-sm">Reading Minecraft&apos;s lines…</p>
        )}
        {minecraft.state === 'not-set-up' && (
          <div
            role="status"
            data-testid="lang-lines-not-set-up"
            className="flex flex-wrap items-center gap-2 rounded border border-warning px-3 py-2 text-sm"
          >
            <span>{LINES_NOT_SET_UP_WORDS}</span>
            {sources.onSetup !== undefined && (
              <Button onClick={() => sources.onSetup?.()}>Set up Minecraft folder</Button>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={searchId} className="sr-only">
            Search Minecraft&apos;s lines
          </label>
          <input
            id={searchId}
            type="search"
            data-testid="lang-lines-search"
            className={`${inputClass} min-w-48 flex-1`}
            placeholder="Search: stone, creeper, Diamond Sword…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setShown(LINES_PAGE);
            }}
          />
          <label className="flex items-center gap-1 text-sm">
            <input
              type="checkbox"
              data-testid="lang-lines-changed"
              checked={changedOnly}
              onChange={(event) => {
                setChangedOnly(event.target.checked);
                setShown(LINES_PAGE);
              }}
            />
            Only my changes
          </label>
        </div>
        <p className="text-muted text-xs" data-testid="lang-lines-count">
          {`${lines.length === 1 ? '1 line' : `${lines.length} lines`}, ${
            changed === 1 ? '1 changed' : `${changed} changed`
          }${query.trim() === '' && !changedOnly ? '' : `, ${found.length} found`}.`}
        </p>
        {touchedLine !== null && (
          <Suspense fallback={null}>
            <WordsView
              sources={{
                project,
                readProject:
                  preview === undefined
                    ? undefined
                    : (path: string) => {
                        const match = /^assets\/([^/]+)\/(.+)$/.exec(path);
                        return match === null
                          ? Promise.resolve(null)
                          : preview.readProjectAsset(match[1] as string, match[2] as string);
                      },
                vanillaAssets: preview?.vanilla ?? null,
                sounds: sources.sounds,
              }}
              name={plainName(keyWords, touchedLine.key)}
              minecraft={touchedLine.minecraft}
              yours={touchedLine.yours}
              {...(sources.onSetup === undefined ? {} : { onSetup: sources.onSetup })}
            />
          </Suspense>
        )}
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label="Lines">
          {found.slice(0, shown).map((line) => (
            <LineRow
              key={line.key}
              line={line}
              keyWords={keyWords}
              onText={setText}
              onBack={putBack}
              onTouch={(one) => setTouched(one.key)}
            />
          ))}
        </ul>
        {found.length === 0 && minecraft.state === 'ready' && (
          <p className="text-muted text-sm">No line matches. Try another word.</p>
        )}
        {found.length > shown && (
          <Button data-testid="lang-lines-more" onClick={() => setShown(shown + LINES_PAGE)}>
            {`Show more (${found.length - shown} left)`}
          </Button>
        )}
        <div>
          <Button
            data-testid="lang-lines-other"
            onClick={() => openMinecraftFiles({ group: 'words' })}
          >
            Change another language…
          </Button>
        </div>
      </div>
    </Section>
  );
}

/** The thing's name with its sort ("Stone, a block"). */
function plainName(keyWords: KeyWords, key: string): string {
  const { name, sort } = keyWords(key);
  return sort === null ? name : `${name}, ${sort}`;
}
