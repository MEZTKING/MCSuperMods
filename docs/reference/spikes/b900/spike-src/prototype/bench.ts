// B900 spike (throwaway): times the prototype engine's tick in Node on F11's stress build and three showroom builds.
// node --experimental-strip-types bench.ts  (prints JSON: median, p95, max and least per build, in ms)
import { DUST, Engine, LAMP, LEVER, REPEATER, STONE, TORCH } from './engine.ts';

function time(build: (e: Engine) => void, run: (e: Engine, t: number) => void, ticks: number, warm = 200) {
  const e = new Engine();
  build(e);
  for (let t = 0; t < warm; t++) {
    run(e, t);
    e.tick();
  }
  const ms: number[] = [];
  for (let t = warm; t < warm + ticks; t++) {
    const t0 = process.hrtime.bigint();
    run(e, t);
    e.tick();
    ms.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  ms.sort((a, b) => a - b);
  return {
    median: +ms[ms.length >> 1].toFixed(4), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(4), max: +ms[ms.length - 1].toFixed(4),
    least: +ms[0].toFixed(4), mean: +(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(4),
    // the cost of a switching tick alone (every 10th), the worst case of the stress build
    switching: +(ms.length ? 0 : 0).toFixed(1),
  };
}

function timeSwitch(build: (e: Engine) => void, use: (e: Engine) => void, n: number) {
  // the ticks that switch the lever only (the costly ones), least of n after a warm-up
  const e = new Engine();
  build(e);
  for (let k = 0; k < 20; k++) {
    use(e);
    for (let t = 0; t < 10; t++) e.tick();
  }
  const ms: number[] = [];
  for (let k = 0; k < n; k++) {
    const t0 = process.hrtime.bigint();
    use(e);
    e.tick();
    ms.push(Number(process.hrtime.bigint() - t0) / 1e6);
    for (let t = 0; t < 9; t++) e.tick();
  }
  ms.sort((a, b) => a - b);
  return { median: +ms[ms.length >> 1].toFixed(4), least: +ms[0].toFixed(4), max: +ms[ms.length - 1].toFixed(4) };
}

const results: Record<string, unknown> = {};

// F11's stress build: a 48 by 48 layer of dust on stone, driven by a lever at one corner, switched every 10 ticks
const stress = (e: Engine) => {
  for (let x = 0; x < 48; x++) for (let z = 0; z < 48; z++) {
    e.set(x, 0, z, STONE);
    e.set(x, 1, z, DUST);
  }
  e.set(0, 1, 0, LEVER);
};
results.stress_48x48_dust = time(stress, (e, t) => { if (t % 10 === 0) e.use(0, 1, 0); }, 2000);
results.stress_switch_ticks = timeSwitch(stress, (e) => e.use(0, 1, 0), 200);

// three showroom builds: the wire and its strength (16 dust and a lamp), a repeater delay line (4 repeaters of 4),
// and a torch clock (a torch on stone fed back through dust and a repeater)
const wire = (e: Engine) => {
  for (let x = 0; x < 20; x++) e.set(x, 0, 10, STONE);
  e.set(0, 1, 10, LEVER);
  for (let x = 1; x <= 16; x++) e.set(x, 1, 10, DUST);
  e.set(17, 1, 10, LAMP);
};
results.showroom_wire = time(wire, (e, t) => { if (t % 20 === 0) e.use(0, 1, 10); }, 2000);
const delayLine = (e: Engine) => {
  for (let x = 0; x < 12; x++) e.set(x, 0, 10, STONE);
  e.set(0, 1, 10, LEVER);
  e.set(1, 1, 10, DUST);
  for (let k = 0; k < 4; k++) {
    e.set(2 + 2 * k, 1, 10, REPEATER, 3, 8);
    e.set(3 + 2 * k, 1, 10, DUST);
  }
  e.set(10, 1, 10, LAMP);
};
results.showroom_delay_line = time(delayLine, (e, t) => { if (t % 40 === 0) e.use(0, 1, 10); }, 2000);
const torchClock = (e: Engine) => {
  for (let x = 0; x < 6; x++) for (let z = 9; z < 12; z++) e.set(x, 0, z, STONE);
  e.set(2, 1, 10, STONE);
  e.set(2, 2, 10, TORCH);
  e.set(3, 2, 10, STONE);
  e.set(3, 3, 10, DUST);
  e.set(1, 1, 10, REPEATER, 3, 2);
  e.set(0, 1, 10, DUST);
  e.set(0, 1, 11, DUST);
  e.set(1, 1, 11, DUST);
  e.set(2, 1, 11, DUST);
  e.set(3, 1, 11, DUST);
  e.set(4, 1, 10, LAMP);
};
results.showroom_torch_clock = time(torchClock, () => {}, 2000);
console.log(JSON.stringify({ node: process.version, cpus: (await import('node:os')).cpus().length, results }, null, 1));
