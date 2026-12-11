/**
 * Opening **Will it slow the game?** (ADR 0154 D1; B1291) from the palette, the Function editor's
 * line and What this mod does. Tiny on purpose: it is in the window's first paint (zustand
 * only); the page is a lazy chunk (through `session/perf-doors.tsx`).
 *
 * @packageDocumentation
 */

import { create } from 'zustand';

/** The page's name. */
export const PERF_PAGE = 'Will it slow the game?';

/** The page's store: open or not, and whether it runs for ten seconds on opening. */
export const usePerfPage = create<{ open: boolean; run: number }>(() => ({ open: false, run: 0 }));

/** Shows the page; `run` also starts **Run it for ten seconds**. */
export const showPerfPage = (run?: boolean): void =>
  usePerfPage.setState((s) => ({ open: true, run: run === true ? s.run + 1 : s.run }));

/** Hides the page. */
export const hidePerfPage = (): void => usePerfPage.setState({ open: false });
