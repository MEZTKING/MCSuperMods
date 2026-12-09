import json,sys,statistics
d=json.load(open(sys.argv[1]))
for c in d['cases']:
    if not any(k in c['name'] for k in ('walk','sprint','swim','pig','zombie')): continue
    gaps=[]; firsts=[]
    for v in c['variants']:
        st=[e for e in v['data']['events'] if e[2] in ('step','swim')]
        xs=[e[3][0] for e in st]
        ts=[e[0] for e in st]
        if xs: firsts.append(round(xs[0],3))
        gaps += [round(b-a,3) for a,b in zip(xs,xs[1:])]
    if gaps: print(c['name'], 'gaps n=%d mean=%.3f min=%.3f max=%.3f'%(len(gaps),statistics.mean(gaps),min(gaps),max(gaps)), 'first x', sorted(set(firsts)))
