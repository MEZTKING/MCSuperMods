# B880 spike, K44 and K47: builds packs of several fixture games by hand from the exported content packs
# (`$S/games/<v>/msm_sample_<game>.zip`, written by the community games golden test with MSM_SAMPLE_COMMUNITY_GAMES_OUT).
# Usage: python3 merge.py <26.3|26.4>. Writes into $S/packs/<v>/:
#   night_naive  Lifesteal, Spleef and Parkour lowered into one namespace `msm_night` (every `msm_sample_<game>` renamed),
#                Spleef's arena moved 200 blocks east; function tags merged by their values, any other file two games
#                write is kept from the last game (Parkour). The collisions are listed in $S/results/merge-<v>.json.
#   night_held   the same with the collisions resolved by hand (one world setup that places both arenas) and every game
#                held: its tick starts with a guard on `#<path>.chosen`, and `msm_night:night/{choose,release}/<path>`
#                set it. `night/held12` holds twelve such guards over twelve holders nobody chose (the cost of K44).
#   sep_spleef, sep_parkour, sep_lifesteal   each game in its own namespace (Spleef moved east), as exported.
#   scoped_spleef, scoped_parkour   the same with every `@a` and player `@e` of the game's functions narrowed to the
#                players queued for it (tag `<ns>.q`): two games at once (K47).
import json, os, re, shutil, sys, zipfile

V = sys.argv[1]
S = os.environ.get('B880_SCRATCH', os.path.dirname(os.path.abspath(__file__)))
GAMES = ['lifesteal', 'spleef', 'parkour']
NS = 'msm_night'
DX = 200
OUT = f'{S}/packs/{V}'
SRC = f'{S}/games/{V}/x'
FORMAT = {'26.3': [121, 0], '26.4': [126, 0]}


def unzip(game):
    d = f'{SRC}/{game}'
    if not os.path.isdir(d):
        with zipfile.ZipFile(f'{S}/games/{V}/msm_sample_{game}.zip') as z:
            z.extractall(d)
    return d


def files(game):
    """{relative path under data/: text} of a game's data pack (structures as bytes)."""
    root = f'{unzip(game)}/data'
    out = {}
    for dp, _, fs in os.walk(root):
        for f in fs:
            p = os.path.join(dp, f)
            rel = os.path.relpath(p, root)
            out[rel] = open(p, 'rb').read() if f.endswith('.nbt') else open(p).read()
    return out


def shift_line(line):
    """Moves one function line's positions DX blocks east (the forms Spleef's lowering writes)."""
    num = r'(-?\d+(?:\.\d+)?)'

    def add(m, *groups):
        s, parts, last = m.group(0), [], 0
        for g in groups:
            a, b = m.span(g)
            a -= m.start()
            b -= m.start()
            v = float(m.group(g)) + DX
            parts.append(s[last:a] + (str(int(v)) if '.' not in m.group(g) else f'{v:.1f}'))
            last = b
        return ''.join(parts) + s[last:]

    line = re.sub(rf'(?:tp @[as] |spawnpoint @s |setworldspawn |spreadplayers |place template \S+ ){num}', lambda m: add(m, 1), line)
    line = re.sub(rf'forceload (?:add|remove) {num} {num} {num} {num}', lambda m: add(m, 1, 3), line)
    line = re.sub(rf'fill {num} {num} {num} {num}', lambda m: add(m, 1, 4), line)
    line = re.sub(r'(?<![a-z])x=(-?\d+)', lambda m: m.group(0) if m.group(1) == '-30000000' else f'x={int(m.group(1)) + DX}', line)
    return line


def shift(fs):
    out = {}
    for rel, text in fs.items():
        if rel.endswith('.mcfunction'):
            text = '\n'.join(shift_line(l) for l in text.split('\n'))
        elif '/predicate/' in rel:
            j = json.loads(text)
            x = j.get('predicate', {}).get('position', {}).get('x')
            if x:
                for k in ('min', 'max'):
                    x[k] += DX
            text = json.dumps(j, indent=2, sort_keys=True) + '\n'
        out[rel] = text
    return out


def rename(fs, old, new):
    out = {}
    for rel, text in fs.items():
        rel2 = rel.replace(old, new)
        out[rel2] = text if isinstance(text, bytes) else text.replace(old, new)
    return out


def scope(fs, ns, path):
    """Narrows every `@a` and player `@e` in the game's functions to the players queued for it (tag `<ns>.q`)."""
    q = f'{ns}.q'
    out = {}
    for rel, text in fs.items():
        if rel.endswith('.mcfunction') and f'/function/msm_games/game/{path}/' in '/' + rel or rel.endswith('.mcfunction') and f'/function/{path}/' in '/' + rel:
            text = re.sub(r'@a(?!\[)', f'@a[tag={q}]', text)
            text = text.replace('@a[', f'@a[tag={q},').replace(f'@a[tag={q},tag={q}]', f'@a[tag={q}]')
            text = text.replace('@e[type=minecraft:player', f'@e[type=minecraft:player,tag={q}')
        out[rel] = text
    return out


def write(name, fs, desc):
    d = f'{OUT}/{name}'
    shutil.rmtree(d, ignore_errors=True)
    for rel, text in fs.items():
        p = f'{d}/data/{rel}'
        os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, 'wb' if isinstance(text, bytes) else 'w').write(text)
    fmt = FORMAT[V]
    json.dump({'pack': {'description': desc, 'min_format': fmt, 'max_format': fmt}}, open(f'{d}/pack.mcmeta', 'w'), indent=2)


def merge(parts):
    """Merges {game: files}; returns (files, collisions)."""
    out, owner, collisions = {}, {}, {}
    for game, fs in parts.items():
        for rel, text in fs.items():
            if rel not in out:
                out[rel], owner[rel] = text, [game]
                continue
            same = out[rel] == text
            if '/tags/' in rel and rel.endswith('.json'):
                a, b = json.loads(out[rel]), json.loads(text)
                vals = a['values'] + [v for v in b['values'] if v not in a['values']]
                out[rel] = json.dumps({'values': vals}, indent=2) + '\n'
                how = 'same' if same else 'tag values merged'
            else:
                how = 'same' if same else f'kept {game}\'s (last wins)'
                out[rel] = text
            owner[rel].append(game)
            collisions[rel] = {'file': rel, 'games': list(owner[rel]), 'resolution': how}
    return out, list(collisions.values())


raw = {g: files(g) for g in GAMES}
raw['spleef'] = shift(raw['spleef'])
for g in GAMES:
    write(f'sep_{g}', raw[g], f'B880 {g} alone' + (' (moved east)' if g == 'spleef' else ''))
for g in ('spleef', 'parkour'):
    write(f'scoped_{g}', scope(raw[g], f'msm_sample_{g}', g), f'B880 {g} scoped to its queue')

named = {g: rename(raw[g], f'msm_sample_{g}', NS) for g in GAMES}
naive, collisions = merge(named)
write('night_naive', naive, 'B880 three games in one namespace, as lowered')

# What the round engine shares across games in one namespace, by name (objectives, storage, holders' objective).
shared = {}
for g in GAMES:
    for rel, text in named[g].items():
        if not rel.endswith('.mcfunction'):
            continue
        for m in re.finditer(r'scoreboard objectives add (\S+)', text):
            shared.setdefault(('objective', m.group(1)), set()).add(g)
        for m in re.finditer(r'storage (\S+)', text):
            shared.setdefault(('storage', m.group(1)), set()).add(g)
        for m in re.finditer(r'team add (\S+)', text):
            shared.setdefault(('team', m.group(1)), set()).add(g)
        for m in re.finditer(r'gamerule (\S+) (\S+)', text):
            shared.setdefault(('gamerule', m.group(1)), set()).add(f'{g}={m.group(2)}')
        for m in re.finditer(r'(worldborder|setworldspawn|difficulty|defaultgamemode|time set|weather)\b', text):
            shared.setdefault(('world', m.group(1)), set()).add(g)
shared_list = [{'what': k[0], 'name': k[1], 'games': sorted(v)} for k, v in sorted(shared.items()) if len(v) > 1 or k[0] in ('gamerule', 'world')]

# night_held: the world setup by hand, every game held.
held = dict(naive)
ws = 'msm_night/function/msm_games/world_setup'
for part in ('first_join', 'world_start', 'start', 'load'):
    lines = []
    for g in GAMES:
        t = named[g].get(f'{ws}/{part}.mcfunction')
        if t:
            lines += [l for l in t.split('\n') if l and l not in lines]
    held[f'{ws}/{part}.mcfunction'] = '\n'.join(lines) + '\n'
for g in GAMES:
    tick = f'msm_night/function/msm_games/game/{g}/tick.mcfunction'
    held[tick] = f'execute unless score #{g}.chosen {NS}.msm_game matches 1 run return 0\n' + held[tick]
    held[f'msm_night/function/night/choose/{g}.mcfunction'] = f'scoreboard players set #{g}.chosen {NS}.msm_game 1\n'
    held[f'msm_night/function/night/release/{g}.mcfunction'] = (
        f'function {NS}:msm_games/game/{g}/stop\nscoreboard players set #{g}.chosen {NS}.msm_game 0\n')
held['msm_night/function/night/held12.mcfunction'] = ''.join(
    f'execute if score #g{i}.chosen {NS}.msm_game matches 1 run function {NS}:night/never\n' for i in range(1, 13))
held['msm_night/function/night/never.mcfunction'] = 'say never\n'
write('night_held', held, 'B880 three games in one namespace, held behind a lobby')

os.makedirs(f'{S}/results', exist_ok=True)
json.dump({'version': V, 'games': GAMES, 'spleef_moved_east': DX, 'file_collisions': collisions, 'shared_names': shared_list},
          open(f'{S}/results/merge-{V}.json', 'w'), indent=1)
moved = sorted({l for rel, t in raw['spleef'].items() if rel.endswith('.mcfunction') for l in t.split('\n')
                if re.search(r'\b(tp|fill|forceload|place|setworldspawn|spawnpoint|spreadplayers)\b|x=', l)})
print(f'{len(collisions)} file collisions, {len(shared_list)} shared names; Spleef lines with a place:')
print('\n'.join('  ' + l[:160] for l in moved))
