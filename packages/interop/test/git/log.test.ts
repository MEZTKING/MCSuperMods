import { describe, expect, it } from 'vitest';
import {
  GIT_LFS_POINTER_START,
  GitReadError,
  type GitRepository,
  openProjectRepository,
  parseCommit,
} from '../../src/index';
import { MadeUpRepo, nodeGitInflate, objectId, utf8 } from '../helpers/made-up-git';

async function open(repo: MadeUpRepo, project = repo.root): Promise<GitRepository> {
  const r = await openProjectRepository(project, repo.reader(), { inflate: nodeGitInflate });
  if (r === null) throw new Error('No repository.');
  return r;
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

/** A history: each step is the files of the project folder `mod/` and of the readme at the top. */
function history(repo: MadeUpRepo, steps: Record<string, string>[]): string[] {
  const ids: string[] = [];
  steps.forEach((files, i) => {
    const tree = repo.treeOf(files);
    const parents = ids.length === 0 ? [] : [ids[ids.length - 1] as string];
    ids.push(
      repo.commit({
        tree,
        parents,
        message: `Step ${i}\n\nMore words.\n`,
        time: 1_800_000_000 + i * 60,
      }),
    );
  });
  repo.ref('refs/heads/main', ids[ids.length - 1] as string);
  return ids;
}

const steps = [
  { 'README.md': 'one', 'mod/msm.project.json': '{"name":"a"}', 'mod/content/x/a.json': '1' },
  { 'README.md': 'two', 'mod/msm.project.json': '{"name":"a"}', 'mod/content/x/a.json': '1' },
  { 'README.md': 'two', 'mod/msm.project.json': '{"name":"a"}', 'mod/content/x/a.json': '2' },
  { 'README.md': 'two', 'mod/msm.project.json': '{"name":"b"}', 'mod/content/x/a.json': '2' },
  { 'README.md': 'three', 'mod/msm.project.json': '{"name":"b"}', 'mod/content/x/a.json': '2' },
];

describe('the log', () => {
  it('keeps only the commits that touched the mod, newest first', async () => {
    const repo = new MadeUpRepo();
    const ids = history(repo, steps);
    const r = await open(repo, `${repo.root}/mod`);
    const log = await r.log();
    expect(log.commits.map((c) => c.id)).toEqual([ids[3], ids[2], ids[0]]);
    expect(log.end).toBe('start');
    expect(log.commits[0]?.subject).toBe('Step 3');
    expect(log.commits[0]?.author).toEqual({
      name: 'Made Up',
      email: 'made.up@example.invalid',
      time: (1_800_000_000 + 180) * 1000,
      timezoneMinutes: 60,
    });
  });

  it('narrows to given project paths and stops at the limit', async () => {
    const repo = new MadeUpRepo();
    const ids = history(repo, steps);
    const r = await open(repo, `${repo.root}/mod`);
    expect((await r.log({ paths: ['content'] })).commits.map((c) => c.id)).toEqual([
      ids[2],
      ids[0],
    ]);
    expect((await r.log({ paths: ['msm.project.json', 'content'] })).commits).toHaveLength(3);
    const limited = await r.log({ limit: 1 });
    expect(limited.commits.map((c) => c.id)).toEqual([ids[3]]);
    expect(limited.end).toBe('limit');
    expect((await r.log({ paths: ['nothing/here'] })).commits).toEqual([]);
  });

  it('walks the first parent of a merge only', async () => {
    const repo = new MadeUpRepo();
    const [base] = history(repo, [{ 'a.txt': '1' }]);
    const side = repo.commit({
      tree: repo.treeOf({ 'a.txt': 'side' }),
      parents: [base as string],
      message: 'Side\n',
      time: 1_800_000_500,
    });
    const main = repo.commit({
      tree: repo.treeOf({ 'a.txt': '2' }),
      parents: [base as string],
      message: 'Main\n',
      time: 1_800_000_600,
    });
    const merge = repo.commit({
      tree: repo.treeOf({ 'a.txt': 'merged' }),
      parents: [main, side],
      message: 'Merge\n',
      time: 1_800_000_700,
    });
    repo.ref('refs/heads/main', merge);
    const log = await (await open(repo)).log();
    expect(log.commits.map((c) => c.subject)).toEqual(['Merge', 'Main', 'Step 0']);
  });

  it('answers an empty log for a branch with no commit', async () => {
    const log = await (await open(new MadeUpRepo())).log();
    expect(log).toEqual({ commits: [], end: 'empty', scanned: 0 });
  });

  it('ends at a shallow copy with the sentence of a history that ends', async () => {
    const repo = new MadeUpRepo();
    const ids = history(repo, steps);
    const cut = ids[2] as string;
    repo.write('shallow', `${cut}\n`);
    for (const id of [ids[0], ids[1]]) {
      repo.files.delete(
        `${repo.gitDir}/objects/${(id as string).slice(0, 2)}/${(id as string).slice(2)}`,
      );
    }
    const log = await (await open(repo, `${repo.root}/mod`)).log();
    expect(log.commits.map((c) => c.id)).toEqual([ids[3], ids[2]]);
    expect(log.end).toBe('shallow');
    expect(log.sentence).toBe(
      "Git's history ends here: the rest is not in this copy of the repository.",
    );
  });

  it('ends at a missing parent the same way', async () => {
    const repo = new MadeUpRepo();
    const ids = history(repo, steps);
    const gone = ids[1] as string;
    repo.files.delete(`${repo.gitDir}/objects/${gone.slice(0, 2)}/${gone.slice(2)}`);
    const log = await (await open(repo, `${repo.root}/mod`)).log();
    expect(log.end).toBe('missing');
    expect(log.commits.map((c) => c.id)).toEqual([ids[3], ids[2]]);
    expect(log.sentence).toContain("Git's history ends here");
  });

  it('reads a history stored in a pack with deltas the same as loose', async () => {
    const loose = new MadeUpRepo();
    const ids = history(loose, steps);
    const packed = new MadeUpRepo();
    const order = [...loose.objects.entries()];
    const entries = order.map(([, o], i) => {
      const previous = order[i - 1]?.[1];
      if (previous !== undefined && previous.type === o.type && i % 2 === 0) {
        return {
          ...o,
          delta: {
            kind: 'ofs' as const,
            base: objectId(previous.type, previous.content),
            baseContent: previous.content,
          },
        };
      }
      return o;
    });
    packed.pack(entries);
    packed.ref('refs/heads/main', ids[ids.length - 1] as string);
    const a = await (await open(loose, `${loose.root}/mod`)).log();
    const b = await (await open(packed, `${packed.root}/mod`)).log();
    expect(b.commits).toEqual(a.commits);
  });
});

describe("a commit's files", () => {
  it('lists the files below the project folder with ids and sizes', async () => {
    const repo = new MadeUpRepo();
    const ids = history(repo, steps);
    const r = await open(repo, `${repo.root}/mod`);
    const files = await r.readTreeFiles(ids[3] as string);
    expect(files.files.map((f) => [f.path, f.size])).toEqual([
      ['content/x/a.json', 1],
      ['msm.project.json', 12],
    ]);
    expect(files.files[1]?.id).toBe(objectId('blob', utf8('{"name":"b"}')));
    const only = await r.readTreeFiles(ids[3] as string, { paths: ['content'], sizes: false });
    expect(only.files.map((f) => [f.path, f.size])).toEqual([['content/x/a.json', -1]]);
    expect(new TextDecoder().decode((await r.readBlob(only.files[0]?.id as string)).bytes)).toBe(
      '2',
    );
  });

  it('names symbolic links, submodules and Git LFS pointers and never follows them', async () => {
    const repo = new MadeUpRepo();
    const pointer = `${GIT_LFS_POINTER_START}\noid sha256:${'ab'.repeat(32)}\nsize 123456\n`;
    const assets = repo.tree([
      { mode: '100644', name: 'big.png', id: repo.blob(pointer) },
      { mode: '120000', name: 'link.png', id: repo.blob('../../../etc/passwd') },
      { mode: '160000', name: 'library', id: 'c'.repeat(40) },
      { mode: '100755', name: 'run.sh', id: repo.blob('#!/bin/sh\n') },
    ]);
    const tree = repo.tree([{ mode: '40000', name: 'assets', id: assets }]);
    const commit = repo.commit({ tree, message: 'Assets\n', time: 1_800_000_000 });
    const r = await open(repo);
    const files = await r.readTreeFiles(commit, { lfs: true });
    expect(files.symlinks).toEqual(['assets/link.png']);
    expect(files.submodules).toEqual(['assets/library']);
    expect(files.files.map((f) => [f.path, f.lfs === true, f.executable])).toEqual([
      ['assets/big.png', true, false],
      ['assets/run.sh', false, true],
    ]);
    const blob = await r.readBlob(files.files[0]?.id as string);
    expect(blob.lfsPointer).toEqual({ oid: 'ab'.repeat(32), size: 123456 });
  });

  it('refuses a blob over the asked size before reading it', async () => {
    const repo = new MadeUpRepo();
    const id = repo.blob('x'.repeat(5000));
    const r = await open(repo);
    const error = await refusal(r.readBlob(id, { maxBytes: 4096 }));
    expect(error.code).toBe('object-too-large');
    expect(error.message).toBe(
      "A file in Git's history is over 64 MB, too large for MCSuperMods to read.",
    );
  });

  it('refuses a tree naming .., .git or a backslash path', async () => {
    const repo = new MadeUpRepo();
    const blob = repo.blob('x');
    for (const name of ['..', '.GIT', 'a\\..\\..\\b']) {
      const tree = repo.tree([{ mode: '100644', name, id: blob }]);
      const commit = repo.commit({ tree, message: name, time: 1 });
      const error = await refusal((await open(repo)).readTreeFiles(commit));
      expect(error.code).toBe('unsafe-path');
    }
  });

  it('refuses a project path that leaves the project', async () => {
    const repo = new MadeUpRepo();
    const [id] = history(repo, steps);
    const r = await open(repo, `${repo.root}/mod`);
    expect((await refusal(r.readTreeFiles(id as string, { paths: ['../README.md'] }))).code).toBe(
      'unsafe-path',
    );
    expect((await refusal(r.log({ paths: ['/etc'] }))).code).toBe('unsafe-path');
  });
});

describe('commit parsing', () => {
  it('reads a signed commit with an encoding and a multi-line header', () => {
    const tree = 'a'.repeat(40);
    const text = [
      `tree ${tree}`,
      `parent ${'b'.repeat(40)}`,
      `parent ${'c'.repeat(40)}`,
      'author Ann Example <ann@example.invalid> 1700000000 -0530',
      'committer Bo <bo@example.invalid> 1700000100 +0000',
      'encoding ISO-8859-1',
      'gpgsig -----BEGIN PGP SIGNATURE-----',
      ' ',
      ' made up',
      ' -----END PGP SIGNATURE-----',
      '',
      'Subject line  ',
      '',
      'Body.',
    ].join('\n');
    const commit = parseCommit('d'.repeat(40), utf8(text));
    expect(commit.parents).toEqual(['b'.repeat(40), 'c'.repeat(40)]);
    expect(commit.author.timezoneMinutes).toBe(-330);
    expect(commit.committer.time).toBe(1_700_000_100_000);
    expect(commit.encoding).toBe('ISO-8859-1');
    expect(commit.subject).toBe('Subject line');
    expect(commit.message).toBe('Subject line  \n\nBody.');
  });

  it('refuses a commit with no tree', () => {
    expect(() => parseCommit('d'.repeat(40), utf8('author A <a@b> 1 +0000\n\nx'))).toThrow(
      GitReadError,
    );
  });
});

describe('timing', () => {
  it('reads 500 commits of a made-up repository, loose and packed with deltas (timed)', async () => {
    const loose = new MadeUpRepo();
    const ids: string[] = [];
    const files: Record<string, string> = { 'README.md': 'made up' };
    for (let i = 0; i < 50; i++) files[`mod/content/made/thing/thing_${i}.json`] = `{"n":${i}}`;
    for (let i = 1; i <= 600; i++) {
      if (i % 6 === 0) files['README.md'] = `made up ${i}`;
      else
        files[`mod/content/made/thing/thing_${i % 50}.json`] =
          `{"n":${i % 50},"version":${i},"words":"${'made up '.repeat(40)}"}`;
      const parents = ids.length === 0 ? [] : [ids[ids.length - 1] as string];
      ids.push(
        loose.commit({
          tree: loose.treeOf(files),
          parents,
          message: `Change ${i}\n`,
          time: 1_800_000_000 + i * 60,
        }),
      );
    }
    loose.ref('refs/heads/main', ids[ids.length - 1] as string);
    const packed = new MadeUpRepo();
    const order = [...loose.objects.entries()];
    const lastOfType = new Map<
      string,
      { type: 'commit' | 'tree' | 'blob' | 'tag'; content: Uint8Array }
    >();
    packed.pack(
      order.map(([, o]) => {
        const previous = lastOfType.get(o.type);
        lastOfType.set(o.type, o);
        return previous === undefined
          ? o
          : {
              ...o,
              delta: {
                kind: 'ofs' as const,
                base: objectId(previous.type, previous.content),
                baseContent: previous.content,
              },
            };
      }),
    );
    packed.ref('refs/heads/main', ids[ids.length - 1] as string);
    const timings: string[] = [];
    for (const [name, repo] of [
      ['loose', loose],
      ['packed', packed],
    ] as const) {
      const started = performance.now();
      const log = await (await open(repo, `${repo.root}/mod`)).log({ limit: 500 });
      timings.push(`${name} ${(performance.now() - started).toFixed(0)} ms`);
      expect(log.commits).toHaveLength(500);
      // Change 600 touched only the readme, outside the mod.
      expect(log.commits[0]?.subject).toBe('Change 599');
    }
    console.log(`git reader, 500 commits of a made-up repository in memory: ${timings.join(', ')}`);
  }, 120_000);
});
