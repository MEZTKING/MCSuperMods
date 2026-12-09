import json,sys,os,glob
sys.path.insert(0,os.path.dirname(__file__))
from summary import summ, clean
A='b1184-out/mc-26.3'; B='b1184-out/mc-26.4'
for f in sorted(os.listdir(A)):
    if not f.startswith('cases-'): continue
    if not os.path.exists(os.path.join(B,f)): print('missing in 26.4',f); continue
    da=json.load(open(os.path.join(A,f))); db=json.load(open(os.path.join(B,f)))
    ca={c['name']:c for c in da['cases']}; cb={c['name']:c for c in db['cases']}
    same=0; diffs=[]
    for n in ca:
        if n not in cb: diffs.append((n,'missing')); continue
        def key(c):
            out=[]
            for v in c['variants']:
                dd=dict(v['data']); dd.pop('sounds',None); dd['events']=clean(dd.get('events',[]))
                out.append(json.dumps(dd,sort_keys=True))
            return sorted(set(out))
        if key(ca[n])==key(cb[n]): same+=1
        else: diffs.append(n)
    print(f, 'identical cases', same, 'of', len(ca), 'not identical:', diffs)
