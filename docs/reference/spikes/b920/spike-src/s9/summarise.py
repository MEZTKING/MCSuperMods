"""B920 S9: one table from the harness's RESULT lines (results/s9-<v>-run<k>.json, one per Electron run).

    python3 summarise.py
"""
import glob
import json
import os
import statistics

HERE = os.path.dirname(os.path.abspath(__file__))
RESULTS = os.path.join(HERE, '..', '..', 'results')


def main():
    rows = {}
    for path in sorted(glob.glob(os.path.join(RESULTS, 's9-*-run*.json'))):
        v = os.path.basename(path).split('-')[1]
        res = json.load(open(path))
        for land in ('msm', 'mc', 'mix20'):
            r = res[land]
            row = rows.setdefault((v, land), {'drag': [], 'world': [], 'biomes': [], 'heights': [], 'full': [],
                                              'h128': [], 'cold': [], 'first': []})
            for d in r['drags']:
                row['drag'].append(d['total'])
                row['world'].append(d['world'])
                row['biomes'].append(d['biomes'])
                row['heights'].append(d['heights'])
            row['full'].append(r['fullBiomes256'])
            row['h128'].append(r['heights128'])
            row['cold'] += r['coldWorldPlusCoarse']
            row['first'].append(r['first']['world'])
    out = {}
    print('| target | land | after one change: world + coarse biomes + coarse heights (median / worst) | world | coarse biomes | coarse heights | nothing kept | full biome map | Height 128 x 128 |')
    for (v, land), row in sorted(rows.items()):
        m = lambda xs: f'{statistics.median(xs):.0f} / {max(xs):.0f}'  # noqa: E731
        out[f'{v} {land}'] = {k: [statistics.median(x), max(x)] for k, x in row.items() if x}
        print(f"| {v} | {land} | {m(row['drag'])} | {m(row['world'])} | {m(row['biomes'])} | {m(row['heights'])} | "
              f"{m(row['cold'])} | {m(row['full'])} | {m(row['h128'])} |")
    with open(os.path.join(RESULTS, 's9-summary.json'), 'w') as fh:
        json.dump(out, fh, indent=1, sort_keys=True)
        fh.write('\n')


if __name__ == '__main__':
    main()
