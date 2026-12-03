/**
 * The hub's tab "Timers and scores" (ADR 0132; B730): the mod's timers and scores (objectives), each opening its Studio beside the list.
 *
 * @packageDocumentation
 */

import { ThingsTab } from './shared/ThingsTab';

/** The "Timers and scores" tab. */
export function TimersTab() {
  return <ThingsTab tab="timers" />;
}
