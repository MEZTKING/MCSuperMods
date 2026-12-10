"""B1215: the data/minecraft/*.json files of two client jars compared by SHA-256 (paths only out).

    python3 -I data_files_diff.py <snapshot-7 client jar> <release client jar> > ../results/data-files-snapshot-7-to-release.json
"""
import zipfile, sys, json, hashlib
a = zipfile.ZipFile(sys.argv[1]); b = zipfile.ZipFile(sys.argv[2])
def m(z): return {n: hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist() if n.startswith('data/minecraft/') and n.endswith('.json')}
ma, mb = m(a), m(b)
added = sorted(set(mb)-set(ma)); removed = sorted(set(ma)-set(mb))
changed = sorted(n for n in set(ma)&set(mb) if ma[n]!=mb[n])
print(json.dumps({'added': added, 'removed': removed, 'changed': changed}, indent=1))
