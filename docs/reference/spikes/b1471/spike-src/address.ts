/**
 * B1471 spike (scratch, removed after the run): changes addressed by id, not by index.
 * address(prev, next) diffs two states by object identity (Immer shares untouched subtrees),
 * so it never reads Immer's index-shift patches; applyAddressed(draft, ops) re-addresses them on
 * any copy; clashKeys cuts a path at the first array index inside an element.
 */

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
// biome-ignore lint/suspicious/noExplicitAny: scratch
type Any = any;

export interface Key {
  ns: string;
  id: string;
  kind: string;
}

export type AddrOp =
  | { t: 'ns-add'; ns: string }
  | { t: 'ns-remove'; ns: string }
  | { t: 'el-add'; key: Key; value: Any }
  | { t: 'el-remove'; key: Key }
  | { t: 'el-set'; key: Key; path: string[]; value?: Json; remove?: true }
  | { t: 'asset-add'; ns: string; path: string; value: Any }
  | { t: 'asset-remove'; ns: string; path: string }
  | { t: 'project'; path: string[]; value?: Json; remove?: true };

const elKey = (e: Any, ns: string) => `${ns}\u0000${e.id}\u0000${e.kind}`;

function diffValue(prev: Any, next: Any, path: string[], out: (p: string[], v: Any, rm?: true) => void) {
  if (prev === next) return;
  const po = prev !== null && typeof prev === 'object';
  const no = next !== null && typeof next === 'object';
  if (!po || !no || Array.isArray(prev) !== Array.isArray(next)) {
    out(path, next, next === undefined ? true : undefined);
    return;
  }
  if (Array.isArray(prev)) {
    if (prev.length !== next.length) {
      out(path, next); // a list whose length changed travels whole (it is one clash key anyway)
      return;
    }
    for (let i = 0; i < prev.length; i++) diffValue(prev[i], next[i], [...path, String(i)], out);
    return;
  }
  for (const k of Object.keys(prev)) {
    if (!Object.hasOwn(next, k)) out([...path, k], undefined, true);
    else diffValue(prev[k], next[k], [...path, k], out);
  }
  for (const k of Object.keys(next)) if (!Object.hasOwn(prev, k)) out([...path, k], next[k]);
}

export function address(prev: Any, next: Any): AddrOp[] {
  const ops: AddrOp[] = [];
  if (prev === next) return ops;
  // Project fields other than namespaces.
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  for (const k of [...keys].sort()) {
    if (k === 'namespaces') continue;
    diffValue(prev[k], next[k], [k], (p, v, rm) =>
      ops.push(rm ? { t: 'project', path: p, remove: true } : { t: 'project', path: p, value: v }),
    );
  }
  if (prev.namespaces === next.namespaces) return ops;
  const pn = new Map<string, Any>(prev.namespaces.map((n: Any) => [n.name, n]));
  const nn = new Map<string, Any>(next.namespaces.map((n: Any) => [n.name, n]));
  for (const [name] of nn) if (!pn.has(name)) ops.push({ t: 'ns-add', ns: name });
  for (const [name, n] of nn) {
    const p = pn.get(name);
    const pe = new Map<string, Any>((p?.elements ?? []).map((e: Any) => [elKey(e, name), e]));
    if (p === n) continue;
    if (p === undefined || p.elements !== n.elements) {
      const ne = new Map<string, Any>(n.elements.map((e: Any) => [elKey(e, name), e]));
      for (const [k, e] of pe)
        if (!ne.has(k)) ops.push({ t: 'el-remove', key: { ns: name, id: e.id, kind: e.kind } });
      for (const [k, e] of ne) {
        const before = pe.get(k);
        if (before === undefined) ops.push({ t: 'el-add', key: { ns: name, id: e.id, kind: e.kind }, value: e });
        else if (before !== e) {
          const key = { ns: name, id: e.id, kind: e.kind };
          diffValue(before, e, [], (path, value, rm) =>
            ops.push(rm ? { t: 'el-set', key, path, remove: true } : { t: 'el-set', key, path, value }),
          );
        }
      }
    }
    if (p === undefined || p.assets !== n.assets) {
      const pa = new Map<string, Any>((p?.assets ?? []).map((a: Any) => [a.path, a]));
      const na = new Map<string, Any>(n.assets.map((a: Any) => [a.path, a]));
      for (const [path, a] of pa) if (na.get(path) !== a && !na.has(path)) ops.push({ t: 'asset-remove', ns: name, path });
      for (const [path, a] of na) {
        const before = pa.get(path);
        if (before === a) continue;
        if (before !== undefined) ops.push({ t: 'asset-remove', ns: name, path });
        ops.push({ t: 'asset-add', ns: name, path, value: a });
      }
    }
  }
  for (const [name] of pn) if (!nn.has(name)) ops.push({ t: 'ns-remove', ns: name });
  return ops;
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function setPath(root: Any, path: string[], value: Any, remove: boolean | undefined): void {
  let cur = root;
  for (let i = 0; i < path.length - 1; i++) {
    const seg = path[i] as string;
    const key = Array.isArray(cur) ? Number(seg) : seg;
    if (cur[key] === undefined || cur[key] === null || typeof cur[key] !== 'object') {
      cur[key] = /^\d+$/.test(path[i + 1] as string) ? [] : {};
    }
    cur = cur[key];
  }
  const last = path[path.length - 1] as string;
  if (Array.isArray(cur)) {
    if (remove) cur.splice(Number(last), 1);
    else cur[Number(last)] = structuredClone(value);
  } else if (remove) delete cur[last];
  else cur[last] = structuredClone(value);
}

/** An Immer recipe: applies addressed ops to a draft of any copy. Throws when one does not fit. */
export function applyAddressed(draft: Any, ops: readonly AddrOp[]): void {
  for (const op of ops) {
    switch (op.t) {
      case 'project':
        setPath(draft, op.path, op.value, op.remove);
        break;
      case 'ns-add': {
        if (draft.namespaces.some((n: Any) => n.name === op.ns)) break;
        let i = 0;
        while (i < draft.namespaces.length && draft.namespaces[i].name < op.ns) i++;
        draft.namespaces.splice(i, 0, { name: op.ns, elements: [], assets: [] });
        break;
      }
      case 'ns-remove': {
        const i = draft.namespaces.findIndex((n: Any) => n.name === op.ns);
        if (i < 0) throw new Error(`no namespace ${op.ns}`);
        draft.namespaces.splice(i, 1);
        break;
      }
      default: {
        const ns = draft.namespaces.find((n: Any) => n.name === (op.t === 'asset-add' || op.t === 'asset-remove' ? op.ns : op.key.ns));
        if (ns === undefined) throw new Error('no namespace');
        if (op.t === 'el-add') {
          let i = 0;
          while (i < ns.elements.length && (cmp(ns.elements[i].id, op.key.id) || cmp(ns.elements[i].kind, op.key.kind)) < 0) i++;
          ns.elements.splice(i, 0, structuredClone(op.value));
        } else if (op.t === 'el-remove' || op.t === 'el-set') {
          const i = ns.elements.findIndex((e: Any) => e.id === op.key.id && e.kind === op.key.kind);
          if (i < 0) throw new Error(`no element ${op.key.id}`);
          if (op.t === 'el-remove') ns.elements.splice(i, 1);
          else if (op.path.length === 0) ns.elements[i] = structuredClone(op.value);
          else setPath(ns.elements[i], op.path, op.value, op.remove);
        } else if (op.t === 'asset-add') {
          let i = 0;
          while (i < ns.assets.length && ns.assets[i].path < op.path) i++;
          ns.assets.splice(i, 0, structuredClone(op.value));
        } else {
          const i = ns.assets.findIndex((a: Any) => a.path === op.path);
          if (i < 0) throw new Error(`no asset ${op.path}`);
          ns.assets.splice(i, 1);
        }
      }
    }
  }
}

/** Clash keys: a path cut at the first array index inside an element (D-c). */
export function clashKeys(ops: readonly AddrOp[]): string[] {
  const keys: string[] = [];
  for (const op of ops) {
    if (op.t === 'project') keys.push(`p/${op.path[0]}${op.path[0] === 'settings' && op.path[1] !== undefined ? `/${op.path[1]}` : ''}`);
    else if (op.t === 'ns-add' || op.t === 'ns-remove') keys.push(`n/${op.ns}`);
    else if (op.t === 'asset-add' || op.t === 'asset-remove') keys.push(`n/${op.ns}/a/${op.path}`);
    else {
      const base = `n/${op.key.ns}/e/${op.key.kind}/${op.key.id}`;
      if (op.t !== 'el-set') keys.push(base);
      else {
        const cut: string[] = [];
        for (const seg of op.path) {
          if (/^\d+$/.test(seg)) break;
          cut.push(seg);
        }
        keys.push(cut.length === 0 ? base : `${base}/${cut.join('/')}`);
      }
    }
  }
  return keys;
}

/** Whether two key lists clash: equal, or one a path prefix of the other. */
export function clash(a: readonly string[], b: readonly string[]): boolean {
  const set = new Set(b);
  const prefixesOfB = new Set<string>();
  for (const k of b) {
    let i = k.indexOf('/');
    while (i >= 0) {
      prefixesOfB.add(k.slice(0, i));
      i = k.indexOf('/', i + 1);
    }
  }
  for (const k of a) {
    if (set.has(k) || prefixesOfB.has(k)) return true;
    let i = k.indexOf('/');
    while (i >= 0) {
      if (set.has(k.slice(0, i))) return true;
      i = k.indexOf('/', i + 1);
    }
  }
  return false;
}
