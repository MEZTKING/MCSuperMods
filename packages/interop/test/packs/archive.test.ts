import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  findPackRoot,
  identifyPack,
  isNestedArchivePath,
  openPackArchive,
  PACK_LIMITS,
  PackReadError,
  readPackEntry,
} from '../../src/index';
import {
  inFolder,
  madeUpDataPack,
  madeUpFabricMod,
  madeUpResourcePack,
  rangeOf,
  zipOf,
} from '../helpers/made-up-packs';
import { zip64Of } from '../helpers/zip64';

async function refusal(promise: Promise<unknown>): Promise<PackReadError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof PackReadError) return error;
    throw error;
  }
  throw new Error('Expected a refusal.');
}

describe('openPackArchive', () => {
  it('lists every entry of a zip with its size, not only Minecraft folders', async () => {
    const bytes = zipOf({
      ...madeUpDataPack(),
      'README.txt': 'MSM made-up notes',
      'optional/x.cfg': 'a',
    });
    const archive = await openPackArchive(rangeOf(bytes), bytes.byteLength);
    expect(archive.listing.source).toBe('archive');
    expect(archive.listing.entries.map((entry) => entry.path)).toEqual([
      'pack.mcmeta',
      'data/msm_made_up/recipe/plank_cake.json',
      'data/msm_made_up/tags/item/soft_things.json',
      'data/msm_made_up/function/hello.mcfunction',
      'README.txt',
      'optional/x.cfg',
    ]);
    const readme = archive.listing.entries.find((entry) => entry.path === 'README.txt');
    expect(readme).toMatchObject({ size: 17, nested: false, tooLarge: false });
    expect(archive.listing.totalBytes).toBe(
      archive.listing.entries.reduce((sum, entry) => sum + entry.size, 0),
    );
  });

  it('reads one entry on demand, through readPackEntry and the archive alike', async () => {
    const bytes = zipOf(madeUpDataPack());
    const read = rangeOf(bytes);
    const archive = await openPackArchive(read, bytes.byteLength);
    const text = new TextDecoder().decode(
      await readPackEntry(read, archive, 'data/msm_made_up/function/hello.mcfunction'),
    );
    expect(text).toBe('say MSM made-up words\n');
    expect(await archive.read('data/msm_made_up/function/hello.mcfunction')).toEqual(
      strToU8('say MSM made-up words\n'),
    );
  });

  it('finds a pack inside one folder and gives paths relative to it', async () => {
    const bytes = zipOf({
      ...inFolder('Soft Pack v2', madeUpResourcePack()),
      '__MACOSX/Soft Pack v2/._pack.mcmeta': 'junk',
      'Soft Pack v2/.DS_Store': 'junk',
    });
    const archive = await openPackArchive(rangeOf(bytes), bytes.byteLength);
    const root = findPackRoot(archive.listing.entries);
    expect(root.prefix).toBe('Soft Pack v2/');
    expect(root.entries.map((entry) => entry.path)).toEqual([
      'pack.mcmeta',
      'pack.png',
      'assets/msm_made_up/textures/block/soft_stone.png',
      'assets/msm_made_up/lang/en_gb.json',
    ]);
    expect(root.junk.map((entry) => entry.path)).toEqual([
      '__MACOSX/Soft Pack v2/._pack.mcmeta',
      'Soft Pack v2/.DS_Store',
    ]);
    expect(identifyPack(root.entries.map((entry) => entry.path)).kind).toBe('resourcepack');
  });

  it('lists a nested jar by name and size and never opens it', async () => {
    const bytes = zipOf(madeUpFabricMod());
    const archive = await openPackArchive(rangeOf(bytes), bytes.byteLength);
    const nested = archive.listing.entries.find((entry) => entry.path.endsWith('.jar'));
    expect(nested).toMatchObject({ path: 'META-INF/jars/msm-library.jar', nested: true });
    expect(nested?.size).toBeGreaterThan(0);
    const error = await refusal(archive.read('META-INF/jars/msm-library.jar'));
    expect(error.code).toBe('nested-archive');
    expect(error.message).toBe(
      'The file msm-library.jar is an archive inside the pack; MSM lists it but does not open it.',
    );
    expect(isNestedArchivePath('data/x/structure/house.nbt')).toBe(false);
    expect(isNestedArchivePath('mods/Other.ZIP')).toBe(true);
  });

  it('refuses an archive with a path leading outside it', async () => {
    for (const hostile of ['../outside.txt', '/etc/msm-made-up', 'data/../../x.json', 'C:/x.txt']) {
      const bytes = zipOf({ 'pack.mcmeta': '{}', [hostile]: 'MSM made-up' });
      const error = await refusal(openPackArchive(rangeOf(bytes), bytes.byteLength));
      expect(error.code).toBe('path-outside');
      expect(error.message).toBe(
        'This file has paths that point outside it, so MSM will not read it.',
      );
    }
  });

  it('refuses a file over the size limit before reading any of it', async () => {
    let asked = 0;
    const error = await refusal(
      openPackArchive(async () => {
        asked += 1;
        return new Uint8Array(0);
      }, PACK_LIMITS.maxFileBytes + 1),
    );
    expect(asked).toBe(0);
    expect(error.code).toBe('file-too-large');
    expect(error.message).toBe('This file is larger than 1 GB, which is more than MSM reads.');
  });

  it('refuses more entries than the limit', async () => {
    const bytes = zipOf(madeUpDataPack());
    const error = await refusal(
      openPackArchive(rangeOf(bytes), bytes.byteLength, { limits: { maxEntries: 3 } }),
    );
    expect(error.code).toBe('too-many-entries');
    expect(error.message).toBe('This pack holds more than 3 files, which is more than MSM reads.');
  });

  it('refuses a pack that unpacks to more than the limit in all', async () => {
    const bytes = zipOf({
      'pack.mcmeta': '{}',
      'a.txt': 'x'.repeat(600),
      'b.txt': 'y'.repeat(600),
    });
    const error = await refusal(
      openPackArchive(rangeOf(bytes), bytes.byteLength, { limits: { maxTotalBytes: 1000 } }),
    );
    expect(error.code).toBe('too-large-in-all');
    expect(error.message).toBe(
      'This pack unpacks to more than 1000 bytes, which is more than MSM reads.',
    );
  });

  it('lists an entry over the size limit and refuses to read it', async () => {
    const bytes = zipOf({ 'pack.mcmeta': '{}', 'assets/x/sounds/long.ogg': 'z'.repeat(5000) });
    const archive = await openPackArchive(rangeOf(bytes), bytes.byteLength, {
      limits: { maxEntryBytes: 4096 },
    });
    const big = archive.listing.entries.find((entry) => entry.path.endsWith('long.ogg'));
    expect(big).toMatchObject({ size: 5000, tooLarge: true });
    const error = await refusal(archive.read('assets/x/sounds/long.ogg'));
    expect(error.code).toBe('entry-too-large');
    expect(error.message).toBe('The file long.ogg is larger than 4 KB, so MSM leaves it out.');
    expect(await archive.read('pack.mcmeta')).toEqual(strToU8('{}'));
  });

  it('caps one read below the limit when asked', async () => {
    const bytes = zipOf({ 'pack.mcmeta': '{"pack":{}}' });
    const archive = await openPackArchive(rangeOf(bytes), bytes.byteLength);
    expect((await refusal(archive.read('pack.mcmeta', { maxBytes: 4 }))).code).toBe(
      'entry-too-large',
    );
  });

  it('keeps ADR 0151 D2 limits as its defaults', () => {
    expect(PACK_LIMITS).toEqual({
      maxFileBytes: 1024 ** 3,
      maxEntries: 100_000,
      maxEntryBytes: 64 * 1024 ** 2,
      maxTotalBytes: 4 * 1024 ** 3,
    });
  });

  it('refuses a file that is not a zip, and a missing entry, in one sentence', async () => {
    const notZip = strToU8('MSM made-up words, not a zip at all, long enough to look.');
    const error = await refusal(openPackArchive(rangeOf(notZip), notZip.byteLength));
    expect(error.code).toBe('not-a-zip');
    expect(error.message).toBe('This file is not a zip or jar MSM can open.');
    const bytes = zipOf(madeUpDataPack());
    const archive = await openPackArchive(rangeOf(bytes), bytes.byteLength);
    const missing = await refusal(archive.read('data/nothing.json'));
    expect(missing.code).toBe('not-found');
    expect(missing.message).toBe('That file is not in the pack.');
  });

  it('refuses a damaged entry whose bytes no longer match', async () => {
    const bytes = zipOf({ 'pack.mcmeta': '{"pack":{"description":"MSM made-up"}}' });
    const archive = await openPackArchive(rangeOf(bytes), bytes.byteLength);
    const broken = bytes.slice();
    const entry = archive.index.entries.get('pack.mcmeta');
    const at = (entry?.localHeaderOffset ?? 0) + 30 + 'pack.mcmeta'.length + 2;
    broken[at] = (broken[at] as number) ^ 0xff;
    const error = await refusal(readPackEntry(rangeOf(broken), archive, 'pack.mcmeta'));
    expect(error.code).toBe('damaged');
    expect(error.message).toBe('This zip is damaged, so MSM cannot read it.');
  });

  it('opens and lists a made-up pack of 10,000 entries quickly', async () => {
    const files: Record<string, string> = { 'pack.mcmeta': '{"pack":{}}' };
    for (let n = 0; n < 9_999; n += 1) {
      files[`data/msm_made_up/function/f${String(n).padStart(5, '0')}.mcfunction`] = `say ${n}\n`;
    }
    const bytes = zipOf(files);
    const started = performance.now();
    const archive = await openPackArchive(rangeOf(bytes), bytes.byteLength);
    const root = findPackRoot(archive.listing.entries);
    const identity = identifyPack(root.entries.map((entry) => entry.path));
    const took = performance.now() - started;
    expect(archive.listing.entries).toHaveLength(10_000);
    expect(identity.kind).toBe('datapack');
    console.info(`B1238: opened and listed 10,000 entries in ${took.toFixed(1)} ms`);
    expect(took).toBeLessThan(5_000);
  });

  describe('Zip64 packs (B1240)', () => {
    const files = Object.entries({
      ...madeUpDataPack(),
      'assets/msm_test/sounds/long.ogg': 'z'.repeat(5000),
    }).map(([name, text]) => ({ name, data: strToU8(text) }));

    it('opens a Zip64 pack and reads its files', async () => {
      const bytes = zip64Of(files);
      const archive = await openPackArchive(rangeOf(bytes), bytes.byteLength);
      expect(archive.listing.entries.map((entry) => entry.path)).toEqual(
        files.map((file) => file.name),
      );
      expect(await archive.read('pack.mcmeta')).toEqual(
        files.find((file) => file.name === 'pack.mcmeta')?.data,
      );
    });

    it("keeps ADR 0151 D2's limits for a Zip64 pack", async () => {
      const bytes = zip64Of(files);
      const many = await refusal(
        openPackArchive(rangeOf(bytes), bytes.byteLength, { limits: { maxEntries: 1 } }),
      );
      expect(many.code).toBe('too-many-entries');
      const inAll = await refusal(
        openPackArchive(rangeOf(bytes), bytes.byteLength, { limits: { maxTotalBytes: 1000 } }),
      );
      expect(inAll.code).toBe('too-large-in-all');
      const file = await refusal(
        openPackArchive(rangeOf(bytes), bytes.byteLength, { limits: { maxFileBytes: 100 } }),
      );
      expect(file.code).toBe('file-too-large');
      const archive = await openPackArchive(rangeOf(bytes), bytes.byteLength, {
        limits: { maxEntryBytes: 4096 },
      });
      expect((await refusal(archive.read('assets/msm_test/sounds/long.ogg'))).code).toBe(
        'entry-too-large',
      );
    });

    it('still refuses a split or encrypted Zip64 pack in one sentence', async () => {
      const split = zip64Of(files, { diskCount: 2 });
      const splitError = await refusal(openPackArchive(rangeOf(split), split.byteLength));
      expect(splitError.code).toBe('not-a-zip');
      expect(splitError.message).toBe('This zip is split over several files.');
      const locked = zip64Of([{ name: 'pack.mcmeta', data: strToU8('{}'), flags: 0x1 }]);
      const lockedError = await refusal(openPackArchive(rangeOf(locked), locked.byteLength));
      expect(lockedError.message).toBe(
        'This zip is protected by a password, so MSM cannot read it.',
      );
    });
  });
});
