import json,sys,os
sys.path.insert(0,os.path.dirname(__file__))
from summary import clean
f=sys.argv[1]; n=sys.argv[2]
da=json.load(open('b1184-out/mc-26.3/'+f)); db=json.load(open('b1184-out/mc-26.4/'+f))
ca=[c for c in da['cases'] if c['name']==n][0]; cb=[c for c in db['cases'] if c['name']==n][0]
if ca['about']!=cb['about']: print('ABOUT differs')
a=ca['variants'][0]['data']; b=cb['variants'][0]['data']
print('variants', len(ca['variants']), len(cb['variants']))
for k in sorted(set(a)|set(b)):
    if k=='sounds': 
        sa=sorted(set(s[1] for s in a.get(k,[]))); sb=sorted(set(s[1] for s in b.get(k,[])))
        if sa!=sb: print(' sound names 26.3 only',[x for x in sa if x not in sb],'26.4 only',[x for x in sb if x not in sa])
        continue
    x=a.get(k); y=b.get(k)
    if k=='events': x=clean(x or []); y=clean(y or [])
    if x==y: continue
    if isinstance(x,list) and isinstance(y,list):
        sx=[json.dumps(e) for e in x]; sy=[json.dumps(e) for e in y]
        print(' ',k,'26.3 only',[e for e in sx if e not in sy][:6]); print(' ',k,'26.4 only',[e for e in sy if e not in sx][:6])
    elif isinstance(x,dict) and isinstance(y,dict):
        for kk in sorted(set(x)|set(y)):
            if x.get(kk)!=y.get(kk): print(' ',k,kk,'\n    26.3',json.dumps(x.get(kk))[:400],'\n    26.4',json.dumps(y.get(kk))[:400])
    else: print(' ',k,str(x)[:300],'|',str(y)[:300])
