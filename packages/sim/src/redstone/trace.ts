/**
 * The redstone trace in the B900 spike's format (plan brief B902; B909 compares it): for each
 * game tick, the state every changed block was left in at the end of that tick, written as the
 * spike's tracer wrote it (`redstone_wire[east=side,north=none,power=15,south=side,west=none]`:
 * the id without `minecraft:`, the properties sorted, `air` for air). The order of changes inside
 * a tick is not part of the trace (RL5).
 *
 * @packageDocumentation
 */

import type { BlockPos, BlockState } from '../types.js';
import type { RedstoneTraceEntry } from './types.js';

/** A block state written as the spike's trace writes it. */
export function traceState(state: BlockState | null | undefined): string {
  if (state === null || state === undefined) return 'air';
  const id = state.name.startsWith('minecraft:') ? state.name.slice(10) : state.name;
  const keys = Object.keys(state.properties).sort();
  if (keys.length === 0) return id;
  return `${id}[${keys.map((key) => `${key}=${state.properties[key]}`).join(',')}]`;
}

/** Reads a state written by {@link traceState} (or a case's block string) back. */
export function parseTraceState(text: string): BlockState | null {
  const open = text.indexOf('[');
  const id = open < 0 ? text : text.slice(0, open);
  const name = id.includes(':') ? id : `minecraft:${id}`;
  if (name === 'minecraft:air' || name === 'minecraft:cave_air') return null;
  const properties: Record<string, string> = {};
  if (open >= 0) {
    for (const pair of text.slice(open + 1, text.lastIndexOf(']')).split(',')) {
      const eq = pair.indexOf('=');
      if (eq > 0) properties[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
    }
  }
  return { name, properties };
}

/**
 * The trace being recorded: the last state of every block changed in each tick. At most `limit`
 * entries are kept; the oldest ticks go first (Try it runs for a long time).
 */
export class TraceRecorder {
  private readonly ticks = new Map<number, Map<string, RedstoneTraceEntry>>();
  private count = 0;
  private readonly limit: number;

  constructor(limit: number) {
    this.limit = limit;
  }

  /** Notes that the block at `pos` is in `state` at the end of `tick` so far. */
  note(tick: number, pos: BlockPos, state: BlockState | null): void {
    let changes = this.ticks.get(tick);
    if (changes === undefined) {
      changes = new Map();
      this.ticks.set(tick, changes);
    }
    const key = `${pos.x},${pos.y},${pos.z}`;
    if (!changes.has(key)) this.count += 1;
    changes.set(key, { tick, pos: { x: pos.x, y: pos.y, z: pos.z }, state: state ?? undefined });
    while (this.count > this.limit && this.ticks.size > 1) {
      const [first, oldest] = this.ticks.entries().next().value as [
        number,
        Map<string, RedstoneTraceEntry>,
      ];
      this.ticks.delete(first);
      this.count -= oldest.size;
    }
  }

  /** The trace in tick order. */
  entries(): RedstoneTraceEntry[] {
    const out: RedstoneTraceEntry[] = [];
    for (const tick of [...this.ticks.keys()].sort((a, b) => a - b)) {
      for (const entry of (this.ticks.get(tick) as Map<string, RedstoneTraceEntry>).values()) {
        out.push(entry);
      }
    }
    return out;
  }

  /** Forgets everything. */
  clear(): void {
    this.ticks.clear();
    this.count = 0;
  }
}

/**
 * A trace as the spike's files hold it: tick (as a string) to `"x,y,z"` to the state text.
 * Non-block keys (`step`, `out ...`, `inv`, `ent`, `cmd`) are ignored by {@link netChanges}.
 */
export type SpikeTrace = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

/**
 * The net changes of a trace, tick by tick: for each tick, the blocks whose state at the end of
 * the tick differs from the end of the tick before, with their new state. A block set and set
 * back within a tick (the game's trace keeps it) is no net change, so traces compare per tick
 * (RL5). `from` is the first tick compared; earlier ticks only build the states.
 */
export function netChanges(
  trace: SpikeTrace,
  from: number,
  to: number,
): Map<number, Map<string, string>> {
  const now = new Map<string, string>();
  const out = new Map<number, Map<string, string>>();
  const ticks = Object.keys(trace)
    .map(Number)
    .filter((t) => Number.isFinite(t))
    .sort((a, b) => a - b);
  let index = 0;
  for (let tick = Math.min(from, ticks[0] ?? from); tick <= to; tick++) {
    const before = new Map(now);
    while (index < ticks.length && (ticks[index] as number) === tick) {
      const changes = trace[String(tick)] ?? {};
      for (const [key, value] of Object.entries(changes)) {
        if (!/^-?\d+,-?\d+,-?\d+$/.test(key) || typeof value !== 'string') continue;
        now.set(key, value);
      }
      index += 1;
    }
    if (tick < from) continue;
    const net = new Map<string, string>();
    for (const [key, value] of now) {
      if ((before.get(key) ?? 'air') !== value) net.set(key, value);
    }
    if (net.size > 0) out.set(tick, net);
  }
  return out;
}

/** The engine's trace in the spike's form, positions shifted by `offset` (area to case). */
export function asSpikeTrace(
  entries: readonly RedstoneTraceEntry[],
  offset: BlockPos = { x: 0, y: 0, z: 0 },
): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const entry of entries) {
    const tick = String(entry.tick);
    const changes = out[tick] ?? {};
    out[tick] = changes;
    changes[`${entry.pos.x - offset.x},${entry.pos.y - offset.y},${entry.pos.z - offset.z}`] =
      traceState(entry.state);
  }
  return out;
}
