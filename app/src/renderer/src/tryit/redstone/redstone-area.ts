/**
 * The redstone side of Try it's area (plan brief B904): which vanilla parts stand in the area
 * (kept up to date from the world's changes, so the view never scans the whole area), the
 * signal labels over them for **Signal strength**, the trapped chest held open by the player
 * (its screen calls `RedstoneEngine.closed` when it closes), and the "Only in Minecraft" lines of
 * the spike's "say it" parts, said once when the player first puts down a part of the family (a
 * clip, a ground or a command fills the area without them).
 *
 * Part of the lazy Try it chunk.
 */

import type { RedstoneFacts, RedstonePartFamily } from '@msm/plugin-api';
import type { BlockPos, BlockState, LocalWorldSource, RedstoneEngine, Vec3 } from '@msm/sim';
import {
  familiesOf,
  ONLY_IN_MINECRAFT_LINES,
  type PartReading,
  partWords,
} from './redstone-things';
import type { SignalLabel } from './SignalOverlay';

const keyOf = (pos: BlockPos): string => `${pos.x},${pos.y},${pos.z}`;

/** How far from the eye labels are drawn, in blocks, and how many at most. */
export const LABEL_RANGE = 24;
export const LABEL_LIMIT = 300;

const TRAPPED_CHEST = 'minecraft:trapped_chest';
const PLAYER = { kind: 'player' } as const;
const SIX: readonly BlockPos[] = [
  { x: 0, y: -1, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: 0, z: -1 },
  { x: 0, y: 0, z: 1 },
  { x: -1, y: 0, z: 0 },
  { x: 1, y: 0, z: 0 },
];

/** The part of the area this reads: its world, its engine and its log. */
export type RedstoneSource = Pick<LocalWorldSource, 'world' | 'redstone' | 'log' | 'catalogue'>;

/** See the file's comment. */
export class TryItRedstone {
  private families: ReadonlyMap<string, RedstonePartFamily>;
  private facts: RedstoneFacts | undefined;
  private readonly parts = new Map<string, BlockPos>();
  private readonly seen = new Set<RedstonePartFamily>();
  private readonly unsaid: string[] = [];
  private chest: BlockPos | null = null;
  /** True while the player's own action runs: only parts placed by hand say their line. */
  private hand = false;
  private readonly stop: () => void;
  private readonly source: RedstoneSource;

  constructor(source: RedstoneSource, facts: RedstoneFacts | undefined) {
    this.source = source;
    this.facts = facts;
    this.families = familiesOf(facts);
    this.scan();
    this.stop = source.world.onChange((change) => this.follow(change.pos, change.state));
  }

  /** The target's facts changed (a new target): the parts are found again. */
  setFacts(facts: RedstoneFacts | undefined): void {
    if (facts === this.facts) return;
    this.facts = facts;
    this.families = familiesOf(facts);
    this.parts.clear();
    this.scan();
  }

  /** The engine of the area. */
  get engine(): RedstoneEngine {
    return this.source.redstone;
  }

  /** The target's redstone facts, or `undefined` (no redstone in the preview). */
  get redstoneFacts(): RedstoneFacts | undefined {
    return this.facts;
  }

  /** How many vanilla parts stand in the area. */
  get count(): number {
    return this.parts.size;
  }

  /** The parts' positions. */
  positions(): IterableIterator<BlockPos> {
    return this.parts.values();
  }

  /** The family of a state, or `undefined`. */
  familyOf(state: BlockState | null): RedstonePartFamily | undefined {
    return state === null ? undefined : this.families.get(state.name);
  }

  private scan(): void {
    if (this.families.size === 0) return;
    for (const { pos, state } of this.source.world.blocks()) this.follow(pos, state);
  }

  private follow(pos: BlockPos, state: BlockState | null): void {
    const key = keyOf(pos);
    const family = state === null ? undefined : this.families.get(state.name);
    if (family === undefined) {
      this.parts.delete(key);
      if (this.chest !== null && keyOf(this.chest) === key) this.chest = null;
      return;
    }
    this.parts.set(key, { x: pos.x, y: pos.y, z: pos.z });
    // A clip, a ground or a command fills the area without a word; a part the player puts down
    // says its "Only in Minecraft" line once.
    if (this.hand && !this.seen.has(family)) {
      this.seen.add(family);
      const line = ONLY_IN_MINECRAFT_LINES[family];
      if (line !== undefined) this.unsaid.push(line);
    }
  }

  /** Runs the player's own action: the parts it puts down say their lines. */
  byHand(action: () => void): void {
    this.hand = true;
    try {
      action();
    } finally {
      this.hand = false;
    }
  }

  /** Says the waiting "Only in Minecraft" lines (the area calls it after a tick or an action). */
  sayWaiting(): void {
    while (this.unsaid.length > 0) {
      const line = this.unsaid.shift() as string;
      this.source.log.onlyInMinecraft(line);
    }
  }

  /** What the readout says of a part (see `partWords`), or `undefined` for any other block. */
  wordsAt(pos: BlockPos): string | undefined {
    const state = this.source.world.get(pos);
    if (state === null || this.familyOf(state) === undefined) return undefined;
    return partWords(this.facts, state, this.reading(pos));
  }

  /** A part's strength and the signal reaching it. */
  reading(pos: BlockPos): PartReading {
    return { strength: this.engine.strengthOf(pos), signal: this.engine.signalAt(pos) };
  }

  /**
   * The labels **Signal strength** draws near `eye`: each piece of dust's number (15 to 1; dust
   * without a signal shows none) and a mark on each other part or block beside a part that gets
   * a signal.
   */
  labels(eye: Vec3, range = LABEL_RANGE, limit = LABEL_LIMIT): SignalLabel[] {
    const out: SignalLabel[] = [];
    if (this.parts.size === 0) return out;
    const marked = new Set<string>();
    const near = (pos: BlockPos): boolean =>
      Math.abs(pos.x + 0.5 - eye.x) <= range &&
      Math.abs(pos.y + 0.5 - eye.y) <= range &&
      Math.abs(pos.z + 0.5 - eye.z) <= range;
    const world = this.source.world;
    const mark = (pos: BlockPos): void => {
      const key = keyOf(pos);
      if (marked.has(key) || out.length >= limit || !near(pos)) return;
      marked.add(key);
      const state = world.get(pos);
      if (state === null) return;
      const family = this.familyOf(state);
      if (family === 'dust') {
        const strength = this.engine.strengthOf(pos);
        if (strength > 0) {
          out.push({
            pos: { x: pos.x + 0.5, y: pos.y + 0.15, z: pos.z + 0.5 },
            kind: 'strength',
            strength,
            text: String(strength),
          });
        }
        return;
      }
      const signal = this.engine.signalAt(pos);
      if (signal > 0) {
        out.push({
          pos: { x: pos.x + 0.5, y: pos.y + 1.05, z: pos.z + 0.5 },
          kind: 'powered',
          strength: signal,
          text: '',
        });
      }
    };
    for (const pos of this.parts.values()) {
      mark(pos);
      // A block a part powers (the stone under a lever, the block dust points into).
      for (const d of SIX) {
        const next = { x: pos.x + d.x, y: pos.y + d.y, z: pos.z + d.z };
        const state = world.inBounds(next) ? world.get(next) : null;
        if (state !== null && this.familyOf(state) === undefined) mark(next);
      }
      if (out.length >= limit) break;
    }
    return out;
  }

  // ---- The trapped chest -------------------------------------------------------------------

  /** The trapped chest the player holds open, or `null`. */
  get openChest(): BlockPos | null {
    return this.chest;
  }

  /**
   * Opens a vanilla trapped chest by hand: the engine counts the player as an opener and the
   * chest gives its signal while the screen is open. `false` when the block is no trapped chest
   * or the target has no redstone.
   */
  openTrappedChest(pos: BlockPos): boolean {
    const state = this.source.world.get(pos);
    if (state?.name !== TRAPPED_CHEST || this.facts === undefined) return false;
    if (this.chest !== null) this.closeTrappedChest();
    if (!this.engine.use(pos, PLAYER)) return false;
    this.chest = { x: pos.x, y: pos.y, z: pos.z };
    return true;
  }

  /** Closes the open trapped chest's screen: its signal stops (`RedstoneEngine.closed`). */
  closeTrappedChest(): void {
    const chest = this.chest;
    if (chest === null) return;
    this.chest = null;
    this.engine.closed?.(chest);
  }

  /** Stops following the world. */
  dispose(): void {
    this.stop();
  }
}
