// Throwaway (B1138): what a Java world holds, for the comparison MSM's report (ADR 0146 D6) needs:
// per dimension the chunks, blocks by name, biomes, block entities by id and entities by id; the
// players, the maps and level.dat's main facts. Reads the 26.x layout (dimensions/minecraft/<dim>/,
// players/data, data/minecraft/maps) and the layout before it (region, DIM-1, DIM1, playerdata,
// data/map_<n>.dat), since Chunker writes whichever the output version uses.
//
//   node --import ./register.mjs count-java.ts <world dir> <out.json> [--detail <detail.json>] [--zlib node|fflate]
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateSync, gunzipSync } from 'node:zlib';
import { NbtFile, type NbtCompound, type NbtTag } from 'deepslate/nbt';
import { decompressChunk, fflateInflate, REGION_SECTOR_BYTES, type Inflate } from '../../../../../packages/interop/src/world/region.ts';
import { blockStateString } from '../../../../../packages/interop/src/world/chunk.ts';
import { readNbt } from './nbtdump.ts';

const args = process.argv.slice(2);
const world = args[0] as string;
const out = args[1] as string;
const detailPath = args.includes('--detail') ? (args[args.indexOf('--detail') + 1] as string) : null;
const useNode = args.includes('--zlib') ? args[args.indexOf('--zlib') + 1] === 'node' : true;
const inflate: Inflate = useNode ? (data, format) => new Uint8Array(format === 'gzip' ? gunzipSync(data) : inflateSync(data)) : fflateInflate;

const json = (tag: NbtTag): unknown => JSON.parse(JSON.stringify(tag.toSimplifiedJson(), (_, v) => (typeof v === 'bigint' ? String(v) : v)));
const bump = (map: Record<string, number>, key: string, by = 1) => {
  map[key] = (map[key] ?? 0) + by;
};
const sorted = (map: Record<string, number>) => Object.fromEntries(Object.entries(map).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

function* chunksOf(regionDir: string): Generator<NbtCompound> {
  if (!existsSync(regionDir)) return;
  for (const file of readdirSync(regionDir).sort()) {
    if (!file.endsWith('.mca')) continue;
    const region = new Uint8Array(readFileSync(`${regionDir}/${file}`));
    if (region.length < 2 * REGION_SECTOR_BYTES) continue;
    const view = new DataView(region.buffer, region.byteOffset, region.byteLength);
    for (let i = 0; i < 1024; i++) {
      const location = view.getUint32(i * 4);
      if (location === 0) continue;
      const start = (location >>> 8) * REGION_SECTOR_BYTES;
      const length = view.getUint32(start);
      if (length === 0) continue;
      const type = view.getUint8(start + 4);
      const raw = decompressChunk(type & 0x7f, region.subarray(start + 5, start + 4 + length), inflate);
      yield NbtFile.read(raw, { compression: 'none' }).root;
    }
  }
}

const UNFINISHED = new Set(['empty', 'structure_starts', 'structure_references', 'biomes', 'noise_biomes', 'noise', 'surface', 'carvers', 'liquid_carvers', 'terrain']);

interface DimensionCount {
  /** Every chunk in the region files. */
  chunks: number;
  /**
   * Chunks Chunker 1.21.0 converts: every status but the nine its JavaColumnReader lists as
   * unfinished (empty to terrain). Only these are counted below. It reads `Status`; a 26.4
   * snapshot chunk says `status`, which this counter reads too (Chunker does not).
   */
  fullChunks: number;
  chunkDataVersions: Record<string, number>;
  chunkStatuses: Record<string, number>;
  sections: number;
  blocks: Record<string, number>;
  blockStates: number;
  biomes: Record<string, number>;
  blockEntities: Record<string, number>;
  entityChunks: number;
  entities: Record<string, number>;
  structureStarts: Record<string, number>;
}

function countSection(section: NbtCompound, blocks: Record<string, number>, states: Set<string>): boolean {
  const bs = section.get('block_states');
  if (!bs?.isCompound()) return false;
  const paletteTag = bs.get('palette');
  if (!paletteTag?.isList()) return false;
  const palette = paletteTag.getItems().map((e) => blockStateString(e));
  for (const p of palette) states.add(p);
  const names = palette.map((p) => p.replace(/\[.*$/, ''));
  if (palette.length === 1) {
    bump(blocks, names[0] as string, 4096);
    return true;
  }
  const dataTag = bs.get('data');
  if (!dataTag?.isLongArray()) return false;
  const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
  const perLong = Math.floor(64 / bits);
  const mask = (1 << bits) - 1;
  const counts = new Uint32Array(palette.length);
  const longs = dataTag.getItems();
  let left = 4096;
  for (let l = 0; l < longs.length && left > 0; l++) {
    const [hi, lo] = (longs[l] as { getAsPair(): [number, number] }).getAsPair();
    for (let k = 0; k < perLong && left > 0; k++, left--) {
      const offset = k * bits;
      const v = offset >= 32 ? (hi >>> (offset - 32)) & mask : offset + bits <= 32 ? (lo >>> offset) & mask : ((lo >>> offset) | (hi << (32 - offset))) & mask;
      counts[v] = (counts[v] ?? 0) + 1;
    }
  }
  for (let i = 0; i < palette.length; i++) if (counts[i]) bump(blocks, names[i] as string, counts[i]);
  return true;
}

function countBiomes(section: NbtCompound, biomes: Record<string, number>): void {
  const b = section.get('biomes');
  if (!b?.isCompound()) return;
  const paletteTag = b.get('palette');
  if (!paletteTag?.isList()) return;
  const palette = paletteTag.getItems().map((e) => e.getAsString());
  if (palette.length === 1) return bump(biomes, palette[0] as string, 64);
  const dataTag = b.get('data');
  if (!dataTag?.isLongArray()) return;
  const bits = Math.ceil(Math.log2(palette.length));
  const perLong = Math.floor(64 / bits);
  const mask = (1 << bits) - 1;
  // 26.3 keeps one entry a 4 x 4 x 4 cell (64 a section); 26.4-snapshot-7 keeps one a block (4,096
  // a section, seen as 64 longs for a two-entry palette). Counted in cells either way, so a block
  // entry weighs 1/64.
  const longs = dataTag.getItems();
  const entries = longs.length > Math.ceil(64 / perLong) ? 4096 : 64;
  if (entries === 4096) blockBiomeSections++;
  const weight = 64 / entries;
  let left = entries;
  for (const long of longs) {
    const [hi, lo] = (long as { getAsPair(): [number, number] }).getAsPair();
    for (let k = 0; k < perLong && left > 0; k++, left--) {
      const offset = k * bits;
      const v = offset >= 32 ? (hi >>> (offset - 32)) & mask : offset + bits <= 32 ? (lo >>> offset) & mask : ((lo >>> offset) | (hi << (32 - offset))) & mask;
      bump(biomes, palette[v] ?? '?', weight);
    }
  }
}
/** Sections whose biomes are stored one entry a block (26.4-snapshot-7), over the whole run. */
let blockBiomeSections = 0;

const detail: { blockEntities: unknown[]; entities: unknown[] } = { blockEntities: [], entities: [] };

function countEntity(entity: NbtCompound, into: Record<string, number>, dim: string): void {
  bump(into, entity.getString('id'));
  if (detailPath) detail.entities.push({ dim, ...(json(entity) as object) });
  const passengers = entity.get('Passengers');
  if (passengers?.isList()) for (const p of passengers.getItems()) if (p.isCompound()) countEntity(p, into, dim);
}

function countDimension(dim: string, base: string): DimensionCount | null {
  if (!existsSync(`${base}/region`)) return null;
  const c: DimensionCount = { chunks: 0, fullChunks: 0, chunkDataVersions: {}, chunkStatuses: {}, sections: 0, blocks: {}, blockStates: 0, biomes: {}, blockEntities: {}, entityChunks: 0, entities: {}, structureStarts: {} };
  const states = new Set<string>();
  for (const chunk of chunksOf(`${base}/region`)) {
    c.chunks++;
    bump(c.chunkDataVersions, String(chunk.getNumber('DataVersion')));
    const status = chunk.hasString('Status') ? chunk.getString('Status') : chunk.hasString('status') ? chunk.getString('status') : '(none)';
    bump(c.chunkStatuses, status);
    if (UNFINISHED.has(status.replace('minecraft:', ''))) continue;
    c.fullChunks++;
    const sections = chunk.get('sections');
    if (sections?.isList()) {
      for (const s of sections.getItems()) {
        if (!s.isCompound()) continue;
        if (countSection(s, c.blocks, states)) c.sections++;
        countBiomes(s, c.biomes);
      }
    }
    const bes = chunk.get('block_entities');
    if (bes?.isList()) {
      for (const be of bes.getItems()) {
        if (!be.isCompound()) continue;
        bump(c.blockEntities, be.getString('id'));
        if (detailPath) detail.blockEntities.push({ dim, ...(json(be) as object) });
      }
    }
    // Entities stored in the chunk itself (before 1.17, and what some tools write).
    const inChunk = chunk.get('Entities') ?? chunk.get('entities');
    if (inChunk?.isList()) for (const e of inChunk.getItems()) if (e.isCompound()) countEntity(e, c.entities, dim);
    const structures = chunk.get('structures');
    if (structures?.isCompound()) {
      const starts = structures.get('starts');
      if (starts?.isCompound()) for (const k of starts.keys()) bump(c.structureStarts, k);
    }
  }
  for (const chunk of chunksOf(`${base}/entities`)) {
    c.entityChunks++;
    const list = chunk.get('Entities');
    if (list?.isList()) for (const e of list.getItems()) if (e.isCompound()) countEntity(e, c.entities, dim);
  }
  c.blockStates = states.size;
  c.blocks = sorted(c.blocks);
  c.biomes = sorted(c.biomes);
  c.blockEntities = sorted(c.blockEntities);
  c.entities = sorted(c.entities);
  c.structureStarts = sorted(c.structureStarts);
  return c;
}

const started = Date.now();
const modern = existsSync(`${world}/dimensions/minecraft`);
const dims: Record<string, string> = modern
  ? Object.fromEntries(readdirSync(`${world}/dimensions/minecraft`).map((d) => [d, `${world}/dimensions/minecraft/${d}`]))
  : { overworld: world, the_nether: `${world}/DIM-1`, the_end: `${world}/DIM1` };
const dimensions: Record<string, DimensionCount> = {};
for (const [name, base] of Object.entries(dims)) {
  const c = countDimension(name, base);
  if (c) dimensions[name] = c;
}

// Players.
const players: unknown[] = [];
for (const folder of [`${world}/players/data`, `${world}/playerdata`]) {
  if (!existsSync(folder)) continue;
  for (const file of readdirSync(folder)) {
    if (!file.endsWith('.dat')) continue;
    const p = readNbt(`${folder}/${file}`);
    const list = (key: string) => (p.get(key)?.isList() ? (p.getList(key).getItems() as NbtCompound[]) : []);
    players.push({
      file: `${folder.slice(world.length + 1)}/${file}`,
      pos: json(p.get('Pos') as NbtTag),
      dimension: p.has('Dimension') ? json(p.get('Dimension') as NbtTag) : null,
      gameType: p.has('playerGameType') ? p.getNumber('playerGameType') : null,
      inventory: list('Inventory').map((i) => json(i)),
      equipment: p.has('equipment') ? json(p.get('equipment') as NbtTag) : null,
      enderItems: list('EnderItems').map((i) => json(i)),
      respawn: p.has('respawn') ? json(p.get('respawn') as NbtTag) : null,
      xpLevel: p.has('XpLevel') ? p.getNumber('XpLevel') : null,
      effects: list('active_effects').length,
      keys: [...p.keys()].sort(),
    });
  }
}

// Maps.
const maps: unknown[] = [];
for (const folder of [`${world}/data/minecraft/maps`, `${world}/data`]) {
  if (!existsSync(folder)) continue;
  for (const file of readdirSync(folder).sort()) {
    if (!/^(map_)?\d+\.dat$/.test(file)) continue;
    const m = readNbt(`${folder}/${file}`);
    const data = m.getCompound('data');
    const colors = data.has('colors') ? (data.get('colors') as NbtTag).toSimplifiedJson() as number[] : [];
    const distinct = new Set(colors);
    maps.push({
      file: `${folder.slice(world.length + 1)}/${file}`,
      dataVersion: m.has('DataVersion') ? m.getNumber('DataVersion') : null,
      keys: [...data.keys()].sort(),
      scale: data.has('scale') ? data.getNumber('scale') : null,
      dimension: data.has('dimension') ? json(data.get('dimension') as NbtTag) : null,
      xCenter: data.getNumber('xCenter'),
      zCenter: data.getNumber('zCenter'),
      locked: data.has('locked') ? data.getNumber('locked') : null,
      colours: colors.length,
      coloursNotZero: colors.filter((c) => c !== 0).length,
      distinctColours: distinct.size,
      colourSum: colors.reduce((a, b) => a + (b & 0xff), 0),
    });
  }
}

// level.dat.
let level: unknown = null;
if (existsSync(`${world}/level.dat`)) {
  const d = readNbt(`${world}/level.dat`).getCompound('Data');
  const pick = (k: string) => (d.has(k) ? json(d.get(k) as NbtTag) : undefined);
  level = {
    keys: [...d.keys()].sort(),
    LevelName: pick('LevelName'),
    DataVersion: pick('DataVersion'),
    Version: pick('Version'),
    spawn: pick('spawn') ?? { SpawnX: pick('SpawnX'), SpawnY: pick('SpawnY'), SpawnZ: pick('SpawnZ') },
    GameType: pick('GameType'),
    difficulty: pick('difficulty_settings') ?? pick('Difficulty'),
    Time: pick('Time'),
    DayTime: pick('DayTime'),
    hasPlayer: d.has('Player'),
    singleplayer_uuid: pick('singleplayer_uuid'),
    seed: pick('WorldGenSettings') ? (pick('WorldGenSettings') as { seed?: unknown }).seed : undefined,
    gameRules: d.has('GameRules') ? [...d.getCompound('GameRules').keys()].length : d.has('game_rules') ? [...d.getCompound('game_rules').keys()].length : undefined,
  };
}
const extra: Record<string, unknown> = {};
for (const [name, path] of Object.entries({ worldGenSettings: `${world}/data/minecraft/world_gen_settings.dat`, gameRules: `${world}/data/minecraft/game_rules.dat`, weather: `${world}/data/minecraft/weather.dat`, clocks: `${world}/data/minecraft/world_clocks.dat` })) {
  if (existsSync(path)) extra[name] = json(readNbt(path));
}

const total = (pick: (d: DimensionCount) => Record<string, number>) => Object.values(dimensions).reduce((a, d) => a + Object.values(pick(d)).reduce((x, y) => x + y, 0), 0);
const result = {
  world: world.split('/').slice(-2).join('/'),
  layout: modern ? '26.x (dimensions/minecraft/<dimension>/)' : 'before 26.1 (region, DIM-1, DIM1)',
  seconds: 0,
  blockBiomeSections: 0,
  totals: {
    chunks: Object.values(dimensions).reduce((a, d) => a + d.chunks, 0),
    fullChunks: Object.values(dimensions).reduce((a, d) => a + d.fullChunks, 0),
    blockEntities: total((d) => d.blockEntities),
    entities: total((d) => d.entities),
    players: players.length,
    maps: maps.length,
  },
  level,
  extra,
  players,
  maps,
  dimensions,
};
result.seconds = (Date.now() - started) / 1000;
result.blockBiomeSections = blockBiomeSections;
writeFileSync(out, `${JSON.stringify(result, null, 1)}\n`);
if (detailPath) writeFileSync(detailPath, `${JSON.stringify(detail, null, 1)}\n`);
console.log(`${world}: ${result.totals.chunks} chunks (${result.totals.fullChunks} finished), ${result.totals.blockEntities} block entities, ${result.totals.entities} entities, ${players.length} players, ${maps.length} maps in ${result.seconds} s (${Math.round(process.memoryUsage().rss / 1048576)} MB)`);
