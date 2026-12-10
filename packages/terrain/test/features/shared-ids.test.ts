/**
 * Two files with one id (ADR 0156 D6, B1242d), as core's clash fixture has a configured and a
 * placed feature `demo:spring`: the engine reads each by its folder, so a feature asked for at a
 * spot by that id is the configured feature, not the placed one of the same name, and a placed
 * feature's id alone still leads to its own feature.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type FeatureAtSpotWindow, placeFeatureAt, type WorldgenFileMap } from '../../src';

const SIZE = { x: 48, y: 32, z: 48 };

function flatWindow(): FeatureAtSpotWindow {
  const palette = ['minecraft:air', 'minecraft:grass_block[snowy=false]'];
  const blocks = new Uint16Array(SIZE.x * SIZE.y * SIZE.z);
  for (let i = 0; i < SIZE.x * SIZE.z; i += 1) blocks[i] = 1;
  return { x0: 0, y0: 0, z0: 0, sizeX: SIZE.x, sizeY: SIZE.y, sizeZ: SIZE.z, palette, blocks };
}

const MAPLE = (
  JSON.parse(
    readFileSync(
      new URL(
        '../../../../fixtures/sample-mod/content/msm_sample_mod/worldgen/feature/maple_tree.json',
        import.meta.url,
      ),
      'utf8',
    ),
  ) as { data: Record<string, unknown> }
).data;

/** `demo:spring` both a configured feature (a tree) and a placed feature (a huge mushroom). */
const PROJECT: WorldgenFileMap = {
  'worldgen/feature': {
    'demo:spring': MAPLE,
    'demo:mushroom': { type: 'minecraft:huge_red_mushroom', config: {} },
  },
  'worldgen/placed_feature': {
    'demo:spring': { feature: 'demo:mushroom', placement: [] },
    'demo:mushroom_placed': { feature: 'demo:mushroom', placement: [] },
  },
};

const at = (feature: string) =>
  placeFeatureAt({
    feature,
    spot: [24, 1, 24],
    window: flatWindow(),
    files: { vanilla: null, project: PROJECT },
    seed: 1,
  });

describe('a configured and a placed feature with one id', () => {
  it('places the configured feature of the name', () => {
    const result = at('demo:spring');
    expect(result.outcome).toBe('placed');
    expect(result.changes.some((c) => c.state.startsWith('msm_sample_mod:maple_log'))).toBe(true);
  });

  it('follows a placed feature whose id no configured feature has', () => {
    expect(at('demo:mushroom_placed').outcome).toBe('not_drawn');
  });
});
