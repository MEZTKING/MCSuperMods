import { describe, expect, it } from 'vitest';
import {
  type AddressedOperation,
  type ChangeMessage,
  HOST,
  HostOrder,
  needsBig,
} from '../../src/together/index';

const key = (id: string, kind = 'test:thing') => ({ ns: 'ns', id, kind });
const set = (id: string, ...path: string[]): AddressedOperation => ({
  op: 'el-set',
  key: key(id),
  path,
  value: 1,
});
let next = 0;
/** The verdict in one word: the refusal's reason, or `accept` or `wait`. */
const why = (verdict: ReturnType<HostOrder['check']>) =>
  verdict.verdict === 'refuse' ? verdict.reason : verdict.verdict;
const change = (
  author: string,
  base: number,
  ops: AddressedOperation[],
  extra: Partial<ChangeMessage> = {},
): ChangeMessage => ({
  type: 'change',
  id: `${author}-${++next}`,
  author,
  base,
  label: 'Change',
  ops,
  assets: [],
  ...extra,
});

describe("the host's order (ADR 0162 D5, D-i, D-l)", () => {
  it("numbers the changes it keeps, its own and the guests'", () => {
    const order = new HostOrder({ version: 4 });
    expect(order.commit({ author: HOST, ops: [set('ns:a', 'data', 'x')], assets: [] })).toBe(5);
    const guest = change('g1', 5, [set('ns:b', 'data', 'x')]);
    expect(order.check(guest, 'g1')).toEqual({
      verdict: 'accept',
      keys: ['n/ns/e/test:thing/ns:b/data/x'],
    });
    expect(order.commit(guest)).toBe(6);
    expect(order.version).toBe(6);
    expect(order.log().map((entry) => [entry.number, entry.author])).toEqual([
      [5, 'host'],
      [6, 'g1'],
    ]);
  });

  it("refuses a change to a thing someone else changed since the change's version, naming them", () => {
    const order = new HostOrder();
    order.commit({ author: HOST, ops: [set('ns:a', 'data', 'x')], assets: [] });
    order.commit({ author: 'g2', ops: [set('ns:b', 'data', 'list', '0')], assets: [] });
    expect(order.check(change('g1', 0, [set('ns:a', 'data', 'x')]), 'g1')).toEqual({
      verdict: 'refuse',
      reason: 'clash',
      by: 'host',
    });
    expect(order.check(change('g1', 0, [set('ns:b', 'data', 'list', '3')]), 'g1')).toMatchObject({
      reason: 'clash',
      by: 'g2',
    });
    // Made after both: nothing changed since.
    expect(order.check(change('g1', 2, [set('ns:a', 'data', 'x')]), 'g1').verdict).toBe('accept');
    // A different field of the same element is kept.
    expect(order.check(change('g1', 0, [set('ns:a', 'data', 'y')]), 'g1').verdict).toBe('accept');
    // An element removed since meets any edit inside it.
    order.commit({ author: 'g2', ops: [{ op: 'el-remove', key: key('ns:c') }], assets: [] });
    expect(order.check(change('g1', 2, [set('ns:c', 'meta', 'notes')]), 'g1')).toMatchObject({
      reason: 'clash',
      by: 'g2',
    });
  });

  it("does not hold a guest's own earlier changes against it", () => {
    const order = new HostOrder();
    const first = change('g1', 0, [set('ns:a', 'data', 'x')]);
    order.commit(first);
    expect(order.check(change('g1', 0, [set('ns:a', 'data', 'x')]), 'g1').verdict).toBe('accept');
  });

  it('refuses a guest who only looks, a change sent in another name, or from the future', () => {
    const order = new HostOrder();
    expect(
      order.check(change('g1', 0, [set('ns:a', 'data', 'x')]), 'g1', { canChange: false }),
    ).toEqual({
      verdict: 'refuse',
      reason: 'look-only',
    });
    expect(why(order.check(change('g2', 0, [set('ns:a', 'data', 'x')]), 'g1'))).toBe('invalid');
    expect(why(order.check(change('host', 0, [set('ns:a', 'data', 'x')]), 'host'))).toBe('invalid');
    expect(why(order.check(change('g1', 3, [set('ns:a', 'data', 'x')]), 'g1'))).toBe('invalid');
  });

  it('refuses an element of a kind the host does not know', () => {
    const order = new HostOrder();
    const unknown: AddressedOperation = {
      op: 'el-set',
      key: key('ns:a', 'other:kind'),
      path: ['data'],
      value: {},
    };
    expect(
      order.check(change('g1', 0, [unknown]), 'g1', { knownKind: (kind) => kind === 'test:thing' }),
    ).toEqual({
      verdict: 'refuse',
      reason: 'invalid',
    });
    expect(
      order.check(change('g1', 0, [{ op: 'el-remove', key: key('ns:a', 'other:kind') }]), 'g1', {
        knownKind: () => false,
      }).verdict,
    ).toBe('accept');
  });

  it("takes a big change only after the host's Allow, once", () => {
    const order = new HostOrder();
    const big = change('g1', 0, [set('ns:a', 'data', 'x')], { big: true });
    expect(order.check(big, 'g1')).toEqual({ verdict: 'refuse', reason: 'needs-allow' });
    order.allow('g1', big.id);
    expect(order.check(big, 'g1').verdict).toBe('accept');
    order.commit(big);
    expect(why(order.check({ ...big, base: 1 }, 'g1'))).toBe('needs-allow');
    // What only a big change may do, unflagged, is refused the same way.
    const targets = change('g1', 1, [{ op: 'project', path: ['targets'], value: ['mc-99.0'] }]);
    expect(why(order.check(targets, 'g1'))).toBe('needs-allow');
    order.allow('g1', targets.id);
    expect(order.check(targets, 'g1').verdict).toBe('accept');
    order.forget('g1');
    expect(why(order.check(targets, 'g1'))).toBe('needs-allow');
  });

  it("names what only a big change may change: targets, plugins, the mod's own element and id", () => {
    const mod = key('ns:mod', 'msm:mod');
    expect(needsBig([{ op: 'project', path: ['plugins', '0'], value: 'x' }])).toBe(true);
    expect(needsBig([{ op: 'project', path: ['name'], value: 'x' }])).toBe(false);
    expect(needsBig([{ op: 'el-remove', key: mod }])).toBe(true);
    expect(needsBig([{ op: 'el-set', key: mod, path: ['data', 'mod_id'], value: 'x' }])).toBe(true);
    expect(needsBig([{ op: 'el-set', key: mod, path: ['data'], value: {} }])).toBe(true);
    expect(needsBig([{ op: 'el-set', key: mod, path: ['data', 'version'], value: '2.0.0' }])).toBe(
      false,
    );
  });

  it('lets changes wait while a big change runs, then checks them against it', () => {
    const order = new HostOrder();
    order.beginBig();
    const waiting = change('g1', 0, [set('ns:a', 'data', 'x')]);
    const other = change('g2', 0, [set('ns:b', 'data', 'x')]);
    expect(order.check(waiting, 'g1')).toEqual({ verdict: 'wait' });
    expect(order.check(other, 'g2')).toEqual({ verdict: 'wait' });
    expect(order.bigRunning).toBe(true);
    order.commit({
      author: HOST,
      ops: [set('ns:a', 'data', 'x'), set('ns:c', 'data', 'x')],
      assets: [],
    });
    order.forget('g2');
    const back = order.endBig();
    expect(back).toEqual([{ change: waiting, from: 'g1' }]);
    expect(order.check(waiting, 'g1')).toMatchObject({
      verdict: 'refuse',
      reason: 'clash',
      by: 'host',
    });
  });

  it('keeps its log for 2,000 changes or five minutes, and refuses a change older than that', () => {
    let time = 0;
    const order = new HostOrder({
      now: () => time,
      limits: { clashLogEntries: 3, clashLogMs: 1000 },
    });
    for (let index = 0; index < 5; index++) {
      order.commit({ author: HOST, ops: [set(`ns:x${index}`, 'data', 'x')], assets: [] });
    }
    expect(order.log().map((entry) => entry.number)).toEqual([3, 4, 5]);
    expect(why(order.check(change('g1', 1, [set('ns:z', 'data', 'x')]), 'g1'))).toBe('too-old');
    expect(order.check(change('g1', 2, [set('ns:z', 'data', 'x')]), 'g1').verdict).toBe('accept');
    time = 1500;
    expect(order.log()).toEqual([]);
    expect(why(order.check(change('g1', 4, [set('ns:z', 'data', 'x')]), 'g1'))).toBe('too-old');
    expect(order.check(change('g1', 5, [set('ns:z', 'data', 'x')]), 'g1').verdict).toBe('accept');
  });
});
