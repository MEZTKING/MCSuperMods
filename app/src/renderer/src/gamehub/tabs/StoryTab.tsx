/**
 * The hub's tab "Story" (ADR 0132; B730, B742): the mod's stories (each opens the Story Studio
 * beside the list, through the Studio registry as every tab does) with **Make a new story**, then
 * the goals (advancements) and dialogs that can add to a story; **New here?** and the tab's why
 * come from `hub-model.ts` (`TabIntro`).
 *
 * @packageDocumentation
 */

import { ThingsTab } from './shared/ThingsTab';

/** The "Story" tab. */
export function StoryTab() {
  return <ThingsTab tab="story" />;
}
