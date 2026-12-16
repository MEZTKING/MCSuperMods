# B1426 scratch: the compact component shapes from @minecraft/bedrock-schemas' forms (MIT), names only.
import json, os, sys, gzip, collections
root = sys.argv[1]
forms = os.path.join(root, 'forms')
cache = {}
def load(fid):
    p = os.path.join(forms, fid + '.form.json')
    if fid not in cache:
        cache[fid] = json.load(open(p)) if os.path.exists(p) else None
    return cache[fid]
def kinds(field):
    out = [field.get('dataType')]
    for a in field.get('alternates', []) or []:
        out.append(a.get('dataType'))
    return sorted({k for k in out if k})
def rng(field):
    r = {}
    for a, b in (('minValue', 'min'), ('maxValue', 'max')):
        if a in field: r[b] = field[a]
    return r
def sub(field):
    s = field.get('subForm')
    if s is None and field.get('subFormId'): s = load(field['subFormId'])
    if s is None:
        for a in field.get('alternates', []) or []:
            s = a.get('subForm') or (load(a['subFormId']) if a.get('subFormId') else None)
            if s: break
    return s
def shape(field, depth):
    out = {'k': kinds(field)}
    out.update(rng(field))
    ch = field.get('choices')
    if ch: out['e'] = [c.get('id') for c in ch if isinstance(c, dict)]
    s = sub(field)
    if s and depth > 0:
        out['f'] = {f['id']: shape(f, depth - 1) for f in s.get('fields', []) if isinstance(f, dict) and 'id' in f}
    return out
groups = {'blocks': 'block/components', 'items': 'item/item_components', 'entities': 'entity/entity_component_definitions'}
res = {}; stats = {}
for g, fid in groups.items():
    d = load(fid)
    comps = {f['id']: shape(f, 1) for f in d['fields']}
    res[g] = comps
    c = collections.Counter('|'.join(v['k']) for v in comps.values())
    stats[g] = {'components': len(comps), 'withFields': sum(1 for v in comps.values() if 'f' in v),
                'fields': sum(len(v.get('f', {})) for v in comps.values()),
                'withEnum': sum(1 for v in comps.values() for x in [v, *v.get('f', {}).values()] if 'e' in x),
                'withRange': sum(1 for v in comps.values() for x in [v, *v.get('f', {}).values()] if 'min' in x or 'max' in x),
                'goals': sum(1 for k in comps if k.startswith('minecraft:behavior.')),
                'kinds': dict(c.most_common(6))}
compact = json.dumps(res, separators=(',', ':'), sort_keys=True).encode()
names = json.dumps({g: sorted(v) for g, v in res.items()}, separators=(',', ':')).encode()
noent = json.dumps({g: v for g, v in res.items() if g != 'entities'}, separators=(',', ':'), sort_keys=True).encode()
stats['bytes'] = {'all': len(compact), 'allGzip': len(gzip.compress(compact)), 'namesOnly': len(names),
                  'blocksAndItems': len(noent), 'blocksAndItemsGzip': len(gzip.compress(noent))}
json.dump(stats, sys.stdout, indent=1)
open(sys.argv[2], 'wb').write(compact)
