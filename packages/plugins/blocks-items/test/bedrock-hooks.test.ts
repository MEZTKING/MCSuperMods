import { describe, expect, it } from 'vitest';
import plugin from '../src/index';

const kinds = plugin.contributes.elementKinds ?? [];

/** The kinds with a Bedrock lowering (ADR 0155 D6). */
const LOWERED = ['msm:block', 'msm:item'];
/** Pack metadata, which the add-on's manifests read: neither lowered nor left out. */
const NEITHER: string[] = ['msm:mod'];
/**
 * Kinds whose Bedrock lowering is written, with tests of their own (B1305: `bedrock-blocks`;
 * B1306: `bedrock-items`). The skeleton's "not yet" case (B1302) went with the last of them.
 */
const WRITTEN: string[] = ['msm:block', 'msm:item'];

describe('the Bedrock hooks of the skeleton (ADR 0155 D4 and D6, B1302)', () => {
  it('gives the covered kinds a lowering and every other kind a sentence', () => {
    const lowered = kinds.filter((kind) => kind.lowerBedrock !== undefined).map((kind) => kind.id);
    expect(lowered.sort()).toEqual(LOWERED);
    for (const kind of kinds) {
      if (LOWERED.includes(kind.id) || NEITHER.includes(kind.id)) {
        expect(kind.bedrockLeftOut, kind.id).toBeUndefined();
      } else {
        expect(kind.bedrockLeftOut, kind.id).toMatch(/^[A-Z].*\.$/);
      }
    }
    for (const id of NEITHER)
      expect(kinds.find((kind) => kind.id === id)?.lowerBedrock).toBeUndefined();
  });

  it('has every covered kind written', () => {
    expect(LOWERED.filter((id) => !WRITTEN.includes(id))).toEqual([]);
  });
});
