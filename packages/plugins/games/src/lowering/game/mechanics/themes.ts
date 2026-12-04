/**
 * The mechanic `themes` of `msm:game` (ADR 0132 D2; B748, the B740 spike's K25): a theme picked
 * at random for each round, the weights as score ranges (`random value 1..<sum of weights>`), and
 * shown to everyone in the round.
 *
 * Under `<ns>:msm_games/game/<path>/themes/`:
 *
 * - `pick` (hook `started`): the roll on `#<path>.theme_roll`, then the theme whose range holds it;
 * - `<i>` (one a theme): the theme's number on `#<path>.theme` (1 to the number of themes, for the
 *   Studio's live view and the voting's words), its words in the chat and, with `show_title`, as
 *   a title and subtitle.
 *
 * The spike wrote the title by a macro from a list in storage; here each theme has its own short
 * function with the title written out (B748: every line then passes the offline checker as it is,
 * and a theme costs one function, not a storage read).
 */
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { isRecord, num } from '../../shared-functions';
import type { MechanicLowering } from './index';
import { addGameIds, IdList, type MechanicIds, mechanicBuild, namesOf } from './kill-pair';

/**
 * Whether the Game Studio offers `themes` and its lowering is real (B748).
 */
export const THEMES_LISTED = true;

/** One theme read. */
export interface ThemeSettings {
  readonly name: string;
  readonly weight: number;
}

/** Reads a `themes` mechanic's themes: named ones, weights 1 to 100, at most 64. */
export function readThemes(mechanic: JsonObject): ThemeSettings[] {
  const list: Json[] = Array.isArray(mechanic.themes) ? mechanic.themes : [];
  return list
    .filter(isRecord)
    .filter((one) => typeof one.name === 'string' && one.name.trim() !== '')
    .map((one) => ({
      name: String(one.name).trim(),
      weight: Math.min(100, Math.max(1, Math.trunc(num(one.weight, 1)))),
    }))
    .slice(0, 64);
}

/** Each theme's range of the roll, in order: `[low, high]`, the weights side by side from 1. */
export function themeRanges(themes: readonly ThemeSettings[]): [number, number][] {
  let next = 1;
  return themes.map((theme) => {
    const range: [number, number] = [next, next + theme.weight - 1];
    next += theme.weight;
    return range;
  });
}

/** The holder of the theme picked this round (1 to the number of themes; 0 before a pick). */
export const THEME_HOLDER = 'theme';

/** How likely each theme is, in whole percent (for the Studio). */
export function themeChances(themes: readonly ThemeSettings[]): number[] {
  const total = themes.reduce((sum, theme) => sum + theme.weight, 0);
  return themes.map((theme) => (total === 0 ? 0 : Math.round((theme.weight / total) * 100)));
}

/** Lowers the `themes` mechanic; nothing when it has no theme. */
export const lowerThemes: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { names, form } = build;
  const themes = readThemes(mechanic);
  if (themes.length === 0) return [];
  const showTitle = mechanic.show_title !== false;
  const ranges = themeRanges(themes);
  const total = ranges[ranges.length - 1]?.[1] ?? 1;
  const players = `@a[tag=${names.tag('in')}]`;
  const fn = (name: string): string => `themes/${name}`;

  const pick = [
    build.setHolder(THEME_HOLDER, 0),
    form('store_result_score_run', {
      holder: names.holder('theme_roll'),
      objective: names.objective,
      command: form('random_value', { min: 1, max: total }),
    }),
    ...ranges.map(([low, high], i) =>
      build.ifHolder(
        'theme_roll',
        low === high ? String(low) : `${low}..${high}`,
        build.run(fn(String(i))),
      ),
    ),
  ];
  const files: OutputFile[] = [build.file(fn('pick'), pick), build.onHook('started', fn('pick'))];
  themes.forEach((theme, i) => {
    const lines = [
      build.setHolder(THEME_HOLDER, i + 1),
      build.tell('@a', [{ text: 'The theme is: ' }, { text: theme.name, bold: true }]),
    ];
    if (showTitle) {
      lines.push(
        form('title_subtitle', {
          players,
          text: JSON.stringify({ text: 'Build it before the time is up' }),
        }),
        form('title_title', { players, text: JSON.stringify({ text: theme.name }) }),
      );
    }
    files.push(build.file(fn(String(i)), lines));
  });
  return files;
};

/** The ids the `themes` mechanic of a game writes. */
export const themesGeneratedIds: MechanicIds = (mechanic, element) => {
  const themes = readThemes(mechanic);
  if (themes.length === 0) return {};
  return addGameIds(
    new IdList(),
    namesOf(element),
    ['pick', ...themes.map((_theme, i) => String(i))].map((name) => `themes/${name}`),
    ['started'],
  ).done();
};
