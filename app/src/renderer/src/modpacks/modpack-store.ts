/**
 * The Modpack Studio's state outside the view (B750, PLAN-game-studio D14), as the Game and map
 * Studio's store: whether the Studio covers the editor area, which modpack it should show first,
 * and a count that goes up whenever the remembered list may have changed (Home's **Your
 * modpacks** reads the list again then).
 *
 * Imported by the app shell, so it holds no Studio code: the Studio stays in its own lazy chunk.
 * Modpacks stay files of their own (ADR 0046); nothing here is project state.
 *
 * @packageDocumentation
 */

import { create } from 'zustand';

/** The Modpack Studio store's shape. */
export interface ModpackStudioState {
  /** Whether the Studio is shown in the editor area. */
  open: boolean;
  /** The modpack folder to show when the Studio opens, or `null` for none chosen. */
  root: string | null;
  /** Goes up when the remembered list may have changed. */
  listRevision: number;
  /** Shows the Studio, on the modpack in `root` when given. */
  show(root?: string | null): void;
  /** Hides the Studio. */
  hide(): void;
  /** Remembers the modpack shown now (the Studio opens on it next time). */
  choose(root: string | null): void;
  /** Says the remembered list may have changed. */
  listChanged(): void;
}

/** The Modpack Studio's store. */
export const useModpackStudioStore = create<ModpackStudioState>((set, get) => ({
  open: false,
  root: null,
  listRevision: 0,
  show: (root) => set({ open: true, root: root === undefined ? get().root : root }),
  hide: () => set({ open: false }),
  choose: (root) => set({ root }),
  listChanged: () => set((state) => ({ listRevision: state.listRevision + 1 })),
}));
