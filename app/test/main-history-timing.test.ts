/**
 * ADR 0153 D13's times, measured (B1276): a point of a made-up mod of 2,000 files cold (an
 * empty history: every file hashed, compressed and written) and warm (no picture changed: the
 * stat cache answers, nothing differs, no point), one element changed, and the timeline of
 * 1,000 points read by a new window. A miss is a finding, not a failure: the bounds here are
 * ten times the ADR's, so a loaded machine does not fail the suite, and the times are printed.
 */

import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHistoryService } from '../src/main/history/service';
import {
  contentFiles,
  largeMod,
  MADE_UP_KIND_FOLDERS,
  smallMod,
  writeMod,
} from './helpers/made-up-history';

const ME = { pid: 4242, startedAt: 1_000, host: 'made-up-host' };

let base: string;

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), 'msm-main-history-time-'));
});

afterAll(async () => {
  await rm(base, { recursive: true, force: true });
});

function service(root: string) {
  return createHistoryService({
    currentRoot: async () => root,
    owner: ME,
    alive: () => false,
    log: () => undefined,
  });
}

describe('history times (B1276, ADR 0153 D13)', () => {
  it('makes a point of a 2,000-file mod cold and warm', async () => {
    const root = join(base, 'big-mod');
    await mkdir(root);
    const mod = largeMod(1500, 499);
    await writeMod(root, mod);
    const history = service(root);
    const request = { kind: 'save' as const, label: 'Saved', kindFolders: MADE_UP_KIND_FOLDERS };

    let started = performance.now();
    const cold = await history.record({ ...request, contentFiles: contentFiles(mod) });
    const coldMs = performance.now() - started;
    if (!cold.ok) throw new Error(cold.message);
    expect(cold.point?.files).toBe(2000);

    started = performance.now();
    const warm = await history.record({ ...request, contentFiles: contentFiles(mod) });
    const warmMs = performance.now() - started;
    expect(warm.ok && warm.made).toBe(false);

    mod.content.set(
      'content/ruby/msm/block/thing_0.json',
      '{"data":{"hardness":9},"formatVersion":1,"id":"ruby:thing_0"}',
    );
    started = performance.now();
    const changed = await history.record({ ...request, contentFiles: contentFiles(mod) });
    const changedMs = performance.now() - started;
    expect(changed.ok && changed.blobsWritten).toBe(1);

    // A new window: the stat cache and index read from disk, nothing in memory.
    await history.dispose();
    const fresh = service(root);
    started = performance.now();
    const again = await fresh.record({ ...request, contentFiles: contentFiles(mod) });
    const freshMs = performance.now() - started;
    expect(again.ok && again.made).toBe(false);
    await fresh.dispose();

    console.log(
      `history, a point of 2,000 files (1,500 elements, 499 pictures of 4 KB): cold ${coldMs.toFixed(0)} ms, warm unchanged ${warmMs.toFixed(0)} ms, one element changed ${changedMs.toFixed(0)} ms, warm in a new window ${freshMs.toFixed(0)} ms`,
    );
    expect(coldMs).toBeLessThan(30_000);
    expect(warmMs).toBeLessThan(5_000);
  }, 120_000);

  it('lists a timeline of 1,000 points', async () => {
    const root = join(base, 'long-mod');
    await mkdir(root);
    const mod = smallMod();
    await writeMod(root, mod);
    const history = service(root);
    for (let i = 0; i < 1000; i++) {
      mod.content.set(
        'content/ruby/msm/item/ruby.json',
        `{"data":{"stack":${i}},"formatVersion":1,"id":"ruby:ruby"}`,
      );
      const made = await history.record({
        kind: 'save',
        label: `Save ${i}`,
        contentFiles: contentFiles(mod),
      });
      if (!made.ok) throw new Error(made.message);
    }
    await history.dispose();
    const fresh = service(root);
    const started = performance.now();
    const listed = await fresh.list();
    const listMs = performance.now() - started;
    expect(listed.ok && listed.points.length).toBe(1000);
    await fresh.dispose();
    console.log(`history, the timeline of 1,000 points in a new window: ${listMs.toFixed(0)} ms`);
    expect(listMs).toBeLessThan(10_000);
  }, 240_000);
});
