/**
 * Repositories made by the local `git` program in a temporary folder, read back by MSM's reader
 * and compared with what `git` itself says. Skipped when `git` is not on the machine. `git` runs
 * with no global or system configuration and the author set by the environment, only inside the
 * temporary folder; the reader itself never runs it.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fflateGitInflate, type GitRepository, openProjectRepository } from '../../src/index';
import { folderSnapshot, nodeGitInflate, nodeGitReader } from '../helpers/made-up-git';

function hasGit(): boolean {
  try {
    execFileSync('git', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const GIT = hasGit();
let base = '';
let seconds = 1_800_000_000;

function env(): NodeJS.ProcessEnv {
  seconds += 60;
  return {
    PATH: process.env.PATH,
    HOME: base,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Made Up',
    GIT_AUTHOR_EMAIL: 'made.up@example.invalid',
    GIT_COMMITTER_NAME: 'Made Up',
    GIT_COMMITTER_EMAIL: 'made.up@example.invalid',
    GIT_AUTHOR_DATE: `${seconds} +0000`,
    GIT_COMMITTER_DATE: `${seconds} +0000`,
  };
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    env: env(),
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

function put(root: string, path: string, text: string): void {
  const full = `${root}/${path}`;
  mkdirSync(full.slice(0, full.lastIndexOf('/')), { recursive: true });
  writeFileSync(full, text);
}

/** `git log` of the mod folder: id, subject, author's e-mail and time, one commit a line. */
function gitLog(root: string, limit = 500): string[] {
  const out = git(
    root,
    'log',
    '--first-parent',
    `-n${limit}`,
    '--format=%H %at %ae %s',
    '--',
    'mod',
  );
  return out.split('\n').filter((l) => l.length > 0);
}

function ourLog(log: Awaited<ReturnType<GitRepository['log']>>): string[] {
  return log.commits.map((c) => `${c.id} ${c.author.time / 1000} ${c.author.email} ${c.subject}`);
}

/** `git ls-tree -r -l HEAD mod/`: path below mod, id and size. */
function gitFiles(root: string, rev = 'HEAD'): string[] {
  return git(root, 'ls-tree', '-r', '-l', rev, 'mod/')
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => {
      const [meta, path] = l.split('\t') as [string, string];
      const [, , id, size] = meta.split(/\s+/);
      return `${path.slice('mod/'.length)} ${id} ${size}`;
    });
}

describe.skipIf(!GIT)('repositories made by git', () => {
  let repo = '';

  beforeAll(() => {
    base = mkdtempSync(`${tmpdir()}/msm-git-reader-`);
    repo = `${base}/repo`;
    mkdirSync(repo);
    git(repo, 'init', '-q', '-b', 'main');
    put(repo, 'mod/msm.project.json', '{\n  "name": "Ruby"\n}\n');
    put(repo, 'mod/content/ruby/block/ruby_block.json', '{\n  "hardness": 1\n}\n');
    put(repo, 'README.md', 'Made up.\n');
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', 'First of the ruby mod');
    put(repo, 'mod/content/ruby/block/ruby_block.json', '{\n  "hardness": 2\n}\n');
    git(repo, 'commit', '-q', '-am', 'Harder ruby');
    put(repo, 'README.md', 'Made up, twice.\n');
    git(repo, 'commit', '-q', '-am', 'Only the readme');
    put(repo, 'mod/assets/ruby/textures/block/ruby.png', 'not really a picture\n'.repeat(40));
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', 'A picture');
  });

  afterAll(() => {
    if (base !== '') rmSync(base, { recursive: true, force: true });
  });

  const open = async (project: string, inflate = nodeGitInflate) => {
    const r = await openProjectRepository(project, nodeGitReader(), { inflate });
    if (r === null) throw new Error('No repository found.');
    return r;
  };

  it('reads a repository of loose objects as git does, and writes nothing', async () => {
    const before = await folderSnapshot(repo);
    const r = await open(`${repo}/mod`);
    const log = await r.log();
    expect(ourLog(log)).toEqual(gitLog(repo));
    expect(log.commits).toHaveLength(3);
    const files = await r.readTreeFiles(log.commits[0]?.id as string);
    expect(files.files.map((f) => `${f.path} ${f.id} ${f.size}`)).toEqual(gitFiles(repo));
    expect(await folderSnapshot(repo)).toEqual(before);
  });

  it('reads the same after git packs it with deltas and packs the refs', async () => {
    git(repo, 'gc', '-q', '--aggressive', '--prune=now');
    expect(git(repo, 'count-objects', '-v')).toMatch(/in-pack: [1-9]/);
    const before = await folderSnapshot(repo);
    for (const inflate of [nodeGitInflate, fflateGitInflate]) {
      const r = await open(`${repo}/mod`, inflate);
      const log = await r.log();
      expect(ourLog(log)).toEqual(gitLog(repo));
      expect((await r.branches()).map((b) => b.name)).toEqual(['main']);
      const files = await r.readTreeFiles(log.commits[1]?.id as string);
      expect(files.files.map((f) => `${f.path} ${f.id} ${f.size}`)).toEqual(
        gitFiles(repo, 'HEAD~2'),
      );
      const blob = await r.readBlob(
        files.files.find((f) => f.path.endsWith('ruby_block.json'))?.id as string,
      );
      expect(new TextDecoder().decode(blob.bytes)).toBe('{\n  "hardness": 2\n}\n');
    }
    expect(await folderSnapshot(repo)).toEqual(before);
  });

  it('reads a linked worktree through its .git file', async () => {
    git(repo, 'branch', 'side');
    git(repo, 'worktree', 'add', '-q', `${base}/side`, 'side');
    const r = await open(`${base}/side/mod`);
    expect(r.location.workTree).toBe(`${base}/side`);
    expect(await r.head()).toMatchObject({ kind: 'branch', branch: 'side' });
    expect(ourLog(await r.log())).toEqual(gitLog(`${base}/side`));
  });

  it('ends a shallow clone with the sentence of a history that ends', async () => {
    git(base, 'clone', '-q', '--depth', '2', `file://${repo}`, `${base}/shallow`);
    const r = await open(`${base}/shallow/mod`);
    const log = await r.log();
    expect(log.end).toBe('shallow');
    expect(log.sentence).toContain("Git's history ends here");
    expect(ourLog(log)).toEqual(gitLog(`${base}/shallow`));
  });

  it('reads 500 commits of a repository git made with fast-import (timed)', async () => {
    const big = `${base}/big`;
    mkdirSync(big);
    git(big, 'init', '-q', '-b', 'main');
    const lines: string[] = [];
    const fileText = (i: number, n: number) =>
      `${JSON.stringify({ name: `thing_${n}`, version: i, words: 'made up '.repeat(40) }, null, 2)}\n`;
    for (let i = 1; i <= 600; i++) {
      lines.push(
        'commit refs/heads/main',
        `mark :${i}`,
        `committer Made Up <made.up@example.invalid> ${1_800_000_000 + i * 60} +0000`,
      );
      const message = `Change ${i}\n`;
      lines.push(`data ${Buffer.byteLength(message)}`, message);
      if (i > 1) lines.push(`from :${i - 1}`);
      const text = fileText(i, i % 50);
      const path = i % 6 === 0 ? 'README.md' : `mod/content/made/thing/thing_${i % 50}.json`;
      lines.push(`M 100644 inline ${path}`, `data ${Buffer.byteLength(text)}`, text);
    }
    execFileSync('git', ['fast-import', '--quiet'], {
      cwd: big,
      env: env(),
      input: `${lines.join('\n')}\n`,
    });
    git(big, 'reset', '-q', '--hard');
    const timings: string[] = [];
    for (const [name, inflate] of [
      ['node zlib', nodeGitInflate],
      ['fflate', fflateGitInflate],
    ] as const) {
      const started = performance.now();
      const r = await open(`${big}/mod`, inflate);
      const log = await r.log({ limit: 500 });
      const ms = performance.now() - started;
      expect(log.commits).toHaveLength(500);
      expect(ourLog(log)).toEqual(gitLog(big, 500));
      timings.push(
        `${name}: ${ms.toFixed(0)} ms (scanned ${log.scanned}, deltas ${r.objects.stats.deltasApplied})`,
      );
    }
    console.log(`git reader, 500 commits of a fast-import pack: ${timings.join('; ')}`);
  }, 120_000);
});
