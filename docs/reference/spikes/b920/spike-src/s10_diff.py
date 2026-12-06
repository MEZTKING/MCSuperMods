"""B920 S2 and S10: which vanilla worldgen files differ between the two targets' jars, ids only (read in memory
from the Loom cache, nothing written but the id lists), and the top-level fields of the overworld noise settings.

    python3 s10_diff.py
"""
import json
import os
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
JARS = {'26.3': '26.3', '26.4': '26.4-snapshot-7'}
FOLDERS = ['worldgen/density_function', 'worldgen/noise', 'worldgen/noise_settings', 'worldgen/biome',
           'worldgen/structure', 'worldgen/structure_set', 'worldgen/placed_feature', 'worldgen/feature', 'worldgen/material_rule', 'worldgen/material_condition',
           'worldgen/carver', 'worldgen/world_preset', 'worldgen/multi_noise_biome_source_parameter_list',
           'dimension_type', 'tags/worldgen/biome']


def load(mc):
    z = zipfile.ZipFile(os.path.expanduser(f'~/.gradle/caches/fabric-loom/{mc}/minecraft-client.jar'))
    out = {}
    for n in z.namelist():
        if not n.startswith('data/minecraft/') or not n.endswith('.json'):
            continue
        rest = n[len('data/minecraft/'):-5]
        for f in FOLDERS:
            if rest.startswith(f + '/'):
                out.setdefault(f, {})['minecraft:' + rest[len(f) + 1:]] = json.loads(z.read(n))
    return out


def main():
    a, b = load(JARS['26.3']), load(JARS['26.4'])
    report = {}
    for f in FOLDERS:
        fa, fb = a.get(f, {}), b.get(f, {})
        report[f] = {'count': [len(fa), len(fb)],
                     'only26.3': sorted(set(fa) - set(fb)), 'only26.4': sorted(set(fb) - set(fa)),
                     'changed': sorted(k for k in set(fa) & set(fb) if fa[k] != fb[k])}
    ns = {k: (a['worldgen/noise_settings']['minecraft:overworld'].get(k) is not None,
              b['worldgen/noise_settings']['minecraft:overworld'].get(k) is not None)
          for k in sorted(set(a['worldgen/noise_settings']['minecraft:overworld'])
                          | set(b['worldgen/noise_settings']['minecraft:overworld']))}
    report['overworldNoiseSettingsFields'] = {k: {'26.3': v[0], '26.4': v[1]} for k, v in ns.items()}
    types = {}
    for v, files in (('26.3', a), ('26.4', b)):
        seen = set()

        def walk(o):
            if isinstance(o, dict):
                t = o.get('type')
                if isinstance(t, str) and t.startswith('minecraft:'):
                    seen.add(t)
                for x in o.values():
                    walk(x)
            elif isinstance(o, list):
                for x in o:
                    walk(x)
        for x in files['worldgen/density_function'].values():
            walk(x)
        for x in files['worldgen/noise_settings'].values():
            walk(x.get('noise_router'))
        types[v] = seen
    report['densityFunctionTypesUsedByVanilla'] = {'only26.3': sorted(types['26.3'] - types['26.4']),
                                                   'only26.4': sorted(types['26.4'] - types['26.3'])}
    with open(os.path.join(HERE, '..', 'results', 's10-diff.json'), 'w') as fh:
        json.dump(report, fh, indent=1, sort_keys=True)
        fh.write('\n')
    for f in FOLDERS:
        r = report[f]
        print(f, r['count'], 'only26.3', len(r['only26.3']), 'only26.4', len(r['only26.4']), 'changed', len(r['changed']))
    print(json.dumps(report['overworldNoiseSettingsFields']))
    print(report['densityFunctionTypesUsedByVanilla'])
    print('df changed', report['worldgen/density_function']['changed'])
    print('ns changed', report['worldgen/noise_settings']['changed'], 'only', report['worldgen/noise']['only26.4'])
    print('biome changed', report['worldgen/biome']['changed'][:40])


if __name__ == '__main__':
    main()
