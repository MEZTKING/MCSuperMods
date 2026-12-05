# B880 spike: several built games on one server (K37, K44, K45, K47, K49), from the packs merge.py writes.
# Usage: python3 run_games.py <26.3|26.4> [group ...]; groups: N (one namespace as lowered), L (held behind a lobby, a
# player joining mid-round, the guards' cost), W (two games at once: as lowered, then scoped), Q (a series of Spleef).
# Writes results/games-<version>.json. Each group runs on a fresh world.
import json, os, re, shutil, sys, time
import srv

V = sys.argv[1]
ONLY = sys.argv[2:]
OUT = f'{srv.S}/results'
PK = f'{srv.S}/packs/{V}'
NOISE = re.compile(r"Saving chunks|Can't keep up|MARK\d+X|Saving the game|All dimensions are saved|Saved the game|logged in with entity id|^\s+at |StacklessClosedChannelException|Failed to deliver packet|B880SEE \S+ (chat|actionbar|title|subtitle) |Sprint|sprint")
results = {'version': V, 'scenarios': {}}
VOID = {'generator-settings': '{"layers":[{"block":"minecraft:air","height":1}],"biome":"minecraft:the_void"}'}


def scenario(name, packs, steps, props=None):
    if ONLY and name[0] not in ONLY:
        return
    s = srv.Server(V, packs={k: f'{PK}/{v}' for k, v in packs.items()}, props=props)
    rec = []
    for st in ['gamerule max_entity_cramming 0', 'gamerule spawn_mobs false'] + steps:
        if st.startswith('#'):
            rec.append(st)
        elif re.fullmatch(r'T\d+', st):
            s.ticks(int(st[1:]))
            rec.append(st)
        else:
            s.cmd(st)
            rec.append('> ' + st)
    time.sleep(0.3)
    lines = [srv.strip(l) for l in s.lines if not NOISE.search(l)]
    results['scenarios'][name] = {'packs': packs, 'steps': rec, 'console': lines, 'startup_errors': s.errors}
    s.stop()
    json.dump(results, open(f'{OUT}/games-{V}' + ('-' + ''.join(ONLY) if ONLY else '') + '.json', 'w'), indent=1)
    print(f'--- {name}: {len(lines)} lines', flush=True)


def join(*names):
    return [f'b880 join {n}' for n in names]


def states(ns, games):
    return [f'scoreboard players get #{g}.state {ns}' for g in games]


def infos(*names):
    return [f'b880 info {n}' for n in names]


FIVE = ['Ann', 'Bob', 'Cid', 'Dan', 'Eve']
N3 = ['lifesteal', 'spleef', 'parkour']

# ---------------------------------------------------------------- K44 three games in one namespace, as lowered
scenario('N_naive', {'night': 'night_naive'}, join('Ann', 'Bob') + ['T40'] + states('msm_night.msm_game', N3) + infos('Ann', 'Bob') + [
    '# which arenas were placed: Spleef (moved east) and Parkour', 'b880 count 187 95 -17 234 100 30', 'b880 count -23 98 -10 24 101 37',
    'data get storage msm_night:msm_games', 'T200', '# 12 seconds on'] + states('msm_night.msm_game', N3) + infos('Ann', 'Bob') + [
    'scoreboard players get Ann msm_night.msm_game', 'b880 snap naive', 'T200'] + states('msm_night.msm_game', N3) + infos('Ann', 'Bob') + [
    'b880 snap naive2'], VOID)

# ---------------------------------------------------------------- K44, K45, K49 held behind a lobby
L = ['# nobody chose: the three games are held'] + join('Ann', 'Bob', 'Cid', 'Dan') + ['T40'] + infos('Ann') + [
    'b880 count 187 95 -17 234 100 30', 'b880 count -23 98 -10 24 101 37', 'T200'] + states('msm_night.msm_game', N3) + [
    '# the cost of a tick with the three games held; twelve guards', 'b880 every 100 function #msm_night:msm_games/tick', 'T100',
    'b880 time 100 function msm_night:night/held12',
    '# Spleef chosen: its lobby counts, the round starts', 'function msm_night:night/choose/spleef', 'T200'] + states('msm_night.msm_game', N3) + \
    infos('Ann', 'Bob', 'Cid', 'Dan') + [
    '# Eve joins in the middle of the round', 'b880 join Eve', 'T5', 'b880 info Eve', 'tag Eve list', 'scoreboard players get Eve msm_night.msm_game',
    '# Bob, Cid, Dan fall out: Ann wins; the ending; back to the lobby', 'tp Bob 200.5 80 0.5', 'tp Cid 200.5 80 0.5', 'tp Dan 200.5 80 0.5', 'T5'] + \
    states('msm_night.msm_game', N3) + ['T140'] + states('msm_night.msm_game', N3) + infos(*FIVE) + ['b880 snap after_spleef',
    '# Spleef released, Parkour chosen', 'function msm_night:night/release/spleef', 'function msm_night:night/choose/parkour', 'T300'] + \
    states('msm_night.msm_game', N3) + infos(*FIVE) + ['scoreboard players get Ann msm_night.msm_game', 'b880 snap parkour',
    '# K49: the tick with Parkour played by 20 players and two games held'] + join(*[f'P{i:02d}' for i in range(1, 16)]) + [
    'function msm_night:night/release/parkour', 'function msm_night:night/choose/parkour', 'T300'] + states('msm_night.msm_game', N3) + [
    'b880 every 100 function #msm_night:msm_games/tick', 'T100',
    '# K49: Spleef with 16 in and 4 watching', 'function msm_night:night/release/parkour', 'function msm_night:night/choose/spleef', 'T200'] + \
    states('msm_night.msm_game', N3) + ['b880 every 100 function #msm_night:msm_games/tick', 'T100']
scenario('L_held', {'night': 'night_held'}, L, VOID)

# ---------------------------------------------------------------- K47 two games at once in one world
W0 = join(*FIVE) + ['T40'] + states('msm_sample_spleef.msm_game', ['spleef']) + states('msm_sample_parkour.msm_game', ['parkour']) + infos(*FIVE)
scenario('W_as_lowered', {'spleef': 'sep_spleef', 'parkour': 'sep_parkour'}, W0 + ['T200'] + states('msm_sample_spleef.msm_game', ['spleef']) +
         states('msm_sample_parkour.msm_game', ['parkour']) + infos(*FIVE) + ['tag Ann list', 'tag Cid list', 'b880 snap both'], VOID)
Q = ['tag Ann add msm_sample_spleef.q', 'tag Bob add msm_sample_spleef.q', 'tag Cid add msm_sample_parkour.q', 'tag Dan add msm_sample_parkour.q']
scenario('W_scoped', {'spleef': 'scoped_spleef', 'parkour': 'scoped_parkour'}, join(*FIVE) + Q + ['T40'] + infos(*FIVE) + ['T200'] +
         states('msm_sample_spleef.msm_game', ['spleef']) + states('msm_sample_parkour.msm_game', ['parkour']) + infos(*FIVE) + [
    'tag Ann list', 'tag Cid list', 'tag Eve list', 'gamerule block_drops', 'gamerule fall_damage', 'b880 snap both_playing',
    '# Bob falls out of Spleef: Ann wins; Parkour goes on', 'tp Bob 200.5 80 0.5', 'T150'] + states('msm_sample_spleef.msm_game', ['spleef']) +
         states('msm_sample_parkour.msm_game', ['parkour']) + infos(*FIVE) + ['gamerule block_drops', 'b880 snap spleef_done',
    '# what a game a player is not in still does to them: the world-wide rules', 'gamerule pvp', 'worldborder get'], VOID)

# ---------------------------------------------------------------- K37 a series: Spleef best of three for two, with a watcher
sp = f'{PK}/series_spleef'
shutil.rmtree(sp, ignore_errors=True)
shutil.copytree(f'{PK}/sep_spleef', sp)
G = f'{sp}/data/msm_sample_spleef/function/msm_games/game/spleef'
T = f'{sp}/data/msm_sample_spleef/tags/function/msm_games/game/spleef'
O = 'msm_sample_spleef.msm_game'
b = open(f'{G}/begin.mcfunction').read().replace('sort=random,limit=16', 'sort=random,limit=2')
open(f'{G}/begin.mcfunction', 'w').write(b)
# after: next_round, as round.ts lowers it (reset, start), but the start held back once the match is over: the missing hook.
open(f'{G}/finish.mcfunction', 'w').write(
    f'function msm_sample_spleef:msm_games/game/spleef/reset\n'
    f'execute unless score #spleef.match_over {O} matches 1 run function msm_sample_spleef:msm_games/game/spleef/start\n'
    f'execute if score #spleef.match_over {O} matches 1 run function msm_sample_spleef:series/match_end\n')
os.makedirs(f'{sp}/data/msm_sample_spleef/function/series', exist_ok=True)
F = f'{sp}/data/msm_sample_spleef/function/series'
open(f'{F}/load.mcfunction', 'w').write('scoreboard objectives add msm_sample_spleef.wins dummy\n')
open(f'{F}/won.mcfunction', 'w').write(
    'scoreboard players add @a[tag=msm_sample_spleef.game.spleef.winner] msm_sample_spleef.wins 1\n'
    'tellraw @a [{"text":"Series: "},{"selector":"@a[tag=msm_sample_spleef.game.spleef.winner]"},{"text":" has "},'
    '{"score":{"name":"@a[tag=msm_sample_spleef.game.spleef.winner,limit=1]","objective":"msm_sample_spleef.wins"}}]\n'
    f'execute if entity @a[scores={{msm_sample_spleef.wins=2..}}] run scoreboard players set #spleef.match_over {O} 1\n')
open(f'{F}/starting.mcfunction', 'w').write(
    'b880 log ["Q starting: winner of the last round still tagged: ",{"selector":"@a[tag=msm_sample_spleef.game.spleef.winner]"}]\n')
open(f'{F}/match_end.mcfunction', 'w').write(
    'tellraw @a [{"selector":"@a[scores={msm_sample_spleef.wins=2..}]"},{"text":" won the match!"}]\n'
    'b880 log ["Q match won by ",{"selector":"@a[scores={msm_sample_spleef.wins=2..}]"}]\n'
    'function msm_sample_spleef:msm_games/game/spleef/lobby/send\n'
    f'scoreboard players set #spleef.match_over {O} 0\nscoreboard players reset * msm_sample_spleef.wins\n')
for hook, fn in (('won', 'series/won'), ('starting', 'series/starting')):
    j = json.load(open(f'{T}/{hook}.json'))
    j['values'].append(f'msm_sample_spleef:{fn}')
    json.dump(j, open(f'{T}/{hook}.json', 'w'), indent=2)
lt = f'{sp}/data/minecraft/tags/function/load.json'
j = json.load(open(lt))
j['values'].append('msm_sample_spleef:series/load')
json.dump(j, open(lt, 'w'), indent=2)
KO = ['execute as @a[tag=msm_sample_spleef.game.spleef.in,limit=1,sort=arbitrary] run tp @s 200.5 80 0.5']
RND = infos('Ann', 'Bob', 'Cid') + ['scoreboard players list Ann', 'scoreboard players list Bob', 'scoreboard players list Cid'] + \
    ['execute as @a[tag=msm_sample_spleef.game.spleef.in] run b880 log ["Q in the round: ",{"selector":"@s"}]',
     'execute as @a[tag=msm_sample_spleef.game.spleef.watching] run b880 log ["Q watching: ",{"selector":"@s"}]',
     'execute as @a[tag=msm_sample_spleef.game.spleef.in] if items entity @s container.* minecraft:diamond_shovel run b880 log ["Q has the shovel: ",{"selector":"@s"}]',
     'b880 count 188 100 -12 211 100 11']
ROUND = ['T5'] + states(O, ['spleef']) + RND + KO + ['T5'] + states(O, ['spleef']) + ['scoreboard players list Ann', 'scoreboard players list Bob', 'scoreboard players list Cid', 'T110']
scenario('Q_series', {'spleef': 'series_spleef'}, join('Ann', 'Bob', 'Cid') + ['T40', '# round 1', 'T200', '# a hole in the floor before the round ends',
    'fill 195 100 -5 205 100 5 minecraft:air'] + ROUND + ['T100', '# round 2 (after: next_round)'] + ROUND + ['T100', '# round 3, if the match is not over'] + ROUND +
    ['T200'] + states(O, ['spleef']) + infos('Ann', 'Bob', 'Cid') + ['b880 snap after_match'], VOID)

print('done')
