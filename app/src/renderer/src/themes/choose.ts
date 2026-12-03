/**
 * Choosing a look and the offered themes (B848): the half of Settings > Looks the first paint does
 * not need, loaded with Settings (`LooksSection.tsx`) or the plugins (`connect.ts`). The state and
 * applying it are in `apply.ts`.
 *
 * @packageDocumentation
 */

import {
  chosenTheme,
  isLookChoice,
  LOOKS_STORAGE_KEY,
  type LookChoice,
  type LookScheme,
  lookChanged,
  lookScheme,
  looks,
  type RefusedThemeLine,
  type ThemeOption,
} from './apply';

/** What the Looks section draws. */
export interface LooksSnapshot {
  /** The stored choice. */
  readonly choice: LookChoice;
  /** What the window shows: the choice, or `system` while its theme is not offered. */
  readonly shown: LookChoice;
  /** The colours the window uses now. */
  readonly scheme: LookScheme;
  /** The themes of the running plugins that passed the check. */
  readonly themes: readonly ThemeOption[];
  readonly refused: readonly RefusedThemeLine[];
  /** The chosen theme's name while it is not offered (its plugin is off), else `null`. */
  readonly missing: string | null;
}

function writeStored(): void {
  try {
    const remembered = looks.remembered;
    globalThis.localStorage?.setItem(
      LOOKS_STORAGE_KEY,
      JSON.stringify(
        remembered === null || !looks.choice.startsWith('theme:')
          ? { choice: looks.choice }
          : { choice: looks.choice, theme: remembered },
      ),
    );
  } catch {
    // Storage is unavailable: the choice lasts for this run only.
  }
}

/** Remembers an offered theme's name and colours with the choice. */
function remember(theme: ThemeOption | undefined): void {
  looks.remembered =
    theme === undefined ? null : { name: theme.name, light: theme.light, dark: theme.dark };
}

/** Applies and stores a choice at once (the Looks section's radio buttons). */
export function chooseLook(choice: LookChoice): void {
  if (!isLookChoice(choice)) return;
  looks.choice = choice;
  remember(looks.themes.find((theme) => `theme:${theme.id}` === choice));
  writeStored();
  lookChanged();
}

/**
 * The running plugins' themes after the host's check (`connect.ts`): called whenever a plugin
 * starts, stops or is removed, and with none in safe mode. A chosen theme that is not offered
 * gives way to the built-in look; the choice and its remembered colours are kept.
 */
export function setOfferedThemes(
  themes: readonly ThemeOption[],
  refused: readonly RefusedThemeLine[],
): void {
  looks.answered = true;
  looks.themes = themes;
  looks.refused = refused;
  const offered = themes.find((theme) => `theme:${theme.id}` === looks.choice);
  if (offered !== undefined) {
    remember(offered);
    writeStored();
  }
  lookChanged();
}

let snapshot: LooksSnapshot | null = null;
let snapshotVersion = -1;

/** What the Looks section draws; the same object until something changes. */
export function looksSnapshot(): LooksSnapshot {
  if (snapshot !== null && snapshotVersion === looks.version) return snapshot;
  const missing =
    looks.choice.startsWith('theme:') && chosenTheme() === null
      ? (looks.remembered?.name ?? looks.choice.slice(6))
      : null;
  snapshotVersion = looks.version;
  snapshot = Object.freeze({
    choice: looks.choice,
    shown: missing === null ? looks.choice : 'system',
    scheme: lookScheme(),
    themes: looks.themes,
    refused: looks.refused,
    missing,
  });
  return snapshot;
}
