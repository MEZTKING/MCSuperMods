"""B920 spike: summarise the GameTest measurements (designs-<v>.json, specials-<v>.json) into ids and numbers.

    python3 analyse.py <out dir with designs-26.3.json ...> [designs.json of the pack]

Writes results/measured-<v>.json (per design and seed: the metrics below, no raw grids), results/controls.json
(per control: the primary metric at lo, base and hi on each target and its direction), results/cdf.json (the
climate value histogram from the probe dimension) and results/mix.json (asked against measured biome shares).
Prints the control table as Markdown.
"""
import json
import math
import os
import statistics
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
RESULTS = os.path.join(HERE, '..', 'results')
VERSIONS = ['26.3', '26.4']
TARGET = {'26.3': 'mc-26.3', '26.4': 'mc-26.4'}


def facts(v):
    with open(os.path.join(RESULTS, f'facts-{TARGET[v]}.json')) as fh:
        return json.load(fh)


def sea_class(name):
    n = name.split(':')[1]
    return 'sea' if 'ocean' in n else 'river' if 'river' in n else 'beach' if 'beach' in n else 'land'


def pct(xs, q):
    xs = sorted(xs)
    if not xs:
        return None
    k = (len(xs) - 1) * q
    a, b = math.floor(k), math.ceil(k)
    return xs[a] + (xs[b] - xs[a]) * (k - a)


def metrics(design, seed, vfacts):
    biomes = design['biomes']
    names = [biomes[i] for i in seed['grid']]
    n = len(names)
    out = {'gridMs': seed['gridMs'], 'gridPoints': n}
    classes = [sea_class(b) for b in names]
    out['oceanShare'] = r(classes.count('sea') / n)
    out['riverShare'] = r(classes.count('river') / n)
    out['beachShare'] = r(classes.count('beach') / n)
    shares = {}
    for b in names:
        shares[b] = shares.get(b, 0) + 1 / n
    out['biomeShares'] = {b: r(s) for b, s in sorted(shares.items())}
    land = [b for b, c in zip(names, classes) if c == 'land']
    if land:
        own = [b for b in land if b.startswith('b920:land_')]
        if own:
            out['warmShare'] = r(sum('warm' in b for b in own) / len(own))
            out['wetShare'] = r(sum('wet' in b for b in own) / len(own))
        vanilla = [vfacts['biomes'][b] for b in land if b in vfacts['biomes']]
        if vanilla:
            out['meanTemperature'] = r(statistics.mean(x['temperature'] for x in vanilla))
            out['meanDownfall'] = r(statistics.mean(x['downfall'] for x in vanilla))
            out['warmShare'] = r(sum(x['climate'] == 'warm' for x in vanilla) / len(vanilla))
            out['frozenShare'] = r(sum(x['climate'] == 'frozen' for x in vanilla) / len(vanilla))
    km = 2 * 191 * 64 / 1000
    changes = switches = 0
    for axis in ('tx', 'tz'):
        line = [biomes[i] for i in seed[axis]]
        changes += sum(a != b for a, b in zip(line, line[1:]))
        sea = [sea_class(b) == 'sea' for b in line]
        switches += sum(a != b for a, b in zip(sea, sea[1:]))
    out['biomeChangesPerKm'] = r(changes / km)
    out['coastCrossingsPerKm'] = r(switches / km)
    if 'h' not in seed:
        return out
    h = seed['h']
    sea = design['sea']
    cols = len(h)
    out['landColumns'] = r(sum(y >= sea for y in h) / cols)
    out['voidColumns'] = r(sum(y < design['minY'] for y in h) / cols)
    out['h50'] = r(pct(h, 0.5), 1)
    out['h95'] = r(pct(h, 0.95), 1)
    out['hMax'] = max(h)
    # Columns are 4x4 per chunk, 4 blocks apart, in order lx then lz.
    diffs = []
    for c in range(0, cols, 16):
        g = h[c:c + 16]
        for a in range(4):
            for b in range(4):
                if a < 3:
                    diffs.append(abs(g[a * 4 + b] - g[(a + 1) * 4 + b]))
                if b < 3:
                    diffs.append(abs(g[a * 4 + b] - g[a * 4 + b + 1]))
    out['roughness'] = r(statistics.mean(diffs), 2)
    land_diffs = []
    for c in range(0, cols, 16):
        g = h[c:c + 16]
        if min(g) >= sea:
            land_diffs += [abs(g[i] - g[i + 1]) for i in range(15) if i % 4 != 3]
    out['landRoughness'] = r(statistics.mean(land_diffs), 2) if land_diffs else None
    land_h = [y for y in h if y >= sea]
    out['landRelief'] = r(pct(land_h, 0.9) - pct(land_h, 0.1), 1) if len(land_h) > 10 else None
    out['waterTop'] = r(sum(w == 1 for w in seed['wet']) / cols)
    out['lavaTop'] = r(sum(w == 2 for w in seed['wet']) / cols)
    deep = [y for y in seed['deep'] if y >= design['minY']]
    out['deepslateColumns'] = r(len(deep) / cols)
    out['deepslateTop50'] = r(pct(deep, 0.5), 1) if deep else None
    below = seed['airSea'] + seed['waterSea'] + seed['lavaSea'] + seed['solidSea']
    if below:
        out['belowSea'] = {'air': r(seed['airSea'] / below), 'water': r(seed['waterSea'] / below),
                           'lava': r(seed['lavaSea'] / below)}
    cells = seed['caveCells'] or 1
    out['cave'] = {'air': r(seed['caveAir'] / cells), 'water': r(seed['caveWater'] / cells),
                   'lava': r(seed['caveLava'] / cells)}
    out['veinsPerColumn'] = r(seed['veins'] / cols, 3)
    out['terrainMsPerChunk'] = r(seed['terrainChunkMs'], 1)
    out['topBlocks'] = sorted({design['blocks'][t] for t in seed['top']})
    return out


def r(x, nd=4):
    return None if x is None else round(x, nd)


# The primary metric of each control, and the direction asked of it (+1: hi end raises it).
PRIMARY = {
    'land': ('landColumns', +1), 'continents': ('coastCrossingsPerKm', -1), 'coast': ('coastCrossingsPerKm', +1),
    'sea': ('h50', +1), 'mountains': ('h95', +1), 'jagged': ('landRoughness', +1),
    'lowland': ('landRelief', +1), 'rivers': ('riverShare', +1), 'biome_size': ('biomeChangesPerKm', -1),
    'warmer': ('warmShare', +1), 'wetter': ('wetShare', +1), 'caves': ('cave.air', +1),
    'cave_size': ('cave.air', +1), 'deepslate': ('deepslateTop50', +1), 'aquifers': ('cave.water', +1),
    'ore_veins': ('veinsPerColumn', -1), 'height': ('h95', +1), 'carvers': ('cave.air', +1),
    'mc_continents': ('coastCrossingsPerKm', -1), 'mc_shift_small': ('landColumns', +1),
    'mc_router_continents': ('oceanShare', -1), 'mc_mountains': ('h95', +1), 'mc_shift': ('landColumns', +1),
    'mc_sea': ('landColumns', -1), 'mc_caves': ('cave.air', -1), 'mc_biome_size': ('biomeChangesPerKm', -1),
    'mc_warmer': ('warmShare', +1), 'preset_warmer': ('meanTemperature', +1),
    'preset_wetter': ('meanDownfall', +1),
}
BASE = {'msm': 'msm_base', 'mc': 'mc_base', 'preset': 'preset_base'}
# Carvers are measured with the noise caves off, so their base is the design without caves.
BASE_FOR = {'carvers': 'msm_caves_lo'}


def get(m, key):
    for part in key.split('.'):
        if m is None:
            return None
        m = m.get(part)
    return m


def mean_over_seeds(measured, design, key):
    vals = [get(s, key) for s in measured.get(design, {}).values()]
    vals = [v for v in vals if v is not None]
    return r(statistics.mean(vals)) if vals else None


def main():
    out_dir = sys.argv[1]
    with open(sys.argv[2] if len(sys.argv) > 2 else os.path.join(out_dir, 'designs.json')) as fh:
        listed = json.load(fh)
    measured = {}
    for v in VERSIONS:
        path = os.path.join(out_dir, f'designs-{v}.json')
        if not os.path.exists(path):
            continue
        with open(path) as fh:
            raw = json.load(fh)
        vf = facts(v)
        measured[v] = {}
        for name, design in raw.items():
            if 'seeds' not in design:
                measured[v][name] = {'error': design}
                continue
            measured[v][name] = {s: metrics(design, one, vf) for s, one in design['seeds'].items()}
        with open(os.path.join(RESULTS, f'measured-{v}.json'), 'w') as fh:
            json.dump(measured[v], fh, indent=1, sort_keys=True)
            fh.write('\n')
        # The probe: P(lo < climate < hi) per band, and the cumulative table.
        if 'probe' in raw:
            shares = {}
            total = 0
            for one in raw['probe']['seeds'].values():
                for i in one['grid']:
                    b = raw['probe']['biomes'][i]
                    shares[b] = shares.get(b, 0) + 1
                    total += 1
            cdf, acc = {}, 0.0
            for i in range(40):
                acc += shares.get(f'b920:probe_{i:02d}', 0) / total
                cdf[r(-1 + 0.05 * (i + 1), 2)] = r(acc)
            with open(os.path.join(RESULTS, f'cdf-{v}.json'), 'w') as fh:
                json.dump({'samples': total, 'cdf': cdf}, fh, indent=1)
                fh.write('\n')
    # Controls.
    rows = []
    groups = {}
    for d in listed:
        groups.setdefault(d['control'], {})[d['end']] = d['id']
    for control, ends in groups.items():
        if control in ('base', 'mc_base', 'preset', 'mix'):
            continue
        key, want = PRIMARY[control]
        land = 'preset' if control.startswith('preset') else 'mc' if control.startswith('mc_') else 'msm'
        row = {'control': control, 'metric': key, 'asked': want, 'ends': ends}
        for v in measured:
            vals = {e: mean_over_seeds(measured[v], i, key) for e, i in ends.items()}
            vals['base'] = mean_over_seeds(measured[v], BASE_FOR.get(control, BASE[land]), key)
            row[v] = vals
            lo, hi = vals.get('lo'), vals.get('hi')
            base = vals['base']
            if lo is not None and hi is not None:
                d = hi - lo
                mono = (base is None) or ((base - lo) * want >= -1e-9 and (hi - base) * want >= -1e-9)
            else:
                other = [x for e, x in vals.items() if e not in ('base',) and x is not None]
                d = (other[0] - base) if other and base is not None else None
                mono = None
            row[f'direction{v}'] = None if d is None else ('up' if d > 1e-9 else 'down' if d < -1e-9 else 'flat')
            row[f'asExpected{v}'] = None if d is None else (d * want > 0 and (mono is not False))
        rows.append(row)
    with open(os.path.join(RESULTS, 'controls.json'), 'w') as fh:
        json.dump(rows, fh, indent=1)
        fh.write('\n')
    print('| control | metric | ' + ' | '.join(f'{v} lo / base / hi' for v in measured) + ' | as asked |')
    for row in rows:
        cells = []
        for v in measured:
            vals = row[v]
            cells.append(' / '.join(str(vals.get(e)) for e in ('lo', 'base', 'hi', 'none', 'wet', 'lava', 'off', 'on')
                                    if e in vals))
        ok = ' '.join(f"{v}:{row.get(f'asExpected{v}')}" for v in measured)
        print(f"| {row['control']} | {row['metric']} | " + ' | '.join(cells) + f' | {ok} |')
    # S3: asked against measured shares.
    mixes = {}
    for d in listed:
        if d['control'] != 'mix':
            continue
        asked = d['mix']
        tot = sum(s for _, s in asked)
        entry = {'asked': {f'b920:{b}': r(s / tot) for b, s in asked}, 'cdf': d['cdf']}
        for v in measured:
            if d['id'] not in measured[v]:
                continue
            seeds = measured[v][d['id']]
            per_seed = []
            for s in seeds.values():
                if 'biomeShares' not in s:
                    continue
                per_seed.append(s['biomeShares'])
            got = {b: r(statistics.mean(ps.get(b, 0) for ps in per_seed)) for b in entry['asked']}
            err = [abs(got[b] - entry['asked'][b]) for b in got]
            rel = [abs(got[b] - entry['asked'][b]) / entry['asked'][b] for b in got]
            spread = [r(max(ps.get(b, 0) for ps in per_seed) - min(ps.get(b, 0) for ps in per_seed))
                      for b in entry['asked']]
            entry[v] = {'measured': got, 'maxAbsError': r(max(err)), 'meanAbsError': r(statistics.mean(err)),
                        'maxRelError': r(max(rel)), 'maxSeedSpread': max(spread)}
        mixes[d['id']] = entry
    with open(os.path.join(RESULTS, 'mix.json'), 'w') as fh:
        json.dump(mixes, fh, indent=1, sort_keys=True)
        fh.write('\n')
    for k, e in mixes.items():
        print(k, {v: {x: e[v][x] for x in ('maxAbsError', 'meanAbsError', 'maxRelError', 'maxSeedSpread')}
                  for v in measured if v in e})


if __name__ == '__main__':
    main()


def cross(out_dir):
    """S10: per design and seed, the share of biome grid points and of sampled columns (surface height and top
    block) that are the same on 26.3 and 26.4."""
    a = json.load(open(os.path.join(out_dir, 'designs-26.3.json')))
    b = json.load(open(os.path.join(out_dir, 'designs-26.4.json')))
    rows = {}
    for name in sorted(set(a) & set(b)):
        if 'seeds' not in a[name] or 'seeds' not in b[name]:
            continue
        per = {}
        for seed in a[name]['seeds']:
            sa, sb = a[name]['seeds'][seed], b[name]['seeds'].get(seed)
            if not sb:
                continue
            ga = [a[name]['biomes'][i] for i in sa['grid']]
            gb = [b[name]['biomes'][i] for i in sb['grid']]
            one = {'biomes': r(sum(x == y for x, y in zip(ga, gb)) / len(ga))}
            if 'h' in sa and 'h' in sb:
                one['heights'] = r(sum(x == y for x, y in zip(sa['h'], sb['h'])) / len(sa['h']))
                ta = [a[name]['blocks'][i] for i in sa['top']]
                tb = [b[name]['blocks'][i] for i in sb['top']]
                one['topBlocks'] = r(sum(x == y for x, y in zip(ta, tb)) / len(ta))
            per[seed] = one
        rows[name] = {k: r(statistics.mean(p[k] for p in per.values())) for k in ('biomes', 'heights', 'topBlocks')
                      if all(k in p for p in per.values()) and per}
    with open(os.path.join(RESULTS, 's10-same-on-both.json'), 'w') as fh:
        json.dump(rows, fh, indent=1, sort_keys=True)
        fh.write('\n')
    return rows


if __name__ == '__main__' and len(sys.argv) > 3 and sys.argv[3] == 'cross':
    for k, v in cross(sys.argv[1]).items():
        print(k, v)
