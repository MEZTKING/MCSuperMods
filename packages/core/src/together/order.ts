/**
 * The host's order (ADR 0162 D5 and D-c, D-i, D-l): the host numbers every change, its own and
 * the guests', and keeps a guest's change only when nothing it touches was changed by someone
 * else since the version it was made on, by clash keys cut at the first array index. Big
 * changes run only from the host or after its **Allow**, and while one runs the others' changes
 * wait. Pure: the caller applies what it keeps and sends the answers.
 *
 * @packageDocumentation
 */

import type { AddressedOperation } from './address';
import { assetClashKey, clashesWith, clashKeys } from './address';
import { TOGETHER_LIMITS } from './limits';
import type { AssetWrite, ChangeBody, ChangeMessage, PersonId, RefuseReason } from './messages';

/** The kind holding the mod's id, which only a big change may add, remove or re-id. */
export const MOD_KIND = 'msm:mod';

/** The host's own person id. */
export const HOST: PersonId = 'host';

/**
 * The clash keys of a change: its operations' ({@link clashKeys}) and its written files'.
 *
 * @param ops - The addressed operations.
 * @param assets - The files written with it.
 */
export function changeKeys(
  ops: readonly AddressedOperation[],
  assets: readonly AssetWrite[] = [],
): string[] {
  const keys = clashKeys(ops);
  for (const asset of assets) {
    const [, ns, ...rest] = asset.path.split('/');
    keys.push(assetClashKey(ns as string, rest.join('/')));
  }
  return [...new Set(keys)];
}

/**
 * Whether operations change what only a big change may (D-i): the project's targets or
 * plugins, or the mod's own element ({@link MOD_KIND}) added, removed or given another mod id.
 */
export function needsBig(ops: readonly AddressedOperation[]): boolean {
  return ops.some((op) => {
    if (op.op === 'project') return op.path[0] === 'targets' || op.path[0] === 'plugins';
    if (op.op === 'el-add' || op.op === 'el-remove') return op.key.kind === MOD_KIND;
    if (op.op === 'el-set') {
      return (
        op.key.kind === MOD_KIND &&
        op.path[0] === 'data' &&
        (op.path.length === 1 || op.path[1] === 'mod_id')
      );
    }
    return false;
  });
}

/** A change in the host's log. */
export interface LoggedChange {
  /** The host's version after it. */
  number: number;
  /** Who made it. */
  author: PersonId;
  /** Its clash keys. */
  keys: readonly string[];
  /** When it was kept, from the order's clock. */
  time: number;
}

/** The order's verdict on a guest's change. */
export type OrderVerdict =
  /** Keep it: apply it, then {@link HostOrder.commit} it. */
  | { verdict: 'accept'; keys: string[] }
  /** Do not keep it. */
  | { verdict: 'refuse'; reason: RefuseReason; by?: PersonId }
  /** A big change is running: the change waits, and {@link HostOrder.endBig} hands it back. */
  | { verdict: 'wait' };

/** What the host knows about the change's sender and its own copy. */
export interface CheckOptions {
  /** Whether the sender may change things (**Can change things**); default `true`. */
  canChange?: boolean;
  /** Whether the host knows a kind; an element of a kind it does not is refused. */
  knownKind?: (kind: string) => boolean;
}

/** Options for {@link HostOrder}. */
export interface HostOrderOptions {
  /** The version sharing starts at (default 0). */
  version?: number;
  /** The clock, in milliseconds (default `Date.now`). */
  now?: () => number;
  /** The log's limits (default {@link TOGETHER_LIMITS}). */
  limits?: Pick<typeof TOGETHER_LIMITS, 'clashLogEntries' | 'clashLogMs'>;
}

/** The host's numbering and its clash log. */
export class HostOrder {
  #version: number;
  /** Every change numbered after this one is in the log. */
  #floor: number;
  readonly #log: LoggedChange[] = [];
  readonly #now: () => number;
  readonly #limits: Pick<typeof TOGETHER_LIMITS, 'clashLogEntries' | 'clashLogMs'>;
  readonly #allowed = new Map<PersonId, Set<string>>();
  #bigRunning = false;
  readonly #waiting: { change: ChangeMessage; from: PersonId }[] = [];

  constructor(options: HostOrderOptions = {}) {
    this.#version = options.version ?? 0;
    this.#floor = this.#version;
    this.#now = options.now ?? Date.now;
    this.#limits = options.limits ?? TOGETHER_LIMITS;
  }

  /** The host's version: the number of the last change kept. */
  get version(): number {
    return this.#version;
  }

  /** Whether a big change is running. */
  get bigRunning(): boolean {
    return this.#bigRunning;
  }

  /** The log, oldest first (for the host's panel and tests). */
  log(): readonly LoggedChange[] {
    this.#prune();
    return this.#log;
  }

  /**
   * Judges a guest's change (D5, D-i, D-l). The caller then applies an accepted change to its
   * copy and calls {@link commit}; when it does not fit, the caller refuses it with
   * `does-not-fit` instead.
   *
   * @param change - The change, already checked by `validateMessage`.
   * @param from - Who sent it, as the link knows them (never the change's own word).
   * @param options - What the sender may do and which kinds the host knows.
   */
  check(change: ChangeMessage, from: PersonId, options: CheckOptions = {}): OrderVerdict {
    if (change.author !== from || from === HOST) return { verdict: 'refuse', reason: 'invalid' };
    if (change.base > this.#version) return { verdict: 'refuse', reason: 'invalid' };
    if (options.canChange === false) return { verdict: 'refuse', reason: 'look-only' };
    const { knownKind } = options;
    if (
      knownKind !== undefined &&
      change.ops.some((op) => (op.op === 'el-add' || op.op === 'el-set') && !knownKind(op.key.kind))
    ) {
      return { verdict: 'refuse', reason: 'invalid' };
    }
    if ((change.big === true || needsBig(change.ops)) && !this.#allowed.get(from)?.has(change.id)) {
      return { verdict: 'refuse', reason: 'needs-allow' };
    }
    if (this.#bigRunning) {
      this.#waiting.push({ change, from });
      return { verdict: 'wait' };
    }
    this.#prune();
    if (change.base < this.#floor) return { verdict: 'refuse', reason: 'too-old' };
    const keys = changeKeys(change.ops, change.assets);
    const meets = clashesWith(keys);
    for (const logged of this.#log) {
      if (logged.number <= change.base || logged.author === from) continue;
      if (meets(logged.keys)) return { verdict: 'refuse', reason: 'clash', by: logged.author };
    }
    return { verdict: 'accept', keys };
  }

  /**
   * Numbers a change the host keeps: a guest's after {@link check} accepted it and it was
   * applied, or the host's own.
   *
   * @param change - The change's author, operations and files (and id, for a big change's
   *   **Allow**, which it uses up).
   * @returns The host's new version, the change's number.
   */
  commit(change: Pick<ChangeBody, 'author' | 'ops' | 'assets'> & { id?: string }): number {
    this.#prune();
    this.#version++;
    this.#log.push({
      number: this.#version,
      author: change.author,
      keys: changeKeys(change.ops, change.assets),
      time: this.#now(),
    });
    if (change.id !== undefined) this.#allowed.get(change.author)?.delete(change.id);
    this.#prune();
    return this.#version;
  }

  /** The host's **Allow** for one big change of a guest's (D-l). */
  allow(from: PersonId, change: string): void {
    const set = this.#allowed.get(from) ?? new Set<string>();
    set.add(change);
    this.#allowed.set(from, set);
  }

  /** A big change starts running on the host: guests' changes wait until {@link endBig}. */
  beginBig(): void {
    this.#bigRunning = true;
  }

  /**
   * The big change has finished: the changes that waited, in the order they came, for the
   * caller to {@link check} again (and so against the big change too).
   */
  endBig(): { change: ChangeMessage; from: PersonId }[] {
    this.#bigRunning = false;
    return this.#waiting.splice(0);
  }

  /** A person has left or was sent out: their allowances and waiting changes go. */
  forget(person: PersonId): void {
    this.#allowed.delete(person);
    for (let index = this.#waiting.length - 1; index >= 0; index--) {
      if (this.#waiting[index]?.from === person) this.#waiting.splice(index, 1);
    }
  }

  #prune(): void {
    const oldest = this.#now() - this.#limits.clashLogMs;
    while (
      this.#log.length > 0 &&
      (this.#log.length > this.#limits.clashLogEntries ||
        (this.#log[0] as LoggedChange).time < oldest)
    ) {
      this.#floor = (this.#log.shift() as LoggedChange).number;
    }
  }
}
