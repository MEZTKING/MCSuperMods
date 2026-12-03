/**
 * The hub's tab "Story" (ADR 0132; B730): in batch 1, what is coming in one sentence and what works today instead: the mod's goals (advancements) and dialogs in their Studios. B742 builds the story in steps.
 *
 * @packageDocumentation
 */

import { ThingsTab } from './shared/ThingsTab';

/** The "Story" tab. */
export function StoryTab() {
  return <ThingsTab tab="story" />;
}
