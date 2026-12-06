/**
 * Scheduled block ticks and block events in the order the B900 spike measured (R1; plan brief
 * B902): ticks due in the same game tick run lowest priority first, then in the order they were
 * scheduled. At the start of the scheduled-ticks phase every tick due is taken out of the
 * waiting list before any runs, so a block whose tick is running this phase can be scheduled
 * again from inside it (the observer clock's measured period of 6 depends on it). A block has
 * at most one waiting tick. Block events (a piston starting, a note block playing) wait for the
 * block-events phase and are kept once each.
 *
 * @packageDocumentation
 */

/** One scheduled block tick. */
export interface ScheduledTick {
  /** The cell's key. */
  readonly key: number;
  /** The game tick it is due in. */
  readonly due: number;
  /** Lower runs first among ticks due in the same tick. */
  readonly priority: number;
  /** The order it was scheduled in. */
  readonly seq: number;
}

/** The waiting scheduled ticks (see the file's comment). */
export class TickSchedule {
  private queue: ScheduledTick[] = [];
  private readonly waiting = new Map<number, ScheduledTick>();
  private seq = 0;

  /** How many ticks wait. */
  get size(): number {
    return this.waiting.size;
  }

  /** Whether the cell has a tick waiting (not one already taken out to run). */
  has(key: number): boolean {
    return this.waiting.has(key);
  }

  /** Schedules a tick unless the cell has one waiting; returns whether it was added. */
  add(key: number, due: number, priority: number): boolean {
    if (this.waiting.has(key)) return false;
    const tick: ScheduledTick = { key, due, priority, seq: this.seq++ };
    this.waiting.set(key, tick);
    // A sorted insert: the list holds only what waits.
    let lo = 0;
    let hi = this.queue.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const q = this.queue[mid] as ScheduledTick;
      if (
        q.due < due ||
        (q.due === due && (q.priority < priority || (q.priority === priority && q.seq < tick.seq)))
      ) {
        lo = mid + 1;
      } else hi = mid;
    }
    this.queue.splice(lo, 0, tick);
    return true;
  }

  /** Takes every tick due at or before `now` out of the list, in the order they run. */
  takeDue(now: number): ScheduledTick[] {
    let n = 0;
    while (n < this.queue.length && (this.queue[n] as ScheduledTick).due <= now) n += 1;
    if (n === 0) return [];
    const due = this.queue.slice(0, n);
    this.queue = this.queue.slice(n);
    for (const one of due) this.waiting.delete(one.key);
    return due;
  }

  /** Forgets a cell's waiting tick (its block went). */
  drop(key: number): void {
    const tick = this.waiting.get(key);
    if (tick === undefined) return;
    this.waiting.delete(key);
    this.queue = this.queue.filter((one) => one !== tick);
  }

  /** Forgets everything. */
  clear(): void {
    this.queue = [];
    this.waiting.clear();
  }
}

/** One block event: a piston starting to move or a note block playing. */
export interface BlockEvent {
  readonly key: number;
  /** What the event does, as the part names it. */
  readonly type: string;
}

/** Block events waiting for the block-events phase, each kept once. */
export class BlockEvents {
  private list: BlockEvent[] = [];
  private readonly seen = new Set<string>();

  /** Adds an event unless the same one waits. */
  add(key: number, type: string): void {
    const id = `${key}:${type}`;
    if (this.seen.has(id)) return;
    this.seen.add(id);
    this.list.push({ key, type });
  }

  /** Takes the next event, or `undefined` when none waits. */
  next(): BlockEvent | undefined {
    const one = this.list.shift();
    if (one !== undefined) this.seen.delete(`${one.key}:${one.type}`);
    return one;
  }

  /** How many wait. */
  get size(): number {
    return this.list.length;
  }

  /** Forgets everything. */
  clear(): void {
    this.list = [];
    this.seen.clear();
  }
}
