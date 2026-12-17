/**
 * The guard of the catalogue's key (ADR 0161 D-e, KQ9; B1456). The key is the user's: until they
 * give its public half (HANDOFF item 36), `CATALOGUE_PUBLIC_KEY` is empty and Get more says the
 * catalogue is not open yet. Once it is set, it must be a real 32-byte Ed25519 key that is none
 * of the repository's test keys: not one listed in `tools/community-repo/test-keys.json` (B1457),
 * and not any PEM public key under the fixture and spike folders, read here so that a new
 * fixture key cannot slip past the list. And `catalogue-key.pub` exists under `community/` only
 * with the same 44 characters as the constant.
 */

import { createPublicKey } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CATALOGUE_PUBLIC_KEY,
  cataloguePublicKey,
} from '../src/main/platform/plugin-catalogue-facts';

const root = fileURLToPath(new URL('../..', import.meta.url));

/** Every file below `dir` (none when it does not exist), `node_modules` left out. */
function filesBelow(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...filesBelow(path));
    else out.push(path);
  }
  return out;
}

/** The folders a test key may be committed in (ADR 0161 KQ9 as found). */
function keyFolders(): string[] {
  const folders = [
    join(root, 'app/test/fixtures'),
    join(root, 'app/e2e/assets'),
    join(root, 'docs/reference/spikes'),
  ];
  // `tools/community-repo/**/test/fixtures/`.
  for (const file of filesBelow(join(root, 'tools/community-repo'))) {
    const at = file.indexOf('/test/fixtures/');
    if (at >= 0) folders.push(file.slice(0, at + '/test/fixtures'.length));
  }
  return [...new Set(folders)];
}

/** Every Ed25519 public key in a PEM file under the key folders: its raw 32 bytes to its files. */
function pemTestKeys(): Map<string, string[]> {
  const keys = new Map<string, string[]>();
  for (const folder of keyFolders()) {
    for (const file of filesBelow(folder)) {
      let text: string;
      try {
        text = readFileSync(file, 'utf8');
      } catch {
        continue;
      }
      for (const block of text.match(
        /-----BEGIN [A-Z ]*KEY-----[\s\S]*?-----END [A-Z ]*KEY-----/g,
      ) ?? []) {
        try {
          const key = createPublicKey(block);
          if (key.asymmetricKeyType !== 'ed25519') continue;
          const raw = key.export({ format: 'der', type: 'spki' }).subarray(12);
          const base64 = Buffer.from(raw).toString('base64');
          keys.set(base64, [...(keys.get(base64) ?? []), relative(root, file)]);
        } catch {
          // Not a key Node reads: nothing to compare.
        }
      }
    }
  }
  return keys;
}

/** Every 32-byte key (base64 or base64url) written in `tools/community-repo/test-keys.json`. */
function listedTestKeys(): string[] {
  const path = join(root, 'tools/community-repo/test-keys.json');
  if (!existsSync(path)) return [];
  const out: string[] = [];
  const walk = (value: unknown): void => {
    if (typeof value === 'string') {
      const text = value.trim();
      if (/^[A-Za-z0-9+/_-]{43}=?$/.test(text)) {
        const bytes = Buffer.from(text.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
        if (bytes.byteLength === 32) out.push(bytes.toString('base64'));
      }
    } else if (Array.isArray(value)) value.forEach(walk);
    else if (value !== null && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(JSON.parse(readFileSync(path, 'utf8')));
  return out;
}

/** Why a public key text may not ship, or `null` when it may. */
function keyProblem(text: string): string | null {
  if (text === '') return null;
  const bytes = cataloguePublicKey(text);
  if (bytes === null) return 'not base64 of 32 bytes';
  const base64 = Buffer.from(bytes).toString('base64');
  if (listedTestKeys().includes(base64)) return 'a test key listed in test-keys.json';
  const pem = pemTestKeys().get(base64);
  if (pem !== undefined) return `the test key in ${pem.join(', ')}`;
  return null;
}

describe('the catalogue key guard (ADR 0161 D-e)', () => {
  it('finds the committed test keys it guards against', () => {
    // The B840 spike's Ed25519 test key is committed in three places (KQ9 as found).
    const pem = pemTestKeys();
    const files = [...pem.values()].flat();
    expect(files).toContain('app/test/fixtures/plugin-signature/signing.pub.pem');
    expect(files).toContain('docs/reference/spikes/b840/spike-src/sign/signing.pub.pem');
    // A key that B1457's `test-keys.json` also lists is named by the list first.
    const listed = listedTestKeys();
    for (const [key, where] of pem) {
      expect(keyProblem(key)).toBe(
        listed.includes(key)
          ? 'a test key listed in test-keys.json'
          : `the test key in ${where.join(', ')}`,
      );
    }
    for (const key of listedTestKeys()) expect(keyProblem(key)).not.toBeNull();
    // The TLS keys of the fixtures' servers are not Ed25519 and are not counted.
    expect(files.some((file) => file.endsWith('key.pem'))).toBe(false);
  });

  it('ships an empty key, or a real 32-byte one that is none of the test keys', () => {
    expect(keyProblem(CATALOGUE_PUBLIC_KEY)).toBeNull();
    if (CATALOGUE_PUBLIC_KEY !== '') {
      expect(cataloguePublicKey(CATALOGUE_PUBLIC_KEY)?.byteLength).toBe(32);
    }
    expect(keyProblem('abc')).toBe('not base64 of 32 bytes');
  });

  it('keeps catalogue-key.pub out of community/ until the key ships, and the same once it does', () => {
    const pubs = filesBelow(join(root, 'community')).filter((file) =>
      file.endsWith('catalogue-key.pub'),
    );
    if (CATALOGUE_PUBLIC_KEY === '') {
      expect(pubs.map((file) => relative(root, file))).toEqual([]);
    } else {
      expect(pubs.map((file) => relative(root, file))).toEqual([
        'community/plugins/plugins/catalogue-key.pub',
      ]);
      for (const file of pubs) {
        expect(readFileSync(file, 'utf8').trim()).toBe(CATALOGUE_PUBLIC_KEY);
      }
    }
  });
});
