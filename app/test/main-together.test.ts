/**
 * Working together, main's folders and bytes (ADR 0162 D1, D6, D7, D-e, D-i, E6, E7; B1475): a
 * guest's working folder made, filled from the host's files, its bytes checked by SHA-256 and
 * deleted on leaving; paths outside the mod's own files refused; the start sweep; a host's
 * staging of a guest's asset bytes only under `assets/`; Keep a copy; the guest open without a
 * Recent entry and with no history. Made-up mods and bytes only.
 */
import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assetOfPath, inPoint } from '@msm/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHistoryService, GUEST_HISTORY_SENTENCE } from '../src/main/history/service';
import { createNodePlatform } from '../src/main/platform/node-platform';
import { createLazyTogetherService } from '../src/main/platform/together';
import {
  TOGETHER_JOIN_MAX_BYTES,
  TOGETHER_OPEN_RECEIVES_MAX,
} from '../src/main/platform/together-facts';
import { isAssetPath, ownFileSegments, sweepTogetherFolders } from '../src/main/together/folders';
import {
  createTogetherService,
  type TogetherProject,
  type TogetherService,
} from '../src/main/together/service';
import { TOGETHER_ASSET_FILE_MAX_BYTES, TOGETHER_SENTENCES } from '../src/shared/together';

const encoder = new TextEncoder();
const ME = { pid: 4242, startedAt: 1_000 };

let temp: string;
let msmHome: string;
let picked: string | null;
let openRoot: string | null;
let guestOpen: boolean;
let logs: string[];

const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** A project service over `openRoot`, as main's is. */
const project: TogetherProject = {
  currentRoot: async () => openRoot,
  async openGuestRoot(path) {
    openRoot = path;
    guestOpen = true;
    return { ok: true };
  },
  isGuestRoot: (root) => guestOpen && root === openRoot,
  async closeRoot() {
    openRoot = null;
    guestOpen = false;
  },
};

function service(): TogetherService {
  return createTogetherService({
    msmHome,
    password: { kind: 'memory' },
    project,
    pickDirectory: async () => picked,
    owner: ME,
    alive: () => false,
    log: (line) => logs.push(line),
  });
}

const projectJson = encoder.encode('{\n  "name": "Ruby tools"\n}\n');
const elementJson = encoder.encode('{\n  "id": "ruby:ruby_block"\n}\n');
const picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5, 6, 7, 8]);

/** Sends `bytes` in chunks of `size`; answers `bytesEnd`'s answer. */
async function send(
  together: TogetherService,
  sessionId: string,
  path: string,
  bytes: Uint8Array,
  mode: 'place' | 'stage',
  options: { claimed?: string; size?: number } = {},
) {
  const begun = await together.bytesBegin({
    sessionId,
    path,
    size: bytes.byteLength,
    sha256: options.claimed ?? sha(bytes),
    mode,
  });
  if (!begun.ok) return begun;
  const step = options.size ?? 5;
  for (let at = 0; at < bytes.byteLength; at += step) {
    const chunk = await together.bytesChunk({
      handle: begun.handle,
      data: bytes.slice(at, at + step),
    });
    expect(chunk.ok).toBe(true);
  }
  return together.bytesEnd({ handle: begun.handle });
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-together-'));
  msmHome = join(temp, 'msm-home');
  picked = null;
  openRoot = null;
  guestOpen = false;
  logs = [];
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('a guest working folder (ADR 0162 D-e)', () => {
  it('is made empty, filled from the host’s files with checked bytes, and deleted on leaving', async () => {
    const together = service();
    const { sessionId } = await together.begin({ role: 'guest' });
    expect(sessionId).toMatch(/^[0-9a-f]{32}$/);
    const folder = join(msmHome, 'together', sessionId, 'project');
    expect(await together.folderCreate({ sessionId })).toEqual({ ok: true });
    expect(await readdir(folder)).toEqual([]);
    expect(
      await together.folderWrite({ sessionId, path: 'msm.project.json', data: projectJson }),
    ).toEqual({ ok: true });
    expect(
      await together.folderWrite({
        sessionId,
        path: 'content/ruby/block/ruby_block.json',
        data: elementJson,
      }),
    ).toEqual({ ok: true });
    const placed = await send(
      together,
      sessionId,
      'assets/ruby/textures/block/ruby.png',
      picture,
      'place',
    );
    expect(placed).toEqual({ ok: true, path: 'assets/ruby/textures/block/ruby.png' });
    expect(
      new Uint8Array(await readFile(join(folder, 'assets/ruby/textures/block/ruby.png'))),
    ).toEqual(picture);
    expect(await readFile(join(folder, 'msm.project.json'), 'utf8')).toBe(
      new TextDecoder().decode(projectJson),
    );
    // Nothing waits in `incoming/` once a file is in place.
    expect(await readdir(join(msmHome, 'together', sessionId, 'incoming'))).toEqual([]);
    const owner = JSON.parse(
      await readFile(join(msmHome, 'together', sessionId, 'owner.json'), 'utf8'),
    );
    expect(owner).toEqual(ME);

    expect(await together.folderOpen({ sessionId })).toEqual({ ok: true });
    expect(openRoot).toBe(folder);
    await together.end({ sessionId });
    expect(await exists(join(msmHome, 'together', sessionId))).toBe(false);
    // The open working folder was closed before it was deleted.
    expect(openRoot).toBeNull();
    // An ended session is refused in words.
    expect(await together.folderCreate({ sessionId })).toEqual({
      ok: false,
      code: 'no-session',
      message: TOGETHER_SENTENCES['no-session'],
    });
  });

  it('refuses paths outside the mod’s own files and outside the folder', async () => {
    const together = service();
    const { sessionId } = await together.begin({ role: 'guest' });
    await together.folderCreate({ sessionId });
    for (const path of [
      '../escape.json',
      '.msm/undo/x/after',
      'original/mod.jar',
      'content/.hidden.json',
      'assets/ruby/textures/block/ruby.png',
      'notes.txt',
      '/etc/passwd',
    ]) {
      const answer = await together.folderWrite({ sessionId, path, data: elementJson });
      expect(answer, path).toMatchObject({ ok: false, code: 'bad-path' });
    }
    for (const path of [
      'content/ruby/block/x.json',
      'msm.project.json',
      'assets/x.png',
      '.msm/a/b',
    ]) {
      const answer = await together.bytesBegin({
        sessionId,
        path,
        size: 1,
        sha256: sha(new Uint8Array([1])),
        mode: 'place',
      });
      expect(answer, path).toMatchObject({ ok: false, code: 'bad-path' });
    }
    // A link inside the working folder that leads outside it.
    const outside = join(temp, 'outside');
    await mkdir(outside, { recursive: true });
    await symlink(outside, join(msmHome, 'together', sessionId, 'project', 'content'));
    expect(
      await together.folderWrite({
        sessionId,
        path: 'content/ruby/block/x.json',
        data: elementJson,
      }),
    ).toMatchObject({ ok: false, code: 'bad-path' });
    await mkdir(join(msmHome, 'together', sessionId, 'project', 'assets'), { recursive: true });
    await symlink(outside, join(msmHome, 'together', sessionId, 'project', 'assets', 'ruby'));
    expect(
      await together.bytesBegin({
        sessionId,
        path: 'assets/ruby/textures/x.png',
        size: 1,
        sha256: sha(new Uint8Array([1])),
        mode: 'place',
      }),
    ).toMatchObject({ ok: false, code: 'bad-path' });
    expect(await readdir(outside)).toEqual([]);
    // Every refusal is one sentence without a folder path.
    expect(TOGETHER_SENTENCES['bad-path']).not.toContain('/');
  });

  it('refuses a file whose bytes do not match their SHA-256, and renames nothing', async () => {
    const together = service();
    const { sessionId } = await together.begin({ role: 'guest' });
    await together.folderCreate({ sessionId });
    const answer = await send(
      together,
      sessionId,
      'assets/ruby/textures/block/ruby.png',
      picture,
      'place',
      {
        claimed: sha(new Uint8Array([9, 9, 9])),
      },
    );
    expect(answer).toEqual({ ok: false, code: 'hash', message: TOGETHER_SENTENCES.hash });
    const folder = join(msmHome, 'together', sessionId, 'project');
    expect(await exists(join(folder, 'assets'))).toBe(false);
    expect(await readdir(join(msmHome, 'together', sessionId, 'incoming'))).toEqual([]);
    // Too few bytes are refused the same way.
    const begun = await together.bytesBegin({
      sessionId,
      path: 'assets/ruby/textures/block/ruby.png',
      size: picture.byteLength,
      sha256: sha(picture),
      mode: 'place',
    });
    if (!begun.ok) throw new Error('not begun');
    await together.bytesChunk({ handle: begun.handle, data: picture.slice(0, 4) });
    expect(await together.bytesEnd({ handle: begun.handle })).toMatchObject({ code: 'hash' });
    // More bytes than announced stop the receive at once.
    const again = await together.bytesBegin({
      sessionId,
      path: 'assets/ruby/textures/block/ruby.png',
      size: 2,
      sha256: sha(picture.slice(0, 2)),
      mode: 'place',
    });
    if (!again.ok) throw new Error('not begun');
    expect(await together.bytesChunk({ handle: again.handle, data: picture })).toMatchObject({
      code: 'too-large',
    });
    expect(await together.bytesEnd({ handle: again.handle })).toMatchObject({ code: 'no-session' });
    expect(await exists(join(folder, 'assets'))).toBe(false);
    expect(await readdir(join(msmHome, 'together', sessionId, 'incoming'))).toEqual([]);
  });

  it('keeps to the limits: one asset file, open receives and a join’s bytes', async () => {
    const together = service();
    const { sessionId } = await together.begin({ role: 'guest' });
    await together.folderCreate({ sessionId });
    const path = (n: number) => `assets/ruby/textures/block/p${n}.png`;
    const begin = (n: number, size: number) =>
      together.bytesBegin({ sessionId, path: path(n), size, sha256: sha(picture), mode: 'place' });
    expect(await begin(0, TOGETHER_ASSET_FILE_MAX_BYTES + 1)).toMatchObject({ code: 'too-large' });
    // Sixteen files of 16 MiB reserve the join's 256 MiB; the next byte is refused.
    const count = TOGETHER_JOIN_MAX_BYTES / TOGETHER_ASSET_FILE_MAX_BYTES;
    expect(count).toBeLessThan(TOGETHER_OPEN_RECEIVES_MAX);
    for (let n = 1; n <= count; n += 1) {
      expect(await begin(n, TOGETHER_ASSET_FILE_MAX_BYTES)).toMatchObject({ ok: true });
    }
    expect(await begin(99, 1)).toMatchObject({ code: 'too-large' });
    expect(
      await together.folderWrite({ sessionId, path: 'msm.project.json', data: projectJson }),
    ).toMatchObject({ code: 'too-large' });
    await together.end({ sessionId });
    expect(await exists(join(msmHome, 'together', sessionId))).toBe(false);
  });
});

describe('the start sweep (ADR 0162 E7)', () => {
  it('deletes the folders of sessions that are gone and keeps another running one’s', async () => {
    const root = join(msmHome, 'together');
    const make = async (name: string, owner: object | null) => {
      await mkdir(join(root, name, 'project', 'content'), { recursive: true });
      if (owner !== null) {
        await writeFile(join(root, name, 'owner.json'), JSON.stringify(owner));
      }
    };
    const dead = 'a'.repeat(32);
    const running = 'b'.repeat(32);
    const noOwner = 'c'.repeat(32);
    const earlierMe = 'd'.repeat(32);
    const damaged = 'e'.repeat(32);
    await make(dead, { pid: 11, startedAt: 5 });
    await make(running, { pid: 22, startedAt: 5 });
    await make(noOwner, null);
    await make(earlierMe, { pid: ME.pid, startedAt: 7 });
    await make(damaged, null);
    await writeFile(join(root, damaged, 'owner.json'), '{ not json');
    await writeFile(join(root, 'stray.txt'), 'x');
    const outside = join(temp, 'kept-outside');
    await mkdir(outside);
    await writeFile(join(outside, 'keep.txt'), 'keep');
    await symlink(outside, join(root, 'f'.repeat(32)));

    const swept = await sweepTogetherFolders(msmHome, ME, (pid) => pid === 22 || pid === ME.pid);
    expect(swept.sort()).toEqual(
      [dead, noOwner, earlierMe, damaged, 'f'.repeat(32), 'stray.txt'].sort(),
    );
    expect(await readdir(root)).toEqual([running]);
    // A link is removed itself, never what it points at.
    expect(await readFile(join(outside, 'keep.txt'), 'utf8')).toBe('keep');
  });

  it('loads nothing when there is no sessions’ folder, and sweeps through the lazy service', async () => {
    const lazy = createLazyTogetherService({
      msmHome,
      password: { kind: 'memory' },
      project,
      pickDirectory: async () => null,
      owner: ME,
      alive: () => false,
    });
    expect(await lazy.sweep()).toEqual([]);
    await mkdir(join(msmHome, 'together', 'a'.repeat(32)), { recursive: true });
    expect(await lazy.sweep()).toEqual(['a'.repeat(32)]);
  });
});

describe('a guest’s bytes on the host (ADR 0162 D6, E6)', () => {
  it('are staged as the ADR 0045 effect only under assets/, the live file untouched', async () => {
    const mod = join(temp, 'ruby-mod');
    await mkdir(join(mod, 'assets/ruby/textures/block'), { recursive: true });
    await writeFile(join(mod, 'msm.project.json'), projectJson);
    const old = new Uint8Array([1, 2, 3]);
    await writeFile(join(mod, 'assets/ruby/textures/block/ruby.png'), old);
    openRoot = mod;
    const together = service();
    const { sessionId } = await together.begin({ role: 'host' });
    for (const path of [
      'content/ruby/block/ruby_block.json',
      'msm.project.json',
      '.msm/undo/x/after',
      'original/mod.jar',
      'assets/../msm.project.json',
    ]) {
      const answer = await send(together, sessionId, path, picture, 'stage');
      expect(answer, path).toMatchObject({ ok: false, code: 'bad-path' });
    }
    // A host never places files into a working folder.
    expect(
      await send(together, sessionId, 'assets/ruby/textures/block/ruby.png', picture, 'place'),
    ).toMatchObject({ ok: false, code: 'no-project' });

    const answer = await send(
      together,
      sessionId,
      'assets/ruby/textures/block/ruby.png',
      picture,
      'stage',
    );
    if (!answer.ok || !('effect' in answer)) throw new Error('no effect');
    const { effect } = answer;
    expect(effect.file).toBe('assets/ruby/textures/block/ruby.png');
    expect(effect.after).toMatch(/^\.msm\/undo\/together-[0-9a-f]{16}\/after$/);
    expect(effect.before).toBe(effect.after.replace(/after$/, 'before'));
    expect(new Uint8Array(await readFile(join(mod, effect.after)))).toEqual(picture);
    expect(new Uint8Array(await readFile(join(mod, effect.before as string)))).toEqual(old);
    // The live file is the session's to write, through the effect.
    expect(new Uint8Array(await readFile(join(mod, effect.file)))).toEqual(old);

    // A new file has no bytes before it.
    const added = await send(together, sessionId, 'assets/ruby/sounds/hum.ogg', picture, 'stage');
    if (!added.ok || !('effect' in added)) throw new Error('no effect');
    expect(added.effect.before).toBeNull();
    expect(await exists(join(mod, 'assets/ruby/sounds/hum.ogg'))).toBe(false);

    // Nothing is staged when no mod is open.
    openRoot = null;
    expect(await send(together, sessionId, 'assets/ruby/x.png', picture, 'stage')).toMatchObject({
      code: 'no-project',
    });
  });

  it('are staged on a guest only into its own open working folder', async () => {
    const together = service();
    const { sessionId } = await together.begin({ role: 'guest' });
    await together.folderCreate({ sessionId });
    await together.folderWrite({ sessionId, path: 'msm.project.json', data: projectJson });
    // Not open yet: refused.
    expect(await send(together, sessionId, 'assets/ruby/x.png', picture, 'stage')).toMatchObject({
      code: 'no-project',
    });
    await together.folderOpen({ sessionId });
    const answer = await send(together, sessionId, 'assets/ruby/x.png', picture, 'stage');
    expect(answer).toMatchObject({ ok: true, effect: { file: 'assets/ruby/x.png', before: null } });
    // Another guest session's working folder is not this one's.
    const other = await together.begin({ role: 'guest' });
    await together.folderCreate({ sessionId: other.sessionId });
    expect(
      await send(together, other.sessionId, 'assets/ruby/x.png', picture, 'stage'),
    ).toMatchObject({ code: 'no-project' });
  });
});

describe('Keep a copy… (ADR 0162 D7)', () => {
  it('copies the mod’s own files into an empty folder and refuses a full one', async () => {
    const together = service();
    const { sessionId } = await together.begin({ role: 'guest' });
    await together.folderCreate({ sessionId });
    await together.folderWrite({ sessionId, path: 'msm.project.json', data: projectJson });
    await together.folderWrite({
      sessionId,
      path: 'content/ruby/block/ruby_block.json',
      data: elementJson,
    });
    await send(together, sessionId, 'assets/ruby/textures/block/ruby.png', picture, 'place');
    // Files a session writes beside the mod's own are never copied.
    const folder = join(msmHome, 'together', sessionId, 'project');
    await mkdir(join(folder, '.msm/undo/1-1'), { recursive: true });
    await writeFile(join(folder, '.msm/undo/1-1/after'), 'x');
    await mkdir(join(folder, 'original'), { recursive: true });
    await writeFile(join(folder, 'original/mod.jar'), 'x');

    picked = null;
    expect(await together.keepCopy({ sessionId })).toMatchObject({ code: 'cancelled' });

    const full = join(temp, 'full');
    await mkdir(full);
    await writeFile(join(full, 'mine.txt'), 'mine');
    picked = full;
    expect(await together.keepCopy({ sessionId })).toEqual({
      ok: false,
      code: 'not-empty',
      message: 'Choose an empty folder for the copy.',
    });
    expect(await readdir(full)).toEqual(['mine.txt']);

    // Never inside the sessions' folders, deleted when a session ends.
    picked = join(msmHome, 'together', 'kept');
    expect(await together.keepCopy({ sessionId })).toMatchObject({ code: 'not-empty' });

    const empty = join(temp, 'My Ruby copy');
    picked = empty;
    expect(await together.keepCopy({ sessionId })).toEqual({ ok: true, root: empty });
    expect((await readdir(empty)).sort()).toEqual(['assets', 'content', 'msm.project.json']);
    expect(
      new Uint8Array(await readFile(join(empty, 'assets/ruby/textures/block/ruby.png'))),
    ).toEqual(picture);
    expect(await readFile(join(empty, 'content/ruby/block/ruby_block.json'), 'utf8')).toBe(
      new TextDecoder().decode(elementJson),
    );
    // The copy outlives the session.
    await together.end({ sessionId });
    expect(await exists(join(empty, 'msm.project.json'))).toBe(true);
  });
});

describe('the guest open (ADR 0162 D1 as found, TQ9)', () => {
  it('opens the working folder without a Recent entry and makes no .msm/history/', async () => {
    const platform = createNodePlatform({
      info: async () => ({ version: '9.9.0', electron: '0', platform: 'test' }),
      dialogs: {
        pickDirectory: async () => null,
        confirmDiscard: async () => true,
        openFiles: async () => [],
        saveFilePath: async () => null,
      },
      showItemInFolder: () => {},
      resizePng: (png) => png,
      msmHome,
      installEnv: { platform: 'linux', home: join(temp, 'home') },
    });
    const together = createTogetherService({
      msmHome,
      password: { kind: 'memory' },
      project: platform.project,
      pickDirectory: async () => null,
      owner: ME,
      alive: () => false,
    });
    const history = createHistoryService({
      currentRoot: () => platform.project.currentRoot(),
      guestRoot: (root) => platform.project.isGuestRoot(root),
      owner: { ...ME, host: 'made-up-host' },
      alive: () => false,
      log: () => undefined,
    });
    const { sessionId } = await together.begin({ role: 'guest' });
    await together.folderCreate({ sessionId });
    await together.folderWrite({ sessionId, path: 'msm.project.json', data: projectJson });
    expect(await together.folderOpen({ sessionId })).toEqual({ ok: true });
    const folder = join(msmHome, 'together', sessionId, 'project');
    expect(await platform.project.currentRoot()).toBe(folder);
    expect(platform.project.isGuestRoot(folder)).toBe(true);
    expect(await platform.project.recent()).toEqual([]);
    // The window's file system reads the working folder as the open mod.
    expect(await platform.fs.readFile('msm.project.json')).toEqual(projectJson);

    const listed = await history.list();
    expect(listed).toEqual({ ok: false, code: 'off', message: GUEST_HISTORY_SENTENCE });
    expect(
      await history.record({ kind: 'save', label: 'Saved', contentFiles: [], kindFolders: {} }),
    ).toMatchObject({ ok: false, code: 'off' });
    expect(await exists(join(folder, '.msm'))).toBe(false);

    // A mod of one's own opened afterwards is in Recent again and keeps its history.
    const own = join(temp, 'own-mod');
    await mkdir(own);
    await writeFile(join(own, 'msm.project.json'), projectJson);
    expect(await platform.project.openRoot(own)).toEqual({ ok: true });
    expect(platform.project.isGuestRoot(own)).toBe(false);
    expect((await platform.project.recent()).map((entry) => entry.root)).toEqual([own]);
    expect(await history.list()).toMatchObject({ ok: true });
    await history.dispose();
  });
});

describe('the mod’s own files (ADR 0153 D1)', () => {
  it('are the paths core’s inPoint and assetOfPath name', () => {
    for (const path of [
      'msm.project.json',
      'content/ruby/block/ruby_block.json',
      'content/x',
      'content',
      'assets/ruby/textures/block/ruby.png',
      'assets/Ruby/x.png',
      'assets/ruby',
      'assets/ruby/.hidden.png',
      'assets/.ruby/x.png',
      '.msm/history/index.json',
      'original/mod.jar',
      'kept/data/x.json',
      'README.md',
      '/msm.project.json',
      'content/../msm.project.json',
      'content//x.json',
      'content\\x.json',
      './msm.project.json',
      '',
    ]) {
      expect(ownFileSegments(path) !== null, path).toBe(inPoint(path));
      expect(isAssetPath(path), path).toBe(assetOfPath(path) !== undefined);
    }
  });
});
