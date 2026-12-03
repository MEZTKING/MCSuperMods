/**
 * The render and event loop of a plugin's view (ADR 0137 D3, D7; spike B840 S1; B851), without
 * React. One {@link ViewLoop} per open copy of a view:
 *
 * - **Host-held values.** A field's change is held by the host's `ViewSession` and painted at
 *   once; the plugin is told after (`viewEvent`), and a tree never overwrites a field while the
 *   user is in it. Nothing waits for the plugin before painting a key.
 * - **One request at a time.** Renders and events go out in order, each with the view's state
 *   after the one before; a queued change of a field is replaced by a newer one (S1: coalescing
 *   does no harm), a click never.
 * - **Patches.** The worker sends the first tree whole and later ones as path patches; unchanged
 *   parts keep their objects ({@link shareUnchanged}) so the host redraws only what changed.
 * - **"This is slow"** is measured: from a request sent to its tree painted, three updates in a
 *   row past 100 ms (not a count of nodes, not the worker's answer time alone).
 * - **Stopped.** A plugin that crashes, misses its deadline or is turned off shows "This plugin
 *   stopped" until it is running again; the held values and the state are kept.
 * - **Changesets.** What an event gives back was gated by the host (`returnedChangesetRefusal`:
 *   an edit of the open element is an ordinary edit, anything else needs `project:write`); the
 *   loop hands it to the app, which applies it by ADR 0137 D5.
 *
 * @packageDocumentation
 */

import type {
  CallContextData,
  Changeset,
  Element,
  Json,
  ViewEvent,
  ViewEventInput,
  ViewEventResult,
  ViewNode,
  ViewPlace,
  ViewRenderData,
  ViewUpdate,
} from '@msm/plugin-api';
import { APP_PLUGIN_DEADLINES_MS } from '@msm/plugin-api';
import { SandboxError } from '../sandbox/host';
import { ViewSession, ViewTreeError } from '../sandbox/view-tree';
import type { ViewChannel } from './channel';
import { checkTreeSize } from './limits';

/** Where a view stands. */
export type ViewStatus =
  | { kind: 'loading' }
  | { kind: 'shown' }
  /** The host would not show the plugin's tree: the reason in plain words and its code. */
  | { kind: 'refused'; reason: string; code: string }
  | { kind: 'stopped' };

/** What the view shows now. */
export interface ViewSnapshot {
  readonly status: ViewStatus;
  /** The last tree shown (kept while slow or after an event was refused). */
  readonly tree: ViewNode | null;
  /** Three updates in a row took more than 100 ms to paint. */
  readonly slow: boolean;
  /** A line about the last event (a change the host refused), or `null`. */
  readonly notice: string | null;
  /** The tree's revision, for the paint measure. */
  readonly revision: number;
}

/** Options of {@link ViewLoop}. */
export interface ViewLoopOptions {
  channel: ViewChannel;
  place: ViewPlace;
  initialState?: Json | undefined;
  /** The element the view is about, read at each request. */
  element(): Element | undefined;
  /** The request context without `action` (the loop adds one for events). */
  context(): CallContextData;
  /** A changeset an event gave back, gated by the host already. */
  onChangeset?(changeset: Changeset): void;
  /** An event asked to close the dialog. */
  onClose?(): void;
  /** The clock (default `performance.now`). */
  now?(): number;
}

/** One request waiting to go out. */
type Job = { type: 'render' } | { type: 'event'; nodeId: string; event: ViewEvent; field: boolean };

let instances = 0;

/** `next` with every part deep-equal to `previous`'s replaced by `previous`'s object. */
export function shareUnchanged<T>(previous: unknown, next: T): T {
  if (previous === next || typeof previous !== 'object' || typeof next !== 'object') {
    return (Object.is(previous, next) ? previous : next) as T;
  }
  if (previous === null || next === null || Array.isArray(previous) !== Array.isArray(next)) {
    return next;
  }
  let same = true;
  if (Array.isArray(next)) {
    const before = previous as unknown[];
    const out = next.map((item, index) => shareUnchanged(before[index], item));
    same = before.length === out.length && out.every((item, index) => item === before[index]);
    return (same ? previous : out) as T;
  }
  const before = previous as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const keys = Object.keys(next as object);
  for (const key of keys) {
    out[key] = shareUnchanged(before[key], (next as Record<string, unknown>)[key]);
    if (out[key] !== before[key]) same = false;
  }
  if (same && Object.keys(before).length !== keys.length) same = false;
  return (same ? previous : out) as T;
}

/** The slow line's threshold and how many updates in a row (ADR 0137 D7). */
const SLOW_MS = APP_PLUGIN_DEADLINES_MS.viewSoft;
const SLOW_IN_A_ROW = 3;

/** The codes that mean the plugin is not running any more. */
const STOP_CODES = new Set(['plugin.crashed', 'plugin.unavailable']);

/** One open copy of a plugin's view: see the module comment. */
export class ViewLoop {
  readonly #options: ViewLoopOptions;
  #session: ViewSession;
  #instance = '';
  #snapshot: ViewSnapshot = {
    status: { kind: 'loading' },
    tree: null,
    slow: false,
    notice: null,
    revision: 0,
  };
  readonly #listeners = new Set<() => void>();
  readonly #queue: Job[] = [];
  #busy = false;
  #disposed = false;
  /** When the request whose tree waits to be painted was sent. */
  #sentAt: number | null = null;
  #slowInARow = 0;
  #unsubscribe: (() => void) | null = null;

  constructor(options: ViewLoopOptions) {
    this.#options = options;
    this.#session = new ViewSession(options.initialState ?? null);
    this.#newInstance();
  }

  /** The instance id the worker knows this copy by (new after a restart). */
  get instance(): string {
    return this.#instance;
  }

  /** What the view shows now. */
  get snapshot(): ViewSnapshot {
    return this.#snapshot;
  }

  /** Tells `listener` when {@link snapshot} changes; returns the undo. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Asks for the first tree and follows the plugin stopping and starting. */
  start(): void {
    this.#unsubscribe ??= this.#options.channel.subscribe(() => this.#followPlugin());
    if (!this.#options.channel.running()) {
      this.#set({ status: { kind: 'stopped' } });
      return;
    }
    this.#enqueue({ type: 'render' });
  }

  /** The element changed: render again. */
  rerender(): void {
    if (this.#snapshot.status.kind !== 'stopped') this.#enqueue({ type: 'render' });
  }

  /** The value to paint for a field (the user's while they are in it or ahead of the plugin). */
  value(nodeId: string, treeValue: Json): Json {
    return this.#session.fieldValue(nodeId, treeValue);
  }

  /** The user changed a field (or chose a row or a tab): held at once, sent after. */
  change(nodeId: string, value: Json): void {
    this.#session.change(nodeId, value);
    this.#enqueue({ type: 'event', nodeId, event: { type: 'change', value }, field: true });
  }

  /** The user pressed a button. */
  click(nodeId: string): void {
    this.#enqueue({ type: 'event', nodeId, event: { type: 'click' }, field: false });
  }

  /** The user is in a field (`null`: in none). */
  focus(nodeId: string | null): void {
    this.#session.focus(nodeId);
  }

  /** Hands a `Canvas` node's canvas to the worker. */
  handCanvas(nodeId: string, canvas: unknown): void {
    this.#options.channel.handCanvas(this.#instance, nodeId, canvas);
  }

  /** The tree of {@link ViewSnapshot.revision} `revision` was painted: measures the slow line. */
  painted(revision: number): void {
    if (this.#sentAt === null || revision !== this.#snapshot.revision) return;
    const took = this.#now() - this.#sentAt;
    this.#sentAt = null;
    this.#slowInARow = took > SLOW_MS ? this.#slowInARow + 1 : 0;
    const slow = this.#slowInARow >= SLOW_IN_A_ROW;
    if (slow !== this.#snapshot.slow) this.#set({ slow });
  }

  /** **Turn it back on**: starts the plugin again and draws the view afresh, values kept. */
  async turnBackOn(): Promise<void> {
    this.#set({ status: { kind: 'loading' }, notice: null });
    try {
      await this.#options.channel.turnBackOn();
    } catch {
      // The plugin's state says why; the view follows it below.
    }
    this.#followPlugin();
  }

  /** Stops listening; answers that arrive later are dropped. */
  dispose(): void {
    this.#disposed = true;
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    this.#listeners.clear();
    this.#queue.length = 0;
  }

  #now(): number {
    return this.#options.now?.() ?? performance.now();
  }

  #newInstance(): void {
    instances += 1;
    this.#instance = `view-${instances}-${Math.random().toString(36).slice(2, 8)}`;
  }

  #set(patch: Partial<ViewSnapshot>): void {
    if (this.#disposed) return;
    this.#snapshot = { ...this.#snapshot, ...patch };
    for (const listener of this.#listeners) listener();
  }

  /** The plugin stopped or started again (the registry published a change). */
  #followPlugin(): void {
    const running = this.#options.channel.running();
    const stopped = this.#snapshot.status.kind === 'stopped';
    if (!running && !stopped && !this.#busy) this.#set({ status: { kind: 'stopped' } });
    else if (running && (stopped || this.#snapshot.status.kind === 'loading') && !this.#busy) {
      this.#restart();
    }
  }

  /** A new copy in the worker (its first tree is whole), the state and held values kept. */
  #fresh(): void {
    const before = this.#session;
    this.#session = new ViewSession(before.state);
    for (const [nodeId, value] of Object.entries(before.values)) {
      this.#session.change(nodeId, value);
    }
    this.#newInstance();
  }

  /** Draws the view afresh after the plugin started again. */
  #restart(): void {
    this.#fresh();
    this.#queue.length = 0;
    this.#set({ status: { kind: 'loading' } });
    this.#enqueue({ type: 'render' });
  }

  #enqueue(job: Job): void {
    if (this.#disposed) return;
    const queue = this.#queue;
    if (job.type === 'render' && queue.some((item) => item.type === 'render')) return;
    if (job.type === 'event' && job.field) {
      const index = queue.findIndex(
        (item) => item.type === 'event' && item.field && item.nodeId === job.nodeId,
      );
      if (index >= 0) {
        queue[index] = job;
        return;
      }
    }
    queue.push(job);
    void this.#pump();
  }

  async #pump(): Promise<void> {
    if (this.#busy) return;
    const job = this.#queue.shift();
    if (job === undefined || this.#disposed) return;
    this.#busy = true;
    const sentAt = this.#now();
    const instance = this.#instance;
    try {
      const element = this.#options.element();
      const base = this.#options.context();
      const { action: _ignored, ...context } = base;
      if (job.type === 'render') {
        const input: ViewRenderData = {
          place: this.#options.place,
          state: this.#session.state,
          values: this.#session.values,
        };
        if (element !== undefined) input.element = element;
        const update = await this.#options.channel.render(instance, input, context);
        if (instance === this.#instance) this.#take(update as ViewUpdate, undefined, sentAt);
      } else {
        const input: ViewEventInput = {
          nodeId: job.nodeId,
          event: job.event,
          state: this.#session.state,
          values: this.#session.values,
        };
        if (element !== undefined) input.element = element;
        const answer = (await this.#options.channel.event(instance, input, {
          ...context,
          action: this.#options.channel.userAction(),
        })) as { result: ViewEventResult | null; update: ViewUpdate };
        if (instance === this.#instance) {
          this.#take(answer.update, answer.result?.state, sentAt);
          if (answer.result?.changeset !== undefined) {
            this.#options.onChangeset?.(answer.result.changeset);
          }
          if (answer.result?.close === true && this.#options.place === 'dialog') {
            this.#options.onClose?.();
          }
        }
      }
    } catch (error) {
      if (instance === this.#instance) this.#failed(error, job);
    } finally {
      this.#busy = false;
    }
    if (!this.#options.channel.running()) {
      this.#queue.length = 0;
      if (this.#snapshot.status.kind !== 'stopped') this.#set({ status: { kind: 'stopped' } });
      return;
    }
    void this.#pump();
  }

  /** Takes a tree: checked, unchanged parts shared, shown. */
  #take(update: ViewUpdate, state: Json | undefined, sentAt: number): void {
    const tree = this.#session.apply(update, state);
    checkTreeSize(tree);
    this.#sentAt = sentAt;
    this.#set({
      status: { kind: 'shown' },
      tree: shareUnchanged(this.#snapshot.tree, tree),
      revision: this.#snapshot.revision + 1,
      notice: null,
    });
  }

  #failed(error: unknown, job: Job): void {
    const code = error instanceof SandboxError || error instanceof ViewTreeError ? error.code : '';
    const reason = error instanceof Error ? error.message : String(error);
    if (!this.#options.channel.running() || STOP_CODES.has(code)) {
      this.#set({ status: { kind: 'stopped' } });
      return;
    }
    if (job.type === 'render') {
      this.#set({ status: { kind: 'refused', reason, code } });
      return;
    }
    // An event's answer was refused (the host's gate, or a tree past the limits): the worker's
    // tree went ahead of the host's, so a fresh copy gets a whole tree; the refusal is a line.
    this.#fresh();
    this.#set({ notice: reason });
    this.#enqueue({ type: 'render' });
  }
}
