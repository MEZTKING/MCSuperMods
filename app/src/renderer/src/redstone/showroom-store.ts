/**
 * The Redstone showroom's state outside the view (plan brief B907, F4), as the Modpack Studio's
 * store: whether the showroom covers the editor area (B911 wires Help > **Redstone showroom**,
 * Home's **Learn** row, the palette and search to {@link ShowroomState.show}), which
 * contraption's detail is open, and whether it plays **Slower**.
 *
 * Holds no showroom code and imports nothing but zustand, so the app shell may import it while
 * the showroom stays in its own lazy chunk. Nothing here is project state.
 *
 * @packageDocumentation
 */

import { create } from 'zustand';

/** The showroom store's shape. */
export interface ShowroomState {
  /** Whether the showroom is shown in the editor area. */
  open: boolean;
  /** The example id of the contraption whose detail is open, or `null` for the cards. */
  detail: string | null;
  /** Whether the detail plays slower (5 ticks a second instead of 20). */
  slower: boolean;
  /** Shows the showroom, on a contraption's detail when given. */
  show(detail?: string | null): void;
  /** Hides the showroom (the detail open is kept for next time). */
  hide(): void;
  /** Opens a contraption's detail, or goes back to the cards with `null`. */
  openDetail(detail: string | null): void;
  setSlower(slower: boolean): void;
}

/** The showroom's store. */
export const useShowroomStore = create<ShowroomState>((set, get) => ({
  open: false,
  detail: null,
  slower: false,
  show: (detail) => set({ open: true, detail: detail === undefined ? get().detail : detail }),
  hide: () => set({ open: false }),
  openDetail: (detail) => set({ detail }),
  setSlower: (slower) => set({ slower }),
}));
