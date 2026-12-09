// Throwaway (B1138): a large normal world for the time and memory runs (WQ11). The target's server
// generates 16 by 16 chunk blocks, ring by ring around the origin, by force-loading each and
// letting it go, until the world folder reaches the wanted size. Run again with a larger size to
// carry on from where it stopped (the state is kept in <server dir>/big-state.json).
//
//   node --import ./register.mjs big-world.ts <26.3|26.4> <server dir> <megabytes>
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { DONE, prepare, sleep, start, stop } from './server.ts';

const [version, dir, megabytes] = process.argv.slice(2) as [string, string, string];
const target = Number(megabytes);
const statePath = `${dir}/big-state.json`;
const state: { next: number; log: { block: number; seconds: number; mb: number }[] } = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : { next: 0, log: [] };

/** Block k of the spiral: rings of 16-chunk squares around (0, 0). */
function blockAt(k: number): [number, number] {
  if (k === 0) return [0, 0];
  let ring = 1;
  let first = 1;
  while (k >= first + 8 * ring) {
    first += 8 * ring;
    ring++;
  }
  const i = k - first;
  const side = 2 * ring;
  const edge = Math.floor(i / side);
  const o = i % side;
  if (edge === 0) return [-ring + o, -ring];
  if (edge === 1) return [ring, -ring + o];
  if (edge === 2) return [ring - o, ring];
  return [-ring, ring - o];
}

const port = existsSync(`${dir}/server.properties`) ? Number(/server-port=(\d+)/.exec(readFileSync(`${dir}/server.properties`, 'utf8'))?.[1]) : await prepare(dir, version, { 'level-seed': '1138' });
const s = start(dir, port, { jvm: ['-Xmx4G'] });
if (!(await s.waitFor(DONE, 0, 300))) throw new Error('server did not start');
const size = () => Number(execSync(`du -sm ${dir}/world`).toString().split('\t')[0]);
const began = Date.now();
const answer = async (command: string) => (await s.run(command, /System chat: /, 20)) ?? '';
for (;;) {
  const [bx, bz] = blockAt(state.next);
  const x0 = bx * 16;
  const z0 = bz * 16;
  await answer(`forceload add ${x0 * 16} ${z0 * 16} ${x0 * 16 + 255} ${z0 * 16 + 255}`);
  for (let tries = 0; tries < 600; tries++) {
    const corners = [[x0, z0], [x0 + 15, z0], [x0, z0 + 15], [x0 + 15, z0 + 15], [x0 + 7, z0 + 7]];
    let all = true;
    for (const [cx, cz] of corners) {
      const a = await answer(`execute if loaded ${(cx as number) * 16 + 8} 64 ${(cz as number) * 16 + 8}`);
      if (!/Test passed/.test(a)) all = false;
    }
    if (all) break;
    await sleep(500);
  }
  await answer('forceload remove all');
  state.next++;
  if (state.next % 4 === 0) {
    const from = s.lines.length;
    s.send('save-all flush');
    await s.waitFor(/Saved the game/, from, 300);
    const mb = size();
    state.log.push({ block: state.next, seconds: Math.round((Date.now() - began) / 1000), mb });
    writeFileSync(statePath, JSON.stringify(state));
    console.log(`${state.next} blocks (${state.next * 256} chunks), ${mb} MB, ${Math.round((Date.now() - began) / 1000)} s`);
    if (mb >= target) break;
  }
}
await stop(s);
writeFileSync(statePath, JSON.stringify(state));
console.log(`done: ${size()} MB`);
