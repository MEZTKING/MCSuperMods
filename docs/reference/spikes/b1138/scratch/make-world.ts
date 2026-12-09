// Throwaway (B1138): the exhibit world. A normal world from a fixed seed on the target's vanilla
// dedicated server, then, by console commands and a real (offline) player:
//   - a stone platform at y 200 over chunks 0..3, 0..7 with one of each block entity kind MSM's
//     report must count, each with data (items, text, patterns, a book, a command, a mob);
//   - one of every entity type the game will summon, NoAI, on the platform's far half;
//   - paintings, item frames (one with the map) and an armour stand on a wall;
//   - a player with a full inventory, armour, an off hand, an ender chest, a spawn point, xp, and a
//     map the game itself made when the player used an empty map;
//   - a chest and a sign in the Nether and in the End;
//   - on 26.4, a strip of the blocks 26.3 does not have.
// Writes <out>/truth.json: every command, its answer, and what `data get` read back.
//
//   node --import ./register.mjs make-world.ts <26.3|26.4> <server dir> <reports dir> <protocol> <26.3 reports dir>
import { readFileSync, writeFileSync } from 'node:fs';
import { DONE, prepare, sleep, start, stop, type Server } from './server.ts';
import { joinServer } from './bot.ts';

const [version, dir, reports, protocol, baseReports] = process.argv.slice(2) as [string, string, string, string, string];
const SEED = '1138';
const registries = JSON.parse(readFileSync(`${reports}/registries.json`, 'utf8'));
const blocks = JSON.parse(readFileSync(`${reports}/blocks.json`, 'utf8')) as Record<string, unknown>;
const has = (block: string) => `minecraft:${block}` in blocks;

const port = await prepare(dir, version, { 'level-seed': SEED, difficulty: 'easy', 'level-name': 'world' });
const s: Server = start(dir, port);
if (!(await s.waitFor(DONE, 0, 300))) throw new Error('server did not start');
await sleep(1000);

interface Step { command: string; answers: string[]; ok: boolean }
const steps: Step[] = [];
let counter = 0;
const FAIL = /Unknown or incomplete|Incorrect argument|Expected |Invalid |Unknown |Can't |Could not|No entity was found|not loaded|Failed|failed|<--\[HERE\]|is not a|That position is not loaded|Unable to|cannot|Malformed|Missing/;
async function run(command: string): Promise<Step> {
  const mark = `~${++counter}~`;
  const from = s.lines.length;
  s.send(command);
  s.send(`say ${mark}`);
  await s.waitFor(new RegExp(`\\[Server\\] ${mark}`), from, 60);
  const answers = s.lines
    .slice(from)
    .filter((l) => /System chat: /.test(l) || /\/(WARN|ERROR)\]/.test(l))
    .map((l) => l.replace(/^.*?(System chat: |\/WARN\]: |\/ERROR\]: )/, ''));
  const step = { command, answers, ok: answers.length > 0 && !answers.some((a) => FAIL.test(a)) };
  steps.push(step);
  if (!step.ok) console.log('FAILED', command.slice(0, 160), '=>', answers.join(' | ').slice(0, 300));
  return step;
}

// --- the platform ---------------------------------------------------------------------------
await run('forceload add 0 0 63 127');
await sleep(4000);
await run('fill 0 200 0 63 200 63 minecraft:stone');
await run('fill 0 200 64 63 200 127 minecraft:smooth_stone');
await run('time set noon');

// --- block entities -------------------------------------------------------------------------
const Y = 201;
let cell = 0;
const place = (): [number, number, number] => {
  const p: [number, number, number] = [2 + 3 * (cell % 20), Y, 2 + 3 * Math.floor(cell / 20)];
  cell++;
  return p;
};
const readBack: Record<string, string> = {};
async function block(label: string, state: string, nbt = '', items: string[] = [], merge = ''): Promise<void> {
  const name = state.replace(/\[.*$/, '');
  if (!has(name)) {
    steps.push({ command: `# ${label}: no block ${name} on ${version}`, answers: [], ok: true });
    return;
  }
  const [x, y, z] = place();
  await run(`setblock ${x} ${y} ${z} minecraft:${state}${nbt}`);
  for (let i = 0; i < items.length; i++) if (items[i]) await run(`item replace block ${x} ${y} ${z} container.${i} with ${items[i]}`);
  if (merge) await run(`data merge block ${x} ${y} ${z} ${merge}`);
  const got = await run(`data get block ${x} ${y} ${z}`);
  readBack[`${label} @ ${x} ${y} ${z}`] = got.answers.join(' ');
}

const BOOK = 'minecraft:written_book[written_book_content={title:"Spike Book",author:"Spike",pages:["Page one","Page two"]}]';
const ITEMS: string[] = [
  'minecraft:stone 64',
  'minecraft:diamond_sword[enchantments={"minecraft:sharpness":5,"minecraft:unbreaking":3},damage=10,custom_name="Spike Sword"]',
  'minecraft:potion[potion_contents={potion:"minecraft:strong_healing"}]',
  BOOK,
  'minecraft:filled_map[map_id=0]',
  'minecraft:red_shulker_box[container=[{slot:0,item:{id:"minecraft:emerald",count:5}},{slot:1,item:{id:"minecraft:diamond_pickaxe",count:1}}]]',
  'minecraft:enchanted_book[stored_enchantments={"minecraft:mending":1}]',
  'minecraft:firework_rocket[fireworks={flight_duration:2,explosions:[{shape:"star",colors:[I;16711680]}]}] 8',
  'minecraft:player_head',
  'minecraft:bundle[bundle_contents=[{id:"minecraft:stick",count:3},{id:"minecraft:string",count:2}]]',
  'minecraft:goat_horn[instrument="minecraft:ponder_goat_horn"]',
  'minecraft:suspicious_stew[suspicious_stew_effects=[{id:"minecraft:night_vision",duration:100}]]',
  'minecraft:tipped_arrow[potion_contents={potion:"minecraft:poison"}] 16',
  'minecraft:leather_chestplate[dyed_color=16711680]',
  'minecraft:netherite_chestplate[trim={material:"minecraft:gold",pattern:"minecraft:coast"}]',
  'minecraft:white_banner[banner_patterns=[{pattern:"minecraft:creeper",color:"red"}]]',
  'minecraft:shield[base_color="blue"]',
  'minecraft:crossbow[charged_projectiles=[{id:"minecraft:arrow",count:1}]]',
  'minecraft:axolotl_bucket',
  'minecraft:cow_spawn_egg',
  'minecraft:music_disc_cat',
  'minecraft:totem_of_undying',
  'minecraft:elytra[damage=100]',
  'minecraft:compass[lodestone_tracker={target:{pos:[I;0,201,0],dimension:"minecraft:overworld"}}]',
  'minecraft:writable_book[writable_book_content={pages:["draft"]}]',
  'minecraft:diamond[lore=["line one"],custom_data={spike:1b}] 3',
  'minecraft:golden_apple 7',
];

await block('chest, 27 kinds of item', 'chest[facing=south]', '', ITEMS);
// A double chest: two halves, one stack each.
{
  const [x, y, z] = place();
  cell++;
  await run(`setblock ${x} ${y} ${z} minecraft:chest[facing=south,type=right]`);
  await run(`setblock ${x + 1} ${y} ${z} minecraft:chest[facing=south,type=left]`);
  await run(`item replace block ${x} ${y} ${z} container.0 with minecraft:iron_ingot 10`);
  await run(`item replace block ${x + 1} ${y} ${z} container.26 with minecraft:gold_ingot 20`);
  readBack[`double chest @ ${x} ${y} ${z}`] = (await run(`data get block ${x} ${y} ${z}`)).answers.join(' ') + (await run(`data get block ${x + 1} ${y} ${z}`)).answers.join(' ');
}
await block('trapped chest', 'trapped_chest[facing=south]', '', ['minecraft:redstone 5']);
await block('chest with a loot table', 'chest[facing=south]', '{LootTable:"minecraft:chests/simple_dungeon",LootTableSeed:1138L}');
await block('named chest', 'chest[facing=south]', '{CustomName:"Spike Chest",lock:{}}', ['minecraft:apple 3']);
await block('barrel', 'barrel[facing=up]', '', ['minecraft:cod 9', 'minecraft:salmon 4']);
await block('shulker box', 'shulker_box[facing=up]', '', ['minecraft:lapis_lazuli 12']);
await block('red shulker box', 'red_shulker_box[facing=up]', '', ['minecraft:redstone_block 2', BOOK]);
await block('sign, both sides', 'oak_sign[rotation=4]', '{front_text:{messages:["Front 1","Front 2","",""],color:"red",has_glowing_text:1b},back_text:{messages:["Back 1","","","Back 4"],color:"blue"},is_waxed:1b}');
await block('wall sign', 'birch_wall_sign[facing=south]', '{front_text:{messages:["Wall","sign","",""]}}');
await block('hanging sign', 'oak_hanging_sign[rotation=0]', '{front_text:{messages:["Hanging","","",""]},back_text:{messages:["Behind","","",""]}}');
await block('banner with patterns', 'red_banner[rotation=8]', '{patterns:[{pattern:"minecraft:creeper",color:"black"},{pattern:"minecraft:stripe_top",color:"white"},{pattern:"minecraft:border",color:"yellow"}]}');
await block('named banner', 'blue_banner[rotation=0]', '{CustomName:"Spike Banner",patterns:[{pattern:"minecraft:cross",color:"white"}]}');
await block('wall banner', 'white_wall_banner[facing=south]', '{patterns:[{pattern:"minecraft:skull",color:"black"}]}');
await block('lectern with a book', 'lectern[facing=south,has_book=true]', '{Book:{id:"minecraft:written_book",count:1,components:{"minecraft:written_book_content":{title:"Spike Book",author:"Spike",pages:["Page one","Page two","Page three"]}}},Page:1}');
await block('command block', 'command_block[facing=up]', '{Command:"say hello from a command block",auto:0b,CustomName:"Spike Command"}');
await block('chain command block', 'chain_command_block[facing=up,conditional=true]', '{Command:"give @p minecraft:diamond 1",auto:1b}');
await block('repeating command block', 'repeating_command_block[facing=up]', '{Command:"execute as @a at @s run particle minecraft:flame ~ ~ ~",auto:0b}');
await block('spawner', 'spawner', '{SpawnData:{entity:{id:"minecraft:zombie"}},Delay:20000s,MinSpawnDelay:200s,MaxSpawnDelay:800s,SpawnCount:4s,MaxNearbyEntities:6s,RequiredPlayerRange:1s,SpawnRange:4s}');
await block('spawner (skeleton)', 'spawner', '{SpawnData:{entity:{id:"minecraft:skeleton"}},Delay:20000s,RequiredPlayerRange:1s}');
await block('trial spawner', 'trial_spawner');
await block('vault', 'vault');
await block('bee nest with bees', 'bee_nest[facing=south,honey_level=5]', '{bees:[{entity_data:{id:"minecraft:bee"},min_ticks_in_hive:1000000,ticks_in_hive:0},{entity_data:{id:"minecraft:bee"},min_ticks_in_hive:1000000,ticks_in_hive:0}]}');
await block('beehive', 'beehive[facing=south,honey_level=2]');
await block('decorated pot', 'decorated_pot[facing=north]', '', ['minecraft:emerald 3'], true ? '{sherds:{back:"minecraft:angler_pottery_sherd",left:"minecraft:arms_up_pottery_sherd",right:"minecraft:brick",front:"minecraft:skull_pottery_sherd"}}' : '');
await block('furnace', 'furnace[facing=south]', '', ['minecraft:raw_iron 8', 'minecraft:coal 4', 'minecraft:iron_ingot 2'], '{lit_time_remaining:400s,cooking_time_spent:50s}');
await block('blast furnace', 'blast_furnace[facing=south]', '', ['minecraft:raw_gold 3']);
await block('smoker', 'smoker[facing=south]', '', ['minecraft:beef 3']);
await block('brewing stand', 'brewing_stand', '', ['minecraft:potion[potion_contents={potion:"minecraft:water"}]', 'minecraft:potion[potion_contents={potion:"minecraft:awkward"}]', '', 'minecraft:nether_wart 3', 'minecraft:blaze_powder 2']);
await block('hopper', 'hopper[facing=down]', '', ['minecraft:wheat 5']);
await block('dispenser', 'dispenser[facing=up]', '', ['minecraft:arrow 32']);
await block('dropper', 'dropper[facing=up]', '', ['minecraft:cobblestone 3']);
await block('crafter', 'crafter', '', ['minecraft:oak_planks 4']);
await block('jukebox with a disc', 'jukebox', '', ['minecraft:music_disc_cat']);
await block('campfire with food', 'campfire[lit=false]', '{Items:[{Slot:0b,id:"minecraft:beef",count:1},{Slot:1b,id:"minecraft:porkchop",count:1}]}');
await block('chiseled bookshelf', 'chiseled_bookshelf[facing=south]', '', ['minecraft:book', BOOK, 'minecraft:enchanted_book[stored_enchantments={"minecraft:mending":1}]']);
await block('suspicious sand', 'suspicious_sand', '{item:{id:"minecraft:emerald",count:1}}');
await block('player head', 'player_head[rotation=4]', '{custom_name:"Spike Head"}');
await block('skeleton skull', 'skeleton_skull[rotation=8]');
await block('dragon wall head', 'dragon_wall_head[facing=south]');
await block('bed (foot)', 'red_bed[facing=south,part=foot]');
await block('bed (head)', 'red_bed[facing=south,part=head]');
await block('bell', 'bell[attachment=floor]');
await block('enchanting table', 'enchanting_table', '{CustomName:"Spike Table"}');
await block('ender chest', 'ender_chest[facing=south]');
await block('beacon', 'beacon', '{primary_effect:"minecraft:speed"}');
await block('conduit', 'conduit');
await block('comparator', 'comparator[facing=south]', '{OutputSignal:7}');
await block('daylight detector', 'daylight_detector');
await block('structure block', 'structure_block[mode=save]', '{name:"spike:thing",mode:"SAVE",sizeX:3,sizeY:3,sizeZ:3,posX:0,posY:1,posZ:0}');
await block('jigsaw', 'jigsaw[orientation=up_north]', '{name:"spike:a",target:"spike:b",pool:"minecraft:empty",final_state:"minecraft:air",joint:"rollable"}');
await block('end gateway', 'end_gateway', '{exit_portal:[I;100,70,100],ExactTeleport:1b,Age:1000L}');
await block('end portal', 'end_portal');
await block('sculk sensor', 'sculk_sensor');
await block('calibrated sculk sensor', 'calibrated_sculk_sensor[facing=south]');
await block('sculk catalyst', 'sculk_catalyst');
await block('sculk shrieker', 'sculk_shrieker');
await block('copper chest', 'copper_chest[facing=south]', '', ['minecraft:copper_ingot 6']);
await block('shelf', 'oak_shelf[facing=south]', '', ['minecraft:clock']);
await block('copper golem statue', 'copper_golem_statue[facing=south]');
await block('creaking heart', 'creaking_heart[axis=y]');
await block('test block', 'test_block');
await block('potent sulfur', 'potent_sulfur');
// Not block entities in Java, but they are in Bedrock (or the reverse): the report must not count them as lost.
await block('flower pot with a plant', 'potted_poppy');
await block('note block', 'note_block[note=5,instrument=harp]');
await block('water cauldron', 'water_cauldron[level=2]');
await block('piston (extended)', 'sticky_piston[facing=up,extended=false]');
const blockEntityCells = cell;

// --- the wall: paintings, frames, an armour stand ------------------------------------------------
await run('fill 2 201 60 40 206 60 minecraft:oak_planks');
const hung: string[] = [];
const hang = async (command: string) => {
  hung.push(command);
  await run(command);
};
await hang('summon minecraft:painting 4 203 59 {facing:2b,variant:"minecraft:kebab"}');
await hang('summon minecraft:painting 7 203 59 {facing:2b,variant:"minecraft:wanderer"}');
await hang('summon minecraft:painting 10 203 59 {facing:2b,variant:"minecraft:skull_and_roses"}');
await hang('summon minecraft:painting 15 203 59 {facing:2b,variant:"minecraft:pigscene"}');
await hang('summon minecraft:item_frame 20 203 59 {Facing:2b,Item:{id:"minecraft:diamond",count:1},ItemRotation:3b}');
await hang('summon minecraft:item_frame 22 203 59 {Facing:2b,Item:{id:"minecraft:filled_map",count:1,components:{"minecraft:map_id":0}}}');
await hang('summon minecraft:item_frame 24 203 59 {Facing:2b,Fixed:1b,Invisible:1b,Item:{id:"minecraft:diamond_sword",count:1,components:{"minecraft:custom_name":"Framed Sword"}}}');
await hang('summon minecraft:glow_item_frame 26 203 59 {Facing:2b,Item:{id:"minecraft:clock",count:1}}');
await hang('summon minecraft:item_frame 28 203 59 {Facing:2b}');
await hang('summon minecraft:item_frame 30 201 57 {Facing:1b,Item:{id:"minecraft:compass",count:1}}');

// --- one of every entity type ---------------------------------------------------------------
const HUNG = new Set(['painting', 'item_frame', 'glow_item_frame', 'leash_knot', 'player', 'fishing_bobber']);
const entityTypes = Object.keys(registries['minecraft:entity_type'].entries as Record<string, unknown>)
  .map((k) => k.replace('minecraft:', ''))
  .filter((k) => !HUNG.has(k))
  .sort();
const EXTRA: Record<string, string> = {
  tnt: 'fuse:32000s',
  item: 'Item:{id:"minecraft:diamond",count:1},Age:-32768s,PickupDelay:32767s',
  experience_orb: 'Age:-32768s,Value:5s',
  falling_block: 'BlockState:{Name:"minecraft:sand"},Time:1,DropItem:0b',
  area_effect_cloud: 'Duration:100000,Radius:1f,potion_contents:{potion:"minecraft:poison"}',
  armor_stand: 'ShowArms:1b,equipment:{head:{id:"minecraft:diamond_helmet",count:1},mainhand:{id:"minecraft:iron_sword",count:1}},CustomName:"Spike Stand"',
  chest_minecart: 'Items:[{Slot:0b,id:"minecraft:gold_ingot",count:9}]',
  villager: 'VillagerData:{profession:"minecraft:librarian",level:2,type:"minecraft:plains"},CustomName:"Spike Villager"',
  wolf: 'Owner:[I;1,2,3,4],CustomName:"Spike Wolf"',
  horse: 'Tame:1b',
  block_display: 'block_state:{Name:"minecraft:gold_block"}',
  item_display: 'item:{id:"minecraft:diamond",count:1}',
  text_display: 'text:"Spike text"',
  ender_dragon: 'DragonPhase:10',
  firework_rocket: 'LifeTime:100000',
  lightning_bolt: '',
  evoker_fangs: 'Warmup:100000',
};
const summoned: string[] = [];
for (let i = 0; i < entityTypes.length; i++) {
  const type = entityTypes[i] as string;
  const x = 4 + 5 * (i % 12);
  const z = 68 + 4 * Math.floor(i / 12);
  const nbt = ['NoAI:1b', 'NoGravity:1b', 'Invulnerable:1b', 'PersistenceRequired:1b', 'Silent:1b', `Tags:["spike"]`, EXTRA[type]].filter(Boolean).join(',');
  const step = await run(`summon minecraft:${type} ${x}.5 202 ${z}.5 {${nbt}}`);
  if (step.ok) summoned.push(type);
}

// --- 26.4's own blocks ----------------------------------------------------------------------
const base = JSON.parse(readFileSync(`${baseReports}/blocks.json`, 'utf8')) as Record<string, unknown>;
const newBlocks = Object.keys(blocks).filter((b) => !(b in base)).sort();
for (let i = 0; i < newBlocks.length; i++) await run(`setblock ${2 + 2 * i} 201 124 ${newBlocks[i]}`);

// --- the other dimensions -------------------------------------------------------------------
for (const dim of ['the_nether', 'the_end']) {
  await run(`execute in minecraft:${dim} run forceload add 0 0 15 15`);
  await sleep(3000);
  await run(`execute in minecraft:${dim} run fill 0 100 0 15 100 15 minecraft:obsidian`);
  await run(`execute in minecraft:${dim} run setblock 4 101 4 minecraft:chest[facing=south]`);
  await run(`execute in minecraft:${dim} run item replace block 4 101 4 container.0 with minecraft:${dim === 'the_nether' ? 'netherrack' : 'end_stone'} 16`);
  await run(`execute in minecraft:${dim} run setblock 6 101 4 minecraft:oak_sign[rotation=0]{front_text:{messages:["${dim}","","",""]}}`);
  await run(`execute in minecraft:${dim} run summon minecraft:painting 8 102 5 {facing:2b,variant:"minecraft:kebab"}`);
  await run(`execute in minecraft:${dim} run setblock 8 102 6 minecraft:obsidian`);
}

// --- the player and the map -----------------------------------------------------------------
const NAME = 'Spike';
const bot = joinServer(port, NAME, reports, Number(protocol));
if (!(await bot.waitState('play', 30))) throw new Error(`the player did not join: ${bot.log.join(' | ')}`);
await sleep(1500);
await run(`tp ${NAME} 50.5 201 30.5 90 10`);
await sleep(1000);
await run(`item replace entity ${NAME} weapon.mainhand with minecraft:map`);
bot.useItem();
await sleep(1500);
const mapItem = await run(`data get entity ${NAME} SelectedItem`);
await sleep(12000); // the game fills the map's colours while the player holds it
const inventory: Record<string, string> = {
  'hotbar.1': ITEMS[1] as string,
  'hotbar.2': 'minecraft:bread 12',
  'hotbar.3': 'minecraft:oak_log 64',
  'hotbar.4': ITEMS[5] as string,
  'hotbar.8': 'minecraft:ender_pearl 16',
  'inventory.0': 'minecraft:cobblestone 64',
  'inventory.1': BOOK,
  'inventory.13': ITEMS[2] as string,
  'inventory.26': 'minecraft:diamond 5',
  'armor.head': 'minecraft:diamond_helmet[enchantments={"minecraft:protection":4}]',
  'armor.chest': ITEMS[14] as string,
  'armor.legs': 'minecraft:iron_leggings',
  'armor.feet': 'minecraft:golden_boots[damage=20]',
  'weapon.offhand': ITEMS[16] as string,
  'enderchest.0': 'minecraft:netherite_ingot 4',
  'enderchest.13': ITEMS[5] as string,
  'enderchest.26': 'minecraft:emerald_block 64',
};
for (const [slot, item] of Object.entries(inventory)) await run(`item replace entity ${NAME} ${slot} with ${item}`);
await run(`spawnpoint ${NAME} 52 201 32`);
await run(`xp add ${NAME} 30 levels`);
await run(`effect give ${NAME} minecraft:night_vision 100000 1`);
const playerData = await run(`data get entity ${NAME}`);
await run('kill @e[type=minecraft:item,tag=!spike]');
const census = await run('execute if entity @e[tag=spike]');
await run('save-all flush');
await sleep(3000);
await bot.close();
await sleep(1500);
await stop(s);

const failed = steps.filter((x) => !x.ok);
writeFileSync(
  `${dir}/truth.json`,
  `${JSON.stringify(
    {
      version,
      seed: SEED,
      commands: steps.length,
      failed: failed.map((f) => ({ command: f.command, answers: f.answers })),
      blockEntityCells,
      readBack,
      hung,
      entityTypesTried: entityTypes.length,
      summoned,
      notSummoned: entityTypes.filter((t) => !summoned.includes(t)),
      taggedEntitiesAlive: census.answers,
      newBlocks,
      map: mapItem.answers,
      player: { name: NAME, inventory, data: playerData.answers },
      botLog: bot.log.filter((l) => !l.startsWith('>')),
    },
    null,
    2,
  )}\n`,
);
console.log(`${version}: ${steps.length} commands, ${failed.length} failed, ${summoned.length} of ${entityTypes.length} entity types summoned`);
