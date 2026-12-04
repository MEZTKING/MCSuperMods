/**
 * The lowering of `msm:story` (ADR 0132 D4; batch 2): the story's advancements tab (a root and one
 * advancement per step, each step's `after` checked by the step itself), its people, and the
 * functions its steps run. B741 made this file as a stub so that the kind's file never changes
 * again; B742 fills it. Until then a story lowers to nothing.
 */
import type { Element, OutputFile, TargetFacts } from '@msm/plugin-api';

/** Lowers one `msm:story`: nothing yet (B742). */
export function lowerStory(_element: Element, _target: TargetFacts): OutputFile[] {
  return [];
}
