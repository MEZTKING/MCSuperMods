/**
 * Renderer keyboard shortcuts. The application menu registers accelerators for some of the
 * same keys, so a command that arrives from both paths for one key press is run once: the
 * second arrival within {@link DEDUPE_WINDOW_MS} is dropped.
 *
 * @packageDocumentation
 */

/** A command a shortcut can trigger. */
export type ShortcutCommand =
  | 'save'
  | 'undo'
  | 'redo'
  | 'newElement'
  | 'renameElement'
  | 'commandPalette'
  | 'search'
  | 'toggleAiHelper'
  | 'play'
  | 'reloadGame'
  | 'tryIt';

/** How long a command from one path suppresses the same command from the other path. */
export const DEDUPE_WINDOW_MS = 300;

/** Minimal keyboard event shape, so tests can pass plain objects. */
export interface ShortcutKeyEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
  /** The key's place on the keyboard (`KeyH`), when known. */
  code?: string;
}

/**
 * Maps a key press to a command: Ctrl/Cmd+S save, Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z and
 * Ctrl+Y redo, Ctrl/Cmd+N new element, Ctrl/Cmd+Shift+P command palette, Ctrl/Cmd+Shift+A
 * the AI helper, F2 rename element, F5 Play and Ctrl/Cmd+R Reload in game (ADR 0084 D1, D6),
 * F6 Try it (ADR 0085 D13), Ctrl/Cmd+K search everything (ADR 0124 D10, SQ9: Monaco keeps its
 * own Ctrl+K chords, since it stops the key before this listener sees it).
 * Ctrl/Cmd+Shift+R is left to the window reload. Events another handler already consumed (Monaco's own undo, for example) are
 * ignored.
 */
export function shortcutFor(event: ShortcutKeyEvent): ShortcutCommand | null {
  if (event.defaultPrevented || event.altKey) return null;
  if (event.key === 'F2' && !(event.ctrlKey || event.metaKey || event.shiftKey)) {
    return 'renameElement';
  }
  if (event.key === 'F5' && !(event.ctrlKey || event.metaKey || event.shiftKey)) return 'play';
  if (event.key === 'F6' && !(event.ctrlKey || event.metaKey || event.shiftKey)) return 'tryIt';
  if (!(event.ctrlKey || event.metaKey)) return null;
  const key = event.key.toLowerCase();
  if (key === 'p' && event.shiftKey) return 'commandPalette';
  if (key === 'a' && event.shiftKey) return 'toggleAiHelper';
  if (key === 'k' && !event.shiftKey) return 'search';
  if (key === 's' && !event.shiftKey) return 'save';
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
  if (key === 'y' && event.ctrlKey && !event.shiftKey) return 'redo';
  if (key === 'n' && !event.shiftKey) return 'newElement';
  if (key === 'r' && !event.shiftKey) return 'reloadGame';
  return null;
}

// Keys as names, for plugin shortcuts (ADR 0137 D2 `shortcuts`, B846) --------------------------

/** The named keys a shortcut may end in, besides `A` to `Z`, `0` to `9` and `F1` to `F12`. */
const NAMED_KEYS: Readonly<Record<string, string>> = Object.freeze({
  enter: 'Enter',
  space: 'Space',
  tab: 'Tab',
  escape: 'Escape',
  esc: 'Escape',
  backspace: 'Backspace',
  delete: 'Delete',
  insert: 'Insert',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  plus: 'Plus',
  minus: 'Minus',
  comma: 'Comma',
  period: 'Period',
  slash: 'Slash',
});

/** The one key of a shortcut, written the one way, or `null` when it is not a key. */
function keyName(key: string): string | null {
  if (/^[a-z0-9]$/i.test(key)) return key.toUpperCase();
  if (/^f([1-9]|1[0-2])$/i.test(key)) return key.toUpperCase();
  return NAMED_KEYS[key.toLowerCase()] ?? null;
}

/**
 * Keys such as `mod+shift+h` written the one way (`Mod+Shift+H`: `Mod`, `Alt`, `Shift`, then
 * the key), or `null` when they are not keys. `Ctrl`, `Cmd`, `Control`, `Meta` and `Command`
 * all count as `Mod`.
 */
export function normaliseKeys(keys: string): string | null {
  const parts = keys
    .split('+')
    .map((part) => part.trim())
    .filter((part) => part !== '');
  // `Mod++` would split into nothing for its key: name it `Plus`.
  if (keys.trim().endsWith('++')) parts.push('Plus');
  const key = parts.pop();
  if (key === undefined) return null;
  const name = keyName(key);
  if (name === null) return null;
  let mod = false;
  let alt = false;
  let shift = false;
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (['mod', 'ctrl', 'control', 'cmd', 'command', 'meta'].includes(lower)) mod = true;
    else if (lower === 'alt' || lower === 'option') alt = true;
    else if (lower === 'shift') shift = true;
    else return null;
  }
  return [mod ? 'Mod' : '', alt ? 'Alt' : '', shift ? 'Shift' : '', name]
    .filter((part) => part !== '')
    .join('+');
}

/** A key press as {@link normaliseKeys} writes keys, or `null` for a modifier alone. */
export function keysOfEvent(event: ShortcutKeyEvent): string | null {
  // Letters and digits by their place on the keyboard, so Shift+1 is `Shift+1`, not `!`.
  const code = event.code ?? '';
  const fromCode = /^Key([A-Z])$/.exec(code)?.[1] ?? /^Digit([0-9])$/.exec(code)?.[1];
  const key = fromCode ?? (event.key === ' ' ? 'Space' : event.key === '+' ? 'Plus' : event.key);
  const name = keyName(key);
  if (name === null) return null;
  return [
    event.ctrlKey || event.metaKey ? 'Mod' : '',
    event.altKey ? 'Alt' : '',
    event.shiftKey ? 'Shift' : '',
    name,
  ]
    .filter((part) => part !== '')
    .join('+');
}

/**
 * The app's own keys (the {@link shortcutFor} table and the menu's accelerators), with what
 * each does: a plugin's shortcut never takes one.
 */
export const APP_SHORTCUT_KEYS: Readonly<Record<string, string>> = Object.freeze({
  'Mod+S': 'Save',
  'Mod+Z': 'Undo',
  'Mod+Shift+Z': 'Redo',
  'Mod+Y': 'Redo',
  'Mod+N': 'Add from the full list',
  'Mod+Shift+N': 'New mod',
  'Mod+O': 'Open a mod',
  'Mod+Shift+P': 'the command palette',
  'Mod+Shift+A': 'the AI helper',
  'Mod+K': 'Search',
  'Mod+R': 'Reload in the game',
  F2: 'Rename',
  F5: 'Play',
  F6: 'Try it',
});

/**
 * Keys no plugin may take whatever the app does with them (ADR 0137 D8): editing text, the
 * window, zoom, the developer tools and moving around the screen.
 */
export const RESERVED_SHORTCUT_KEYS: Readonly<Record<string, string>> = Object.freeze({
  'Mod+A': 'select all',
  'Mod+C': 'copy',
  'Mod+X': 'cut',
  'Mod+V': 'paste',
  'Mod+Shift+V': 'paste',
  'Mod+F': 'find',
  'Mod+H': 'replace',
  'Mod+W': 'closing the window',
  'Mod+Q': 'quitting',
  'Mod+Shift+R': 'reloading the window',
  'Mod+Shift+I': 'the developer tools',
  'Mod+Plus': 'zoom',
  'Mod+Minus': 'zoom',
  'Mod+0': 'zoom',
  'Mod+Tab': 'moving between windows',
  'Alt+F4': 'closing the window',
  F1: 'help',
  F11: 'full screen',
  F12: 'the developer tools',
  Tab: 'moving between controls',
  'Shift+Tab': 'moving between controls',
  Enter: 'choosing',
  Space: 'choosing',
  Escape: 'closing',
});

/**
 * Why `keys` (as {@link normaliseKeys} writes them) cannot be a plugin's shortcut, in plain
 * words, or `null` when it can. Keys without `Mod` or `Alt` are refused, but for F1 to F12, so
 * typing is never taken.
 */
export function shortcutRefusal(keys: string): string | null {
  const own = APP_SHORTCUT_KEYS[keys];
  if (own !== undefined) return `the app uses it for ${own}`;
  const reserved = RESERVED_SHORTCUT_KEYS[keys];
  if (reserved !== undefined) return `it is kept for ${reserved}`;
  if (!/^(Mod|Alt)\+/.test(keys) && !/^(Shift\+)?F([1-9]|1[0-2])$/.test(keys)) {
    return 'it would take a key used for typing';
  }
  return null;
}

/** Keys as shown on screen: `Mod` becomes `Ctrl` or `Cmd`. */
export function keysLabel(keys: string, modKey: string): string {
  return keys.replace(/^Mod(?=\+)/, modKey);
}

/** Where a command came from. */
export type CommandSource = 'keyboard' | 'menu';

/**
 * Pairs a key press with its menu echo. A command is dropped only when the previous run
 * command was the same one, from the other source, within the window, and not already
 * paired; so repeated key presses on one path always run.
 */
export function createCommandDeduper(now: () => number = () => performance.now()) {
  let pending: { command: string; source: CommandSource; time: number } | null = null;
  return {
    /** Returns `true` when `command` should run, and records it. */
    shouldRun(command: string, source: CommandSource): boolean {
      const time = now();
      if (
        pending !== null &&
        pending.command === command &&
        pending.source !== source &&
        time - pending.time <= DEDUPE_WINDOW_MS
      ) {
        pending = null;
        return false;
      }
      pending = { command, source, time };
      return true;
    },
  };
}
