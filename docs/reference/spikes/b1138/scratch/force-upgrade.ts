// Throwaway (B1138): start a server on a copy of a world with --forceUpgrade, stop it when it is
// up, and say how long the upgrade took. chunk-upgrade.ts then shows what the chunks hold.
//
//   node --import ./register.mjs force-upgrade.ts <26.3|26.4> <world folder> <server dir>
import { cpSync } from 'node:fs';
import { DONE, prepare, sleep, start, stop } from './server.ts';

const [version, world, dir] = process.argv.slice(2) as [string, string, string];
const port = await prepare(dir, version, { 'level-name': 'world' });
cpSync(world, `${dir}/world`, { recursive: true });
const began = Date.now();
const s = start(dir, port, { extra: ['--forceUpgrade'] });
const up = await s.waitFor(DONE, 0, 900);
const seconds = (Date.now() - began) / 1000;
await sleep(1000);
await stop(s);
const lines = s.lines.filter((l) => /upgrad|Upgrad|optimi|Optimi|% completed|ERROR|Exception/.test(l)).map((l) => l.replace(/^\[[\d:]+\] /, '').slice(0, 200));
console.log(JSON.stringify({ version, started: up, secondsUntilDone: seconds, lines: [...lines.slice(0, 6), '...', ...lines.slice(-6)] }, null, 1));
