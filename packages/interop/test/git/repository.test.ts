import { describe, expect, it } from 'vitest';
import {
  findRepository,
  GitReadError,
  isSafeRefName,
  openProjectRepository,
  openRepository,
  parseGitConfig,
  parsePackedRefs,
} from '../../src/index';
import { MadeUpRepo, memoryGitReader, nodeGitInflate, utf8 } from '../helpers/made-up-git';

async function refusal(promise: Promise<unknown>): Promise<GitReadError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof GitReadError) return error;
    throw error;
  }
  throw new Error('Expected a refusal.');
}

function withCommit(repo: MadeUpRepo): string {
  const tree = repo.treeOf({ 'mods/ruby/msm.project.json': '{}\n' });
  return repo.commit({ tree, message: 'One\n', time: 1_800_000_000 });
}

describe('finding a repository', () => {
  it('walks up from a project folder deep inside the working tree', async () => {
    const repo = new MadeUpRepo('/made-up/repo');
    repo.files.set('/made-up/repo/mods/ruby/msm.project.json', utf8('{}'));
    const location = await findRepository('/made-up/repo/mods/ruby', repo.reader());
    expect(location).toEqual({
      workTree: '/made-up/repo',
      gitDir: '/made-up/repo/.git',
      commonDir: '/made-up/repo/.git',
      projectPath: 'mods/ruby',
    });
  });

  it('takes Windows paths and answers them with forward slashes', async () => {
    const repo = new MadeUpRepo('C:/Users/made-up/repo');
    const location = await findRepository('C:\\Users\\made-up\\repo\\mod', repo.reader());
    expect(location?.gitDir).toBe('C:/Users/made-up/repo/.git');
    expect(location?.projectPath).toBe('mod');
  });

  it('follows a .git file to a worktree git directory and its common directory', async () => {
    const main = new MadeUpRepo('/made-up/main');
    const id = withCommit(main);
    main.ref('refs/heads/side', id);
    main.write('worktrees/side/HEAD', 'ref: refs/heads/side\n');
    main.write('worktrees/side/commondir', '../..\n');
    main.files.set('/made-up/side/.git', utf8('gitdir: ../main/.git/worktrees/side\n'));
    const reader = memoryGitReader(main.files);
    const location = await findRepository('/made-up/side/mods/ruby', reader);
    expect(location).toEqual({
      workTree: '/made-up/side',
      gitDir: '/made-up/main/.git/worktrees/side',
      commonDir: '/made-up/main/.git',
      projectPath: 'mods/ruby',
    });
    const repo = await openRepository(location as NonNullable<typeof location>, reader, {
      inflate: nodeGitInflate,
    });
    expect(await repo.head()).toEqual({
      kind: 'branch',
      ref: 'refs/heads/side',
      branch: 'side',
      id,
    });
  });

  it('answers null at the file system root and for a .git file naming nothing', async () => {
    const reader = memoryGitReader(new Map([['/elsewhere/mod/msm.project.json', utf8('{}')]]));
    expect(await findRepository('/elsewhere/mod', reader)).toBeNull();
    const files = new Map([['/made-up/x/.git', utf8('gitdir: /nowhere/at/all\n')]]);
    expect(await findRepository('/made-up/x/mod', memoryGitReader(files))).toBeNull();
    const outer = new MadeUpRepo('/made-up');
    outer.files.set('/made-up/inner/.git', utf8('not a gitdir line\n'));
    expect(await findRepository('/made-up/inner', outer.reader())).toBeNull();
  });

  it('refuses a hostile .git file and a relative project folder', async () => {
    const files = new Map([['/made-up/x/.git', utf8('gitdir: /tmp/\u0007bell\n')]]);
    expect((await refusal(findRepository('/made-up/x', memoryGitReader(files)))).code).toBe(
      'unsafe-path',
    );
    expect((await refusal(findRepository('relative/mod', memoryGitReader(new Map())))).code).toBe(
      'unsafe-path',
    );
  });

  it('answers null for a folder in no repository through openProjectRepository', async () => {
    expect(await openProjectRepository('/no/repo', memoryGitReader(new Map()))).toBeNull();
  });
});

describe('config refusals', () => {
  it('refuses a SHA-256 repository in one sentence', async () => {
    const repo = new MadeUpRepo();
    repo.write(
      'config',
      '[core]\n\trepositoryformatversion = 1\n[extensions]\n\tobjectFormat = sha256\n',
    );
    const error = await refusal(openProjectRepository(repo.root, repo.reader()));
    expect(error.code).toBe('sha256');
    expect(error.message).toBe(
      'This Git repository names its objects with SHA-256, which MCSuperMods cannot read yet.',
    );
  });

  it('refuses a reftable repository in one sentence', async () => {
    const repo = new MadeUpRepo();
    repo.write(
      'config',
      '[core]\n\trepositoryformatversion = 1\n[extensions]\n\trefStorage = reftable\n',
    );
    const error = await refusal(openProjectRepository(repo.root, repo.reader()));
    expect(error.code).toBe('reftable');
  });

  it('reads sections, subsections, quotes and comments', () => {
    const config = parseGitConfig(
      '# made up\n[Core]\n\tBare = false ; a comment\n[remote "origin"]\n\turl = "x y"\n[extensions]\n\tworktreeConfig\n',
    );
    expect(config.get('core.bare')).toBe('false');
    expect(config.get('remote.origin.url')).toBe('x y');
    expect(config.get('extensions.worktreeconfig')).toBe('true');
  });
});

describe('refs', () => {
  it('reads a symbolic HEAD, a detached HEAD and a branch with no commit yet', async () => {
    const repo = new MadeUpRepo();
    const id = withCommit(repo);
    const open = () => openProjectRepository(repo.root, repo.reader());
    expect(await (await open())?.head()).toEqual({
      kind: 'branch',
      ref: 'refs/heads/main',
      branch: 'main',
      id: null,
    });
    repo.ref('refs/heads/main', id);
    expect((await (await open())?.head())?.id).toBe(id);
    repo.write('HEAD', `${id}\n`);
    expect(await (await open())?.head()).toEqual({ kind: 'detached', id });
  });

  it('reads packed refs with peeled tags, and a loose ref wins over a packed one', async () => {
    const repo = new MadeUpRepo();
    const first = withCommit(repo);
    const tree = repo.treeOf({ 'b.txt': 'b' });
    const second = repo.commit({ tree, parents: [first], message: 'Two\n', time: 1_800_000_100 });
    const tag = repo.object(
      'tag',
      utf8(`object ${second}\ntype commit\ntag v1\ntagger M <m@x.invalid> 1 +0000\n\nmade up\n`),
    );
    repo.write(
      'packed-refs',
      `# pack-refs with: peeled fully-peeled sorted \n${first} refs/heads/main\n${second} refs/heads/topic/one\n${tag} refs/tags/v1\n^${second}\n`,
    );
    const r = await openProjectRepository(repo.root, repo.reader());
    expect(r).not.toBeNull();
    expect((await r?.branches())?.map((b) => [b.name, b.id])).toEqual([
      ['main', first],
      ['topic/one', second],
    ]);
    expect(await r?.resolveCommit('refs/tags/v1')).toBe(second);
    repo.ref('refs/heads/main', second);
    const again = await openProjectRepository(repo.root, repo.reader());
    expect(await again?.resolveCommit('main')).toBe(second);
    expect((await again?.branches())?.find((b) => b.name === 'main')?.id).toBe(second);
    const packed = parsePackedRefs(
      new TextDecoder().decode(repo.files.get(`${repo.gitDir}/packed-refs`)),
    );
    expect(packed.peeled.get('refs/tags/v1')).toBe(second);
  });

  it('refuses a HEAD that points outside the refs and a packed ref with a hostile name', async () => {
    const repo = new MadeUpRepo();
    repo.write('HEAD', 'ref: refs/../../../etc/passwd\n');
    const r = await openProjectRepository(repo.root, repo.reader());
    const error = await refusal(r?.head() ?? Promise.resolve());
    expect(error.code).toBe('unsafe-path');
    expect(error.message).toBe(
      'This Git repository names a file or folder in a way Git itself would not, so MCSuperMods does not read it.',
    );
    expect(() => parsePackedRefs(`${'a'.repeat(40)} refs/heads/../../x\n`)).toThrow(GitReadError);
    expect((await refusal(r?.resolveCommit('../config') ?? Promise.resolve())).code).toBe(
      'unsafe-path',
    );
  });

  it('checks ref names as git does', () => {
    expect(isSafeRefName('refs/heads/main')).toBe(true);
    expect(isSafeRefName('refs/heads/feature/new-mob')).toBe(true);
    for (const bad of [
      'HEAD',
      'refs/heads/../x',
      'refs/heads/.hidden',
      'refs/heads/a.lock',
      'refs/heads/a b',
      'refs/heads/a\\b',
      'refs/heads/',
      'refs/heads/a@{1}',
      'refs/heads/a\u0001',
    ]) {
      expect(isSafeRefName(bad)).toBe(false);
    }
  });
});
