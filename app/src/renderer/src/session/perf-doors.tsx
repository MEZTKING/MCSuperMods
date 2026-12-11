/**
 * Will it slow the game?'s doors as the window loads them (ADR 0154 D1, D8; B1291): the page with
 * Things to fix's `perfOwnerOf`, the Function editor's **How heavy it is** line, and the lane
 * `perf` registered as Things to fix's findings source. A small lazy chunk: the window's first
 * paint names this one file instead of the page's and the line's lists of chunks, and the views
 * in `liveviews/perf/` stay out of the session (they are a function of the lowered files).
 *
 * @packageDocumentation
 */

import { lazy } from 'react';
import type { PerfPageProps } from '../liveviews/perf/PerfPage';
import { perfOwnerOf, setPerfFindingsSource } from './perf-checks';

const Page = lazy(() => import('../liveviews/perf/PerfPage'));

/** The page, told where findings point. */
export function PerfPageDoor(props: Omit<PerfPageProps, 'ownerOf'>) {
  return <Page {...props} ownerOf={perfOwnerOf} />;
}

/** The Function editor's line (a module with a default component, for `React.lazy`). */
export const loadPerfLine = () => import('../liveviews/perf/PerfLine');

/**
 * Registers the lane as Things to fix's findings source (the window does it once it starts); where
 * no worker can be made (a test without a stubbed client) nothing is registered.
 */
export async function registerPerfReading(): Promise<void> {
  const reading = await import('../liveviews/perf/reading');
  if (reading.perfLaneAvailable()) setPerfFindingsSource(reading.readPerfNow);
}
