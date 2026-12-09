/**
 * Region files (`r.<x>.<z>.mca`) for the measuring tool: a writer that makes a whole file from
 * chunk compounds, and a reader of one chunk. Chunks are stored zlib-compressed, as the game
 * writes them by default.
 *
 * Only erasable TypeScript syntax and `node:` imports (run under plain `node`).
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateSync, gunzipSync, inflateSync } from 'node:zlib';
import { type CompoundTag, readNbt, writeNbt } from './nbt.ts';

const SECTOR = 4096;

/** The name of the region file that holds chunk (`cx`, `cz`). */
export function regionFileName(cx: number, cz: number): string {
  return `r.${cx >> 5}.${cz >> 5}.mca`;
}

/**
 * A whole region file from chunks of one region. `chunks` maps a chunk's place (`cx`, `cz` in
 * world chunk coordinates, all in the same region) to its compound. The time stamps are 0, so
 * the same chunks always give the same bytes.
 */
export function buildRegion(
  chunks: readonly { cx: number; cz: number; root: CompoundTag }[],
): Uint8Array {
  const payloads: { index: number; data: Uint8Array }[] = [];
  const region = chunks[0] === undefined ? '' : regionFileName(chunks[0].cx, chunks[0].cz);
  for (const chunk of chunks) {
    if (regionFileName(chunk.cx, chunk.cz) !== region) {
      throw new Error(`chunk ${chunk.cx},${chunk.cz} is not in ${region}`);
    }
    payloads.push({
      index: (chunk.cx & 31) + (chunk.cz & 31) * 32,
      data: new Uint8Array(deflateSync(writeNbt(chunk.root))),
    });
  }
  let sectors = 2;
  const placed = payloads.map((payload) => {
    const count = Math.ceil((payload.data.length + 5) / SECTOR);
    if (count > 255) throw new Error('a chunk is larger than 255 sectors');
    const at = sectors;
    sectors += count;
    return { ...payload, at, count };
  });
  const file = new Uint8Array(sectors * SECTOR);
  const view = new DataView(file.buffer);
  for (const chunk of placed) {
    view.setUint32(chunk.index * 4, (chunk.at << 8) | chunk.count);
    const start = chunk.at * SECTOR;
    view.setUint32(start, chunk.data.length + 1);
    view.setUint8(start + 4, 2);
    file.set(chunk.data, start + 5);
  }
  return file;
}

/** The compound of chunk (`cx`, `cz`) in a region file's bytes, or `null` when it holds none. */
export function chunkInRegion(file: Uint8Array, cx: number, cz: number): CompoundTag | null {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const location = view.getUint32(((cx & 31) + (cz & 31) * 32) * 4);
  const at = (location >>> 8) * SECTOR;
  if (location === 0 || at + 5 > file.length) return null;
  const length = view.getUint32(at);
  const compression = view.getUint8(at + 4);
  const payload = file.subarray(at + 5, at + 4 + length);
  if (compression === 1) return readNbt(new Uint8Array(gunzipSync(payload)));
  if (compression === 2) return readNbt(new Uint8Array(inflateSync(payload)));
  if (compression === 3) return readNbt(payload);
  throw new Error(`chunk ${cx},${cz} uses compression ${compression}, which this tool cannot read`);
}

/** Reads chunks of one folder of region files, each file read once. */
export class RegionFolder {
  readonly #dir: string;
  readonly #files = new Map<string, Uint8Array | null>();

  constructor(dir: string) {
    this.#dir = dir;
  }

  /** The compound of chunk (`cx`, `cz`), or `null` when the folder holds none. */
  async chunk(cx: number, cz: number): Promise<CompoundTag | null> {
    const name = regionFileName(cx, cz);
    let file = this.#files.get(name);
    if (file === undefined) {
      try {
        file = new Uint8Array(await readFile(join(this.#dir, name)));
      } catch {
        file = null;
      }
      this.#files.set(name, file);
    }
    return file === null ? null : chunkInRegion(file, cx, cz);
  }
}
