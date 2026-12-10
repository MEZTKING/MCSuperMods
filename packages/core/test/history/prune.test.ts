import { describe, expect, it } from 'vitest';
import {
  choosePrune,
  type HistoryPointKind,
  type PrunePoint,
  unreferencedBlobs,
} from '../../src/index';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const MINUTE = 60 * 1000;
const NOW = Date.parse('2026-12-10T12:00:00.000Z');

const hex = (n: number): string => n.toString(16).padStart(64, '0');

let next = 0;
function point(
  ageMs: number,
  options: { kind?: HistoryPointKind; name?: string; blobs?: number[]; id?: string } = {},
): PrunePoint {
  next++;
  const files: PrunePoint['files'] = { 'msm.project.json': { sha256: hex(0), size: 10 } };
  for (const blob of options.blobs ?? [next]) {
    files[`content/demo/thing/b${blob}.json`] = { sha256: hex(blob), size: 100 };
  }
  return {
    id: options.id ?? `p${next}`,
    sequence: next,
    createdAt: new Date(NOW - ageMs).toISOString(),
    kind: options.kind ?? 'save',
    ...(options.name === undefined ? {} : { name: options.name }),
    files,
  };
}

/** Points made oldest first, so sequence follows time. */
function timeline(...ages: number[]): PrunePoint[] {
  return [...ages].sort((a, b) => b - a).map((age) => point(age));
}

const removedIds = (points: PrunePoint[], options: Parameters<typeof choosePrune>[1]): string[] =>
  choosePrune(points, options).remove.map((removed) => removed.id);

describe('choosePrune by age', () => {
  it('keeps every automatic point of the last day', () => {
    const points = timeline(1 * HOUR, 5 * HOUR, 23 * HOUR);
    expect(removedIds(points, { now: NOW, sizes: new Map() })).toEqual([]);
  });

  it('keeps the last point of each day for 30 days', () => {
    // Day 2 ago at 10:00, 11:00 and 12:00 UTC; day 3 ago twice.
    const points = timeline(
      2 * DAY + 2 * HOUR,
      2 * DAY + HOUR,
      2 * DAY,
      3 * DAY + HOUR,
      3 * DAY,
      30 * MINUTE,
    );
    const removed = choosePrune(points, { now: NOW, sizes: new Map() }).remove;
    const kept = new Set(points.map((p) => p.id));
    for (const r of removed) kept.delete(r.id);
    // Of each older day only its last stays.
    expect(removed.map((r) => r.reason)).toEqual(['age', 'age', 'age']);
    expect(
      points.filter((p) => kept.has(p.id)).map((p) => (NOW - Date.parse(p.createdAt)) / HOUR),
    ).toEqual([72, 48, 0.5]);
  });

  it('keeps the last point of each week after 30 days', () => {
    // 2026-10-26 is a Monday: four points that week (40 to 45 days ago), one the week before.
    const points = timeline(45 * DAY, 44 * DAY, 41 * DAY, 40 * DAY + HOUR, 47 * DAY + HOUR, HOUR);
    const result = choosePrune(points, { now: NOW, sizes: new Map() });
    expect(result.keep.map((id) => points.find((p) => p.id === id)?.createdAt)).toEqual([
      new Date(NOW - 47 * DAY - HOUR).toISOString(),
      new Date(NOW - 40 * DAY - HOUR).toISOString(),
      new Date(NOW - HOUR).toISOString(),
    ]);
  });

  it('keeps before points 30 days, then lets them go', () => {
    const old = point(31 * DAY, { kind: 'before' });
    const recent = point(29 * DAY, { kind: 'before' });
    const newest = point(HOUR);
    expect(removedIds([old, recent, newest], { now: NOW, sizes: new Map() })).toEqual([old.id]);
  });

  it('never removes the newest, a named, a published or a held point', () => {
    const named = point(400 * DAY, { kind: 'named', name: 'Before the new mob' });
    const renamed = point(390 * DAY, { name: 'Good moment' });
    const published = point(380 * DAY, { kind: 'published' });
    const held = point(370 * DAY);
    const gone = point(360 * DAY);
    const sameWeek = point(360 * DAY - HOUR);
    const newest = point(200 * DAY);
    const all = [named, renamed, published, held, gone, sameWeek, newest];
    expect(removedIds(all, { now: NOW, sizes: new Map(), held: [held.id] })).toEqual([gone.id]);
  });

  it('never chooses a git point', () => {
    const commit = point(400 * DAY, { kind: 'git' });
    const newest = point(HOUR);
    const result = choosePrune([commit, newest], { now: NOW, sizes: new Map(), capBytes: 0 });
    expect(result.remove).toEqual([]);
    expect(result.keep).toEqual([newest.id]);
  });
});

describe('choosePrune by cap', () => {
  it('removes the oldest unnamed points until the history fits', () => {
    const named = point(5 * HOUR, { kind: 'named', name: 'Keep me', blobs: [1] });
    const a = point(4 * HOUR, { blobs: [2] });
    const b = point(3 * HOUR, { blobs: [3] });
    const c = point(2 * HOUR, { blobs: [4] });
    const newest = point(HOUR, { blobs: [5] });
    const sizes = new Map([1, 2, 3, 4, 5, 0].map((n) => [hex(n), 1000] as const));
    const result = choosePrune([named, a, b, c, newest], { now: NOW, sizes, capBytes: 4000 });
    expect(result.bytesBefore).toBe(6000);
    expect(result.remove).toEqual([
      { id: a.id, sequence: a.sequence, reason: 'cap' },
      { id: b.id, sequence: b.sequence, reason: 'cap' },
    ]);
    expect(result.bytesAfter).toBe(4000);
    expect(result.blobs).toEqual([hex(2), hex(3)]);
  });

  it('frees nothing for a blob another kept point still names', () => {
    const a = point(3 * HOUR, { blobs: [7] });
    const b = point(2 * HOUR, { blobs: [7] });
    const newest = point(HOUR, { blobs: [7, 8] });
    const sizes = new Map([0, 7, 8].map((n) => [hex(n), 500] as const));
    const result = choosePrune([a, b, newest], { now: NOW, sizes, capBytes: 1000 });
    // Removing a and b frees nothing, so both go and the history still does not fit.
    expect(result.remove.map((r) => r.id)).toEqual([a.id, b.id]);
    expect(result.bytesAfter).toBe(1500);
    expect(result.blobs).toEqual([]);
  });

  it('counts a blob missing from the sizes at its file size, and no cap removes nothing', () => {
    const a = point(2 * HOUR, { blobs: [9] });
    const newest = point(HOUR, { blobs: [10] });
    const result = choosePrune([a, newest], { now: NOW, sizes: new Map(), capBytes: null });
    expect(result.bytesBefore).toBe(210);
    expect(result.remove).toEqual([]);
  });
});

describe('unreferencedBlobs', () => {
  it('lists the blobs no point names', () => {
    const a = point(HOUR, { blobs: [1, 2] });
    expect(unreferencedBlobs([a], [hex(0), hex(1), hex(2), hex(3), hex(4), hex(3)])).toEqual([
      hex(3),
      hex(4),
    ]);
  });
});
