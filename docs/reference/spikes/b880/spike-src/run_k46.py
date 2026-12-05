# B880 spike, K46: what a round of each of the twelve built games leaves behind. Each game's exported content pack
# ($S/games/<v>/msm_sample_<game>.zip) alone on a fresh void world with four stand-ins: a snapshot (`b880 snap`) and
# every vanilla game rule before a round, during it, after `stop`, and after a second round ended by `end` and its
# finish. Usage: python3 run_k46.py <26.3|26.4> [game ...]; writes results/k46-<version>.json with the differences.
import json, os, re, sys, time, zipfile
import srv

V = sys.argv[1]
S = srv.S
ONLY = sys.argv[2:]
RULES = [l.strip().strip("',") for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rules.txt')) if l.strip()]
VOID = {'generator-settings': '{"layers":[{"block":"minecraft:air","height":1}],"biome":"minecraft:the_void"}'}
PLAYERS = ['Ann', 'Bob', 'Cid', 'Dan']
games = sorted(f[len('msm_sample_'):-4] for f in os.listdir(f'{S}/games/{V}') if f.startswith('msm_sample_') and f.endswith('.zip'))
out = {'version': V, 'games': {}}
if os.path.exists(f'{S}/results/k46-{V}.json') and ONLY:
    out = json.load(open(f'{S}/results/k46-{V}.json'))


def snap(s, label):
    lines = s.cmd(f'b880 snap {label}')
    world = next((l for l in lines if f'snap {label} ' in l), '')
    players = {}
    for l in lines:
        m = re.search(rf'snapp {label} (\S+) (.*)$', l)
        if m:
            players[m.group(1)] = m.group(2)
    rules = {}
    for r in RULES:
        for l in s.cmd(f'gamerule {r}'):
            m = re.search(r'Game rule (\S+) is currently set to:? (\S+)', l)
            if m:
                rules[m.group(1)] = m.group(2)
    return {'world': re.sub(r'^.*?snap \S+ ', '', world), 'players': players, 'rules': rules}


def diff(a, b):
    d = {}
    if a['world'] != b['world']:
        d['world'] = {'before': a['world'], 'after': b['world']}
    r = {k: [a['rules'].get(k), v] for k, v in b['rules'].items() if a['rules'].get(k) != v}
    if r:
        d['rules'] = r
    norm = lambda x: re.sub(r' (hp|pos)=\S+', '', x or '')
    p = {n: {'before': a['players'].get(n), 'after': v} for n, v in b['players'].items() if norm(a['players'].get(n)) != norm(v)}
    if p:
        d['players'] = p
    return d


for g in games:
    if ONLY and g not in ONLY:
        continue
    d = f'{S}/games/{V}/x/{g}'
    if not os.path.isdir(d):
        zipfile.ZipFile(f'{S}/games/{V}/msm_sample_{g}.zip').extractall(d)
    ns = f'msm_sample_{g}'
    path = os.listdir(f'{d}/data/{ns}/function/msm_games/game')[0]
    fn = f'{ns}:msm_games/game/{path}'
    s = srv.Server(V, packs={g: d}, props=VOID)
    t0 = len(s.lines)
    for p in PLAYERS:
        s.cmd(f'b880 join {p}')
    s.cmd('gamerule max_entity_cramming 0')
    s.ticks(60)
    # The round is held off while the snapshot is taken: the lobby may already count the four players.
    s.cmd(f'function {fn}/stop')
    s.ticks(5)
    before = snap(s, 'before')
    s.cmd(f'function {fn}/begin')
    s.ticks(100)
    during = snap(s, 'during')
    s.cmd(f'function {fn}/stop')
    s.ticks(40)
    after_stop = snap(s, 'after_stop')
    s.cmd(f'function {fn}/begin')
    s.ticks(100)
    s.cmd(f'function {fn}/end')
    s.ticks(140)
    s.cmd(f'function {fn}/stop')
    s.ticks(5)
    after_end = snap(s, 'after_end')
    errors = [srv.strip(l) for l in s.lines[t0:] if re.search(r'Unknown or incomplete|Incorrect argument|ERROR|Exception', l)]
    s.stop()
    out['games'][g] = {'function': fn, 'before': before, 'during': diff(before, during), 'after_stop': diff(before, after_stop),
                       'after_end': diff(before, after_end), 'errors': errors[:20], 'startup_errors': s.errors}
    json.dump(out, open(f'{S}/results/k46-{V}.json', 'w'), indent=1)
    print(f'--- {g}: stop {len(out["games"][g]["after_stop"])} end {len(out["games"][g]["after_end"])}', flush=True)
print('done')
