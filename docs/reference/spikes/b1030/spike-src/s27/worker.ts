/**
 * B1030 S27: today's Side cut, full Height pass and Try it ground on Blank, and the carver prototype's cost on each,
 * in a Web Worker (B920 S9's harness). Bundled with esbuild (iife), started from a blob: URL in Electron.
 */
import { buildColumns, createTerrainWorld, sampleHeights, sampleSlice, type WorldgenFileMap } from '../../../../../../packages/terrain/src';
import { carveChunk, DEFAULT_TUNING, forgetWalks, type Json } from '../carver-proto/proto';

type Input = { vanilla: WorldgenFileMap; project: WorldgenFileMap; carvers: { [key: string]: Json }[] };
const FACTS = { dataFolders: [], approximate: [] } as const;
const median = (f: () => void, n = 3): number => {
  const t: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = performance.now();
    f();
    t.push(performance.now() - a);
  }
  t.sort((x, y) => x - y);
  return Math.round((t[Math.floor(n / 2)] as number) * 10) / 10;
};
self.onmessage = (e: MessageEvent<Input>) => {
  const { vanilla, project, carvers } = e.data;
  const out: Record<string, unknown> = {};
  const tuning = { ...DEFAULT_TUNING, caveSteps: Number((self as unknown as { CAVE?: number }).CAVE ?? 100) };
  const a = performance.now();
  const make = (seed: number) =>
    createTerrainWorld({ files: { vanilla, project }, source: { preset: 'b1030ow:c_blank', dimension: 'minecraft:overworld' }, seed: BigInt(seed), facts: FACTS });
  let world = make(0);
  out.worldMs = Math.round(performance.now() - a);
  /** The median of three first calls, each on a fresh world of another seed (nothing of the land kept). */
  let seed = 100;
  const fresh = (f: (w: ReturnType<typeof make>) => void): number =>
    median(() => {
      world = make(seed++);
      f(world);
    });
  // The view at zoom 4 (the default): the cut 1,088 blocks at step 4, rows every 2nd block; the Height map's fine
  // pass at step 8 over the same square; Try it's ground 48 x 32 x 48 (3 x 3 chunks).
  const cut = { axis: 'x' as const, at: 8, from: -544, to: 544, step: 4, yStep: 2 };
  const square = { x0: -544, z0: -544, width: 1088, depth: 1088, step: 8 };
  sampleSlice(world, cut);
  out.sideCutMs = fresh((w) => sampleSlice(w, cut));
  out.heightFineMs = fresh((w) => sampleHeights(w, square, 'surface'));
  const win = { x0: -16, z0: -16, y0: 40, sizeX: 48, sizeY: 32, sizeZ: 48 };
  out.groundSurfaceMs = fresh((w) => buildColumns(w, win, 'surface'));
  out.groundFeaturesMs = fresh((w) => buildColumns(w, win, 'features'));
  // The prototype: one chunk's carving, its cells kept only where the land is solid (a stand-in: below y 60).
  const before = { minY: -64, height: 384, before: (_x: number, y: number, _z: number) => (y < 60 ? 0 : 3) };
  type Win = Parameters<typeof carveChunk>[6];
  /** Cold: no source chunk's walk kept (a new seed or design); warm: the walks kept (a moved view, a new window). */
  const chunks = (list: [number, number][], window?: Win, warm = false) => () => {
    if (!warm) forgetWalks();
    for (const [cx, cz] of list) carveChunk(0, cx, cz, before, () => carvers, tuning, window);
  };
  const line: [number, number][] = [];
  for (let cx = -34; cx < 34; cx++) line.push([cx, 0]);
  const ground: [number, number][] = [];
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) ground.push([cx, cz]);
  const block: [number, number][] = [];
  for (let cx = -8; cx <= 8; cx++) for (let cz = -8; cz <= 8; cz++) block.push([cx, cz]);
  out.protoCutChunks = line.length;
  out.protoCutMs = median(chunks(line));
  out.protoGroundMs = median(chunks(ground));
  // Only the cells the view shows: the cut's plane (z 8), the ground's 32 rows.
  out.protoCutPlaneMs = median(chunks(line, { x0: -544, x1: 544, y0: -64, y1: 320, z0: 8, z1: 8 }));
  out.protoGroundWindowMs = median(chunks(ground, { x0: -16, x1: 31, y0: 40, y1: 71, z0: -16, z1: 31 }));
  out.protoCutPlaneWarmMs = median(chunks(line, { x0: -544, x1: 544, y0: -64, y1: 320, z0: 8, z1: 8 }, true));
  const b = median(chunks(block), 1);
  out.protoMsPerChunk = Math.round((b / block.length) * 100) / 100;
  out.protoHeightPassChunks = 68 * 68;
  out.protoHeightPassMsEstimate = Math.round((b / block.length) * 68 * 68);
  const grid: [number, number][] = [];
  for (let cx = -34; cx < 34; cx++) for (let cz = -34; cz < 34; cz++) grid.push([cx, cz]);
  out.protoHeightPassMs = median(chunks(grid, { x0: -544, x1: 544, y0: 40, y1: 320, z0: -544, z1: 544 }), 1);
  (self as unknown as Worker).postMessage(out);
};
