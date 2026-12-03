/**
 * The hub's tab "Command blocks" (ADR 0132; B730): in batch 1, what is coming in one sentence and what works today instead: the mod's functions in the Function editor. B743 builds the command builder and the command blocks.
 *
 * @packageDocumentation
 */

import { ThingsTab } from './shared/ThingsTab';

/** The "Command blocks" tab. */
export function CommandBlocksTab() {
  return <ThingsTab tab="command-blocks" />;
}
