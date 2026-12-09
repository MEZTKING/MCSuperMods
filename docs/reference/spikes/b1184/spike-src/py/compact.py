import json,re,sys
d=json.load(open(sys.argv[1]))
only=sys.argv[2] if len(sys.argv)>2 else None
def short(s):
    s=s.replace('sculk_sensor_phase=','').replace(',waterlogged=false','').replace('calibrated_sculk_sensor','cal').replace('sculk_sensor','sensor')
    return s
for c in d['cases']:
    if only and not re.search(only,c['name']): continue
    print('==',c['name'],len(c['variants']),'variants',[v['runs'] for v in c['variants']] if len(c['variants'])>1 else '')
    print('  about:',c['about'])
    v=c['variants'][0]['data']
    for k,e in sorted(v.get('watch',{}).items()):
        print('  watch',k,' '.join('%d:%s'%(t,short(s)) for t,s in e))
    ev=[(e[0],e[2],tuple(e[3]),e[4]) for e in v.get('events',[]) if 'clicking' not in e[2]]
    print('  ev',ev[:30])
