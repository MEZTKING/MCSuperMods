import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { blobPath, HISTORY_LOCK_FILE, pointPath } from '@msm/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHistoryService, type HistoryService } from '../src/main/history/service';
import { createLazyHistoryService } from '../src/main/platform/project-history';
import type { HistoryChanged, HistoryRecordRequest } from '../src/shared/history';
import {
  contentFiles,
  MADE_UP_KIND_FOLDERS,
  pseudoBytes,
  smallMod,
  snapshot,
  writeMod,
} from './helpers/made-up-history';

const encoder = new TextEncoder();
const ME = { pid: 4242, startedAt: 1_000, host: 'made-up-host' };
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

let base: string;
let root: string;
let now: number;
let openRoot: string | null;
let alive: Set<number>;
let services: HistoryService[];

function service(owner = ME): HistoryService {
  const made = createHistoryService({
    currentRoot: async () => openRoot,
    owner,
    alive: (pid) => alive.has(pid),
    now: () => now,
    log: () => undefined,
  });
  services.push(made);
  return made;
}

function save(label: string, mod = smallMod()): HistoryRecordRequest {
  return {
    kind: 'save',
    label,
    contentFiles: contentFiles(mod),
    kindFolders: MADE_UP_KIND_FOLDERS,
  };
}

function ok<T extends { ok: boolean }>(answer: T): Extract<T, { ok: true }> {
  if (!answer.ok) throw new Error(`Expected ok, got ${JSON.stringify(answer)}`);
  return answer as Extract<T, { ok: true }>;
}

async function blobFiles(): Promise<string[]> {
  const dir = join(root, '.msm', 'history', 'blobs');
  const out: string[] = [];
  for (const folder of await readdir(dir).catch(() => [] as string[])) {
    for (const name of await readdir(join(dir, folder))) out.push(name);
  }
  return out.sort();
}

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'msm-main-history-'));
  root = join(base, 'ruby-mod');
  await mkdir(root);
  await writeMod(root, smallMod());
  openRoot = root;
  now = Date.parse('2026-12-10T12:00:00.000Z');
  alive = new Set([ME.pid]);
  services = [];
});

afterEach(async () => {
  for (const made of services) await made.dispose();
  await rm(base, { recursive: true, force: true });
});

describe('the history store in main (B1276)', () => {
  it('makes a point of a made-up mod and writes nothing outside .msm/history/', async () => {
    const before = await snapshot(root);
    const history = service();
    const changes: HistoryChanged[] = [];
    history.onChanged((change) => changes.push(change));

    const made = ok(await history.record(save('Ruby block added')));
    expect(made.made).toBe(true);
    expect(made.point?.label).toBe('Ruby block added');
    expect(made.point?.files).toBe(8);
    expect(made.point?.counts).toEqual({
      elements: 4,
      kinds: { 'minecraft:recipe': 1, 'msm:block': 2, 'msm:item': 1 },
      pictures: 2,
      sounds: 1,
      otherAssets: 0,
    });
    expect(made.blobsWritten).toBe(8);
    expect(changes).toEqual([{ reason: 'recorded', id: made.point?.id }]);

    // Nothing but `.msm/history/` (and the `.msm/` folder holding it) is new or changed.
    const after = await snapshot(root, '.msm/history');
    after.delete('.msm/');
    expect(after).toEqual(before);
    expect(await readdir(join(root, '.msm'))).toEqual(['history']);

    const listed = ok(await history.list());
    expect(listed.points.map((point) => point.id)).toEqual([made.point?.id]);
    expect(listed.writable).toBe(true);

    // Read back, every file equal to what was sent or is on disk.
    const read = ok(await history.read({ id: made.point?.id as string }));
    expect(read.point.kind).toBe('save');
    expect(read.point.project.name).toBe('Ruby Mod');
    const byPath = new Map(read.files.map((file) => [file.path, file.bytes]));
    for (const file of contentFiles(smallMod())) expect(byPath.get(file.path)).toEqual(file.bytes);
    for (const [path, bytes] of smallMod().assets) expect(byPath.get(path)).toEqual(bytes);
    // ADR 0156: two kinds with one id are two files of the point, never one.
    expect(read.point.files['content/ruby/recipe/ruby_block.json']).toBeDefined();
    expect(read.point.files['content/ruby/msm/block/ruby_block.json']?.bodySha256).toMatch(
      /^[0-9a-f]{64}$/,
    );
  });

  it('stores one blob for a second save with one change, and no point for none', async () => {
    const history = service();
    ok(await history.record(save('First')));
    const same = ok(await history.record(save('Nothing changed')));
    expect(same.made).toBe(false);
    expect(ok(await history.list()).points).toHaveLength(1);

    const mod = smallMod();
    mod.content.set(
      'content/ruby/msm/item/ruby.json',
      '{\n  "data": {\n    "stack": 16\n  },\n  "formatVersion": 1,\n  "id": "ruby:ruby"\n}\n',
    );
    const before = (await blobFiles()).length;
    const second = ok(await history.record(save('Ruby changed', mod)));
    expect(second.made).toBe(true);
    expect(second.blobsWritten).toBe(1);
    expect((await blobFiles()).length).toBe(before + 1);

    // A named point is made even when nothing differs.
    const named = ok(
      await history.record({ ...save('Now', mod), kind: 'named', name: 'Before the new mob' }),
    );
    expect(named.made).toBe(true);
    expect(named.blobsWritten).toBe(0);
    expect(named.point?.name).toBe('Before the new mob');
  });

  it('hashes a changed picture again and skips an unchanged one by its size and time', async () => {
    const history = service();
    ok(await history.record(save('First')));
    const picture = join(root, 'assets', 'ruby', 'textures', 'item', 'ruby.png');
    await writeFile(picture, pseudoBytes('a new ruby', 400));
    await utimes(picture, new Date(now + 5_000), new Date(now + 5_000));
    const second = ok(await history.record(save('Picture changed')));
    expect(second.made).toBe(true);
    expect(second.blobsWritten).toBe(1);
    const cache = JSON.parse(
      await readFile(join(root, '.msm', 'history', 'stat-cache.json'), 'utf8'),
    ) as { files: Record<string, unknown> };
    expect(Object.keys(cache.files).sort()).toEqual([...smallMod().assets.keys()].sort());
  });

  it('makes a point of what is on disk when no files are sent (changed outside MSM)', async () => {
    const history = service();
    ok(await history.record(save('First')));
    await writeFile(
      join(root, 'content', 'ruby', 'msm', 'item', 'ruby.json'),
      '{"data":{"stack":1},"formatVersion":1,"id":"ruby:ruby"}',
    );
    const outside = ok(
      await history.record({ kind: 'outside', label: 'Changed outside MCSuperMods' }),
    );
    expect(outside.made).toBe(true);
    expect(outside.blobsWritten).toBe(1);
    // Again with nothing changed: no point.
    const again = ok(await history.record({ kind: 'outside', label: 'Changed outside' }));
    expect(again.made).toBe(false);
  });

  it('refuses a damaged blob on read, naming the file', async () => {
    const history = service();
    const made = ok(await history.record(save('First')));
    const read = ok(await history.read({ id: made.point?.id as string, paths: [] }));
    const sha = read.point.files['assets/ruby/textures/item/ruby.png']?.sha256 as string;
    const abs = join(root, ...blobPath(sha).split('/'));
    await writeFile(abs, gzipSync(Buffer.from('not the picture')));
    const answer = await history.read({ id: made.point?.id as string });
    expect(answer).toMatchObject({ ok: false, code: 'damaged' });
    expect(answer.ok ? '' : answer.message).toContain('assets/ruby/textures/item/ruby.png');
    // A file the point does not hold, and a point that is not there.
    expect(
      await history.read({ id: made.point?.id as string, paths: ['content/ruby/none.json'] }),
    ).toMatchObject({ ok: false, code: 'bad-request' });
    expect(await history.read({ id: 'p99-none' })).toMatchObject({ ok: false, code: 'not-found' });
  });

  it('refuses files a point never holds from the window', async () => {
    const history = service();
    const files = contentFiles(smallMod());
    for (const path of ['assets/ruby/x.png', 'content/ruby/../../escape.json']) {
      const answer = await history.record({
        kind: 'save',
        label: 'x',
        contentFiles: [...files, { path, bytes: encoder.encode('{}') }],
      });
      expect(answer).toMatchObject({ ok: false, code: 'bad-request' });
    }
    expect(
      await history.record({ kind: 'save', label: 'x', contentFiles: files.slice(1) }),
    ).toMatchObject({ ok: false, code: 'bad-request' });
  });

  it('keeps the lock while another window runs, takes a stale one over and lets it go', async () => {
    const other = { pid: 777, startedAt: 5, host: ME.host };
    alive.add(other.pid);
    const first = service(other);
    ok(await first.record(save('Theirs')));
    const lock = JSON.parse(await readFile(join(root, ...HISTORY_LOCK_FILE.split('/')), 'utf8'));
    expect(lock).toEqual(other);

    const mine = service();
    expect(await mine.record(save('Mine'))).toMatchObject({ ok: false, code: 'locked' });
    const listed = ok(await mine.list());
    expect(listed.writable).toBe(false);
    expect(listed.points).toHaveLength(1);
    expect(await mine.read({ id: listed.points[0]?.id as string, paths: [] })).toMatchObject({
      ok: true,
    });

    // The other process ends without letting go: the lock is stale and taken over.
    alive.delete(other.pid);
    const mod = smallMod();
    mod.project.name = 'Ruby Mod 2';
    ok(await mine.record(save('Mine', mod)));
    expect(JSON.parse(await readFile(join(root, ...HISTORY_LOCK_FILE.split('/')), 'utf8'))).toEqual(
      ME,
    );

    // Opening another mod lets this one go.
    const second = join(base, 'second-mod');
    await mkdir(second);
    await writeMod(second, smallMod('Second'));
    openRoot = second;
    ok(await mine.record(save('In the second mod', smallMod('Second'))));
    await expect(readFile(join(root, ...HISTORY_LOCK_FILE.split('/')))).rejects.toThrow();
    await mine.dispose();
    await expect(readFile(join(second, ...HISTORY_LOCK_FILE.split('/')))).rejects.toThrow();
  });

  it('prunes by age and cap, keeps named points, and sweeps blobs and old temporary files', async () => {
    const history = service();
    const start = now - 40 * DAY;
    const ids: string[] = [];
    for (let day = 0; day < 40; day++) {
      for (const hour of [9, 15]) {
        now = start + day * DAY + hour * HOUR;
        const mod = smallMod();
        mod.content.set(
          'content/ruby/msm/item/ruby.json',
          `{"data":{"stack":${day * 24 + hour}},"formatVersion":1,"id":"ruby:ruby"}`,
        );
        const made = ok(
          await history.record({
            ...save(`Day ${day} ${hour}`, mod),
            ...(day === 2 && hour === 9 ? { kind: 'named' as const, name: 'Kept' } : {}),
          }),
        );
        ids.push(made.point?.id as string);
      }
    }
    now = start + 40 * DAY + 12 * HOUR;
    const leftover = join(root, '.msm', 'history', 'blobs', '.leftover.json.abc123.tmp');
    await mkdir(join(root, '.msm', 'history', 'blobs'), { recursive: true });
    await writeFile(leftover, 'cut short');
    await utimes(leftover, new Date(now - 2 * HOUR), new Date(now - 2 * HOUR));
    const orphan = pseudoBytes('a blob no point names', 100);
    const { createHash } = await import('node:crypto');
    const orphanSha = createHash('sha256').update(orphan).digest('hex');
    await mkdir(join(root, '.msm', 'history', 'blobs', orphanSha.slice(0, 2)), { recursive: true });
    await writeFile(join(root, ...blobPath(orphanSha).split('/')), gzipSync(orphan));

    const before = ok(await history.size());
    expect(before.points).toBe(80);

    const dry = ok(await history.prune({ dryRun: true, held: [ids[1] as string] }));
    expect(dry.removed.length).toBeGreaterThan(30);
    expect(ok(await history.size()).points).toBe(80);
    expect(dry.removed.map((point) => point.id)).not.toContain(ids[4]);
    expect(dry.removed.map((point) => point.id)).not.toContain(ids[1]);

    const pruned = ok(await history.prune({ held: [ids[1] as string] }));
    expect(pruned.removed).toEqual(dry.removed);
    const after = ok(await history.list());
    expect(after.points).toHaveLength(80 - pruned.removed.length);
    expect(after.points.map((point) => point.id)).toContain(ids[4]); // named
    expect(after.points[0]?.id).toBe(ids[ids.length - 1]); // newest first, kept
    expect(pruned.blobsDeleted).toBeGreaterThan(pruned.removed.length - 1);
    await expect(readFile(leftover)).rejects.toThrow();
    await expect(readFile(join(root, ...blobPath(orphanSha).split('/')))).rejects.toThrow();
    // Every kept point still reads back whole.
    for (const point of after.points) {
      expect((await history.read({ id: point.id })).ok).toBe(true);
    }

    // By the cap: down to the newest, the named and the held point.
    const capped = ok(await history.prune({ capBytes: 1, held: [ids[1] as string] }));
    expect(capped.removed.every((point) => point.reason === 'cap')).toBe(true);
    expect(
      ok(await history.list())
        .points.map((point) => point.id)
        .sort(),
    ).toEqual([ids[1], ids[4], ids[ids.length - 1]].sort());
  });

  it('deletes a point on the user’s press and only the blobs no other point names', async () => {
    const history = service();
    const first = ok(await history.record(save('First')));
    const mod = smallMod();
    mod.assets.set('assets/ruby/textures/item/ruby.png', pseudoBytes('new', 400));
    await writeFile(
      join(root, 'assets', 'ruby', 'textures', 'item', 'ruby.png'),
      pseudoBytes('new', 400),
    );
    ok(await history.record(save('Second', mod)));
    const blobs = (await blobFiles()).length;
    const deleted = ok(await history.delete({ id: first.point?.id as string }));
    expect(deleted.blobsDeleted).toBe(1);
    expect((await blobFiles()).length).toBe(blobs - 1);
    expect(ok(await history.list()).points).toHaveLength(1);
  });

  it('lists a damaged manifest as damaged, skips it and never deletes it', async () => {
    const history = service();
    ok(await history.record(save('First')));
    const mod = smallMod();
    mod.project.name = 'Renamed';
    const second = ok(await history.record(save('Second', mod)));
    const manifest = join(root, ...pointPath(second.point?.sequence as number).split('/'));
    await writeFile(manifest, '{ "formatVersion": 1, "id": ');
    await rm(join(root, '.msm', 'history', 'index.json'));
    const fresh = service({ ...ME });
    const listed = ok(await fresh.list());
    expect(listed.points.map((point) => point.label)).toEqual(['First']);
    expect(listed.damaged).toEqual([
      { file: `${second.point?.sequence}.json`, reason: expect.any(String) },
    ]);
    ok(await fresh.prune({ capBytes: null }));
    expect(await readFile(manifest, 'utf8')).toContain('"formatVersion"');
    // The next point takes a sequence past the damaged one.
    mod.project.name = 'Third';
    const third = ok(await fresh.record(save('Third', mod)));
    expect(third.point?.sequence).toBe((second.point?.sequence as number) + 1);
  });

  it('answers in sentences when no mod is open or history is off', async () => {
    const history = service();
    openRoot = null;
    expect(await history.list()).toEqual({
      ok: false,
      code: 'no-project',
      message: 'Open a mod first.',
    });
    openRoot = root;
    const changes: HistoryChanged[] = [];
    history.onChanged((change) => changes.push(change));
    expect(ok(await history.setEnabled({ enabled: false })).enabled).toBe(false);
    expect(await history.record(save('Off'))).toMatchObject({ ok: false, code: 'off' });
    expect(ok(await history.list()).enabled).toBe(false);
    expect(changes).toEqual([{ reason: 'enabled' }]);
    // Another mod starts with history on until the window says otherwise.
    const second = join(base, 'second-mod');
    await mkdir(second);
    await writeMod(second, smallMod('Second'));
    openRoot = second;
    expect(ok(await history.list()).enabled).toBe(true);
  });

  it('loads the service on its first call and passes its changes on', async () => {
    const lazy = createLazyHistoryService({
      currentRoot: async () => openRoot,
      owner: ME,
      alive: () => false,
      now: () => now,
    });
    const changes: HistoryChanged[] = [];
    lazy.onChanged((change) => changes.push(change));
    ok(await lazy.record(save('Lazy')));
    expect(changes.map((change) => change.reason)).toEqual(['recorded']);
    await lazy.dispose();
  });
});
