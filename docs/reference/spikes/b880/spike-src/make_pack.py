# B880 spike: writes the throwaway data pack `b880` for one version (K35 to K45). Game logic is vanilla commands only;
# lines that start with `b880 ` (or run it after `execute ... run`) are the spike mod's own instrumentation (a log line
# with the game time) and are left out of the offline form check. Usage: python3 make_pack.py <26.3|26.4> <out dir>
import json, os, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nbtw

version, out = sys.argv[1], sys.argv[2]
DATA_VERSION = {'26.3': 5023, '26.4': 5127}[version]
FORMAT = {'26.3': (121, 0), '26.4': (126, 0)}[version]
shutil.rmtree(out, ignore_errors=True)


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
    w(f'data/b880/function/{path}.mcfunction', '\n'.join(l.strip() for l in body.strip('\n').split('\n') if l.strip()))


def adv(path, criteria, reward=None):
    a = {'criteria': criteria}
    if reward:
        a['rewards'] = {'function': reward}
    w(f'data/b880/advancement/{path}.json', a)


def structure(name, size, blocks, block_nbt=None):
    p = os.path.join(out, f'data/b880/structure/{name}.nbt')
    os.makedirs(os.path.dirname(p), exist_ok=True)
    nbtw.write(p, nbtw.template(DATA_VERSION, size, blocks, block_nbt))


def box(x, y, z, dx, dy, dz):
    return f'x={x},y={y},z={z},dx={dx},dy={dy},dz={dz}'


w('pack.mcmeta', {'pack': {'description': 'B880 spike', 'min_format': list(FORMAT), 'max_format': list(FORMAT),
                           'pack_format': FORMAT[0]}})
w('data/minecraft/tags/function/load.json', {'values': ['b880:load']})
w('data/minecraft/tags/function/tick.json', {'values': ['b880:tick']})

OBJ = {
    'b880.on': 'dummy', 'b880.t': 'dummy', 'b880.f': 'dummy', 'b880.fd': 'deathCount', 'b880.caps': 'dummy',
    'b880.h': 'dummy', 'b880.pts': 'dummy', 'b880.kit': 'trigger', 'b880.kitc': 'dummy', 'b880.m': 'dummy',
    'b880.money': 'dummy', 'b880.sell': 'trigger', 'b880.rank': 'dummy', 'b880.rankup': 'trigger', 'b880.isl': 'dummy',
    'b880.home': 'trigger', 'b880.left': 'minecraft.custom:minecraft.leave_game', 'b880.menu': 'minecraft.used:minecraft.carrot_on_a_stick',
    'b880.pick': 'trigger', 'b880.vote': 'trigger', 'b880.game': 'dummy',
}
CONST = [-1, 2, 3, 4, 8, 10, 20, 64, 100, 1000]
fn('load', [f'scoreboard objectives add {k} {v}' for k, v in OBJ.items()] + [
    f'scoreboard players set #{c} b880.t {c}' for c in CONST] + [
    'team add b880.red', 'team modify b880.red color red', 'team add b880.blue', 'team modify b880.blue color blue',
    'forceload add -48 -16 191 143',
    'forceload add 192 -16 431 143',
    'b880 log "LOAD"',
])
# The dispatcher: each question's tick runs only while its switch is on (set from the console).
TICKS = ['f', 'h', 'h3', 'hm', 'h1p', 'k', 'm', 's', 'sb', 'st', 'r', 'i', 'c', 'cp']
fn('tick', [f'execute if score #{t} b880.on matches 1 run function b880:{t}/tick' for t in TICKS])

# ---------------------------------------------------------------------------------------------------------------
# K35 The flag. Red's base at 10 -60 110, blue's at 40 -60 110; a banner block at each base; a 3 x 3 x 3 box takes or
# captures. #<team>.flag: 0 at home, 1 carried, 2 dropped. A carrier wears the banner (curse of vanishing, so it is not
# dropped at a death) and glows.
BASE = {'red': (10, 110), 'blue': (40, 110)}
OTHER = {'red': 'blue', 'blue': 'red'}
fn('f/setup', [f'setblock {x} -60 {z} minecraft:{t}_banner' for t, (x, z) in BASE.items()] + [
    'scoreboard players set #red.flag b880.f 0', 'scoreboard players set #blue.flag b880.f 0',
    'scoreboard players set #red b880.caps 0', 'scoreboard players set #blue b880.caps 0',
    'kill @e[type=minecraft:marker,tag=b880.drop]', 'kill @e[type=minecraft:item_display,tag=b880.drop]',
    'tag @a remove b880.carry_red', 'tag @a remove b880.carry_blue'])
tick = []
for t, (x, z) in BASE.items():
    o = OTHER[t]
    ox, oz = BASE[o]
    tick += [
        f'execute if score #{t}.flag b880.f matches 0 as @e[type=minecraft:player,team=b880.{o},{box(x - 1, -60, z - 1, 2, 2, 2)},limit=1] run function b880:f/take_{t}',
        f'execute as @a[tag=b880.carry_{t},scores={{b880.fd=1..}}] at @s run function b880:f/drop_{t}',
        f'execute if score #{o}.flag b880.f matches 0 as @e[type=minecraft:player,tag=b880.carry_{t},{box(ox - 1, -60, oz - 1, 2, 2, 2)}] run function b880:f/cap_{t}',
        f'execute as @e[type=minecraft:marker,tag=b880.drop_{t}] at @s run function b880:f/dropped_{t}',
        f'execute if score #{t}.flag b880.f matches 1 unless entity @a[tag=b880.carry_{t}] run function b880:f/left_{t}',
    ]
    fn(f'f/take_{t}', f'''
setblock {x} -60 {z} minecraft:air
scoreboard players set #{t}.flag b880.f 1
tag @s add b880.carry_{t}
scoreboard players set @s b880.fd 0
item replace entity @s armor.head with minecraft:{t}_banner[minecraft:enchantments={{"minecraft:vanishing_curse":1}}]
effect give @s minecraft:glowing infinite 0 true
tellraw @a [{{"selector":"@s"}},{{"text":" took the {t} flag."}}]
b880 log ["F take {t}: ",{{"selector":"@s"}}]
''')
    fn(f'f/drop_{t}', f'''
tag @s remove b880.carry_{t}
effect clear @s minecraft:glowing
scoreboard players set #{t}.flag b880.f 2
summon minecraft:marker ~ ~ ~ {{Tags:["b880.drop","b880.drop_{t}"]}}
summon minecraft:item_display ~ ~1 ~ {{Tags:["b880.drop","b880.drop_{t}_look"],item:{{id:"minecraft:{t}_banner",count:1}},billboard:"vertical"}}
scoreboard players set @e[type=minecraft:marker,tag=b880.drop_{t}] b880.t 0
tellraw @a [{{"selector":"@s"}},{{"text":" dropped the {t} flag."}}]
b880 log ["F drop {t} by ",{{"selector":"@s"}}]
''')
    fn(f'f/dropped_{t}', f'''
scoreboard players add @s b880.t 1
execute if entity @e[type=minecraft:player,team=b880.{t},distance=..1.5,gamemode=!spectator] run return run function b880:f/home_{t}
execute as @e[type=minecraft:player,team=b880.{o},distance=..1.5,gamemode=!spectator,limit=1] run return run function b880:f/retake_{t}
execute if score @s b880.t matches 300.. run function b880:f/home_{t}
''')
    fn(f'f/retake_{t}', f'''
kill @e[tag=b880.drop_{t}]
kill @e[tag=b880.drop_{t}_look]
function b880:f/take_{t}
''')
    fn(f'f/home_{t}', f'''
kill @e[tag=b880.drop_{t}]
kill @e[tag=b880.drop_{t}_look]
setblock {x} -60 {z} minecraft:{t}_banner
scoreboard players set #{t}.flag b880.f 0
tellraw @a {{"text":"The {t} flag is back at its base."}}
b880 log "F home {t}"
''')
    fn(f'f/cap_{t}', f'''
tag @s remove b880.carry_{t}
effect clear @s minecraft:glowing
item replace entity @s armor.head with minecraft:air
scoreboard players add #{o} b880.caps 1
setblock {x} -60 {z} minecraft:{t}_banner
scoreboard players set #{t}.flag b880.f 0
tellraw @a [{{"selector":"@s"}},{{"text":" captured the {t} flag."}}]
b880 log ["F capture {t} by ",{{"selector":"@s"}}," caps {o}=",{{"score":{{"name":"#{o}","objective":"b880.caps"}}}}]
''')
    fn(f'f/left_{t}', f'''
setblock {x} -60 {z} minecraft:{t}_banner
scoreboard players set #{t}.flag b880.f 0
tellraw @a {{"text":"The {t} flag's carrier left: the flag is back at its base."}}
b880 log "F carrier left: {t} home"
''')
# A player who comes back after leaving: still tagged and wearing the banner (what is kept is measured).
tick += ['execute as @a[scores={b880.left=1..}] run function b880:f/rejoined']
fn('f/rejoined', '''
b880 log ["F rejoined: ",{"selector":"@s"}]
scoreboard players set @s b880.left 0
execute if entity @s[tag=b880.carry_red] run b880 log "F rejoined still tagged carry_red"
tag @s remove b880.carry_red
tag @s remove b880.carry_blue
effect clear @s minecraft:glowing
item replace entity @s armor.head with minecraft:air
''')
fn('f/tick', tick)

# ---------------------------------------------------------------------------------------------------------------
# K36 The hill. Hills of 5 x 3 x 5 at 60, 70 and 80 -60 100. Every second: the only team on a hill scores a point;
# two teams on it score nothing. Route a: two counts a hill; route b: one pass over the players in the box.
HILLS = [(60, 100), (70, 100), (80, 100)]


def hill_lines(n, hx, hz):
    b = box(hx, -60, hz, 4, 2, 4)
    return [
        f'execute store result score #r{n} b880.h if entity @e[type=minecraft:player,team=b880.red,{b}]',
        f'execute store result score #b{n} b880.h if entity @e[type=minecraft:player,team=b880.blue,{b}]',
        f'execute if score #r{n} b880.h matches 1.. if score #b{n} b880.h matches 0 run scoreboard players add Red b880.pts 1',
        f'execute if score #b{n} b880.h matches 1.. if score #r{n} b880.h matches 0 run scoreboard players add Blue b880.pts 1',
    ]


fn('h/tick', ['scoreboard players add #h b880.t 1', 'execute if score #h b880.t matches 20.. run function b880:h/second'])
fn('h/second', ['scoreboard players set #h b880.t 0'] + hill_lines(0, *HILLS[0]) + [
    'execute if score #r0 b880.h matches 1.. if score #b0 b880.h matches 1.. run b880 log "H contested"'])
fn('h3/tick', ['scoreboard players add #h b880.t 1', 'execute if score #h b880.t matches 20.. run function b880:h3/second'])
fn('h3/second', ['scoreboard players set #h b880.t 0'] + sum([hill_lines(n, hx, hz) for n, (hx, hz) in enumerate(HILLS)], []))
# One pass: each player in the box marks their team.
fn('h1p/tick', ['scoreboard players add #h b880.t 1', 'execute if score #h b880.t matches 20.. run function b880:h1p/second'])
fn('h1p/second', [
    'scoreboard players set #h b880.t 0', 'scoreboard players set #r0 b880.h 0', 'scoreboard players set #b0 b880.h 0',
    f'execute as @e[type=minecraft:player,{box(60, -60, 100, 4, 2, 4)}] run function b880:h1p/mark',
    'execute if score #r0 b880.h matches 1 if score #b0 b880.h matches 0 run scoreboard players add Red b880.pts 1',
    'execute if score #b0 b880.h matches 1 if score #r0 b880.h matches 0 run scoreboard players add Blue b880.pts 1'])
fn('h1p/mark', ['execute if entity @s[team=b880.red] run scoreboard players set #r0 b880.h 1',
                'execute if entity @s[team=b880.blue] run scoreboard players set #b0 b880.h 1'])
# A hill that moves on a clock: its corner in storage, read by a macro each second; moved every 5 seconds.
fn('hm/tick', ['scoreboard players add #h b880.t 1', 'execute if score #h b880.t matches 20.. run function b880:hm/second'])
fn('hm/second', [
    'scoreboard players set #h b880.t 0', 'function b880:hm/count with storage b880:hill',
    'execute if score #r0 b880.h matches 1.. if score #b0 b880.h matches 0 run scoreboard players add Red b880.pts 1',
    'execute if score #b0 b880.h matches 1.. if score #r0 b880.h matches 0 run scoreboard players add Blue b880.pts 1',
    'scoreboard players add #hmove b880.t 1', 'execute if score #hmove b880.t matches 5.. run function b880:hm/move'])
fn('hm/count', [
    '$execute store result score #r0 b880.h if entity @e[type=minecraft:player,team=b880.red,x=$(x),y=-60,z=$(z),dx=4,dy=2,dz=4]',
    '$execute store result score #b0 b880.h if entity @e[type=minecraft:player,team=b880.blue,x=$(x),y=-60,z=$(z),dx=4,dy=2,dz=4]'])
fn('hm/move', [
    'scoreboard players set #hmove b880.t 0',
    'execute store result score #hx b880.t run data get storage b880:hill x',
    'scoreboard players add #hx b880.t 10',
    'execute if score #hx b880.t matches 81.. run scoreboard players set #hx b880.t 60',
    'execute store result storage b880:hill x int 1 run scoreboard players get #hx b880.t',
    'b880 log ["HM the hill moved to x=",{"nbt":"x","storage":"b880:hill"}]'])
fn('h/setup', ['data merge storage b880:hill {x:60,z:100}', 'scoreboard players set Red b880.pts 0', 'scoreboard players set Blue b880.pts 0',
               'scoreboard players display name Red b880.pts {"text":"Red team","color":"red"}',
               'scoreboard objectives setdisplay sidebar b880.pts', 'scoreboard players set #h b880.t 0'] +
   [f'fill {hx} -61 {hz} {hx + 4} -61 {hz + 4} minecraft:gold_block' for hx, hz in HILLS])

# ---------------------------------------------------------------------------------------------------------------
# K38 Choosing a kit: a dialog whose buttons run /trigger; the choice kept on a score; given at "player in"; a
# default for a player who chose nothing.
w('data/b880/dialog/kits.json', {
    'type': 'minecraft:multi_action', 'title': {'text': 'Choose a kit'},
    'body': [{'type': 'minecraft:plain_message', 'contents': {'text': 'Pick what you fight with this round.'}}],
    'actions': [{'label': {'text': n}, 'action': {'type': 'minecraft:run_command', 'command': f'trigger b880.kit set {i}'}}
                for i, n in ((1, 'Sword'), (2, 'Bow'), (3, 'Axe'))],
    'exit_action': {'label': {'text': 'Keep my kit'}},
})
fn('k/open', ['scoreboard players set @s b880.kit 0', 'scoreboard players enable @s b880.kit', 'dialog show @s b880:kits'])
fn('k/tick', 'execute as @a[scores={b880.kit=1..3}] run function b880:k/chose')
fn('k/chose', '''
scoreboard players operation @s b880.kitc = @s b880.kit
scoreboard players set @s b880.kit 0
scoreboard players enable @s b880.kit
b880 log ["K chose ",{"selector":"@s"}," kit ",{"score":{"name":"@s","objective":"b880.kitc"}}]
''')
fn('k/give', '''
clear @s
execute if score @s b880.kitc matches 1 run item replace entity @s hotbar.0 with minecraft:iron_sword
execute if score @s b880.kitc matches 2 run item replace entity @s hotbar.0 with minecraft:bow
execute if score @s b880.kitc matches 2 run item replace entity @s hotbar.1 with minecraft:arrow 16
execute if score @s b880.kitc matches 3 run item replace entity @s hotbar.0 with minecraft:iron_axe
execute unless score @s b880.kitc matches 1..3 run item replace entity @s hotbar.0 with minecraft:wooden_sword
execute unless score @s b880.kitc matches 1..3 run b880 log ["K default kit for ",{"selector":"@s"}]
''')

# ---------------------------------------------------------------------------------------------------------------
# K39 Mines. A at 200 -60 0 (16 cubed), B at 240 -60 0 (32 cubed), the exits west of each; F is 3000 blocks away (not
# loaded). Four ways to refill with a weighted mix (about 10 % coal ore and 5 % iron ore in stone).
MINES = {'a': (200, -60, 0, 16, (198, -60, 8)), 'b': (240, -60, 0, 32, (238, -60, 16)), 'f': (3000, -60, 3000, 16, (2998, -60, 3008))}
JIG = {'name': ('string', 'b880:start'), 'target': ('string', 'minecraft:empty'), 'pool': ('string', 'minecraft:empty'),
       'final_state': ('string', 'minecraft:stone'), 'joint': ('string', 'rollable'), 'selection_priority': ('int', 0),
       'placement_priority': ('int', 0), 'id': ('string', 'minecraft:jigsaw')}
for n in (16, 32):
    full = {(x, y, z): ('minecraft:stone', {}) for x in range(n) for y in range(n) for z in range(n)}
    structure(f'stone{n}', (n, n, n), full)
    jig = dict(full)
    jig[(0, 0, 0)] = ('minecraft:jigsaw', {'orientation': 'down_east'})
    structure(f'stone{n}_jig', (n, n, n), jig, {(0, 0, 0): ('compound', JIG)})
    structure(f'coal{n}', (n, n, n), {k: ('minecraft:coal_ore', {}) for k in full})
    structure(f'iron{n}', (n, n, n), {k: ('minecraft:iron_ore', {}) for k in full})
w('data/b880/worldgen/processor_list/mine_mix.json', {'processors': [{'processor_type': 'minecraft:rule', 'rules': [
    {'input_predicate': {'predicate_type': 'minecraft:random_block_match', 'block': 'minecraft:stone', 'probability': 0.05},
     'location_predicate': {'predicate_type': 'minecraft:always_true'}, 'output_state': 'minecraft:iron_ore'},
    {'input_predicate': {'predicate_type': 'minecraft:random_block_match', 'block': 'minecraft:stone', 'probability': 0.105},
     'location_predicate': {'predicate_type': 'minecraft:always_true'}, 'output_state': 'minecraft:coal_ore'}]}]})
for n in (16, 32):
    for j in ('', '_jig'):
        w(f'data/b880/worldgen/template_pool/mine{n}{j}.json', {'fallback': 'minecraft:empty', 'elements': [{'weight': 1, 'element': {
            'element_type': 'minecraft:single_pool_element', 'location': f'b880:stone{n}{j}', 'processors': 'b880:mine_mix',
            'projection': 'rigid'}}]})
w('data/b880/worldgen/feature/coal_vein.json', {'type': 'minecraft:ore',
    'size': 17, 'discard_chance_on_air_exposure': 0.0, 'targets': [
        {'target': {'predicate_type': 'minecraft:block_match', 'block': 'minecraft:stone'}, 'state': 'minecraft:coal_ore'}]})
w('data/b880/worldgen/feature/iron_vein.json', {'type': 'minecraft:ore',
    'size': 9, 'discard_chance_on_air_exposure': 0.0, 'targets': [
        {'target': {'predicate_type': 'minecraft:block_match', 'block': 'minecraft:stone'}, 'state': 'minecraft:iron_ore'}]})
for m, (x, y, z, n, (ex, ey, ez)) in MINES.items():
    x2, y2, z2 = x + n - 1, y + n - 1, z + n - 1
    fn(f'm/out_{m}', f'tp @e[type=minecraft:player,{box(x, y, z, n - 1, n - 1, n - 1)}] {ex} {ey} {ez}')
    # (a) a jigsaw pool of one piece whose processor list swaps stone by chance (with and without a jigsaw block)
    fn(f'm/jig_{m}', [f'function b880:m/out_{m}', f'place jigsaw b880:mine{n} b880:start 1 {x} {y} {z}'])
    fn(f'm/jigj_{m}', [f'function b880:m/out_{m}', f'fill {x} {y} {z} {x2} {y2} {z2} minecraft:air' if n <= 32 else '',
                       f'place jigsaw b880:mine{n}_jig b880:start 1 {x} {y} {z}'])
    # (b) fill with stone, then ore veins placed by a configured feature (a fixed grid of veins)
    step = 5 if n == 16 else 6
    veins = [(x + i, y + j, z + k) for i in range(2, n - 1, step) for j in range(2, n - 1, step) for k in range(2, n - 1, step)]
    fn(f'm/feat_{m}', [f'function b880:m/out_{m}', f'fill {x} {y} {z} {x2} {y2} {z2} minecraft:stone'] +
       [f'place feature b880:{"iron_vein" if q % 3 == 2 else "coal_vein"} {a} {b} {c}' for q, (a, b, c) in enumerate(veins)])
    # (c) fill with stone, then small boxes of ore at random places (a macro a box)
    nbox = {16: 26, 32: 205}[n]
    fn(f'm/rand_{m}', [f'function b880:m/out_{m}', f'fill {x} {y} {z} {x2} {y2} {z2} minecraft:stone'] +
       [f'function b880:m/rand_one_{m} {{ore:"{"iron_ore" if q % 3 == 2 else "coal_ore"}"}}' for q in range(nbox)])
    fn(f'm/rand_one_{m}', [
        f'execute store result storage b880:m x int 1 run random value {x}..{x2 - 1}',
        f'execute store result storage b880:m y int 1 run random value {y}..{y2 - 1}',
        f'execute store result storage b880:m z int 1 run random value {z}..{z2 - 1}',
        '$data modify storage b880:m ore set value "$(ore)"',
        'function b880:m/rand_fill with storage b880:m'])
    # (d) fill with stone, then the same box of ore placed with an integrity (each block kept by chance) and a rolled seed
    fn(f'm/integ_{m}', [f'function b880:m/out_{m}', f'fill {x} {y} {z} {x2} {y2} {z2} minecraft:stone',
                        'execute store result storage b880:m seed int 1 run random value 1..2000000000',
                        f'function b880:m/integ_place_{m} with storage b880:m'])
    fn(f'm/integ_place_{m}', [f'$place template b880:coal{n} {x} {y} {z} none none 0.105 $(seed)',
                              f'$place template b880:iron{n} {x} {y} {z} none none 0.05 $(seed)'])
    # how much was mined: air in the box turned to cave air, counted (cave air is still air to a player)
    fn(f'm/count_{m}', [f'execute store result score #mined_{m} b880.m run fill {x} {y} {z} {x2} {y2} {z2} minecraft:cave_air replace minecraft:air',
                        f'scoreboard players operation #total_{m} b880.m += #mined_{m} b880.m'])
    fn(f'm/ifblocks_{m}', [f'execute store result score #same_{m} b880.m if blocks {x} {y} {z} {x2} {y2} {z2} {x} {y + 100} {z} all',
                           f'b880 log ["M if blocks {m}: ",{{"score":{{"name":"#same_{m}","objective":"b880.m"}}}}]'])
fn('m/rand_fill', '$fill $(x) $(y) $(z) $(x) $(y) $(z) minecraft:$(ore)')
# The mine's tick: every second count what was mined; refill at half mined or after 60 seconds.
fn('m/tick', ['scoreboard players add #m b880.t 1', 'execute if score #m b880.t matches 20.. run function b880:m/second'])
fn('m/second', [
    'scoreboard players set #m b880.t 0', 'scoreboard players add #clock_a b880.m 1', 'function b880:m/count_a',
    'execute if score #total_a b880.m matches 2048.. run function b880:m/refill_a',
    'execute if score #clock_a b880.m matches 60.. run function b880:m/refill_a'])
fn('m/refill_a', [
    'b880 log ["M refill a: mined=",{"score":{"name":"#total_a","objective":"b880.m"}}," clock=",{"score":{"name":"#clock_a","objective":"b880.m"}}]',
    'function b880:m/integ_a', 'scoreboard players set #total_a b880.m 0', 'scoreboard players set #clock_a b880.m 0',
    'tellraw @a {"text":"Mine A was filled again."}'])

# ---------------------------------------------------------------------------------------------------------------
# K40 Selling: what a player holds of the priced items is taken and paid. Prices: cobblestone 1, coal 4, raw iron 8,
# stone 1. Route a: one line an item; route b: a macro over a price list in storage.
PRICES = [('minecraft:cobblestone', 1), ('minecraft:stone', 1), ('minecraft:coal', 4), ('minecraft:raw_iron', 8)]
lines = ['scoreboard players set #got b880.t 0']
for item, price in PRICES:
    lines.append(f'execute store result score #n b880.t run clear @s {item}')
    if price != 1:
        lines.append(f'scoreboard players operation #n b880.t *= #{price} b880.t')
    lines.append('scoreboard players operation #got b880.t += #n b880.t')
lines += ['scoreboard players operation @s b880.money += #got b880.t',
          'execute if score #got b880.t matches 1.. run tellraw @s [{"text":"Sold for "},{"score":{"name":"#got","objective":"b880.t"}},{"text":"."}]',
          'execute if score #got b880.t matches 1.. run b880 log ["S sold ",{"selector":"@s"}," for ",{"score":{"name":"#got","objective":"b880.t"}}," money ",{"score":{"name":"@s","objective":"b880.money"}}]']
fn('s/sell', lines)
fn('s/setup_prices', 'data modify storage b880:prices list set value ' + json.dumps([{'item': i, 'price': p} for i, p in PRICES]).replace('"item"', 'item').replace('"price"', 'price'))
fn('s/sell_m', ['scoreboard players set #got b880.t 0', 'data modify storage b880:tmp list set from storage b880:prices list',
                'function b880:s/sell_m_next', 'scoreboard players operation @s b880.money += #got b880.t'])
fn('s/sell_m_next', ['function b880:s/sell_m_one with storage b880:tmp list[0]', 'data remove storage b880:tmp list[0]',
                     'execute if data storage b880:tmp list[0] run function b880:s/sell_m_next'])
fn('s/sell_m_one', ['$execute store result score #n b880.t run clear @s $(item)', '$scoreboard players set #p b880.t $(price)',
                    'scoreboard players operation #n b880.t *= #p b880.t', 'scoreboard players operation #got b880.t += #n b880.t'])
# By /trigger, by walking into the sell area (300 -60 0), by a hit or a use on the trader's box (305 -60 0).
fn('s/tick', [
    'execute as @a[scores={b880.sell=1..}] run function b880:s/by_trigger',
    f'execute as @e[type=minecraft:player,{box(300, -60, 0, 2, 2, 2)}] run function b880:s/sell',
    'execute as @e[type=minecraft:interaction,tag=b880.seller] if data entity @s interaction run function b880:s/trader_used',
    'execute as @e[type=minecraft:interaction,tag=b880.seller] if data entity @s attack run function b880:s/trader_hit'])
fn('s/by_trigger', ['scoreboard players set @s b880.sell 0', 'scoreboard players enable @s b880.sell', 'function b880:s/sell'])
fn('s/trader_used', ['execute on target run function b880:s/sell', 'data remove entity @s interaction'])
fn('s/trader_hit', ['execute on attacker run function b880:s/sell', 'data remove entity @s attack'])
fn('s/setup', [
    'fill 300 -61 0 302 -61 2 minecraft:emerald_block', 'kill @e[tag=b880.seller]', 'kill @e[tag=b880.sellerv]',
    'summon minecraft:villager 305.5 -60 0.5 {Tags:["b880.sellerv"],NoAI:1b,Silent:1b,Invulnerable:1b,PersistenceRequired:1b,VillagerData:{profession:"minecraft:none",level:1,type:"minecraft:plains"}}',
    'summon minecraft:interaction 305.5 -60 0.5 {Tags:["b880.seller"],width:1.0f,height:2.0f,response:1b}',
    'scoreboard players enable @a b880.sell', 'function b880:s/setup_prices'])
# Money shown three ways: the sidebar, under the name, and on the action bar (sent again each second).
fn('sb/tick', ['scoreboard players add #sb b880.t 1', 'execute if score #sb b880.t matches 20.. run function b880:sb/second'])
fn('sb/second', ['scoreboard players set #sb b880.t 0',
                 'execute as @a run title @s actionbar [{"text":"Money: "},{"score":{"name":"@s","objective":"b880.money"}}]'])
fn('st/tick', 'title @a actionbar [{"text":"Money (as the server): "},{"score":{"name":"@s","objective":"b880.money"}}]')

# ---------------------------------------------------------------------------------------------------------------
# K41 Ranks: /trigger rankup at a price a rank (A 0, B 100, C 250, Free 500); the rank a score; shown under the name by a
# fixed number format; mine B closed below rank B.
RANKS = [('A', 0, 'gray'), ('B', 100, 'aqua'), ('C', 250, 'gold'), ('Free', 500, 'green')]
lines = []
for i in range(1, len(RANKS)):
    lines.append(f'execute if score @s b880.rank matches {i - 1} if score @s b880.money matches {RANKS[i][1]}.. run return run function b880:r/to_{i}')
lines += ['execute if score @s b880.rank matches 3 run return run tellraw @s {"text":"You are free already."}',
          'tellraw @s {"text":"Not enough money for the next rank."}', 'b880 log ["R refused: ",{"selector":"@s"}]']
fn('r/up', lines)
for i in range(1, len(RANKS)):
    name, price, colour = RANKS[i]
    fn(f'r/to_{i}', [f'scoreboard players remove @s b880.money {price}', f'scoreboard players set @s b880.rank {i}',
                     f'scoreboard players display numberformat @s b880.rank fixed {{"text":"Rank {name}","color":"{colour}"}}',
                     f'tellraw @a [{{"selector":"@s"}},{{"text":" is now rank {name}."}}]',
                     f'b880 log ["R rank up ",{{"selector":"@s"}}," to {name}, money ",{{"score":{{"name":"@s","objective":"b880.money"}}}}]'] +
       (['tp @s 320 -60 40', 'title @s title {"text":"You are free!"}', 'b880 log ["R free: ",{"selector":"@s"}]'] if name == 'Free' else []))
fn('r/tick', [
    'execute as @a[scores={b880.rankup=1..}] run function b880:r/by_trigger',
    f'execute as @e[type=minecraft:player,{box(240, -60, 0, 31, 31, 31)},scores={{b880.rank=..0}}] run function b880:r/kick'])
fn('r/by_trigger', ['scoreboard players set @s b880.rankup 0', 'scoreboard players enable @s b880.rankup', 'function b880:r/up'])
fn('r/kick', ['tp @s 238 -60 16', 'tellraw @s {"text":"Mine B is for rank B and up."}', 'b880 log ["R kicked from mine B: ",{"selector":"@s"}]'])
fn('r/setup', ['scoreboard players enable @a b880.rankup', 'scoreboard objectives setdisplay below_name b880.rank',
               'execute as @a unless score @s b880.rank matches 0.. run scoreboard players set @s b880.rank 0',
               'scoreboard players display numberformat @a b880.rank fixed {"text":"Rank A","color":"gray"}'])

# ---------------------------------------------------------------------------------------------------------------
# K43 An island each: the next free place on a grid (origin 1000 100 1000, 64 apart, 4 a row), placed in a chunk that
# nobody has loaded (kept while placing), remembered on a score, the spawn point set; /trigger home.
isl = {(x, y, z): ('minecraft:dirt' if y < 2 else 'minecraft:grass_block', {}) for x in range(7) for y in range(3) for z in range(7)}
isl[(3, 3, 3)] = ('minecraft:oak_log', {'axis': 'y'})
structure('island', (7, 4, 7), isl)
fn('i/coords', [
    'scoreboard players operation #k b880.t = @s b880.isl', 'scoreboard players remove #k b880.t 1',
    'scoreboard players operation #c b880.t = #k b880.t', 'scoreboard players operation #c b880.t %= #4 b880.t',
    'scoreboard players operation #r b880.t = #k b880.t', 'scoreboard players operation #r b880.t /= #4 b880.t',
    'scoreboard players operation #c b880.t *= #64 b880.t', 'scoreboard players operation #r b880.t *= #64 b880.t',
    'execute store result storage b880:isl x int 1 run scoreboard players add #c b880.t 1000',
    'execute store result storage b880:isl z int 1 run scoreboard players add #r b880.t 1000',
    'execute store result storage b880:isl sx int 1 run scoreboard players add #c b880.t 3',
    'execute store result storage b880:isl sz int 1 run scoreboard players add #r b880.t 3'])
fn('i/give', ['execute if score @s b880.isl matches 1.. run return run function b880:i/home',
              'scoreboard players add #next b880.isl 1', 'scoreboard players operation @s b880.isl = #next b880.isl',
              'function b880:i/coords', 'function b880:i/at with storage b880:isl'])
fn('i/at', [
    '$execute unless loaded $(sx) 100 $(sz) run b880 log "I not loaded before: $(x) $(z)"',
    '$forceload add $(x) $(z)',
    '$execute if loaded $(sx) 100 $(sz) run b880 log "I loaded after forceload add (same tick)"',
    '$place template b880:island $(x) 100 $(z)',
    '$execute if block $(sx) 103 $(sz) minecraft:oak_log run b880 log "I placed in the same tick at $(x) $(z)"',
    '$forceload remove $(x) $(z)',
    '$spawnpoint @s $(sx) 104 $(sz)',
    '$tp @s $(sx) 104 $(sz)',
    'b880 log ["I island ",{"score":{"name":"@s","objective":"b880.isl"}}," for ",{"selector":"@s"}]'])
fn('i/home', ['function b880:i/coords', 'function b880:i/tp with storage b880:isl'])
fn('i/tp', ['$tp @s $(sx) 104 $(sz)', 'b880 log ["I home: ",{"selector":"@s"}]'])
fn('i/noload', ['$place template b880:island $(x) 100 $(z)',
                '$execute if block $(sx) 103 $(sz) minecraft:oak_log run b880 log "I placed without forceload"',
                '$execute unless block $(sx) 103 $(sz) minecraft:oak_log run b880 log "I not placed without forceload"'])
fn('i/tick', ['execute as @a[scores={b880.home=1..}] run function b880:i/by_trigger',
              'execute as @a[tag=b880.islander] unless score @s b880.isl matches 1.. run function b880:i/give'])
fn('i/by_trigger', ['scoreboard players set @s b880.home 0', 'scoreboard players enable @s b880.home', 'function b880:i/home'])
# An island a team: the team's holder keeps the island; a player takes their team's.
fn('i/team', ['execute if entity @s[team=b880.red] unless score #red b880.isl matches 1.. run function b880:i/team_new_red',
              'execute if entity @s[team=b880.red] run scoreboard players operation @s b880.isl = #red b880.isl',
              'function b880:i/coords', 'function b880:i/tp with storage b880:isl'])
fn('i/team_new_red', ['scoreboard players add #next b880.isl 1', 'scoreboard players operation #red b880.isl = #next b880.isl',
                      'scoreboard players operation @s b880.isl = #red b880.isl', 'function b880:i/coords', 'function b880:i/at with storage b880:isl'])

# ---------------------------------------------------------------------------------------------------------------
# K45 Choosing a game (the parts that do not need the games): pads (three 3 x 3 pads at 400, 410, 420 -60 0), a menu (a
# carrot on a stick that looks like a compass, kept in the last hotbar slot), a vote, in order.
MENU_ITEM = 'minecraft:carrot_on_a_stick[minecraft:item_model="minecraft:compass",minecraft:item_name={"text":"Choose a game"},minecraft:custom_data={b880_menu:1b}]'
w('data/b880/dialog/games.json', {
    'type': 'minecraft:multi_action', 'title': {'text': 'Choose a game'},
    'actions': [{'label': {'text': n}, 'action': {'type': 'minecraft:run_command', 'command': f'trigger b880.pick set {i}'}}
                for i, n in ((1, 'Spleef'), (2, 'Parkour'), (3, 'Lifesteal'))],
})
w('data/b880/dialog/vote.json', {
    'type': 'minecraft:multi_action', 'title': {'text': 'Vote for the next game'},
    'inputs': [{'type': 'minecraft:single_option', 'key': 'choice', 'label': {'text': 'Game'}, 'options': [
        {'id': str(i), 'display': {'text': n}, **({'initial': True} if i == 1 else {})} for i, n in ((1, 'Spleef'), (2, 'Parkour'), (3, 'Lifesteal'))]}],
    'actions': [{'label': {'text': 'Vote'}, 'action': {'type': 'minecraft:dynamic/run_command', 'template': 'trigger b880.vote set $(choice)'}}],
})
PADS = [(400, 0), (410, 0), (420, 0)]
fn('cp/tick', ['scoreboard players add #cp b880.t 1', 'execute if score #cp b880.t matches 20.. run function b880:cp/second'])
fn('cp/second', ['scoreboard players set #cp b880.t 0'] +
   [f'execute store result score #pad{i + 1} b880.game if entity @e[type=minecraft:player,{box(x, -60, z, 2, 1, 2)}]' for i, (x, z) in enumerate(PADS)] + [
    'scoreboard players set #best b880.game 0', 'scoreboard players set #chosen b880.game 0'] + sum([[
        f'execute if score #pad{i} b880.game > #best b880.game run scoreboard players set #chosen b880.game {i}',
        f'execute if score #pad{i} b880.game > #best b880.game run scoreboard players operation #best b880.game = #pad{i} b880.game'] for i in (1, 2, 3)], []) + [
    'execute if score #best b880.game matches 2.. run b880 log ["CP chosen by pads: game ",{"score":{"name":"#chosen","objective":"b880.game"}}]'])
fn('c/tick', ['execute as @a[scores={b880.menu=1..}] run function b880:c/menu',
              'execute as @a[scores={b880.pick=1..3}] run function b880:c/picked',
              f'execute as @a unless items entity @s hotbar.8 minecraft:carrot_on_a_stick[minecraft:custom_data~{{b880_menu:1b}}] run item replace entity @s hotbar.8 with {MENU_ITEM}',
              'kill @e[type=minecraft:item,nbt={Item:{components:{"minecraft:custom_data":{b880_menu:1b}}}}]'])
fn('c/menu', ['scoreboard players set @s b880.menu 0', 'scoreboard players enable @s b880.pick', 'dialog show @s b880:games',
              'b880 log ["C menu opened by ",{"selector":"@s"}]'])
fn('c/picked', ['scoreboard players operation #chosen b880.game = @s b880.pick', 'scoreboard players set @s b880.pick 0',
                'b880 log ["C picked by ",{"selector":"@s"},": game ",{"score":{"name":"#chosen","objective":"b880.game"}}]'])
fn('c/vote_open', ['scoreboard players set @a b880.vote 0', 'scoreboard players enable @a b880.vote', 'dialog show @a b880:vote'])
fn('c/vote_count', ['scoreboard players set #best b880.game 0', 'scoreboard players set #chosen b880.game 1'] + sum([[
    f'execute store result score #v{i} b880.game if entity @a[scores={{b880.vote={i}}}]',
    f'execute if score #v{i} b880.game > #best b880.game run scoreboard players set #chosen b880.game {i}',
    f'execute if score #v{i} b880.game > #best b880.game run scoreboard players operation #best b880.game = #v{i} b880.game'] for i in (1, 2, 3)], []) + [
    'b880 log ["C vote: game ",{"score":{"name":"#chosen","objective":"b880.game"}}," with ",{"score":{"name":"#best","objective":"b880.game"}}]'])
fn('c/in_order', ['scoreboard players add #order b880.game 1', 'execute if score #order b880.game matches 4.. run scoreboard players set #order b880.game 1',
                  'scoreboard players operation #chosen b880.game = #order b880.game',
                  'b880 log ["C in order: game ",{"score":{"name":"#chosen","objective":"b880.game"}}]'])
# The compass itself found by use: an advancement on using an item; a plain compass cannot be used, a compass made
# usable by a consumable component can.
adv('c/compass_use', {'c': {'trigger': 'minecraft:using_item', 'conditions': {'item': {'items': 'minecraft:compass'}}}}, 'b880:c/compass_used')
fn('c/compass_used', ['advancement revoke @s only b880:c/compass_use', 'b880 log ["C compass used (advancement): ",{"selector":"@s"}]'])
fn('c/pads', [f'fill {x} -61 {z} {x + 2} -61 {z + 2} minecraft:{b}_wool' for (x, z), b in zip(PADS, ('white', 'lime', 'red'))])
fn('s/bench_give', ['clear @s', 'give @s minecraft:cobblestone 64', 'give @s minecraft:coal 10', 'give @s minecraft:raw_iron 5'])
fn('s/bench_full', ['function b880:s/bench_give', 'function b880:s/sell'])
fn('s/bench_full_m', ['function b880:s/bench_give', 'function b880:s/sell_m'])
