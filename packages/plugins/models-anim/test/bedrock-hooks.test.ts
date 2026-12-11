import type { BedrockAddonFacts, BedrockLowerContext, Element, TargetFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import plugin from '../src/index';

const kinds = plugin.contributes.elementKinds ?? [];

/** The kinds with a Bedrock lowering (ADR 0155 D6). */
const LOWERED = ['msm:animation', 'msm:geo_model'];
/** Pack metadata, which the add-on's manifests read: neither lowered nor left out. */
const NEITHER: string[] = [];
/** Kinds whose elements go with the elements that use them: nothing of their own. */
const CARRIED: string[] = [];
/** Why an element with empty data is left out, by kind (B1308). */
const EMPTY_REASON: Record<string, string> = {
  'msm:animation': 'missing-name',
  'msm:geo_model': 'missing-name',
};

const context: BedrockLowerContext = {
  facts: {} as BedrockAddonFacts,
  target: {} as TargetFacts,
  bedrockId: 'demo:thing',
  pictureOf: () => undefined,
  projectElement: () => undefined,
};

describe('the Bedrock hooks (ADR 0155 D4 and D6, B1302 and B1308)', () => {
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

  it.each(LOWERED)('loads the Bedrock code of %s on first use', async (id) => {
    const kind = kinds.find((one) => one.id === id);
    const element: Element = {
      formatVersion: 1,
      id: 'demo:thing',
      kind: id,
      data: {},
      meta: { createdAt: '2026-12-11T00:00:00.000Z' },
    };
    const lowering = await kind?.lowerBedrock?.(element, context);
    expect(lowering?.files).toEqual([]);
    expect(lowering?.entries).toEqual([]);
    // Since B1308 the lowering is written: an empty element is left out whole for its own
    // reason, never "not yet".
    expect(lowering?.leftOut.map((line) => line.reason)).toEqual(
      CARRIED.includes(id) ? [] : [EMPTY_REASON[id]],
    );
  });
});
