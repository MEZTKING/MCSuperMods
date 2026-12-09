/**
 * B1096 throwaway: a short Paper run for the Rhino checks the main run left out (regular expressions through
 * Rhino's service file, JSON, an ES6 arrow and a template string, the script budget inside a handler).
 *
 * node mini.ts <paper cache dir> <work dir> <spike jar> <results file> <java>
 */
import { writeFileSync } from 'node:fs';
import { keep, start } from './lib.ts';

const [paperDir, workDir, jar, out, java] = process.argv.slice(2) as [string, string, string, string, string];

async function main(): Promise<void> {
  const all: string[] = [];
  const run = await start({ java, paperDir, workDir, plugins: [jar], extraProperties: ['level-type=minecraft:flat'], log: (l) => all.push(l) });
  for (const s of ['/a+/.test("caaat")', '"abc".replace(/b/g, "x")', 'JSON.stringify(JSON.parse("{\\"a\\":[1,2]}"))',
    '[1,2,3].map((x) => x * 2).join()', '`t${1 + 1}`', 'new Date(0).toISOString()', 'Object.keys(this).join()', '"a[b".split("[").length', '"abc".replace("b", "x")', 'String(Thread)',
    'TCCL /a+/.test("caaat")', 'TCCL "abc".replace(/b/g, "x")', '/a+/.test("caaat")', 'TCCL "abc".replace("b", "x")', 'PROXY /a+/.test("caaat")', 'PROXY "abc".replace(/b/g, "x")',
    'PROXY "x1y22".match(/[0-9]+/g).join()', 'PROXY new RegExp("^a").test("ab")']) {
    run.send(`b1096 script ${s}`);
    await run.ticks(2);
  }
  const code = await run.stop();
  all.push(`[driver] exit ${code}`);
  writeFileSync(out, `${keep(all).filter((l) => /control script|driver|ERROR|Exception/.test(l)).join('\n')}\n`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
