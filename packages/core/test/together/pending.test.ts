import { describe, expect, it } from 'vitest';
import type { Project } from '../../src/index';
import {
  type AddressedOperation,
  applyTo,
  GuestPending,
  type OrderedMessage,
  OutOfOrderError,
  PendingFullError,
  type Rebase,
} from '../../src/together/index';
import { startProject, thing } from './sim';

const key = (id: string) => ({ ns: 'ns', id, kind: 'test:thing' });
const setX = (id: string, value: number): AddressedOperation => ({
  op: 'el-set',
  key: key(id),
  path: ['data', 'x'],
  value,
});
const xOf = (project: Project, id: string) =>
  (
    project.namespaces[0]?.elements.find((element) => element.id === id)?.data as
      | { x: number }
      | undefined
  )?.x;
const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);
const SHA_C = 'c'.repeat(64);
const PICTURE = 'assets/ns/textures/a.png';

/** A guest at version 3 and its copy, which the test moves as the session would. */
function guest(limits?: { pendingChanges: number; pendingBytes: number }) {
  const start = startProject(4);
  const pending = new GuestPending({
    you: 'g1',
    version: 3,
    state: start,
    assets: [[PICTURE, SHA_A]],
    ...(limits === undefined ? {} : { limits }),
  });
  const copy = { state: start, bytes: new Map([[PICTURE, SHA_A]]) };
  const local = (
    ops: AddressedOperation[],
    assets: { path: string; sha256: string; size: number }[] = [],
  ) => {
    copy.state = applyTo(copy.state, ops);
    for (const asset of assets) copy.bytes.set(asset.path, asset.sha256);
    return pending.add({ label: 'Change', ops, assets });
  };
  const follow = (rebase: Rebase) => {
    copy.state = applyTo(copy.state, rebase.ops);
    for (const { path, sha256 } of rebase.bytes) {
      if (sha256 === undefined) copy.bytes.delete(path);
      else copy.bytes.set(path, sha256);
    }
    return rebase;
  };
  return { pending, copy, local, follow };
}

const ordered = (
  number: number,
  ops: AddressedOperation[],
  assets: OrderedMessage['assets'] = [],
): OrderedMessage => ({
  type: 'ordered',
  number,
  id: `host-${number}`,
  author: 'host',
  label: 'Host change',
  ops,
  assets,
});

describe("a guest's unanswered changes (ADR 0162 D5, D-c)", () => {
  it('sends its own changes on the confirmed version and confirms them when kept', () => {
    const { pending, copy, local } = guest();
    const first = local([setX('ns:e001', 10)]);
    const second = local([setX('ns:e002', 20)]);
    expect([first.id, first.base, first.author, second.id, second.base]).toEqual([
      'g1-1',
      3,
      'g1',
      'g1-2',
      3,
    ]);
    expect(pending.changes.map((change) => change.keys)).toEqual([
      ['n/ns/e/test:thing/ns:e001/data/x'],
      ['n/ns/e/test:thing/ns:e002/data/x'],
    ]);
    expect(pending.accepted(copy.state, 'g1-1', 4)).toEqual({ ops: [], dropped: [], bytes: [] });
    expect(pending.accepted(copy.state, 'g1-2', 5).ops).toEqual([]);
    expect([pending.version, pending.changes.length]).toEqual([5, 0]);
    // With nothing waiting, the confirmed state is the copy's own.
    expect(pending.confirmed).toBe(copy.state);
  });

  it("puts someone else's change on top when it meets nothing of the guest's", () => {
    const { pending, copy, local, follow } = guest();
    local([setX('ns:e001', 10)]);
    const host = ordered(4, [setX('ns:e002', 7)], [{ path: PICTURE, sha256: SHA_B, size: 1 }]);
    const rebase = follow(pending.ordered(copy.state, host));
    expect(rebase).toEqual({
      ops: host.ops,
      dropped: [],
      bytes: [{ path: PICTURE, sha256: SHA_B }],
    });
    expect([xOf(copy.state, 'ns:e001'), xOf(copy.state, 'ns:e002')]).toEqual([10, 7]);
    expect(copy.bytes.get(PICTURE)).toBe(SHA_B);
    expect(pending.changes.map((change) => change.id)).toEqual(['g1-1']);
  });

  it('rolls back what a change from someone else meets, and Put mine back sends it again', () => {
    const { pending, copy, local, follow } = guest();
    local([setX('ns:e001', 10)], [{ path: PICTURE, sha256: SHA_C, size: 1 }]);
    local([setX('ns:e002', 20)]);
    const rebase = follow(pending.ordered(copy.state, ordered(4, [setX('ns:e001', 5)])));
    expect(rebase.dropped.map((change) => change.id)).toEqual(['g1-1']);
    expect([xOf(copy.state, 'ns:e001'), xOf(copy.state, 'ns:e002')]).toEqual([5, 20]);
    // Its picture goes back to the confirmed bytes.
    expect(copy.bytes.get(PICTURE)).toBe(SHA_A);
    // The host's refusal then changes nothing more.
    expect(pending.refused(copy.state, 'g1-1')).toEqual({ ops: [], dropped: [], bytes: [] });
    const again = pending.putBack(copy.state, rebase.dropped[0] as never);
    copy.state = applyTo(copy.state, again.ops);
    expect([again.message.id, again.message.base, again.message.label]).toEqual([
      'g1-3',
      4,
      'Change',
    ]);
    expect(again.message.assets).toEqual([{ path: PICTURE, sha256: SHA_C, size: 1 }]);
    expect(xOf(copy.state, 'ns:e001')).toBe(10);
    expect(pending.changes.map((change) => change.id)).toEqual(['g1-2', 'g1-3']);
  });

  it('rolls back a refused change with the own changes that no longer fit without it', () => {
    const { pending, copy, local, follow } = guest();
    const value = thing('ns:new', { x: 1, list: [], ref: '', nested: { y: 0 } });
    local([{ op: 'el-add', key: key('ns:new'), value }]);
    local([setX('ns:new', 2)]);
    local([setX('ns:e000', 3)]);
    const rebase = follow(pending.refused(copy.state, 'g1-1'));
    expect(rebase.dropped.map((change) => change.id)).toEqual(['g1-1', 'g1-2']);
    expect(xOf(copy.state, 'ns:new')).toBeUndefined();
    expect(xOf(copy.state, 'ns:e000')).toBe(3);
    // The host refuses the second too (it does not fit there either); nothing more moves.
    expect(pending.refused(copy.state, 'g1-2').ops).toEqual([]);
    expect(pending.accepted(copy.state, 'g1-3', 4).ops).toEqual([]);
  });

  it('brings back a change it rolled back when the host kept it after all', () => {
    const { pending, copy, local, follow } = guest();
    local([setX('ns:e001', 10)]);
    follow(pending.refused(copy.state, 'g1-1'));
    expect(xOf(copy.state, 'ns:e001')).toBe(1);
    local([setX('ns:e003', 30)]);
    const dropped = follow(pending.ordered(copy.state, ordered(4, [setX('ns:e003', 31)])));
    expect(dropped.dropped.map((change) => change.id)).toEqual(['g1-2']);
    const back = follow(pending.accepted(copy.state, 'g1-2', 5));
    expect(back.ops.length).toBeGreaterThan(0);
    expect(xOf(copy.state, 'ns:e003')).toBe(30);
    expect(pending.version).toBe(5);
  });

  it("refuses the host's messages out of order", () => {
    const { pending, copy } = guest();
    expect(() => pending.ordered(copy.state, ordered(5, []))).toThrow(OutOfOrderError);
    expect(() => pending.accepted(copy.state, 'g1-9', 4)).toThrow('no change g1-9 is waiting');
    expect(() => pending.ordered(copy.state, { ...ordered(4, []), author: 'g1' })).toThrow(
      OutOfOrderError,
    );
  });

  it('stops at its limits until changes are answered (D-i)', () => {
    const { pending, copy, local } = guest({ pendingChanges: 2, pendingBytes: 1_000_000 });
    local([setX('ns:e001', 1)]);
    expect(pending.full).toBe(false);
    local([setX('ns:e001', 2)]);
    expect(pending.full).toBe(true);
    expect(() => local([setX('ns:e001', 3)])).toThrow(PendingFullError);
    pending.accepted(copy.state, 'g1-1', 4);
    expect(pending.full).toBe(false);
    const bytes = guest({ pendingChanges: 500, pendingBytes: 300 });
    bytes.local([setX('ns:e001', 1)]);
    expect(bytes.pending.full).toBe(false);
    bytes.local([
      { op: 'el-set', key: key('ns:e001'), path: ['data', 'ref'], value: 'x'.repeat(300) },
    ]);
    expect(bytes.pending.full).toBe(true);
  });
});
