import type { BedrockAddonFacts, BedrockLowerContext, Element, TargetFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import plugin from '../src/index';

const kinds = plugin.contributes.elementKinds ?? [];

/** The kinds with a Bedrock lowering (ADR 0155 D6). */
const LOWERED = [
  'minecraft:block_definition',
  'minecraft:item_definition',
  'minecraft:lang',
  'minecraft:model',
  'minecraft:sounds',
];
/** Pack metadata, which the add-on's manifests read: neither lowered nor left out. */
const NEITHER: string[] = ['minecraft:pack_mcmeta'];
/**
 * Kinds whose elements go with the elements that use them, and an empty language or sounds file
 * (B1304): nothing of their own.
 */
const CARRIED: string[] = [
  'minecraft:block_definition',
  'minecraft:item_definition',
  'minecraft:lang',
  'minecraft:model',
  'minecraft:sounds',
];

const context: BedrockLowerContext = {
  facts: {
    identifiers: { reserved: ['minecraft'] },
  } as unknown as BedrockAddonFacts,
  target: {} as TargetFacts,
  bedrockId: 'demo:thing',
  pictureOf: () => undefined,
  projectElement: () => undefined,
};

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
    expect(lowering?.leftOut).toEqual(
      CARRIED.includes(id)
        ? []
        : [
            {
              element: { id: 'demo:thing', kind: id },
              reason: 'not-yet',
              words: 'Export to Bedrock does not write this yet.',
            },
          ],
    );
  });
});
