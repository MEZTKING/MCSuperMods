/**
 * The hub's tab "Teams and players" (ADR 0132; B730): the mod's teams, the game's roles and the mod's kits, each opening its Studio beside the list.
 *
 * @packageDocumentation
 */

import { ThingsTab } from './shared/ThingsTab';

/** The "Teams and players" tab. */
export function TeamsTab() {
  return <ThingsTab tab="teams" />;
}
