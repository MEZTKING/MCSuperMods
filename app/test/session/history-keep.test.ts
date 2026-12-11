/**
 * Keeping history small (ADR 0153 D9; B1282): the cap's choice kept on this computer, the size
 * in words, and pruning after a save at most once an hour, never while the timeline is open,
 * through a session over a made-up mod and main's real history service.
 */

import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryFileSystem } from '@msm/core';
import { builtInTargets } from '@msm/targets';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHistoryService, type HistoryService } from '../../src/main/history/service';
import { createScopedFileSystem } from '../../src/main/platform/scoped-fs';
import { hideHistory, showHistory } from '../../src/renderer/src/components/history/open';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import {
  bytesWords,
  HISTORY_CAP_KEY,
  historySizeWords,
  PRUNE_EVERY_MS,
  pruneAfterSave,
  readHistoryCap,
  writeHistoryCap,
} from '../../src/renderer/src/session/history-keep';
import { ProjectSession } from '../../src/renderer/src/session/project-session';
import type { HistoryPruneRequest } from '../../src/shared/history';
import { fakePlatform, now } from '../session-fixture';

const ME = { pid: 4242, startedAt: 1_000, host: 'made-up-host' };
const MB = 1024 * 1024;

/** A local storage for the tests (Node's own is not there without a file). */
function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, String(value)),
  };
}

const okPrune = async (_request: HistoryPruneRequest) => ({
  ok: true as const,
  dryRun: false,
  removed: [],
  bytesBefore: 0,
  bytesAfter: 0,
  blobsDeleted: 0,
});

let base: string;
let services: HistoryService[];
let sessions: ProjectSession[];

beforeEach(async () => {
  vi.stubGlobal('localStorage', memoryStorage());
  hideHistory();
  base = await mkdtemp(join(tmpdir(), 'msm-history-keep-'));
  services = [];
  sessions = [];
});

afterEach(async () => {
  vi.unstubAllGlobals();
  hideHistory();
  for (const session of sessions) session.dispose();
  for (const service of services) await service.dispose();
  await rm(base, { recursive: true, force: true });
});

describe('the cap and the size in words', () => {
  it('is 1 GB until a choice is made, and keeps the choice', () => {
    expect(readHistoryCap()).toMatchObject({ id: '1gb', bytes: 1024 * MB });
    writeHistoryCap('250mb');
    expect(localStorage.getItem(HISTORY_CAP_KEY)).toBe('250mb');
    expect(readHistoryCap()).toMatchObject({ id: '250mb', bytes: 250 * MB });
    writeHistoryCap('none');
    expect(readHistoryCap().bytes).toBeNull();
    writeHistoryCap('a lot');
    expect(readHistoryCap().id).toBe('none');
  });

  it('falls back to 1 GB when storage cannot be read', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(() => writeHistoryCap('4gb')).not.toThrow();
    expect(readHistoryCap().id).toBe('1gb');
  });

  it('says the size as ADR 0153 D9 does', () => {
    expect(historySizeWords(84 * MB, 312)).toBe('History takes 84 MB for 312 points.');
    expect(historySizeWords(1536, 1)).toBe('History takes 1.5 KB for 1 point.');
    expect(historySizeWords(0, 0)).toBe('History has no points yet.');
    expect(bytesWords(900)).toBe('900 bytes');
    expect(bytesWords(3 * 1024 * MB)).toBe('3 GB');
  });
});

describe('pruning after a save', () => {
  it('runs at most once an hour, with the chosen cap and the local day', async () => {
    writeHistoryCap('250mb');
    const prune = vi.fn(okPrune);
    const clock: { lastPruned?: number } = {};
    const start = Date.parse('2026-12-11T09:00:00.000Z');
    expect(await pruneAfterSave(clock, { prune }, start)).not.toBeNull();
    expect(prune).toHaveBeenCalledTimes(1);
    expect(prune.mock.calls[0]?.[0]).toEqual({
      capBytes: 250 * MB,
      utcOffsetMinutes: -new Date(start).getTimezoneOffset(),
    });
    expect(await pruneAfterSave(clock, { prune }, start + PRUNE_EVERY_MS - 1)).toBeNull();
    expect(prune).toHaveBeenCalledTimes(1);
    await pruneAfterSave(clock, { prune }, start + PRUNE_EVERY_MS);
    expect(prune).toHaveBeenCalledTimes(2);
  });

  it('waits while the timeline is open, and never rejects', async () => {
    const prune = vi.fn(okPrune);
    const clock: { lastPruned?: number } = {};
    showHistory();
    expect(await pruneAfterSave(clock, { prune }, 1_000)).toBeNull();
    expect(prune).not.toHaveBeenCalled();
    hideHistory();
    const failing = vi.fn(async () => {
      throw new Error('disk gone');
    });
    expect(await pruneAfterSave(clock, { prune: failing }, 2_000)).toBeNull();
    expect(failing).toHaveBeenCalledTimes(1);
  });

  it("follows a session's saves through main's real service", async () => {
    writeHistoryCap('4gb');
    const root = join(base, 'ruby_mod');
    await mkdir(root, { recursive: true });
    const service = createHistoryService({
      currentRoot: async () => root,
      owner: ME,
      alive: () => true,
      log: () => undefined,
    });
    services.push(service);
    const asked: HistoryPruneRequest[] = [];
    const { platform } = fakePlatform(createMemoryFileSystem(), { directory: root });
    const session = new ProjectSession(
      {
        ...platform,
        fs: createScopedFileSystem(root),
        history: {
          ...service,
          prune: (request) => {
            asked.push(request);
            return service.prune(request);
          },
        },
      },
      { plugins: builtInPlugins, targets: builtInTargets, now },
    );
    sessions.push(session);
    expect(await session.newProject({ folder: root })).toEqual({ ok: true });
    session.addElement({
      id: 'ruby_mod:greet',
      kind: 'minecraft:function',
      data: { lines: ['say hi'] },
    });
    await session.save();
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]?.capBytes).toBe(4096 * MB);
    expect(asked[0]?.dryRun).toBeUndefined();

    session.setElementData('ruby_mod:greet', { lines: ['say more'] });
    await session.save();
    await vi.waitFor(async () => {
      const list = await service.list();
      expect(list.ok && list.points.length).toBe(3);
    });
    // Within the hour: no second run.
    expect(asked).toHaveLength(1);
    // Nothing was old enough to go.
    const list = await service.list();
    expect(list.ok && list.points.length).toBe(3);
  });
});
