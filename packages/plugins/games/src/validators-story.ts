/**
 * `games.*` project validators of `msm:story` (ADR 0132 D4; batch 2). B741 made this file as a
 * stub; B742 fills it with the story's own checks (step ids, `after` naming a step, people and
 * areas the project has). While {@link STORY_KIND_LISTED} is `false` the validator is not listed,
 * and if run it reports one info problem per story, `games.not-ready`.
 */
import type { Problem, ProjectValidator } from '@msm/plugin-api';
import { STORY_KIND_LISTED, storyKind } from './kinds/story';
import { notReady } from './validators-mechanics/not-ready';

/** The story validator: each story's checks (B742). */
export const storyValidator: ProjectValidator = {
  id: 'msm.games.story',
  kinds: [storyKind.id],
  validate: (input) => {
    const problems: Problem[] = [];
    for (const story of input.elements.filter((element) => element.kind === storyKind.id)) {
      if (!STORY_KIND_LISTED) problems.push(notReady(story.id, undefined, 'The story'));
    }
    return problems;
  },
};
