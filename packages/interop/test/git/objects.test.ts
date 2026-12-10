import { describe, expect, it } from 'vitest';
import {
  applyDelta,
  fflateGitInflate,
  GIT_REFUSAL_SENTENCES,
  GitObjectStore,
  GitReadError,
  MAX_PACK_BYTES,
  parsePackIndex,
} from '../../src/index';
import {
  concat,
  MadeUpRepo,
  makeDelta,
  makePack,
  nodeGitInflate,
  objectId,
  utf8,
} from '../helpers/made-up-git';

function storeOf(repo: MadeUpRepo, limits = {}, inflate = nodeGitInflate): GitObjectStore {
  return new GitObjectStore(repo.reader(), `${repo.gitDir}/objects`, inflate, limits);
}

async function refusal(promise: Promise<unknown>): Promise<GitReadError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof GitReadError) return error;
    throw error;
  }
  throw new Error('Expected a refusal.');
}

const big = (seed: string, lines: number) =>
  Array.from({ length: lines }, (_, i) => `${seed} line ${i} of the made-up file\n`).join('');

describe('loose objects', () => {
  it('reads hand-made loose blobs, trees and commits with their headers', async () => {
    const repo = new MadeUpRepo();
    const blob = repo.blob('{"made":"up"}\n');
    const tree = repo.tree([{ mode: '100644', name: 'a.json', id: blob }]);
    const commit = repo.commit({ tree, message: 'First\n', time: 1_800_000_000 });
    const store = storeOf(repo);
    expect(new TextDecoder().decode((await store.read(blob)).bytes)).toBe('{"made":"up"}\n');
    expect((await store.read(tree)).type).toBe('tree');
    expect(await store.header(commit)).toEqual({
      type: 'commit',
      size: repo.objects.get(commit)?.content.length,
    });
    expect(await store.has(blob)).toBe(true);
  });

  it('reads the same objects with the fflate inflater', async () => {
    const repo = new MadeUpRepo();
    const blob = repo.blob(big('fflate', 400));
    const store = storeOf(repo, {}, fflateGitInflate);
    expect(await store.header(blob)).toEqual({ type: 'blob', size: big('fflate', 400).length });
    expect((await store.read(blob)).bytes).toEqual(utf8(big('fflate', 400)));
  });

  it('refuses a missing object with the sentence of a history that ends', async () => {
    const store = storeOf(new MadeUpRepo());
    const error = await refusal(store.read('0'.repeat(40)));
    expect(error.code).toBe('missing-object');
    expect(error.message).toBe(
      "Git's history ends here: the rest is not in this copy of the repository.",
    );
  });

  it('refuses an object over the size limit before inflating it whole', async () => {
    const repo = new MadeUpRepo();
    const blob = repo.blob(big('large', 50));
    const error = await refusal(storeOf(repo, { maxObjectBytes: 100 }).read(blob));
    expect(error.code).toBe('object-too-large');
    expect(error.message).toBe(GIT_REFUSAL_SENTENCES['object-too-large']);
  });

  it('refuses a loose object whose header lies about its size', async () => {
    const repo = new MadeUpRepo();
    const id = objectId('blob', utf8('abc'));
    const { deflateSync } = await import('node:zlib');
    repo.files.set(
      `${repo.gitDir}/objects/${id.slice(0, 2)}/${id.slice(2)}`,
      deflateSync(utf8('blob 5\0abc')),
    );
    expect((await refusal(storeOf(repo).read(id))).code).toBe('damaged');
  });

  it('refuses a name that is not a full SHA-1', async () => {
    const error = await refusal(storeOf(new MadeUpRepo()).read('../../etc/passwd'));
    expect(error.code).toBe('damaged');
  });
});

describe('packs', () => {
  it('reads a hand-made pack with an offset delta and a ref delta', async () => {
    const repo = new MadeUpRepo();
    const base = utf8(big('base', 200));
    const second = utf8(`${big('base', 200)}one more line\n`);
    const third = utf8(`changed start\n${big('base', 200)}one more line\n`);
    const baseId = objectId('blob', base);
    const secondId = objectId('blob', second);
    repo.pack([
      { type: 'blob', content: base },
      { type: 'blob', content: second, delta: { kind: 'ofs', base: baseId, baseContent: base } },
      { type: 'blob', content: third, delta: { kind: 'ref', base: secondId, baseContent: second } },
    ]);
    const store = storeOf(repo);
    expect((await store.read(objectId('blob', third))).bytes).toEqual(third);
    expect((await store.read(secondId)).bytes).toEqual(second);
    expect(await store.header(objectId('blob', third))).toEqual({
      type: 'blob',
      size: third.length,
    });
    expect(store.stats.deltasApplied).toBeGreaterThanOrEqual(2);
  });

  it('resolves a ref delta whose base is a loose object', async () => {
    const repo = new MadeUpRepo();
    const base = utf8(big('loose base', 100));
    const target = utf8(`${big('loose base', 100)}tail\n`);
    const baseId = repo.blob(base);
    repo.pack([
      { type: 'blob', content: target, delta: { kind: 'ref', base: baseId, baseContent: base } },
    ]);
    const store = storeOf(repo);
    expect((await store.read(objectId('blob', target))).bytes).toEqual(target);
    expect((await store.header(objectId('blob', target))).type).toBe('blob');
  });

  it('refuses a delta chain longer than the depth limit', async () => {
    const repo = new MadeUpRepo();
    const a = utf8(big('a', 50));
    const b = utf8(`${big('a', 50)}b\n`);
    const c = utf8(`${big('a', 50)}b\nc\n`);
    repo.pack([
      { type: 'blob', content: a },
      {
        type: 'blob',
        content: b,
        delta: { kind: 'ofs', base: objectId('blob', a), baseContent: a },
      },
      {
        type: 'blob',
        content: c,
        delta: { kind: 'ofs', base: objectId('blob', b), baseContent: b },
      },
    ]);
    const error = await refusal(storeOf(repo, { maxDeltaDepth: 1 }).read(objectId('blob', c)));
    expect(error.code).toBe('delta-too-deep');
    expect((await storeOf(repo, { maxDeltaDepth: 2 }).read(objectId('blob', c))).bytes).toEqual(c);
  });

  it('refuses a pack over 2 GB by its size, before reading it', async () => {
    const repo = new MadeUpRepo();
    const { name } = repo.pack([{ type: 'blob', content: utf8('x') }]);
    repo.sizes.set(`${repo.gitDir}/objects/pack/${name}.pack`, MAX_PACK_BYTES + 1);
    const error = await refusal(storeOf(repo).read(objectId('blob', utf8('x'))));
    expect(error.code).toBe('pack-too-large');
    expect(error.message).toBe('A Git pack file is over 2 GB, too large for MCSuperMods to read.');
  });

  it('refuses a pack entry over the size limit by its header', async () => {
    const repo = new MadeUpRepo();
    const content = utf8(big('packed large', 40));
    repo.pack([{ type: 'blob', content }]);
    const error = await refusal(
      storeOf(repo, { maxObjectBytes: 64 }).read(objectId('blob', content)),
    );
    expect(error.code).toBe('object-too-large');
  });

  it('ignores a pack whose index is not there yet', async () => {
    const repo = new MadeUpRepo();
    const { name } = repo.pack([{ type: 'blob', content: utf8('half written') }]);
    repo.files.delete(`${repo.gitDir}/objects/pack/${name}.idx`);
    expect((await refusal(storeOf(repo).read(objectId('blob', utf8('half written'))))).code).toBe(
      'missing-object',
    );
  });

  it('refuses a version 1 index as unsupported and a cut-short index as damaged', () => {
    const { index } = makePack([{ type: 'blob', content: utf8('v') }]);
    const v1 = concat([new Uint8Array(1024), new Uint8Array(64)]);
    expect(() => parsePackIndex(v1)).toThrow(GitReadError);
    try {
      parsePackIndex(v1);
    } catch (error) {
      expect((error as GitReadError).code).toBe('unsupported');
    }
    try {
      parsePackIndex(index.subarray(0, index.length - 7));
    } catch (error) {
      expect((error as GitReadError).code).toBe('damaged');
    }
    expect(parsePackIndex(index).count).toBe(1);
  });

  it('refuses a pack whose count disagrees with its index', async () => {
    const repo = new MadeUpRepo();
    const { name } = repo.pack([{ type: 'blob', content: utf8('count') }]);
    const path = `${repo.gitDir}/objects/pack/${name}.pack`;
    const bytes = Uint8Array.from(repo.files.get(path) as Uint8Array);
    bytes[11] = 9;
    repo.files.set(path, bytes);
    expect((await refusal(storeOf(repo).read(objectId('blob', utf8('count'))))).code).toBe(
      'damaged',
    );
  });
});

describe('deltas', () => {
  it('round-trips the helper delta, including copies over 64 KB', () => {
    const base = new Uint8Array(200_000).map((_, i) => (i * 7) % 251);
    const target = concat([base.subarray(0, 150_000), utf8('inserted'), base.subarray(150_000)]);
    expect(applyDelta(base, makeDelta(base, target), 1 << 20)).toEqual(target);
  });

  it('refuses a delta whose copy reaches past its base', () => {
    const base = utf8('short');
    const delta = Uint8Array.from([5, 10, 0x80 | 0x01 | 0x10, 2, 10]);
    expect(() => applyDelta(base, delta, 100)).toThrow(GitReadError);
  });

  it('refuses a base of the wrong size and the reserved instruction', () => {
    expect(() => applyDelta(utf8('abc'), Uint8Array.from([4, 1, 1, 0x41]), 100)).toThrow(
      GitReadError,
    );
    expect(() => applyDelta(utf8('abc'), Uint8Array.from([3, 1, 0]), 100)).toThrow(GitReadError);
  });
});
