import json,re,sys,glob,os
FAR=200
def clean(evs):
    return [e for e in evs if all(abs(x)<FAR for x in e[3])]
def summ(path, only=None):
    d=json.load(open(path))
    out=[]
    for c in d['cases']:
        if only and not re.search(only,c['name']): continue
        vs=c['variants']
        # regroup ignoring far events/sounds
        keys=[]
        for v in vs:
            dd=dict(v['data']); dd.pop('sounds',None)
            dd['events']=clean(dd.get('events',[]))
            keys.append(json.dumps(dd,sort_keys=True))
        groups=len(set(keys))
        diff=sorted({k for v in vs for k in v['data'] if any(json.dumps(clean(v['data'][k]) if k=='events' else v['data'][k],sort_keys=True)!=json.dumps(clean(vs[0]['data'][k]) if k=='events' else vs[0]['data'].get(k),sort_keys=True) for v in vs)} - {'sounds'})
        v=vs[0]['data']
        ev=[(e[0],e[2]) for e in clean(v.get('events',[])) if 'clicking' not in e[2]]
        sens=[]
        for k,w in sorted(v.get('watch',{}).items()):
            if 'sculk' not in w[0][1]: continue
            acts=[(t,re.search(r'power=(\d+)',s).group(1),re.search(r'freq=(\d+)',s).group(1)) for t,s in w if 'phase=active' in s]
            sens.append('%s:%s'%(k,' '.join('%d/p%s/f%s'%a for a in acts) if acts else 'silent'))
        out.append('%s | %s | ev %s | %s'%(c['name'],'same' if groups==1 else 'differs(%s)'%','.join(diff),' '.join('%s@%d'%(n,t) for t,n in ev[:10])+(' …(%d)'%len(ev) if len(ev)>10 else ''),'; '.join(sens)))
    return out
if __name__=='__main__':
    for l in summ(sys.argv[1], sys.argv[2] if len(sys.argv)>2 else None): print(l)
