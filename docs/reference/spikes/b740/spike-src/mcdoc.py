import json, sys
v = sys.argv[1]
import os
d = json.load(open(f'{os.environ["B740_REPO"]}/packages/targets/mc-{v}/vendor/vanilla-mcdoc/symbols.json'))
m = d['mcdoc']; dd = d['mcdoc/dispatcher']
def short(t, depth=0):
    if not isinstance(t, dict): return repr(t)
    k = t.get('kind')
    if k == 'reference': return 'ref ' + t.get('path', '')
    if k in ('string','int','byte','float','double','boolean','long','short','any'): 
        r = k
        if 'valueRange' in t: r += str(t['valueRange'])
        return r
    if k == 'literal': return 'lit ' + repr(t['value'].get('value'))
    if k == 'union': return ' | '.join(short(x, depth) for x in t['members'])
    if k == 'list': return '[' + short(t['item'], depth) + ']'
    if k == 'struct' and depth < 2:
        out = []
        for f in t['fields']:
            if f.get('kind') == 'spread': out.append('...' + short(f['type'], depth+1)); continue
            key = f['key'] if isinstance(f['key'], str) else short(f['key'])
            doc = (f.get('desc') or '').strip().replace('\n', ' ')[:90]
            out.append(f"{key}{'?' if f.get('optional') else ''}: {short(f['type'], depth+1)}" + (f'  // {doc}' if doc else ''))
        return '{\n' + '\n'.join('  '*(depth+1) + o for o in out) + '\n' + '  '*depth + '}'
    if k == 'dispatcher': return f"dispatch {t.get('registry')}[{t.get('parallelIndices')}]"
    if k == 'enum': return 'enum(' + ','.join(str(x['value']) for x in t['values']) + ')'
    if k == 'template': return 'template ' + short(t['child'], depth)
    if k == 'concrete': return short(t['child'], depth) + '<' + ','.join(short(a, depth) for a in t['typeArgs']) + '>'
    return k + ' ' + json.dumps(t)[:200]
for name in sys.argv[2:]:
    if name.startswith('disp:'):
        reg, key = name[5:].split('/', 1)
        e = dd[reg].get(key)
        print('==', name); print(short(e)); continue
    e = m.get(name)
    print('==', name)
    if e is None: print('missing'); continue
    t = e.get('data', e)
    print(short(t.get('typeDef', t) if isinstance(t, dict) else t))
