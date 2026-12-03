/**
 * The Game and map Studio's state outside the view (ADR 0132), as Try it's store: whether the
 * hub is shown, for which mod, which tab is chosen and which thing each list tab last showed.
 *
 * The chosen tab is the mod's view state (B730): kept per mod, by its root folder, in the
 * renderer's local storage with the app's other view preferences (as the live world map's view
 * is), never in the project file. The last {@link MAX_HUB_PROJECTS} mods are kept; storage
 * failures are ignored (the tab then lasts for this run only).
 *
 * Imported by the app shell (B735), so it holds no Studio or tab code: the hub stays in its own
 * lazy chunk.
 *
 * @packageDocumentation
 */

import { create } from 'zustand';
import type { HubTabId } from './hub-model';

/**
 * The tab ids, as `hub-model.ts`'s `HUB_TABS` lists them (a test keeps them in step): repeated
 * here so the app's main chunk, which imports this store, takes none of the hub's words.
 */
export const HUB_TAB_IDS: readonly HubTabId[] = Object.freeze([
  'game',
  'teams',
  'timers',
  'areas',
  'command-blocks',
  'map',
  'story',
  'lobby',
  'test-share',
] satisfies HubTabId[]);

const isHubTabId = (value: unknown): value is HubTabId =>
  typeof value === 'string' && (HUB_TAB_IDS as readonly string[]).includes(value);

/** Mods whose tab is kept. */
export const MAX_HUB_PROJECTS = 50;

/** The local storage key of the tabs kept per mod. */
export const HUB_VIEW_STORAGE_KEY = 'msm.game-hub-view.v1';

/** The key of a mod with no folder yet. */
export function hubProjectKey(root: string | null, projectName: string | null): string {
  return root ?? `unsaved:${projectName ?? ''}`;
}

function readStoredTabs(): Map<string, HubTabId> {
  const out = new Map<string, HubTabId>();
  try {
    const text = globalThis.localStorage?.getItem(HUB_VIEW_STORAGE_KEY);
    if (text === null || text === undefined) return out;
    const parsed = JSON.parse(text) as unknown;
    const projects =
      typeof parsed === 'object' && parsed !== null
        ? (parsed as { projects?: unknown }).projects
        : null;
    if (!Array.isArray(projects)) return out;
    for (const entry of projects) {
      if (!Array.isArray(entry) || typeof entry[0] !== 'string') continue;
      const tab = (entry[1] as { tab?: unknown } | null)?.tab;
      if (isHubTabId(tab)) out.set(entry[0], tab);
    }
  } catch {
    // Unreadable storage: nothing kept.
  }
  return out;
}

function writeStoredTabs(tabs: ReadonlyMap<string, HubTabId>): void {
  try {
    const projects = [...tabs].slice(-MAX_HUB_PROJECTS).map(([key, tab]) => [key, { tab }]);
    globalThis.localStorage?.setItem(HUB_VIEW_STORAGE_KEY, JSON.stringify({ projects }));
  } catch {
    // Storage is unavailable: the tab lasts for this run only.
  }
}

/** The tab kept for the mod `key`, or `undefined`. */
export function storedHubTab(key: string): HubTabId | undefined {
  return readStoredTabs().get(key);
}

/** The hub store's shape. */
export interface HubState {
  /** Whether the hub is shown in the editor area. */
  open: boolean;
  /** The mod the hub is shown for (its root folder, see {@link hubProjectKey}), or `null`. */
  projectKey: string | null;
  /** The chosen tab. */
  tab: HubTabId;
  /** Whether the catalogue of game types is shown in place of the tabs (B731's screen). */
  catalogue: boolean;
  /** The item key each list tab last showed, for this mod. */
  chosen: Readonly<Partial<Record<HubTabId, string>>>;
  /**
   * Shows the hub for the mod `projectKey`: on `tab` when given (Make this opens the Game tab,
   * ADR 0132 D7), else on the tab kept for that mod, else on the Game tab.
   */
  show(projectKey: string, tab?: HubTabId): void;
  /** Hides the hub; its tab stays kept for the mod. */
  hide(): void;
  /** Shows or hides the hub without changing the mod (B721's form, kept for its callers). */
  setOpen(open: boolean): void;
  /** Chooses a tab, kept for the mod. */
  setTab(tab: HubTabId): void;
  /** Shows or hides the catalogue. */
  setCatalogue(catalogue: boolean): void;
  /** Remembers the item a list tab shows. */
  choose(tab: HubTabId, key: string | null): void;
}

/** The hub's store. */
export const useHubStore = create<HubState>((set, get) => ({
  open: false,
  projectKey: null,
  tab: 'game',
  catalogue: false,
  chosen: {},
  show: (projectKey, tab) => {
    const sameMod = get().projectKey === projectKey;
    const next = tab ?? storedHubTab(projectKey) ?? (sameMod ? get().tab : 'game');
    set({
      open: true,
      projectKey,
      tab: next,
      catalogue: false,
      chosen: sameMod ? get().chosen : {},
    });
    if (tab !== undefined) {
      const tabs = readStoredTabs();
      tabs.delete(projectKey);
      tabs.set(projectKey, tab);
      writeStoredTabs(tabs);
    }
  },
  hide: () => set({ open: false, catalogue: false }),
  setOpen: (open) => set(open ? { open } : { open, catalogue: false }),
  setTab: (tab) => {
    set({ tab, catalogue: false });
    const key = get().projectKey;
    if (key === null) return;
    const tabs = readStoredTabs();
    tabs.delete(key);
    tabs.set(key, tab);
    writeStoredTabs(tabs);
  },
  setCatalogue: (catalogue) => set({ catalogue }),
  choose: (tab, key) =>
    set((state) => {
      const chosen = { ...state.chosen };
      if (key === null) delete chosen[tab];
      else chosen[tab] = key;
      return { chosen };
    }),
}));
