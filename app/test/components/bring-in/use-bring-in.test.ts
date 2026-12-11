/**
 * The bring-in dialog's pure parts (ADR 0151 D2, D4 to D7; B1244): the opened pack as the mapping
 * reads it, the batched reader over `bringIn:read` (64 files at most a call, large files in
 * parts, a full answer's `later` asked again, a refusal's sentence), the review over the version
 * the pack comes in on, and the words of the review.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  authorsOf,
  bytesWords,
  descriptionOf,
  filesToRead,
  mappingOf,
  nameOf,
  noCopyReason,
  packReader,
  reviewOf,
  whatItIs,
} from '../../../src/renderer/src/components/bring-in/use-bring-in';
import type { BringInPlatform, BringInReadAnswer } from '../../../src/shared/bring-in';
import {
  DEFAULT_TARGET,
  madeUpContext,
  madeUpDataPack,
  madeUpFabricMod,
  madeUpOpened,
  makePng,
  packMcmeta,
  stubBringIn,
} from './fixture';

describe('the opened pack as the mapping reads it', () => {
  it('passes the identity, pack.mcmeta, entries, junk and a mod’s own namespaces', () => {
    const pack = madeUpDataPack().opened;
    const mapping = mappingOf(pack);
    expect(mapping.kind).toBe('datapack');
    expect(mapping.meta).not.toBeNull();
    expect(mapping.entries.map((entry) => entry.path)).toContain('data/msm_test/recipe/twigs.json');
    expect(mapping.junk?.map((entry) => entry.path)).toEqual(['.DS_Store']);
    expect(mapping.ownNamespaces).toBeUndefined();
    expect(mappingOf(madeUpFabricMod().opened).ownNamespaces).toEqual(['msm_made_up']);
    // An unreadable pack.mcmeta is no meta at all.
    expect(
      mappingOf({ ...pack, packMeta: { ok: false, reason: 'Not readable.' } }).meta,
    ).toBeNull();
  });

  it('counts the files the mapping reads: JSON files and functions', () => {
    expect(filesToRead(madeUpDataPack().opened)).toBe(3);
  });
});

describe('the batched reader', () => {
  it('asks for at most 64 files a call', async () => {
    const files: Record<string, { json: unknown }> = {};
    for (let index = 0; index < 70; index += 1) {
      files[`data/msm_test/tags/block/t${index}.json`] = { json: { values: [] } };
    }
    const made = madeUpOpened('many.zip', {
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      ...files,
    });
    const platform = stubBringIn(made);
    const read = packReader(platform, made.opened.handle);
    const paths = Object.keys(files);
    const all = await Promise.all(paths.map((path) => read(path)));
    expect(all).toHaveLength(70);
    expect(platform.read.mock.calls.map((call) => call[0].files.length)).toEqual([64, 6]);
    expect(new TextDecoder().decode(all[0])).toContain('"values"');
  });

  it('reads a file larger than one answer in parts', async () => {
    const picture = makePng();
    const made = madeUpOpened('big.zip', {
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.resource),
      'assets/msm_test/textures/block/big.png': picture,
    });
    const platform = stubBringIn(made, undefined, 7);
    const bytes = await packReader(
      platform,
      made.opened.handle,
    )('assets/msm_test/textures/block/big.png');
    expect([...bytes]).toEqual([...picture]);
    expect(platform.read.mock.calls.length).toBe(Math.ceil(picture.length / 7));
    expect(platform.read.mock.calls[1]?.[0].files[0]?.from).toBe(7);
  });

  it('asks again for a file the answer had no room for, and rejects with main’s sentence', async () => {
    const answers: BringInReadAnswer[][] = [
      [{ path: 'a.json', ok: false, reason: 'later', message: 'Ask again.' }],
      [{ path: 'a.json', ok: true, bytes: new Uint8Array([1, 2]), from: 0, size: 2 }],
    ];
    const platform = {
      read: vi.fn<BringInPlatform['read']>(async () => answers.shift() ?? []),
    };
    expect([...(await packReader(platform, 'h')('a.json'))]).toEqual([1, 2]);
    const refusing = {
      read: vi.fn<BringInPlatform['read']>(async () => [
        { path: 'b.json', ok: false, reason: 'damaged', message: 'This file is damaged.' },
      ]),
    };
    await expect(packReader(refusing, 'h')('b.json')).rejects.toThrow('This file is damaged.');
  });
});

describe('the review', () => {
  it('maps the pack and checks it against the version it comes in on', async () => {
    const made = madeUpDataPack();
    const validatorFor = vi.fn(async () => () => []);
    let reads = 0;
    const review = await reviewOf(made.opened, made.read, madeUpContext({ validatorFor }), () => {
      reads += 1;
    });
    expect(validatorFor).toHaveBeenCalledWith(review.plan.target.targetId);
    expect(review.plan.validated).toBe(true);
    expect(reads).toBe(filesToRead(made.opened));
    expect(review.report.comingIn).toBeGreaterThan(0);
    expect(review.report.groups.map((group) => group.id)).toContain('functions');
  }, 30_000);

  it('maps without a check when the schemas cannot be read', async () => {
    const made = madeUpDataPack();
    const review = await reviewOf(
      made.opened,
      made.read,
      madeUpContext({ validatorFor: async () => null, loadHistory: async () => null }),
    );
    expect(review.plan.validated).toBe(false);
  }, 30_000);
});

describe('the review’s words', () => {
  it('names what it is, its name, authors and description', () => {
    const pack = madeUpDataPack().opened;
    const mod = madeUpFabricMod().opened;
    expect(whatItIs(pack)).toBe('A data pack');
    expect(whatItIs(mod)).toBe('A Fabric mod');
    expect(whatItIs({ ...pack, identity: { ...pack.identity, kind: 'neoforge-mod' } })).toBe(
      'A NeoForge mod',
    );
    expect(nameOf(pack)).toBe('msm-made-up-data-pack');
    expect(nameOf(mod)).toBe('MSM Made-up Mod');
    expect(authorsOf(pack)).toBeNull();
    expect(authorsOf(mod)).toBe('By MSM Tester and MSM Helper');
    expect(descriptionOf(pack)).toBe('A pack made up for MCSuperMods tests');
    expect(descriptionOf(mod)).toBe('A mod made up for MCSuperMods tests.');
  });

  it('says sizes in words and why no copy of the original is kept', () => {
    expect(bytesWords(1)).toBe('1 byte');
    expect(bytesWords(640)).toBe('640 bytes');
    expect(bytesWords(12 * 1024)).toBe('12 KB');
    expect(bytesWords(3.4 * 1024 * 1024)).toBe('3.4 MB');
    const pack = madeUpDataPack().opened;
    expect(noCopyReason(pack)).toBeNull();
    expect(noCopyReason({ ...pack, originalKeepable: false })).toBe(
      'It is larger than 256 MB, so no copy is kept.',
    );
  });
});
