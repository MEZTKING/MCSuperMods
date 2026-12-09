/**
 * B1139 spike, throwaway: how long the reader takes on a world and how much memory it holds.
 *
 *   node timing.ts scan|census|checked|box <bedrock world folder>
 *
 * `scan` walks every key and value without decoding; `census` decodes everything (`census.ts`);
 * `checked` is `scan` with every CRC-32C verified; `box` reads a 48 by 384 by 48 box by point reads.
 */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { census } from './census.ts';
import { openFolder } from './open.ts';
import { BedrockWorld } from './world.ts';

const [mode, dir] = process.argv.slice(2);
const started = performance.now();
let detail: Record<string, unknown> = {};
if (mode === 'scan' || mode === 'checked') {
  const world = openFolder(dir, { verifyChecksums: mode === 'checked' });
  let keys = 0;
  let bytes = 0;
  for (const [key, value] of world.db.entries()) {
    keys += 1;
    bytes += key.length + value.length;
  }
  detail = { keys, keyAndValueBytes: bytes, tables: world.db.stats.tables.length, blocksRead: world.db.stats.blocksRead, checksumsVerified: world.db.stats.checksumsVerified };
} else if (mode === 'census') {
  const result = census(dir) as { keys: number; chunks: unknown; blockNames: unknown };
  detail = { keys: result.keys, chunks: result.chunks, blockNames: result.blockNames };
} else if (mode === 'box') {
  const opened = openFolder(dir, { cacheBlocks: 16 });
  const world = new BedrockWorld(opened.db);
  let blocks = 0;
  for (let x = 0; x < 48; x += 1) {
    for (let z = 0; z < 48; z += 1) {
      for (let y = -64; y < 320; y += 1) {
        if ((world.block(0, x, y, z)?.name ?? 'minecraft:air') !== 'minecraft:air') blocks += 1;
      }
    }
  }
  detail = { positions: 48 * 384 * 48, notAir: blocks, blocksRead: opened.db.stats.blocksRead, cacheHits: opened.db.stats.cacheHits };
}
const dbDir = join(dir, 'db');
const diskBytes = readdirSync(dbDir).reduce((sum, name) => sum + statSync(join(dbDir, name)).size, 0);
console.log(
  JSON.stringify({
    mode,
    world: dir.split('/').pop(),
    dbBytesOnDisk: diskBytes,
    milliseconds: Math.round(performance.now() - started),
    maxRssMegabytes: Math.round(process.resourceUsage().maxRSS / 1024),
    ...detail,
  }),
);
