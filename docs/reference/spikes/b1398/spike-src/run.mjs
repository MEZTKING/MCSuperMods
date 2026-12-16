// B1398: runs a vanilla 1.21.11 server with one data pack of filled forms and two stand-in
// players (mineflayer bots) acting through the game's own protocol; writes every console line.
// usage: node run.mjs <server run dir> <ns> <result.json>
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(process.env.B1398_BOT ?? './package.json');
const mineflayer = require('mineflayer');
const [dir, ns, outPath] = process.argv.slice(2);
const JAVA = process.env.JAVA ?? 'java';
const log = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(JAVA, ['-Xmx1200m', '-jar', 'server.jar', 'nogui'], { cwd: dir });
let buf = '';
const waiters = [];
const onLine = (line) => { log.push(line); for (const w of [...waiters]) if (w.re.test(line)) { waiters.splice(waiters.indexOf(w), 1); w.res(line); } };
srv.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i)); buf = buf.slice(i + 1); } });
srv.stderr.on('data', (d) => log.push(`ERR ${d}`));
const waitFor = (re, ms = 120000) => new Promise((res, rej) => { waiters.push({ re, res }); setTimeout(() => rej(new Error(`timeout ${re}`)), ms); });
const cmd = (c) => { log.push(`> ${c}`); srv.stdin.write(`${c}\n`); };
const mark = async (name) => { cmd(`say MARK ${name}`); await waitFor(new RegExp(`MARK ${name}`)); };
const uuidInts = (u) => { const h = u.replace(/-/g, ''); return [0, 8, 16, 24].map((i) => parseInt(h.slice(i, i + 8), 16) | 0); };
const results = { ns, packets: [] };
try {
  await waitFor(/Done \(/);
  cmd('datapack list'); await waitFor(/data pack/);
  const bot = (username) => new Promise((res, rej) => { const b = mineflayer.createBot({ host: '127.0.0.1', port: 25898, username, version: '1.21.11', auth: 'offline' }); b.once('spawn', () => res(b)); b.once('error', rej); b.once('kicked', (r) => rej(new Error(`kicked ${r}`))); });
  const ann = await bot('Ann'); await sleep(1000); const ben = await bot('Ben'); await sleep(1500);
  for (const b of [ann, ben]) b._client.on('packet', (data, meta) => { if (/dialog/.test(meta.name)) results.packets.push({ to: b.username, name: meta.name, data }); });
  cmd('op Ann'); cmd('op Ben'); cmd('gamerule doImmediateRespawn true'); cmd('time set noon'); cmd('kill @e[type=!player]');
  cmd('tp Ann 0.5 -60 0.5'); cmd('tp Ben 0.5 -60 4.5'); await sleep(1500);
  const near = (b, type, extra = () => true) => b.nearestEntity((e) => e.name === type && extra(e));
  const hit = async (b, e) => { await b.lookAt(e.position.offset(0, (e.height ?? 1) / 2, 0), true); b.attack(e); await sleep(600); };

  await mark('A_knife');
  cmd('summon minecraft:zombie 2.5 -60 0.5 {NoAI:1b,Health:1f,PersistenceRequired:1b}'); await sleep(800);
  await hit(ann, near(ann, 'zombie')); await sleep(1200);

  await mark('B_arrow');
  const [a, b2, c, d] = uuidInts(ann.player.uuid);
  cmd('summon minecraft:zombie 8.5 -60 0.5 {NoAI:1b,Health:1f,PersistenceRequired:1b}'); await sleep(500);
  cmd(`summon minecraft:arrow 8.5 -57 0.5 {Motion:[0.0,-2.0,0.0],damage:4.0d,Owner:[I;${a},${b2},${c},${d}]}`); await sleep(2000);

  await mark('C_kill_player');
  cmd('attribute Ben minecraft:max_health base set 1'); cmd('effect clear Ben'); await sleep(500);
  cmd('tp Ben 0.5 -60 2.0'); await sleep(800);
  await hit(ann, ben.entity); await sleep(2000);
  cmd('attribute Ben minecraft:max_health base set 20'); await sleep(500);

  await mark('D_hurt_no_team');
  cmd('tp Ben 0.5 -60 2.0'); cmd('effect give Ann minecraft:resistance 600 1 true'); await sleep(800);
  await hit(ben, ann.entity); await sleep(800);
  await mark('D_hurt_team');
  cmd(`team add ${ns}.seek`); cmd(`team join ${ns}.seek Ben`); await sleep(700);
  await hit(ben, ann.entity); await sleep(800);
  await mark('D_arrow_team');
  const [e1, e2, e3, e4] = uuidInts(ben.player.uuid);
  cmd('tp Ann 0.5 -60 -6.5'); await sleep(800);
  cmd(`summon minecraft:arrow 0.5 -57 -6.5 {Motion:[0.0,-2.0,0.0],damage:2.0d,Owner:[I;${e1},${e2},${e3},${e4}]}`); await sleep(2000);
  cmd(`team leave Ben`); cmd('tp Ann 0.5 -60 0.5');

  await mark('E_milk_plain');
  cmd('clear Ann'); cmd('give Ann minecraft:milk_bucket'); await sleep(800);
  ann.setQuickBarSlot(0); await sleep(300); try { await ann.consume(); } catch (err) { log.push(`bot ${err}`); } await sleep(800);
  await mark('E_milk_heart');
  cmd('clear Ann'); cmd('give Ann minecraft:milk_bucket[minecraft:custom_data={msm_heart:1b}]'); await sleep(800);
  ann.setQuickBarSlot(0); await sleep(300); try { await ann.consume(); } catch (err) { log.push(`bot ${err}`); } await sleep(800);

  await mark('F_guard_without');
  cmd(`advancement revoke Ann only ${ns}:story/root`);
  cmd(`execute as Ann if predicate ${ns}:guard run say B1398 GUARD yes`); cmd(`execute as Ann unless predicate ${ns}:guard run say B1398 GUARD no`); await sleep(500);
  await mark('G_talk_without');
  cmd('summon minecraft:interaction 0.5 -60 2.5 {Tags:["msm.anna"],width:1.0f,height:2.0f,response:1b}'); await sleep(800);
  const inter = near(ann, 'interaction'); results.interactionSeen = !!inter;
  if (inter) { await ann.lookAt(inter.position.offset(0, 1, 0), true); ann.activateEntity(inter); await sleep(1000); }
  await mark('F_guard_with');
  cmd(`advancement grant Ann only ${ns}:story/root`);
  cmd(`execute as Ann if predicate ${ns}:guard run say B1398 GUARD yes`); cmd(`execute as Ann unless predicate ${ns}:guard run say B1398 GUARD no`); await sleep(500);
  await mark('G_talk_with');
  if (inter) { await ann.lookAt(inter.position.offset(0, 1, 0), true); ann.activateEntity(inter); await sleep(1000); }
  await mark('G_talk_untagged');
  cmd('kill @e[type=minecraft:interaction]'); cmd('summon minecraft:interaction 0.5 -60 2.5 {Tags:["msm.bob"],width:1.0f,height:2.0f,response:1b}'); await sleep(800);
  const inter2 = near(ann, 'interaction'); if (inter2) { await ann.lookAt(inter2.position.offset(0, 1, 0), true); ann.activateEntity(inter2); await sleep(1000); }
  cmd('kill @e[type=minecraft:interaction]');

  await mark('H_box_with');
  cmd('tp Ann 21.5 -60 21.5'); await sleep(2500);
  await mark('H_box_without');
  cmd('tp Ann 0.5 -60 0.5'); cmd(`advancement revoke Ann only ${ns}:story/root`); await sleep(500);
  cmd('tp Ann 21.5 -60 21.5'); await sleep(2500);
  await mark('H_outside_with');
  cmd('tp Ann 0.5 -60 0.5'); cmd(`advancement grant Ann only ${ns}:story/root`); await sleep(2500);

  await mark('I_head');
  cmd('clear Ann'); cmd(`execute as Ann run loot give Ann loot ${ns}:head`); await sleep(500);
  cmd('data get entity Ann Inventory'); await sleep(800);
  cmd('clear Ben'); cmd(`execute as Ben run loot give Ben loot ${ns}:head`); await sleep(500);
  cmd('data get entity Ben Inventory'); await sleep(800);

  await mark('J_dialogs');
  cmd(`dialog show Ann ${ns}:menu`); await sleep(800); cmd(`dialog show Ann ${ns}:vote`); await sleep(1200);

  await mark('Z_end');
  ann.quit(); ben.quit(); await sleep(1000);
} catch (err) { log.push(`RUN ERROR ${err.stack}`); }
cmd('stop');
await new Promise((r) => srv.on('exit', r));
results.log = log;
writeFileSync(outPath, JSON.stringify(results, null, 2));
console.log('done', outPath);
