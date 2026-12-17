/**
 * A simulated session for the convergence test (ADR 0162 E2): a host and guests, each a real
 * `CommandStack` with a bridge as B1477's will be (changes addressed from two states, remote
 * changes applied with `applyRemote`, undo translated at the moment of undo), and messages
 * carried as text through `messageText` and `parseMessage` in queues the test drains in any
 * order. Nothing here is a network.
 */

import type { Draft } from 'immer';
import {
  CommandStack,
  createElement,
  createEmptyProject,
  type Project,
  type ProjectCommand,
} from '../../src/index';
import {
  type AddressedOperation,
  type AssetWrite,
  address,
  applyAddressed,
  type ChangeMessage,
  changeKeys,
  clashesWith,
  GuestPending,
  HOST,
  HostOrder,
  messageText,
  type PendingChange,
  type PersonId,
  parseMessage,
  patchesFor,
  type Rebase,
  type TogetherMessage,
} from '../../src/together/index';

/** A seeded random source (mulberry32). */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const now = () => '2026-12-17T12:00:00.000Z';

/** Element data of the test kind: a number, a list, a reference and a nested object. */
export interface ThingData {
  x: number;
  list: number[];
  ref: string;
  nested: { y: number; z?: string };
}

export function thing(id: string, data: ThingData) {
  return createElement({
    id: id as `${string}:${string}`,
    kind: 'test:thing',
    data: data as never,
    now,
  });
}

/** A mod of `count` things in `ns`, two assets and a setting. */
export function startProject(count: number): Project {
  const project = createEmptyProject('Together');
  project.settings = { colour: 'red' };
  project.namespaces.push({
    name: 'ns',
    elements: Array.from({ length: count }, (_, index) =>
      thing(`ns:e${String(index).padStart(3, '0')}`, {
        x: index,
        list: [index, index + 1],
        ref: `ns:e${String((index + 1) % count).padStart(3, '0')}`,
        nested: { y: 0 },
      }),
    ),
    assets: [
      { path: 'textures/a.png', mediaType: 'image/png' },
      { path: 'textures/b.png', mediaType: 'image/png' },
    ],
  });
  return project;
}

const hex = (rng: () => number) =>
  Array.from({ length: 64 }, () => Math.floor(rng() * 16).toString(16)).join('');

/** What the bridge keeps for one local undo step (D-d as found). */
interface StepForms {
  before: Project;
  forward: AddressedOperation[];
  inverse: AddressedOperation[];
  keys: string[];
}

/** One copy: its stack, the state last seen, its bytes and its steps' addressed forms. */
export class Copy {
  readonly who: PersonId;
  readonly stack: CommandStack;
  last: Project;
  readonly bytes: Map<string, string>;
  readonly steps = new Map<number, StepForms>();
  /** Rolled back changes, for Put mine back. */
  readonly dropped: PendingChange[] = [];
  #step: number | undefined;

  constructor(who: PersonId, state: Project, bytes: Map<string, string>) {
    this.who = who;
    this.stack = new CommandStack(structuredClone(state), { coalesceWindowMs: 0 });
    this.last = this.stack.state;
    this.bytes = new Map(bytes);
    this.stack.subscribe((event) => {
      this.#step = event.step;
    });
  }

  /** Runs a local command; returns the change it made, or undefined for none. */
  execute(command: ProjectCommand): AddressedOperation[] | undefined {
    const before = this.stack.state;
    try {
      this.stack.execute(command);
    } catch {
      return undefined;
    }
    return this.#local(before, 'execute');
  }

  /** Undo or redo translated at the moment of undo; undefined when refused or not fitting. */
  undoRedo(which: 'undo' | 'redo'): AddressedOperation[] | undefined {
    const { steps, position } = this.stack.steps();
    const step = steps[which === 'undo' ? position - 1 : position];
    if (step === undefined || this.stack.isMarked(which)) return undefined;
    const forms = this.steps.get(step.id);
    if (forms === undefined) return undefined;
    const recipe = (draft: Draft<Project>) =>
      applyAddressed(draft, which === 'undo' ? forms.inverse : forms.forward);
    const before = this.stack.state;
    try {
      if (!(which === 'undo' ? this.stack.undo(recipe) : this.stack.redo(recipe))) return undefined;
    } catch {
      return undefined;
    }
    return this.#local(before, which);
  }

  #local(before: Project, how: 'execute' | 'undo' | 'redo'): AddressedOperation[] | undefined {
    const after = this.stack.state;
    this.last = after;
    const ops = address(before, after);
    if (how === 'execute' && this.#step !== undefined) {
      const kept = this.steps.get(this.#step);
      const start = kept?.before ?? before;
      const forward = start === before ? ops : address(start, after);
      this.steps.set(this.#step, {
        before: start,
        forward,
        inverse: address(after, start),
        keys: changeKeys(forward),
      });
    }
    return ops.length === 0 ? undefined : ops;
  }

  /** Applies a remote change (or a rebase) to the stack, marking the steps it touches. */
  applyRemote(ops: readonly AddressedOperation[], keys: readonly string[], author?: string): void {
    if (ops.length > 0) {
      const patches = patchesFor(this.stack.state, ops);
      const meets = clashesWith(keys);
      this.stack.applyRemote(patches, [], {
        ...(author === undefined ? {} : { author }),
        touches: (step) => {
          const forms = this.steps.get(step.id);
          return forms === undefined || meets(forms.keys);
        },
      });
    }
    this.last = this.stack.state;
  }
}

/** A message in flight, as text. */
type Queue = string[];

/** A host and guests linked by queues. */
export class Session {
  readonly host: Copy;
  readonly order = new HostOrder();
  readonly guests: {
    copy: Copy;
    pending: GuestPending;
    in: Queue;
    out: Queue;
    can: 'change' | 'look';
  }[] = [];
  /** Every message that crossed, for the counts. */
  messages = 0;
  refusals = 0;

  constructor(state: Project, bytes: Map<string, string>, guests: number, lookers = 0) {
    this.host = new Copy(HOST, state, bytes);
    for (let index = 0; index < guests; index++) {
      const who = `g${index + 1}`;
      const copy = new Copy(who, this.host.stack.state, bytes);
      this.guests.push({
        copy,
        pending: new GuestPending({ you: who, version: 0, state: copy.stack.state, assets: bytes }),
        in: [],
        out: [],
        can: index < lookers ? 'look' : 'change',
      });
    }
  }

  #send(queue: Queue, message: TogetherMessage): void {
    queue.push(messageText(message));
  }

  /** A local change on a copy (index 0 the host, then the guests). */
  change(
    copyIndex: number,
    ops: AddressedOperation[] | undefined,
    assets: AssetWrite[] = [],
    label = 'Change',
  ): void {
    if (ops === undefined && assets.length === 0) return;
    const body = { label, ops: ops ?? [], assets };
    if (copyIndex === 0) {
      for (const asset of assets) this.host.bytes.set(asset.path, asset.sha256);
      const number = this.order.commit({ author: HOST, ...body });
      for (const guest of this.guests) {
        this.#send(guest.in, {
          type: 'ordered',
          number,
          id: `host-${number}`,
          author: HOST,
          ...body,
        });
      }
      return;
    }
    const guest = this.guests[copyIndex - 1];
    if (guest === undefined) return;
    for (const asset of assets) guest.copy.bytes.set(asset.path, asset.sha256);
    this.#send(guest.out, guest.pending.add(body));
  }

  /** Whether a guest may make a change now. */
  mayChange(copyIndex: number): boolean {
    return copyIndex === 0 || this.guests[copyIndex - 1]?.pending.full === false;
  }

  /** Delivers the oldest message of one queue; false when it was empty. */
  deliver(guestIndex: number, direction: 'in' | 'out'): boolean {
    const guest = this.guests[guestIndex];
    const text = guest?.[direction].shift();
    if (guest === undefined || text === undefined) return false;
    this.messages++;
    const message = parseMessage(text);
    if (direction === 'out') this.#atHost(guest, message);
    else this.#atGuest(guest, message);
    return true;
  }

  #atHost(guest: Session['guests'][number], message: TogetherMessage): void {
    if (message.type !== 'change') throw new Error(`unexpected ${message.type} at the host`);
    const verdict = this.order.check(message, guest.copy.who, {
      canChange: guest.can === 'change',
    });
    if (verdict.verdict === 'refuse') {
      this.refusals++;
      this.#send(guest.in, {
        type: 'refuse',
        change: message.id,
        reason: verdict.reason,
        ...(verdict.by ? { by: verdict.by } : {}),
      });
      return;
    }
    if (verdict.verdict === 'wait') throw new Error('no big change runs here');
    try {
      this.host.applyRemote(message.ops, verdict.keys, message.author);
    } catch {
      this.refusals++;
      this.#send(guest.in, { type: 'refuse', change: message.id, reason: 'does-not-fit' });
      return;
    }
    for (const asset of message.assets) this.host.bytes.set(asset.path, asset.sha256);
    const number = this.order.commit(message);
    this.#send(guest.in, { type: 'accept', change: message.id, number });
    const { base: _base, type: _type, ...body } = message;
    for (const other of this.guests) {
      if (other !== guest) this.#send(other.in, { type: 'ordered', number, ...body });
    }
  }

  #atGuest(guest: Session['guests'][number], message: TogetherMessage): void {
    const { copy, pending } = guest;
    let rebase: Rebase;
    let keys: string[] = [];
    let author: string | undefined;
    if (message.type === 'ordered') {
      keys = changeKeys(message.ops, message.assets);
      author = message.author;
      rebase = pending.ordered(copy.stack.state, message);
    } else if (message.type === 'accept') {
      rebase = pending.accepted(copy.stack.state, message.change, message.number);
    } else if (message.type === 'refuse') {
      rebase = pending.refused(copy.stack.state, message.change);
    } else {
      throw new Error(`unexpected ${message.type} at a guest`);
    }
    copy.applyRemote(rebase.ops, keys, author);
    for (const { path, sha256 } of rebase.bytes) {
      if (sha256 === undefined) copy.bytes.delete(path);
      else copy.bytes.set(path, sha256);
    }
    copy.dropped.push(...rebase.dropped);
  }

  /** Put mine back on a guest for its oldest rolled-back change, if it still fits. */
  putBack(guestIndex: number): void {
    const guest = this.guests[guestIndex];
    const change = guest?.copy.dropped.shift();
    if (guest === undefined || change === undefined || guest.pending.full) return;
    let result: { ops: AddressedOperation[]; message: ChangeMessage };
    try {
      result = guest.pending.putBack(guest.copy.stack.state, change);
    } catch {
      return;
    }
    guest.copy.execute({
      id: 'test.put-back',
      label: 'Put mine back',
      apply: (draft) => applyAddressed(draft, result.ops),
    });
    for (const asset of result.message.assets) guest.copy.bytes.set(asset.path, asset.sha256);
    this.#send(guest.out, result.message);
  }

  /** Every queue empty. */
  get quiet(): boolean {
    return this.guests.every((guest) => guest.in.length === 0 && guest.out.length === 0);
  }

  /** Delivers everything until nothing is left. */
  drain(): void {
    while (!this.quiet) {
      this.guests.forEach((_, index) => {
        while (this.deliver(index, 'out'));
        while (this.deliver(index, 'in'));
      });
    }
  }
}

/** A random local edit on one copy, through real commands. */
export function randomEdit(session: Session, copyIndex: number, rng: () => number): void {
  const copy = copyIndex === 0 ? session.host : (session.guests[copyIndex - 1]?.copy as Copy);
  const elements = copy.stack.state.namespaces.flatMap((space) => space.elements);
  const pick = <T>(list: readonly T[]): T | undefined => list[Math.floor(rng() * list.length)];
  const target = pick(elements);
  const n = Math.floor(rng() * 1000);
  const edit = (label: string, apply: (draft: Draft<Project>) => void): ProjectCommand => ({
    id: 'test.edit',
    label,
    apply,
  });
  const inElement = (draft: Draft<Project>, id: string) =>
    draft.namespaces.flatMap((space) => space.elements).find((element) => element.id === id)
      ?.data as unknown as ThingData | undefined;
  const roll = rng();
  if (roll < 0.06) {
    const id = `ns:n${n}`;
    session.change(
      copyIndex,
      copy.execute(
        edit('Add', (draft) => {
          const space = draft.namespaces.find((candidate) => candidate.name === 'ns');
          if (space === undefined || space.elements.some((element) => element.id === id))
            throw new Error('there');
          applyAddressed(draft, [
            {
              op: 'el-add',
              key: { ns: 'ns', id, kind: 'test:thing' },
              value: thing(id, { x: n, list: [n], ref: target?.id ?? id, nested: { y: n } }),
            },
          ]);
        }),
      ),
    );
  } else if (roll < 0.11 && target !== undefined) {
    session.change(
      copyIndex,
      copy.execute(
        edit('Remove', (draft) => {
          applyAddressed(draft, [
            {
              op: 'el-remove',
              key: { ns: target.id.split(':')[0] as string, id: target.id, kind: target.kind },
            },
          ]);
        }),
      ),
    );
  } else if (roll < 0.16 && target !== undefined) {
    // A rename with references: the element under a new id, and every reference to it.
    const ns = target.id.split(':')[0] as string;
    const id = `${ns}:r${n}`;
    session.change(
      copyIndex,
      copy.execute(
        edit('Rename', (draft) => {
          const space = draft.namespaces.find((candidate) => candidate.name === ns);
          if (space === undefined || space.elements.some((element) => element.id === id))
            throw new Error('there');
          const value = { ...structuredClone(target), id: id as `${string}:${string}` };
          applyAddressed(draft, [
            { op: 'el-remove', key: { ns, id: target.id, kind: target.kind } },
            { op: 'el-add', key: { ns, id, kind: target.kind }, value },
          ]);
          for (const element of draft.namespaces.flatMap((candidate) => candidate.elements)) {
            const data = element.data as unknown as ThingData;
            if (data.ref === target.id) data.ref = id;
          }
        }),
      ),
    );
  } else if (roll < 0.4 && target !== undefined) {
    session.change(
      copyIndex,
      copy.execute(
        edit('Set x', (draft) => {
          const data = inElement(draft, target.id);
          if (data === undefined) throw new Error('gone');
          if (rng() < 0.7) data.x = n;
          else if (rng() < 0.5) data.nested.y = n;
          else if (data.nested.z === undefined) data.nested.z = `z${n}`;
          else delete data.nested.z;
        }),
      ),
    );
  } else if (roll < 0.55 && target !== undefined) {
    session.change(
      copyIndex,
      copy.execute(
        edit('Edit list', (draft) => {
          const data = inElement(draft, target.id);
          if (data === undefined) throw new Error('gone');
          const choice = rng();
          if (choice < 0.4) data.list.push(n);
          else if (choice < 0.7 && data.list.length > 0)
            data.list[Math.floor(rng() * data.list.length)] = n;
          else if (data.list.length > 0) data.list.splice(Math.floor(rng() * data.list.length), 1);
          else data.list.push(n);
        }),
      ),
    );
  } else if (roll < 0.6) {
    session.change(
      copyIndex,
      copy.execute(
        edit('Setting', (draft) => {
          draft.settings[`k${n % 4}`] = n;
        }),
      ),
    );
  } else if (roll < 0.65) {
    session.change(
      copyIndex,
      copy.execute(
        edit('Rename the mod', (draft) => {
          draft.name = `Mod ${n}`;
        }),
      ),
    );
  } else if (roll < 0.7) {
    // A picture added: its record and its bytes in one change, as Copy example does.
    const path = `textures/p${n % 6}.png`;
    const sha256 = hex(rng);
    const ops = copy.execute(
      edit('Add picture', (draft) => {
        const space = draft.namespaces.find((candidate) => candidate.name === 'ns');
        if (space === undefined || space.assets.some((asset) => asset.path === path))
          throw new Error('there');
        applyAddressed(draft, [
          { op: 'asset-add', ns: 'ns', path, value: { path, mediaType: 'image/png' } },
        ]);
      }),
    );
    if (ops !== undefined)
      session.change(copyIndex, ops, [{ path: `assets/ns/${path}`, sha256, size: n }]);
  } else if (roll < 0.74) {
    const asset = pick(copy.stack.state.namespaces[0]?.assets ?? []);
    if (asset === undefined) return;
    session.change(
      copyIndex,
      copy.execute(
        edit('Remove picture', (draft) => {
          applyAddressed(draft, [{ op: 'asset-remove', ns: 'ns', path: asset.path }]);
        }),
      ),
    );
  } else if (roll < 0.8) {
    // Bytes replaced in place, with no command (D-n).
    const asset = pick(copy.stack.state.namespaces[0]?.assets ?? []);
    if (asset === undefined) return;
    session.change(copyIndex, undefined, [
      { path: `assets/ns/${asset.path}`, sha256: hex(rng), size: n },
    ]);
  } else if (roll < 0.83) {
    session.change(
      copyIndex,
      copy.execute(
        edit('Add namespace', (draft) => {
          const name = `extra${n % 3}`;
          if (draft.namespaces.some((space) => space.name === name)) throw new Error('there');
          applyAddressed(draft, [
            { op: 'ns-add', ns: name },
            {
              op: 'el-add',
              key: { ns: name, id: `${name}:one`, kind: 'test:thing' },
              value: thing(`${name}:one`, { x: n, list: [], ref: '', nested: { y: 0 } }),
            },
          ]);
        }),
      ),
    );
  } else if (roll < 0.85) {
    const space = pick(copy.stack.state.namespaces.filter((candidate) => candidate.name !== 'ns'));
    if (space === undefined) return;
    session.change(
      copyIndex,
      copy.execute(
        edit('Remove namespace', (draft) => {
          applyAddressed(draft, [{ op: 'ns-remove', ns: space.name }]);
        }),
      ),
    );
  } else if (roll < 0.94) {
    session.change(copyIndex, copy.undoRedo('undo'), [], 'Undo');
  } else {
    session.change(copyIndex, copy.undoRedo('redo'), [], 'Redo');
  }
}
