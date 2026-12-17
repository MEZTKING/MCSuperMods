/**
 * B1471 spike (scratch, removed after the run): TQ6 and TQ11 measured on the library's examples
 * in a real session over memory. Writes its numbers to B1471_OUT.
 */

import { writeFileSync } from 'node:fs';
import { CommandStack, commands, createMemoryFileSystem, type Project, stableStringify } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { applyPatches, produce, produceWithPatches } from '../../../packages/core/node_modules/immer/dist/immer.mjs';
import { buildSessionReferenceIndex } from '../../src/renderer/src/session/references';
import { newSession } from '../session-fixture';
import { type AddrOp, address, applyAddressed, clash, clashKeys } from './address';

// biome-ignore lint/suspicious/noExplicitAny: scratch
type Any = any;
const OUT = process.env.B1471_OUT ?? '/tmp/b1471-out.json';
const results: Record<string, unknown> = {};

interface Rec {
  label: string;
  prev: Project;
  next: Project;
  ops: Any[];
}
const records: Rec[] = [];
let recording = false;
const original = CommandStack.prototype.execute;
CommandStack.prototype.execute = function (this: CommandStack, command) {
  const prev = this.state;
  const ops = original.call(this, command);
  if (recording) records.push({ label: command.label, prev, next: this.state, ops });
  return ops;
};

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function classify(ops: Any[]) {
  let elementArray = 0;
  let namespaceArray = 0;
  let deepArray = 0;
  let wholeElementReplace = 0;
  for (const op of ops) {
    const segs = op.path.split('/').slice(1);
    if (segs.length === 2 && segs[0] === 'namespaces') namespaceArray++;
    if (segs.length === 4 && segs[2] === 'elements') {
      elementArray++;
      if (op.op === 'replace') wholeElementReplace++;
    }
    if (segs.length > 4 && segs.slice(4).some((s: string) => /^\d+$/.test(s))) deepArray++;
  }
  return { elementArray, namespaceArray, deepArray, wholeElementReplace };
}

function touchedElements(prev: Project, next: Project): number {
  return address(prev, next).filter((op: AddrOp) => op.t.startsWith('el-'))
    .map((op: Any) => `${op.key.ns} ${op.key.id} ${op.key.kind}`)
    .filter((k: string, i: number, all: string[]) => all.indexOf(k) === i).length;
}

function pct(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))] as number;
}

function summarise(recs: Rec[]) {
  const rows = recs.map((r) => {
    const c = classify(r.ops);
    return {
      label: r.label,
      ops: r.ops.length,
      bytes: JSON.stringify(r.ops).length,
      addressedBytes: JSON.stringify(address(r.prev, r.next)).length,
      elements: touchedElements(r.prev, r.next),
      ...c,
    };
  });
  return {
    commands: rows.length,
    multiElement: rows.filter((r) => r.elements > 1).length,
    withElementOrNamespaceArrayOps: rows.filter((r) => r.elementArray + r.namespaceArray > 0).length,
    withWholeElementReplaceByShift: rows.filter((r) => r.wholeElementReplace > 0).length,
    withArrayOpsInsideData: rows.filter((r) => r.deepArray > 0).length,
    maxOps: Math.max(...rows.map((r) => r.ops)),
    maxBytes: Math.max(...rows.map((r) => r.bytes)),
    maxAddressedBytes: Math.max(...rows.map((r) => r.addressedBytes)),
    p95Bytes: pct(rows.map((r) => r.bytes), 0.95),
    p95AddressedBytes: pct(rows.map((r) => r.addressedBytes), 0.95),
    maxElements: Math.max(...rows.map((r) => r.elements)),
    biggest: rows.sort((a, b) => b.bytes - a.bytes).slice(0, 3),
  };
}

function elementCount(p: Project): number {
  return p.namespaces.reduce((n, ns) => n + ns.elements.length, 0);
}

function time(fn: () => void, runs: number): { median: number; p95: number } {
  const t: number[] = [];
  for (let i = 0; i < runs; i++) {
    const s = performance.now();
    fn();
    t.push(performance.now() - s);
  }
  return { median: pct(t, 0.5), p95: pct(t, 0.95) };
}

describe('B1471 spike', () => {
  it('measures TQ6 and TQ11', { timeout: 900_000 }, async () => {
    const fs = createMemoryFileSystem();
    const { session } = newSession(fs);
    const examples = session.library.examples;
    results.examples = examples.length;
    const opened = await session.newProject({});
    expect(opened.ok).toBe(true);

    // 1. Every library example added to one open mod ("Make this" into the open mod).
    recording = true;
    let failed = 0;
    for (const example of examples) {
      try {
        await session.addBundle(example as Any, { namespace: 'spike' });
      } catch {
        failed++;
      }
    }
    recording = false;
    results.addFailures = failed;
    results.library = summarise(records.splice(0));
    const big = session.snapshot.project as Project;
    results.bigProjectElements = elementCount(big);
    results.bigProjectAssets = big.namespaces.reduce((n, ns) => n + ns.assets.length, 0);

    // 2. A session of Studio-like edits (setElementValue, the form's route) on the six largest
    //    Studios' kinds, seeded.
    const rand = seeded(1471);
    const studioKinds = /^msm:(block|item|game|mob|entity|world_design|rules|building|structure|kit|story|lobby|main_lobby|tool|armour|vehicle)/;
    const pool = big.namespaces.flatMap((ns) => ns.elements).filter((e) => studioKinds.test(e.kind));
    results.studioPool = { elements: pool.length, kinds: [...new Set(pool.map((e) => e.kind))].sort() };
    const leaves = (value: Any, path: string[] = [], out: { path: string[]; value: Any; list?: boolean }[] = []) => {
      if (Array.isArray(value)) {
        out.push({ path, value, list: true });
        value.forEach((v, i) => leaves(v, [...path, String(i)], out));
      } else if (value !== null && typeof value === 'object') {
        for (const k of Object.keys(value)) leaves(value[k], [...path, k], out);
      } else out.push({ path, value });
      return out;
    };
    recording = true;
    let edits = 0;
    while (edits < 2000) {
      const current = session.snapshot.project as Project;
      const pick = pool[Math.floor(rand() * pool.length)] as Any;
      const element = current.namespaces.flatMap((ns) => ns.elements).find((e) => e.id === pick.id && e.kind === pick.kind) as Any;
      const all = leaves(element.data);
      if (all.length === 0) continue;
      const leaf = all[Math.floor(rand() * all.length)] as Any;
      const pointer = leaf.path.map((s: string) => `/${s.replace(/~/g, '~0').replace(/\//g, '~1')}`).join('');
      try {
        if (leaf.list) {
          if (rand() < 0.5 && leaf.value.length > 0) session.setElementValue(element.id, `${pointer}/${leaf.value.length - 1}`, undefined, { kind: element.kind });
          else session.setElementValue(element.id, `${pointer}/-`, leaf.value[0] ?? 'x', { kind: element.kind });
        } else {
          const v = leaf.value;
          const next = typeof v === 'number' ? v + 1 : typeof v === 'boolean' ? !v : typeof v === 'string' ? `${v}x` : 1;
          session.setElementValue(element.id, pointer, next, { kind: element.kind, coalesce: `typing:${pointer}` });
        }
        edits++;
      } catch {
        // pointer no longer valid after an earlier list edit
      }
    }
    // Renames with references and removes, as the element list does.
    for (let i = 0; i < 20; i++) {
      const current = session.snapshot.project as Project;
      const els = current.namespaces.flatMap((ns) => ns.elements);
      const e = els[Math.floor(rand() * els.length)] as Any;
      try {
        session.renameElement?.(e.id, `${e.id}_r${i}`, { kind: e.kind });
      } catch {
        // skipped
      }
    }
    for (let i = 0; i < 20; i++) {
      const current = session.snapshot.project as Project;
      const els = current.namespaces.flatMap((ns) => ns.elements);
      const e = els[Math.floor(rand() * els.length)] as Any;
      session.removeElement(e.id, { kind: e.kind });
    }
    recording = false;
    const studio = records.splice(0);
    results.studioEdits = summarise(studio);

    // 3. Round trip of every recorded change on a copy with other elements in another order.
    const all = [...studio];
    let roundTripOk = 0;
    let roundTripFail = 0;
    const failures: string[] = [];
    for (const rec of all) {
      const ops = address(rec.prev, rec.next);
      // The other copy: the same mod with two extra elements another person added (sorted in
      // between), so every index differs.
      const other = produce(rec.prev, (d: Any) => {
        applyAddressed(d, [
          { t: 'el-add', key: { ns: 'spike', id: 'spike:aaa_other', kind: 'msm:other' }, value: { id: 'spike:aaa_other', kind: 'msm:other', data: {}, meta: {} } },
          { t: 'el-add', key: { ns: 'spike', id: 'spike:m_other', kind: 'msm:other' }, value: { id: 'spike:m_other', kind: 'msm:other', data: {}, meta: {} } },
        ]);
      });
      try {
        const applied = produce(other, (d: Any) => applyAddressed(d, ops));
        const back = produce(applied, (d: Any) =>
          applyAddressed(d, [
            { t: 'el-remove', key: { ns: 'spike', id: 'spike:aaa_other', kind: 'msm:other' } },
            { t: 'el-remove', key: { ns: 'spike', id: 'spike:m_other', kind: 'msm:other' } },
          ]),
        );
        if (stableStringify(back as Any) === stableStringify(rec.next as Any)) roundTripOk++;
        else {
          roundTripFail++;
          if (failures.length < 5) failures.push(rec.label);
        }
      } catch (error) {
        roundTripFail++;
        if (failures.length < 5) failures.push(`${rec.label}: ${String(error)}`);
      }
    }
    // The library adds too (the bigger changes).
    results.roundTrip = { ok: roundTripOk, fail: roundTripFail, failures };

    // 4. Timing on a 300-element mod: address one change, re-address it on another copy, the
    //    clash check against the last 50 changes, and the reference index rebuild.
    const base = session.snapshot.project as Project;
    const trimmed = produce(base, (d: Any) => {
      let left = 300;
      for (const ns of d.namespaces) {
        ns.elements.splice(left);
        left = Math.max(0, left - ns.elements.length);
      }
    }) as Project;
    results.timingElements = elementCount(trimmed);
    const sample = studio.filter((r) => r.ops.length > 0).slice(0, 200);
    const stateFor = (rec: Rec) => rec; // the records' own states
    const addr = time(() => {
      for (const rec of sample) address(stateFor(rec).prev, stateFor(rec).next);
    }, 20);
    const one = sample.map((r) => address(r.prev, r.next));
    const readdr = time(() => {
      for (const ops of one) {
        try {
          produceWithPatches(base, (d: Any) => applyAddressed(d, ops));
        } catch {
          // a change made on an older state may not fit the final one
        }
      }
    }, 20);
    const keys = one.map(clashKeys);
    const clashT = time(() => {
      for (let i = 50; i < keys.length; i++) {
        for (let j = i - 50; j < i; j++) clash(keys[i] as string[], keys[j] as string[]);
      }
    }, 20);
    const ctx = await session.schemas();
    const refs = time(() => buildSessionReferenceIndex(trimmed, session.registry, ctx), 20);
    const refsBig = time(() => buildSessionReferenceIndex(base, session.registry, ctx), 5);
    results.timing = {
      addressOneChangeMs: { median: addr.median / sample.length, p95: addr.p95 / sample.length },
      reAddressOneChangeMs: { median: readdr.median / one.length, p95: readdr.p95 / one.length },
      clashOneAgainst50Ms: { median: clashT.median / (keys.length - 50), p95: clashT.p95 / (keys.length - 50) },
      referenceIndex300Ms: refs,
      referenceIndexBigMs: { ...refsBig, elements: elementCount(base) },
    };
    let clashes = 0;
    let pairs = 0;
    for (let i = 1; i < keys.length; i++) {
      pairs++;
      if (clash(keys[i] as string[], keys[i - 1] as string[])) clashes++;
    }
    results.neighbourClashRate = { pairs, clashes };

    // 5. Undo after a remote change (TQ11): Immer's patches for an element added in the middle
    //    of the list, then someone else's edit to an element after it.
    const small = produce(trimmed, (d: Any) => {
      d.namespaces = d.namespaces.filter((ns: Any) => ns.name === 'spike');
      d.namespaces[0].elements.splice(20);
      d.namespaces[0].assets = [];
    }) as Project;
    const stack = new CommandStack(small);
    const els = small.namespaces[0]?.elements as Any[];
    const xid = `${(els[5] as Any).id}_x`;
    const added = stack.execute(commands.addElement({ id: xid, kind: 'msm:other', data: {}, meta: {} } as Any));
    results.immerAddInMiddle = {
      listLength: els.length,
      insertedAt: 6,
      forwardOps: added.length,
      forwardOpKinds: [...new Set(added.map((o: Any) => `${o.op} ${o.path.split('/').length - 1}`))],
    };
    // Someone else edits element 15 (after the insert) on their copy; it arrives addressed.
    const target = els[15] as Any;
    const remote: AddrOp[] = [{ t: 'el-set', key: { ns: 'spike', id: target.id, kind: target.kind }, path: ['data', 'spike_remote'], value: 1 }];
    const [afterRemote, remotePatches] = produceWithPatches(stack.state, (d: Any) => applyAddressed(d, remote));
    // Naive: apply the remote patches to the state, then the stored inverse as it stands.
    const naive = produce(afterRemote, (d: Any) => {
      // (applyPatches on a draft is what the stack's undo does on the state)
      return applyPatches(d, remotePatches.length >= 0 ? [] : []);
    });
    void naive;
    const stack2 = new CommandStack(small);
    stack2.execute(commands.addElement({ id: xid, kind: 'msm:other', data: {}, meta: {} } as Any));
    // The stack has no applyRemote yet: emulate with a command, then drop it from the undo list
    // by undoing nothing; we test the inverse directly.
    const inverseOfAdd = produceWithPatches(small, (d: Any) => {
      applyAddressed(d, [{ t: 'el-add', key: { ns: 'spike', id: xid, kind: 'msm:other' }, value: { id: xid, kind: 'msm:other', data: {}, meta: {} } }]);
    })[2];
    const naiveUndo = applyPatches(afterRemote, inverseOfAdd) as Any;
    const kept = (naiveUndo.namespaces[0].elements as Any[]).find((e) => e.id === target.id).data.spike_remote;
    const translated = produce(afterRemote, (d: Any) => applyAddressed(d, [{ t: 'el-remove', key: { ns: 'spike', id: xid, kind: 'msm:other' } }])) as Any;
    const keptTranslated = (translated.namespaces[0].elements as Any[]).find((e) => e.id === target.id).data.spike_remote;
    const inversePaths = inverseOfAdd.map((p: Any) => p.path.join('/'));
    results.undoAfterRemote = {
      inverseOps: inverseOfAdd.length,
      inverseOpKinds: [...new Set(inverseOfAdd.map((p: Any) => `${p.op} ${p.path.length}`))],
      remoteEditKeptByStoredInverse: kept === 1,
      remoteEditKeptByTranslatedUndo: keptTranslated === 1,
      storedInverseTouchesRemotePath: inversePaths.some((p: string) => p === `namespaces/0/elements/16`),
    };
    // An in-element edit step re-pathed by shifting indices after a remote add before it.
    const s3 = new CommandStack(small);
    const e10 = els[10] as Any;
    s3.execute(commands.setElementValue(e10.id, '/spike_local', 7, { kind: e10.kind }));
    const before = s3.state;
    const [remoteAdded, , ] = produceWithPatches(before, (d: Any) =>
      applyAddressed(d, [{ t: 'el-add', key: { ns: 'spike', id: 'spike:0000', kind: 'msm:other' }, value: { id: 'spike:0000', kind: 'msm:other', data: {}, meta: {} } }]),
    );
    const inverseLocal = produceWithPatches(small, (d: Any) => {
      d.namespaces[0].elements[10].data.spike_local = 7;
    })[2].map((p: Any) => ({ ...p, path: p.path.map((s: Any, i: number) => (i === 3 && typeof s === 'number' && s >= 0 ? s + 1 : s)) }));
    const undone = applyPatches(remoteAdded, inverseLocal) as Any;
    results.repathInElementEdit = {
      undoneCleanly: (undone.namespaces[0].elements as Any[]).find((e) => e.id === e10.id).data.spike_local === undefined,
      remoteAddKept: (undone.namespaces[0].elements as Any[]).some((e) => e.id === 'spike:0000'),
    };

    writeFileSync(OUT, `${JSON.stringify(results, null, 2)}\n`);
  });
});
