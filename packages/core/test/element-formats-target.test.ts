/**
 * `elementFormatsTarget` (ADR 0158 A5, B1377b): an older target's elements are read with the
 * schema of the target they are converted from; a current target's with its own. Made-up
 * targets only.
 */
import { describe, expect, it } from 'vitest';
import { elementFormatsTarget, type FormatsTargetCandidate } from '../src/index';

const older: FormatsTargetCandidate = { id: 'mc-1.90.1', dataVersion: 100, support: 'older' };
const oldest: FormatsTargetCandidate = { id: 'mc-90.1', dataVersion: 200 };
const newest: FormatsTargetCandidate = { id: 'mc-90.2', dataVersion: 300, previous: 'mc-90.1' };
const ancient: FormatsTargetCandidate = { id: 'mc-ancient', dataVersion: 50, support: 'older' };

describe('elementFormatsTarget', () => {
  it('answers a current target with itself', () => {
    expect(elementFormatsTarget(newest, [newest, oldest, older])).toBe(newest);
    expect(elementFormatsTarget(oldest, [newest, oldest, older])).toBe(oldest);
  });

  it('answers an older target with the oldest current target newer than it', () => {
    expect(elementFormatsTarget(older, [newest, oldest, older])).toBe(oldest);
    expect(elementFormatsTarget(older, [older, oldest, newest])).toBe(oldest);
  });

  it('prefers the current target whose change set starts from the older one', () => {
    const following = { ...newest, previous: older.id };
    expect(elementFormatsTarget(older, [following, oldest, older])).toBe(following);
  });

  it('never answers an older target with another older one', () => {
    expect(elementFormatsTarget(ancient, [newest, oldest, older, ancient])).toBe(oldest);
  });

  it('answers an older target with itself when no current target is newer', () => {
    expect(elementFormatsTarget(older, [older])).toBe(older);
    expect(elementFormatsTarget(older, [{ id: 'mc-0.1', dataVersion: 10 }, older])).toBe(older);
  });
});
