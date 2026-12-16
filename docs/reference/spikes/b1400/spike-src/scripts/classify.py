import sys, re, os, collections
out, mc = sys.argv[1], sys.argv[2]
R = '/tmp/claude-0/s/250447040010/scratchpad/wt-b1400/engine-mod'
excluded = set()
for d in ['src/main/java', f'src/mc/{mc}/java']:
    for root, _, files in os.walk(os.path.join(R, d)):
        for f in files:
            if f.endswith('.java') and 'net.fabricmc' in open(os.path.join(root, f), encoding='utf-8').read():
                excluded.add(f[:-5])
log = open(os.path.join(out, 'javac.log'), encoding='utf-8', errors='replace').read().split('\n')
errs = []
for i, line in enumerate(log):
    m = re.match(r'(.*\.java):\d+: error: (.*)', line)
    if not m: continue
    ctx = ' '.join(log[i+1:i+6])
    path = m.group(1)
    pkg = re.sub(r'.*/dev/mcsupermods/runtime/', '', path).rsplit('/', 1)[0] if '/runtime/' in path else '?'
    if '/runtime/' in path and path.count('/') - path.index('/runtime/') == 0: pkg = '(root)'
    sym = re.search(r'symbol:\s+(class|variable|method|package) (\S+)', ctx)
    loc = re.search(r'location: (?:class|variable \S+ of type|interface) (\S+)', ctx)
    names = set(re.findall(r'\b([A-Z][A-Za-z0-9_]*)\b', ctx + ' ' + m.group(2)))
    coupling = bool(names & excluded) or 'net.fabricmc' in ctx or 'package net.fabricmc' in m.group(2)
    errs.append((pkg, coupling, m.group(2)[:90], sym.group(2) if sym else ''))
c = collections.Counter((p, cp) for p, cp, _, _ in errs)
tot_c = sum(1 for e in errs if e[1]); tot_o = len(errs) - tot_c
print(f'{mc}: {len(errs)} errors; {tot_c} reach a Fabric-touching class; {tot_o} other')
byp = collections.defaultdict(lambda: [0, 0])
for (p, cp), n in c.items(): byp[p][0 if cp else 1] += n
for p, (a, b) in sorted(byp.items(), key=lambda kv: -sum(kv[1])): print(f'  {p}: coupling {a}, other {b}')
print('other errors:')
for e in errs:
    if not e[1]: print('   ', e[0], '|', e[2], '|', e[3])
