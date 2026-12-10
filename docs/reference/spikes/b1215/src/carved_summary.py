"""B1215: total carved cells a dimension of fixtures/worldgen-parity's carved section, 26.3, snapshot-7 and the release.

    python3 -I carved_summary.py <expectations.json before> <expectations.json after>
"""
import json, sys
old=json.load(open(sys.argv[1]))['targets']; new=json.load(open(sys.argv[2]))['targets']
def tot(t, dim):
    v=t['carved']['dimensions'][dim]; cells=0; n=0
    for seed, s in v['seeds'].items():
        cells+=sum(s['counts']); n+=len(s['counts'])
    return cells, n, v['height']
for dim in new['mc-26.4']['carved']['dimensions']:
    a=tot(old['mc-26.3'],dim); b=tot(old['mc-26.4'],dim); c=tot(new['mc-26.4'],dim)
    print(f"{dim:42s} 26.3 {a[0]:9d}  snap7 {b[0]:9d}  release {c[0]:9d}  release/snap7 {c[0]/b[0]:.4f} release/26.3 {c[0]/a[0]:.4f}")
