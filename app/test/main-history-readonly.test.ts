/**
 * A mod's folder that cannot be written (ADR 0153 D11, B1276): history says so in one sentence,
 * makes no point and still lists and reads what is there. The tests run as any user, so the
 * folder's refusal is made by Node's file functions answering `EROFS` for paths below it (a
 * real read-only mount behaves the same); where the tests do not run as root, a folder made
 * read-only by its permissions is tried as well.
 */

import { chmod, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refused = vi.hoisted(() => ({ below: null as string | null }));

vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const guard =
    <A extends unknown[], R>(write: (path: never, ...rest: A) => Promise<R>) =>
    async (path: unknown, ...rest: A): Promise<R> => {
      if (refused.below !== null && typeof path === 'string' && path.startsWith(refused.below)) {
        throw Object.assign(new Error(`EROFS: read-only file system, '${path}'`), {
          code: 'EROFS',
        });
      }
      return write(path as never, ...rest);
    };
  return {
    ...real,
    writeFile: guard(real.writeFile),
    mkdir: guard(real.mkdir),
    rename: guard(real.rename),
  };
});

const { createHistoryService } = await import('../src/main/history/service');
const { contentFiles, MADE_UP_KIND_FOLDERS, smallMod, snapshot, writeMod } = await import(
  './helpers/made-up-history'
);

const ME = { pid: 4242, startedAt: 1_000, host: 'made-up-host' };

let base: string;
let root: string;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'msm-main-history-ro-'));
  root = join(base, 'ruby-mod');
  await mkdir(root);
  await writeMod(root, smallMod());
});

afterEach(async () => {
  refused.below = null;
  await chmod(root, 0o755).catch(() => undefined);
  await rm(base, { recursive: true, force: true });
});

function service() {
  return createHistoryService({
    currentRoot: async () => root,
    owner: ME,
    alive: () => false,
    log: () => undefined,
  });
}

const save = () => ({
  kind: 'save' as const,
  label: 'Saved',
  contentFiles: contentFiles(smallMod()),
  kindFolders: MADE_UP_KIND_FOLDERS,
});

describe('a read-only mod folder (B1276)', () => {
  it('turns history off for it with one sentence and writes nothing', async () => {
    const before = await snapshot(root);
    refused.below = root;
    const history = service();
    const answer = await history.record(save());
    expect(answer).toEqual({
      ok: false,
      code: 'read-only',
      message: "This mod's folder cannot be written to, so history cannot make points for it.",
    });
    expect(await history.record(save())).toMatchObject({ ok: false, code: 'read-only' });
    const listed = await history.list();
    expect(listed).toMatchObject({ ok: true, writable: false, points: [] });
    expect(listed.ok && listed.notice).toContain('cannot be written');
    expect(await snapshot(root)).toEqual(before);
    await history.dispose();
  });

  it('still lists and reads the points made before the folder became read-only', async () => {
    const history = service();
    const made = await history.record(save());
    if (!made.ok || made.point === null) throw new Error('No point');
    await history.dispose();
    refused.below = root;
    const later = service();
    const listed = await later.list();
    expect(listed).toMatchObject({ ok: true, writable: false });
    expect(listed.ok && listed.points.map((point) => point.id)).toEqual([made.point.id]);
    expect(await later.read({ id: made.point.id })).toMatchObject({ ok: true });
    await later.dispose();
  });

  it.skipIf(process.getuid?.() === 0 || process.platform === 'win32')(
    'answers the same for a folder whose permissions refuse writing',
    async () => {
      await chmod(root, 0o555);
      const history = service();
      expect(await history.record(save())).toMatchObject({ ok: false, code: 'read-only' });
      await history.dispose();
    },
  );
});
