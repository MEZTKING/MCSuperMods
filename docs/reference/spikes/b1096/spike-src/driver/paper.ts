/**
 * B1096 throwaway: the Paper runs. Run 1 traces the 23 events with a stand-in player (and again
 * with cancelling), then PR2, PR4, PR7, PR9 to PR11, PR14; it sets storage and a boss bar and
 * stops. Run 2 starts the same world again (PR8, PR15), with a second spike plugin beside the
 * first (PR3), then PR13 and PR12 (16 stand-ins).
 *
 * node paper.ts <paper cache dir> <work dir> <spike jar> <spike b jar> <results dir> <java>
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { keep, type RawBot, type Run, sleep, start } from './lib.ts';

const [paperDir, workDir, jar, jarB, results, java] = process.argv.slice(2) as [string, string, string, string, string, string];
const quiet = (_: string) => {};
const PROPS = ['level-type=minecraft:flat', 'difficulty=peaceful', 'generate-structures=false', 'enable-command-block=true'];
const COW = '00000001-0000-0002-0000-000300000004';
const PIG = '00000005-0000-0006-0000-000700000008';
const FAR = '00000009-0000-000a-0000-000b0000000c';
const hex = (uuid: string) => uuid.replace(/-/g, '');

function readOrder(run: Run): void {
  for (const k of ['#F1', '#S1', '#S3', '#F2', '#F2stone']) run.send(`scoreboard players get ${k} b1096`);
}

async function events(run: Run, pat: RawBot, pass: string): Promise<void> {
  const c = run.commands;
  // In the cancelled pass each step cancels only its own event (so one cancel does not hide the next event).
  const CANCELS: Record<string, string> = {
    'block.break': 'block.break', 'block.place': 'block.place', 'block.interact': 'block.interact', 'item.use': 'item.use',
    'entity.interact': 'entity.interact', 'entity.hurt': 'entity.hurt', 'item.picked_up': 'item.picked_up', 'player.ate': 'player.ate',
    'item.crafted': 'item.crafted', 'player.mounted': 'player.mounted(EntityMountEvent)',
    'player.dismounted': 'player.dismounted(EntityDismountEvent)', 'world.explosion': 'world.explosion(ExplosionPrimeEvent)',
    'player.slept': 'player.slept(PlayerBedEnterEvent)',
  };
  const step = async (name: string, body: () => Promise<void> | void, wait = 6) => {
    const key = pass === 'cancelled' ? CANCELS[name] : undefined;
    if (key) run.send(`b1096 cancel ${key} on`);
    run.mark(`${pass} ${name}`);
    await body();
    await run.ticks(wait);
    if (key) run.send(`b1096 cancel ${key} off`);
  };
  run.send('gamemode creative Pat', 'tp Pat 0.5 -60 0.5 0 90');
  await run.ticks(5);
  await step('block.break', async () => {
    run.send('setblock 2 -61 0 minecraft:stone');
    await run.ticks(2);
    const s = pat.startBreaking([2, -61, 0]);
    await pat.waitForAck(s);
  });
  await step('block.place', async () => {
    run.send('setblock 1 -60 0 minecraft:air', 'item replace entity Pat hotbar.0 with minecraft:stone 8', 'gamemode survival Pat');
    await run.ticks(2);
    pat.select(0);
    const s = pat.useOn([1, -61, 0]);
    await pat.waitForAck(s);
  });
  await step('block.interact', async () => {
    run.send('setblock 3 -60 0 minecraft:lever[face=floor]', 'item replace entity Pat hotbar.1 with minecraft:air');
    await run.ticks(2);
    pat.select(1);
    const s = pat.useOn([3, -60, 0]);
    await pat.waitForAck(s);
  });
  await step('item.use', async () => {
    run.send('item replace entity Pat hotbar.2 with minecraft:snowball 4');
    await run.ticks(2);
    pat.select(2);
    pat.useItem();
  });
  await step('entity.interact', async () => {
    run.send(`kill ${COW}`, `summon minecraft:cow 2 -60 2 {UUID:[I;1,2,3,4],NoAI:1b}`, 'item replace entity Pat hotbar.3 with minecraft:bucket');
    await run.ticks(5);
    pat.select(3);
    const id = pat.entityId(hex(COW));
    if (id !== undefined) pat.interact(id);
    else run.mark('no cow entity id');
  });
  await step('entity.hurt', async () => {
    pat.select(4);
    const id = pat.entityId(hex(COW));
    if (id !== undefined) pat.attack(id);
  });
  await step('entity.death(mob)', () => run.send(`damage ${COW} 100 minecraft:player_attack by Pat`));
  await step('item.picked_up', () => run.send('execute at Pat run summon minecraft:item ~ ~ ~ {Item:{id:"minecraft:diamond",count:3},PickupDelay:0}'), 4);
  run.send('kill @e[type=minecraft:item]', 'kill @e[type=minecraft:snowball]');
  await step('player.ate', async () => {
    // Peaceful keeps the stand-in fed, so a golden apple (always edible) stands in for a meal.
    run.send('item replace entity Pat hotbar.5 with minecraft:golden_apple 3');
    await run.ticks(3);
    pat.select(5);
    pat.useItem();
  }, 45);
  await step('item.crafted', async () => {
    run.send('clear Pat minecraft:oak_planks', 'item replace entity Pat hotbar.6 with minecraft:oak_log 2');
    await run.ticks(3);
    pat.clickInventory(42); // hotbar 6 = slot 42: pick up the logs
    await run.ticks(2);
    pat.clickInventory(1); // the 2x2 grid's first slot
    await run.ticks(2);
    pat.clickInventory(0); // the result: one craft
    await run.ticks(2);
    pat.clickInventory(0, 1); // shift-click the result: the rest
    await run.ticks(2);
    pat.clickInventory(9); // put down what is carried
  }, 6);
  await step('player.mounted', async () => {
    run.send(`kill ${PIG}`, 'summon minecraft:pig 4 -60 4 {UUID:[I;5,6,7,8],NoAI:1b}');
    await run.ticks(3);
    run.send(`ride Pat mount ${PIG}`);
  });
  await step('player.dismounted', async () => {
    if (pass === 'cancelled') {
      // The mount was cancelled: get on with the mount's cancel off, then try to get off with the dismount's on.
      run.send(`ride Pat mount ${PIG}`);
      await run.ticks(3);
    }
    run.send('ride Pat dismount');
  });
  if (pass === 'cancelled') {
    run.send('ride Pat dismount');
    await run.ticks(3);
  }
  await step('world.explosion', () => run.send('summon minecraft:tnt 20 -60 0 {fuse:1}'), 10);
  await step('player.advancement', () => run.send('advancement revoke Pat only minecraft:story/root', 'advancement grant Pat only minecraft:story/root'));
  await step('player.changeDimension', async () => {
    run.send('execute in minecraft:the_nether run tp Pat 0 100 0');
    await run.ticks(20);
    run.send('execute in minecraft:overworld run tp Pat 0.5 -60 0.5 0 90');
  }, 20);
  await step('player.slept', async () => {
    run.send('time set 13000', 'fill 0 -60 3 0 -60 5 minecraft:air', 'item replace entity Pat hotbar.7 with minecraft:red_bed', 'tp Pat 0.5 -60 1.5 0 0');
    await run.ticks(5);
    pat.select(7);
    const s = pat.useOn([0, -61, 3]);
    await pat.waitForAck(s);
    await run.ticks(3);
    pat.select(8);
    const t = pat.useOn([0, -60, 3]);
    await pat.waitForAck(t);
  }, 130);
  await step('entity.death(player) and player.respawn', async () => {
    run.send('kill Pat');
    await run.ticks(5);
    pat.respawn();
  }, 10);
  await step('player.chat', async () => {
    pat.say(`hello ${pass}`);
  }, 10);
  run.mark(`${pass} done`);
  void c;
}

async function main(): Promise<void> {
  const all: string[] = [];
  const log = (l: string) => all.push(l);
  // ---------------- run 1
  let run = await start({ java, paperDir, workDir, plugins: [jar], extraProperties: PROPS, log });
  const pat = await run.join('Pat');
  run.send('op Pat', 'forceload add 0 0', 'scoreboard objectives add b1096 dummy');
  await run.ticks(10);
  await events(run, pat, 'plain');
  await events(run, pat, 'cancelled');
  run.mark('keepBlocks');
  run.send('b1096 cancel keepBlocks on', 'fill 19 -61 -1 21 -61 1 minecraft:stone', 'summon minecraft:tnt 20 -60 0 {fuse:1}');
  await run.ticks(10);
  run.send('b1096 cancel keepBlocks off', 'execute if block 20 -61 0 minecraft:stone run say keepBlocks kept the stone');
  await run.ticks(3);

  // PR2 chat
  for (const [mode, text] of [['decided', 'muted words'], ['sync', 'please stop'], ['sync', 'go on'], ['later', 'later stop']] as const) {
    run.mark(`chat ${mode}`);
    run.send(`b1096 chat ${mode}${mode === 'decided' ? ' Pat' : ''}`);
    await run.ticks(3);
    pat.say(text);
    await run.ticks(10);
  }
  run.send('b1096 chat none');
  const other = await run.join('Ann');
  run.mark('chat seen by Ann');
  run.send('b1096 chat sync');
  await run.ticks(3);
  pat.say('please stop now');
  pat.say('shown to Ann');
  await run.ticks(10);
  run.send('b1096 chat none');

  // PR4 order
  run.mark('order from a function as Pat');
  run.send('execute as Pat at @s run function b1096:order');
  await run.ticks(5);
  readOrder(run);
  await run.ticks(3);
  run.mark('order typed by Pat');
  run.send('scoreboard players set #seq b1096 0', 'setblock 0 100 0 minecraft:air');
  await run.ticks(2);
  pat.command('msm_signal_b1096spike order');
  await run.ticks(5);
  readOrder(run);
  await run.ticks(3);
  run.mark('order from the console');
  run.send('scoreboard players set #seq b1096 0');
  run.send('msm_signal_b1096spike order');
  await run.ticks(5);
  readOrder(run);
  await run.ticks(3);

  // PR9 command event
  const acts = 'give_item damage heal launch apply_effect run_function run_script open_dialog play_sound spawn_particle explode set_block_state';
  run.mark('cmd from player');
  run.send('gamemode survival Pat', 'tp Pat 0.5 -60 0.5');
  await run.ticks(3);
  pat.command(`b1096cmd_b1096spike ${acts}`);
  await run.ticks(10);
  run.mark('cmd from console');
  run.send(`b1096cmd_b1096spike ${acts}`);
  await run.ticks(10);
  run.mark('cmd from command block');
  run.send(`setblock 6 -60 6 minecraft:command_block{Command:"b1096cmd_b1096spike ${acts}",auto:1b}`);
  await run.ticks(10);
  run.mark('cmd as Pat from console (execute as)');
  run.send(`execute as Pat at @s run b1096cmd_b1096spike ${acts}`);
  await run.ticks(10);

  // PR10 text
  run.mark('text');
  pat.raw.length = 0;
  pat.command('msm_signal_b1096spike text');
  await run.ticks(5);
  run.send(`b1096 text Pat {"text":"api ","color":"red","extra":[{"translate":"block.minecraft.dirt"},{"score":{"name":"Pat","objective":"none"}},{"selector":"@p"}]}`);
  await run.ticks(5);
  writeFileSync(join(results, 'paper-text-raw.txt'), `${pat.raw.join('\n')}\n`);

  // PR11 senders
  run.mark('senders');
  pat.raw.length = 0;
  run.send('b1096 senders Pat');
  await run.ticks(5);
  writeFileSync(join(results, 'paper-senders-raw.txt'), `${pat.raw.join('\n')}\n`);

  // PR7 members
  run.send('gamemode survival Pat', 'item replace entity Pat hotbar.0 with minecraft:bread 5', 'item replace entity Pat hotbar.1 with minecraft:bread 2');
  await run.ticks(3);
  for (const m of ['take Pat 6', 'take Pat 9', 'food Pat', 'stat Pat', 'break Pat 3 drops', 'break Pat 8 nodrops', 'break Pat 13 effect', 'breakset Pat 5', 'explode Pat fire noblocks', 'explode Pat nofire blocks', 'tp Pat 0.5 -60 0.5 0 90', 'raycast Pat', 'particle Pat', 'dialog Pat b1096:hello', 'dialog Pat minecraft:server_links', 'weather Pat']) {
    if (m.startsWith('tp ')) {
      run.send(m);
      await run.ticks(2);
      continue;
    }
    run.mark(`member ${m}`);
    run.send(`b1096 member ${m.split(' ')[0]} ${m.split(' ').slice(1).join(' ')}`);
    await run.ticks(3);
  }
  // Script sandbox and timeout (PR3)
  for (const s of ['1+2', 'typeof java', 'typeof Packages', 'Packages.java.lang.System', 'java.lang.System.exit(0)', 'var i=0; while(true){i++}', 'new Error("x").stack']) {
    run.mark(`script ${s}`);
    run.send(`b1096 script ${s}`);
    await run.ticks(s.includes('while') ? 60 : 2);
  }

  // PR14 waits
  run.mark('wait on a player who quits');
  run.send('execute as Ann run function b1096:wait');
  await run.ticks(3);
  other.close();
  await run.ticks(70);
  await run.join('Ann');
  run.mark('mob wait with its chunk unloaded');
  run.send('forceload add 400 400', `summon minecraft:pig 400 -60 400 {UUID:[I;9,10,11,12],NoAI:1b,PersistenceRequired:1b}`);
  await run.ticks(5);
  run.send(`b1096 member mobwait Pat ${FAR}`, 'b1096 unloadchunk 400 400');
  await run.ticks(50);
  run.mark('mob wait, mob killed');
  run.send(`summon minecraft:pig 3 -60 -3 {UUID:[I;13,14,15,16],NoAI:1b}`);
  await run.ticks(3);
  run.send('b1096 member mobwait Pat 0000000d-0000-000e-0000-000f00000010', 'kill 0000000d-0000-000e-0000-000f00000010');
  await run.ticks(50);

  // PR8 and PR15 set before the restart
  run.mark('storage and bar');
  run.send(`summon minecraft:cow 8 -60 8 {UUID:[I;1,2,3,5],NoAI:1b,PersistenceRequired:1b}`);
  await run.ticks(3);
  run.send('b1096 pdc set player Pat 7', 'b1096 pdc set world - 9', 'b1096 pdc set entity 00000001-0000-0002-0000-000300000005 3', 'b1096 pdc big player Pat 60', 'b1096 pdc bigbytes world - 1024', 'b1096 bossbar make round', 'b1096 listeners', 'b1096 script msm.storage.set("clicks", "5")');
  await run.ticks(5);
  run.mark('stop 1');
  const code1 = await run.stop();
  all.push(`[driver] run 1 exit ${code1}`);
  writeFileSync(join(results, 'paper-run1.log'), `${keep(all).join('\n')}\n`);
  writeFileSync(`${workDir}-full-run1.log`, `${all.join('\n')}\n`);
  all.length = 0;

  // ---------------- run 2: the same world, both plugins
  const { copyFileSync } = await import('node:fs');
  copyFileSync(jarB, join(workDir, 'plugins', 'b1096spikeb.jar'));
  run = await start({ java, paperDir, workDir, plugins: [jar], extraProperties: PROPS, fresh: false, log });
  run.send('b1096 pdc get world -', 'b1096 pdc getbigbytes world -', 'b1096 bossbar get round', 'b1096 script msm.storage.get("clicks")');
  const pat2 = await run.join('Pat');
  await run.ticks(5);
  run.send('b1096 pdc get player Pat', 'b1096 pdc getbig player Pat', 'forceload add 8 8', 'b1096 pdc get entity 00000001-0000-0002-0000-000300000005', 'b1096 bossbar get round');
  await run.ticks(10);
  all.push(`[driver] Pat boss bar packets after join: ${pat2.bossPackets}`);
  run.send('b1096_b1096spikeb script 40+2', 'b1096_b1096spikeb listeners');
  await run.ticks(3);

  // PR13 reload
  run.mark('before reload');
  run.send('b1096 listeners');
  await run.ticks(3);
  run.send('minecraft:reload');
  await run.waitLine(/reload|Reload/, run.server.lines.length, 30);
  await run.ticks(40);
  run.mark('after minecraft:reload');
  run.send('b1096 listeners', 'execute as Pat at @s run function b1096:order', 'function b1096:hello');
  await run.ticks(5);
  readOrder(run);
  await run.ticks(3);
  run.mark('bukkit reload');
  run.send('reload confirm', 'bukkit:reload confirm');
  await run.ticks(60);
  run.send('b1096 listeners', 'msm_signal_b1096spike after_bukkit_reload');
  await run.ticks(5);

  // PR12 cost with 16 stand-ins
  run.mark('cost');
  const crowd: RawBot[] = [];
  for (let i = 0; i < 15; i++) crowd.push(await run.join(`Std${i}`));
  await run.ticks(40);
  run.send('tick query');
  await run.ticks(5);
  run.send('b1096 cost on');
  await run.ticks(400);
  run.send('b1096 costreport', 'tick query', 'b1096 cost off');
  await run.ticks(5);
  run.mark('stop 2');
  const code2 = await run.stop();
  all.push(`[driver] run 2 exit ${code2}`);
  writeFileSync(join(results, 'paper-run2.log'), `${keep(all).join('\n')}\n`);
  writeFileSync(`${workDir}-full-run2.log`, `${all.join('\n')}\n`);
  await sleep(100);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
