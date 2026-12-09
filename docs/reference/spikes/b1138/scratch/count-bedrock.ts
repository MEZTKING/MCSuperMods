// Throwaway (B1138): what a Bedrock world holds, from DumpDb.java's flat file and the world's
// level.dat: per dimension the chunks, blocks by name (first layer; the second, water, layer apart),
// block entities by id and entities by identifier; the local player, the maps, every other key.
// B1139 owns the real reader's design; this one only counts.
//
//   node count-bedrock.ts <world dir> <dump file> <out.json> [--detail <detail.json>]
import { openSync, readSync, closeSync, readFileSync, writeFileSync, fstatSync } from 'node:fs';

const args = process.argv.slice(2);
const [world, dump, out] = args as [string, string, string];
const detailPath = args.includes('--detail') ? (args[args.indexOf('--detail') + 1] as string) : null;

// --- little-endian NBT ----------------------------------------------------------------------
class Reader {
  at = 0;
  b: Buffer;
  constructor(b: Buffer) {
    this.b = b;
  }
  u8() { return this.b[this.at++] as number; }
  i16() { const v = this.b.readInt16LE(this.at); this.at += 2; return v; }
  i32() { const v = this.b.readInt32LE(this.at); this.at += 4; return v; }
  i64() { const v = this.b.readBigInt64LE(this.at); this.at += 8; return v; }
  f32() { const v = this.b.readFloatLE(this.at); this.at += 4; return v; }
  f64() { const v = this.b.readDoubleLE(this.at); this.at += 8; return v; }
  str() { const n = this.b.readUInt16LE(this.at); this.at += 2; const s = this.b.toString('utf8', this.at, this.at + n); this.at += n; return s; }
}
type Nbt = unknown;
function payload(r: Reader, type: number): Nbt {
  switch (type) {
    case 1: return r.b.readInt8(r.at++);
    case 2: return r.i16();
    case 3: return r.i32();
    case 4: return String(r.i64());
    case 5: return r.f32();
    case 6: return r.f64();
    case 7: { const n = r.i32(); const a = r.b.subarray(r.at, r.at + n); r.at += n; return { byteArray: n, sum: a.reduce((x, y) => x + y, 0), notZero: a.filter((x) => x !== 0).length }; }
    case 8: return r.str();
    case 9: { const t = r.u8(); const n = r.i32(); const a: Nbt[] = []; for (let i = 0; i < n; i++) a.push(payload(r, t)); return a; }
    case 10: { const o: Record<string, Nbt> = {}; for (;;) { const t = r.u8(); if (t === 0) break; const k = r.str(); o[k] = payload(r, t); } return o; }
    case 11: { const n = r.i32(); const a: number[] = []; for (let i = 0; i < n; i++) a.push(r.i32()); return a; }
    case 12: { const n = r.i32(); const a: string[] = []; for (let i = 0; i < n; i++) a.push(String(r.i64())); return a; }
    default: throw new Error(`NBT type ${type}`);
  }
}
function readNamed(r: Reader): Record<string, Nbt> {
  const t = r.u8();
  if (t !== 10) throw new Error(`root type ${t}`);
  r.str();
  return payload(r, 10) as Record<string, Nbt>;
}
function readAll(b: Buffer): Record<string, Nbt>[] {
  const r = new Reader(b);
  const list: Record<string, Nbt>[] = [];
  while (r.at < b.length) list.push(readNamed(r));
  return list;
}

// --- counting -------------------------------------------------------------------------------
const bump = (map: Record<string, number>, key: string, by = 1) => { map[key] = (map[key] ?? 0) + by; };
const sorted = (map: Record<string, number>) => Object.fromEntries(Object.entries(map).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
interface Dim { chunks: Set<string>; subChunks: number; subChunkVersions: Record<string, number>; blocks: Record<string, number>; secondLayer: Record<string, number>; states: Set<string>; blockEntities: Record<string, number>; entities: Record<string, number>; tags: Record<string, number> }
const dims: Record<string, Dim> = {};
const dim = (id: number): Dim => (dims[id] ??= { chunks: new Set(), subChunks: 0, subChunkVersions: {}, blocks: {}, secondLayer: {}, states: new Set(), blockEntities: {}, entities: {}, tags: {} });
const DIM_NAMES: Record<string, string> = { 0: 'overworld', 1: 'the_nether', 2: 'the_end' };
const otherKeys: Record<string, number> = {};
const detail: { blockEntities: unknown[]; entities: unknown[]; player: unknown; maps: unknown[]; other: Record<string, unknown> } = { blockEntities: [], entities: [], player: null, maps: [], other: {} };
const maps: unknown[] = [];
let localPlayer: unknown = null;
const players: string[] = [];
const digp = new Map<string, number>(); // actor id (hex) -> dimension
const actors: { id: string; nbt: Record<string, Nbt> }[] = [];

function subChunk(d: Dim, value: Buffer): void {
  const r = new Reader(value);
  const version = r.u8();
  bump(d.subChunkVersions, String(version));
  let layers = 1;
  if (version === 8 || version === 9) {
    layers = r.u8();
    if (version === 9) r.u8();
  } else if (version !== 1) return;
  d.subChunks++;
  for (let layer = 0; layer < layers; layer++) {
    const header = r.u8();
    const bits = header >> 1;
    let counts: Uint32Array;
    if (bits === 0) {
      counts = new Uint32Array(1);
      counts[0] = 4096;
    } else {
      const perWord = Math.floor(32 / bits);
      const words = Math.ceil(4096 / perWord);
      const mask = (1 << bits) - 1;
      counts = new Uint32Array(1 << bits);
      let left = 4096;
      for (let w = 0; w < words; w++) {
        const word = r.b.readUInt32LE(r.at);
        r.at += 4;
        for (let k = 0; k < perWord && left > 0; k++, left--) counts[(word >>> (k * bits)) & mask]!++;
      }
    }
    const paletteSize = bits === 0 ? 1 : r.i32();
    for (let i = 0; i < paletteSize; i++) {
      const entry = readNamed(r);
      const name = String(entry.name);
      const states = entry.states as Record<string, Nbt> | undefined;
      const key = states && Object.keys(states).length ? `${name}[${Object.entries(states).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join(',')}]` : name;
      if (layer === 0) d.states.add(key);
      if (counts[i]) bump(layer === 0 ? d.blocks : d.secondLayer, name, counts[i]);
    }
  }
}

const TAG_NAMES: Record<number, string> = { 43: 'Data3D', 44: 'Version', 45: 'Data2D', 46: 'Data2DLegacy', 47: 'SubChunkPrefix', 48: 'LegacyTerrain', 49: 'BlockEntity', 50: 'Entity', 51: 'PendingTicks', 52: 'LegacyBlockExtraData', 53: 'BiomeState', 54: 'FinalizedState', 55: 'ConversionData', 56: 'BorderBlocks', 57: 'HardcodedSpawners', 58: 'RandomTicks', 59: 'Checksums', 61: 'MetaDataHash', 62: 'GeneratedPreCavesAndCliffsBlending', 63: 'BlendingBiomeHeight', 64: 'BlendingData', 65: 'ActorDigestVersion', 118: 'LegacyVersion', 119: 'AABBVolumes' };

function handle(key: Buffer, value: Buffer): void {
  const text = key.toString('latin1');
  if (text.startsWith('actorprefix')) {
    actors.push({ id: key.subarray(11).toString('hex'), nbt: readNamed(new Reader(value)) });
    return;
  }
  if (text.startsWith('digp')) {
    const d = key.length >= 16 ? key.readInt32LE(12) : 0;
    for (let i = 0; i + 8 <= value.length; i += 8) digp.set(value.subarray(i, i + 8).toString('hex'), d);
    bump(otherKeys, 'digp');
    return;
  }
  if (text === '~local_player') {
    localPlayer = readNamed(new Reader(value));
    return;
  }
  if (/^player_/.test(text)) {
    players.push(text);
    if (detailPath) detail.other[text] = readAll(value);
    return;
  }
  if (/^map_/.test(text)) {
    const m = readNamed(new Reader(value));
    maps.push({ key: text, ...m });
    return;
  }
  const chunkKey = (key.length === 9 || key.length === 10 || key.length === 13 || key.length === 14) && !/^[A-Za-z~_]{4,}/.test(text);
  if (chunkKey) {
    const withDim = key.length >= 13;
    const d = dim(withDim ? key.readInt32LE(8) : 0);
    const tag = key[withDim ? 12 : 8] as number;
    d.chunks.add(`${key.readInt32LE(0)},${key.readInt32LE(4)}`);
    bump(d.tags, `${tag} ${TAG_NAMES[tag] ?? '?'}`);
    if (tag === 47) subChunk(d, value);
    else if (tag === 49) {
      for (const be of readAll(value)) {
        bump(d.blockEntities, String(be.id));
        if (detailPath) detail.blockEntities.push({ dim: DIM_NAMES[withDim ? key.readInt32LE(8) : 0], ...be });
      }
    } else if (tag === 50) {
      for (const e of readAll(value)) {
        bump(d.entities, String(e.identifier ?? e.id));
        if (detailPath) detail.entities.push({ dim: DIM_NAMES[withDim ? key.readInt32LE(8) : 0], storage: 'chunk tag 50', ...e });
      }
    }
    return;
  }
  bump(otherKeys, text.replace(/[^\x20-\x7e]/g, '?').replace(/[-\d]+$/, '<n>'));
  if (detailPath && value.length < 65536) {
    try { detail.other[text] = readAll(value); } catch { detail.other[text] = `${value.length} bytes (not NBT)`; }
  }
}

const started = Date.now();
const fd = openSync(dump, 'r');
const size = fstatSync(fd).size;
let position = 0;
let records = 0;
const head = Buffer.alloc(4);
const read = (n: number): Buffer => { const b = Buffer.alloc(n); readSync(fd, b, 0, n, position); position += n; return b; };
while (position < size) {
  readSync(fd, head, 0, 4, position); position += 4;
  const key = read(head.readUInt32LE(0));
  readSync(fd, head, 0, 4, position); position += 4;
  const value = read(head.readUInt32LE(0));
  handle(key, value);
  records++;
}
closeSync(fd);
for (const a of actors) {
  const d = dim(digp.get(a.id) ?? 0);
  bump(d.entities, String(a.nbt.identifier));
  if (detailPath) detail.entities.push({ dim: DIM_NAMES[digp.get(a.id) ?? 0], storage: 'actorprefix', ...a.nbt });
}

// level.dat: an 8-byte header (version, length), then little-endian NBT.
const levelBytes = readFileSync(`${world}/level.dat`);
const level = readNamed(new Reader(levelBytes.subarray(8)));
const pick = (keys: string[]) => Object.fromEntries(keys.filter((k) => k in level).map((k) => [k, level[k]]));

const dimensions = Object.fromEntries(Object.entries(dims).map(([id, d]) => [DIM_NAMES[id] ?? id, {
  chunks: d.chunks.size,
  subChunks: d.subChunks,
  subChunkVersions: d.subChunkVersions,
  blocks: sorted(d.blocks),
  blockStates: d.states.size,
  // With STATES=<pattern> in the environment: the palette entries of the first layer whose text matches.
  statesMatching: process.env.STATES ? [...d.states].filter((s) => new RegExp(process.env.STATES as string).test(s)).sort() : undefined,
  secondLayer: sorted(d.secondLayer),
  blockEntities: sorted(d.blockEntities),
  entities: sorted(d.entities),
  chunkTags: sorted(d.tags),
}]));
const sum = (pickMap: (d: Dim) => Record<string, number>) => Object.values(dims).reduce((a, d) => a + Object.values(pickMap(d)).reduce((x, y) => x + y, 0), 0);
const player = localPlayer as Record<string, Nbt> | null;
const result = {
  world: world.split('/').slice(-2).join('/'),
  seconds: (Date.now() - started) / 1000,
  records,
  totals: { chunks: Object.values(dims).reduce((a, d) => a + d.chunks.size, 0), blockEntities: sum((d) => d.blockEntities), entities: sum((d) => d.entities), players: (player ? 1 : 0) + players.length, maps: maps.length },
  level: { header: { version: levelBytes.readInt32LE(0), length: levelBytes.readInt32LE(4), fileLength: levelBytes.length }, keys: Object.keys(level).length, ...pick(['LevelName', 'StorageVersion', 'NetworkVersion', 'lastOpenedWithVersion', 'MinimumCompatibleClientVersion', 'InventoryVersion', 'RandomSeed', 'SpawnX', 'SpawnY', 'SpawnZ', 'GameType', 'Difficulty', 'Time', 'currentTick', 'Generator', 'commandsEnabled', 'hasBeenLoadedInCreative', 'experiments']) },
  localPlayer: player && { keys: Object.keys(player).sort(), Pos: player.Pos, DimensionId: player.DimensionId, PlayerGameMode: player.PlayerGameMode, Inventory: player.Inventory, Armor: player.Armor, Offhand: player.Offhand, EnderChestInventory: player.EnderChestInventory, SpawnX: player.SpawnX, SpawnY: player.SpawnY, SpawnZ: player.SpawnZ, PlayerLevel: player.PlayerLevel },
  otherPlayers: players,
  maps,
  otherKeys: sorted(otherKeys),
  dimensions,
};
writeFileSync(out, `${JSON.stringify(result, null, 1)}\n`);
if (detailPath) { detail.player = localPlayer; detail.maps = maps; writeFileSync(detailPath, `${JSON.stringify(detail, null, 1)}\n`); }
console.log(`${world}: ${records} records, ${result.totals.chunks} chunks, ${result.totals.blockEntities} block entities, ${result.totals.entities} entities, ${result.totals.players} players, ${maps.length} maps in ${result.seconds} s`);
