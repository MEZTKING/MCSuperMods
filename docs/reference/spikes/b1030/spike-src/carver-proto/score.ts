/**
 * B1030 S25 (throwaway): scores the prototype against S24's ground truth. For every chunk whose cells the GameTest
 * kept (raw carvers job files, with the twin's classes before carving), the prototype carves the same chunk and the
 * two cell sets are compared: the cell match (carved in both over carved in either), the per-chunk carved share,
 * the fill (lava, water, air) of the cells both carve. `--calibrate` searches the walk lengths on the given files.
 *
 *   node score.ts <jar> <lavaAbove> [--calibrate] <raw carvers job json>...
 *
 * The carver files are read from the user's jar at run time (never committed).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { type ChunkCells, carveChunk, DEFAULT_TUNING, type Json, type Tuning } from './proto.ts';

type Obj = { [key: string]: Json };
const args = process.argv.slice(2);
const jar = args.shift() as string;
const lavaAbove = Number(args.shift());
const calibrate = args[0] === '--calibrate';
if (calibrate) args.shift();

const carverFile = (id: string): Obj =>
  JSON.parse(execFileSync('unzip', ['-p', jar, `data/minecraft/worldgen/carver/${id.split(':')[1]}.json`], { encoding: 'utf8' }));
const OVERWORLD = ['minecraft:cave', 'minecraft:cave_extra_underground', 'minecraft:canyon'].map(carverFile);
const NETHER = [carverFile('minecraft:nether_cave')];

interface ChunkTruth {
  key: string;
  seed: number;
  cx: number;
  cz: number;
  minY: number;
  height: number;
  game: Map<number, number>;
  pre: Uint8Array; // (lx * 16 + lz) * height + (y - minY)
}

function load(path: string): { source: string; chunks: ChunkTruth[] } {
  const job = JSON.parse(readFileSync(path, 'utf8'));
  const chunks: ChunkTruth[] = [];
  for (const [seedText, one] of Object.entries(job.seeds as Record<string, Obj>)) {
    const minY = one.minY as number;
    const height = one.height as number;
    for (const [key, c] of Object.entries(one.chunks as Record<string, Obj>)) {
      if (!c.pre) continue;
      const [cx, cz] = key.split(',').map(Number) as [number, number];
      const pre = new Uint8Array(256 * height);
      const p = c.pre as number[];
      let col = 0;
      let y = 0;
      for (let i = 0; i < p.length; ) {
        if (p[i] === -1) {
          col++;
          y = 0;
          i++;
          continue;
        }
        const cls = p[i] as number;
        const len = p[i + 1] as number;
        pre.fill(cls, col * height + y, col * height + y + len);
        y += len;
        i += 2;
      }
      const game = new Map<number, number>();
      const runs = c.runs as number[];
      for (let i = 0; i < runs.length; i += 5) {
        const [column, y0, len, , to] = runs.slice(i, i + 5) as [number, number, number, number, number];
        for (let k = 0; k < len; k++) game.set(column * height + (y0 - minY) + k, to);
      }
      // Seeds above 2^53 lose precision as numbers; the prototype's stream only needs a stable key.
      chunks.push({ key, seed: Number(seedText), cx, cz, minY, height, game, pre });
    }
  }
  return { source: job.source as string, chunks };
}

function run(chunks: ChunkTruth[], carvers: readonly Obj[], tuning: Tuning) {
  let both = 0;
  let either = 0;
  let fillSame = 0;
  const shares: [number, number][] = [];
  const t0 = performance.now();
  for (const ch of chunks) {
    const cells: ChunkCells = {
      minY: ch.minY,
      height: ch.height,
      before: (lx, y, lz) => ch.pre[(lx * 16 + lz) * ch.height + (y - ch.minY)] as number,
    };
    const proto = carveChunk(ch.seed, ch.cx, ch.cz, cells, () => carvers, tuning);
    for (const [k, v] of proto) {
      if (ch.game.has(k)) {
        both++;
        if (ch.game.get(k) === v) fillSame++;
      }
    }
    either += ch.game.size + proto.size - [...proto.keys()].filter((k) => ch.game.has(k)).length;
    const total = 256 * ch.height;
    shares.push([ch.game.size / total, proto.size / total]);
  }
  const ms = (performance.now() - t0) / chunks.length;
  const mean = (i: 0 | 1) => shares.reduce((a, s) => a + s[i], 0) / shares.length;
  const q = (i: 0 | 1, p: number) => {
    const v = shares.map((s) => s[i]).sort((a, b) => a - b);
    return v[Math.min(v.length - 1, Math.round(p * (v.length - 1)))] as number;
  };
  const mg = mean(0);
  const mp = mean(1);
  let cov = 0;
  let vg = 0;
  let vp = 0;
  for (const [g, p] of shares) {
    cov += (g - mg) * (p - mp);
    vg += (g - mg) ** 2;
    vp += (p - mp) ** 2;
  }
  const r4 = (x: number) => Math.round(x * 1e5) / 1e5;
  return {
    chunks: chunks.length,
    cellMatch: r4(either ? both / either : 1),
    fillAgreementOfShared: r4(both ? fillSame / both : 1),
    gameShare: { mean: r4(mg), p50: r4(q(0, 0.5)), p90: r4(q(0, 0.9)) },
    protoShare: { mean: r4(mp), p50: r4(q(1, 0.5)), p90: r4(q(1, 0.9)) },
    shareCorrelation: r4(vg && vp ? cov / Math.sqrt(vg * vp) : 0),
    protoMsPerChunk: Math.round(ms * 100) / 100,
  };
}

const sets = args.map(load);
const results: Record<string, unknown> = {};
let tuning: Tuning = { ...DEFAULT_TUNING, lavaAbove };
if (calibrate) {
  const all = sets.flatMap((s) => s.chunks);
  const carvers = sets[0]?.source.includes('nether') ? NETHER : OVERWORLD;
  let best = { err: Infinity, caveSteps: 0, canyonSteps: 0 };
  for (const caveSteps of [40, 60, 80, 100, 120, 140]) {
    for (const canyonSteps of [60, 90, 120]) {
      const t: Tuning = { ...tuning, caveSteps, canyonSteps };
      const res = run(all, carvers, t);
      const err = Math.abs(res.protoShare.mean - res.gameShare.mean) / res.gameShare.mean + Math.abs(res.protoShare.p90 - res.gameShare.p90) / res.gameShare.p90;
      if (err < best.err) best = { err, caveSteps, canyonSteps };
    }
  }
  tuning = { ...tuning, caveSteps: best.caveSteps, canyonSteps: best.canyonSteps };
  results.calibrated = best;
}
for (const s of sets) {
  const carvers = s.source.includes('nether') ? NETHER : OVERWORLD;
  results[s.source] = run(s.chunks, carvers, tuning);
}
results.tuning = tuning;
console.log(JSON.stringify(results, null, 1));
