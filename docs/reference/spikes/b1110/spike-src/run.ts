/**
 * B1110 throwaway: the four player triggers of the function route on a server with no plugin and
 * no mod (Paper 26.3 build 273, vanilla 26.3, vanilla 26.4-snapshot-7), as B1096's PR6 ran its
 * pack. The data pack is the vanilla data pack export of a small rules project
 * (`zz-b1110-spike.test.ts`); beside it lies the hand-written probe pack (`probe/`), which keeps
 * its own tick counter and its own sight of each event (the player list, the player's Health)
 * and writes every firing into the storage `b1110p:log`. Stand-in players are the bots of
 * `tools/run-paper-server`.
 *
 * node run.ts <paper|vanilla> <server jar or paper cache> <work dir> <zip> <out json> <java> <packets.json> <26.3|26.4>
 */
import { spawn } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../../../../tools/run-fabric-server/index.ts';
import { Bot, statusProtocol } from '../../../../../tools/run-paper-server/bot/client.ts';
import { packetFormat } from '../../../../../tools/run-paper-server/bot/packets.ts';
import { type PacketIds, readPacketIds } from '../../../../../tools/run-paper-server/bot/report.ts';

const [kind, jar, work, zip, out, java, packets, mc] = process.argv.slice(2) as string[];
const here = dirname(fileURLToPath(import.meta.url));
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * The snapshot renamed the login phase's compression packet (`setup_compression`); the stand-in
 * looks for the 26.3 name. The id is the report's own.
 */
function loginNames(ids: PacketIds): PacketIds {
  const login = ids.login?.clientbound;
  if (login !== undefined && login.login_compression === undefined && login.setup_compression !== undefined) {
    login.login_compression = login.setup_compression;
    delete login.setup_compression;
  }
  return ids;
}

interface Logged {
  what: string;
  who: string;
  gt: number;
  tick: number;
  health?: number;
}

/** The storage's `events` list out of the console's answer (SNBT of flat compounds). */
function parseEvents(line: string): Logged[] {
  const events: Logged[] = [];
  for (const match of line.matchAll(/\{([^{}]*)\}/g)) {
    const entry: Record<string, string> = {};
    for (const pair of (match[1] as string).matchAll(/(\w+): ("[^"]*"|[-\d.]+[fdbsL]?)/g)) {
      entry[pair[1] as string] = (pair[2] as string).replace(/^"|"$/g, '');
    }
    if (entry.what === undefined) continue;
    events.push({
      what: entry.what,
      who: entry.who ?? '-',
      gt: Number.parseInt(entry.gt ?? 'NaN', 10),
      tick: Number.parseInt(entry.tick ?? 'NaN', 10),
      ...(entry.health === undefined ? {} : { health: Number.parseFloat(entry.health) }),
    });
  }
  return events;
}

async function main(): Promise<void> {
  rmSync(work, { recursive: true, force: true });
  mkdirSync(join(work, 'world', 'datapacks'), { recursive: true });
  copyFileSync(zip, join(work, 'world', 'datapacks', 'b1110.zip'));
  // The probe takes the rules pack's own pack.mcmeta formats: it is unzipped from it below.
  cpSync(join(here, 'probe'), join(work, 'world', 'datapacks', 'a-probe'), { recursive: true });
  writeFileSync(join(work, 'eula.txt'), 'eula=true\n');
  const port = await freePort();
  writeFileSync(
    join(work, 'server.properties'),
    [
      'online-mode=false',
      'server-ip=127.0.0.1',
      `server-port=${port}`,
      'level-type=minecraft:flat',
      'white-list=false',
      'spawn-protection=0',
      'allow-flight=true',
      'generate-structures=false',
      'pause-when-empty-seconds=-1',
      'difficulty=peaceful',
      // The snapshot's login phase sets compression up in a new way the stand-in cannot read:
      // its server sends everything uncompressed.
      ...(mc === '26.4' ? ['network-compression-threshold=-1'] : []),
      '',
    ].join('\n'),
  );
  let jarName = 'server.jar';
  if (kind === 'paper') {
    for (const n of ['paper.jar', 'cache', 'libraries', 'versions']) {
      symlinkSync(join(jar, n), join(work, n));
    }
    mkdirSync(join(work, 'plugins', 'bStats'), { recursive: true });
    writeFileSync(join(work, 'plugins', 'bStats', 'config.yml'), 'enabled: false\n');
    jarName = 'paper.jar';
  } else {
    copyFileSync(jar, join(work, 'server.jar'));
  }
  // pack.mcmeta of the probe: the rules pack's own, read out of the zip by the JDK's jar tool.
  await new Promise<void>((resolve, reject) => {
    const child = spawn(join(dirname(java), 'jar'), ['xf', join(work, 'world', 'datapacks', 'b1110.zip'), 'pack.mcmeta'], {
      cwd: join(work, 'world', 'datapacks', 'a-probe'),
      stdio: 'ignore',
    });
    child.once('error', reject);
    child.once('close', (code) => (code === 0 ? resolve() : reject(new Error(`jar xf: ${code}`))));
  });

  const lines: string[] = [];
  const child = spawn(java, ['-Xmx2G', '-jar', jarName, '--nogui'], {
    cwd: work,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  process.once('exit', () => child.kill('SIGKILL'));
  // biome-ignore lint/suspicious/noControlCharactersInRegex: the console's colour codes
  const onLine = (l: string) => lines.push(l.replace(/\u001b\[[0-9;]*[A-Za-z]/g, ''));
  createInterface({ input: child.stdout }).on('line', onLine);
  createInterface({ input: child.stderr }).on('line', onLine);
  const send = (c: string) => child.stdin.write(`${c}\n`);
  const until = async (re: RegExp, from: number, s = 240) => {
    const end = Date.now() + s * 1000;
    while (Date.now() < end) {
      const hit = lines.slice(from).find((l) => re.test(l));
      if (hit !== undefined) return hit;
      await sleep(50);
    }
    return undefined;
  };
  const notes: string[] = [`${kind} ${mc} ${basename(zip)}`];
  const say = (text: string) => {
    notes.push(text);
    console.log(text);
  };
  const ask = async (c: string, re: RegExp): Promise<string> => {
    const from = lines.length;
    send(c);
    const hit = await until(re, from, 15);
    const answer = hit === undefined ? 'no answer' : hit.replace(/^.*?(System chat: |INFO\]: )/, '');
    say(`${c} -> ${answer.length > 300 ? `${answer.slice(0, 300)}…` : answer}`);
    return hit ?? '';
  };
  /** Marks a step of the scenario in the storage, with the probe's clock. */
  const mark = async (what: string) => {
    await ask(`function b1110p:log {what:"step_${what}"}`, /function|Function/);
  };

  if ((await until(/Done \(/, 0)) === undefined) throw new Error('the server did not start');
  await ask('datapack list enabled', /data pack/);
  // The probe runs first in a tick: its counter has moved before the rules' tick function.
  await ask('datapack disable "file/a-probe"', /pack|Pack/);
  await ask('datapack enable "file/a-probe" first', /pack|Pack/);
  await ask('datapack list enabled', /data pack/);
  await sleep(2000);

  let ids: PacketIds | undefined;
  let joinProblem: string | undefined;
  const join_ = async (name: string): Promise<Bot | undefined> => {
    ids ??= loginNames(await readPacketIds(packets));
    const bot = new Bot({
      name,
      port,
      ids,
      protocol: await statusProtocol(port),
      // The stand-ins have layouts for 26.3 only; the snapshot is tried with the same ones.
      format: packetFormat('26.3'),
      log: (line) => say(`bot: ${line}`),
    });
    try {
      await bot.connect(30_000);
      return bot;
    } catch (error) {
      joinProblem = `${name} could not join: ${String(error)}; packets it could not read: ${JSON.stringify(bot.errors.slice(0, 5))}`;
      say(joinProblem);
      bot.close();
      return undefined;
    }
  };
  /** Presses Respawn the moment the death screen shows (what immediate respawn does). */
  const respawnAtOnce = async (bot: Bot, screens: number) => {
    const end = Date.now() + 5000;
    while (bot.deathScreens === screens && Date.now() < end) await sleep(2);
    bot.respawn();
  };

  let pat = await join_('Pat');
  if (pat !== undefined) {
    // 1. Joining for the first time, and the two periods (3 s and 5 s) over 11 seconds.
    await mark('pat_joined_first');
    await sleep(11_000);
    // 2. A death with the tick on record; three seconds on the death screen; then Respawn.
    await mark('kill_1');
    await ask('execute as Pat run function b1110p:kill', /function|Function/);
    await sleep(3000);
    say(`death screens ${pat.deathScreens}`);
    await mark('respawn_1');
    pat.respawn();
    await sleep(2000);
    // 3. A death answered at once, as with the game rule for immediate respawn.
    await mark('kill_2_respawn_at_once');
    const screens = pat.deathScreens;
    send('execute as Pat run function b1110p:kill');
    await respawnAtOnce(pat, screens);
    await sleep(2000);
    // 4. Leaving: the score moves with nobody online.
    await mark('pat_leaves');
    pat.close();
    await sleep(2000);
    await ask('scoreboard players get Pat b1110.msm_rules_left', /Pat|Can't|none/);
    await ask('scoreboard players get Pat b1110.msm_rules_died', /Pat|Can't|none/);
    // 5. A second player's first join, then Pat's return.
    await mark('sam_joins_first');
    const sam = await join_('Sam');
    await sleep(1500);
    await mark('pat_returns');
    pat = await join_('Pat');
    await sleep(1500);
    // 6. A reload with both online is no joining.
    await mark('reload');
    await ask('reload', /Reloading|reload/);
    await sleep(3000);
    // 7. Dying and leaving on the death screen; coming back dead; then Respawn.
    if (pat !== undefined) {
      await mark('kill_3_leave_dead');
      await ask('execute as Pat run function b1110p:kill', /function|Function/);
      await sleep(1000);
      pat.close();
      await sleep(1500);
      await mark('pat_returns_dead');
      pat = await join_('Pat');
      await sleep(1500);
      await mark('respawn_3');
      pat?.respawn();
      await sleep(2000);
    }
    // 8. Both dying on the same tick, both answering at once.
    if (pat !== undefined && sam !== undefined) {
      await mark('kill_both');
      const [a, b] = [pat.deathScreens, sam.deathScreens];
      send('execute as @a run function b1110p:kill');
      await Promise.all([respawnAtOnce(pat, a), respawnAtOnce(sam, b)]);
      await sleep(2000);
    }
    await mark('end');
    say(`Pat's unread packets: ${JSON.stringify(pat?.errors ?? [])}`);
    pat?.close();
    sam?.close();
    await sleep(500);
  } else {
    // No stand-in on this version: an armour stand cannot join, die as a player or respawn.
    // What is left to see without a player: the pack loads, the tick function runs, the counters turn.
    await mark('no_player');
    const a = await ask('scoreboard players get #b1110.rules.every b1110.msm_rules', /has|Can't|none/);
    await sleep(1000);
    const b = await ask('scoreboard players get #b1110.rules.every b1110.msm_rules', /has|Can't|none/);
    say(`counter readings a second apart: ${a.match(/has (\d+)/)?.[1]} then ${b.match(/has (\d+)/)?.[1]}`);
    await sleep(7000);
    await mark('end');
  }
  await ask('scoreboard objectives list', /objective/);
  const dump = await ask('data get storage b1110p:log events', /storage|Storage|Found no/);
  const events = parseEvents(dump);
  const bad = lines.filter((l) =>
    /Failed to load|Couldn't load tag|Couldn't parse|ERROR|Errors in registry|Unknown or incomplete command|Whilst parsing/.test(l),
  );
  say(`problem lines: ${bad.length}`);
  for (const l of bad) say(`  ${l}`);
  send('stop');
  const code = await new Promise<number | null>((r) => child.once('close', r));
  say(`exit ${code}`);
  writeFileSync(out, `${JSON.stringify({ server: `${kind} ${mc}`, joinProblem, notes, events }, null, 1)}\n`);
  writeFileSync(out.replace(/\.json$/, '.server.log'), `${lines.join('\n')}\n`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
