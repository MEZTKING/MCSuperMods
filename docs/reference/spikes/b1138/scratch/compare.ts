// Throwaway (B1138): a source Java world against a Java world that came back through Chunker.
// Reads the two count files and the two detail files of count-java.ts and writes what MSM's
// report would have to say: chunks, blocks by name, biomes, block entities (by id and one by one
// at the same position), entities by id, the player, the maps.
//
//   node compare.ts <source.json> <source-detail.json> <result.json> <result-detail.json> <out.json> [truth.json]
import { readFileSync, writeFileSync } from 'node:fs';

const [sourcePath, sourceDetailPath, resultPath, resultDetailPath, outPath, truthPath] = process.argv.slice(2) as string[];
const load = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const source = load(sourcePath as string);
const result = load(resultPath as string);
const sourceDetail = load(sourceDetailPath as string);
const resultDetail = load(resultDetailPath as string);
const truth = truthPath ? load(truthPath) : null;

type Counts = Record<string, number>;
function diffCounts(a: Counts, b: Counts) {
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const same: string[] = [];
  const lost: Counts = {};
  const gained: Counts = {};
  const changed: Record<string, [number, number]> = {};
  for (const k of keys) {
    const x = a[k] ?? 0;
    const y = b[k] ?? 0;
    if (x === y) same.push(k);
    else if (y === 0) lost[k] = x;
    else if (x === 0) gained[k] = y;
    else changed[k] = [x, y];
  }
  const sum = (c: Counts) => Object.values(c).reduce((p, q) => p + q, 0);
  return { kinds: keys.length, kindsSame: same.length, totalSource: sum(a), totalResult: sum(b), lost, gained, changed };
}

/** Every item stack inside a value, as `id xcount {component keys}`. */
function items(value: unknown, into: string[] = []): string[] {
  if (Array.isArray(value)) for (const v of value) items(v, into);
  else if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    const count = o.count ?? o.Count;
    if (typeof o.id === 'string' && typeof count === 'number' && !('x' in o && 'y' in o && 'z' in o)) {
      const components = o.components && typeof o.components === 'object' ? Object.keys(o.components as object).map((k) => k.replace('minecraft:', '')).sort() : o.tag && typeof o.tag === 'object' ? Object.keys(o.tag as object).sort() : [];
      into.push(`${o.id.replace('minecraft:', '')} x${count}${components.length ? ` {${components.join(',')}}` : ''}`);
    }
    for (const v of Object.values(o)) items(v, into);
  }
  return into;
}
function flatten(value: unknown, path = '', into: Record<string, string> = {}): Record<string, string> {
  if (Array.isArray(value)) value.forEach((v, i) => flatten(v, `${path}[${i}]`, into));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) flatten(v, path ? `${path}.${k}` : k, into);
  else into[path] = JSON.stringify(value);
  return into;
}
const IGNORE = /^(x|y|z|dim|keepPacked|components)$/;

const dims = [...new Set([...Object.keys(source.dimensions), ...Object.keys(result.dimensions)])].sort();
const byDimension: Record<string, unknown> = {};
for (const d of dims) {
  const s = source.dimensions[d] ?? { fullChunks: 0, blocks: {}, biomes: {}, blockEntities: {}, entities: {} };
  const r = result.dimensions[d] ?? { fullChunks: 0, blocks: {}, biomes: {}, blockEntities: {}, entities: {} };
  byDimension[d] = {
    chunks: { sourceAll: s.chunks ?? 0, sourceFinished: s.fullChunks, result: r.fullChunks, resultStatuses: r.chunkStatuses, resultDataVersions: r.chunkDataVersions },
    blocks: diffCounts(s.blocks, r.blocks),
    biomes: diffCounts(s.biomes, r.biomes),
    blockEntities: diffCounts(s.blockEntities, r.blockEntities),
    entities: diffCounts(s.entities, r.entities),
    structureStarts: { source: Object.keys(s.structureStarts ?? {}).length, result: Object.keys(r.structureStarts ?? {}).length },
  };
}

// Block entities one by one.
const key = (b: { dim: string; x: number; y: number; z: number }) => `${b.dim} ${b.x} ${b.y} ${b.z}`;
const back = new Map<string, Record<string, unknown>>(resultDetail.blockEntities.map((b: { dim: string; x: number; y: number; z: number }) => [key(b), b]));
const labels = new Map<string, string>();
if (truth) for (const label of Object.keys(truth.readBack)) labels.set(`overworld ${label.split(' @ ')[1]}`, label.split(' @ ')[0] as string);
const one: unknown[] = [];
let sameItems = 0;
let withItems = 0;
for (const b of sourceDetail.blockEntities as Record<string, unknown>[]) {
  const k = key(b as never);
  const r = back.get(k);
  back.delete(k);
  const a = items(b).sort();
  const c = r ? items(r).sort() : [];
  if (a.length) {
    withItems++;
    if (JSON.stringify(a) === JSON.stringify(c)) sameItems++;
  }
  const fa = flatten(b);
  const fb = r ? flatten(r) : {};
  const lostPaths = Object.keys(fa).filter((p) => !(p in fb) && !IGNORE.test(p));
  const changedPaths = Object.keys(fa).filter((p) => p in fb && fa[p] !== fb[p] && !IGNORE.test(p)).map((p) => `${p}: ${fa[p]} -> ${fb[p]}`);
  const newPaths = Object.keys(fb).filter((p) => !(p in fa) && !IGNORE.test(p));
  one.push({ at: k, label: labels.get(k), id: b.id, back: r ? r.id : null, itemsSource: a, itemsBack: JSON.stringify(a) === JSON.stringify(c) ? 'the same' : c, lostPaths, changedPaths, newPaths });
}
const appeared = [...back.values()].map((b) => ({ at: key(b as never), id: b.id }));

const exhibits = (one as { label?: string }[]).filter((o) => o.label);
const out = {
  source: source.world,
  result: result.world,
  layoutOfResult: result.layout,
  level: { source: source.level, result: result.level },
  totals: { source: source.totals, result: result.totals },
  byDimension,
  blockEntitiesOneByOne: { source: sourceDetail.blockEntities.length, cameBack: one.filter((o) => (o as { back: unknown }).back !== null).length, withItems, itemsTheSame: sameItems, appearedOnlyInResult: appeared },
  exhibits,
  naturalBlockEntities: (one as { label?: string }[]).filter((o) => !o.label),
  players: { source: source.players, result: result.players, levelDatPlayerInResult: result.level?.hasPlayer },
  maps: { source: source.maps, result: result.maps },
};
writeFileSync(outPath as string, `${JSON.stringify(out, null, 1)}\n`);
for (const [d, v] of Object.entries(byDimension) as [string, any][]) {
  console.log(`${d}: chunks ${v.chunks.sourceFinished} -> ${v.chunks.result}; blocks ${v.blocks.kindsSame}/${v.blocks.kinds} names with the same count (lost ${Object.keys(v.blocks.lost).length}, gained ${Object.keys(v.blocks.gained).length}, changed ${Object.keys(v.blocks.changed).length}); block entities ${v.blockEntities.totalSource} -> ${v.blockEntities.totalResult}; entities ${v.entities.totalSource} -> ${v.entities.totalResult}; biomes ${v.biomes.kindsSame}/${v.biomes.kinds}`);
}
console.log(`block entities one by one: ${out.blockEntitiesOneByOne.cameBack}/${out.blockEntitiesOneByOne.source} back; items the same in ${sameItems}/${withItems}`);
