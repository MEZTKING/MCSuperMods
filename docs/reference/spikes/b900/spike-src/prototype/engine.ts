// B900 spike (throwaway, never imported): a prototype signal engine of dust, torches, repeaters, levers and lamps over
// Try it's area (48 by 48 by 32), to measure what one tick costs in Node. It follows the shape the spike's traces ask
// of B902 (R1): actions first, then scheduled ticks in (time, priority, order) order, dust settled at once in the same
// tick; the engine wakes only around changes. Only erasable TypeScript, run with `node --experimental-strip-types`.

export const SX = 48, SY = 32, SZ = 48;
export const AIR = 0, STONE = 1, DUST = 2, LEVER = 3, TORCH = 4, REPEATER = 5, LAMP = 6;
// facing: 0 north (-z), 1 east (+x), 2 south (+z), 3 west (-x); for a repeater, the side its input comes from
const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];

type Sched = { at: number; prio: number; seq: number; idx: number };

export class Engine {
  type = new Uint8Array(SX * SY * SZ);
  power = new Uint8Array(SX * SY * SZ); // dust strength; lever/torch/repeater/lamp on = 15/1
  facing = new Uint8Array(SX * SY * SZ);
  delay = new Uint8Array(SX * SY * SZ); // repeater delay in game ticks (2, 4, 6, 8)
  time = 0;
  seq = 0;
  queue: Sched[] = [];
  pending = new Set<number>(); // a block with a tick already scheduled
  changed: number[] = []; // what changed this tick (for the view)

  idx(x: number, y: number, z: number): number {
    return (y * SZ + z) * SX + x;
  }
  inside(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < SX && y < SY && z < SZ;
  }
  set(x: number, y: number, z: number, t: number, facing = 0, delay = 2): void {
    const i = this.idx(x, y, z);
    this.type[i] = t;
    this.facing[i] = facing;
    this.delay[i] = delay;
    this.power[i] = t === TORCH ? 15 : 0;
  }

  // ---- signals
  // the strong power a solid block at i receives (from a lever on it, a torch under it, a repeater pointing into it)
  strongInto(x: number, y: number, z: number): number {
    let best = 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], nz = z + DZ[d];
      if (!this.inside(nx, y, nz)) continue;
      const j = this.idx(nx, y, nz);
      const t = this.type[j];
      if (t === LEVER && this.power[j]) best = 15;
      // a repeater whose output faces this block: its input is the opposite side of its output
      if (t === REPEATER && this.power[j] && (this.facing[j] + 2) % 4 === ((d + 2) % 4 + 2) % 4) best = 15;
    }
    if (y > 0) {
      const j = this.idx(x, y - 1, z);
      if (this.type[j] === TORCH && this.power[j]) best = 15;
    }
    return best;
  }
  // the weak power a solid block receives from dust on it or pointing into it (this prototype: dust on it)
  weakInto(x: number, y: number, z: number): number {
    if (y + 1 < SY) {
      const j = this.idx(x, y + 1, z);
      if (this.type[j] === DUST) return this.power[j];
    }
    return 0;
  }
  // power a dust at (x,y,z) gets from things other than dust
  dustSource(x: number, y: number, z: number): number {
    let best = 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], nz = z + DZ[d];
      if (!this.inside(nx, y, nz)) continue;
      const j = this.idx(nx, y, nz);
      const t = this.type[j];
      if ((t === LEVER || t === TORCH) && this.power[j]) best = 15;
      else if (t === REPEATER && this.power[j] && (this.facing[j] + 2) % 4 === d) best = 15;
      else if (t === STONE) best = Math.max(best, this.strongInto(nx, y, nz));
    }
    if (y > 0 && this.type[this.idx(x, y - 1, z)] === STONE) best = Math.max(best, this.strongInto(x, y - 1, z));
    return best;
  }
  // is a mechanism (lamp, torch's block, repeater input) at i powered?
  poweredAt(x: number, y: number, z: number, only = -1): boolean {
    for (let d = 0; d < 6; d++) {
      if (only >= 0 && d !== only) continue;
      const nx = x + (d < 4 ? DX[d] : 0), ny = y + (d === 4 ? 1 : d === 5 ? -1 : 0), nz = z + (d < 4 ? DZ[d] : 0);
      if (!this.inside(nx, ny, nz)) continue;
      const j = this.idx(nx, ny, nz);
      const t = this.type[j];
      if ((t === LEVER) && this.power[j]) return true;
      if (t === TORCH && this.power[j] && d !== 5) return true;
      if (t === DUST && this.power[j] && d < 5) return true;
      if (t === REPEATER && this.power[j] && d < 4 && (this.facing[j] + 2) % 4 === (d + 2) % 4) return true;
      if (t === STONE && (this.strongInto(nx, ny, nz) > 0 || this.weakInto(nx, ny, nz) > 0)) return true;
    }
    return false;
  }

  // ---- dust: settle the network around the given dust at once (light-style: lower, then raise)
  settleDust(starts: number[]): void {
    const dec: number[] = [];
    const inc: number[] = [];
    for (const i of starts) {
      if (this.type[i] !== DUST) continue;
      dec.push(i);
    }
    // lower: every dust reachable whose strength came through the starts is cleared, then refilled from sources
    const cleared: number[] = [];
    const seen = new Set<number>();
    while (dec.length) {
      const i = dec.pop()!;
      if (seen.has(i)) continue;
      seen.add(i);
      const p = this.power[i];
      this.power[i] = 0;
      cleared.push(i);
      const x = i % SX, z = Math.floor(i / SX) % SZ, y = Math.floor(i / (SX * SZ));
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d], nz = z + DZ[d];
        if (!this.inside(nx, y, nz)) continue;
        const j = this.idx(nx, y, nz);
        if (this.type[j] !== DUST || seen.has(j)) continue;
        if (this.power[j] && this.power[j] < p) dec.push(j);
        else if (this.power[j]) inc.push(j);
      }
    }
    for (const i of cleared) {
      const x = i % SX, z = Math.floor(i / SX) % SZ, y = Math.floor(i / (SX * SZ));
      const s = this.dustSource(x, y, z);
      if (s) {
        this.power[i] = s;
        inc.push(i);
      }
    }
    // raise: spread strength minus one
    while (inc.length) {
      const i = inc.pop()!;
      const p = this.power[i];
      if (p <= 1) continue;
      const x = i % SX, z = Math.floor(i / SX) % SZ, y = Math.floor(i / (SX * SZ));
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d], nz = z + DZ[d];
        if (!this.inside(nx, y, nz)) continue;
        const j = this.idx(nx, y, nz);
        if (this.type[j] === DUST && this.power[j] < p - 1) {
          this.power[j] = p - 1;
          inc.push(j);
        }
      }
    }
    for (const i of seen) this.wakeAround(i);
  }

  schedule(i: number, ticks: number, prio: number): void {
    if (this.pending.has(i)) return;
    this.pending.add(i);
    const s = { at: this.time + ticks, prio, seq: this.seq++, idx: i };
    // a sorted insert: the queue stays small (only what is waiting)
    let lo = 0, hi = this.queue.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      const q = this.queue[m];
      if (q.at < s.at || (q.at === s.at && (q.prio < s.prio || (q.prio === s.prio && q.seq < s.seq)))) lo = m + 1;
      else hi = m;
    }
    this.queue.splice(lo, 0, s);
  }

  // a neighbour changed: torches, repeaters and lamps decide whether to schedule
  wakeAround(i: number): void {
    const x = i % SX, z = Math.floor(i / SX) % SZ, y = Math.floor(i / (SX * SZ));
    for (let d = 0; d < 6; d++) {
      const nx = x + (d < 4 ? DX[d] : 0), ny = y + (d === 4 ? 1 : d === 5 ? -1 : 0), nz = z + (d < 4 ? DZ[d] : 0);
      if (!this.inside(nx, ny, nz)) continue;
      this.check(this.idx(nx, ny, nz));
      if (this.type[this.idx(nx, ny, nz)] === STONE) {
        for (let e = 0; e < 6; e++) {
          const mx = nx + (e < 4 ? DX[e] : 0), my = ny + (e === 4 ? 1 : e === 5 ? -1 : 0), mz = nz + (e < 4 ? DZ[e] : 0);
          if (this.inside(mx, my, mz)) this.check(this.idx(mx, my, mz));
        }
      }
    }
  }
  check(i: number): void {
    const t = this.type[i];
    const x = i % SX, z = Math.floor(i / SX) % SZ, y = Math.floor(i / (SX * SZ));
    if (t === LAMP) {
      const on = this.poweredAt(x, y, z);
      if (on && !this.power[i]) {
        this.power[i] = 1; // a lamp lights at once
        this.changed.push(i);
      } else if (!on && this.power[i]) this.schedule(i, 4, 0); // and goes out 4 ticks later
    } else if (t === TORCH) {
      const blocked = y > 0 && this.type[this.idx(x, y - 1, z)] === STONE && this.poweredAt(x, y - 1, z);
      if (blocked === !!this.power[i]) this.schedule(i, 2, 0);
    } else if (t === REPEATER) {
      const inDir = this.facing[i];
      const on = this.poweredAt(x, y, z, inDir);
      if (on !== !!this.power[i]) this.schedule(i, this.delay[i], -1);
    } else if (t === DUST) {
      const s = this.dustSource(x, y, z);
      if (s > this.power[i]) this.settleDust([i]);
    }
  }

  // ---- the tick, in R1's order: actions (use) were applied before; scheduled ticks; the rest has nothing here
  tick(): void {
    this.time++;
    this.changed.length = 0;
    while (this.queue.length && this.queue[0].at <= this.time) {
      const s = this.queue.shift()!;
      this.pending.delete(s.idx);
      const i = s.idx;
      const t = this.type[i];
      const x = i % SX, z = Math.floor(i / SX) % SZ, y = Math.floor(i / (SX * SZ));
      if (t === LAMP) {
        if (!this.poweredAt(x, y, z)) this.power[i] = 0;
      } else if (t === TORCH) {
        const blocked = y > 0 && this.type[this.idx(x, y - 1, z)] === STONE && this.poweredAt(x, y - 1, z);
        this.power[i] = blocked ? 0 : 15;
      } else if (t === REPEATER) {
        this.power[i] = this.poweredAt(x, y, z, this.facing[i]) ? 15 : 0;
      }
      this.changed.push(i);
      this.wakeAround(i);
      // dust beside a source that changed settles now
      const near: number[] = [];
      for (let d = 0; d < 6; d++) {
        const nx = x + (d < 4 ? DX[d] : 0), ny = y + (d === 4 ? 1 : d === 5 ? -1 : 0), nz = z + (d < 4 ? DZ[d] : 0);
        if (this.inside(nx, ny, nz) && this.type[this.idx(nx, ny, nz)] === DUST) near.push(this.idx(nx, ny, nz));
      }
      if (near.length) this.settleDust(near);
    }
  }

  use(x: number, y: number, z: number): void {
    const i = this.idx(x, y, z);
    if (this.type[i] !== LEVER) return;
    this.power[i] = this.power[i] ? 0 : 15;
    const near: number[] = [];
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], nz = z + DZ[d];
      if (this.inside(nx, y, nz) && this.type[this.idx(nx, y, nz)] === DUST) near.push(this.idx(nx, y, nz));
    }
    this.settleDust(near);
    this.wakeAround(i);
  }
}
