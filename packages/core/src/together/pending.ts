/**
 * A guest's changes the host has not answered yet (ADR 0162 D5, D7 and D-c). The guest's copy
 * shows its own changes at once; it keeps the host's state as last confirmed and its own
 * changes since, in order. When a change from someone else arrives, the own changes it meets
 * (by clash keys) are rolled back, since the host will refuse them, and the rest are put back
 * on top; a refused change is taken out the same way. What is rolled back is handed to the
 * caller for "Ann changed this at the same moment; your change was not kept" and
 * **Put mine back**, which sends it again on the newest version ({@link GuestPending.putBack}).
 *
 * Pure: the caller applies the returned operations to its command stack with `applyRemote`
 * and fetches or restores the bytes it names.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/plugin-api';
import type { AddressedOperation } from './address';
import { address, applyTo, clashesWith } from './address';
import { TOGETHER_LIMITS } from './limits';
import type { AssetWrite, ChangeMessage, OrderedMessage, PersonId } from './messages';
import { changeKeys } from './order';
import { byteLength } from './validate';

/** One of the guest's own changes the host has not answered. */
export interface PendingChange extends ChangeMessage {
  /** Its clash keys. */
  readonly keys: readonly string[];
  /** Its size as sent, in bytes. */
  readonly size: number;
}

/** What the caller does to its copy after an answer or someone else's change. */
export interface Rebase {
  /** The addressed operations that take the copy's current state to the new one. */
  ops: AddressedOperation[];
  /** The own changes rolled back, for the field's words and **Put mine back**. */
  dropped: PendingChange[];
  /** Files whose bytes change: the SHA-256 to hold now, or none for no bytes. */
  bytes: { path: string; sha256?: string }[];
}

/** Thrown when the guest holds as many unsent changes as it may (D-i): it stops editing. */
export class PendingFullError extends Error {
  constructor() {
    super('Too many changes are waiting for the host; editing stops until they are answered.');
    this.name = 'PendingFullError';
  }
}

/** Thrown when the host's messages do not follow each other (a version skipped or repeated). */
export class OutOfOrderError extends Error {
  constructor(reason: string) {
    super(`The host's changes are out of order: ${reason}.`);
    this.name = 'OutOfOrderError';
  }
}

/** Options for {@link GuestPending}. */
export interface GuestPendingOptions {
  /** The id the host gave this guest. */
  you: PersonId;
  /** The host's version the copy starts at. */
  version: number;
  /** The copy's state at that version. */
  state: Project;
  /** The bytes the copy holds at that version: each file under `assets/` by its SHA-256. */
  assets?: Iterable<readonly [string, string]>;
  /** The limits (default {@link TOGETHER_LIMITS}). */
  limits?: Pick<typeof TOGETHER_LIMITS, 'pendingChanges' | 'pendingBytes'>;
}

const NO_CHANGE: Rebase = /* @__PURE__ */ Object.freeze({
  ops: [],
  dropped: [],
  bytes: [],
}) as unknown as Rebase;

/** A guest's confirmed state and its own changes on top. */
export class GuestPending {
  readonly #you: PersonId;
  readonly #limits: Pick<typeof TOGETHER_LIMITS, 'pendingChanges' | 'pendingBytes'>;
  #version: number;
  #confirmed: Project;
  /** Kept changes not yet applied to {@link #confirmed}: applied only when it is read. */
  #unapplied: AddressedOperation[][] = [];
  readonly #confirmedBytes: Map<string, string>;
  #pending: PendingChange[] = [];
  /** Rolled back before the host answered: kept until it does, so an answer always fits. */
  readonly #awaiting = new Map<string, PendingChange>();
  #bytes = 0;
  #next = 1;

  constructor(options: GuestPendingOptions) {
    this.#you = options.you;
    this.#version = options.version;
    this.#confirmed = options.state;
    this.#confirmedBytes = new Map(options.assets ?? []);
    this.#limits = options.limits ?? TOGETHER_LIMITS;
  }

  /** The host's version last confirmed. */
  get version(): number {
    return this.#version;
  }

  /** The host's state at {@link version}, as this copy knows it. */
  get confirmed(): Project {
    return this.#flush();
  }

  /** The own changes not yet answered, oldest first. */
  get changes(): readonly PendingChange[] {
    return this.#pending;
  }

  /** Whether the guest may make no more changes until some are answered (D-i). */
  get full(): boolean {
    return (
      this.#pending.length >= this.#limits.pendingChanges ||
      this.#bytes >= this.#limits.pendingBytes
    );
  }

  /** The bytes the copy shows: each file under `assets/` by SHA-256, own changes included. */
  localBytes(): Map<string, string> {
    return this.#bytesOf(this.#pending);
  }

  /**
   * Records an own change made on the copy and returns the message to send.
   *
   * @param change - The label, operations and files (and the big flag) of the change; `id`
   *   defaults to `<you>-<n>`.
   * @throws {@link PendingFullError} When the guest already holds as many as it may.
   */
  add(change: {
    id?: string;
    label: string;
    ops: AddressedOperation[];
    assets?: AssetWrite[];
    big?: true;
  }): ChangeMessage {
    if (this.full) throw new PendingFullError();
    const message: ChangeMessage = {
      type: 'change',
      id: change.id ?? `${this.#you}-${this.#next++}`,
      author: this.#you,
      base: this.#version,
      label: change.label,
      ops: change.ops,
      assets: change.assets ?? [],
      ...(change.big === true ? { big: true as const } : {}),
    };
    const size = byteLength(JSON.stringify(message));
    this.#pending.push({ ...message, keys: changeKeys(message.ops, message.assets), size });
    this.#bytes += size;
    return message;
  }

  /**
   * The host kept an own change as `number`.
   *
   * @param current - The copy's current state.
   * @throws {@link OutOfOrderError} When `number` does not follow the confirmed version, or the
   *   change is not one of this guest's waiting ones.
   */
  accepted(current: Project, change: string, number: number): Rebase {
    this.#follow(number);
    const first = this.#pending[0];
    if (first?.id === change) {
      this.#pending.shift();
      this.#bytes -= first.size;
      this.#confirm(first, number);
      // With nothing else waiting, the copy is the confirmed state: keep the copy's own objects,
      // so later diffs between the two visit only what changed.
      if (this.#pending.length === 0) {
        this.#confirmed = current;
        this.#unapplied = [];
      }
      return NO_CHANGE;
    }
    const waiting = this.#awaiting.get(change) ?? this.#pending.find((item) => item.id === change);
    if (waiting === undefined) throw new OutOfOrderError(`no change ${change} is waiting`);
    this.#awaiting.delete(change);
    this.#remove(change);
    this.#confirm(waiting, number);
    return this.#rebuild(current, [], waiting.assets);
  }

  /**
   * The host did not keep an own change: it is rolled back with the own changes that no longer
   * fit without it.
   *
   * @param current - The copy's current state.
   */
  refused(current: Project, change: string): Rebase {
    if (this.#awaiting.delete(change)) return NO_CHANGE;
    const refused = this.#pending.find((item) => item.id === change);
    if (refused === undefined) return NO_CHANGE;
    const before = this.#pending;
    this.#remove(change);
    return this.#rebuild(
      current,
      [refused],
      before.flatMap((item) => item.assets),
    );
  }

  /**
   * A change from someone else, in the host's order: applied to the confirmed state, with the
   * own changes it meets rolled back (the host will refuse them) and the rest put back on top.
   *
   * @param current - The copy's current state.
   * @param message - The change.
   * @throws {@link OutOfOrderError} When its number does not follow the confirmed version.
   * @throws `AddressedFitError` When it does not fit the confirmed state (the copies differ).
   */
  ordered(current: Project, message: OrderedMessage): Rebase {
    this.#follow(message.number);
    if (message.author === this.#you) {
      throw new OutOfOrderError("a change of this guest's came as someone else's");
    }
    const before = this.#pending;
    this.#confirm(message, message.number);
    const keys = changeKeys(message.ops, message.assets);
    const meets = clashesWith(keys);
    const met = this.#pending.filter((item) => meets(item.keys));
    if (met.length === 0) {
      // Nothing of the guest's meets it, so it goes on top of the copy as it is: the usual case.
      try {
        // With nothing of the guest's waiting the copy is the confirmed state, where it fits.
        if (this.#pending.length > 0) applyTo(current, message.ops);
        const now = this.localBytes();
        return {
          ops: message.ops,
          dropped: [],
          bytes: message.assets.map(({ path }) => {
            const sha256 = now.get(path);
            return sha256 === undefined ? { path } : { path, sha256 };
          }),
        };
      } catch {
        // It does not fit on top: put everything back from the confirmed state instead.
      }
    }
    for (const item of met) {
      this.#remove(item.id);
      this.#awaiting.set(item.id, item);
    }
    return this.#rebuild(current, met, [
      ...before.flatMap((item) => item.assets),
      ...message.assets,
    ]);
  }

  /**
   * **Put mine back**: a rolled-back change made again on the newest version, as a new change.
   *
   * @param current - The copy's current state.
   * @param change - The change rolled back.
   * @returns The operations to apply to the copy (the change's own) and the message to send.
   * @throws `AddressedFitError` When it no longer fits (the thing it changed is gone).
   * @throws {@link PendingFullError} When the guest already holds as many as it may.
   */
  putBack(
    current: Project,
    change: PendingChange,
  ): { ops: AddressedOperation[]; message: ChangeMessage } {
    applyTo(current, change.ops);
    const message = this.add({
      label: change.label,
      ops: change.ops,
      assets: change.assets,
      ...(change.big === true ? { big: true as const } : {}),
    });
    return { ops: change.ops, message };
  }

  #follow(number: number): void {
    if (number !== this.#version + 1) {
      throw new OutOfOrderError(`expected ${this.#version + 1}, got ${number}`);
    }
  }

  #confirm(change: Pick<ChangeMessage, 'ops' | 'assets'>, number: number): void {
    if (change.ops.length > 0) this.#unapplied.push(change.ops);
    for (const asset of change.assets) this.#confirmedBytes.set(asset.path, asset.sha256);
    this.#version = number;
  }

  #flush(): Project {
    for (const ops of this.#unapplied) this.#confirmed = applyTo(this.#confirmed, ops);
    this.#unapplied = [];
    return this.#confirmed;
  }

  #remove(id: string): void {
    const index = this.#pending.findIndex((item) => item.id === id);
    if (index < 0) return;
    this.#bytes -= (this.#pending[index] as PendingChange).size;
    this.#pending = [...this.#pending.slice(0, index), ...this.#pending.slice(index + 1)];
  }

  #bytesOf(changes: readonly PendingChange[]): Map<string, string> {
    const bytes = new Map(this.#confirmedBytes);
    for (const change of changes)
      for (const asset of change.assets) bytes.set(asset.path, asset.sha256);
    return bytes;
  }

  /**
   * Puts the own changes back on the confirmed state, dropping those that no longer fit, and
   * says how to get there from `current`.
   */
  #rebuild(current: Project, dropped: PendingChange[], touched: readonly AssetWrite[]): Rebase {
    // Every file a change before or after wrote: the caller holds what the copy now shows.
    const paths = new Set(
      [...touched, ...dropped.flatMap((item) => item.assets)].map((a) => a.path),
    );
    const lost = [...dropped];
    let target = this.#flush();
    const kept: PendingChange[] = [];
    for (const item of this.#pending) {
      try {
        target = applyTo(target, item.ops);
        kept.push(item);
      } catch {
        lost.push(item);
        this.#bytes -= item.size;
        this.#awaiting.set(item.id, item);
      }
    }
    this.#pending = kept;
    const now = this.#bytesOf(kept);
    const bytes: { path: string; sha256?: string }[] = [];
    for (const path of paths) {
      const sha256 = now.get(path);
      bytes.push(sha256 === undefined ? { path } : { path, sha256 });
    }
    bytes.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return { ops: address(current, target), dropped: lost, bytes };
  }
}
