# B880 spike: runs the questions K35 to K43, K45's pieces and K50 on one version's Fabric dedicated server with the
# spike mod and the `b880` pack. Usage: python3 run_q.py <26.3|26.4> [group ...]; writes results/raw-<version>.json
# (console lines kept per scenario, noise dropped). Groups: F H K M S R I C X.
import json, os, re, sys, time
import srv

V = sys.argv[1]
ONLY = sys.argv[2:]
OUT = f'{srv.S}/results'
os.makedirs(OUT, exist_ok=True)
NOISE = re.compile(r"Saving chunks|Can't keep up|MARK\d+X|Saving the game|All dimensions are saved|Saved the game|logged in with entity id|^\s+at |StacklessClosedChannelException|Failed to deliver packet|B880SEE \S+ chat \S+ (joined|left) the game|Sprint|sprint|B880SEE \S+ chat \[Server: Set|B880SEE \S+ chat \[Server: Teleported")
results = {'version': V, 'scenarios': {}}
RESTART = 'I' in ONLY or not ONLY
s = srv.Server(V, packs={'b880': f'{srv.S}/packs/{V}/b880'})
results['start_seconds'] = s.start_seconds
results['startup_errors'] = s.errors
JOINED = set()


def run(name, steps):
    """steps: commands; 'T<n>' runs n ticks; '#text' is a note kept in the record; 'NEED a b' joins players once."""
    if ONLY and name[0] not in ONLY and name != 'setup':
        return
    i0 = len(s.lines)
    rec = []
    for st in steps:
        if st.startswith('NEED '):
            for n in st.split()[1:]:
                if n not in JOINED:
                    s.cmd(f'b880 join {n}')
                    s.cmd(f'tp {n} 0.5 -60 -80.5')
                    JOINED.add(n)
                    rec.append(f'> b880 join {n}')
            continue
        if st.startswith('b880 join '):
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
    json.dump(results, open(f'{OUT}/raw-{V}' + ('-' + ''.join(ONLY) if ONLY else '') + '.json', 'w'), indent=1)
    print(f'--- {name}: {len(lines)} lines', flush=True)


def on(q, v=1):
    return f'scoreboard players set #{q} b880.on {v}'


R = [f'R{i:02d}' for i in range(1, 11)]
B = [f'B{i:02d}' for i in range(1, 11)]
P = [f'P{i:02d}' for i in range(1, 25)]
I = [f'I{i:02d}' for i in range(1, 9)]

run('setup', ['gamerule spawn_monsters false', 'gamerule spawn_mobs false', 'gamerule max_entity_cramming 0', 'difficulty normal',
              'gamerule immediate_respawn false', 'gamerule keep_inventory', 'T5'])

# ---------------------------------------------------------------- K35 the flag
F = ['NEED ' + ' '.join(R + B), 'function b880:f/setup'] + [f'team join b880.red {r}' for r in R] + [f'team join b880.blue {b}' for b in B] + \
    [f'tp {r} {5.5 + i} -60 100.5' for i, r in enumerate(R)] + [f'tp {b} {35.5 + i} -60 100.5' for i, b in enumerate(B)] + [
    'gamemode survival @a', 'scoreboard players set @a b880.fd 0', 'scoreboard players set @a b880.left 0', on('f'), 'T2',
    'b880 watch B01 1',
    '# R01 walks into blue\'s base: takes the blue flag (worn, glowing); what B01 is sent', 'tp R01 40.5 -60 110.5', 'T2', 'b880 info R01',
    'execute if block 40 -60 110 minecraft:air run b880 log "F the blue banner block is gone from the base"', 'b880 watch B01 0',
    '# R01 is killed by B02 near the middle: the flag is dropped where R01 died; is a banner item dropped?', 'tp R01 25.5 -60 110.5', 'T1',
    'b880 hit R01 B02 1000', 'T3', 'execute store result score #i b880.t if entity @e[type=minecraft:item]',
    'b880 log ["F items on the ground after the death: ",{"score":{"name":"#i","objective":"b880.t"}}]',
    'data get entity @e[type=minecraft:marker,tag=b880.drop_blue,limit=1] Pos', 'b880 respawn R01', 'T2', 'b880 info R01',
    '# a blue teammate touches the dropped flag: home at once', 'tp B03 25.5 -60 110.5', 'T2',
    '# taken again and dropped again; nobody touches it: home after 300 ticks', 'tp R02 40.5 -60 110.5', 'T2', 'tp R02 25.5 -60 112.5',
    'b880 hit R02 B02 1000', 'T3', 'b880 respawn R02', 'tp R02 5.5 -60 100.5', 'T150', 'execute if block 40 -60 110 minecraft:air run b880 log "F after 150 ticks still away"',
    'T160', 'execute if block 40 -60 110 minecraft:blue_banner run b880 log "F after 310 ticks back at the base"',
    '# an enemy touches the dropped flag: takes it again', 'tp R03 40.5 -60 110.5', 'T2', 'tp R03 25.5 -60 114.5', 'b880 hit R03 B02 1000', 'T3',
    'b880 respawn R03', 'tp R03 5.5 -60 100.5', 'tp R04 25.5 -60 114.5', 'T2', 'b880 info R04',
    '# capture only with the own flag at home: B04 takes red first, then R04 reaches red\'s base with blue', 'tp B04 10.5 -60 110.5', 'T2',
    'tp R04 10.5 -60 110.5', 'T5', 'scoreboard players get #red b880.caps',
    '# B04 is killed; a red player touches the red flag: red is home, and R04 (still in the base) captures', 'tp B04 20.5 -60 110.5', 'T1',
    'b880 hit B04 R05 1000', 'T3', 'tp R05 20.5 -60 110.5', 'T3', 'scoreboard players get #red b880.caps', 'b880 respawn B04', 'tp R04 5.5 -60 100.5', 'T2',
    'b880 info R04',
    '# a carrier who leaves the game: the flag goes home; coming back, what they still have', 'tp R05 40.5 -60 110.5', 'T2', 'b880 info R05',
    'b880 leave R05', 'T2', 'execute if block 40 -60 110 minecraft:blue_banner run b880 log "F the flag is home after the carrier left"',
    'b880 join R05', 'b880 info R05', 'tag R05 list', 'T2', 'b880 info R05',
    '# cost with 20 players, everyone walking; a carrier and a dropped flag in play', 'tp R06 40.5 -60 110.5', 'T2', 'tp R07 40.5 -60 110.5',
    'tp B05 10.5 -60 110.5', 'T2', 'tp B05 20.5 -60 118.5', 'b880 hit B05 R08 1000', 'T2', 'b880 respawn B05'] + \
    [f'tp {p} {12.5 + i} -60 {100.5 + (i % 5)}' for i, p in enumerate(R[7:] + B[5:])] + [f'b880 walk {p} 0.05 0.02' for p in R + B] + [
    on('f', 0), 'b880 every 100 function b880:f/tick', 'T100', 'b880 halt', 'b880 time 50 function b880:f/tick', on('f')]
run('F_flag', F)

# ---------------------------------------------------------------- K36 the hill
run('H_hill', ['NEED ' + ' '.join(R + B), on('f', 0), 'function b880:h/setup', 'b880 watch B01 1',
    '# R01 alone on the hill for 100 ticks', 'tp R01 62.5 -60 102.5', on('h'), 'T100', 'scoreboard players get Red b880.pts', 'b880 watch B01 0',
    '# B01 joins: contested for 60 ticks', 'tp B01 63.5 -60 102.5', 'T60', 'scoreboard players get Red b880.pts', 'scoreboard players get Blue b880.pts',
    '# one pass instead of two counts', on('h', 0), on('h1p'), 'tp B01 50.5 -60 90.5', 'T60', 'scoreboard players get Red b880.pts', on('h1p', 0),
    '# three hills: red holds hill 0, blue hill 1, both on hill 2 (contested)'] + [f'tp {p} {60.5 + (0 if i < 7 else 20) + (i % 4)} -60 {100.5 + (i % 5)}' for i, p in enumerate(R)] + [f'tp {p} {60.5 + (10 if i < 7 else 20) + (i % 4)} -60 {100.5 + (i % 5)}' for i, p in enumerate(B)] + [
    'scoreboard players set Red b880.pts 0', 'scoreboard players set Blue b880.pts 0', on('h3'), 'T100',
    'scoreboard players get Red b880.pts', 'scoreboard players get Blue b880.pts', on('h3', 0),
    'b880 time 100 function b880:h/second', 'b880 time 100 function b880:h1p/second', 'b880 time 100 function b880:h3/second',
    'b880 time 100 function b880:hm/second', 'b880 time 100 function b880:hm/count with storage b880:hill',
    '# a hill that moves every 5 seconds: everyone off, R01 on the first place', 'tp @a 50.5 -60 90.5', 'tp R01 62.5 -60 102.5',
    'data merge storage b880:hill {x:60,z:100}', 'scoreboard players set #hmove b880.t 0', 'scoreboard players set Red b880.pts 0', on('hm'), 'T200',
    'scoreboard players get Red b880.pts', on('hm', 0),
    '# the tick with 20 players on hill one', ] + [f'tp {p} {60.5 + (i % 4)} -60 {100.5 + (i % 5)}' for i, p in enumerate(R + B)] + [
    'b880 every 100 function b880:h3/tick', 'T100', 'b880 every 100 function b880:h/tick', 'T100'])

# ---------------------------------------------------------------- K38 choosing a kit
run('K_kits', ['NEED Ann Bob Cid', 'tp Ann 0.5 -60 60.5', 'b880 watch Ann 1', on('k'),
    'execute as Ann run function b880:k/open', 'execute as Bob run function b880:k/open', 'T1', 'b880 watch Ann 0',
    'b880 as Ann trigger b880.kit set 2', 'b880 as Bob trigger b880.kit set 1', 'T2',
    '# Cid never had the trigger enabled: refused', 'scoreboard players reset Cid b880.kit', 'b880 as Cid trigger b880.kit set 3', 'T2',
    '# player in: each given their kit, Cid the default', 'execute as Ann run function b880:k/give', 'execute as Bob run function b880:k/give',
    'execute as Cid run function b880:k/give', 'data get entity Ann Inventory', 'data get entity Bob Inventory', 'data get entity Cid Inventory',
    '# between rounds Ann chooses again; Bob keeps his', 'execute as Ann run function b880:k/open', 'b880 as Ann trigger b880.kit set 3', 'T2',
    'execute as Ann run function b880:k/give', 'execute as Bob run function b880:k/give', 'data get entity Ann Inventory', 'data get entity Bob Inventory',
    'b880 time 100 execute as Ann run function b880:k/give', on('k', 0)])

# ---------------------------------------------------------------- K39 mines
M = ['NEED P01 P02', 'gamemode survival P01']
for m, (x, y, z, n) in {'a': (200, -60, 0, 16), 'b': (240, -60, 0, 32)}.items():
    x2, y2, z2 = x + n - 1, y + n - 1, z + n - 1
    M += [f'# mine {m}: {n} cubed, four ways (time over 10 runs; the histogram after one)',
          f'place jigsaw b880:mine{n} b880:start 1 {x} {y} {z}', f'b880 count {x} {y} {z} {x2} {y2} {z2}',
          f'fill {x} {y} {z} {x2} {y2} {z2} minecraft:air' if n <= 16 else f'fill {x} {y} {z} {x2} {y2} {z2} minecraft:air',
          f'place jigsaw b880:mine{n}_jig b880:start 1 {x} {y} {z}', f'b880 count {x} {y} {z} {x2} {y2} {z2}',
          f'b880 count {x - n} {y} {z - n} {x2 + n} {y2} {z2 + n}']
    for way in ('jigj', 'feat', 'rand', 'integ'):
        M += [f'b880 time 10 function b880:m/{way}_{m}', 'T1', f'b880 count {x} {y} {z} {x2} {y2} {z2}']
M += ['# the limit of fill: 32 cubed is 32768 blocks; one more', 'fill 240 -60 0 271 -28 31 minecraft:stone', 'gamerule max_block_modifications',
      '# a mine far away (not loaded)', 'fill 3000 -60 3000 3015 -45 3015 minecraft:stone', 'place template b880:coal16 3000 -60 3000',
      'place jigsaw b880:mine16_jig b880:start 1 3000 -60 3000', 'place feature b880:coal_vein 3005 -55 3005', 'function b880:m/integ_f',
      'b880 count 3000 -60 3000 3000 -60 3000',
      '# a player inside the mine is moved to the exit first', 'tp P01 205.5 -55 5.5', 'function b880:m/integ_a', 'b880 info P01',
      '# how much was mined: air turned to cave air and counted', 'function b880:m/integ_a', 'scoreboard players set #total_a b880.m 0',
      'fill 200 -45 0 215 -45 15 minecraft:air', 'function b880:m/count_a', 'scoreboard players get #mined_a b880.m', 'function b880:m/count_a',
      'scoreboard players get #mined_a b880.m', 'fill 200 -46 0 201 -46 3 minecraft:air', 'function b880:m/count_a', 'scoreboard players get #mined_a b880.m',
      'scoreboard players get #total_a b880.m', 'b880 time 20 function b880:m/count_a', 'b880 time 20 function b880:m/count_b',
      '# execute if blocks: a copy 100 above, then one block mined', 'function b880:m/integ_a', 'clone 200 -60 0 215 -45 15 200 40 0',
      'function b880:m/ifblocks_a', 'setblock 205 -50 5 minecraft:air', 'function b880:m/ifblocks_a',
      '# refill at half mined (2304 blocks carved), then on the clock (60 seconds)', 'function b880:m/integ_a', 'scoreboard players set #total_a b880.m 0',
      'scoreboard players set #clock_a b880.m 0', on('m'), 'fill 200 -60 0 215 -52 15 minecraft:air', 'T25', 'scoreboard players set #clock_a b880.m 58', 'T45', on('m', 0),
      '# survival mining: a diamond pickaxe, start, 8 ticks, stop', 'function b880:m/integ_a', 'setblock 200 -60 1 minecraft:stone', 'tp P01 199.5 -60 1.5',
      'clear P01', 'item replace entity P01 weapon.mainhand with minecraft:diamond_pickaxe', 'T2',
      'b880 mine P01 start 200 -60 1', 'b880 mine P01 stop 200 -60 1',
      'setblock 200 -60 1 minecraft:stone', 'b880 mine P01 start 200 -60 1', 'T8', 'b880 mine P01 stop 200 -60 1', 'T10',
      'data get entity P01 Inventory', 'execute store result score #i b880.t if entity @e[type=minecraft:item,x=196,y=-62,z=-3,dx=8,dy=5,dz=8]',
      'b880 log ["M items left on the ground: ",{"score":{"name":"#i","objective":"b880.t"}}]',
      '# instant: netherite pickaxe, efficiency 5, haste 2', 'setblock 200 -60 2 minecraft:stone',
      'item replace entity P01 weapon.mainhand with minecraft:netherite_pickaxe[minecraft:enchantments={"minecraft:efficiency":5}]',
      'effect give P01 minecraft:haste infinite 1 true', 'tp P01 199.5 -60 2.5', 'T1', 'b880 mine P01 start 200 -60 2', 'T3', 'data get entity P01 Inventory',
      '# in adventure mode: no break', 'gamemode adventure P01', 'setblock 200 -60 3 minecraft:stone', 'tp P01 199.5 -60 3.5', 'b880 mine P01 start 200 -60 3',
      'gamemode survival P01', 'effect clear P01']
run('M_mines', M)

# ---------------------------------------------------------------- K40 selling
GIVE = ['clear Ann', 'give Ann minecraft:cobblestone 64', 'give Ann minecraft:coal 10', 'give Ann minecraft:raw_iron 5']
run('S_selling', ['NEED Ann Bob', 'function b880:s/setup', 'tp Ann 295.5 -60 5.5', 'tp Bob 296.5 -60 6.5', 'scoreboard players set @a b880.money 0',
    'b880 watch Bob 1', 'scoreboard objectives setdisplay sidebar b880.money', 'T1', 'b880 pcount Bob start',
    '# by /trigger: 64 cobblestone (1), 10 coal (4), 5 raw iron (8) = 144'] + GIVE + ['T2', 'b880 as Ann trigger b880.sell set 1', on('s'), 'T2',
    'scoreboard players get Ann b880.money', 'b880 pcount Bob stop 2', '# by the macro over the price list'] + GIVE + [
    'execute as Ann run function b880:s/sell_m', 'scoreboard players get Ann b880.money', '# by walking into the sell area'] + GIVE + [
    'tp Ann 301.5 -60 1.5', 'T2', 'scoreboard players get Ann b880.money', 'tp Ann 304 -60 0.5',
    '# by using (right click) the trader\'s box'] + GIVE + ['b880 interact Ann b880.seller', 'T2', 'scoreboard players get Ann b880.money',
    '# by hitting the trader\'s box'] + GIVE + ['b880 attack Ann b880.seller', 'T2', 'scoreboard players get Ann b880.money', 'b880 info Ann',
    '# a hit on the still villager itself', 'b880 attack Ann b880.sellerv', 'T2', 'b880 watch Bob 0',
    '# money under the name and on the action bar', 'scoreboard objectives setdisplay sidebar', 'scoreboard objectives setdisplay below_name b880.money',
    'b880 watch Bob 1', 'scoreboard players add Ann b880.money 1', 'T1', 'b880 watch Bob 0', 'scoreboard objectives setdisplay below_name',
    on('sb'), 'T21', on('sb', 0), on('st'), 'T1', on('st', 0),
    '# costs: one line an item and the macro, with an empty inventory and with the items', 'clear Ann',
    'b880 time 100 execute as Ann run function b880:s/sell', 'b880 time 100 execute as Ann run function b880:s/sell_m',
    'b880 time 50 execute as Ann run function b880:s/bench_full', 'b880 time 50 execute as Ann run function b880:s/bench_full_m', 'b880 time 50 execute as Ann run function b880:s/bench_give',
    '# the selling tick with 20 players in the sell area'] + ['NEED ' + ' '.join(P[:20])] + [f'tp {p} {300.5 + (i % 3) * 0.9} -60 {0.5 + (i // 7) * 0.9}' for i, p in enumerate(P[:20])] + [
    on('s', 0), 'b880 every 100 function b880:s/tick', 'T100', 'tp @a[name=!Ann] 290.5 -60 10.5', 'b880 every 100 function b880:s/tick', 'T100'])

# ---------------------------------------------------------------- K41 ranks
run('R_ranks', ['NEED Ann Bob', 'tp Ann 236.5 -60 16.5', 'tp Bob 236.5 -60 18.5', 'scoreboard players set Ann b880.money 50', 'scoreboard players set Bob b880.money 0',
    'scoreboard players reset @a b880.rank', 'b880 watch Bob 1', 'function b880:r/setup', on('r'), 'T1',
    '# 50 is not enough for rank B', 'b880 as Ann trigger b880.rankup set 1', 'T2', 'scoreboard players set Ann b880.money 150',
    'b880 as Ann trigger b880.rankup set 1', 'T2', 'scoreboard players get Ann b880.rank', 'scoreboard players get Ann b880.money',
    '# shown before the name: a team prefix (and what a game\'s team does to it)', 'team add b880.rank_b', 'team modify b880.rank_b prefix {"text":"[B] "}',
    'team join b880.rank_b Ann', 'T1', 'team join b880.red Ann', 'T1', 'team list b880.rank_b', 'team leave Ann',
    '# a name on the sidebar line', 'scoreboard objectives setdisplay sidebar b880.money', 'scoreboard players display name Ann b880.money {"text":"[B] Ann"}', 'T1',
    'scoreboard objectives setdisplay sidebar',
    '# a text display riding the player', 'summon minecraft:text_display 236.5 -58 16.5 {Tags:["b880.rd"],text:{"text":"Rank B"},billboard:"center"}',
    'ride @e[tag=b880.rd,limit=1] mount Ann', 'T1', 'data get entity Ann', 'kill @e[tag=b880.rd]',
    'b880 watch Bob 0',
    '# mine B is closed below rank B', 'tp Bob 250.5 -50 10.5', 'tp Ann 251.5 -50 10.5', 'T2', 'b880 info Bob', 'b880 info Ann',
    '# rank C, then Free (the last rank)', 'scoreboard players set Ann b880.money 1000', 'b880 as Ann trigger b880.rankup set 1', 'T2',
    'b880 as Ann trigger b880.rankup set 1', 'T2', 'b880 info Ann', 'scoreboard players get Ann b880.money', 'b880 as Ann trigger b880.rankup set 1', 'T2',
    'b880 time 100 execute as Bob run function b880:r/up', on('r', 0),
    '# the tick with 20 players in the yard'] + [f'tp {p} {230.5 + (i % 5)} -60 {20.5 + i // 5}' for i, p in enumerate(P[:20])] + [
    'b880 every 100 function b880:r/tick', 'T100'])

# ---------------------------------------------------------------- K43 an island each
run('I_islands', ['NEED ' + ' '.join(I), 'scoreboard players set #next b880.isl 0', 'scoreboard players reset @a b880.isl', on('i'),
    'forceload query 1000 1000', 'tag I01 add b880.islander', 'T2', 'b880 info I01', 'forceload query 1000 1000', 'b880 count 1000 100 1000 1006 103 1006',
    '# the other seven'] + [f'tag {p} add b880.islander' for p in I[1:]] + ['T2'] + [f'b880 info {p}' for p in I] + [
    '# I02 leaves and comes back: the same island; /trigger home', 'b880 leave I02', 'T2', 'b880 join I02', 'T2', 'scoreboard players get I02 b880.isl',
    'tp I02 0.5 -60 0.5', 'scoreboard players enable I02 b880.home', 'b880 as I02 trigger b880.home', 'T2', 'b880 info I02',
    '# I03 dies: respawns on the island', 'gamerule immediate_respawn true', 'kill I03', 'T2', 'b880 respawn I03', 'b880 info I03', 'gamerule immediate_respawn false',
    '# placing without forceload in an unloaded chunk', 'function b880:i/noload {x:5000,z:5000,sx:5003,sz:5003}',
    '# an island a team', 'NEED R01 R02', 'team join b880.red R01', 'team join b880.red R02', 'execute as R01 run function b880:i/team',
    'execute as R02 run function b880:i/team', 'b880 info R01', 'b880 info R02',
    '# costs: placing one island (a new player), the tick with 8 islanders', 'NEED I09', 'b880 time 1 execute as I09 run function b880:i/give',
    on('i', 0), 'b880 every 100 function b880:i/tick', 'T100', on('i')])

# ---------------------------------------------------------------- K45 choosing a game (the pieces)
run('C_choose', ['NEED Ann Bob Cid Dan Eve', 'function b880:c/pads', 'tp Ann 400.5 -60 0.5', 'tp Bob 411.5 -60 1.5', 'tp Cid 410.5 -60 0.5', 'tp Dan 430.5 -60 0.5',
    'tp Eve 431.5 -60 0.5', on('cp'), 'T21', on('cp', 0), 'b880 time 100 function b880:cp/second',
    '# the menu item kept in the last hotbar slot; used: the dialog', on('c'), 'clear Ann', 'T2', 'data get entity Ann Inventory', 'b880 watch Ann 1',
    'b880 slot Ann 8', 'b880 use Ann', 'T2', 'b880 watch Ann 0', 'b880 as Ann trigger b880.pick set 2', 'T2', 'scoreboard players get #chosen b880.game',
    '# thrown away: killed and given back', 'execute as Ann run item replace entity Ann hotbar.8 with minecraft:air', 'T2', 'data get entity Ann Inventory',
    '# a plain compass used: nothing; a compass with a consumable component', 'item replace entity Ann hotbar.0 with minecraft:compass', 'b880 slot Ann 0', 'b880 use Ann', 'T3',
    'item replace entity Ann hotbar.0 with minecraft:compass[minecraft:consumable={consume_seconds:1000000,animation:"none",has_consume_particles:false}]',
    'b880 use Ann', 'T3', 'b880 info Ann', on('c', 0),
    '# a vote: Ann, Bob vote 2, Cid 3, Dan 3, Eve 1: a tie between 2 and 3 keeps the first', 'function b880:c/vote_open', 'b880 as Ann trigger b880.vote set 2',
    'b880 as Bob trigger b880.vote set 2', 'b880 as Cid trigger b880.vote set 3', 'b880 as Dan trigger b880.vote set 3', 'b880 as Eve trigger b880.vote set 1',
    'function b880:c/vote_count', 'b880 time 100 function b880:c/vote_count',
    '# in order', 'function b880:c/in_order', 'function b880:c/in_order', 'function b880:c/in_order', 'function b880:c/in_order',
    'b880 every 100 function b880:c/tick', 'T100'])

# ---------------------------------------------------------------- K50 stand-ins
run('X_standins', ['NEED P01', '# a second dimension', 'execute in minecraft:the_nether run tp P01 0.5 100 0.5', 'T5', 'b880 info P01',
    'execute in minecraft:overworld run tp P01 0.5 -60 0.5', 'T5', 'b880 info P01',
    '# wearing a banner', 'item replace entity P01 armor.head with minecraft:red_banner', 'b880 info P01'])

if RESTART:
    # ------------------------------------------------------------ K43 across a restart
    s.stop()
    s = srv.Server(V, packs={'b880': f'{srv.S}/packs/{V}/b880'}, fresh=False)
    JOINED.clear()
    run('I_restart', ['b880 join I01', 'b880 join I04', 'T2', 'scoreboard players get I01 b880.isl', 'b880 info I01', 'scoreboard players get #next b880.isl',
                      'gamerule immediate_respawn true', 'kill I04', 'T2', 'b880 respawn I04', 'b880 info I04', 'b880 snap restart'])
s.stop()
print('done')
