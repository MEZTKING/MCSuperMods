"""Packs a B1030 pack folder (make_designs.py's or lower_overworld.ts's output) as a Fabric mod jar of data only."""
import json
import os
import sys
import zipfile

src, jar = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(jar, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('fabric.mod.json', json.dumps({
        'schemaVersion': 1, 'id': sys.argv[3], 'version': '0.0.0', 'name': 'B1030 data',
        'description': 'Throwaway B1030 spike data.', 'license': 'MIT', 'environment': '*'}))
    for root, _, files in os.walk(os.path.join(src, 'data')):
        for f in files:
            full = os.path.join(root, f)
            z.write(full, os.path.relpath(full, src))
print(jar)
