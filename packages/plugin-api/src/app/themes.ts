/**
 * Themes (ADR 0137 D2 `themes`, Tier 1): values for the app's colour tokens, light and dark,
 * chosen in Settings > Looks. The host checks contrast (text on background and on panel at
 * least 4.5 to 1, accent and error on panel at least 3 to 1) and refuses a theme that fails.
 * Since 1.31.0.
 *
 * A theme reaches the colour tokens only (spike B840 T1): Try it, live views, the Showcase and
 * Surprise me keep their own game colours on purpose.
 *
 * @packageDocumentation
 */

/**
 * The name of one of the app's colour tokens.
 *
 * @experimental
 */
export type ThemeTokenName =
  | 'bg'
  | 'panel'
  | 'border'
  | 'text'
  | 'muted'
  | 'accent'
  | 'error'
  | 'warning';

/**
 * Every {@link ThemeTokenName}. A token added later comes with a default, so older themes stay
 * whole.
 *
 * @experimental
 */
export const THEME_TOKEN_NAMES: readonly ThemeTokenName[] = Object.freeze([
  'bg',
  'panel',
  'border',
  'text',
  'muted',
  'accent',
  'error',
  'warning',
] as const);

/**
 * A value for every token, as `#rrggbb`.
 *
 * @experimental
 */
export type ThemeColours = Readonly<Record<ThemeTokenName, string>>;

/**
 * A theme.
 *
 * @example
 * ```ts
 * const theme: ThemeContribution = { id: 'sample.greetings.sunset', name: 'Sunset', light, dark };
 * ```
 *
 * @experimental
 */
export interface ThemeContribution {
  /** Unique in the plugin, starting with the plugin's namespace. */
  id: string;
  /** The theme's name, in plain words. */
  name: string;
  /** The colours when the computer uses light colours. */
  light: ThemeColours;
  /** The colours when the computer uses dark colours. */
  dark: ThemeColours;
}
