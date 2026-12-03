/**
 * The hub's tab "Areas" (ADR 0132; B730): the mod's areas, and the places set inside the game (the lobby, team bases, generators, shops, the border's centre), each opening its Studio beside the list.
 *
 * @packageDocumentation
 */

import { ThingsTab } from './shared/ThingsTab';

/** The "Areas" tab. */
export function AreasTab() {
  return <ThingsTab tab="areas" />;
}
