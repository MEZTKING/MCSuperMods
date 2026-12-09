/**
 * B1139 spike, throwaway: how many bytes the reader would add to `app.asar`, bundled and minified
 * the way the app's main bundle is (esbuild from the repository's own dev dependencies).
 *
 *   node size.ts
 */
import { readdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..', '..', '..');
const pnpm = join(root, 'node_modules', '.pnpm');
const esbuildDir = readdirSync(pnpm).find((name) => name.startsWith('esbuild@'));
const esbuild = createRequire(join(pnpm, String(esbuildDir), 'node_modules', 'esbuild', 'package.json'))('esbuild');

const scratch = mkdtempSync(join(tmpdir(), 'b1139-size-'));
const entries: Record<string, string> = {
  // What B1141 would ship: the LevelDB reader, the Bedrock layout, the little-endian NBT reader.
  'reader (leveldb + bedrock + own NBT)': `export { LevelDb } from '${here}/leveldb.ts';
export { readLevelDat, summariseLevel, parseKey, chunkKey, decodeSubChunk, decodeData3d, decodeData2d, readBlockEntities, readActorDigest, actorKey } from '${here}/bedrock.ts';`,
  'leveldb.ts alone': `export { LevelDb } from '${here}/leveldb.ts';`,
  'own NBT reader alone': `export { readNbt, readNbtSequence, plain } from '${here}/nbt-le.ts';`,
  'own NBT reader and writer': `export { readNbt, readNbtSequence, plain, writeNbt } from '${here}/nbt-le.ts';`,
  'bedrock.ts without leveldb': `export { readLevelDat, summariseLevel, parseKey, chunkKey, decodeSubChunk, decodeData3d, decodeData2d, readBlockEntities, readActorDigest, actorKey } from '${here}/bedrock.ts';`,
  '.mcstructure reader and writer (with NBT)': `export { readMcstructure, writeMcstructure } from '${here}/mcstructure-format.ts';`,
};
const result: Record<string, { minifiedBytes: number; gzipBytes: number }> = {};
for (const [label, source] of Object.entries(entries)) {
  const entry = join(scratch, 'entry.ts');
  writeFileSync(entry, source);
  const built = esbuild.buildSync({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    write: false,
  });
  const bytes: Uint8Array = built.outputFiles[0].contents;
  result[label] = { minifiedBytes: bytes.length, gzipBytes: gzipSync(bytes).length };
}
rmSync(scratch, { recursive: true });
console.log(JSON.stringify(result, null, 1));
