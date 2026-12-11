/**
 * Builds a synthetic launcher asset store on disk for tests (ADR 0121 D3, ADR 0150 D2): the
 * version JSON naming an asset index, the index at `assets/indexes/<id>.json` and each object at
 * `assets/objects/<first two hex digits>/<sha1>`, the way the official launcher keeps them.
 *
 * Every object is made up by the caller (MSM's own `sounds.json`, a tone written by MSM, language
 * files with MSM's own words); no Mojang file is read or written. Only `node:` imports, so the
 * Playwright e2e specs can import it by relative path as well.
 *
 * @packageDocumentation
 */

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** What {@link makeAssetStore} wrote. */
export interface SyntheticAssetStore {
  /** The asset index id the version JSON names. */
  indexId: string;
  /** Each key with the SHA-1 of its object. */
  hashes: Readonly<Record<string, string>>;
}

/** The lower-case hex SHA-1 of `bytes`. */
export function sha1Hex(bytes: Uint8Array): string {
  return createHash('sha1').update(bytes).digest('hex');
}

/**
 * Writes an official launcher's asset store into `minecraftDir` for `version`: the version JSON
 * `versions/<version>/<version>.json` (next to a jar written by `makeOfficialDir`), the index and
 * every object of `objects` (keys such as `minecraft/sounds.json`).
 */
export async function makeAssetStore(
  minecraftDir: string,
  version: string,
  objects: Readonly<Record<string, Uint8Array>>,
  indexId = 'msm-test-index',
): Promise<SyntheticAssetStore> {
  const versionDir = join(minecraftDir, 'versions', version);
  await mkdir(versionDir, { recursive: true });
  await writeFile(
    join(versionDir, `${version}.json`),
    `${JSON.stringify({ id: version, assetIndex: { id: indexId } }, null, 2)}\n`,
  );
  const hashes: Record<string, string> = {};
  const index: Record<string, { hash: string; size: number }> = {};
  for (const [key, bytes] of Object.entries(objects)) {
    const hash = sha1Hex(bytes);
    hashes[key] = hash;
    index[key] = { hash, size: bytes.byteLength };
    const dir = join(minecraftDir, 'assets', 'objects', hash.slice(0, 2));
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, hash), bytes);
  }
  await mkdir(join(minecraftDir, 'assets', 'indexes'), { recursive: true });
  await writeFile(
    join(minecraftDir, 'assets', 'indexes', `${indexId}.json`),
    `${JSON.stringify({ objects: index }, null, 2)}\n`,
  );
  return { indexId, hashes };
}
