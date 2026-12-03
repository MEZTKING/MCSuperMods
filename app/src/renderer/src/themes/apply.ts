/**
 * Settings > Looks (ADR 0137 D2 `themes`, B848): **Follow my computer**, Light, Dark or a theme a
 * plugin brings, applied to the whole window at once.
 *
 * The built-in look lives in `styles.css`: each token holds its light and dark value
 * (`light-dark()`), picked by the root's `color-scheme` (the computer's colours until this module
 * runs). This module only sets `data-scheme` on the root element, which sets `color-scheme`, and,
 * for a plugin's theme, the eight colour tokens as inline custom properties, which win.
 *
 * A theme is offered only while its plugin runs and the host's check passed (`connect.ts`, after
 * the first paint): with its plugin off, removed, or in safe mode, the window shows the built-in
 * look, following the computer, and the choice is kept for when the plugin is back. Its colours
 * are remembered with the choice, so a window that starts with a theme does not flash the
 * built-in look while the plugins load.
 *
 * Only what the first paint needs is here (reading the choice, applying it, following the
 * computer); choosing, the offered themes and the Looks section's snapshot are in `choose.ts`,
 * loaded with Settings or the plugins.
 *
 * @packageDocumentation
 */

import type { ThemeColours } from '@msm/plugin-api';

/** Light or dark colours. */
export type LookScheme = 'light' | 'dark';

/** What the user chose: the built-in look's three ways, or `theme:<theme id>`. */
export type LookChoice = 'system' | 'light' | 'dark' | `theme:${string}`;

/** A plugin's theme that passed the host's check. */
export interface ThemeOption {
  id: string;
  name: string;
  pluginId: string;
  pluginName: string;
  light: ThemeColours;
  dark: ThemeColours;
}

/** A theme the host refused (`contrast.ts`), shown in the Looks section with its reason. */
export interface RefusedThemeLine {
  pluginId: string;
  pluginName: string;
  name: string;
  reason: string;
}

/** A theme's name and colours, as remembered with the choice. */
export interface RememberedTheme {
  name: string;
  light: ThemeColours;
  dark: ThemeColours;
}

/** The looks' state, shared with `choose.ts`. */
export interface LooksState {
  choice: LookChoice;
  /** The chosen theme as remembered, used until the plugins have answered. */
  remembered: RememberedTheme | null;
  /** `false` until the plugins have answered (`setOfferedThemes`). */
  answered: boolean;
  themes: readonly ThemeOption[];
  refused: readonly RefusedThemeLine[];
  /** Counts the changes (the Looks section's snapshot follows it). */
  version: number;
}

/** The key of the stored choice in the renderer's local storage. */
export const LOOKS_STORAGE_KEY = 'msm.looks.v1';

/** The eight tokens, as `styles.css` names them (`--color-<token>`). */
const TOKENS = ['bg', 'panel', 'border', 'text', 'muted', 'accent', 'error', 'warning'] as const;

/** The state; changed only here and in `choose.ts`, followed by {@link lookChanged}. */
export const looks: LooksState = {
  choice: 'system',
  remembered: null,
  answered: false,
  themes: [],
  refused: [],
  version: 0,
};
const listeners = new Set<() => void>();
let media: MediaQueryList | null = null;

/** `true` for a choice this version understands. */
export const isLookChoice = (value: unknown): value is LookChoice =>
  value === 'system' ||
  value === 'light' ||
  value === 'dark' ||
  (typeof value === 'string' && /^theme:./.test(value));

const isColours = (value: unknown): value is ThemeColours =>
  typeof value === 'object' &&
  value !== null &&
  TOKENS.every((token) =>
    /^#[0-9a-f]{6}$/i.test(String((value as Record<string, unknown>)[token])),
  );

/** The chosen theme, while it is offered (or, before the plugins answer, as remembered). */
export function chosenTheme(): RememberedTheme | null {
  const id = /^theme:(.+)$/.exec(looks.choice)?.[1];
  if (id === undefined) return null;
  return (
    looks.themes.find((theme) => theme.id === id) ?? (looks.answered ? null : looks.remembered)
  );
}

/** The colours the window uses now. */
export function lookScheme(): LookScheme {
  if (looks.choice === 'light' || looks.choice === 'dark') return looks.choice;
  return media?.matches === true ? 'dark' : 'light';
}

/** `true` when the window uses dark colours (Monaco's editors follow it). */
export function isDarkLook(): boolean {
  return lookScheme() === 'dark';
}

/** Applies the state to the root element and tells the listeners. */
export function lookChanged(): void {
  looks.version += 1;
  const root = globalThis.document?.documentElement;
  if (root !== undefined) {
    const scheme = lookScheme();
    const theme = chosenTheme();
    root.setAttribute('data-scheme', scheme);
    for (const token of TOKENS) {
      if (theme === null) root.style.removeProperty(`--color-${token}`);
      else root.style.setProperty(`--color-${token}`, theme[scheme][token]);
    }
    if (theme === null) root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', looks.choice.slice(6));
  }
  for (const listener of [...listeners]) listener();
}

/**
 * Reads the stored choice and applies it, then follows the computer's colours. Called once by
 * `main.tsx` before the first render; calling it again reads the storage again (tests).
 */
export function startLooks(): void {
  Object.assign(looks, {
    choice: 'system',
    remembered: null,
    answered: false,
    themes: [],
    refused: [],
  });
  try {
    const stored = JSON.parse(globalThis.localStorage?.getItem(LOOKS_STORAGE_KEY) ?? '{}') as {
      choice?: unknown;
      theme?: { name?: unknown; light?: unknown; dark?: unknown };
    };
    if (isLookChoice(stored.choice)) {
      looks.choice = stored.choice;
      const theme = stored.theme;
      if (
        typeof theme?.name === 'string' &&
        isColours(theme.light) &&
        isColours(theme.dark) &&
        stored.choice.startsWith('theme:')
      ) {
        looks.remembered = { name: theme.name, light: theme.light, dark: theme.dark };
      }
    }
  } catch {
    // Unreadable: the built-in look, following the computer.
  }
  if (media === null && typeof globalThis.matchMedia === 'function') {
    media = globalThis.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener?.('change', () => {
      if (looks.choice !== 'light' && looks.choice !== 'dark') lookChanged();
    });
  }
  lookChanged();
}

/** Calls `listener` whenever the look changes; returns the undo. */
export function subscribeLooks(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
