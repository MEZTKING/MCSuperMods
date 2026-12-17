import sys,re,collections
def load(p):
    d=collections.Counter()
    for line in open(p):
        n,f=line.split()
        d[re.sub(r'-[A-Za-z0-9_-]{8}\.', '.', f)]+=int(n)
    return d
a=load(sys.argv[1]); b=load(sys.argv[2])
tot=0
for k in sorted(set(a)|set(b)):
    if a[k]!=b[k]:
        print(f"{b[k]-a[k]:+7d} {k} ({a[k]} -> {b[k]})"); tot+=b[k]-a[k]
print('total',tot)
