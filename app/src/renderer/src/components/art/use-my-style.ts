/**
 * My style in the renderer (ADR 0140 D4): one store per window over main's `artStyle:*`, and
 * the hook the Draw dialog and Settings > Pictures > **My style** use.
 *
 * - The style comes from main (`<msmHome>/art/my-style.json`) and is checked again here with
 *   the library's `parseArtStyle`; with no file it is the empty style.
 * - {@link MyStyleStore.update} changes the style through the library's pure functions
 *   (`addPick`, `removePick`, `keepPalette`, `pinLook`, `unpinLook`): the change shows at once
 *   and main stores it; when main refuses, the stored style comes back and the problem is shown.
 *   Changes are written one after another in the order made.
 * - **On or off** is a convenience of this computer (`localStorage`, key
 *   {@link MY_STYLE_USE_KEY}): `auto` (the default) is on once there are
 *   {@link MY_STYLE_AUTO_PICKS} picks, `on` and `off` are the user's choice. It is not part of
 *   the style file.
 * - **Save my style as a file…** writes the stored text, byte for byte, through the save
 *   dialog; **Use a style file…** reads a picked `.msmstyle.json` and gives it to main, which
 *   checks it and stores it in MSM's own layout.
 *
 * This module imports the library's taste functions; it is reached only from lazy chunks (the
 * Draw dialog and the My style section), never from first paint.
 *
 * @packageDocumentation
 */

import { minecraftArt } from '@msm/plugin-library';
import { useSyncExternalStore } from 'react';
import type { ArtStylePlatform, PickedFile } from '../../../../shared/platform';

type ArtStyle = minecraftArt.ArtStyle;
const { ART_STYLE_FILE_EXTENSION, emptyArtStyle, parseArtStyle, pickCount, serialiseArtStyle } =
  minecraftArt;

/** The `localStorage` key of the on or off choice. */
export const MY_STYLE_USE_KEY = 'msm.my-style.v1';

/** With the choice left at `auto`, My style is on from this many picks (ADR 0140 D4). */
export const MY_STYLE_AUTO_PICKS = 3;

/** The on or off choice: `auto` is on once there are {@link MY_STYLE_AUTO_PICKS} picks. */
export type MyStyleUse = 'auto' | 'on' | 'off';

/** The file name **Save my style as a file…** offers. */
export const MY_STYLE_FILE_NAME = `my-style${ART_STYLE_FILE_EXTENSION}`;

/** The save and pick dialogs the store uses (`window.msm.dialogs`). */
export interface MyStyleDialogs {
  pickFiles(opts: {
    title: string;
    filters?: { name: string; extensions: string[] }[] | undefined;
  }): Promise<PickedFile[]>;
  saveFile(opts: {
    title: string;
    defaultName: string;
    filters?: { name: string; extensions: string[] }[] | undefined;
    data: Uint8Array;
  }): Promise<string | null>;
}

/** What the store needs: main's style service and the dialogs. */
export interface MyStyleDeps {
  readonly platform: ArtStylePlatform;
  readonly dialogs?: MyStyleDialogs | undefined;
  /** Where the on or off choice is kept; defaults to `globalThis.localStorage`. */
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'> | undefined;
}

/** A snapshot of My style. */
export interface MyStyleState {
  /** `loading` until main has answered the first read. */
  readonly status: 'loading' | 'ready';
  /** The style (the empty style when there is none). */
  readonly style: ArtStyle;
  /** The stored file's text, exactly as main keeps it, or `null` when there is none. */
  readonly text: string | null;
  /** How many picks the style has learned from (`pickCount`). */
  readonly picks: number;
  /** The on or off choice. */
  readonly use: MyStyleUse;
  /** Whether the Draw dialog leans its variants towards the style. */
  readonly active: boolean;
  /** Main's notice about a style file it could not use, in plain sentences, or `null`. */
  readonly notice: string | null;
  /** The last problem of this window (a refused write or style file), or `null`. */
  readonly problem: string | null;
}

/** What using a style file gave. */
export type UseStyleFileResult =
  | { readonly ok: true; readonly picks: number }
  | { readonly ok: false; readonly problems: readonly string[] }
  | null;

/** My style's store: a snapshot, its changes and the actions of Settings and the dialog. */
export interface MyStyleStore {
  getState(): MyStyleState;
  subscribe(listener: () => void): () => void;
  /** Reads the style from main again (the store reads once by itself when first used). */
  reload(): Promise<void>;
  /**
   * Changes the style with a pure function of the library (`addPick` and the others). The new
   * style shows at once; resolves `true` once main has stored it, `false` when it refused.
   */
  update(change: (style: ArtStyle) => ArtStyle): Promise<boolean>;
  /** Sets on (`true`) or off (`false`). */
  setActive(on: boolean): void;
  /** **Forget my style**: main removes the file and the choice goes back to `auto`. */
  forget(): Promise<void>;
  /** **Save my style as a file…**: the saved path, or `null` when cancelled or empty. */
  saveAsFile(): Promise<string | null>;
  /** **Use a style file…**: `null` when cancelled. */
  useFile(): Promise<UseStyleFileResult>;
}

const STYLE_FILTERS = [{ name: 'MSM style', extensions: ['json'] }];

function readUse(storage: MyStyleDeps['storage']): MyStyleUse {
  try {
    const text = storage?.getItem(MY_STYLE_USE_KEY);
    if (text === null || text === undefined) return 'auto';
    const use = (JSON.parse(text) as { use?: unknown }).use;
    return use === 'on' || use === 'off' ? use : 'auto';
  } catch {
    return 'auto';
  }
}

function writeUse(storage: MyStyleDeps['storage'], use: MyStyleUse): void {
  try {
    storage?.setItem(MY_STYLE_USE_KEY, JSON.stringify({ use }));
  } catch {
    // Private storage may refuse; the choice then lasts for this window only.
  }
}

/** Whether My style is on for a choice and a number of picks. */
export function isMyStyleActive(use: MyStyleUse, picks: number): boolean {
  return use === 'on' || (use === 'auto' && picks >= MY_STYLE_AUTO_PICKS);
}

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** A store over main's style service (one per window; tests make their own). */
export function createMyStyleStore(deps: MyStyleDeps): MyStyleStore {
  const storage =
    deps.storage ??
    (() => {
      try {
        return globalThis.localStorage;
      } catch {
        return undefined;
      }
    })();
  const listeners = new Set<() => void>();
  const empty = emptyArtStyle();
  const initialUse = readUse(storage);
  let state: MyStyleState = {
    status: 'loading',
    style: empty,
    text: null,
    picks: 0,
    use: initialUse,
    active: isMyStyleActive(initialUse, 0),
    notice: null,
    problem: null,
  };
  let loading: Promise<void> | null = null;
  /** The writes in the order made. */
  let queue: Promise<unknown> = Promise.resolve();

  /** The style and text main last stored or read. */
  let stored: Pick<MyStyleState, 'style' | 'text'> = { style: empty, text: null };
  /** Writes made and not yet answered. */
  let pending = 0;

  function set(patch: Partial<MyStyleState>): void {
    const next = { ...state, ...patch };
    const picks = patch.style === undefined ? next.picks : pickCount(next.style);
    state = { ...next, picks, active: isMyStyleActive(next.use, picks) };
    for (const listener of listeners) listener();
  }

  /** The style and text main stored, as a state patch. */
  function fromText(text: string | null): Pick<MyStyleState, 'style' | 'text'> | string {
    if (text === null) return { style: empty, text: null };
    const parsed = parseArtStyle(text);
    return parsed.ok ? { style: parsed.style, text } : parsed.problems.join('\n');
  }

  async function reload(): Promise<void> {
    try {
      const file = await deps.platform.read();
      const read = fromText(file.text);
      if (typeof read === 'string') {
        set({ status: 'ready', style: empty, text: null, notice: file.notice, problem: read });
      } else {
        stored = read;
        set({ status: 'ready', ...read, notice: file.notice });
      }
    } catch (error) {
      set({ status: 'ready', problem: `Your style could not be read: ${message(error)}` });
    }
  }

  function ensureLoaded(): void {
    if (loading === null) loading = reload();
  }

  async function store(text: string): Promise<boolean> {
    const result = await deps.platform.write(text);
    if (!result.ok) {
      set({ problem: result.problems.join('\n') });
      return false;
    }
    const read = fromText(result.text);
    if (typeof read === 'string') {
      set({ problem: read });
      return false;
    }
    stored = read;
    // A later change already shown stays shown while its own write waits.
    set(
      pending > 1
        ? { text: read.text, notice: null, problem: null }
        : { ...read, notice: null, problem: null },
    );
    return true;
  }

  /** Writes `next` after the writes before it; on a refusal the stored style comes back. */
  function enqueueWrite(next: ArtStyle): Promise<boolean> {
    pending += 1;
    const run = async (): Promise<boolean> => {
      try {
        const ok = await store(serialiseArtStyle(next));
        if (!ok) set({ ...stored });
        return ok;
      } catch (error) {
        set({ ...stored, problem: `Your style could not be saved: ${message(error)}` });
        return false;
      } finally {
        pending -= 1;
      }
    };
    const done = queue.then(run, run);
    queue = done;
    return done;
  }

  function update(change: (style: ArtStyle) => ArtStyle): Promise<boolean> {
    ensureLoaded();
    const apply = (): Promise<boolean> => {
      const before = state.style;
      const next = change(before);
      if (next === before) return Promise.resolve(true);
      // The change shows at once; main stores it in the order made.
      set({ style: next });
      return enqueueWrite(next);
    };
    if (state.status === 'ready') return apply();
    return (loading ?? Promise.resolve()).then(apply);
  }

  function setActive(on: boolean): void {
    const use: MyStyleUse = on ? 'on' : 'off';
    writeUse(storage, use);
    set({ use });
  }

  async function forget(): Promise<void> {
    const run = async (): Promise<void> => {
      await deps.platform.forget();
      writeUse(storage, 'auto');
      stored = { style: empty, text: null };
      set({ status: 'ready', style: empty, text: null, use: 'auto', notice: null, problem: null });
    };
    const done = queue.then(run, run);
    queue = done.catch(() => {});
    return done;
  }

  async function saveAsFile(): Promise<string | null> {
    ensureLoaded();
    await loading;
    await queue.catch(() => {});
    if (state.text === null || deps.dialogs === undefined) return null;
    return deps.dialogs.saveFile({
      title: 'Save my style as a file',
      defaultName: MY_STYLE_FILE_NAME,
      filters: STYLE_FILTERS,
      data: new TextEncoder().encode(state.text),
    });
  }

  async function useFile(): Promise<UseStyleFileResult> {
    if (deps.dialogs === undefined) return null;
    const [picked] = await deps.dialogs.pickFiles({
      title: 'Use a style file',
      filters: STYLE_FILTERS,
    });
    if (picked === undefined) return null;
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(picked.data);
    } catch {
      const problems = ['This file is not a style file: it is not text.'];
      set({ problem: problems.join('\n') });
      return { ok: false, problems };
    }
    // Checked here first so a refused file is explained without a round trip.
    const parsed = parseArtStyle(text);
    if (!parsed.ok) {
      set({ problem: parsed.problems.join('\n') });
      return { ok: false, problems: parsed.problems };
    }
    const run = async (): Promise<UseStyleFileResult> => {
      const result = await deps.platform.write(text);
      if (!result.ok) {
        set({ problem: result.problems.join('\n') });
        return { ok: false, problems: result.problems };
      }
      const read = fromText(result.text);
      if (typeof read === 'string') return { ok: false, problems: [read] };
      stored = read;
      set({ status: 'ready', ...read, notice: null, problem: null });
      return { ok: true, picks: pickCount(read.style) };
    };
    const done = queue.then(run, run);
    queue = done.catch(() => {});
    return done;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      ensureLoaded();
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reload: () => {
      loading = reload();
      return loading;
    },
    update,
    setActive,
    forget,
    saveAsFile,
    useFile,
  };
}

let windowStore: MyStyleStore | null = null;

/**
 * The window's store over `window.msm.artStyle` and its dialogs, or `null` without them (older
 * test doubles, the browser preview).
 */
export function windowMyStyleStore(): MyStyleStore | null {
  if (windowStore !== null) return windowStore;
  const bridge = (
    globalThis as {
      msm?: { artStyle?: ArtStylePlatform; dialogs?: MyStyleDialogs };
    }
  ).msm;
  if (bridge?.artStyle === undefined) return null;
  windowStore = createMyStyleStore({ platform: bridge.artStyle, dialogs: bridge.dialogs });
  return windowStore;
}

/** For tests: forgets the window's store. */
export function resetWindowMyStyleStore(): void {
  windowStore = null;
}

const NO_STORE_STATE: MyStyleState = Object.freeze({
  status: 'ready',
  style: emptyArtStyle(),
  text: null,
  picks: 0,
  use: 'off',
  active: false,
  notice: null,
  problem: null,
});

const noSubscribe = (): (() => void) => () => {};

/**
 * My style for a component: the snapshot (re-rendered on every change) and the store's
 * actions. Pass a store in tests; by default the window's. Without one (no bridge) the style
 * is empty and off, and `store` is `null`.
 */
export function useMyStyle(store: MyStyleStore | null = windowMyStyleStore()): {
  readonly state: MyStyleState;
  readonly store: MyStyleStore | null;
} {
  const state = useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    store?.getState ?? (() => NO_STORE_STATE),
  );
  return { state, store };
}
