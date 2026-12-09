/**
 * The light engine of the Try it area (B1162, ADR 0147 D7 as amended by A3): block light and sky
 * light kept for every cell by the flood fill the game was seen to make (B1156 TQ3).
 *
 * - Block light starts at each source's emission (a project block's `luminance` too) and drops
 *   into the next cell by that cell's blocking, at least one a block (blocking is 0, 1 or 15).
 * - The face rule: light does not cross between two cells whose touching face shapes together
 *   cover the face (`faces.ts`), so a bottom slab passes light sideways and stops it downwards.
 * - Sky light is 15 straight down from the open sky through cells whose "sky passes down" flag
 *   is set (and the face rule lets it into them), and otherwise spreads like block light, so a
 *   layer of leaves holds 14 and the air below it 13. The area's top is open to the sky; its sides
 *   are open by default (a ground's edge is open: the land beyond is open air at 15) or closed;
 *   a dimension type without sky light has none ({@link VanillaLight.setSkylight}).
 * - Each cell takes the higher of what reaches it.
 *
 * A block change is told with {@link VanillaLight.changed} and applied at the end of the tick
 * ({@link VanillaLight.endOfTick}, A3) incrementally from the changed cells: the light they gave
 * is taken back along its falling slope and spread again from the edge of what was taken, never
 * a whole flood a change. A ground's load, a "Clear the area" or new facts flood the whole area
 * once. Pure and deterministic; the state facts and a project block's light are arguments.
 */
import type { VanillaStateFacts } from '../blocks/state-facts.js';
import type { BlockPos, BlockState } from '../types.js';
import { FULL_LIGHT, type LightEngine } from './engine.js';
import { EMPTY_FACE, FaceShapes, LIGHT_FACES } from './faces.js';

/** The blocks the engine lights: the area's world (`SimWorld` fits). */
export interface LightCells {
  readonly sizeX: number;
  readonly sizeY: number;
  readonly sizeZ: number;
  /** The block at a cell; `null` for air. */
  get(pos: BlockPos): BlockState | null;
}

/** What the engine asks of a state beyond the cells (see `rules.ts`). */
export interface LightRules {
  /** The light the state gives, 0 to 15 (a project block's own, else the measured emission). */
  emission(state: BlockState): number;
  /** Minecraft's measured state facts (`NO_STATE_FACTS` until the app has them). */
  facts(): VanillaStateFacts;
  /** The blocking (0, 1 or 15) of a state the facts do not measure: a project block, or no facts. */
  unmeasuredBlocking(state: BlockState): number;
  /** Something that changes when the answers above may have (a new catalogue): a whole flood follows. */
  key?(): unknown;
}

/** Whether the area's sides let the sky in (the land beyond is open air) or not. */
export type LightEdges = 'open' | 'closed';

export interface VanillaLightOptions {
  /** The cells, read on each flood (a getter, so the engine can be made before the world). */
  readonly cells: () => LightCells;
  readonly rules: LightRules;
  /** Whether the dimension type has sky light (`has_skylight`); true by default. */
  readonly skylight?: boolean;
  /** The sides; open by default. */
  readonly edges?: LightEdges;
}

/** More changed cells in one tick than this flood the whole area instead (a ground's load). */
export const LIGHT_FULL_FLOOD_AT = 4096;
/** At most this many changed cells are listed by `changedSince`; more read as `'all'`. */
export const LIGHT_CHANGES_LISTED = 8192;
/** How many ticks of changes `changedSince` can look back over. */
const LOG_KEEP = 64;

/** The game's light, kept per cell and updated a tick at a time. */
export class VanillaLight implements LightEngine {
  private readonly options: VanillaLightOptions;
  private readonly shapes = new FaceShapes();
  private skylightNow: boolean;
  private edgesNow: LightEdges;
  private sx = 0;
  private sy = 0;
  private sz = 0;
  private blk = new Uint8Array(0);
  private sky = new Uint8Array(0);
  private info = new Uint16Array(0);
  private stamp = new Uint32Array(0);
  private marks = new Uint8Array(0);
  /** Per column (`z * sizeX + x`): the lowest y the sky reaches straight down; `sizeY` for none. */
  private skyTop = new Int16Array(0);
  // The states' light, one entry an info: index 0 is air.
  private emit: number[] = [];
  private blocking: number[] = [];
  private down: number[] = [];
  private faces: number[] = [];
  private infoIds = new Map<string, number>();
  private stateInfo = new WeakMap<BlockState, number>();
  private readonly buckets: number[][] = Array.from({ length: FULL_LIGHT + 1 }, () => []);
  private pending: number[] = [];
  private overflow = false;
  private ready = false;
  private seenFacts: unknown;
  private seenKey: unknown;
  private seenCells: LightCells | undefined;
  private tracking = false;
  private stampNow = 0;
  private touched: number[] = [];
  private oldLight: number[] = [];
  private versionNow = 0;
  private readonly log: { readonly v: number; readonly cells: readonly number[] | 'all' }[] = [];

  constructor(options: VanillaLightOptions) {
    this.options = options;
    this.skylightNow = options.skylight ?? true;
    this.edgesNow = options.edges ?? 'open';
    this.forgetStates();
  }

  blockLight(pos: BlockPos): number {
    if (!this.ready) this.flood();
    return this.inside(pos) ? (this.blk[this.at(pos)] as number) : 0;
  }

  skyLight(pos: BlockPos): number {
    if (!this.ready) this.flood();
    if (!this.skylightNow) return 0;
    if (this.inside(pos)) return this.sky[this.at(pos)] as number;
    if (pos.y >= this.sy) return FULL_LIGHT;
    return pos.y >= 0 && this.edgesNow === 'open' ? FULL_LIGHT : 0;
  }

  changed(pos: BlockPos): void {
    if (!this.ready || this.overflow || !this.inside(pos)) return;
    const i = this.at(pos);
    if (this.marks[i] === 1) return;
    if (this.pending.length >= LIGHT_FULL_FLOOD_AT) {
      this.overflow = true;
      return;
    }
    this.marks[i] = 1;
    this.pending.push(i);
  }

  endOfTick(): void {
    if (!this.ready || this.overflow || this.stale()) {
      this.flood();
      return;
    }
    if (this.pending.length > 0) this.applyPending();
  }

  get version(): number {
    return this.versionNow;
  }

  changedSince(version: number): readonly BlockPos[] | 'all' {
    if (version >= this.versionNow) return [];
    const first = this.log[0];
    if (first === undefined || version < first.v - 1) return 'all';
    const out = new Set<number>();
    for (const entry of this.log) {
      if (entry.v <= version) continue;
      if (entry.cells === 'all') return 'all';
      for (const i of entry.cells) out.add(i);
      if (out.size > LIGHT_CHANGES_LISTED) return 'all';
    }
    return [...out].map((i) => this.posOf(i));
  }

  reset(): void {
    this.ready = false;
  }

  /** Whether the dimension has sky light (`has_skylight`); a change floods the area again. */
  setSkylight(skylight: boolean): void {
    if (skylight === this.skylightNow) return;
    this.skylightNow = skylight;
    this.ready = false;
  }

  /** Whether the area's sides are open to the sky; a change floods the area again. */
  setEdges(edges: LightEdges): void {
    if (edges === this.edgesNow) return;
    this.edgesNow = edges;
    this.ready = false;
  }

  private inside(pos: BlockPos): boolean {
    return (
      pos.x >= 0 &&
      pos.y >= 0 &&
      pos.z >= 0 &&
      pos.x < this.sx &&
      pos.y < this.sy &&
      pos.z < this.sz &&
      Number.isInteger(pos.x) &&
      Number.isInteger(pos.y) &&
      Number.isInteger(pos.z)
    );
  }

  private at(pos: BlockPos): number {
    return (pos.y * this.sz + pos.z) * this.sx + pos.x;
  }

  private posOf(i: number): BlockPos {
    const x = i % this.sx;
    const rest = (i - x) / this.sx;
    const z = rest % this.sz;
    return { x, y: (rest - z) / this.sz, z };
  }

  /** Whether the facts, the rules or the cells changed since the last flood. */
  private stale(): boolean {
    const cells = this.options.cells();
    return (
      cells !== this.seenCells ||
      cells.sizeX !== this.sx ||
      cells.sizeY !== this.sy ||
      cells.sizeZ !== this.sz ||
      this.options.rules.facts() !== this.seenFacts ||
      this.options.rules.key?.() !== this.seenKey
    );
  }

  private forgetStates(): void {
    this.emit = [0];
    this.blocking = [0];
    this.down = [1];
    this.faces = [0, 0, 0, 0, 0, 0];
    this.infoIds = new Map([['0,0,1,0,0,0,0,0,0', 0]]);
    this.stateInfo = new WeakMap();
  }

  /** The light of a state, as an index into the info tables (0 for air). */
  private infoOf(state: BlockState | null): number {
    if (state === null) return 0;
    const known = this.stateInfo.get(state);
    if (known !== undefined) return known;
    const { rules } = this.options;
    const facts = rules.facts();
    const emit = Math.max(0, Math.min(FULL_LIGHT, Math.round(rules.emission(state))));
    const blocking = facts.lightBlock(state) ?? rules.unmeasuredBlocking(state);
    const down = (facts.skyPassesDown(state) ?? blocking === 0) ? 1 : 0;
    const faces = LIGHT_FACES.map((face, f) =>
      this.shapes.idOf(facts.faceOcclusion(state, face), f),
    );
    const key = `${emit},${blocking},${down},${faces.join(',')}`;
    let id = this.infoIds.get(key);
    if (id === undefined) {
      id = this.emit.length;
      this.emit.push(emit);
      this.blocking.push(blocking);
      this.down.push(down);
      this.faces.push(...faces);
      this.infoIds.set(key, id);
    }
    this.stateInfo.set(state, id);
    return id;
  }

  /** Floods the whole area from the cells (A3's flood fill). */
  private flood(): void {
    const { rules } = this.options;
    const cells = this.options.cells();
    if (
      rules.facts() !== this.seenFacts ||
      rules.key?.() !== this.seenKey ||
      cells !== this.seenCells
    ) {
      this.forgetStates();
    }
    this.seenFacts = rules.facts();
    this.seenKey = rules.key?.();
    this.seenCells = cells;
    if (cells.sizeX !== this.sx || cells.sizeY !== this.sy || cells.sizeZ !== this.sz) {
      this.sx = cells.sizeX;
      this.sy = cells.sizeY;
      this.sz = cells.sizeZ;
      const n = this.sx * this.sy * this.sz;
      this.blk = new Uint8Array(n);
      this.sky = new Uint8Array(n);
      this.info = new Uint16Array(n);
      this.stamp = new Uint32Array(n);
      this.marks = new Uint8Array(n);
      this.skyTop = new Int16Array(this.sx * this.sz);
    }
    let i = 0;
    for (let y = 0; y < this.sy; y += 1) {
      for (let z = 0; z < this.sz; z += 1) {
        for (let x = 0; x < this.sx; x += 1) {
          this.info[i] = this.infoOf(cells.get({ x, y, z }));
          i += 1;
        }
      }
    }
    for (let column = 0; column < this.sx * this.sz; column += 1) this.findSkyTop(column);
    this.tracking = false;
    this.blk.fill(0);
    this.sky.fill(0);
    for (let c = 0; c < this.info.length; c += 1) {
      const e = this.emit[this.info[c] as number] as number;
      if (e > 0) this.seed(this.blk, c, e);
    }
    this.spread(this.blk);
    if (this.skylightNow) {
      for (let c = 0; c < this.info.length; c += 1) {
        const b = this.skyBase(c);
        if (b > 0) this.seed(this.sky, c, b);
      }
      this.spread(this.sky);
    }
    for (const c of this.pending) this.marks[c] = 0;
    this.pending = [];
    this.overflow = false;
    this.ready = true;
    this.record('all');
  }

  /** Applies the tick's changed cells incrementally. */
  private applyPending(): void {
    const cells = this.options.cells();
    const changed = this.pending;
    this.pending = [];
    this.tracking = true;
    this.stampNow += 1;
    this.touched = [];
    this.oldLight = [];
    const columns = new Set<number>();
    for (const c of changed) {
      this.marks[c] = 0;
      this.info[c] = this.infoOf(cells.get(this.posOf(c)));
      columns.add(c % (this.sx * this.sz));
    }
    this.relight(this.blk, changed, (c) => this.emit[this.info[c] as number] as number);
    if (this.skylightNow) {
      const seeds = [...changed];
      const layer = this.sx * this.sz;
      for (const column of columns) {
        const before = this.skyTop[column] as number;
        this.findSkyTop(column);
        const after = this.skyTop[column] as number;
        for (let y = Math.min(before, after); y < Math.max(before, after); y += 1) {
          seeds.push(y * layer + column);
        }
      }
      this.relight(this.sky, seeds, (c) => this.skyBase(c));
    }
    this.tracking = false;
    const out: number[] = [];
    this.touched.forEach((c, k) => {
      if (((this.blk[c] as number) << 4) + (this.sky[c] as number) !== this.oldLight[k])
        out.push(c);
    });
    if (out.length > 0) this.record(out);
  }

  private record(cells: readonly number[] | 'all'): void {
    this.versionNow += 1;
    this.log.push({ v: this.versionNow, cells });
    if (this.log.length > LOG_KEEP) this.log.shift();
  }

  /** The column's sky top: down from the open sky while each cell lets the sky straight through. */
  private findSkyTop(column: number): void {
    const layer = this.sx * this.sz;
    let top = this.sy;
    if (this.skylightNow) {
      let aboveFace = EMPTY_FACE;
      for (let y = this.sy - 1; y >= 0; y -= 1) {
        const id = this.info[y * layer + column] as number;
        if (
          this.down[id] !== 1 ||
          this.shapes.blocks(aboveFace, this.faces[id * 6 + 1] as number)
        ) {
          break;
        }
        top = y;
        aboveFace = this.faces[id * 6] as number;
      }
    }
    this.skyTop[column] = top;
  }

  /** The sky light a cell gets by itself: straight from the sky, or from the open sky beside it. */
  private skyBase(c: number): number {
    const id = this.info[c] as number;
    const blocking = this.blocking[id] as number;
    const x = c % this.sx;
    const rest = (c - x) / this.sx;
    const z = rest % this.sz;
    const y = (rest - z) / this.sz;
    const column = z * this.sx + x;
    let best = y >= (this.skyTop[column] as number) ? Math.max(0, FULL_LIGHT - blocking) : 0;
    const beside = FULL_LIGHT - Math.max(1, blocking);
    if (beside <= best) return best;
    const open = (face: number): boolean =>
      !this.shapes.blocks(EMPTY_FACE, this.faces[id * 6 + face] as number);
    if (y === this.sy - 1 && open(1)) best = beside;
    else if (
      this.edgesNow === 'open' &&
      ((x === 0 && open(4)) ||
        (x === this.sx - 1 && open(5)) ||
        (z === 0 && open(2)) ||
        (z === this.sz - 1 && open(3)))
    ) {
      best = beside;
    }
    return best;
  }

  private touch(c: number): void {
    if (!this.tracking || this.stamp[c] === this.stampNow) return;
    this.stamp[c] = this.stampNow;
    this.touched.push(c);
    this.oldLight.push(((this.blk[c] as number) << 4) + (this.sky[c] as number));
  }

  private seed(light: Uint8Array, c: number, level: number): void {
    this.touch(c);
    light[c] = level;
    this.buckets[level]?.push(c);
  }

  /**
   * Takes back the light the seeds gave (each neighbour darker than the cell it was reached from
   * goes dark in turn) and spreads again from the edge of what went dark and from each dark cell's
   * own source.
   */
  private relight(light: Uint8Array, seeds: readonly number[], base: (c: number) => number): void {
    const queue: number[] = [];
    const levels: number[] = [];
    const dark: number[] = [...seeds];
    for (const s of seeds) {
      const old = light[s] as number;
      if (old === 0) continue;
      this.touch(s);
      light[s] = 0;
      queue.push(s);
      levels.push(old);
    }
    for (let head = 0; head < queue.length; head += 1) {
      const c = queue[head] as number;
      const level = levels[head] as number;
      this.forNeighbours(c, (n) => {
        const ln = light[n] as number;
        if (ln === 0) return;
        if (ln < level) {
          this.touch(n);
          light[n] = 0;
          queue.push(n);
          levels.push(ln);
          dark.push(n);
        } else {
          this.buckets[ln]?.push(n);
        }
      });
    }
    for (const s of seeds) {
      this.forNeighbours(s, (n) => {
        const ln = light[n] as number;
        if (ln > 0) this.buckets[ln]?.push(n);
      });
    }
    for (const c of dark) {
      const b = base(c);
      if (b > (light[c] as number)) this.seed(light, c, b);
    }
    this.spread(light);
  }

  /** Runs `visit` for each neighbour of a cell inside the area. */
  private forNeighbours(c: number, visit: (n: number) => void): void {
    const sx = this.sx;
    const layer = sx * this.sz;
    const x = c % sx;
    const rest = (c - x) / sx;
    const z = rest % this.sz;
    const y = (rest - z) / this.sz;
    if (y > 0) visit(c - layer);
    if (y < this.sy - 1) visit(c + layer);
    if (z > 0) visit(c - sx);
    if (z < this.sz - 1) visit(c + sx);
    if (x > 0) visit(c - 1);
    if (x < sx - 1) visit(c + 1);
  }

  /** Spreads the queued cells, brightest first, so each cell settles once. */
  private spread(light: Uint8Array): void {
    const sx = this.sx;
    const sz = this.sz;
    const layer = sx * sz;
    for (let level = FULL_LIGHT; level > 1; level -= 1) {
      const queue = this.buckets[level] as number[];
      while (queue.length > 0) {
        const c = queue.pop() as number;
        if (light[c] !== level) continue;
        const from = (this.info[c] as number) * 6;
        const x = c % sx;
        const rest = (c - x) / sx;
        const z = rest % sz;
        const y = (rest - z) / sz;
        for (let d = 0; d < 6; d += 1) {
          let n: number;
          if (d === 0) n = y > 0 ? c - layer : -1;
          else if (d === 1) n = y < this.sy - 1 ? c + layer : -1;
          else if (d === 2) n = z > 0 ? c - sx : -1;
          else if (d === 3) n = z < sz - 1 ? c + sx : -1;
          else if (d === 4) n = x > 0 ? c - 1 : -1;
          else n = x < sx - 1 ? c + 1 : -1;
          if (n < 0) continue;
          const to = this.info[n] as number;
          const next = level - Math.max(1, this.blocking[to] as number);
          if (next <= (light[n] as number)) continue;
          if (
            this.shapes.blocks(
              this.faces[from + d] as number,
              this.faces[to * 6 + (d ^ 1)] as number,
            )
          ) {
            continue;
          }
          this.touch(n);
          light[n] = next;
          this.buckets[next]?.push(n);
        }
      }
    }
    (this.buckets[1] as number[]).length = 0;
  }
}
