/**
 * B1139 spike, throwaway: makes the Java world the spike converts. Starts the vanilla dedicated
 * server once in a scratch folder, sends the commands below on its console and stops it.
 *
 *   node make-java-world.ts <java> <server.jar> <scratch folder> [commands file]
 *
 * Nothing here is product code. The server jar is downloaded by hand from Mojang's version
 * metadata into the scratch folder and deleted with it.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [java, serverJar, folder, commandsFile] = process.argv.slice(2);
if (!java || !serverJar || !folder) {
  console.error('usage: node make-java-world.ts <java> <server.jar> <folder> [commands file]');
  process.exit(2);
}

/** The world's content: every line is one console command. */
export const DEFAULT_COMMANDS: string[] = [
  'gamerule random_tick_speed 0',
  'gamerule spawn_mobs false',
  'gamerule advance_time false',
  'gamerule advance_weather false',
  'setworldspawn 8 101 8',
  'forceload add -32 -32 47 47',
  // A platform and the marker blocks the decoder is checked against (x, y, z are all different).
  'fill 0 99 0 31 99 31 minecraft:smooth_stone',
  'fill 0 100 0 31 110 31 minecraft:air',
  'setblock 1 100 2 minecraft:gold_block',
  'setblock 2 100 1 minecraft:iron_block',
  'setblock 3 101 5 minecraft:emerald_block',
  'setblock 5 103 3 minecraft:lapis_block',
  'setblock 15 100 0 minecraft:redstone_block',
  'setblock 0 100 15 minecraft:coal_block',
  'setblock 16 100 16 minecraft:copper_block',
  'setblock 4 -60 4 minecraft:diamond_block',
  'setblock 4 310 4 minecraft:netherite_block',
  // States and a second layer.
  'setblock 7 100 7 minecraft:oak_stairs[facing=east,half=top,waterlogged=true]',
  'setblock 8 100 7 minecraft:oak_stairs[facing=north,half=bottom,waterlogged=false]',
  'setblock 9 100 7 minecraft:oak_slab[type=double]',
  'setblock 10 100 7 minecraft:redstone_wire[power=0]',
  'setblock 11 100 7 minecraft:lever[face=floor,facing=north,powered=false]',
  'setblock 12 100 7 minecraft:sea_pickle[pickles=3,waterlogged=true]',
  // Block entities.
  'setblock 2 100 10 minecraft:chest[facing=south]{Items:[{Slot:0b,id:"minecraft:diamond",count:3},{Slot:13b,id:"minecraft:oak_planks",count:64}]}',
  'setblock 4 100 10 minecraft:barrel[facing=up]{Items:[{Slot:1b,id:"minecraft:bread",count:5}]}',
  'setblock 6 100 10 minecraft:red_shulker_box{Items:[{Slot:0b,id:"minecraft:iron_ingot",count:9}]}',
  'setblock 8 100 10 minecraft:oak_sign[rotation=8]{front_text:{messages:["Front one","B1139","",""]},back_text:{messages:["Back one","","",""]}}',
  'setblock 10 100 10 minecraft:red_banner[rotation=0]{patterns:[{pattern:"minecraft:stripe_top",color:"white"}]}',
  'setblock 12 100 10 minecraft:lectern[facing=north,has_book=true]{Book:{id:"minecraft:written_book",count:1,components:{"minecraft:written_book_content":{title:"Spike",author:"B1139",pages:["Page one"]}}}}',
  'setblock 14 100 10 minecraft:spawner{SpawnData:{entity:{id:"minecraft:zombie"}}}',
  'setblock 16 100 10 minecraft:command_block[facing=up]{Command:"say spike"}',
  'setblock 18 100 10 minecraft:beehive[facing=south,honey_level=0]',
  'setblock 20 100 10 minecraft:decorated_pot',
  'setblock 22 100 10 minecraft:furnace[facing=south,lit=false]',
  // Entities.
  'summon minecraft:cow 4.5 100 20.5 {NoAI:1b,PersistenceRequired:1b}',
  'summon minecraft:villager 6.5 100 20.5 {NoAI:1b,PersistenceRequired:1b}',
  'summon minecraft:armor_stand 8.5 100 20.5 {NoGravity:1b}',
  'setblock 10 100 21 minecraft:stone',
  'setblock 10 101 21 minecraft:stone',
  'summon minecraft:item_frame 10 100 20 {Facing:2b,Item:{id:"minecraft:compass",count:1}}',
  'setblock 14 100 21 minecraft:stone',
  'setblock 14 101 21 minecraft:stone',
  'setblock 15 100 21 minecraft:stone',
  'setblock 15 101 21 minecraft:stone',
  'summon minecraft:painting 14 100 20 {facing:2b,variant:"minecraft:kebab"}',
  'summon minecraft:chest_minecart 20.5 100 20.5 {NoGravity:1b}',
  // A lit Nether portal, for the `portals` record.
  'fill 20 100 26 23 104 26 minecraft:obsidian',
  'fill 21 101 26 22 103 26 minecraft:nether_portal[axis=x]',
  // Biomes in three dimensions.
  'fillbiome 0 96 0 15 127 15 minecraft:cherry_grove',
  'fillbiome 0 -64 0 15 -33 15 minecraft:deep_dark',
  'fillbiome 16 64 16 31 79 31 minecraft:desert',
  // The other dimensions.
  'execute in minecraft:the_nether run forceload add 0 0 31 31',
  'execute in minecraft:the_nether run setblock 3 64 5 minecraft:gold_block',
  'execute in minecraft:the_nether run setblock 4 64 5 minecraft:chest{Items:[{Slot:0b,id:"minecraft:gold_ingot",count:1}]}',
  'execute in minecraft:the_end run forceload add 0 0 31 31',
  'execute in minecraft:the_end run setblock 3 70 5 minecraft:gold_block',
  'execute in minecraft:the_end run summon minecraft:armor_stand 5.5 71 5.5 {NoGravity:1b}',
];

mkdirSync(folder, { recursive: true });
writeFileSync(join(folder, 'eula.txt'), 'eula=true\n');
writeFileSync(
  join(folder, 'server.properties'),
  [
    'level-name=world',
    `level-seed=${process.env.B1139_SEED ?? '1139'}`,
    `level-type=${process.env.B1139_LEVEL_TYPE ?? 'minecraft\\:normal'}`,
    'online-mode=false',
    'server-port=25739',
    'view-distance=4',
    'simulation-distance=4',
    'max-players=1',
    'motd=B1139 spike',
    'enable-rcon=false',
    '',
  ].join('\n'),
);

const commands = commandsFile
  ? readFileSync(commandsFile, 'utf8').split('\n').filter((line) => line.trim() !== '')
  : DEFAULT_COMMANDS;

const server = spawn(java, ['-Xmx2g', '-jar', serverJar, '--nogui'], {
  cwd: folder,
  stdio: ['pipe', 'pipe', 'inherit'],
});
let log = '';
let sent = false;
const problems: string[] = [];
server.stdout.on('data', (chunk: Buffer) => {
  const text = chunk.toString('utf8');
  log += text;
  for (const line of text.split('\n')) {
    if (/Unknown|Incorrect|Expected|Could not|not loaded|Invalid|Failed|Unable/.test(line)) {
      problems.push(line.trim());
    }
  }
  if (!sent && /Done \(/.test(log)) {
    sent = true;
    void send();
  }
});
async function send(): Promise<void> {
  const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
  let n = 0;
  for (const command of commands) {
    server.stdin.write(`${command}\n`);
    n += 1;
    // Forceloads need a moment before blocks can be set in them.
    if (/forceload/.test(command)) await pause(8000);
    else if (n % 200 === 0) await pause(250);
  }
  await pause(3000);
  server.stdin.write('save-all flush\n');
  await pause(6000);
  server.stdin.write('stop\n');
}
server.on('exit', (code) => {
  writeFileSync(join(folder, 'spike-server.log'), log);
  console.log(JSON.stringify({ exit: code, commands: commands.length, problems }, null, 2));
});
