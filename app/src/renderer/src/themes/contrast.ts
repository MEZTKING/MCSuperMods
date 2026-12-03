/**
 * The host's check of a plugin's theme (ADR 0137 D2 `themes`, B848): every colour is a `#rrggbb`
 * value, and the theme stays readable in both light and dark colours: text on the background and
 * on a panel at least 4.5 to 1, the accent and errors on a panel at least 3 to 1 (WCAG 2's
 * contrast ratio). A theme that fails is refused whole, with the pair that failed in plain words.
 *
 * Loaded after the first paint, with the plugins (`connectLooks` in `apply.ts`'s caller).
 *
 * @packageDocumentation
 */

import { THEME_TOKEN_NAMES, type ThemeColours, type ThemeTokenName } from '@msm/plugin-api';
import type { LookScheme, ThemeOption } from './apply';

/** One pair the host checks: `fore` on `back`, at least `min` to 1. */
export interface ContrastPair {
  fore: ThemeTokenName;
  back: ThemeTokenName;
  min: number;
}

/** The pairs every theme must pass, in light and in dark colours. */
export const CONTRAST_PAIRS: readonly ContrastPair[] = Object.freeze([
  { fore: 'text', back: 'bg', min: 4.5 },
  { fore: 'text', back: 'panel', min: 4.5 },
  { fore: 'accent', back: 'panel', min: 3 },
  { fore: 'error', back: 'panel', min: 3 },
]);

/** The words for a token in a refusal. */
const TOKEN_WORDS: Record<ThemeTokenName, string> = {
  bg: 'the background',
  panel: 'a panel',
  border: 'borders',
  text: 'text',
  muted: 'quiet text',
  accent: 'the accent colour',
  error: 'error text',
  warning: 'warnings',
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
  for (const pair of CONTRAST_PAIRS) {
    const ratio = contrastRatio(colours[pair.fore] as string, colours[pair.back] as string);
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
