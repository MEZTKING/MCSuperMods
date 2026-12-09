/**
 * B1096 throwaway (PR6): the function-route copy of the sample's data pack (`make_pack.py`) on a
 * server with no plugin and no mod: Paper 26.3 build 273, vanilla 26.3 and vanilla
 * 26.4-snapshot-7. Each run checks that the pack is enabled, that no function or tag failed to
 * load, and runs the three hook tags as the games functions would (a stand-in player on 26.3;
 * an armour stand on 26.4, which has no stand-in packet layouts).
 *
 * node pr6.ts <paper|vanilla> <server jar or paper cache> <work dir> <zip> <out log> <java> <26.3|26.4>
 */
import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { basename, join } from 'node:path';
import { Bot, statusProtocol } from '../../../../../../tools/run-paper-server/bot/client.ts';
import { packetFormat } from '../../../../../../tools/run-paper-server/bot/packets.ts';
import { readPacketIds } from '../../../../../../tools/run-paper-server/bot/report.ts';
import { freePort } from '../../../../../../tools/run-fabric-server/index.ts';

const [kind, jar, work, zip, out, java, mc] = process.argv.slice(2) as string[];
const PAPER_REPORT = process.env.B1096_PACKETS ?? '';
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function main(): Promise<void> {
  rmSync(work, { recursive: true, force: true });
  mkdirSync(join(work, 'world', 'datapacks'), { recursive: true });
  copyFileSync(zip, join(work, 'world', 'datapacks', basename(zip)));
  writeFileSync(join(work, 'eula.txt'), 'eula=true\n');
  const port = await freePort();
  writeFileSync(
    join(work, 'server.properties'),
    ['online-mode=false', 'server-ip=127.0.0.1', `server-port=${port}`, 'level-type=minecraft:flat', 'white-list=false',
      'spawn-protection=0', 'allow-flight=true', 'generate-structures=false', ''].join('\n'),
  );
  let jarName = 'server.jar';
  if (kind === 'paper') {
    for (const n of ['paper.jar', 'cache', 'libraries', 'versions']) symlinkSync(join(jar, n), join(work, n));
    jarName = 'paper.jar';
  } else {
    copyFileSync(jar, join(work, 'server.jar'));
  }
  const lines: string[] = [];
  const child = spawn(java, ['-Xmx2G', '-jar', jarName, '--nogui'], { cwd: work, stdio: ['pipe', 'pipe', 'pipe'] });
  const onLine = (l: string) => lines.push(l.replace(/\u001b\[[0-9;]*[A-Za-z]/g, ''));
  createInterface({ input: child.stdout }).on('line', onLine);
  createInterface({ input: child.stderr }).on('line', onLine);
  const send = (c: string) => child.stdin.write(`${c}\n`);
  const until = async (re: RegExp, from: number, s = 240) => {
    const end = Date.now() + s * 1000;
    while (Date.now() < end) {
      const hit = lines.slice(from).find((l) => re.test(l));
      if (hit !== undefined) return hit;
      await sleep(100);
    }
    return undefined;
  };
  await until(/Done \(/, 0);
  const result: string[] = [`[pr6] ${kind} ${mc} ${basename(zip)}`];
  const ask = async (c: string, re: RegExp) => {
    const from = lines.length;
    send(c);
    const hit = await until(re, from, 10);
    result.push(`[pr6] ${c} -> ${hit === undefined ? 'no answer' : hit.replace(/^.*?(System chat: |INFO\]: )/, '')}`);
  };
  let bot: Bot | undefined;
  let who = '@e[type=minecraft:armor_stand,tag=probe,limit=1]';
  if (mc === '26.3') {
    const ids = await readPacketIds(PAPER_REPORT);
    bot = new Bot({ name: 'Pat', port, ids, protocol: await statusProtocol(port), format: packetFormat('26.3') });
    await bot.connect(60_000);
    who = 'Pat';
  }
  await ask('forceload add 0 0', /chunk|Chunk/);
  await ask('summon minecraft:armor_stand 0 -60 0 {Tags:["probe"],NoGravity:1b}', /Summoned/);
  await ask('datapack list enabled', /data pack/);
  await ask(`execute as ${who} run function #msm_sample_game_modes:msm_games/area/arena/arena/entered`, /function|Function/);
  await ask('team list msm_sample_game_modes.arena.red', /team|Team/);
  await ask('function #msm_sample_game_modes:msm_games/timer/arena/round/ended', /function|Function/);
  await ask(`scoreboard players get ${who} msm_sample_game_modes.arena.points`, /has|Can't|none|No/);
  await ask('scoreboard players set #one_block.magic_block.phase msm_sample_game_modes.msm_one_block 1', /Set/);
  await ask('function #msm_sample_game_modes:msm_games/one_block/one_block/magic_block/broken', /function|Function/);
  await sleep(1000);
  if (bot !== undefined) result.push(`[pr6] Pat's chat: ${JSON.stringify(bot.chat)}`);
  const bad = lines.filter((l) => /Failed to load|Couldn't load tag|Couldn't parse|ERROR|Errors in registry|Unknown or incomplete command/.test(l));
  result.push(`[pr6] problem lines: ${bad.length}`, ...bad.map((l) => `[pr6]   ${l}`));
  bot?.close();
  send('stop');
  const code = await new Promise<number | null>((r) => child.once('close', r));
  result.push(`[pr6] exit ${code}`);
  writeFileSync(out, `${result.join('\n')}\n`);
  console.log(result.join('\n'));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
