/**
 * The answer of a part whose Bedrock lowering is not written yet: the whole element left out,
 * with the reason `not-yet` (ADR 0155 D10).
 */
import type { BedrockLowering, Element } from '@msm/plugin-api';

/** The element left out, not yet exported. */
export function notYet(element: Element): BedrockLowering {
  return {
    files: [],
    entries: [],
    leftOut: [
      {
        element: { id: element.id, kind: element.kind },
        reason: 'not-yet',
        words: 'Export to Bedrock does not write this yet.',
      },
    ],
  };
}
