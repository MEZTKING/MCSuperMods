/**
 * **Themes** (ADR 0132 D2; the `themes` mechanic, B748, the spike's K25): something to build,
 * picked at random for each round, each theme as likely as its weight says, and shown to everyone
 * in the chat and, if you like, as a title.
 *
 * Its live view gives each theme's chance as a bar that follows the weights, and the theme a
 * practice round picked shown as the game shows it: the title and its subtitle over the screen
 * (`section-round.tsx`).
 *
 * @packageDocumentation
 */

import { Plus } from 'lucide-react';
import { useMemo } from 'react';
import { buttonClass } from '../../../components/ui/Button';
import { CheckField, TextField } from '../../blocks-items/parts';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { type JsonObject, listOf, objectOf, textOf } from '../games-model';
import {
  At,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  RemoveButton,
  TakeOut,
} from './fields';
import type { RoundPlay } from './round-play';
import { type SectionRound, useSectionRound } from './section-round';

/** Whether the Game Studio offers the mechanic: `true` since B748. */
export const LISTED = true;

const F = 'mechanics[themes]';

/** The most themes a game has (the schema's). */
const MOST_THEMES = 64;

/** One theme as the view reads it. */
export interface ThemeRow {
  readonly name: string;
  readonly weight: number;
}

/** The themes of the mechanic's data: named ones, weights 1 to 100 (as the lowering reads them). */
export function themeRowsOf(data: JsonObject): ThemeRow[] {
  return listOf(data.themes)
    .map(objectOf)
    .filter((one) => textOf(one.name).trim() !== '')
    .map((one) => ({
      name: textOf(one.name).trim(),
      weight:
        typeof one.weight === 'number' ? Math.min(100, Math.max(1, Math.trunc(one.weight))) : 1,
    }));
}

/** Each theme's chance in whole percent. */
export function chancesOf(rows: readonly ThemeRow[]): number[] {
  const total = rows.reduce((sum, row) => sum + row.weight, 0);
  return rows.map((row) => (total === 0 ? 0 : Math.round((100 * row.weight) / total)));
}

/** The theme a played round picked, from what it said. */
export function pickedThemeOf(play: RoundPlay): string | undefined {
  for (const line of play.lines) {
    const found = /^The theme is: (.+)$/.exec(line);
    if (found?.[1] !== undefined) return found[1];
  }
  return undefined;
}

/** The live view: the chances, and the theme picked as the screen shows it. */
function ThemesView(props: {
  rows: readonly ThemeRow[];
  title: boolean;
  round: SectionRound | null;
}) {
  const chances = chancesOf(props.rows);
  const play = props.round?.kind === 'played' ? props.round.play : undefined;
  const picked = useMemo(() => (play === undefined ? undefined : pickedThemeOf(play)), [play]);
  return (
    <div className="flex flex-wrap items-start gap-3" data-testid="game-themes-live">
      <ul className="flex min-w-48 flex-1 flex-col gap-1 text-xs" data-testid="game-themes-chances">
        {props.rows.map((row, n) => (
          <li
            key={`${row.name}-${n}`}
            className="flex items-center gap-2"
            data-testid="game-themes-chance"
            data-picked={row.name === picked}
          >
            <span className={`w-32 truncate ${row.name === picked ? 'font-medium' : ''}`}>
              {row.name}
            </span>
            <span className="h-2 flex-1 rounded bg-bg">
              <span
                className={`block h-2 rounded ${row.name === picked ? 'bg-accent' : 'bg-accent/40'}`}
                style={{ width: `${chances[n] ?? 0}%` }}
              />
            </span>
            <span className="w-10 text-right">{chances[n] ?? 0}%</span>
          </li>
        ))}
      </ul>
      <div
        className="flex h-28 w-56 flex-col items-center justify-center gap-1 rounded bg-[#4a6a8a] p-2 text-center text-white"
        data-testid="game-themes-screen"
      >
        {picked === undefined ? (
          <span className="text-xs opacity-80">
            {props.round === null ? 'Playing a round…' : 'No theme picked in the practice round.'}
          </span>
        ) : props.title ? (
          <>
            <span className="text-xl font-bold" data-testid="game-themes-title">
              {picked}
            </span>
            <span className="text-xs">Build it before the time is up</span>
          </>
        ) : (
          <span className="self-start text-left text-xs" data-testid="game-themes-chat">
            The theme is: <b>{picked}</b>
          </span>
        )}
      </div>
    </div>
  );
}

/** **Themes**. */
export function ThemesSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio } = props.parts;
  const themes = listOf(data.themes).map(objectOf);
  const rows = themeRowsOf(data);
  const title = data.show_title !== false;
  const round = useSectionRound(studio.project, studio.element, studio.target);
  return (
    <Section
      title="Themes"
      testId="game-themes"
      why="Something to build, picked at random for each round."
      more={<TakeOut {...props} label="Take themes out of this game" />}
    >
      <ThemesView rows={rows} title={title} round={round} />
      <ol className="flex flex-col gap-2" data-testid="game-themes-list">
        {themes.map((theme, t) => (
          <li
            key={t}
            className="flex flex-wrap items-end gap-2"
            data-pointer={mechanicPointer(props, ['themes', t])}
            data-testid="game-themes-entry"
          >
            <At field={`${F}.themes[].name`}>
              <TextField
                label={`Theme ${t + 1}`}
                value={theme.name}
                testId={`game-themes-${t}-name`}
                onCommit={(value) => set(['themes', t, 'name'], value ?? '', true)}
              />
            </At>
            <At field={`${F}.themes[].weight`}>
              <NumberField
                label="How likely (weight)"
                value={typeof theme.weight === 'number' ? theme.weight : 1}
                integer
                testId={`game-themes-${t}-weight`}
                onCommit={(value) =>
                  value !== undefined &&
                  set(['themes', t, 'weight'], Math.min(100, Math.max(1, Math.trunc(value))), true)
                }
              />
            </At>
            {themes.length > 1 && (
              <RemoveButton
                label="Remove this theme"
                testId={`game-themes-${t}-remove`}
                onClick={() => set(['themes', t], undefined)}
              />
            )}
          </li>
        ))}
      </ol>
      {themes.length < MOST_THEMES && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-themes-add"
          onClick={() => set(['themes', themes.length], { name: 'Something new', weight: 1 })}
        >
          <Plus size={14} aria-hidden />
          Add a theme
        </button>
      )}
      <At field={`${F}.show_title`} pointer={mechanicPointer(props, ['show_title'])}>
        <CheckField
          label="Show the theme as a title on everyone’s screen"
          checked={title}
          testId="game-themes-show-title"
          onChange={(checked) => set(['show_title'], checked)}
        />
      </At>
    </Section>
  );
}
