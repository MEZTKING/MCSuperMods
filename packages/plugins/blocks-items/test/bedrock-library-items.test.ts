/**
 * Every item of the library's examples and starters (the `examples/` mirror) through the Bedrock
 * lowering on its project's target: each is classified as going whole, going with changes or
 * left out, and none throws (ADR 0155 D6, B1306's exit criteria).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { lowerItem } from '../src/bedrock/items';
import { contextFor } from './bedrock-support';
import { type LibraryProject, libraryProjects } from './library-projects';

/** What became of the library's items. */
interface Classified {
  items: number;
  goes: number;
  goesWithChanges: number;
  leftOut: number;
  /** Whole items left out, by reason. */
  leftOutReasons: Record<string, number>;
  /** Parts named, by part. */
  parts: Record<string, number>;
}

/** Classifies every library item. */
function classifyLibraryItems(projects: readonly LibraryProject[]): Classified {
  const out: Classified = {
    items: 0,
    goes: 0,
    goesWithChanges: 0,
    leftOut: 0,
    leftOutReasons: {},
    parts: {},
  };
  for (const { targetId, facts, elements } of projects) {
    for (const item of elements.filter((one) => one.kind === 'msm:item')) {
      out.items++;
      const lowering = lowerItem(item, contextFor(facts, elements, item.id, targetId));
      const whole = lowering.leftOut.find((one) => one.part === undefined);
      if (whole !== undefined) {
        out.leftOut++;
        out.leftOutReasons[whole.reason] = (out.leftOutReasons[whole.reason] ?? 0) + 1;
      } else if (lowering.leftOut.length > 0) {
        out.goesWithChanges++;
        for (const one of lowering.leftOut) {
          const part = one.part ?? '';
          out.parts[part] = (out.parts[part] ?? 0) + 1;
        }
      } else {
        out.goes++;
      }
    }
  }
  return out;
}

describe("the library's items on Bedrock (B1306)", () => {
  // Read once before the case, so the case times the lowering only (ADR 0158 F18, B1494).
  let projects: LibraryProject[] = [];
  beforeAll(async () => {
    projects = await libraryProjects();
  });

  it('classifies every item of the examples, none throwing', () => {
    const classified = classifyLibraryItems(projects);
    expect(classified.items).toBeGreaterThan(0);
    expect(classified.goes + classified.goesWithChanges + classified.leftOut).toBe(
      classified.items,
    );
    expect(classified.goes).toBeGreaterThan(0);
    expect(classified.goesWithChanges).toBeGreaterThan(0);
    if (process.env.MSM_PRINT_COUNTS === '1') console.log(JSON.stringify(classified, null, 1));
  });
});
