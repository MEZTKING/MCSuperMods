import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  findPackRoot,
  identifyPack,
  isInsideFolder,
  openPackFolder,
  PackReadError,
} from '../../src/index';
import { createNodePackFolderReader } from '../../src/node';
import { madeUpDataPack, madeUpResourcePack, memoryFolder } from '../helpers/made-up-packs';

async function refusal(promise: Promise<unknown>): Promise<PackReadError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof PackReadError) return error;
    throw error;
  }
  throw new Error('Expected a refusal.');
}

describe('openPackFolder', () => {
  it('lists a folder like an archive, folders walked in name order', async () => {
    const reader = memoryFolder('/packs/soft', { ...madeUpDataPack(), 'Thumbs.db': 'junk' });
    const folder = await openPackFolder(reader, '/packs/soft');
    expect(folder.root).toBe('/packs/soft');
    expect(folder.listing.source).toBe('folder');
    expect(folder.listing.entries.map((entry) => entry.path)).toEqual([
      'Thumbs.db',
      'pack.mcmeta',
      'data/msm_made_up/function/hello.mcfunction',
      'data/msm_made_up/recipe/plank_cake.json',
      'data/msm_made_up/tags/item/soft_things.json',
    ]);
    const root = findPackRoot(folder.listing.entries);
    expect(root.junk.map((entry) => entry.path)).toEqual(['Thumbs.db']);
    expect(identifyPack(root.entries.map((entry) => entry.path)).kind).toBe('datapack');
    expect(
      new TextDecoder().decode(await folder.read('data/msm_made_up/function/hello.mcfunction')),
    ).toBe('say MSM made-up words\n');
  });

  it('refuses a folder with a link leading outside it', async () => {
    const reader = memoryFolder('/packs/soft', madeUpResourcePack(), {
      'assets/msm_made_up/escape': '/packs',
    });
    const error = await refusal(openPackFolder(reader, '/packs/soft'));
    expect(error.code).toBe('path-outside');
  });

  it('walks a link back to a folder already walked only once', async () => {
    const reader = memoryFolder('/packs/soft', madeUpDataPack(), {
      'data/again': '/packs/soft/data',
    });
    const folder = await openPackFolder(reader, '/packs/soft');
    expect(folder.listing.entries).toHaveLength(4);
  });

  it('refuses more files than the limit while walking', async () => {
    const reader = memoryFolder('/packs/soft', madeUpDataPack());
    const error = await refusal(
      openPackFolder(reader, '/packs/soft', { limits: { maxEntries: 2 } }),
    );
    expect(error.code).toBe('too-many-entries');
  });

  it('refuses a folder over the size limit in all, and lists a file over its own limit', async () => {
    const reader = memoryFolder('/packs/soft', {
      'pack.mcmeta': '{}',
      'big.txt': 'x'.repeat(2000),
    });
    expect(
      (await refusal(openPackFolder(reader, '/packs/soft', { limits: { maxTotalBytes: 1000 } })))
        .code,
    ).toBe('too-large-in-all');
    const folder = await openPackFolder(reader, '/packs/soft', { limits: { maxEntryBytes: 1000 } });
    expect(folder.listing.entries.find((entry) => entry.path === 'big.txt')?.tooLarge).toBe(true);
    expect((await refusal(folder.read('big.txt'))).code).toBe('entry-too-large');
    expect(reader.reads).toEqual([]);
  });

  it('compares real paths by whole folder names, on either separator', () => {
    expect(isInsideFolder('/packs/soft', '/packs/soft/pack.mcmeta')).toBe(true);
    expect(isInsideFolder('/packs/soft', '/packs/soft')).toBe(true);
    expect(isInsideFolder('/packs/soft', '/packs/softer/pack.mcmeta')).toBe(false);
    expect(isInsideFolder('C:\\packs\\soft', 'C:\\packs\\soft\\data\\x.json')).toBe(true);
    expect(isInsideFolder('C:\\packs\\soft', 'C:\\packs\\other')).toBe(false);
  });

  it('reads a real folder through the Node adapter and refuses a link out of it', async () => {
    const base = await mkdtemp(join(tmpdir(), 'msm-pack-folder-'));
    try {
      const pack = join(base, 'pack');
      await mkdir(join(pack, 'data', 'msm_made_up', 'function'), { recursive: true });
      await writeFile(join(pack, 'pack.mcmeta'), '{"pack":{"description":"MSM made-up"}}');
      await writeFile(
        join(pack, 'data', 'msm_made_up', 'function', 'hello.mcfunction'),
        'say hi\n',
      );
      const reader = createNodePackFolderReader();
      const folder = await openPackFolder(reader, pack);
      expect(folder.listing.entries.map((entry) => [entry.path, entry.size])).toEqual([
        ['pack.mcmeta', 38],
        ['data/msm_made_up/function/hello.mcfunction', 7],
      ]);
      expect(new TextDecoder().decode(await folder.read('pack.mcmeta'))).toContain('MSM made-up');

      await mkdir(join(base, 'outside'));
      await writeFile(join(base, 'outside', 'words.txt'), 'MSM made-up');
      try {
        await symlink(join(base, 'outside'), join(pack, 'data', 'escape'), 'dir');
      } catch {
        return; // No links on this machine (Windows without the right): nothing more to check.
      }
      expect((await refusal(openPackFolder(reader, pack))).code).toBe('path-outside');
    } finally {
      await rm(base, { recursive: true, force: true });
    }
  });
});
