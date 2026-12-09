/**
 * The redstone side of Try it's area (plan brief B904): which vanilla parts stand in the area
 * (kept up to date from the world's changes, so the view never scans the whole area), the
 * signal labels over them for **Signal strength**, the trapped chest held open by the player
 * (its screen calls `RedstoneEngine.closed` when it closes), and the "Only in Minecraft" lines of
 * the spike's "say it" parts, said once when the player first puts down a part of the family (a
 * clip, a ground or a command fills the area without them).
 *
 * Since redstone part 2 (B1085, ADR 0138 D7, D8 and R40) a part's reading also says whether a
 * piston, dropper or dispenser is powered from the block above it, and what a retracted piston's
 * push would carry or why it cannot move (the engine's own `resolveStructure`); a part put down by
 * hand on honey where the target says parts cannot stand on it says so.
 *
 * Part of the lazy Try it chunk.
 */

import type { RedstoneFacts, RedstonePartFamily } from '@msm/plugin-api';
import {
  type BlockPos,
  type BlockState,
  type LocalWorldSource,
  type RedstoneEngine,
  RedstoneFactsIndex,
  resolveStructure,
  type Vec3,
  Vibrations,
} from '@msm/sim';
import {
  familiesOf,
  ONLY_IN_MINECRAFT_LINES,
  type PartReading,
  type PushReading,
  partName,
  partWords,
} from './redstone-things';
import { type SignalLabel, sensorLabel } from './SignalOverlay';

const keyOf = (pos: BlockPos): string => `${pos.x},${pos.y},${pos.z}`;

/** How far from the eye labels are drawn, in blocks, and how many at most. */
export const LABEL_RANGE = 24;
export const LABEL_LIMIT = 300;

const TRAPPED_CHEST = 'minecraft:trapped_chest';
const HONEY = 'minecraft:honey_block';
const PISTONS: ReadonlySet<string> = new Set(['minecraft:piston', 'minecraft:sticky_piston']);
const FACINGS = ['down', 'up', 'north', 'south', 'west', 'east'] as const;
type Facing = Parameters<typeof resolveStructure>[2];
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

/** The line a part put down on honey says where parts cannot stand on it (R40). */
export function honeyWords(id: string): string {
  return `${partName(id)} cannot stand on a honey block in this version of Minecraft: it drops off there.`;
}

/** See the file's comment. */
export class TryItRedstone {
  private families: ReadonlyMap<string, RedstonePartFamily>;
  private facts: RedstoneFacts | undefined;
  private index: RedstoneFactsIndex | undefined;
  private readonly parts = new Map<string, BlockPos>();
  private readonly seen = new Set<RedstonePartFamily>();
  private readonly unsaid: string[] = [];
  /** Plain lines waiting to be said (a part on honey). */
  private readonly info: string[] = [];
  private chest: BlockPos | null = null;
  /** True while the player's own action runs: only parts placed by hand say their line. */
  private hand = false;
  private readonly stop: () => void;
  private readonly source: RedstoneSource;

  constructor(source: RedstoneSource, facts: RedstoneFacts | undefined) {
    this.source = source;
    this.facts = facts;
    this.families = familiesOf(facts);
    this.index = facts === undefined ? undefined : new RedstoneFactsIndex(facts);
    this.scan();
    this.stop = source.world.onChange((change) => this.follow(change.pos, change.state));
  }

  /** The target's facts changed (a new target): the parts are found again. */
  setFacts(facts: RedstoneFacts | undefined): void {
    if (facts === this.facts) return;
    this.facts = facts;
    this.families = familiesOf(facts);
    this.index = facts === undefined ? undefined : new RedstoneFactsIndex(facts);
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
    if (this.hand) this.onHoney(pos, state as BlockState, family);
  }

  /**
   * A part put down by hand on a honey block where the target says parts cannot stand on honey
   * (B1076 R40, `attached.honeyHoldsParts`): the area says so once a part.
   */
  private onHoney(pos: BlockPos, state: BlockState, family: RedstonePartFamily): void {
    const attached = this.facts?.attached;
    if (attached === undefined || attached.parts[family] === undefined) return;
    if (this.index?.honeyHoldsParts() !== false) return;
    const below = { x: pos.x, y: pos.y - 1, z: pos.z };
    if (!this.source.world.inBounds(below) || this.source.world.get(below)?.name !== HONEY) return;
    this.info.push(honeyWords(state.name));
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
    while (this.info.length > 0) this.source.log.info(this.info.shift() as string);
  }

  /** What the readout says of a part (see `partWords`), or `undefined` for any other block. */
  wordsAt(pos: BlockPos): string | undefined {
    const state = this.source.world.get(pos);
    if (state === null || this.familyOf(state) === undefined) return undefined;
    return partWords(this.facts, state, this.reading(pos));
  }

  /**
   * A part's strength and the signal reaching it; for a piston, dropper or dispenser whether the
   * block above it powers it (quasi-connectivity, D7), and for a retracted piston what its push
   * would carry or why it cannot move (B1085).
   */
  reading(pos: BlockPos): PartReading {
    const strength = this.engine.strengthOf(pos);
    const signal = this.engine.signalAt(pos);
    const state = this.source.world.get(pos);
    const family = this.familyOf(state);
    if (state === null || family === undefined || this.index === undefined) {
      return { strength, signal };
    }
    const reading: { -readonly [K in keyof PartReading]: PartReading[K] } = { strength, signal };
    if (signal === 0 && this.index.quasiConnected(family)) {
      const above = { x: pos.x, y: pos.y + 1, z: pos.z };
      if (this.source.world.inBounds(above) && this.engine.signalAt(above) > 0) {
        reading.fromAbove = true;
      }
    }
    if (PISTONS.has(state.name) && state.properties.extended !== 'true') {
      const push = this.push(pos, state);
      if (push !== undefined) reading.push = push;
    }
    return reading;
  }

  /** What a retracted piston's push would do now (see {@link reading}). */
  private push(pos: BlockPos, state: BlockState): PushReading | undefined {
    const index = this.index;
    const facing = FACINGS.indexOf(state.properties.facing as (typeof FACINGS)[number]);
    if (index === undefined || facing < 0) return undefined;
    const world = this.source.world;
    const plan = resolveStructure(
      {
        facts: index,
        get: (at) => (world.inBounds(at) ? world.get(at) : null),
        inBounds: (at) => world.inBounds(at),
      },
      pos,
      facing as Facing,
      true,
    );
    if (plan.ok) return { carries: plan.moves.length };
    if (plan.why === 'too_many')
      return { stopped: 'too_many', limit: index.facts.pistons.pushLimit };
    if (plan.why === 'edge') return { stopped: 'edge' };
    const at = plan.at;
    const blocker = at === undefined ? null : world.get(at);
    if (blocker === null) return { stopped: 'will_not_move' };
    const blockerFamily = this.familyOf(blocker);
    const onFace =
      (blockerFamily !== undefined && this.facts?.attached?.parts[blockerFamily] !== undefined) ||
      /_sign$|_banner$/.test(blocker.name);
    return { stopped: 'will_not_move', by: partName(blocker.name), onFace };
  }

  /**
   * The labels **Signal strength** draws near `eye`: each piece of dust's number (15 to 1; dust
   * without a signal shows none), each sculk sensor's last frequency (none before it heard one)
   * and a mark on each other part or block beside a part that gets a signal.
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
      // A sculk sensor shows the frequency of the last vibration it heard (B1089, R53).
      if (family === 'sculk_sensor') {
        const label = sensorLabel(pos, Vibrations.lastFrequency(world.blockEntity(pos)));
        if (label !== null) out.push(label);
        return;
      }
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
