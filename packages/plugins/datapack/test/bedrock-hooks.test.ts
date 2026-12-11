import type { BedrockLowerContext, Element } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import plugin from '../src/index';
import { contextFor, loadFacts } from './bedrock-support';

const kinds = plugin.contributes.elementKinds ?? [];

/** The kinds with a Bedrock lowering (ADR 0155 D6). */
const LOWERED = [
  'minecraft:function',
  'minecraft:loot_table',
  'minecraft:recipe',
  'minecraft:tag/function',
  'minecraft:tag/item',
];
/** Pack metadata, which the add-on's manifests read: neither lowered nor left out. */
const NEITHER: string[] = [];

let context: BedrockLowerContext;
beforeAll(async () => {
  const { facts } = await loadFacts();
  context = contextFor(facts, [], 'demo:thing');
});

/** What each covered kind gives for an empty element (B1307): no kind answers "not yet". */
const EMPTY: Readonly<Record<string, { files: number; reasons: string[] }>> = {
  'minecraft:function': { files: 1, reasons: [] },
  'minecraft:loot_table': { files: 1, reasons: [] },
  'minecraft:recipe': { files: 0, reasons: ['no-twin'] },
  'minecraft:tag/function': { files: 0, reasons: ['no-twin'] },
  'minecraft:tag/item': { files: 0, reasons: [] },
};

describe('the Bedrock hooks (ADR 0155 D4 and D6, B1302, B1307)', () => {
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
    expect(lowering?.files.length).toBe(EMPTY[id]?.files);
    expect(lowering?.entries).toEqual([]);
    expect(lowering?.leftOut.map((line) => line.reason)).toEqual(EMPTY[id]?.reasons);
  });
});
