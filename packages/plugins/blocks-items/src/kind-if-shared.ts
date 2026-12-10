import type { Element } from '@msm/plugin-api';

/**
 * For an expander's patches and origins: `{ elementKind }` of an element whose id another
 * element of `elements` shares, else nothing (ADR 0156 D6). A patch names its kind only where the
 * id alone is not enough, so the patches of a project whose ids are unique stay as they were.
 */
export function kindIfShared(
  elements: readonly Element[],
): (element: Element) => { elementKind?: string } {
  const count = new Map<string, number>();
  for (const element of elements) count.set(element.id, (count.get(element.id) ?? 0) + 1);
  return (element) => ((count.get(element.id) ?? 0) > 1 ? { elementKind: element.kind } : {});
}
