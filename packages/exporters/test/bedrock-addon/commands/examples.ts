/**
 * One Java line for each form row of the command table and the Bedrock line it becomes (B1309).
 * Keyed by the row's Java path; `tp` and `teleport`, `xp` and `experience` share theirs.
 */

const teleport = (root: string): Record<string, [string, string]> => ({
  [`${root} <destination>`]: [`${root} @r`, 'teleport @r'],
  [`${root} <location>`]: [`${root} 0 100 0`, 'teleport 0 100 0'],
  [`${root} <targets> <destination>`]: [`${root} @a @p`, 'teleport @a @p'],
  [`${root} <targets> <location>`]: [`${root} @a ~ ~10 ~`, 'teleport @a ~ ~10 ~'],
  [`${root} <targets> <location> <rotation>`]: [`${root} @s ~ ~ ~ 90 0`, 'teleport @s ~ ~ ~ 90 0'],
  [`${root} <targets> <location> facing <facingLocation>`]: [
    `${root} @s ~ ~ ~ facing 0 64 0`,
    'teleport @s ~ ~ ~ facing 0 64 0',
  ],
});

const experience = (root: string): Record<string, [string, string]> => ({
  [`${root} add <target> <amount> [points]`]: [`${root} add @s 5 points`, 'xp 5 @s'],
  [`${root} add <target> <amount> levels`]: [`${root} add @s -2 levels`, 'xp -2L @s'],
});

export const EXAMPLES: Readonly<Record<string, readonly [string, string]>> = {
  'clear [<targets>] [<item>] [<maxCount>]': ['clear @s minecraft:red_bed 2', 'clear @s bed 14 2'],
  'clone <begin> <end> <destination> [masked|replace] [force|move|normal]': [
    'clone 0 64 0 5 70 5 10 64 10 masked move',
    'clone 0 64 0 5 70 5 10 64 10 masked move',
  ],
  'clone <begin> <end> <destination> filtered <filter> [force|move|normal]': [
    'clone 0 64 0 5 70 5 10 64 10 filtered minecraft:stone force',
    'clone 0 64 0 5 70 5 10 64 10 filtered force stone',
  ],
  'damage <target> <amount>': ['damage @p 4', 'damage @p 4'],
  'difficulty easy|hard|normal|peaceful': ['difficulty hard', 'difficulty hard'],
  'effect clear [<targets>] [<effect>]': [
    'effect clear @a minecraft:speed',
    'effect @a clear speed',
  ],
  'effect give <targets> <effect> [<seconds>] [<amplifier>] [<hideParticles>]': [
    'effect give @p minecraft:speed 10 1 true',
    'effect @p speed 10 1 true',
  ],
  'effect give <targets> <effect> infinite [<amplifier>] [<hideParticles>]': [
    'effect give @s night_vision infinite 0 true',
    'effect @s night_vision infinite 0 true',
  ],
  'enchant <targets> <enchantment> [<level>]': [
    'enchant @s minecraft:sharpness 3',
    'enchant @s sharpness 3',
  ],
  'execute align <axes> ...': ['execute align xz run say hi', 'execute align xz run say hi'],
  'execute anchored <anchor> ...': [
    'execute anchored eyes run say hi',
    'execute anchored eyes run say hi',
  ],
  'execute as <targets> ...': [
    'execute as @e[type=minecraft:zombie,limit=2,sort=nearest] run kill @s',
    'execute as @e[type=minecraft:zombie,c=2] run kill @s',
  ],
  'execute at <targets> ...': [
    'execute at @a run setblock ~ ~-1 ~ minecraft:gold_block',
    'execute at @a run setblock ~ ~-1 ~ gold_block',
  ],
  'execute facing <pos> ...': [
    'execute facing 0 64 0 run tp @s ^ ^ ^1',
    'execute facing 0 64 0 run teleport @s ^ ^ ^1',
  ],
  'execute facing entity <targets> <anchor> ...': [
    'execute facing entity @p eyes run say hi',
    'execute facing entity @p eyes run say hi',
  ],
  'execute if|unless block <pos> <block> ...': [
    'execute if block ~ ~-1 ~ minecraft:grass_block run say grass',
    'execute if block ~ ~-1 ~ grass_block run say grass',
  ],
  'execute if|unless blocks <start> <end> <destination> all|masked ...': [
    'execute unless blocks 0 0 0 1 1 1 5 5 5 all run say changed',
    'execute unless blocks 0 0 0 1 1 1 5 5 5 all run say changed',
  ],
  'execute if|unless entity <entities> ...': [
    'execute if entity @a[distance=..5] run say near',
    'execute if entity @a[r=5] run say near',
  ],
  'execute if|unless score <target> <targetObjective> <|<=|=|>|>= <source> <sourceObjective> ...': [
    'execute if score @s points > #best points run say top',
    'execute if score @s points > "#best" points run say top',
  ],
  'execute if|unless score <target> <targetObjective> matches <range> ...': [
    'execute unless score @s timer matches 1..20 run say out',
    'execute unless score @s timer matches 1..20 run say out',
  ],
  'execute in <dimension> ...': [
    'execute in minecraft:the_nether run say hot',
    'execute in nether run say hot',
  ],
  'execute positioned <pos> ...': [
    'execute positioned ~ ~2 ~ run summon minecraft:pig',
    'execute positioned ~ ~2 ~ run summon minecraft:pig',
  ],
  'execute positioned as <targets> ...': [
    'execute positioned as @r run say here',
    'execute positioned as @r run say here',
  ],
  'execute rotated <rot> ...': [
    'execute rotated 90 0 run say turned',
    'execute rotated 90 0 run say turned',
  ],
  'execute rotated as <targets> ...': [
    'execute rotated as @p run say turned',
    'execute rotated as @p run say turned',
  ],
  'execute run <command>': ['execute run say plain', 'execute run say plain'],
  'fill <from> <to> <block> [destroy|hollow|keep|outline|replace]': [
    'fill ~ ~ ~ ~5 ~ ~5 minecraft:oak_planks hollow',
    'fill ~ ~ ~ ~5 ~ ~5 oak_planks hollow',
  ],
  'fill <from> <to> <block> replace <filter>': [
    'fill 0 0 0 9 9 9 minecraft:air replace minecraft:dirt',
    'fill 0 0 0 9 9 9 air replace dirt',
  ],
  'function <name>': ['function demo:setup/start', 'function demo/setup/start'],
  'gamemode <gamemode> [<target>]': ['gamemode creative @a', 'gamemode creative @a'],
  'give <targets> <item> [<count>]': ['give @p minecraft:red_bed 3', 'give @p bed 3 14'],
  'kill [<targets>]': [
    'kill @e[type=!minecraft:player,tag=temp]',
    'kill @e[type=!minecraft:player,tag=temp]',
  ],
  'me <action>': ['me waves to @a', 'me waves to @a'],
  'ride <target> dismount': ['ride @s dismount', 'ride @s stop_riding'],
  'ride <target> mount <vehicle>': [
    'ride @s mount @e[type=minecraft:horse,limit=1,sort=nearest]',
    'ride @s start_riding @e[type=minecraft:horse,c=1]',
  ],
  'playsound <sound> [ambient|block|hostile|master|music|neutral|player|record|ui|voice|weather] [<targets>] [<pos>] [<volume>] [<pitch>] [<minVolume>]':
    [
      'playsound demo:boar/grunt neutral @a[distance=..8] ~ ~1 ~ 0.5 1.5 0.2',
      'playsound demo.boar.grunt @a[r=8] ~ ~1 ~ 0.5 1.5 0.2',
    ],
  'say <message>': ['say Hello @p[distance=..10]', 'say Hello @p[r=10]'],
  'schedule clear <function>': ['schedule clear demo:later', 'schedule delay clear demo/later'],
  'schedule function <function> <time> [append|replace]': [
    'schedule function demo:later 2s append',
    'schedule delay add demo/later 40t append',
  ],
  'scoreboard objectives add <objective> <criteria> [<displayName>]': [
    'scoreboard objectives add kills dummy "Kills"',
    'scoreboard objectives add kills dummy "Kills"',
  ],
  'scoreboard objectives remove <objective>': [
    'scoreboard objectives remove kills',
    'scoreboard objectives remove kills',
  ],
  'scoreboard objectives setdisplay <slot> [<objective>]': [
    'scoreboard objectives setdisplay below_name kills',
    'scoreboard objectives setdisplay belowname kills',
  ],
  'scoreboard players add|remove|set <targets> <objective> <score>': [
    'scoreboard players add @s kills 1',
    'scoreboard players add @s kills 1',
  ],
  'scoreboard players operation <targets> <targetObjective> <operation> <source> <sourceObjective>':
    [
      'scoreboard players operation @s best > #max best',
      'scoreboard players operation @s best > "#max" best',
    ],
  'scoreboard players reset <targets> [<objective>]': [
    'scoreboard players reset * kills',
    'scoreboard players reset * kills',
  ],
  'setblock <pos> <block> [destroy|keep|replace]': [
    'setblock ~ ~ ~ minecraft:oak_stairs[facing=east,half=top] replace',
    'setblock ~ ~ ~ oak_stairs ["minecraft:corner"="none","upside_down_bit"=true,"weirdo_direction"=0] replace',
  ],
  'setworldspawn [<pos>]': ['setworldspawn 0 64 0', 'setworldspawn 0 64 0'],
  'spawnpoint [<targets>] [<pos>]': ['spawnpoint @a ~ ~ ~', 'spawnpoint @a ~ ~ ~'],
  'spreadplayers <center> <spreadDistance> <maxRange> <respectTeams> <targets>': [
    'spreadplayers 0 0 5 20 false @a',
    'spreadplayers 0 0 5 20 @a',
  ],
  'spreadplayers <center> <spreadDistance> <maxRange> under <maxHeight> <respectTeams> <targets>': [
    'spreadplayers 0 0 3 10 under 102 false @a[tag=in]',
    'spreadplayers 0 0 3 10 @a[tag=in] 102',
  ],
  'summon <entity> [<pos>]': ['summon minecraft:zombie ~ ~1 ~', 'summon minecraft:zombie ~ ~1 ~'],
  'tag <targets> add|remove <name>': ['tag @s add playing', 'tag @s add playing'],
  'tag <targets> list': ['tag @p list', 'tag @p list'],
  'tell <targets> <message>': ['tell @a Good luck', 'tell @a Good luck'],
  'tellraw <targets> <message>': [
    'tellraw @a {"text":"Round ","color":"gold","extra":[{"score":{"name":"@s","objective":"round"}}]}',
    'tellraw @a {"rawtext":[{"text":"§6Round "},{"score":{"name":"@s","objective":"round"}}]}',
  ],
  'time add <time>': ['time add 1d', 'time add 24000'],
  'time query gametime': ['time query gametime', 'time query gametime'],
  'time set <time>': ['time set 6000', 'time set 6000'],
  'time set <timemarker>': ['time set midnight', 'time set midnight'],
  'title <targets> actionbar|subtitle|title <title>': [
    'title @a title {text:"Go!",bold:true}',
    'titleraw @a title {"rawtext":[{"text":"§lGo!"}]}',
  ],
  'title <targets> clear|reset': ['title @a reset', 'title @a reset'],
  'title <targets> times <fadeIn> <stay> <fadeOut>': [
    'title @a times 10 2s 20',
    'title @a times 10 40 20',
  ],
  'weather clear|rain|thunder': ['weather thunder', 'weather thunder'],
  ...teleport('teleport'),
  ...teleport('tp'),
  ...experience('experience'),
  ...experience('xp'),
};
