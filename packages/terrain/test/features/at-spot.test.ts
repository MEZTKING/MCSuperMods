/**
 * One configured feature at a spot (B1172, ADR 0147 D12 as amended by A17): the sample mod's
 * maple tree on a flat window, a spot with no soil refused, a huge mushroom said, and, with a
 * Loom client jar (skipped elsewhere), vanilla's oak grown within 10 ms. `TERRAIN_SPEED=1`
 * prints the times of every vanilla tree.
 */

import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  type FeatureAtSpotRequest,
  type FeatureAtSpotWindow,
  HUGE_WORDS,
  placeFeatureAt,
  type WorldgenFileMap,
} from '../../src';
import { loomJars } from '../vanilla-jar';

const SIZE = { x: 48, y: 32, z: 48 };

/** A flat window: grass at y 0, air above, with a sapling at the middle. */
function flatWindow(sapling = 'msm_sample_mod:maple_sapling'): FeatureAtSpotWindow {
  const palette = ['minecraft:air', 'minecraft:grass_block[snowy=false]', sapling];
  const blocks = new Uint16Array(SIZE.x * SIZE.y * SIZE.z);
  for (let i = 0; i < SIZE.x * SIZE.z; i += 1) blocks[i] = 1;
  blocks[(1 * SIZE.z + 24) * SIZE.x + 24] = 2;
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

const PROJECT: WorldgenFileMap = {
  'worldgen/feature': {
    'msm_sample_mod:maple_tree': MAPLE,
    'msm_test:big_mushroom': { type: 'minecraft:huge_red_mushroom', config: {} },
  },
  'worldgen/placed_feature': {
    'msm_test:maple_placed': { feature: 'msm_sample_mod:maple_tree', placement: [] },
  },
};

function ask(overrides: Partial<FeatureAtSpotRequest> = {}): FeatureAtSpotRequest {
  return {
    feature: 'msm_sample_mod:maple_tree',
    spot: [24, 1, 24],
    window: flatWindow(),
    files: { vanilla: null, project: PROJECT },
    seed: 1,
    ...overrides,
  };
}

describe('placeFeatureAt', () => {
  it('places the sample mod’s maple tree on a flat window', () => {
    const request = ask();
    const before = request.window.blocks.slice();
    const result = placeFeatureAt(request);
    expect(result.placed).toBe(true);
    expect(result.outcome).toBe('placed');
    const logs = result.changes.filter((c) => c.state.startsWith('msm_sample_mod:maple_log'));
    const leaves = result.changes.filter((c) => c.state.startsWith('msm_sample_mod:maple_leaves'));
    expect(logs.length).toBeGreaterThanOrEqual(4);
    expect(leaves.length).toBeGreaterThan(10);
    // The trunk stands where the sapling was.
    expect(logs.some((c) => c.x === 24 && c.y === 1 && c.z === 24)).toBe(true);
    // Every change is inside the window, and the caller's blocks are left as they were.
    for (const c of result.changes) {
      expect(c.x >= 0 && c.x < SIZE.x && c.y >= 0 && c.y < SIZE.y && c.z >= 0 && c.z < SIZE.z).toBe(
        true,
      );
    }
    expect(request.window.blocks).toEqual(before);
  });

  it('grows the same tree at the same spot and seed', () => {
    const one = placeFeatureAt(ask());
    const two = placeFeatureAt(ask());
    expect(two.changes).toEqual(one.changes);
  });

  it('follows a placed feature’s id to its feature', () => {
    const result = placeFeatureAt(ask({ feature: 'msm_test:maple_placed' }));
    expect(result.placed).toBe(true);
  });

  it('places a feature written out', () => {
    const result = placeFeatureAt(ask({ feature: MAPLE }));
    expect(result.placed).toBe(true);
  });

  it('refuses a spot with no soil under it', () => {
    const window = flatWindow();
    const result = placeFeatureAt(ask({ window, spot: [10, 6, 10] }));
    expect(result.placed).toBe(false);
    expect(result.outcome).toBe('no_room');
    expect(result.changes).toEqual([]);
  });

  it('refuses a tree with no room under the window’s top', () => {
    const window = { ...flatWindow(), sizeY: 3 };
    const blocks = new Uint16Array(SIZE.x * 3 * SIZE.z);
    blocks.set(flatWindow().blocks.subarray(0, blocks.length));
    const result = placeFeatureAt(ask({ window: { ...window, blocks } }));
    expect(result.outcome).toBe('no_room');
  });

  it('refuses a spot outside the window', () => {
    expect(placeFeatureAt(ask({ spot: [60, 1, 24] })).outcome).toBe('no_room');
  });

  it('grows on the floor under the window when one is given', () => {
    const window = flatWindow();
    // No grass: the sapling stands on the floor row under the window.
    const blocks = new Uint16Array(window.blocks.length);
    blocks[(0 * SIZE.z + 24) * SIZE.x + 24] = 2;
    const onFloor = { ...window, blocks };
    expect(placeFeatureAt(ask({ window: onFloor, spot: [24, 0, 24] })).outcome).toBe('no_room');
    const grown = placeFeatureAt(
      ask({ window: onFloor, spot: [24, 0, 24], floor: 'minecraft:dirt' }),
    );
    expect(grown.placed).toBe(true);
  });

  it('says a huge mushroom grows only in Minecraft', () => {
    const byId = placeFeatureAt(ask({ feature: 'msm_test:big_mushroom' }));
    expect(byId.outcome).toBe('not_drawn');
    expect(byId.notes.map((n) => n.drawnInstead)).toEqual([HUGE_WORDS]);
    const written = placeFeatureAt(ask({ feature: { type: 'minecraft:huge_fungus', config: {} } }));
    expect(written.outcome).toBe('not_drawn');
    expect(written.notes[0]?.drawnInstead).toBe(HUGE_WORDS);
    expect(written.changes).toEqual([]);
  });

  it('says a missing feature file', () => {
    const result = placeFeatureAt(ask({ feature: 'msm_test:nothing' }));
    expect(result.outcome).toBe('no_feature');
    expect(result.notes.some((n) => n.kind === 'file')).toBe(true);
  });
});

// --- Vanilla's trees, from the Loom cache's client jars -------------------------------------

const FOLDERS = new Map([
  ['worldgen/feature', 2],
  // A 1.21 jar's configured features (the engine reads them as `worldgen/feature`, B1378).
  ['worldgen/configured_feature', 2],
  ['worldgen/placed_feature', 2],
  ['worldgen/block_state_provider', 2],
  ['tags/block', 2],
]);

/** The feature folders of a jar (`vanilla-jar.ts` reads the terrain folders only). */
function readFeatureFolders(path: string): WorldgenFileMap {
  const zip = readFileSync(path);
  let eocd = zip.length - 22;
  while (eocd >= 0 && zip.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  const entries = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  const out: Record<string, Record<string, unknown>> = {};
  for (let i = 0; i < entries; i += 1) {
    const method = zip.readUInt16LE(p + 10);
    const compressed = zip.readUInt32LE(p + 20);
    const nameLength = zip.readUInt16LE(p + 28);
    const extraLength = zip.readUInt16LE(p + 30);
    const commentLength = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const name = zip.toString('utf8', p + 46, p + 46 + nameLength);
    p += 46 + nameLength + extraLength + commentLength;
    const match = /^data\/([^/]+)\/(.+)\.json$/.exec(name);
    if (!match) continue;
    const [, ns, rest] = match as unknown as [string, string, string];
    const parts = rest.split('/');
    const folder = parts.slice(0, 2).join('/');
    const n = FOLDERS.get(folder);
    if (n === undefined) continue;
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(start, start + compressed);
    const data = method === 0 ? raw : inflateRawSync(raw);
    const files = out[folder] ?? {};
    out[folder] = files;
    files[`${ns}:${parts.slice(n).join('/')}`] = JSON.parse(data.toString('utf8'));
  }
  return out;
}

const TREES = [
  'minecraft:oak',
  'minecraft:fancy_oak',
  'minecraft:birch',
  'minecraft:spruce',
  'minecraft:mega_spruce',
  'minecraft:dark_oak',
  'minecraft:jungle_tree',
  'minecraft:mega_jungle_tree',
  'minecraft:acacia',
  'minecraft:cherry',
  'minecraft:mangrove',
  'minecraft:azalea_tree',
  'minecraft:pale_oak',
];

const jars = loomJars();

describe.skipIf(jars.length === 0)('placeFeatureAt over vanilla’s files', () => {
  for (const jar of jars) {
    it(`grows vanilla's oak within 10 ms (${jar.version})`, () => {
      const files = { vanilla: readFeatureFolders(jar.path), project: PROJECT };
      const window = flatWindow('minecraft:oak_sapling[stage=1]');
      const request = { ...ask(), window, files, feature: 'minecraft:oak' };
      // The first call reads the files into the engine's form (once per files, as the worker).
      const first = performance.now();
      expect(placeFeatureAt(request).placed).toBe(true);
      const firstMs = performance.now() - first;
      // Each run's quickest of three (a loaded machine reads one wall-clock time badly).
      const runs: number[] = [];
      for (let run = 0; run < 10; run += 1) {
        let quickest = Number.POSITIVE_INFINITY;
        for (let k = 0; k < 3; k += 1) {
          const start = performance.now();
          const result = placeFeatureAt({ ...request, spot: [24, 1, 24], seed: run });
          quickest = Math.min(quickest, performance.now() - start);
          expect(result.placed).toBe(true);
          expect(result.changes.some((c) => c.state.startsWith('minecraft:oak_log'))).toBe(true);
        }
        runs.push(quickest);
      }
      const worst = Math.max(...runs);
      if (process.env.TERRAIN_SPEED === '1') {
        const sorted = [...runs].sort((a, b) => a - b);
        console.log(
          `${jar.version} oak: first ${firstMs.toFixed(1)} ms, median ${sorted[5]?.toFixed(2)} ms, worst ${worst.toFixed(2)} ms`,
        );
      }
      expect(worst).toBeLessThan(10);
    });

    it.runIf(process.env.TERRAIN_SPEED === '1')(`times every vanilla tree (${jar.version})`, () => {
      const files = { vanilla: readFeatureFolders(jar.path), project: PROJECT };
      for (const tree of TREES) {
        const times: number[] = [];
        let result = placeFeatureAt({ ...ask(), files, feature: tree });
        for (let run = 0; run < 10; run += 1) {
          const start = performance.now();
          result = placeFeatureAt({ ...ask(), files, feature: tree, seed: run });
          times.push(performance.now() - start);
        }
        times.sort((a, b) => a - b);
        console.log(
          `${jar.version} ${tree}: ${result.outcome}, ${result.changes.length} blocks, median ${times[5]?.toFixed(2)} ms, worst ${times[9]?.toFixed(2)} ms, notes ${result.notes.map((n) => n.type).join(' ')}`,
        );
      }
    });
  }
});
