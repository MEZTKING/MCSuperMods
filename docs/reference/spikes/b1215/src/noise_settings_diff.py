"""B1215: the seven vanilla noise settings of two client jars compared path by path, in memory (paths and short scalars out).

    python3 -I noise_settings_diff.py <snapshot-7 client jar> <release client jar>
"""
# Structural diff of the noise settings (keys and value paths only; values printed only for scalars at changed paths)
import zipfile, sys, json
a = zipfile.ZipFile(sys.argv[1]); b = zipfile.ZipFile(sys.argv[2])
def walk(x, y, p, out):
    if type(x) != type(y): out.append((p, 'type', type(x).__name__, type(y).__name__)); return
    if isinstance(x, dict):
        for k in sorted(set(x)|set(y)):
            if k not in x: out.append((p+'/'+k, 'added'))
            elif k not in y: out.append((p+'/'+k, 'removed'))
            else: walk(x[k], y[k], p+'/'+k, out)
    elif isinstance(x, list):
        if len(x)!=len(y): out.append((p, 'len', len(x), len(y)))
        for i,(u,v) in enumerate(zip(x,y)): walk(u,v,p+f'[{i}]',out)
    elif x != y: out.append((p, 'value', x, y) if not isinstance(x,str) or len(x)<60 else (p,'value'))
for n in ['amplified','caves','end','floating_islands','large_biomes','nether','overworld']:
    f=f'data/minecraft/worldgen/noise_settings/{n}.json'
    out=[]; walk(json.loads(a.read(f)), json.loads(b.read(f)), '', out)
    print(n, len(out)); [print('  ', o) for o in out[:12]]
