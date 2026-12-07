"""B1030 spike: turns the GameTest's raw output (B1030SpikeTest, one JSON a job) into the results files.

Usage: python3 analyse.py <raw dir> <results dir> <target id>
Writes, into <results dir>: s29-sea-thresholds.json, s16-nether-climate.json, s15-nether.json (S15, S16 shares,
S17), s19-s20-end.json, carvers-<source>.json (S24, cells), s24-s26-carvers.json (summary), s25-strip.json,
s28-ranges.json. Raw files stay out of the repository.
"""
import glob
import json
import math
import os
import statistics
import sys

raw, out, target = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
jobs = [json.load(open(p)) for p in sorted(glob.glob(os.path.join(raw, '[0-9][0-9][0-9]-*.json')))]
SEEDS = ['0', '12345', '-7046235981325167892']


def r(v, n=4):
    return None if v is None else round(v, n)


def dump(name, data):
    with open(os.path.join(out, name), 'w') as f:
        json.dump(data, f, indent=1, sort_keys=True)
        f.write('\n')


def pct(values, p):
    v = sorted(values)
    if not v:
        return None
    k = (len(v) - 1) * p
    lo, hi = math.floor(k), math.ceil(k)
    return v[lo] + (v[hi] - v[lo]) * (k - lo)


def name_of(source):
    return source.split(':', 1)[1].split('#')[0].replace(':', '_').replace('/', '_')


# --- S29 ------------------------------------------------------------------------------------------------------------
for job in jobs:
    if job['action'] != 'sweep':
        continue

    def kind(b):
        b = b.split(':')[1]
        if b == 'mushroom_fields':
            return 'mushroom'
        if b.startswith('deep_') and b.endswith('ocean'):
            return 'deep'
        if b.endswith('ocean'):
            return 'ocean'
        if b in ('beach', 'snowy_beach', 'stony_shore'):
            return 'coast'
        return 'land'

    edges = {'mushroom|deep': [], 'deep|ocean': [], 'ocean|land': [], 'coast|land': []}
    for row in job['rows']:
        steps = list(zip(row[4::2], row[5::2]))
        for (c0, b0), (c1, b1) in zip(steps, steps[1:]):
            k0, k1 = kind(b0), kind(b1)
            if k0 == 'mushroom' and k1 == 'deep':
                edges['mushroom|deep'].append(c1)
            elif k0 == 'deep' and k1 == 'ocean':
                edges['deep|ocean'].append(c1)
            elif k0 == 'ocean' and k1 in ('coast', 'land'):
                edges['ocean|land'].append(c1)
            elif k0 == 'coast' and k1 == 'land':
                edges['coast|land'].append(c1)
    # A transition at c (sampled every 0.0005) means the threshold lies in (c - 0.0005, c].
    res = {}
    for k, v in edges.items():
        if not v:
            continue
        res[k] = {'rows': len(v), 'firstNewMin': min(v) / 10000, 'firstNewMax': max(v) / 10000,
                  'threshold': round(round(min(v) / 10000 / 0.005) * 0.005, 3)}
    dump('s29-sea-thresholds.json', {
        'about': "Minecraft's overworld biome list swept along continentalness (step 0.0005) at 2,268 points of the "
                 'other parameters (temperature 6, humidity 6, erosion 9, weirdness 7, depth 0); each edge is the '
                 'first continentalness where the biome changes kind. Read as B920 S2 did, from the game.',
        'rows': len(job['rows']), 'edges': res})


# --- the Nether -----------------------------------------------------------------------------------------------------
def quantiles(values, steps=200):
    v = sorted(values)
    return [round(v[min(len(v) - 1, round(i / steps * (len(v) - 1)))] / 10000, 4) for i in range(steps + 1)]


def cdf_table(values):
    """The table in CLIMATE_CDF's form: [value, share below] at every 0.05 from -1 to 1."""
    v = sorted(x / 10000 for x in values)
    n = len(v)
    out_ = []
    import bisect
    for i in range(41):
        x = round(-1 + i * 0.05, 2)
        out_.append([x, round(bisect.bisect_left(v, x) / n, 4)])
    return out_


nether = {}
climate = {}
for job in jobs:
    if job['action'] != 'nether':
        continue
    did = name_of(job['source'])
    d = {'source': job['source'], 'seeds': {}}
    temps, hums = [], []
    for s in SEEDS:
        o = job['seeds'].get(s)
        if o is None or 'error' in o:
            d['seeds'][s] = {'error': o and o.get('error')}
            continue
        names = o['biomeNames']
        grid = o['grid']
        shares = {names[i]: r(grid.count(i) / len(grid)) for i in sorted(set(grid))}
        km = 2 * (len(o['tx']) - 1) * o['transectStep'] / 1000
        changes = sum(a != b for line in (o['tx'], o['tz']) for a, b in zip(line, line[1:]))
        m = {'biomeShares': shares, 'biomeChangesPerKm': r(changes / km, 3), 'terrainChunkMs': r(o['terrainChunkMs'], 2)}
        if 'roofTop' in o:
            b = o['blocks']
            band = sum(b.values())
            m['cavernAirShare'] = r(b.get('minecraft:air', b.get('air', 0)) / band) if band else None
            m['lavaShare'] = r(b.get('minecraft:lava', 0) / band) if band else None
            solid = {k: v for k, v in b.items() if k not in ('air', 'minecraft:lava')}
            ssum = sum(solid.values())
            m['solidInBand'] = {k: r(v / ssum) for k, v in sorted(solid.items(), key=lambda kv: -kv[1])[:4]} if ssum else {}
            lava = [y for y in o['lavaTop'] if y > -10 ** 6]
            m['lavaSurfaceMedian'] = pct(lava, 0.5)
            m['lavaSurfaceP90'] = pct(lava, 0.9)
            m['lavaColumns'] = r(len(lava) / len(o['lavaTop']))
            m['ceilingMedian'] = pct(o['ceiling'], 0.5)
            m['roofTopMedian'] = pct(o['roofTop'], 0.5)
            m['floorMedian'] = pct(o['floor'], 0.5)
        tr = [[0] * 4 for _ in range(4)]
        cells = 0
        for c in o['carved'].values():
            cells += c['cells']
            for i in range(4):
                for j in range(4):
                    tr[i][j] += c['transitions'][i][j]
        m['carvedShare'] = r(sum(map(sum, tr)) / cells, 5)
        m['carvedTo'] = {'water': tr[0][1], 'lava': tr[0][2], 'air': tr[0][3]}
        d['seeds'][s] = m
        temps += o['temperature']
        hums += o['humidity']
    climate[did] = {'temperature': quantiles(temps), 'humidity': quantiles(hums),
                    'temperatureCdf': cdf_table(temps), 'humidityCdf': cdf_table(hums), 'samples': len(temps)}
    nether[did] = d
if nether:
    dump('s15-s17-nether.json', nether)
    keep = {k: v for k, v in climate.items() if k in ('b1030_n_vanilla', 'b1030_n_msm')}
    dump('s16-nether-climate.json', {
        'about': 'The Nether climate parameters as the game samples them (16,384 points 48 blocks apart at y 64, '
                 'three seeds): quantiles at every 0.5 % and the share below each value from -1 to 1 by 0.05 (the '
                 "form of the worldgen plugin's CLIMATE_CDF). b1030_n_vanilla: Minecraft's Nether settings (a fact "
                 "of the target); b1030_n_msm: the MCSuperMods Nether's own climate noises (a constant).",
        'tables': keep})


# --- the End --------------------------------------------------------------------------------------------------------
end = {}
for job in jobs:
    if job['action'] != 'end':
        continue
    did = name_of(job['source'])
    d = {'source': job['source'], 'seeds': {}}
    for s in SEEDS:
        o = job['seeds'].get(s)
        if o is None or 'error' in o:
            d['seeds'][s] = {'error': o and o.get('error')}
            continue
        names = o['biomeNames']
        grid = o['grid']
        mid = o['middleBiomes']
        m = {'biomeShares': {names[i]: r(grid.count(i) / len(grid)) for i in sorted(set(grid))},
             'middleBiomes': {names[i]: mid.count(i) for i in sorted(set(mid))}, 'fight': o['fight']}
        for part in ('mid', 'outer'):
            cols = o[part]
            n = len(cols['top'])
            side = int(round(math.sqrt(n)))
            span, step = cols['span'], cols['step']
            land, land_far, thick = 0, 0, []
            far_n = 0
            for i in range(side):
                for j in range(side):
                    x, z = -span + i * step, -span + j * step
                    k = i * side + j
                    solid = cols['solid'][k]
                    dist = math.hypot(x, z)
                    if part == 'outer' and dist < 1100:
                        continue
                    far_n += 1
                    if solid > 0:
                        land_far += 1
                        thick.append(solid)
            m[part] = {'columns': far_n, 'landShare': r(land_far / far_n) if far_n else None,
                       'meanThickness': r(statistics.mean(thick), 2) if thick else 0,
                       'p90Thickness': pct(thick, 0.9)}
            m[part + 'Raw'] = cols
        d['seeds'][s] = m
    end[did] = d
if end:
    ref = end.get('b1030_e_vanilla')
    for did, d in end.items():
        for s, m in d['seeds'].items():
            if 'midRaw' not in m:
                continue
            if ref and s in ref['seeds'] and 'midRaw' in ref['seeds'][s]:
                a, b = ref['seeds'][s]['midRaw'], m['midRaw']
                same = sum(x == y for x, y in zip(a['solid'], b['solid']))
                m['middleSameAsVanilla'] = r(same / len(a['solid']))
                # Outer columns 1,100 blocks or more from the middle, compared column by column.
                oa, ob = ref['seeds'][s]['outerRaw'], m['outerRaw']
                side = int(round(math.sqrt(len(oa['solid']))))
                ch = tot = 0
                for i in range(side):
                    for j in range(side):
                        x, z = -oa['span'] + i * oa['step'], -oa['span'] + j * oa['step']
                        if math.hypot(x, z) < 1100:
                            continue
                        tot += 1
                        ch += oa['solid'][i * side + j] != ob['solid'][i * side + j]
                m['outerChangedVsVanilla'] = r(ch / tot)
    for d in end.values():
        for s, m in d['seeds'].items():
            m.pop('midRaw', None)
            m.pop('outerRaw', None)
    dump('s19-s20-end.json', end)


# --- carvers --------------------------------------------------------------------------------------------------------
summary = {}
for job in jobs:
    if job['action'] != 'carvers':
        continue
    did = name_of(job['source'])
    cells_out = {'about': 'Carved cells (S24): for each seed and chunk at the terrain status, the cells whose class '
                          'differs from the same chunk of a twin level without carvers (same noise settings and '
                          'seed, one biome without carvers). Classes 0 solid, 1 water, 2 lava, 3 air. runs: column '
                          '(lx * 16 + lz), y from, length, class before, class after; chunks without runs give the '
                          'count only.', 'source': job['source'], 'target': target, 'seeds': {}}
    sm = {'source': job['source'], 'seeds': {}}
    for s in SEEDS:
        o = job['seeds'].get(s)
        if o is None or 'error' in o:
            sm['seeds'][s] = {'error': o and o.get('error')}
            continue
        chunks = o['chunks']
        cells_out['seeds'][s] = {'minY': o['minY'], 'height': o['height'], 'sea': o['sea'], 'chunks': {
            k: {kk: v[kk] for kk in ('changed', 'runs') if kk in v} for k, v in chunks.items()}}
        shares = [c['changed'] / c['cells'] for c in chunks.values()]
        tr = [[0] * 4 for _ in range(4)]
        place = [[0] * 4 for _ in range(4)]
        by_y = {}
        for c in chunks.values():
            for i in range(4):
                for j in range(4):
                    tr[i][j] += c['transitions'][i][j]
                    place[i][j] += c['byPlace'][i][j]
            for y, w, l, a in c['byY']:
                e = by_y.setdefault(y, [0, 0, 0])
                e[0] += w
                e[1] += l
                e[2] += a
        lava_ys = [y for y, e in by_y.items() if e[1]]
        air_ys = [y for y, e in by_y.items() if e[2]]
        sm['seeds'][s] = {
            'chunks': len(shares), 'carvedShareMean': r(statistics.mean(shares), 5),
            'carvedShareP10': r(pct(shares, 0.1), 5), 'carvedShareP50': r(pct(shares, 0.5), 5),
            'carvedShareP90': r(pct(shares, 0.9), 5), 'carvedShareMax': r(max(shares), 5),
            'chunksWithNone': sum(x == 0 for x in shares),
            'transitions': {'solidToWater': tr[0][1], 'solidToLava': tr[0][2], 'solidToAir': tr[0][3],
                            'waterToAir': tr[1][3], 'waterToLava': tr[1][2], 'lavaToAir': tr[2][3]},
            'fillByPlace': {p: {'water': place[i][1], 'lava': place[i][2], 'air': place[i][3]} for i, p in
                            enumerate(('atOrBelowMinYPlus8', 'besideFluidBefore', 'underSea', 'other'))},
            'lavaFillYRange': [min(lava_ys), max(lava_ys)] if lava_ys else None,
            'airFillYRange': [min(air_ys), max(air_ys)] if air_ys else None,
            'terrainChunkMs': r(o['terrainChunkMs'], 1)}
    summary[did] = sm
    with open(os.path.join(out, f'carvers-{did}.json'), 'w') as f:
        json.dump(cells_out, f, separators=(',', ':'), sort_keys=True)
        f.write('\n')
if summary:
    dump('s24-s26-carvers.json', summary)

for job in jobs:
    if job['action'] != 'strip':
        continue
    seeds = {}
    for seed in SEEDS:
        o = job['seeds'].get(seed)
        if o is None or 'chunks' not in o:
            continue
        rows = []
        for k, c in sorted(o['chunks'].items(), key=lambda kv: (int(kv[0].split(',')[1]), int(kv[0].split(',')[0]))):
            cx, cz = map(int, k.split(','))
            rows.append([cx, cz, c['biome'], c['changed']])
        # How far carving reaches into a square without carvers: for every carved chunk whose own biome has none,
        # the distance in chunks (the larger of the two axes) to the nearest chunk whose biome has carvers. The
        # board's squares are 32 chunks (scale 5); the square holding chunk 0,0 is the `on` biome (read from the
        # rows), and squares alternate.
        def on_at(x, z):
            return ((x >> 5) + (z >> 5)) % 2 == 0
        assert all(on_at(cx, cz) == b.endswith('/on') for cx, cz, b, _ in rows)
        reach = []
        off_chunks = off_carved = 0
        for cx, cz, b, n in rows:
            if b.endswith('/off'):
                off_chunks += 1
                if n:
                    off_carved += 1
                    reach.append(min(max(abs(dx), abs(dz)) for dx in range(-12, 13) for dz in range(-12, 13)
                                     if on_at(cx + dx, cz + dz)))
        seeds[seed] = {'rows': rows, 'offChunks': off_chunks, 'offChunksCarved': off_carved,
                       'reachChunks': sorted(reach), 'maxReachChunks': max(reach, default=0)}
    dump('s25-strip.json', {'about': 'Chunks across the checkerboard edge of c_board (512-block squares, carvers on '
                                     'in one biome, off in the other), three seeds: chunk x, chunk z, biome at the '
                                     'chunk centre, carved cells; and how far (in chunks) carving reaches into the '
                                     'squares without carvers.', 'source': job['source'], 'seeds': seeds})


# --- S28 ------------------------------------------------------------------------------------------------------------
heights = {}
for job in jobs:
    if job['action'] != 'heights':
        continue
    did = name_of(job['source'])
    d = {}
    for s in SEEDS:
        o = job['seeds'][s]
        h = o['h']
        sea = o['sea']
        cols = len(h)
        diffs, land_diffs = [], []
        for c in range(0, cols, 16):
            g = h[c:c + 16]
            for a in range(4):
                for b in range(4):
                    if a < 3:
                        diffs.append(abs(g[a * 4 + b] - g[(a + 1) * 4 + b]))
                    if b < 3:
                        diffs.append(abs(g[a * 4 + b] - g[a * 4 + b + 1]))
            if min(g) >= sea:
                land_diffs += [abs(g[i] - g[i + 1]) for i in range(15) if i % 4 != 3]
        d[s] = {'h50': pct(h, 0.5), 'h95': pct(h, 0.95), 'hMax': max(h), 'landColumns': r(sum(y >= sea for y in h) / cols),
                'roughness': r(statistics.mean(diffs), 3),
                'landRoughness': r(statistics.mean(land_diffs), 3) if land_diffs else None,
                'atBuildLimit': sum(y >= o['minY'] + o['height'] - 1 for y in h)}
    keys = ['h50', 'h95', 'hMax', 'landColumns', 'roughness', 'landRoughness', 'atBuildLimit']
    d['mean'] = {k: r(statistics.mean(d[s][k] for s in SEEDS if d[s][k] is not None), 3) for k in keys}
    heights[did] = d
if heights:
    dump('s28-ranges.json', heights)
print('analysed', len(jobs), 'jobs into', out)
