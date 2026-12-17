/**
 * Every block of the library's examples and starters (the `examples/` mirror) through the Bedrock
 * lowering on its project's target: each is classified as going whole, going with changes or
 * left out, and none throws (ADR 0155 D6, B1305's exit criteria).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { lowerBlock } from '../src/bedrock/blocks';
import { contextFor } from './bedrock-support';
import { type LibraryProject, libraryProjects } from './library-projects';

/** What became of the library's blocks. */
interface Classified {
  blocks: number;
  goes: number;
  goesWithChanges: number;
  leftOut: number;
  /** Whole blocks left out, by reason. */
  leftOutReasons: Record<string, number>;
  /** Parts named, by part. */
  parts: Record<string, number>;
}

/** Classifies every library block. */
function classifyLibraryBlocks(projects: readonly LibraryProject[]): Classified {
  const out: Classified = {
    blocks: 0,
    goes: 0,
    goesWithChanges: 0,
    leftOut: 0,
    leftOutReasons: {},
    parts: {},
  };
  for (const { targetId, facts, elements } of projects) {
    for (const block of elements.filter((one) => one.kind === 'msm:block')) {
      out.blocks++;
      const lowering = lowerBlock(block, contextFor(facts, elements, block.id, targetId));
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

describe("the library's blocks on Bedrock (B1305)", () => {
  // Read once before the case, so the case times the lowering only (ADR 0158 F18, B1494).
  let projects: LibraryProject[] = [];
  beforeAll(async () => {
    projects = await libraryProjects();
  });

  it('classifies every block of the examples, none throwing', () => {
    const classified = classifyLibraryBlocks(projects);
    expect(classified.blocks).toBeGreaterThan(0);
    expect(classified.goes + classified.goesWithChanges + classified.leftOut).toBe(
      classified.blocks,
    );
    // Every library block that goes names a sound type, which waits for Bedrock's names (EL16,
    // B1330), so none goes whole yet; each that goes names what changes.
    expect(classified.goesWithChanges).toBeGreaterThan(0);
  });
});
