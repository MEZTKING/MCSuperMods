/**
 * The assembler's time (B1303; plan section 3, ADR 0155 D17): a made-up 300-element project's
 * plan and build within 10 s, and a sample-sized one within 3 s. The times are printed for the
 * report; a miss is a finding.
 */

import { bedrockRef } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { build, plan } from '../../src/bedrock-addon/assemble';
import type { BedrockAddonElement, BedrockPart } from '../../src/bedrock-addon/index';
import {
  blockLowering,
  element,
  inputOf,
  itemLowering,
  loadAddons,
  recipeLowering,
  type TargetAddon,
  targetAddon,
} from './helpers';

beforeAll(...loadAddons);

/** A part that writes one small file an entry, as a real one might. */
const part: BedrockPart = (_input, context) => ({
  files: context.entries.map((item, i) => ({
    pack: 'resources' as const,
    path: `part/${i}.json`,
    bytes: new Uint8Array([i & 255]),
    from: { element: item.element },
  })),
  leftOut: [],
});

/** `count` made-up elements: blocks, items, recipes naming both, functions, and Java-only kinds. */
function project(addon: TargetAddon, count: number): BedrockAddonElement[] {
  const out: BedrockAddonElement[] = [];
  for (let i = 0; out.length < count; i++) {
    const id = `ruby_mod:thing_${i}`;
    switch (i % 5) {
      case 0:
        out.push(element('msm:block', id, blockLowering(addon.facts, id)));
        break;
      case 1:
        out.push(element('msm:item', id, itemLowering(addon.facts, id)));
        break;
      case 2:
        out.push(
          element(
            'minecraft:recipe',
            id,
            recipeLowering(addon.facts, id, {
              ingredients: [
                { item: bedrockRef('item', `ruby_mod:thing_${i - 2}`) },
                { item: bedrockRef('item', 'minecraft:cobweb') },
                { item: bedrockRef('item', 'minecraft:red_bed', 'name_with_data') },
              ],
              result: { item: bedrockRef('item', `ruby_mod:thing_${i - 1}`) },
            }),
          ),
        );
        break;
      case 3:
        out.push(
          element('minecraft:function', id, {
            files: [
              {
                pack: 'behaviour',
                path: `functions/ruby_mod/thing_${i}.mcfunction`,
                contents: { lines: bedrockRef('function_lines', { path: id, lines: ['say hi'] }) },
              },
            ],
            entries: [],
            leftOut: [],
          }),
        );
        break;
      default:
        out.push({
          element: { id, kind: 'minecraft:worldgen/biome' },
          leftOut: 'Biomes stay in Java.',
        });
    }
  }
  return out;
}

async function timed(count: number): Promise<{ plan: number; build: number }> {
  const addon = await targetAddon('plain');
  const input = inputOf(addon, project(addon, count));
  const parts = {
    pictures: part,
    words: part,
    sounds: part,
    translate: (lines: readonly string[]) => ({ lines }),
  };
  const start = performance.now();
  const planned = plan(input, { parts });
  const middle = performance.now();
  const built = build(input, { parts });
  const end = performance.now();
  expect(planned.goes.length + planned.goesWithChanges.length).toBeGreaterThan(count / 2);
  expect(built.plan).toEqual(planned);
  return { plan: middle - start, build: end - middle };
}

describe('the time the assembler takes', () => {
  it('plans and builds a made-up 300-element project within 10 s', async () => {
    const time = await timed(300);
    console.info(
      `300 elements: plan ${time.plan.toFixed(0)} ms, build ${time.build.toFixed(0)} ms`,
    );
    expect(time.plan + time.build).toBeLessThan(10_000);
  });

  it('plans and builds a sample-sized project (40 elements) within 3 s', async () => {
    const time = await timed(40);
    console.info(`40 elements: plan ${time.plan.toFixed(0)} ms, build ${time.build.toFixed(0)} ms`);
    expect(time.plan + time.build).toBeLessThan(3_000);
  });
});
