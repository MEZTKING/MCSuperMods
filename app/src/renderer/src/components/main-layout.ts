/**
 * The main area's columns (B970): with a mod open, the element sidebar, the editor area and the
 * right dock; with no mod open, Home alone across the whole window, and the dock beside it only
 * once something opened a dock tab on purpose (the AI helper, a plugin's panel, Problems after a
 * blocked Play).
 *
 * @packageDocumentation
 */

/** Which parts of the main area show, and the grid's column classes. */
export interface MainLayout {
  /** The element sidebar (the mod's things). */
  sidebar: boolean;
  /** The right dock (Preview, Problems, the AI helper, plugins' panels). */
  dock: boolean;
  /** The Tailwind grid column template for the parts shown. */
  columns: string;
}

// The dock is 260 to 360 px, and up to 440 px from a 2,200-pixel window (ADR 0143 D19).
const WITH_MOD =
  'grid-cols-[minmax(200px,280px)_minmax(0,1fr)_minmax(260px,var(--dock,360px))] min-[2200px]:[--dock:440px]';
const HOME_WITH_DOCK =
  'grid-cols-[minmax(0,1fr)_minmax(260px,var(--dock,360px))] min-[2200px]:[--dock:440px]';
const HOME_ALONE = 'grid-cols-[minmax(0,1fr)]';

/** The main area for an open mod (`projectOpen`) or Home, with the dock opened there or not. */
export function mainLayout(projectOpen: boolean, homeDockOpen: boolean): MainLayout {
  if (projectOpen) return { sidebar: true, dock: true, columns: WITH_MOD };
  if (homeDockOpen) return { sidebar: false, dock: true, columns: HOME_WITH_DOCK };
  return { sidebar: false, dock: false, columns: HOME_ALONE };
}
