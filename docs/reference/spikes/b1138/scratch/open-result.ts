// Throwaway (B1138): open a world Chunker wrote in the real game and read the exhibits back.
// A copy of the world is put in a fresh server folder; the server of the given version loads it
// (upgrading it when its data version is older), the exhibit positions of the source world's
// truth.json are asked for their block data, and the log is searched for errors.
//
//   node --import ./register.mjs open-result.ts <26.3|26.4> <world folder> <server dir> <truth.json> <out.json>
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { DONE, prepare, type Server, sleep, start, stop } from './server.ts';

const [version, world, dir, truthPath, out] = process.argv.slice(2) as [string, string, string, string, string];
const truth = JSON.parse(readFileSync(truthPath, 'utf8')) as { readBack: Record<string, string> };
const port = await prepare(dir, version, { 'level-name': 'world' });
cpSync(world, `${dir}/world`, { recursive: true });
const began = Date.now();
const s: Server = start(dir, port);
if (!(await s.waitFor(DONE, 0, 600))) {
  writeFileSync(out, `${JSON.stringify({ version, started: false, tail: s.lines.slice(-40) }, null, 1)}\n`);
  throw new Error('server did not start');
}
const startSeconds = (Date.now() - began) / 1000;
await sleep(1000);
let counter = 0;
async function run(command: string): Promise<string[]> {
  const mark = `~${++counter}~`;
  const from = s.lines.length;
  s.send(command);
  s.send(`say ${mark}`);
  await s.waitFor(new RegExp(`\\[Server\\] ${mark}`), from, 60);
  return s.lines
    .slice(from)
    .filter((l) => /System chat: /.test(l) || /\/(WARN|ERROR)\]/.test(l))
    .map((l) => l.replace(/^.*?(System chat: |\/WARN\]: |\/ERROR\]: )/, ''));
}
await run('forceload add 0 0 63 127');
await sleep(4000);
const exhibits: Record<string, { hasData: boolean; answer: string }> = {};
for (const key of Object.keys(truth.readBack)) {
  const at = / @ (-?\d+) (-?\d+) (-?\d+)$/.exec(key);
  if (!at) continue;
  const answer = (await run(`data get block ${at[1]} ${at[2]} ${at[3]}`)).join(' ');
  exhibits[key] = { hasData: /has the following block data/.test(answer), answer: answer.slice(0, 600) };
}
const count = async (selector: string) => (await run(`execute if entity ${selector}`)).join(' ');
const entities = {
  paintings: await count('@e[type=minecraft:painting]'),
  itemFrames: await count('@e[type=minecraft:item_frame]'),
  glowItemFrames: await count('@e[type=minecraft:glow_item_frame]'),
  everything: await count('@e'),
};
const blocks = {
  platform: (await run('execute if block 10 200 10 minecraft:stone')).join(' '),
  testBlock: Object.keys(truth.readBack).filter((k) => /test block/.test(k)),
};
const dataVersion = (await run('data get entity @e[limit=1] DataVersion')).join(' ');
await run('save-all flush');
await sleep(2000);
await stop(s);
const problems = s.lines.filter((l) => /\/(WARN|ERROR)\]|Exception|Failed to|Couldn't|Unable to/.test(l)).map((l) => l.replace(/^\[[\d:]+\] /, '').slice(0, 300));
const withData = Object.values(exhibits).filter((e) => e.hasData).length;
writeFileSync(out, `${JSON.stringify({ version, started: true, startSeconds, exhibitsAsked: Object.keys(exhibits).length, exhibitsWithBlockData: withData, without: Object.entries(exhibits).filter(([, e]) => !e.hasData).map(([k, e]) => `${k}: ${e.answer.slice(0, 120)}`), entities, blocks, dataVersion, problemLines: problems.length, problems: [...new Set(problems)].slice(0, 60), exhibits }, null, 1)}\n`);
console.log(`${version}: started in ${startSeconds.toFixed(1)} s; ${withData} of ${Object.keys(exhibits).length} exhibits have block data; ${problems.length} warning or error lines`);
console.log(JSON.stringify(entities));
