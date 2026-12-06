/** B920 S9: the timings, in a Web Worker. Bundled with esbuild (iife) and started from a blob: URL like B574's. */
import { createTerrainWorld, sampleBiomes, sampleHeights, type TerrainWorld, type WorldgenFileMap } from '../../../../../../packages/terrain/src';
import { forgetRegistries } from '../../../../../../packages/terrain/src/registries';
import { forgetKeptStates } from '../../../../../../packages/terrain/src/world';

const FACTS = { dataFolders: [], approximate: [] } as const;
type Input = { vanilla: WorldgenFileMap; states: Record<string, WorldgenFileMap> };
const ms = (a: number) => Math.round((performance.now() - a) * 10) / 10;
self.onmessage = (e: MessageEvent<Input>) => {
  const { vanilla, states } = e.data;
  const out: Record<string, unknown> = {};
  const make = (state: string, dim: string, seed = 0n): TerrainWorld =>
    createTerrainWorld({ files: { vanilla, project: states[state] as WorldgenFileMap }, source: { dimension: dim }, seed, facts: FACTS });
  const region = (i: number, size: number, step: number) => ({ x0: 4000 * (i + 1), z0: -2000, width: size, depth: size, step, y: 64 });
  /** The coarse map the Studio redraws first: biomes and heights 64 x 64 at step 16. */
  const coarse = (w: TerrainWorld, i: number) => {
    let a = performance.now();
    sampleBiomes(w, region(i, 1024, 16));
    const biomes = ms(a);
    a = performance.now();
    sampleHeights(w, region(i, 1024, 16), 'surface');
    return { biomes, heights: ms(a) };
  };
  const runs = (base: string, changes: string[], dim: string) => {
    forgetKeptStates();
    forgetRegistries();
    let a = performance.now();
    let w = make(base, dim);
    const first = { world: ms(a), ...coarse(w, 0) };
    const drags: Record<string, unknown>[] = [];
    for (let i = 0; i < 6; i++) {
      const state = changes[i % changes.length] as string;
      a = performance.now();
      w = make(i % 2 ? base : state, dim);
      const world = ms(a);
      const c = coarse(w, i + 1);
      drags.push({ state: i % 2 ? base : state, world, ...c, total: Math.round((world + c.biomes + c.heights) * 10) / 10 });
    }
    // Nothing kept between two drags: what reuse saves.
    const cold: number[] = [];
    for (let i = 0; i < 3; i++) {
      forgetKeptStates();
      forgetRegistries();
      a = performance.now();
      w = make(changes[0] as string, dim, BigInt(i));
      const c = coarse(w, i + 9);
      cold.push(Math.round((ms(a)) * 10) / 10);
      void c;
    }
    a = performance.now();
    sampleBiomes(w, region(20, 1024, 4));
    const fullBiomes = ms(a);
    a = performance.now();
    sampleHeights(w, region(21, 1024, 8), 'surface');
    const heights128 = ms(a);
    return { first, drags, coldWorldPlusCoarse: cold, fullBiomes256: fullBiomes, heights128 };
  };
  out.msm = runs('msm_base', ['msm_land_hi', 'msm_mountains_hi', 'msm_biome_size_hi'], 'b920:msm_base');
  out.mc = runs('mc_base', ['mc_warm', 'mc_amplified'], 'b920:mc_base');
  out.mix20 = runs('mix_twenty', ['mix_twenty'], 'b920:mix_twenty');
  out.heapMB = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
    ? Math.round((performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1e6)
    : null;
  (self as unknown as Worker).postMessage(out);
};
