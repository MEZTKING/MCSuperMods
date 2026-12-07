/**
 * The host's check of a plugin's theme (ADR 0137 D2 `themes`, B848): every colour is a `#rrggbb`
 * value, and the theme stays readable in both light and dark colours: text and quiet text on the
 * background and on a panel at least 4.5 to 1, the accent and errors on a panel at least 3 to 1,
 * and (ADR 0143 D4, B1052) the tokens `styles.css` derives from the eight: the text of an accent
 * button on the accent 4.5 to 1, a control's edge on a panel 3 to 1 and quiet text on a note 4.5
 * to 1 (WCAG 2's contrast ratio). A theme that fails is refused whole, with the pair that failed
 * in plain words.
 *
 * Loaded after the first paint, with the plugins (`connectLooks` in `apply.ts`'s caller).
 *
 * @packageDocumentation
 */

import { THEME_TOKEN_NAMES, type ThemeColours, type ThemeTokenName } from '@msm/plugin-api';
import type { LookScheme, ThemeOption } from './apply';

/** A token `styles.css` derives from the eight theme colours (ADR 0143 D4). */
export type DerivedTokenName = 'border-strong' | 'surface-raised' | 'on-accent' | 'focus' | 'note';

/** A theme colour or a derived one. */
export type ContrastToken = ThemeTokenName | DerivedTokenName;

/**
 * How `styles.css` derives each token: `share` of `from` mixed into `into` in OKLab
 * (`color-mix(in oklab, var(--color-<from>) <share>%, var(--color-<into>))`); a share of 1 is the
 * colour itself. `--color-scrim` (the background at 85 % over a picture) is not a pair and is
 * not listed. `app/test/components/themes/contrast.test.ts` holds these to the CSS.
 */
export const DERIVED_MIXES: Readonly<
  Record<DerivedTokenName, { from: ThemeTokenName; into: ThemeTokenName; share: number }>
> = Object.freeze({
  'border-strong': { from: 'text', into: 'border', share: 0.4 },
  'surface-raised': { from: 'text', into: 'panel', share: 0.06 },
  'on-accent': { from: 'panel', into: 'panel', share: 1 },
  focus: { from: 'accent', into: 'accent', share: 1 },
  note: { from: 'accent', into: 'bg', share: 0.06 },
});

/** One pair the host checks: `fore` on `back`, at least `min` to 1. */
export interface ContrastPair {
  fore: ContrastToken;
  back: ContrastToken;
  min: number;
}

/** The pairs every theme must pass, in light and in dark colours. */
export const CONTRAST_PAIRS: readonly ContrastPair[] = Object.freeze([
  { fore: 'text', back: 'bg', min: 4.5 },
  { fore: 'text', back: 'panel', min: 4.5 },
  { fore: 'accent', back: 'panel', min: 3 },
  { fore: 'error', back: 'panel', min: 3 },
  { fore: 'muted', back: 'bg', min: 4.5 },
  { fore: 'muted', back: 'panel', min: 4.5 },
  { fore: 'on-accent', back: 'accent', min: 4.5 },
  { fore: 'border-strong', back: 'panel', min: 3 },
  { fore: 'muted', back: 'note', min: 4.5 },
]);

/** The words for a token in a refusal. */
const TOKEN_WORDS: Record<ContrastToken, string> = {
  bg: 'the background',
  panel: 'a panel',
  border: 'borders',
  text: 'text',
  muted: 'quiet text',
  accent: 'the accent colour',
  error: 'error text',
  warning: 'warnings',
  'border-strong': "a control's edge",
  'surface-raised': 'a raised row',
  'on-accent': 'the text of an accent button',
  focus: 'the focus ring',
  note: 'a note',
};

const HEX = /^#[0-9a-fA-F]{6}$/;

/** The relative luminance of a `#rrggbb` colour (WCAG 2). */
export function luminance(hex: string): number {
  const channel = (offset: number): number => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** The contrast ratio of two `#rrggbb` colours, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const toLinear = (channel: number): number => {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

const fromLinear = (value: number): number => {
  const srgb = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
  return Math.min(255, Math.max(0, Math.round(srgb * 255)));
};

/** A `#rrggbb` colour in OKLab (Björn Ottosson's matrices, as CSS Color 4 uses them). */
function toOklab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((offset) =>
    toLinear(Number.parseInt(hex.slice(offset, offset + 2), 16)),
  ) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/**
 * `share` (0 to 1) of `a` mixed into `b` in OKLab, as CSS `color-mix(in oklab, a share, b)`
 * paints it: back in sRGB, each channel clipped and rounded to a whole value.
 */
export function mixOklab(a: string, b: string, share: number): string {
  const x = toOklab(a);
  const y = toOklab(b);
  const [L, A, B] = x.map((value, index) => value * share + (y[index] as number) * (1 - share)) as [
    number,
    number,
    number,
  ];
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const channels = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return `#${channels.map((value) => fromLinear(value).toString(16).padStart(2, '0')).join('')}`;
}

/** A theme colour or a derived one, from one side's eight `#rrggbb` colours. */
export function tokenColour(
  colours: Readonly<Record<ThemeTokenName, string>>,
  token: ContrastToken,
): string {
  if (token in DERIVED_MIXES) {
    const mix = DERIVED_MIXES[token as DerivedTokenName];
    if (mix.share >= 1) return colours[mix.from];
    return mixOklab(colours[mix.from], colours[mix.into], mix.share);
  }
  return colours[token as ThemeTokenName];
}

/** A ratio as people read it: one decimal, rounded down so "4.5" never hides 4.49. */
const ratioWords = (ratio: number): string => `${Math.floor(ratio * 10) / 10} to 1`;

/** Why one side of a theme cannot be used, or `null` when it is readable. */
function sideProblem(value: unknown, scheme: LookScheme): string | null {
  const words = scheme === 'light' ? 'light colours' : 'dark colours';
  if (typeof value !== 'object' || value === null) return `It has no ${words}.`;
  const colours = value as Record<string, unknown>;
  for (const token of THEME_TOKEN_NAMES) {
    const colour = colours[token];
    if (typeof colour !== 'string' || !HEX.test(colour)) {
      return `In ${words}, ${TOKEN_WORDS[token]} is not a colour like #1d1d1b.`;
    }
  }
  const side = colours as Record<ThemeTokenName, string>;
  for (const pair of CONTRAST_PAIRS) {
    const ratio = contrastRatio(tokenColour(side, pair.fore), tokenColour(side, pair.back));
    if (ratio < pair.min) {
      return (
        `In ${words}, ${TOKEN_WORDS[pair.fore]} on ${TOKEN_WORDS[pair.back]} is too hard to read ` +
        `(${ratioWords(ratio)}; it needs ${pair.min} to 1).`
      );
    }
  }
  return null;
}

/** A theme the host refused, with its reason. */
export interface RefusedTheme {
  pluginId: string;
  pluginName: string;
  /** The theme's own name, or its id when it has none. */
  name: string;
  reason: string;
}

/** The result of {@link checkTheme}. */
export type ThemeCheck = { ok: true; theme: ThemeOption } | { ok: false; refused: RefusedTheme };

/**
 * Checks one `themes` entry of a plugin, as the plugin gave it (unchecked data).
 *
 * @param data - The entry.
 * @param pluginId - The plugin that gave it; the theme's id must start with its namespace.
 * @param pluginName - The plugin's name, for the Looks section.
 */
export function checkTheme(data: unknown, pluginId: string, pluginName: string): ThemeCheck {
  const entry = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
  const id = typeof entry.id === 'string' ? entry.id : '';
  const rawName = typeof entry.name === 'string' ? entry.name.trim() : '';
  const name = rawName === '' ? id || 'A theme' : rawName;
  const refuse = (reason: string): ThemeCheck => ({
    ok: false,
    refused: { pluginId, pluginName, name, reason },
  });
  if (id === '' || !(id === pluginId || id.startsWith(`${pluginId}.`))) {
    return refuse(`Its id must start with "${pluginId}.".`);
  }
  if (rawName === '') return refuse('It has no name.');
  if (rawName.length > 60) return refuse('Its name is longer than 60 letters.');
  const light = sideProblem(entry.light, 'light');
  if (light !== null) return refuse(light);
  const dark = sideProblem(entry.dark, 'dark');
  if (dark !== null) return refuse(dark);
  const pick = (value: unknown): ThemeColours => {
    const colours = value as Record<string, string>;
    return Object.fromEntries(
      THEME_TOKEN_NAMES.map((token) => [token, (colours[token] as string).toLowerCase()]),
    ) as unknown as ThemeColours;
  };
  return {
    ok: true,
    theme: {
      id,
      name: rawName,
      pluginId,
      pluginName,
      light: pick(entry.light),
      dark: pick(entry.dark),
    },
  };
}
