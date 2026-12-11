/**
 * Git in the history (B1276, ADR 0153 D8): a mod's commits and a commit's files read through
 * main's own adapter (files kept open, Node's zlib) from repositories written by hand
 * (`made-up-git.ts`) and, where the `git` program is on the machine, made by it in a temporary
 * folder with no configuration of the user's. The folder is the same before and after: nothing
 * under `.git` (or anywhere else) is written, and no program is run by the reader.
 */

import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MadeUpRepo, utf8 } from '../../packages/interop/test/helpers/made-up-git';
import { NodeGitReader } from '../src/main/history/git-points';
import { createHistoryService, type HistoryService } from '../src/main/history/service';
import { MADE_UP_KIND_FOLDERS, snapshot } from './helpers/made-up-history';

const ME = { pid: 4242, startedAt: 1_000, host: 'made-up-host' };

let base: string;
let root: string;
let services: HistoryService[];

function service(): HistoryService {
  const made = createHistoryService({
    currentRoot: async () => root,
    owner: ME,
    alive: () => false,
    log: () => undefined,
  });
  services.push(made);
  return made;
}

async function writeRepo(repo: MadeUpRepo): Promise<void> {
  for (const [path, bytes] of repo.files) {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  }
}

function hasGit(): boolean {
  try {
    execFileSync('git', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const projectFile = (name: string) =>
  `{\n  "formatVersion": 1,\n  "name": "${name}",\n  "namespaces": ["ruby"],\n  "plugins": [],\n  "settings": {},\n  "targets": ["mc-26.3"]\n}\n`;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'msm-main-history-git-'));
  root = join(base, 'ruby-mod');
  await mkdir(root);
  services = [];
});

afterEach(async () => {
  for (const made of services) await made.dispose();
  await rm(base, { recursive: true, force: true });
});

describe('git in the history (B1276)', () => {
  it('reads a made-up repository’s commits and files and writes nothing', async () => {
    const repo = new MadeUpRepo(root.replaceAll('\\', '/'));
    const first = repo.commit({
      tree: repo.treeOf({
        'msm.project.json': projectFile('Ruby Mod'),
        'content/ruby/msm/item/ruby.json':
          '{"data":{"stack":64},"formatVersion":1,"id":"ruby:ruby"}',
      }),
      message: 'Start the ruby mod\n',
      time: 1_800_000_000,
    });
    const second = repo.commit({
      tree: repo.treeOf({
        'msm.project.json': projectFile('Ruby Mod'),
        'content/ruby/msm/item/ruby.json':
          '{"data":{"stack":16},"formatVersion":1,"id":"ruby:ruby"}',
        'assets/ruby/textures/item/ruby.png': 'pretend picture',
        'assets/ruby/textures/item/big.png':
          'version https://git-lfs.github.com/spec/v1\noid sha256:' +
          `${'c'.repeat(64)}\nsize 123456\n`,
      }),
      parents: [first],
      message: 'Smaller stacks, a picture\n\nMore words.\n',
      time: 1_800_000_600,
      author: 'Made-up Maker <maker@example.invalid>',
    });
    const third = repo.commit({
      tree: repo.treeOf({
        'msm.project.json': projectFile('Ruby Mod'),
        'content/ruby/msm/item/ruby.json':
          '{"data":{"stack":16},"formatVersion":1,"id":"ruby:ruby"}',
        'assets/ruby/textures/item/ruby.png': 'pretend picture',
        'assets/ruby/textures/item/big.png':
          'version https://git-lfs.github.com/spec/v1\noid sha256:' +
          `${'c'.repeat(64)}\nsize 123456\n`,
        'README.md': 'Not the mod.',
      }),
      parents: [second],
      message: 'Only the README\n',
      time: 1_800_001_200,
    });
    repo.ref('refs/heads/main', third);
    await writeRepo(repo);
    await writeFile(join(root, 'msm.project.json'), projectFile('Ruby Mod'));

    const before = await snapshot(root);
    const history = service();
    const log = await history.gitLog({});
    expect(log).toEqual({
      ok: true,
      repository: true,
      commits: [
        {
          commit: second,
          subject: 'Smaller stacks, a picture',
          author: 'Made-up Maker',
          createdAt: new Date(1_800_000_600_000).toISOString(),
        },
        {
          commit: first,
          subject: 'Start the ruby mod',
          author: 'Made Up',
          createdAt: new Date(1_800_000_000_000).toISOString(),
        },
      ],
      sentence: null,
    });

    const read = await history.gitRead({ commit: second, kindFolders: MADE_UP_KIND_FOLDERS });
    if (!read.ok) throw new Error(read.message);
    expect(read.point.kind).toBe('git');
    expect(read.point.id).toBe(`git-${second}`);
    expect(read.point.label).toBe('Smaller stacks, a picture');
    expect(Object.keys(read.point.files).sort()).toEqual([
      'assets/ruby/textures/item/ruby.png',
      'content/ruby/msm/item/ruby.json',
      'msm.project.json',
    ]);
    expect(read.point.counts.kinds).toEqual({ 'msm:item': 1 });
    expect(read.lfs).toEqual(['assets/ruby/textures/item/big.png']);
    expect(
      read.files.find((file) => file.path === 'assets/ruby/textures/item/ruby.png')?.bytes,
    ).toEqual(utf8('pretend picture'));
    // The manifest only: no bytes but the project file's, read to know the mod.
    const manifest = await history.gitRead({ commit: first, paths: [] });
    expect(manifest.ok && manifest.files).toEqual([]);
    expect(await history.gitRead({ commit: 'f'.repeat(40) })).toMatchObject({
      ok: false,
      code: 'git-unreadable',
    });

    expect(await snapshot(root)).toEqual(before);
  });

  it('says when a mod is in no repository, and when the repository cannot be read', async () => {
    const history = service();
    expect(await history.gitLog({})).toEqual({
      ok: true,
      repository: false,
      commits: [],
      sentence: null,
    });
    expect(await history.gitRead({ commit: 'a'.repeat(40) })).toMatchObject({
      ok: false,
      code: 'no-repository',
    });
    const repo = new MadeUpRepo(root.replaceAll('\\', '/'));
    repo.write(
      'config',
      '[core]\n\trepositoryformatversion = 1\n[extensions]\n\tobjectformat = sha256\n',
    );
    await writeRepo(repo);
    const fresh = service();
    const refused = await fresh.gitLog({});
    expect(refused).toMatchObject({ ok: false, code: 'git-unreadable' });
    expect(refused.ok ? '' : refused.message).toContain('SHA-256');
  });

  it('keeps a pack file open between ranges and closes it', async () => {
    const path = join(base, 'pack.bin');
    await writeFile(
      path,
      Uint8Array.from({ length: 256 }, (_, index) => index),
    );
    const reader = new NodeGitReader();
    expect([...(await reader.readRange(path, 10, 3))]).toEqual([10, 11, 12]);
    expect([...(await reader.readRange(path, 254, 8))]).toEqual([254, 255]);
    await reader.close();
    expect([...(await reader.readRange(path, 0, 1))]).toEqual([0]);
    await reader.close();
  });

  it.skipIf(!hasGit())(
    'reads 500 commits of a repository git made, through main’s adapter (timed)',
    async () => {
      const env = {
        PATH: process.env.PATH,
        HOME: base,
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_AUTHOR_NAME: 'Made Up',
        GIT_AUTHOR_EMAIL: 'made.up@example.invalid',
        GIT_COMMITTER_NAME: 'Made Up',
        GIT_COMMITTER_EMAIL: 'made.up@example.invalid',
      };
      const run = (args: string[], input?: string) =>
        execFileSync('git', args, { cwd: base, env, ...(input === undefined ? {} : { input }) });
      run(['init', '-q', '-b', 'main', base]);
      const lines: string[] = [];
      const text = (i: number) =>
        `${JSON.stringify({ data: { version: i, words: 'made up '.repeat(30) }, formatVersion: 1, id: `ruby:thing_${i % 50}` }, null, 2)}\n`;
      const add = (path: string, body: string) =>
        lines.push(`M 100644 inline ${path}`, `data ${Buffer.byteLength(body)}`, body);
      for (let i = 1; i <= 600; i++) {
        lines.push(
          'commit refs/heads/main',
          `mark :${i}`,
          `committer Made Up <made.up@example.invalid> ${1_800_000_000 + i * 60} +0000`,
        );
        const message = `Change ${i}\n`;
        lines.push(`data ${Buffer.byteLength(message)}`, message);
        if (i > 1) lines.push(`from :${i - 1}`);
        if (i === 1) add('ruby-mod/msm.project.json', projectFile('Ruby Mod'));
        if (i % 6 === 0) add('README.md', `Change ${i}\n`);
        else add(`ruby-mod/content/ruby/msm/item/thing_${i % 50}.json`, text(i));
      }
      run(['fast-import', '--quiet'], `${lines.join('\n')}\n`);
      run(['reset', '-q', '--hard']);
      const before = await snapshot(base);

      const history = service();
      const started = performance.now();
      const log = await history.gitLog({ limit: 500 });
      const logMs = performance.now() - started;
      if (!log.ok) throw new Error(log.message);
      expect(log.commits).toHaveLength(500);
      expect(log.commits[0]?.subject).toBe('Change 599');
      const readStarted = performance.now();
      const read = await history.gitRead({ commit: log.commits[0]?.commit as string, paths: [] });
      const readMs = performance.now() - readStarted;
      expect(read.ok && read.point.counts.elements).toBe(50);
      expect(await snapshot(base)).toEqual(before);
      console.log(
        `history git, 500 of 600 commits of a fast-import pack through main's adapter: log ${logMs.toFixed(0)} ms, the newest commit as a point ${readMs.toFixed(0)} ms`,
      );
    },
    120_000,
  );
});
