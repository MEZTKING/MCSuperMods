# B740 spike: writes the throwaway data pack `b740` for one version. Game logic is vanilla commands only; lines that
# start with `b740 ` (or run it after `execute ... run`) are the spike mod's own instrumentation (a log line with the
# game time) and are left out of the offline form check. Usage: python3 make_pack.py <26.3|26.4> <out dir>
import json, os, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nbtw

version, out = sys.argv[1], sys.argv[2]
DATA_VERSION = {'26.3': 5023, '26.4': 5127}[version]
FORMAT = {'26.3': (121, 0), '26.4': (126, 0)}[version]
shutil.rmtree(out, ignore_errors=True)
NS = 'b740'


def w(rel, obj):
    p = os.path.join(out, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    if isinstance(obj, str):
        open(p, 'w').write(obj.strip('\n') + '\n')
    else:
        json.dump(obj, open(p, 'w'), indent=2, sort_keys=True)


def fn(path, body):
    if isinstance(body, list):
        body = '\n'.join(body)
    w(f'data/b740/function/{path}.mcfunction', '\n'.join(l.strip() for l in body.strip('\n').split('\n') if l.strip()))


def adv(path, criteria, reward=None, parent=None, display=None, requirements=None):
    a = {'criteria': criteria}
    if reward:
        a['rewards'] = reward if isinstance(reward, dict) else {'function': reward}
    if parent:
        a['parent'] = parent
    if display:
        a['display'] = display
    if requirements:
        a['requirements'] = requirements
    w(f'data/b740/advancement/{path}.json', a)


def log(text):
    return 'b740 log ' + json.dumps(text) if isinstance(text, (list, dict)) else f'b740 log "{text}"'


w('pack.mcmeta', {'pack': {'description': 'B740 spike', 'min_format': list(FORMAT), 'max_format': list(FORMAT),
                           'pack_format': FORMAT[0]}})
w('data/minecraft/tags/function/load.json', {'values': ['b740:load']})
w('data/minecraft/tags/function/tick.json', {'values': ['b740:tick']})

OBJ = {
    'b740.on': 'dummy', 'b740.t': 'dummy', 'b740.id': 'dummy', 'b740.role': 'dummy', 'b740.hp': 'health',
    'b740.deaths': 'deathCount', 'b740.kills': 'playerKillCount', 'b740.plot': 'dummy', 'b740.vote': 'trigger',
    'b740.total': 'dummy', 'b740.cp': 'dummy', 'b740.time': 'dummy', 'b740.best': 'dummy', 'b740.board': 'dummy',
    'b740.back': 'trigger', 'b740.rod': 'minecraft.used:minecraft.carrot_on_a_stick', 'b740.coins': 'dummy',
    'b740.buy': 'trigger', 'b740.fmt': 'dummy',
}
fn('load', [f'scoreboard objectives add {k} {v}' for k, v in OBJ.items()] + [
    'scoreboard players set #-1 b740.t -1', 'scoreboard players set #10 b740.t 10', 'scoreboard players set #20 b740.t 20',
    'scoreboard players set #60 b740.t 60', 'scoreboard players set #5 b740.t 5', 'scoreboard players set #100 b740.t 100',
    'team add b740.hide', 'team modify b740.hide nametagVisibility never', 'team modify b740.hide seeFriendlyInvisibles true',
    'team add b740.seek', 'team modify b740.seek color red',
    'team add b740.mm', 'team modify b740.mm nametagVisibility never',
    'forceload add -48 -16 207 143',
    log('LOAD'),
])

# The dispatcher: each question's tick runs only while its switch is on (set from the console).
TICKS = ['h1', 'h2', 'hc', 'hm', 'ra', 'rb', 'rf', 'cd', 'cm', 'pk', 'kt', 'mm', 'db']
fn('tick', [f'execute if score #{t} b740.on matches 1 run function b740:{t}/tick' for t in TICKS])

# ---------------------------------------------------------------------------------------------------------------
# Q1 Hide and seek: the disguise. A block display and an interaction per hider, matched by an id score.
fn('h/setup', '''
scoreboard players add #next b740.id 1
scoreboard players operation @s b740.id = #next b740.id
team join b740.hide @s
clear @s
effect give @s minecraft:invisibility infinite 0 true
execute at @s run summon minecraft:block_display ~-0.5 ~ ~-0.5 {Tags:["b740.disg","b740.new"],block_state:{id:"minecraft:oak_leaves",properties:{persistent:"true"}},teleport_duration:1}
execute at @s run summon minecraft:interaction ~ ~ ~ {Tags:["b740.catch","b740.new"],width:1.0f,height:1.0f,response:1b}
scoreboard players operation @e[tag=b740.new] b740.id = @s b740.id
tag @e[tag=b740.new] remove b740.new
''')
# K18's form: two scans of every display and interaction per hider.
fn('h1/tick', 'execute as @a[team=b740.hide] at @s run function b740:h1/follow')
fn('h1/follow', '''
scoreboard players operation #cur b740.id = @s b740.id
execute as @e[type=minecraft:block_display,tag=b740.disg] if score @s b740.id = #cur b740.id run tp @s ~-0.5 ~ ~-0.5
execute as @e[type=minecraft:interaction,tag=b740.catch] if score @s b740.id = #cur b740.id run tp @s ~ ~ ~
''')
# Distance-limited scans (the entity section index instead of every entity), with the K18 scan as a fallback.
fn('h2/tick', 'execute as @a[team=b740.hide] at @s run function b740:h2/follow')
fn('h2/follow', '''
scoreboard players operation #cur b740.id = @s b740.id
execute as @e[type=minecraft:block_display,tag=b740.disg,distance=..8] if score @s b740.id = #cur b740.id run tp @s ~-0.5 ~ ~-0.5
execute as @e[type=minecraft:interaction,tag=b740.catch,distance=..8] if score @s b740.id = #cur b740.id run tp @s ~ ~ ~
''')
# Being found: a hit on the interaction (left click) or a use (right click); a hit on the invisible hider itself.
fn('hc/tick', '''
execute as @e[type=minecraft:interaction,tag=b740.catch] if data entity @s attack run function b740:hc/hit
execute as @e[type=minecraft:interaction,tag=b740.catch] if data entity @s interaction run function b740:hc/used
''')
fn('hc/hit', '''
scoreboard players operation #cur b740.id = @s b740.id
execute on attacker run b740 log ["HC found by hit on the block: seeker=",{"selector":"@s"}]
execute as @a[team=b740.hide] if score @s b740.id = #cur b740.id run b740 log ["HC hider found: ",{"selector":"@s"}]
data remove entity @s attack
''')
fn('hc/used', '''
execute on target run b740 log ["HC used (right click) by ",{"selector":"@s"}]
data remove entity @s interaction
''')
adv('hc/hider_hurt', {'c': {'trigger': 'minecraft:entity_hurt_player', 'conditions': {'damage': {
    'source_entity': {'minecraft:team': 'b740.seek'}}}}}, 'b740:hc/hider_hurt')
fn('hc/hider_hurt', '''
advancement revoke @s only b740:hc/hider_hurt
b740 log ["HC hider hit directly: ",{"selector":"@s"}]
''')
# A mob disguise: a still pig kept on the hider by teleport, turning with the hider; a hit on it is a find.
fn('hm/setup', '''
execute at @s run summon minecraft:pig ~ ~ ~ {Tags:["b740.mob","b740.new"],NoAI:1b,Silent:1b,PersistenceRequired:1b,Invulnerable:1b}
execute at @s run summon minecraft:pig ~ ~ ~ {Tags:["b740.mob2","b740.new"],NoAI:1b,Silent:1b,PersistenceRequired:1b}
scoreboard players operation @e[tag=b740.new] b740.id = @s b740.id
tag @e[tag=b740.new] remove b740.new
''')
fn('hm/tick', 'execute as @a[team=b740.hide] at @s run function b740:hm/follow')
fn('hm/follow', '''
scoreboard players operation #cur b740.id = @s b740.id
execute as @e[type=minecraft:pig,tag=b740.mob,distance=..8] if score @s b740.id = #cur b740.id run tp @s ~ ~ ~ ~ ~
''')
adv('hm/hit_mob', {'c': {'trigger': 'minecraft:player_hurt_entity', 'conditions': {'entity': {
    'type': 'minecraft:entity_properties', 'entity': 'this', 'predicate': {'minecraft:nbt': '{Tags:["b740.mob"]}'}}}}},
    'b740:hm/hit_mob')
fn('hm/hit_mob', '''
advancement revoke @s only b740:hm/hit_mob
b740 log ["HM seeker hit the invulnerable pig: ",{"selector":"@s"}]
''')
adv('hm/hit_mob2', {'c': {'trigger': 'minecraft:player_hurt_entity', 'conditions': {'entity': {
    'type': 'minecraft:entity_properties', 'entity': 'this', 'predicate': {'minecraft:nbt': '{Tags:["b740.mob2"]}'}}}}},
    'b740:hm/hit_mob2')
fn('hm/hit_mob2', '''
advancement revoke @s only b740:hm/hit_mob2
b740 log ["HM seeker hit the plain pig: ",{"selector":"@s"}]
''')

# ---------------------------------------------------------------------------------------------------------------
# Q2 TNT run. Floors of white wool at y -40 and -50 (x 40..103, z 0..63). A stepped block turns red at once (so it
# is taken once) and a marker removes it after 6 ticks; route rb drops a falling block instead of leaving air.
CORNERS = [(-0.3, -0.3), (0.3, -0.3), (-0.3, 0.3), (0.3, 0.3)]
step_lines = lambda route: [
    f'execute as @a[tag=b740.run] at @s positioned ~{dx} ~-0.01 ~{dz} if block ~ ~ ~ minecraft:white_wool align xyz positioned ~0.5 ~0.5 ~0.5 run function b740:{route}/step'
    for dx, dz in CORNERS]
fn('r/arena', '''
fill 40 -40 0 103 -40 63 minecraft:white_wool
fill 40 -50 0 103 -50 63 minecraft:white_wool
kill @e[type=minecraft:marker,tag=b740.fall]
kill @e[type=minecraft:falling_block]
''')
for route in ('ra', 'rb'):
    fn(f'{route}/tick', step_lines(route) + [
        'scoreboard players add @e[type=minecraft:marker,tag=b740.fall] b740.t 1',
        f'execute as @e[type=minecraft:marker,tag=b740.fall,scores={{b740.t=6..}}] at @s run function b740:{route}/drop',
        'execute as @a[tag=b740.run,x=40,y=-62,z=0,dx=63,dy=6,dz=63] run function b740:r/out',
    ])
    fn(f'{route}/step', '''
setblock ~ ~ ~ minecraft:red_wool
summon minecraft:marker ~ ~ ~ {Tags:["b740.fall"]}
''')
fn('ra/drop', '''
setblock ~ ~ ~ minecraft:air
kill @s
''')
fn('rb/drop', '''
setblock ~ ~ ~ minecraft:air
summon minecraft:falling_block ~ ~-0.5 ~ {BlockState:{id:"minecraft:red_wool"},Time:1,DropItem:0b,CancelDrop:1b}
kill @s
''')
fn('r/out', '''
tag @s remove b740.run
b740 log ["R out: ",{"selector":"@s"}]
''')
# Route rf: no markers; a stepped block turns red, and every 4 ticks one fill turns the red ones to air.
fn('rf/tick', [l.replace('function b740:rf/step', 'setblock ~ ~ ~ minecraft:red_wool') for l in step_lines('rf')] + [
    'scoreboard players add #rf b740.t 1',
    'execute if score #rf b740.t matches 4.. run function b740:rf/clear',
    'execute as @a[tag=b740.run,x=40,y=-62,z=0,dx=63,dy=6,dz=63] run function b740:r/out',
])
fn('rf/clear', '''
scoreboard players set #rf b740.t 0
fill 40 -40 0 103 -40 63 minecraft:air replace minecraft:red_wool
fill 40 -50 0 103 -50 63 minecraft:air replace minecraft:red_wool
''')
fn('r/probe_check', 'execute as @a[tag=b740.run] at @s positioned ~0.3 ~-0.01 ~0.3 if block ~ ~ ~ minecraft:white_wool align xyz positioned ~0.5 ~0.5 ~0.5 run function b740:r/noop')
fn('r/noop', '')
fn('r/probe_markers', 'scoreboard players add @e[type=minecraft:marker,tag=b740.fall] b740.t 0')
fn('r/probe_step', 'execute positioned 100.5 -39.5 60.5 run function b740:ra/step')
fn('r/probe_drop', 'execute as @e[type=minecraft:marker,tag=b740.fall,limit=1] at @s run function b740:ra/drop')
# The natural route: sand standing on TNT; taking the TNT away lets the sand fall by itself (x 40..47, z 70..77).
fn('r/sand', '''
fill 40 -41 70 47 -41 77 minecraft:tnt
fill 40 -40 70 47 -40 77 minecraft:sand
fill 40 -50 70 47 -50 77 minecraft:white_wool
''')

# ---------------------------------------------------------------------------------------------------------------
# Q3 Murder mystery: roles nobody else sees.
fn('mm/start', '''
team join b740.mm @a[tag=b740.mmp]
tag @a[tag=b740.mmp] add b740.in
tag @r[tag=b740.in] add b740.murderer
tag @r[tag=b740.in,tag=!b740.murderer] add b740.detective
title @a[tag=b740.murderer] title {"text":"Murderer","color":"red"}
title @a[tag=b740.murderer] subtitle {"text":"Take everyone out unseen"}
title @a[tag=b740.detective] title {"text":"Detective","color":"blue"}
title @a[tag=b740.in,tag=!b740.murderer,tag=!b740.detective] title {"text":"Innocent","color":"green"}
tellraw @a[tag=b740.murderer] {"text":"Only you can read this line.","color":"red"}
give @a[tag=b740.detective] minecraft:bow[minecraft:unbreakable={},minecraft:custom_name={"text":"Detective's bow","italic":false}]
give @a[tag=b740.detective] minecraft:arrow 1
give @a[tag=b740.murderer] minecraft:iron_sword[minecraft:custom_name={"text":"Knife","italic":false}]
scoreboard players set @a[tag=b740.murderer] b740.role 1
scoreboard players set @a[tag=b740.detective] b740.role 2
b740 log ["MM roles: murderer=",{"selector":"@a[tag=b740.murderer]"}," detective=",{"selector":"@a[tag=b740.detective]"}]
''')
fn('mm/tick', 'execute as @a[tag=b740.in,scores={b740.deaths=1..}] run function b740:mm/died')
fn('mm/died', '''
tag @s remove b740.in
gamemode spectator @s
b740 log ["MM out: ",{"selector":"@s"}]
''')
adv('mm/shot_player', {'c': {'trigger': 'minecraft:player_killed_entity', 'conditions': {
    'entity': {'type': 'minecraft:entity_properties', 'entity': 'this', 'predicate': {'minecraft:entity_type': 'minecraft:player'}},
    'killing_blow': {'tags': [{'id': '#minecraft:is_projectile', 'expected': True}]}}}}, 'b740:mm/shot_player')
fn('mm/shot_player', '''
advancement revoke @s only b740:mm/shot_player
b740 log ["MM a player was shot dead by ",{"selector":"@s"}]
execute if entity @s[tag=b740.detective] run b740 log "MM the detective shot someone"
''')
adv('mm/knifed', {'c': {'trigger': 'minecraft:player_killed_entity', 'conditions': {
    'entity': {'type': 'minecraft:entity_properties', 'entity': 'this', 'predicate': {'minecraft:entity_type': 'minecraft:player'}},
    'killing_blow': {'tags': [{'id': '#minecraft:is_projectile', 'expected': False}]}}}}, 'b740:mm/knifed')
fn('mm/knifed', '''
advancement revoke @s only b740:mm/knifed
b740 log ["MM a player was struck down by ",{"selector":"@s"}]
''')

# ---------------------------------------------------------------------------------------------------------------
# Q4 Build battle: eight plots of 16 x 16 (x 120 + 22k, z 0..15), build space y -60..-41, a barrier box around each.
PLOTS = [(120 + 22 * k, 0) for k in range(8)]
fn('p/arena', [f'fill {x - 1} -61 {z - 1} {x + 16} -40 {z + 16} minecraft:barrier outline' for x, z in PLOTS] +
   [f'fill {x} -61 {z} {x + 15} -61 {z + 15} minecraft:smooth_stone' for x, z in PLOTS])
fn('p/rewall', [f'fill {x - 1} -61 {z - 1} {x + 16} -40 {z + 16} minecraft:barrier outline' for x, z in PLOTS])
fn('p/reset', [f'fill {x} -60 {z} {x + 15} -41 {z + 15} minecraft:air' for x, z in PLOTS] +
   [f'fill {x} -61 {z} {x + 15} -61 {z + 15} minecraft:smooth_stone' for x, z in PLOTS] +
   [f'kill @e[type=!minecraft:player,x={x},y=-60,z={z},dx=15,dy=19,dz=15]' for x, z in PLOTS])
fn('p/assign', '''
scoreboard players set #next b740.plot 0
execute as @a[tag=b740.bb,sort=random] run function b740:p/assign_one
''')
fn('p/assign_one', ['scoreboard players add #next b740.plot 1', 'scoreboard players operation @s b740.plot = #next b740.plot'] +
   [f'execute if score @s b740.plot matches {k + 1} run tp @s {x + 8} -60 {z + 8}' for k, (x, z) in enumerate(PLOTS)])
# The moving-back form (no barrier box): one line a plot, the box of the plot, back to its centre.
fn('pk/tick', [f'execute as @a[tag=b740.bb,scores={{b740.plot={k + 1}}}] unless entity @s[x={x},y=-61,z={z},dx=15,dy=21,dz=15] run tp @s {x + 8} -60 {z + 8}'
               for k, (x, z) in enumerate(PLOTS)])
# Judging: everyone stands at plot #judging and votes 1 to 5 by /trigger; not for one's own plot.
fn('p/judge', '''
scoreboard players enable @a[tag=b740.bb] b740.vote
scoreboard players set @a[tag=b740.bb] b740.vote 0
''')
fn('p/tally', '''
scoreboard players set #sum b740.total 0
scoreboard players set #votes b740.total 0
execute as @a[tag=b740.bb,scores={b740.vote=1..5}] unless score @s b740.plot = #judging b740.plot run function b740:p/count
execute as @a[tag=b740.bb,scores={b740.vote=6..}] run b740 log ["P vote out of range from ",{"selector":"@s"}]
b740 log ["P plot ",{"score":{"name":"#judging","objective":"b740.plot"}}," sum=",{"score":{"name":"#sum","objective":"b740.total"}}," votes=",{"score":{"name":"#votes","objective":"b740.total"}}]
''')
fn('p/count', '''
scoreboard players operation #sum b740.total += @s b740.vote
scoreboard players add #votes b740.total 1
''')
fn('p/theme', '''
execute store result score #theme b740.t run random value 1..10
execute if score #theme b740.t matches 1..5 run data modify storage b740:theme now set value "A castle"
execute if score #theme b740.t matches 6..8 run data modify storage b740:theme now set value "A ship"
execute if score #theme b740.t matches 9..10 run data modify storage b740:theme now set value "A tree house"
function b740:p/show with storage b740:theme
''')
fn('p/show', '''
$title @a[tag=b740.bb] title {"text":"$(now)"}
$b740 log "P theme $(now)"
''')

# ---------------------------------------------------------------------------------------------------------------
# Q5 Parkour: a strip at y -51 (x 0..62, z 100..102); checkpoints at x 10, 20, 30, 40, 50; the finish at x 60.
CPS = [(10, -50, 101), (20, -50, 101), (30, -50, 101), (40, -50, 101), (50, -50, 101)]
START = (1, -50, 101)
fn('c/arena', 'fill 0 -51 100 62 -51 102 minecraft:white_concrete')
fn('c/start', '''
tag @s add b740.runner
scoreboard players set @s b740.time 0
scoreboard players set @s b740.cp 0
spawnpoint @s 1 -50 101
''')
tick_cp = ['scoreboard players add @a[tag=b740.runner] b740.time 1']
for k, (x, y, z) in enumerate(CPS, start=1):
    tick_cp.append(f'execute as @a[tag=b740.runner,x={x},y={y},z=100,dx=1,dy=2,dz=2,scores={{b740.cp=..{k - 1}}}] run function b740:c/reach_{k}')
    fn(f'c/reach_{k}', f'''
scoreboard players set @s b740.cp {k}
spawnpoint @s {x} {y} {z}
title @s actionbar {{"text":"Checkpoint {k}"}}
''')
tick_cp += [
    'execute as @a[tag=b740.runner,x=60,y=-50,z=100,dx=2,dy=2,dz=2] run function b740:c/finish',
    'execute as @a[tag=b740.runner,x=-5,y=-62,z=95,dx=72,dy=6,dz=12] run function b740:c/back',
    'execute as @a[scores={b740.rod=1..}] run function b740:c/rod',
    'scoreboard players enable @a[tag=b740.runner] b740.back',
    'execute as @a[scores={b740.back=1..}] run function b740:c/back_trigger',
]
fn('cd/tick', tick_cp)
fn('cm/tick', [l.replace('function b740:c/back', 'function b740:c/back_macro') if 'y=-62' in l else l for l in tick_cp])
fn('c/back', [f'execute if score @s b740.cp matches 0 run tp @s {START[0]} {START[1]} {START[2]}'] +
   [f'execute if score @s b740.cp matches {k} run tp @s {x} {y} {z}' for k, (x, y, z) in enumerate(CPS, start=1)])
fn('c/cps', 'data modify storage b740:cps list set value [' + ','.join(
    f'{{x:{x},y:{y},z:{z}}}' for x, y, z in [START] + CPS) + ']')
fn('c/back_macro', '''
execute store result storage b740:tmp i int 1 run scoreboard players get @s b740.cp
function b740:c/back_m with storage b740:tmp
''')
fn('c/back_m', '''
$data modify storage b740:tmp p set from storage b740:cps list[$(i)]
function b740:c/tp with storage b740:tmp p
''')
fn('c/tp', '$tp @s $(x) $(y) $(z)')
fn('c/rod', '''
scoreboard players set @s b740.rod 0
b740 log ["C rod used by ",{"selector":"@s"}]
function b740:c/back
''')
fn('c/back_trigger', '''
scoreboard players set @s b740.back 0
b740 log ["C /trigger back by ",{"selector":"@s"}]
function b740:c/back
''')
fn('c/finish', '''
tag @s remove b740.runner
execute unless score @s b740.best matches 1.. run scoreboard players operation @s b740.best = @s b740.time
execute if score @s b740.time < @s b740.best run scoreboard players operation @s b740.best = @s b740.time
scoreboard players operation @s b740.board = @s b740.best
scoreboard players operation @s b740.board *= #-1 b740.t
function b740:c/format
b740 log ["C finish ",{"selector":"@s"}," ticks=",{"score":{"name":"@s","objective":"b740.time"}}," best=",{"score":{"name":"@s","objective":"b740.best"}}]
''')
# m:ss.cc from ticks (1 tick = 5 hundredths): digits apart, so a macro can write the leading zeros.
fn('c/format', [
    'scoreboard players operation #cs b740.fmt = @s b740.best',
    'scoreboard players operation #cs b740.fmt %= #20 b740.t',
    'scoreboard players operation #cs b740.fmt *= #5 b740.t',
    'scoreboard players operation #s b740.fmt = @s b740.best',
    'scoreboard players operation #s b740.fmt /= #20 b740.t',
    'scoreboard players operation #m b740.fmt = #s b740.fmt',
    'scoreboard players operation #m b740.fmt /= #60 b740.t',
    'scoreboard players operation #s b740.fmt %= #60 b740.t',
    'scoreboard players operation #s1 b740.fmt = #s b740.fmt',
    'scoreboard players operation #s1 b740.fmt /= #10 b740.t',
    'scoreboard players operation #s2 b740.fmt = #s b740.fmt',
    'scoreboard players operation #s2 b740.fmt %= #10 b740.t',
    'scoreboard players operation #c1 b740.fmt = #cs b740.fmt',
    'scoreboard players operation #c1 b740.fmt /= #10 b740.t',
    'scoreboard players operation #c2 b740.fmt = #cs b740.fmt',
    'scoreboard players operation #c2 b740.fmt %= #10 b740.t',
    'execute store result storage b740:fmt m int 1 run scoreboard players get #m b740.fmt',
    'execute store result storage b740:fmt s1 int 1 run scoreboard players get #s1 b740.fmt',
    'execute store result storage b740:fmt s2 int 1 run scoreboard players get #s2 b740.fmt',
    'execute store result storage b740:fmt c1 int 1 run scoreboard players get #c1 b740.fmt',
    'execute store result storage b740:fmt c2 int 1 run scoreboard players get #c2 b740.fmt',
    'function b740:c/format_set with storage b740:fmt',
])
fn('c/format_set', '$scoreboard players display numberformat @s b740.board fixed {"text":"$(m):$(s1)$(s2).$(c1)$(c2)"}')

# ---------------------------------------------------------------------------------------------------------------
# Q6 Loot chests: 256 chests in a 16 x 16 grid (x 120..150 step 2, z 100..130 step 2, y -60).
w('data/b740/loot_table/chest.json', {'type': 'minecraft:chest', 'pools': [
    {'rolls': {'type': 'minecraft:uniform', 'min': 3, 'max': 6}, 'entries': [
        {'type': 'minecraft:item', 'name': 'minecraft:iron_sword', 'weight': 2},
        {'type': 'minecraft:item', 'name': 'minecraft:bread', 'weight': 5,
         'functions': [{'function': 'minecraft:set_count', 'count': {'type': 'minecraft:uniform', 'min': 1, 'max': 4}}]},
        {'type': 'minecraft:item', 'name': 'minecraft:arrow', 'weight': 4,
         'functions': [{'function': 'minecraft:set_count', 'count': {'type': 'minecraft:uniform', 'min': 2, 'max': 8}}]},
        {'type': 'minecraft:item', 'name': 'minecraft:golden_apple', 'weight': 1},
        {'type': 'minecraft:item', 'name': 'minecraft:iron_chestplate', 'weight': 2}]}]})
CHESTS = [(120 + 2 * i, -60, 100 + 2 * j) for j in range(16) for i in range(16)]
fn('l/place', [f'setblock {x} {y} {z} minecraft:chest' for x, y, z in CHESTS])
for n in (64, 128, 256):
    part = CHESTS[:n]
    fn(f'l/merge_{n}', [f'data merge block {x} {y} {z} {{Items:[],LootTable:"b740:chest"}}' for x, y, z in part])
    fn(f'l/replace_{n}', [f'loot replace block {x} {y} {z} container.0 27 loot b740:chest' for x, y, z in part])
    fn(f'l/insert_{n}', [f'loot insert {x} {y} {z} loot b740:chest' for x, y, z in part])
fn('l/far', 'data merge block 2000 -60 2000 {Items:[],LootTable:"b740:chest"}')
fn('l/later', 'schedule function b740:l/merge_64 40t')

# ---------------------------------------------------------------------------------------------------------------
# Q7 Dialogs as shops and votes.
w('data/b740/dialog/shop.json', {
    'type': 'minecraft:multi_action', 'title': {'text': 'Shop'},
    'body': [{'type': 'minecraft:plain_message', 'contents': ['You have ', {'score': {'name': '@s', 'objective': 'b740.coins'}}, ' coins.']},
             {'type': 'minecraft:item', 'item': {'id': 'minecraft:iron_sword'}, 'description': {'contents': {'text': '2 coins'}}}],
    'actions': [
        {'label': {'text': 'Iron sword (2 coins)'}, 'action': {'type': 'minecraft:run_command', 'command': 'trigger b740.buy set 1'}},
        {'label': {'text': 'Bread (1 iron)'}, 'action': {'type': 'minecraft:run_command', 'command': 'trigger b740.buy set 2'}},
    ],
    'exit_action': {'label': {'text': 'Close'}},
    'after_action': 'none', 'pause': False,
})
w('data/b740/dialog/vote.json', {
    'type': 'minecraft:multi_action', 'title': {'text': 'Rate this build'},
    'inputs': [{'type': 'minecraft:single_option', 'key': 'choice', 'label': {'text': 'Stars'}, 'options': [
        {'id': str(n), 'display': {'text': '*' * n}, **({'initial': True} if n == 3 else {})} for n in range(1, 6)]}],
    'actions': [{'label': {'text': 'Vote'}, 'action': {'type': 'minecraft:dynamic/run_command', 'template': 'trigger b740.vote set $(choice)'}}],
})
w('data/minecraft/tags/dialog/quick_actions.json', {'values': ['b740:vote']})
w('data/minecraft/tags/dialog/pause_screen_additions.json', {'values': ['b740:shop']})
fn('d/open', '''
scoreboard players enable @s b740.buy
dialog show @s b740:shop
''')
fn('d/open_inline', '''
scoreboard players enable @s b740.buy
dialog show @s {type:"minecraft:notice",title:{text:"Shop"},body:{type:"minecraft:plain_message",contents:["You have ",{score:{name:"@s",objective:"b740.coins"}}," coins (score text)."]}}
execute store result storage b740:shop coins int 1 run scoreboard players get @s b740.coins
function b740:d/open_macro with storage b740:shop
''')
fn('d/open_macro', '$dialog show @s {type:"minecraft:notice",title:{text:"Shop"},body:{type:"minecraft:plain_message",contents:"You have $(coins) coins (macro)."}}')
fn('db/tick', 'execute as @a[scores={b740.buy=1..}] run function b740:d/buy')
fn('d/buy', '''
execute if score @s b740.buy matches 1 unless score @s b740.coins matches 2.. run b740 log ["D not enough coins: ",{"selector":"@s"}]
execute if score @s b740.buy matches 1 if score @s b740.coins matches 2.. run function b740:d/buy_sword
execute if score @s b740.buy matches 2 store result score #have b740.t run clear @s minecraft:iron_ingot 0
execute if score @s b740.buy matches 2 if score #have b740.t matches 1.. run function b740:d/buy_bread
scoreboard players set @s b740.buy 0
scoreboard players enable @s b740.buy
''')
fn('d/buy_sword', '''
scoreboard players remove @s b740.coins 2
give @s minecraft:iron_sword
b740 log ["D bought a sword: ",{"selector":"@s"}," coins left ",{"score":{"name":"@s","objective":"b740.coins"}}]
''')
fn('d/buy_bread', '''
clear @s minecraft:iron_ingot 1
give @s minecraft:bread
b740 log ["D bought bread for iron: ",{"selector":"@s"}]
''')
fn('d/vote_open', '''
scoreboard players enable @a b740.vote
scoreboard players set @a b740.vote 0
dialog show @a b740:vote
''')
# A fair most-votes pick: each option compared with the best so far (strictly more wins; a tie keeps the first).
fn('d/tally', ['scoreboard players set #best b740.total 0', 'scoreboard players set #win b740.total 0'] + [
    f'execute store result score #o{n} b740.total if entity @a[scores={{b740.vote={n}}}]' for n in range(1, 6)] + sum([[
        f'execute if score #o{n} b740.total > #best b740.total run scoreboard players set #win b740.total {n}',
        f'execute if score #o{n} b740.total > #best b740.total run scoreboard players operation #best b740.total = #o{n} b740.total']
        for n in range(1, 6)], []) + [
    'b740 log ["D tally 1=",{"score":{"name":"#o1","objective":"b740.total"}}," 2=",{"score":{"name":"#o2","objective":"b740.total"}}," 3=",{"score":{"name":"#o3","objective":"b740.total"}}," 4=",{"score":{"name":"#o4","objective":"b740.total"}}," 5=",{"score":{"name":"#o5","objective":"b740.total"}}," winner=",{"score":{"name":"#win","objective":"b740.total"}}]',
])
fn('d/secret', log('D secret function ran'))

# ---------------------------------------------------------------------------------------------------------------
# Q8 Command blocks (x -40.., z 0..10, y -60).
def cb(kind, facing, cmd, auto, conditional=False, extra=''):
    block = {'impulse': 'command_block', 'chain': 'chain_command_block', 'repeat': 'repeating_command_block'}[kind]
    cmd_snbt = cmd.replace("'", "\\'")
    return f"minecraft:{block}[facing={facing},conditional={'true' if conditional else 'false'}]{{Command:'{cmd_snbt}',auto:{1 if auto else 0}b{extra}}}"


fn('k/build', [
    'fill -42 -61 -4 -28 -58 12 minecraft:air',
    'fill -42 -62 -4 -28 -62 12 minecraft:stone',
    f'setblock -40 -60 0 {cb("impulse", "east", log("A0 impulse"), False)}',
    f'setblock -39 -60 0 {cb("chain", "east", log("A1 chain"), True)}',
    f'setblock -38 -60 0 {cb("chain", "east", "execute if entity @e[tag=b740.nobody]", True)}',
    f'setblock -37 -60 0 {cb("chain", "east", log("A3 conditional after a failure (must not run)"), True, True)}',
    f'setblock -36 -60 0 {cb("chain", "east", log("A4 unconditional"), True)}',
    f'setblock -35 -60 0 {cb("chain", "east", log("A5 conditional after a success"), True, True)}',
    f'setblock -34 -60 0 {cb("chain", "north", log("A6 turns north"), True)}',
    f'setblock -34 -60 -1 {cb("chain", "north", log("A7 chain needing redstone (auto 0)"), False)}',
    # B: a conditional chain whose "behind" (opposite its facing) is not the block that ran before it.
    f'setblock -40 -60 4 {cb("impulse", "east", log("B0 impulse"), False)}',
    f'setblock -39 -60 4 {cb("chain", "up", log("B1 conditional facing up, ran after B0"), True, True)}',
    f'setblock -39 -61 4 {cb("impulse", "up", log("B2 below B1, never powered"), False, extra=",SuccessCount:0")}',
    # R: a repeating block with a chain, and the tick function's own line, to see the order within a tick.
    f'setblock -40 -60 8 {cb("repeat", "east", log("R0 repeat"), False)}',
    f'setblock -39 -60 8 {cb("chain", "east", log("R1 chain after repeat"), True)}',
])
fn('kt/tick', log('KT tick function'))

# ---------------------------------------------------------------------------------------------------------------
# Q9 A story by advancements (b740:story/...).
GUARD = {'type': 'minecraft:entity_properties', 'entity': 'this'}
def done(adv_id):
    return {**GUARD, 'predicate': {'minecraft:type_specific/player': {'advancements': {adv_id: True}}}}


adv('story/root', {'start': {'trigger': 'minecraft:impossible'}}, display={
    'icon': {'id': 'minecraft:writable_book'}, 'title': {'text': 'The lost key'},
    'description': {'text': 'A short story in this map'}, 'frame': 'task', 'show_toast': False, 'announce_to_chat': False,
    'background': 'minecraft:gui/advancements/backgrounds/stone'})
adv('story/talk', {'talk': {'trigger': 'minecraft:player_interacted_with_entity', 'conditions': {
    'player': done('b740:story/root'),
    'entity': {**GUARD, 'predicate': {'minecraft:nbt': '{Tags:["b740.anna"]}'}}}}},
    'b740:story/talk_reward', parent='b740:story/root', display={
    'icon': {'id': 'minecraft:player_head'}, 'title': {'text': 'Talk to Anna'}, 'description': {'text': 'She is by the well.'},
    'show_toast': True, 'announce_to_chat': False})
adv('story/tower', {'tower': {'trigger': 'minecraft:location', 'conditions': {'player': {**GUARD, 'predicate': {
    'minecraft:type_specific/player': {'advancements': {'b740:story/talk': True}},
    'minecraft:location': {'position': {'x': {'min': -20, 'max': -17}, 'y': {'min': -61, 'max': -55}, 'z': {'min': 50, 'max': 53}}}}}}}},
    'b740:story/tower_reward', parent='b740:story/talk', display={
    'icon': {'id': 'minecraft:stone_bricks'}, 'title': {'text': 'Climb the tower'}, 'description': {'text': 'North of the village.'},
    'announce_to_chat': False})
adv('story/key', {'key': {'trigger': 'minecraft:inventory_changed', 'conditions': {
    'player': done('b740:story/tower'),
    'items': [{'items': 'minecraft:tripwire_hook', 'predicates': {'minecraft:custom_data': '{b740_key:1b}'}}]}}},
    'b740:story/key_reward', parent='b740:story/tower', display={
    'icon': {'id': 'minecraft:tripwire_hook'}, 'title': {'text': 'Find the key'}, 'description': {'text': 'A secret step.'},
    'hidden': True, 'announce_to_chat': False})
adv('story/guard', {'guard': {'trigger': 'minecraft:player_killed_entity', 'conditions': {
    'player': done('b740:story/key'),
    'entity': {**GUARD, 'predicate': {'minecraft:nbt': '{Tags:["b740.guard"]}'}}}}},
    {'function': 'b740:story/guard_reward', 'experience': 50, 'loot': ['b740:story_reward']}, parent='b740:story/key', display={
    'icon': {'id': 'minecraft:iron_sword'}, 'title': {'text': 'Beat the guard'}, 'description': {'text': 'The end of the story.'},
    'frame': 'challenge', 'announce_to_chat': True})
# Without the guard condition: granted whether or not its parent is done.
adv('story/free', {'tower': {'trigger': 'minecraft:location', 'conditions': {'player': {**GUARD, 'predicate': {
    'minecraft:location': {'position': {'x': {'min': -20, 'max': -17}, 'y': {'min': -61, 'max': -55}, 'z': {'min': 50, 'max': 53}}}}}}}},
    parent='b740:story/talk', display={'icon': {'id': 'minecraft:stone'}, 'title': {'text': 'Unguarded step'},
    'description': {'text': 'No order check.'}, 'announce_to_chat': False, 'show_toast': False})
w('data/b740/loot_table/story_reward.json', {'type': 'minecraft:advancement_reward', 'pools': [
    {'rolls': 1, 'entries': [{'type': 'minecraft:item', 'name': 'minecraft:emerald'}]}]})
w('data/b740/dialog/story/anna_1.json', {'type': 'minecraft:notice', 'title': {'text': 'Anna'},
    'body': {'type': 'minecraft:plain_message', 'contents': {'text': 'Someone took the key to the old tower. Will you look?'}},
    'action': {'label': {'text': 'I will'}}})
fn('story/start', '''
advancement grant @s only b740:story/root start
b740 log ["S start ",{"selector":"@s"}]
''')
fn('story/talk_reward', '''
dialog show @s b740:story/anna_1
b740 log ["S talked: ",{"selector":"@s"}]
''')
fn('story/tower_reward', log(['S tower: ', {'selector': '@s'}]))
fn('story/key_reward', log(['S key: ', {'selector': '@s'}]))
fn('story/guard_reward', '''
title @s title {"text":"The end"}
b740 log ["S guard beaten: ",{"selector":"@s"}]
''')
fn('story/people', '''
kill @e[tag=b740.anna]
summon minecraft:interaction -15 -60 45 {Tags:["b740.anna"],width:1.0f,height:2.0f,response:1b}
summon minecraft:villager -12 -60 45 {Tags:["b740.anna","b740.annav"],NoAI:1b,Invulnerable:1b,Silent:1b,PersistenceRequired:1b,CustomName:{text:"Anna"},VillagerData:{profession:"minecraft:none",level:1,type:"minecraft:plains"}}
''')

# The structure for Q8 is written by the TypeScript spike (MSM's own structure lowering); see structure_cb.ts.
print('pack written to', out)
