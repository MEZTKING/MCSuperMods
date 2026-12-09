// B1156: compares the 26.4 target's sound sets (packages/targets/mc-26.4/src/sound-sets.ts) with the sets the game's
// registry holds (states.json soundTypes). Usage: node compare-sound-sets.js <states-26.4.json>
import { readFileSync } from 'node:fs';
import { soundSetEvents } from '../../../wt-b1156/packages/targets/mc-26.4/src/sound-sets';

const sweep = JSON.parse(readFileSync(process.argv[2] as string, 'utf8'));
const game: Record<string, Record<string, string | number>> = sweep.soundTypes;
let same = 0;
const differ: unknown[] = [];
const missing: string[] = [];
for (const [key, g] of Object.entries(game)) {
  const name = key.replace('minecraft:', '');
  const t = soundSetEvents[name] as unknown as Record<string, string | number | undefined> | undefined;
  if (t === undefined) {
    missing.push(name);
    continue;
  }
  const fields = ['break', 'step', 'place', 'hit', 'fall', 'volume', 'pitch'];
  const bad = fields.filter((f) => String(t[f] ?? '') !== String(g[f] === '' ? '' : g[f]) && !(f === 'volume' || f === 'pitch' ? Number(t[f] ?? 1) === Number(g[f]) : false));
  if (bad.length) differ.push({ name, bad, target: t, game: g });
  else same++;
}
const extra = Object.keys(soundSetEvents).filter((k) => game[`minecraft:${k}`] === undefined);
console.log(JSON.stringify({ gameSets: Object.keys(game).length, targetSets: Object.keys(soundSetEvents).length, same, differ, missing, extra }, null, 1));
