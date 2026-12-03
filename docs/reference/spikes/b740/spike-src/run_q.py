# B740 spike: runs the questions K22 to K30 on one version's Fabric dedicated server with the spike mod and the `b740`
# pack. Usage: python3 run_q.py <26.3|26.4> [group ...]; writes results/server-<version>[-groups].json (console lines
# kept per scenario, noise dropped). Groups: H R M P C L D K S.
import json, os, re, sys, time
import srv

V = sys.argv[1]
ONLY = sys.argv[2:]
OUT = f'{srv.S}/results'
os.makedirs(OUT, exist_ok=True)
NOISE = re.compile(r"Saving chunks|Can't keep up|MARK\d+X|Saving the game|All dimensions are saved|Saved the game|logged in with entity id|^\s+at |StacklessClosedChannelException|Failed to deliver packet|B740SEE \S+ chat \S+ (joined|left) the game|Sprint|sprint")
results = {'version': V, 'scenarios': {}}
s = srv.Server(V, packs={'b740': f'{srv.S}/packs/{V}/b740'})
results['start_seconds'] = s.start_seconds
results['startup_errors'] = s.errors
JOINED = set()


def run(name, steps):
    """steps: commands; 'T<n>' runs n ticks; '#text' is a note kept in the record."""
    if ONLY and name[0] not in ONLY and name != 'setup':
        return
    i0 = len(s.lines)
    rec = []
    for st in steps:
        if st.startswith('NEED '):
            for n in st.split()[1:]:
                if n not in JOINED:
                    s.cmd(f'b740 join {n}')
                    s.cmd(f'tp {n} 0.5 -60 -80.5')
                    JOINED.add(n)
                    rec.append(f'> b740 join {n}')
            continue
        if st.startswith('b740 join '):
            JOINED.add(st.split()[2])
        if st.startswith('#'):
            rec.append(st)
        elif re.fullmatch(r'T\d+', st):
            s.ticks(int(st[1:]))
            rec.append(st)
        else:
            s.cmd(st)
            rec.append('> ' + st)
    time.sleep(0.3)
    lines = [srv.strip(l) for l in s.lines[i0:] if not NOISE.search(l)]
    results['scenarios'][name] = {'steps': rec, 'console': lines}
    json.dump(results, open(f'{OUT}/server-{V}' + ('-' + ''.join(ONLY) if ONLY else '') + '.json', 'w'), indent=1)
    print(f'--- {name}: {len(lines)} lines', flush=True)


def join(names, x=0, y=-60, z=-40):
    out = []
    for i, n in enumerate(names):
        out += [f'b740 join {n}', f'tp {n} {x + i * 2 + 0.5} {y} {z + 0.5}']
    return out


def on(q, v=1):
    return f'scoreboard players set #{q} b740.on {v}'


P = [f'P{i:02d}' for i in range(1, 25)]
H = [f'H{i:02d}' for i in range(1, 17)]
BD = [f'Bd{i}' for i in range(1, 9)]

run('setup', [
    'gamerule spawn_monsters false', 'gamerule spawn_mobs false', 'kill @e[type=minecraft:slime]', 'gamerule show_death_messages true',
    'difficulty normal', 'gamerule max_entity_cramming 0', 'gamerule command_blocks_work', 'gamerule max_command_sequence_length', 'gamerule show_advancement_messages',
    'function b740:r/arena', 'function b740:r/sand', 'function b740:p/arena', 'function b740:c/arena', 'function b740:c/cps',
    'function b740:l/place', 'function b740:story/people', 'T5'])

# ---------------------------------------------------------------- Q1 the disguise
run('H1_look', ['b740 join Sam', 'team join b740.seek Sam', 'tp Sam 6.5 -60 4.5', 'b740 watch Sam 1'] + join(H[:1], 0, -60, 10) + ['T2',
    '# H01 becomes a hider: what Sam is told', 'execute as H01 run function b740:h/setup', 'T2',
    '# a helmet and a held stick on the hider reach Sam', 'item replace entity H01 armor.head with minecraft:iron_helmet',
    'item replace entity H01 weapon.mainhand with minecraft:stick', 'T2', 'clear H01', 'T2',
    'b740 ent b740.disg', 'b740 ent b740.catch', 'b740 pinfo H01 Sam',
    '# a hider teammate (seeFriendlyInvisibles)', 'b740 join H02', 'tp H02 2.5 -60 12.5', 'team join b740.hide H02', 'b740 pinfo H01 H02', 'team leave H02',
    'b740 watch Sam 0'])
run('H2_follow', [on('h1'), 'b740 walk H01 0.25 0', 'T3', 'b740 info H01', 'data get entity @e[type=minecraft:block_display,tag=b740.disg,limit=1] Pos',
    'data get entity @e[type=minecraft:interaction,tag=b740.catch,limit=1] Pos', 'b740 halt', on('h1', 0),
    '# same tick: the display at the hider after the follow', 'tp H01 10.5 -60 10.5', 'function b740:h1/tick',
    'data get entity @e[type=minecraft:block_display,tag=b740.disg,limit=1] Pos'])
run('H3_found', [on('hc'), on('h1'), 'tp Sam 12.5 -60 10.5', 'b740 attack Sam b740.catch', 'T2', 'b740 interact Sam b740.catch', 'T2',
    '# a hit on the invisible hider itself', 'tag H01 add b740.h01', 'b740 attack Sam b740.h01', 'T2',
    '# an arrow at the block from 6 blocks (the interaction is 1 x 1 at the hider)', 'tp Sam 4.5 -60 10.5', 'tp H01 10.5 -60 10.5', 'T2',
    'b740 shoot Sam 10.5 -59.5 10.5 3', 'T20', 'b740 info H01', 'kill @e[type=minecraft:arrow]',
    '# a mob disguise: an invulnerable pig and a plain pig',
    'execute as H01 run function b740:hm/setup', on('hm'), 'T2', 'b740 ent b740.mob', 'tp Sam 12.5 -60 10.5',
    'b740 attack Sam b740.mob', 'T2', 'b740 attack Sam b740.mob2', 'T2', 'data get entity @e[tag=b740.mob2,limit=1] Health',
    'b740 walk H01 0 0.25', 'T4', 'b740 halt', 'b740 info H01', 'data get entity @e[tag=b740.mob,limit=1] Pos',
    'kill @e[tag=b740.mob]', 'kill @e[tag=b740.mob2]', on('hm', 0), on('hc', 0), on('h1', 0), 'tag H01 remove b740.h01'])
cost = []
for n in (8, 16):
    names = H[:n]
    cost += [f'# {n} hiders walking']
    if n == 8:
        cost += [l for l in join(H[2:8], 0, -60, 14)] + ['team leave H02'] + [f'execute as {h} run function b740:h/setup' for h in H[1:8]]
    else:
        cost += [l for l in join(H[8:16], 0, -60, 18)] + [f'execute as {h} run function b740:h/setup' for h in H[8:16]]
    cost += [f'tp {h} {2 * i + 0.5} -60 {10 + (i % 8) * 2 + 0.5}' for i, h in enumerate(names)] + [f'b740 walk {h} 0.2 0' for h in names]
    cost += ['b740 every 100 function b740:h1/tick', 'T100', 'b740 every 100 function b740:h2/tick', 'T100',
             'b740 every 100 function b740:hc/tick', 'T100',
             f'b740 every 100 execute as @a[team=b740.hide] at @s run function b740:hm/follow', 'T100', 'b740 halt']
run('H4_cost', cost)
run('H5_packets', [f'tp {h} {2 * i + 0.5} -60 {10 + (i % 8) * 2 + 0.5}' for i, h in enumerate(H[:8])] + ['tp Sam 6.5 -60 4.5'] +
    [f'b740 walk {h} 0.2 0' for h in H[:8]] + [
    '# Sam, 8 hiders walking with their blocks following (the K18 scan: the blocks were left far away by H4)', on('h1'), 'T5', 'b740 info H01',
    'b740 pcount Sam start', 'T100', 'b740 pcount Sam stop 100', on('h1', 0), 'b740 info H01',
    'data get entity @e[type=minecraft:block_display,tag=b740.disg,limit=1,sort=nearest] Pos',
    '# the same with no blocks or interactions (players only), walking again from the start',
    'kill @e[tag=b740.disg]', 'kill @e[tag=b740.catch]'] + [f'tp {h} {2 * i + 0.5} -60 {10 + (i % 8) * 2 + 0.5}' for i, h in enumerate(H[:8])] + ['T5',
    'b740 pcount Sam start', 'T100', 'b740 pcount Sam stop 100', 'b740 info H01', 'b740 halt',
    'tp @a[team=b740.hide] 0 -60 -40', 'effect clear @a[team=b740.hide]', 'team leave @a[team=b740.hide]'])

# ---------------------------------------------------------------- Q2 TNT run
rsteps = ['function b740:r/arena', 'b740 physics 1'] + join(P, 0, -60, -60)
for route in ('ra', 'rb', 'rf'):
    for n in ((4, 8, 16, 24) if route == 'ra' else (24,)):
        rsteps += [f'# route {route}, {n} runners', 'function b740:r/arena', 'T2']
        rsteps += [f'tp {p} 42.5 -39 {1.5 + 2.5 * i}' for i, p in enumerate(P[:n])] + [f'tag {p} add b740.run' for p in P[:n]] + ['T3']
        rsteps += [f'b740 walk {p} 0.28 0' for p in P[:n]]
        rsteps += [f'b740 every 100 function b740:{route}/tick', 'b740 perf start', 'T100', f'b740 perf stop {route}_{n}', 'b740 halt',
                   'execute store result score #m b740.t if entity @e[type=minecraft:marker,tag=b740.fall]',
                   'execute store result score #f b740.t if entity @e[type=minecraft:falling_block]',
                   'b740 log ["R markers=",{"score":{"name":"#m","objective":"b740.t"}}," falling=",{"score":{"name":"#f","objective":"b740.t"}}]',
                   'b740 info P01', 'tag @a remove b740.run', 'T10']
        if route == 'rb':
            rsteps += ['T40', '# red wool left on the lower floor by landing falling blocks (CancelDrop)', 'fill 40 -49 0 103 -49 63 minecraft:air replace minecraft:red_wool',
                       'execute store result score #f b740.t if entity @e[type=minecraft:falling_block]',
                       'b740 log ["R falling blocks after 50 ticks=",{"score":{"name":"#f","objective":"b740.t"}}]']
rsteps += ['# the parts of route ra, 24 runners standing on stepped (red) blocks', 'function b740:r/arena'] + [f'tp {p} 42.5 -39 {1.5 + 2.5 * i}' for i, p in enumerate(P)] + [
    f'tag {p} add b740.run' for p in P] + [on('ra'), 'T3', on('ra', 0), 'b740 time 50 function b740:r/probe_check', 'b740 time 50 function b740:r/probe_markers',
    'b740 time 20 function b740:r/probe_step', 'b740 time 20 function b740:r/probe_drop',
    '# a box with only y and dy sees only the column at the source (the console at 0, 0)', 'tp P01 70.5 -60 30.5', 'tp P02 0.5 -60 0.5',
    'execute store result score #a b740.t if entity @a[tag=b740.run,y=-62,dy=6]', 'execute store result score #b b740.t if entity @a[tag=b740.run,x=-100,y=-62,z=-100,dx=300,dy=6,dz=300]',
    'b740 log ["R y-only box=",{"score":{"name":"#a","objective":"b740.t"}}," full box=",{"score":{"name":"#b","objective":"b740.t"}}]', 'tag @a remove b740.run']
rsteps += ['# a runner who stops: falls after the delay to the lower floor, then out', 'function b740:r/arena', 'tp P01 60.5 -39 30.5', 'tag P01 add b740.run', on('ra'),
           'T4', 'b740 info P01', 'T6', 'b740 info P01', 'T20', 'b740 info P01', 'T30', 'b740 info P01', on('ra', 0), 'tag @a remove b740.run',
           '# the fill route cost alone', 'b740 time 20 function b740:rf/clear',
           '# the natural route: sand on TNT, the TNT taken away', 'tp P02 43.5 -39 73.5', 'T3', 'execute at P02 run setblock ~ ~-2 ~ minecraft:air', 'T1',
           'execute store result score #f b740.t if entity @e[type=minecraft:falling_block]', 'b740 log ["R natural: falling=",{"score":{"name":"#f","objective":"b740.t"}}]',
           'T2', 'execute store result score #f b740.t if entity @e[type=minecraft:falling_block]', 'b740 log ["R natural +3: falling=",{"score":{"name":"#f","objective":"b740.t"}}]',
           'T40', 'b740 info P02', 'execute if block 43 -49 73 minecraft:sand run b740 log "R natural: the sand landed on the lower floor as a block"',
           '# the falling block form read back', 'summon minecraft:falling_block 50 -30 80 {BlockState:{Name:"minecraft:red_wool"},Time:1,NoGravity:1b,Tags:["b740.fb1"]}',
           'data get entity @e[tag=b740.fb1,limit=1] BlockState', 'summon minecraft:falling_block 52 -30 80 {BlockState:"minecraft:red_wool",Time:1,NoGravity:1b,Tags:["b740.fb2"]}',
           'data get entity @e[tag=b740.fb2,limit=1] BlockState', 'kill @e[type=minecraft:falling_block]', 'b740 physics 0',
           'tp @a[name=!Sam] 0 -60 -60']
run('R_tntrun', rsteps)

# ---------------------------------------------------------------- Q3 Murder mystery
MM = ['Ann', 'Bob', 'Cid', 'Dan', 'Eve']
run('M1_roles', join(MM, 0, -60, 40) + [f'tag {p} add b740.mmp' for p in MM] + ['T2', 'b740 watch Bob 1',
    '# baseline: what Bob is sent in one quiet tick', 'b740 pcount Bob start', 'T1', 'b740 pcount Bob stop 1',
    '# a tag on Ann', 'b740 pcount Bob start', 'tag Ann add b740.secret', 'T1', 'b740 pcount Bob stop 1',
    '# a score on a hidden objective', 'b740 pcount Bob start', 'scoreboard players set Ann b740.role 5', 'T1', 'b740 pcount Bob stop 1',
    '# the roles, given at random', 'function b740:mm/start', 'T2',
    '# the same objective on the sidebar (a leak), then off', 'scoreboard objectives setdisplay sidebar b740.role', 'T1', 'scoreboard objectives setdisplay sidebar', 'T1',
    '# health under names (UHC)', 'scoreboard objectives setdisplay below_name b740.hp', 'T2', 'scoreboard objectives setdisplay below_name'])
run('M2_kills', ['tag @a remove b740.murderer', 'tag @a remove b740.detective', 'tag Ann add b740.murderer', 'tag Cid add b740.detective', on('mm'),
    'clear @a', 'give Ann minecraft:iron_sword', 'give Cid minecraft:bow', 'scoreboard players set @a b740.deaths 0',
    '# Ann knifes Dan with death messages on', 'b740 hit Dan Ann 1000', 'T3',
    '# Ann knifes Eve with death messages off', 'gamerule show_death_messages false', 'b740 hit Eve Ann 1000', 'T3',
    '# Cid (detective) shoots Ann from 6 blocks', 'tp Cid 0.5 -60 44.5', 'tp Ann 6.5 -60 44.5', 'damage Ann 17 minecraft:generic', 'T25',
    'b740 shoot Cid 6.5 -59 44.5 3', 'T20', 'b740 info Ann', 'gamerule show_death_messages true', on('mm', 0), 'b740 watch Bob 0',
    'b740 respawn Dan', 'b740 respawn Eve', 'b740 respawn Ann', 'gamemode survival @a', 'tag @a remove b740.in', 'team leave @a[team=b740.mm]'])

# ---------------------------------------------------------------- Q4 Build battle
run('P1_plots', join(BD, 0, -60, -20) + [f'tag {b} add b740.bb' for b in BD] + [f'gamemode creative {b}' for b in BD] + [
    'function b740:p/assign', 'T2'] + [f'b740 info {b}' for b in BD[:2]] + [
    '# reach through the barrier wall: Bd1 at the east edge of plot 1 (x 120..135), wall at 136, next plot at 142', 'tp Bd1 135.5 -60 8.5', 'clear Bd1',
    'item replace entity Bd1 weapon.mainhand with minecraft:stone 64', 'T2', 'b740 pinfo Bd1 Bd1',
    'b740 useon Bd1 134 -61 8', 'b740 useon Bd1 137 -61 8', 'b740 useon Bd1 139 -61 8', 'b740 useon Bd1 140 -61 8', 'b740 useon Bd1 141 -61 8', 'b740 useon Bd1 142 -61 8',
    '# walking into the wall', 'b740 walk Bd1 0.3 0', 'T6', 'b740 halt', 'b740 info Bd1',
    '# a creative builder breaks the barrier', 'b740 break Bd1 136 -60 8', 'T1', 'execute if block 136 -60 8 minecraft:air run b740 log "P the barrier was broken"',
    'b740 time 20 function b740:p/rewall', 'execute if block 136 -60 8 minecraft:barrier run b740 log "P the wall is whole again"',
    '# lava at the edge of plot 1', 'setblock 135 -60 3 minecraft:lava', 'T60', 'fill 136 -61 0 141 -40 15 minecraft:air replace minecraft:lava',
    '# moving back (no barrier box): Bd1 out of its plot', 'scoreboard players set Bd1 b740.plot 1', 'tp Bd1 139.5 -60 8.5', 'function b740:pk/tick', 'b740 info Bd1',
    'b740 every 100 function b740:pk/tick', 'T100', 'b740 time 5 function b740:p/reset', 'b740 time 5 function b740:p/rewall',
    '# a theme by weighted pick', 'function b740:p/theme', 'function b740:p/theme', 'function b740:p/theme', 'b740 time 50 function b740:p/theme',
    '# judging plot 1', 'scoreboard players set #judging b740.plot 1', 'function b740:p/judge', 'T1'] +
    [f'b740 as {b} trigger b740.vote set {1 + i % 5}' for i, b in enumerate(BD[:7])] + ['b740 as Bd8 trigger b740.vote set 9',
    'function b740:p/tally', 'b740 time 50 function b740:p/tally', 'tp @a[tag=b740.bb] 0 -60 -20', 'gamemode survival @a[tag=b740.bb]', 'tag @a remove b740.bb'])

# ---------------------------------------------------------------- Q5 Parkour
run('C1_course', ['NEED ' + ' '.join(P), 'b740 physics 1', 'b740 watch P01 1'] + [f'tp {p} 1.5 -50 {100.3 + (i % 3) * 0.9}' for i, p in enumerate(P)] + ['T3'] +
    [f'execute as {p} run function b740:c/start' for p in P] + [f'b740 walk {p} 0.28 0' for p in P] + [
    'b740 every 230 function b740:cd/tick', 'T230', 'b740 halt', 'b740 info P01', 'b740 watch P01 0',
    'scoreboard players get P01 b740.best', 'scoreboard players get P01 b740.board',
    '# the second run of P01, faster', 'tp P01 1.5 -50 101.5', 'execute as P01 run function b740:c/start', on('cd'), 'b740 walk P01 0.3 0', 'T215', 'b740 halt',
    'scoreboard players get P01 b740.best', 'b740 watch Bob 1', 'scoreboard objectives setdisplay sidebar b740.board', 'T1', 'scoreboard objectives setdisplay sidebar', 'b740 watch Bob 0',
    '# falling at checkpoint 2', 'tp P02 1.5 -50 101.5', 'execute as P02 run function b740:c/start', 'tp P02 21.5 -50 101.5', 'T2', 'scoreboard players get P02 b740.cp',
    'tp P02 25.5 -60 101.5', 'T2', 'b740 info P02',
    '# the costs of going back: by one line a checkpoint, by macro', 'b740 time 50 execute as P02 run function b740:c/back', 'b740 time 50 execute as P02 run function b740:c/back_macro',
    '# by dying: the respawn point is the checkpoint', 'gamerule immediate_respawn true', 'kill P02', 'T1', 'b740 respawn P02', 'b740 info P02', 'gamerule immediate_respawn false',
    '# by a carrot on a stick and by /trigger', 'tp P02 25.5 -50 101.5', 'item replace entity P02 weapon.mainhand with minecraft:carrot_on_a_stick', 'b740 use P02', 'T2', 'b740 info P02',
    'tp P02 25.5 -50 101.5', 'b740 as P02 trigger b740.back', 'T2', 'b740 info P02', on('cd', 0), 'b740 physics 0', 'tag @a remove b740.runner'])

# ---------------------------------------------------------------- Q6 loot chests
lsteps = ['tp Ann 121.5 -60 99.5', 'b740 watch Ann 1', '# costs per refill: 64, 128, 256 chests']
for n in (64, 128, 256):
    lsteps += [f'b740 time 5 function b740:l/merge_{n}', f'b740 time 5 function b740:l/replace_{n}', f'b740 time 5 function b740:l/insert_{n}']
lsteps += ['# merge: the table is set and the items roll when someone opens it', 'function b740:l/merge_64', 'data get block 120 -60 100',
           'b740 useon Ann 120 -60 100', 'T1', 'data get block 120 -60 100', 'b740 useon Ann 122 -60 100', 'T1', 'data get block 122 -60 100 Items',
           '# replace: filled at once, slot by slot', 'loot replace block 124 -60 100 container.0 27 loot b740:chest', 'data get block 124 -60 100 Items',
           '# insert twice: adds', 'data merge block 126 -60 100 {Items:[]}', 'loot insert 126 -60 100 loot b740:chest', 'loot insert 126 -60 100 loot b740:chest',
           'data get block 126 -60 100 Items', '# a chest in an unloaded chunk', 'execute unless loaded 2000 -60 2000 run b740 log "L the far chunk is not loaded"', 'function b740:l/far', 'b740 time 1 function b740:l/far', 'data merge block 2000 -60 2000 {LootTable:"b740:chest"}',
           '# a refill on time by /schedule', 'function b740:l/later', 'schedule function b740:l/merge_64 40t', 'T45', 'data get block 120 -60 100', 'b740 watch Ann 0']
run('L_chests', ['NEED Ann'] + lsteps)

# ---------------------------------------------------------------- Q7 dialogs
run('D_dialogs', ['NEED Ann ' + ' '.join(P), 'tp Ann 0.5 -60 60.5', 'scoreboard players set Ann b740.coins 3', 'b740 watch Ann 1', on('db'),
    'execute as Ann run function b740:d/open', 'T1', 'execute as Ann run function b740:d/open_inline', 'T1',
    'b740 as Ann trigger b740.buy set 1', 'T2', 'b740 as Ann trigger b740.buy set 1', 'T2', 'clear Ann', 'give Ann minecraft:iron_ingot 2',
    'b740 as Ann trigger b740.buy set 2', 'T2', '# a player cannot run /function or /dialog', 'b740 as Ann function b740:d/secret', 'b740 as Ann dialog show Ann b740:shop', 'b740 watch Ann 0', 'execute as Ann run function b740:d/secret',
    '# a vote: everyone online', 'function b740:d/vote_open', 'T1'] + [f'b740 as {p} trigger b740.vote set {3 if i < 10 else 5 if i < 18 else 1}' for i, p in enumerate(P)] + [
    'b740 as Ann trigger b740.vote set 4', 'b740 as Ann trigger b740.vote set 5', 'scoreboard players get Ann b740.vote', 'function b740:d/tally',
    'b740 time 50 function b740:d/tally', on('db', 0)])

# ---------------------------------------------------------------- Q8 command blocks
run('K1_chain', ['function b740:k/build', 'T2', 'data get block -40 -60 0', 'data get block -38 -60 0',
    '# power the impulse block', 'setblock -40 -61 0 minecraft:redstone_block', 'T3', 'data get block -38 -60 0 SuccessCount', 'data get block -37 -60 0',
    'data get block -40 -60 0', 'data get block -34 -60 -1',
    '# again, on a new rising edge', 'setblock -40 -61 0 minecraft:air', 'T2', 'setblock -40 -61 0 minecraft:redstone_block', 'T3',
    '# B: conditional, facing up; its behind is the block below, not B0', '# powered from the west side only (the block below B1 is not touched)', 'setblock -41 -60 4 minecraft:redstone_block', 'T3', 'data get block -39 -61 4 SuccessCount',
    'data modify block -39 -61 4 SuccessCount set value 1', 'setblock -41 -60 4 minecraft:air', 'T2', 'setblock -41 -60 4 minecraft:redstone_block', 'T3', 'data get block -39 -60 4'])
run('K2_repeat', [on('kt'), 'data merge block -40 -60 8 {auto:1b}', 'T3', '# off by game rule', 'gamerule command_blocks_work false', 'T2',
    'setblock -40 -61 0 minecraft:air', 'setblock -40 -61 0 minecraft:redstone_block', 'T2', 'gamerule command_blocks_work true', 'T2',
    '# a chain of one', 'gamerule max_command_sequence_length 1', 'T2', 'gamerule max_command_sequence_length 65536',
    'data merge block -40 -60 8 {auto:0b}', on('kt', 0), 'T1', 'data get block -40 -60 8'])
run('K3_give', ['NEED Ann Bob', 'tp Ann -35.5 -61 5.5', 'tp Bob -33.5 -61 5.5', 'clear Ann', 'clear Bob', 'op Ann', 'gamemode creative Ann', 'gamemode creative Bob',
    'give Ann minecraft:command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"b740 log \\"G1 placed from /give\\"",auto:1b}]',
    'T1', 'b740 useon Ann -36 -62 6', 'T3', 'data get block -36 -61 6',
    '# without id', 'give Ann minecraft:command_block[minecraft:block_entity_data={Command:"say no id"}]',
    '# a chain block, conditional, by components', 'clear Ann',
    'give Ann minecraft:chain_command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"say G2",auto:1b},minecraft:block_state={conditional:"true"}]',
    'b740 useon Ann -37 -62 7', 'T1', 'data get block -37 -61 7', 'execute if block -37 -61 7 minecraft:chain_command_block[conditional=true] run b740 log "K the block_state component set conditional"',
    '# a player who is not an operator, in creative', 'give Bob minecraft:command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"say G3",auto:1b}]',
    'b740 useon Bob -34 -62 6', 'T1', 'data get block -34 -61 6',
    '# an operator in survival', 'gamemode survival Ann', 'clear Ann', 'give Ann minecraft:command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"say G4",auto:1b}]',
    'b740 useon Ann -36 -62 8', 'T1', 'data get block -36 -61 8', 'deop Ann', 'gamemode survival Bob', 'clear Ann', 'clear Bob'])
run('K4_structure', ['place template b740:cb_with_id -40 -61 10', 'T3', 'data get block -40 -61 10', 'data get block -39 -61 10',
    'place template b740:cb_no_id -36 -61 11', 'T3', 'data get block -36 -61 11',
    '# what the game itself writes: a structure block saves the A chain', 'setblock -30 -61 0 minecraft:structure_block{mode:"SAVE",name:"b740:saved",posX:-10,posY:1,posZ:0,sizeX:9,sizeY:1,sizeZ:1}',
    'setblock -30 -62 0 minecraft:redstone_block', 'T3', 'data get block -30 -61 0', 'place template b740:saved -40 -61 20', 'T3', 'data get block -40 -61 20', 'save-all flush', 'T20'])

# ---------------------------------------------------------------- Q9 stories
run('S_story', ['b740 watch Sky 1', 'b740 watch Tom 1', 'b740 join Sky', 'b740 join Tom', 'tp Sky -15.5 -60 40.5', 'tp Tom -10.5 -60 40.5', 'T2',
    '# the tower before talking (guarded) and the unguarded step', 'tp Sky -18.5 -60 51.5', 'T25',
    '# the story starts', 'execute as Sky run function b740:story/start', 'T2', 'tp Sky -15.5 -60 40.5', 'T2',
    '# talking to Anna: the interaction entity, then the villager', 'tp Sky -15.5 -60 44.5', 'b740 interact Sky b740.anna', 'T2', 'b740 interact Sky b740.annav', 'T2',
    'tp Sky -18.5 -60 51.5', 'T25',
    '# the hidden key', 'give Sky minecraft:tripwire_hook[minecraft:custom_data={b740_key:1b}]', 'T2',
    '# the guard', 'summon minecraft:zombie -14.5 -60 47.5 {Tags:["b740.guard"],NoAI:1b,PersistenceRequired:1b}', 'b740 hitentity b740.guard Sky 1000', 'T2',
    'b740 info Sky', 'clear Sky minecraft:emerald 0',
    '# reset', 'advancement revoke Sky from b740:story/root', 'T2', 'b740 watch Sky 0', 'b740 watch Tom 0'])

# ---------------------------------------------------------------- UHC and the battles: healing and the border
run('U_border', ['NEED Ann', 'tp Ann 0.5 -60 -30.5', 'gamemode survival Ann', 'effect clear Ann', 'gamerule natural_health_regeneration false',
    'damage Ann 6 minecraft:generic', 'T2', 'b740 info Ann', 'T200', 'b740 info Ann', 'gamerule natural_health_regeneration true', 'T200', 'b740 info Ann',
    '# a border of 60 around 0 0; Ann 10 blocks outside it', 'worldborder center 0.5 -30.5', 'worldborder set 60', 'worldborder damage buffer 0',
    'worldborder damage amount 1', 'tp Ann 40.5 -60 -30.5', 'effect give Ann minecraft:instant_health 1 5', 'T2', 'b740 info Ann', 'T60', 'b740 info Ann',
    '# shrinking to 20 over 5 (seconds or ticks: what the game does)', 'tp Ann 15.5 -60 -30.5', 'worldborder set 20 5', 'T2', 'worldborder get', 'T40', 'worldborder get',
    'T80', 'worldborder get', 'b740 info Ann', 'worldborder warning distance 3', 'worldborder warning time 10',
    'worldborder set 59999968', 'effect give Ann minecraft:instant_health 1 5', 'tp Ann 0.5 -60 -80.5'])

s.stop()
print('done')
