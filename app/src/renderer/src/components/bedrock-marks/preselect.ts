/**
 * The Add dialog's first choice in a mod made for Bedrock or for both (ADR 0163 D7, ADR 0160
 * F11; B1496): the first template that goes to Bedrock (**Goes to Bedrock** or **Goes with
 * changes**), so the dialog never opens on a Java-only one from the bottom. Loaded by the dialog
 * only in such a mod, beside the marks it reads (`./marks`); a Java mod loads nothing.
 *
 * @packageDocumentation
 */

import type { ElementTemplate, TargetFacts } from '@msm/plugin-api';
import { type TemplateMark, windowAddMarks } from './marks';

/**
 * The id of the first of `templates`, in their order, whose mark says it goes to Bedrock; the
 * order the dialog shows them in, as Java-only ones go last. `undefined` when none goes.
 */
export function firstGoing(
  templates: readonly ElementTemplate[],
  marks: ReadonlyMap<string, TemplateMark>,
): string | undefined {
  return templates.find((template) => {
    const mark = marks.get(template.id);
    return mark !== undefined && mark.mark !== 'java-only';
  })?.id;
}

/** {@link firstGoing} over the window's marks of `templates` on `target`. */
export async function firstForBedrock(
  templates: readonly ElementTemplate[],
  target: TargetFacts,
): Promise<string | undefined> {
  const { marks } = await windowAddMarks(templates, target);
  return firstGoing(templates, marks);
}
