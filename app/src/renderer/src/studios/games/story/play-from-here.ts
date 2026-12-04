/**
 * **Play from here** (B742): the lines Try it runs as the player to start a story at a step: the
 * story started (its root, the people placed), then each step before it along its "after" chain
 * granted whole, first step first, as `advancement grant` does in the game (their rewards run, so
 * the player has what they gave). Pure.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { readStory, storyNames } from '@msm/plugin-games';
import { stepsBefore } from './story-words';

/** The lines that start story `storyId` (data `data`) at the step `stepId`. */
export function playFromHereLines(storyId: string, data: Json, stepId: string): string[] {
  const names = storyNames(storyId);
  const model = readStory(data);
  return [
    `function ${names.fn('start')}`,
    ...stepsBefore(model, stepId).map((step) => `advancement grant @s only ${names.step(step.id)}`),
  ];
}
