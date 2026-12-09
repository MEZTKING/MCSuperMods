// Throwaway (B1112, CQ4 to CQ7): writes one small house into chunks of a closed 26.x world in
// several ways, so a restart of the server shows which chunk fields a writer must change.
//
// Groups (chunk x, z = 1 unless said):
//   A (1)  blocks, block entities, entities; light, height maps and isLightOn left as they were
//   B (2)  as A, plus the touched sections' SkyLight and BlockLight removed, Heightmaps removed,
//          isLightOn 0; palette entries written as { id, properties } only (no "" form)
//   C (3)  as B but isLightOn left at 1
//   D (4)  as B, over a bed the game registered as a point of interest; poi file untouched
//   E (5)  as D, with the touched poi sections marked Valid 0
//   S (6)  as D, with the touched poi sections removed (the sample chunk; its entities replaced)
//   F      a chunk below full status at the edge of the generated land (CQ7)
//   G      a chunk that does not exist (40, 40), made from a copy of A's untouched chunk (CQ7)
import { readFile, rename, writeFile } from 'node:fs/promises';
import { randomInt } from 'node:crypto';
import { NbtChunk, NbtCompound, NbtFile, NbtInt, NbtIntArray, NbtList, NbtLongArray, NbtString, NbtByte, NbtDouble, NbtRegion, NbtTag } from 'deepslate/nbt';

export type Block = [number, number, number, string];

/** The house: 12 by 8 by 12 from chunk-local 2, floor at y -60 (a flat world's first air). */
export function house(ox: number, oz: number): Block[] {
  const out: Block[] = [];
  const x0 = ox + 2, z0 = oz + 2, x1 = ox + 13, z1 = oz + 13;
  for (let y = -60; y <= -53; y++)
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const edge = x === x0 || x === x1 || z === z0 || z === z1;
        let s = 'minecraft:air';
        if (y === -53) s = 'minecraft:oak_planks';
        else if (edge) s = y === -58 && (x === ox + 7 || z === oz + 7) && !(x === x0 && z === z0) ? 'minecraft:glass' : 'minecraft:stone_bricks';
        out.push([x, y, z, s]);
      }
  const set = (x: number, y: number, z: number, s: string) => {
    const b = out.find((e) => e[0] === x && e[1] === y && e[2] === z);
    if (b) b[3] = s;
  };
  set(ox + 3, -54, oz + 3, 'minecraft:glowstone');
  set(ox + 12, -58, oz + 8, 'minecraft:glowstone');
  set(ox + 8, -60, oz + 13, 'minecraft:oak_door[facing=north,half=lower,hinge=left,open=false,powered=false]');
  set(ox + 8, -59, oz + 13, 'minecraft:oak_door[facing=north,half=upper,hinge=left,open=false,powered=false]');
  set(ox + 5, -60, oz + 5, 'minecraft:chest[facing=south,type=single,waterlogged=false]');
  set(ox + 6, -60, oz + 5, 'minecraft:oak_sign[rotation=8,waterlogged=false]');
  set(ox + 9, -60, oz + 6, 'minecraft:red_bed[facing=south,occupied=false,part=foot]');
  set(ox + 9, -60, oz + 7, 'minecraft:red_bed[facing=south,occupied=false,part=head]');
  set(ox + 11, -60, oz + 11, 'minecraft:bell[attachment=floor,facing=north,powered=false]');
  return out;
}

/** A floating stone platform, 12 by 1 by 12 at y -40, over open ground (sky shadow below it). */
export function platform(ox: number, oz: number): Block[] {
  const out: Block[] = [];
  for (let z = oz + 2; z <= oz + 13; z++) for (let x = ox + 2; x <= ox + 13; x++) out.push([x, -40, z, 'minecraft:stone']);
  return out;
}

/** Drops a chunk's light so the game lights it again, without changing a block. */
export function relightOnly(chunk: NbtCompound): void {
  for (const sec of chunk.getList('sections').getItems() as NbtCompound[]) { sec.delete('SkyLight'); sec.delete('BlockLight'); }
  chunk.set('isLightOn', new NbtByte(0));
}

export function parseState(s: string): { name: string; props: [string, string][] } {
  const i = s.indexOf('[');
  if (i < 0) return { name: s, props: [] };
  return { name: s.slice(0, i), props: s.slice(i + 1, -1).split(',').map((p) => p.split('=') as [string, string]) };
}

function paletteEntry(s: string, style: 'game' | 'id' | 'Name'): NbtCompound {
  const { name, props } = parseState(s);
  const c = new NbtCompound();
  if (style === 'Name') {
    // The form before 26.x (and the form the data fixers of older data versions expect).
    c.set('Name', new NbtString(name));
    if (props.length > 0) {
      const p = new NbtCompound();
      for (const [k, v] of props) p.set(k, new NbtString(v));
      c.set('Properties', p);
    }
    return c;
  }
  if (props.length === 0 && style === 'game') {
    c.set('', new NbtString(name));
    return c;
  }
  c.set('id', new NbtString(name));
  if (props.length > 0) {
    const p = new NbtCompound();
    for (const [k, v] of props) p.set(k, new NbtString(v));
    c.set('properties', p);
  }
  return c;
}

function entryState(t: NbtTag): string {
  if (t.isString()) return t.getAsString();
  if (!t.isCompound()) return 'minecraft:air';
  const name = t.has('') ? t.getString('') : t.has('id') ? t.getString('id') : t.getString('Name');
  const p = t.has('properties') ? t.getCompound('properties') : t.has('Properties') ? t.getCompound('Properties') : null;
  if (!p || p.size === 0) return name;
  return `${name}[${[...p.keys()].sort().map((k) => `${k}=${p.getString(k)}`).join(',')}]`;
}

export function decodeSection(section: NbtCompound): string[] {
  const bs = section.getCompound('block_states');
  const palette = bs.getList('palette').getItems().map(entryState);
  const out = new Array<string>(4096).fill(palette[0] ?? 'minecraft:air');
  if (palette.length <= 1) return out;
  const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
  const per = Math.floor(64 / bits);
  const longs = (bs.get('data') as NbtLongArray).getItems();
  const mask = (1n << BigInt(bits)) - 1n;
  for (let i = 0; i < 4096; i++) {
    const pair = longs[Math.floor(i / per)]?.getAsPair() ?? [0, 0];
    const v = (BigInt.asUintN(32, BigInt(pair[0])) << 32n) | BigInt.asUintN(32, BigInt(pair[1]));
    out[i] = palette[Number((v >> BigInt((i % per) * bits)) & mask)] as string;
  }
  return out;
}

export function encodeSection(section: NbtCompound, states: string[], style: 'game' | 'id' | 'Name'): void {
  const palette: string[] = [];
  const index = new Map<string, number>();
  const ids = states.map((s) => {
    let i = index.get(s);
    if (i === undefined) { i = palette.length; palette.push(s); index.set(s, i); }
    return i;
  });
  const bs = new NbtCompound();
  bs.set('palette', new NbtList(palette.map((s) => paletteEntry(s, style))));
  if (palette.length > 1) {
    const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
    const per = Math.floor(64 / bits);
    const longs: bigint[] = new Array(Math.ceil(4096 / per)).fill(0n);
    ids.forEach((id, i) => { longs[Math.floor(i / per)] = (longs[Math.floor(i / per)] as bigint) | (BigInt(id) << BigInt((i % per) * bits)); });
    bs.set('data', new NbtLongArray(longs.map((v) => BigInt.asIntN(64, v))));
  }
  section.set('block_states', bs);
}

export async function readRegion(path: string): Promise<NbtRegion> {
  try {
    return NbtRegion.read(new Uint8Array(await readFile(path)));
  } catch {
    return new NbtRegion([]);
  }
}

/** One write a region file: a temporary file, then one rename. */
export async function writeRegion(path: string, region: NbtRegion): Promise<void> {
  await writeFile(`${path}.tmp`, region.write());
  await rename(`${path}.tmp`, path);
}

export function putChunk(region: NbtRegion, cx: number, cz: number, root: NbtCompound): void {
  const existing = region.findChunk(cx, cz);
  if (existing) { existing.setRoot(root); existing.markDirty(); return; }
  const chunks = (region as unknown as { chunks: (NbtChunk | undefined)[] }).chunks;
  chunks[NbtRegion.getIndex(cx & 31, cz & 31)] = NbtChunk.create(cx, cz, new NbtFile('', root, 'zlib', false, undefined), Math.floor(Date.now() / 1000));
}

export function uuid(): NbtIntArray {
  return new NbtIntArray([randomInt(-2147483648, 2147483647), randomInt(-2147483648, 2147483647), randomInt(-2147483648, 2147483647), randomInt(-2147483648, 2147483647)]);
}

export interface WriteMode { light: 'keep' | 'drop' | 'all'; isLightOn: 'keep' | 0; heightmaps: 'keep' | 'drop'; style: 'game' | 'id' | 'Name'; }

/** Writes blocks into a chunk compound; returns the section Ys touched. */
export function writeBlocks(chunk: NbtCompound, blocks: Block[], mode: WriteMode): Set<number> {
  const sections = chunk.getList('sections').getItems() as NbtCompound[];
  const byY = new Map(sections.map((s) => [s.getNumber('Y'), s]));
  const touched = new Set<number>();
  const decoded = new Map<number, string[]>();
  for (const [x, y, z, s] of blocks) {
    const sy = y >> 4;
    const sec = byY.get(sy);
    if (!sec) throw new Error(`no section ${sy}`);
    let states = decoded.get(sy);
    if (!states) { states = decodeSection(sec); decoded.set(sy, states); }
    states[((y & 15) << 8) | ((z & 15) << 4) | (x & 15)] = s;
    touched.add(sy);
  }
  for (const [sy, states] of decoded) {
    const sec = byY.get(sy) as NbtCompound;
    encodeSection(sec, states, mode.style);
    if (mode.light === 'drop') { sec.delete('SkyLight'); sec.delete('BlockLight'); }
  }
  if (mode.light === 'all') for (const sec of sections) { sec.delete('SkyLight'); sec.delete('BlockLight'); }
  if (mode.light === 'drop') {
    // The section above too: its sky light came through the now covered columns.
    for (const sy of [...touched]) { const up = byY.get(sy + 1); if (up) { up.delete('SkyLight'); up.delete('BlockLight'); } }
  }
  if (mode.heightmaps === 'drop') chunk.delete('Heightmaps');
  if (mode.isLightOn === 0) chunk.set('isLightOn', new NbtByte(0));
  return touched;
}

/** A deep copy through the binary form (deepslate 0.27.3 prints long arrays as `[I;...L]`). */
export function clone(c: NbtCompound): NbtCompound {
  return NbtFile.read(new NbtFile('', c, 'none', false, undefined).write(), { compression: 'none' }).root;
}

export function moveCompound(c: NbtCompound, dx: number, dy: number, dz: number): NbtCompound {
  const copy = clone(c);
  for (const k of ['x', 'y', 'z'] as const) if (copy.has(k)) copy.set(k, new NbtInt(copy.getNumber(k) + { x: dx, y: dy, z: dz }[k]));
  if (copy.has('Pos')) {
    const p = copy.getList('Pos').getItems().map((t) => t.getAsNumber());
    copy.set('Pos', new NbtList([new NbtDouble((p[0] ?? 0) + dx), new NbtDouble((p[1] ?? 0) + dy), new NbtDouble((p[2] ?? 0) + dz)]));
  }
  if (copy.has('block_pos')) {
    const b = (copy.get('block_pos') as NbtIntArray).getItems().map((t) => t.getAsNumber());
    copy.set('block_pos', new NbtIntArray([(b[0] ?? 0) + dx, (b[1] ?? 0) + dy, (b[2] ?? 0) + dz]));
  }
  if (copy.has('UUID')) copy.set('UUID', uuid());
  return copy;
}
