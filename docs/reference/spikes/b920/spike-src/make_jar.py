"""Packs a b920 design pack folder (make_designs.py's output) as a Fabric mod jar of data only."""
import json
import os
import sys
import zipfile

src, jar = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(jar, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('fabric.mod.json', json.dumps({
        'schemaVersion': 1, 'id': 'msm_b920_designs', 'version': '0.0.0', 'name': 'B920 designs',
        'description': 'Throwaway B920 spike data.', 'license': 'MIT', 'environment': '*'}))
    for root, _, files in os.walk(os.path.join(src, 'data')):
        for f in files:
            full = os.path.join(root, f)
            z.write(full, os.path.relpath(full, src))
print(jar)
