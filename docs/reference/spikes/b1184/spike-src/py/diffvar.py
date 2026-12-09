import json, sys
d = json.load(open(sys.argv[1]))
only = sys.argv[2] if len(sys.argv) > 2 else None
for c in d['cases']:
    if only and only not in c['name']: continue
    vs = c['variants']
    print('==', c['name'], 'variants', len(vs), [v['runs'] for v in vs])
    if len(vs) < 2: continue
    base = vs[0]['data']
    for i, v in enumerate(vs[1:], 1):
        for k in sorted(set(base) | set(v['data'])):
            a = base.get(k); b = v['data'].get(k)
            if a == b: continue
            if isinstance(a, list) and isinstance(b, list):
                sa = [json.dumps(x) for x in a]; sb = [json.dumps(x) for x in b]
                print('  v%d %s only-in-0:' % (i, k), [x for x in sa if x not in sb][:8])
                print('  v%d %s only-in-%d:' % (i, k, i), [x for x in sb if x not in sa][:8])
            else:
                print('  v%d %s: %s | %s' % (i, k, str(a)[:200], str(b)[:200]))
