import json,re,sys
d=json.load(open(sys.argv[1]))
c=d['cases'][0]
names=re.findall(r'(\d+) (\w+) at (\d+)', c['about'].split('at the lane\'s tick the block behind:')[1])
for v in c['variants']:
    ent=v['data']['entities']
    gone={}
    present={}
    for t,s in ent:
        frames=set(int(m) for m in re.findall(r'item_frame at -?\d+,0,(\d+)',s))
        for z in range(0,96):
            if z in frames: present[z]=t
            elif z in present and z not in gone: gone[z]=t
    cmp={}
    for k,e in v['data']['watch'].items():
        x,y,z=map(int,k.split(','))
        if x==1 and 'comparator' in e[0][1]:
            cmp[z]=[(t,re.search(r'out=(\d+)',s).group(1)) for t,s in e if 'comparator' in s]
    row=[]
    for lane,what,at in names:
        z=6*int(lane)
        zz=z if z in present else z+1
        row.append('%s:%s@%s gone=%s cmp=%s'%(lane,what,at,gone.get(zz,'stays'),cmp.get(zz) or cmp.get(z)))
    print(v['runs']); print('\n'.join('  '+r for r in row))
