"""B1215: B920's S12 script (docs/reference/spikes/b920/spike-src/facts.py) on the 26.4 release's client jar, ids only.
Changed from B920's: the jar (26.4), the date, the repository and output folders from MSM_REPO and MSM_OUT.

    MSM_REPO=<repository> MSM_OUT=<folder> python3 -I facts_release.py

B920's own docstring follows.

B920 spike S12: the draft WorldDesignerFacts per target, ids only.

Ids come from the target's vendored registries (packages/targets/<t>/vendor/mcmeta/registries.json); the
structure-to-tag, placed-to-configured and climate-class links are read from the Loom cache's client jar of the
same version at run time (the files are read in memory, never written or kept). Writes results/facts-<t>.json.

    python3 facts.py
"""
import json
import os
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_OVERRIDE = os.environ['MSM_REPO']
REPO = REPO_OVERRIDE
JARS = {'mc-26.4': '26.4'}
ORES = ['coal', 'iron', 'copper', 'gold', 'redstone', 'lapis', 'diamond', 'emerald']


def main():
    for target, mc in JARS.items():
        reg = json.load(open(os.path.join(REPO, 'packages', 'targets', target, 'vendor', 'mcmeta', 'registries.json')))
        z = zipfile.ZipFile(os.path.expanduser(f'~/.gradle/caches/fabric-loom/{mc}/minecraft-client.jar'))

        def read(path):
            return json.loads(z.read(f'data/minecraft/{path}.json'))

        def tag(name):
            values = []
            for v in read(f'tags/worldgen/biome/{name}')['values']:
                v = v if isinstance(v, str) else v['id']
                values += tag(v[len('#minecraft:'):]) if v.startswith('#') else [v]
            return values

        ids = lambda key: ['minecraft:' + x if ':' not in x else x for x in reg[key]]  # noqa: E731
        biomes = ids('worldgen/biome')
        overworld = set(tag('is_overworld'))
        classes = {}
        for b in sorted(overworld):
            data = read(f'worldgen/biome/{b.split(":")[1]}')
            t = data['temperature']
            kind = ('ocean' if b in tag('is_ocean') else 'river' if b in tag('is_river') else
                    'beach' if b in tag('is_beach') else 'cave' if b.split(':')[1] in (
                        'lush_caves', 'dripstone_caves', 'deep_dark', 'sulfur_caves', 'ice_caves') else
                    'mountain' if b in tag('is_mountain') else 'land')
            climate = 'frozen' if t <= 0.0 else 'cold' if t < 0.3 else 'temperate' if t < 0.95 else 'warm'
            classes[b] = {'kind': kind, 'climate': climate, 'dry': not data['has_precipitation'],
                          'temperature': t, 'downfall': data['downfall']}
        used_carvers = set()
        for b in overworld:
            c = read(f'worldgen/biome/{b.split(":")[1]}').get('carvers', [])
            used_carvers |= set([c] if isinstance(c, str) else c)
        structures = {}
        for s in ids('worldgen/structure'):
            data = read(f'worldgen/structure/{s.split(":")[1]}')
            tagged = data['biomes'] if isinstance(data['biomes'], str) else None
            members = set(tag(tagged[len('#minecraft:'):])) if tagged else set()
            structures[s] = {'tag': tagged, 'overworld': bool(members & overworld), 'step': data.get('step')}
        ores = {}
        placed = ids('worldgen/placed_feature')
        for ore in ORES:
            ores[ore] = {p: read(f'worldgen/placed_feature/{p.split(":")[1]}')['feature']
                         for p in placed if p.split(':')[1].startswith(f'ore_{ore}')
                         and 'nether' not in p and 'deltas' not in p}
        families = {}
        dfs = ids('worldgen/density_function')
        for fam in ('overworld', 'overworld_large_biomes', 'overworld_amplified'):
            families[fam] = sorted(d for d in dfs if d.startswith(f'minecraft:{fam}/') and '/caves/' not in d
                                   and '/ore_vein/' not in d)
        router = sorted(read('worldgen/noise_settings/overworld')['noise_router'].keys())
        aquifer_noises = sorted(n for n in ids('worldgen/noise') if 'aquifer' in n)
        facts = {
            'source': f'vendored registries of {target} and the {mc} client jar (Loom cache), read 2026-12-10',
            'routerFields': router,
            'minecraftLand': {'families': families, 'y': 'minecraft:y', 'shift': ['minecraft:shift_x', 'minecraft:shift_z'],
                              'climateNoises': ['minecraft:temperature', 'minecraft:vegetation',
                                                'minecraft:temperature_large', 'minecraft:vegetation_large'],
                              'materialRule': 'minecraft:overworld', 'noiseSettings': sorted(ids('worldgen/noise_settings'))},
            'aquiferNoises': aquifer_noises,
            'oreVeinRules': sorted(r for r in ids('worldgen/material_rule') if r.endswith('_ore_vein')),
            'bedrockFloorRule': 'minecraft:bedrock_floor' if 'minecraft:bedrock_floor' in ids('worldgen/material_rule') else None,
            'carvers': sorted(ids('worldgen/carver')),
            'overworldCarvers': sorted(used_carvers),
            'biomes': classes,
            'structures': structures,
            'hasStructureTags': sorted(t for t in ids('tag/worldgen/biome') if '/has_structure/' in t or t.startswith('minecraft:has_structure/')),
            'ores': ores,
            'presets': {'normal': 'minecraft:normal', 'overworldParameterList': 'minecraft:overworld'},
        }
        # Every id must be in the vendored registries (B921's test does the same).
        known = set()
        for k, v in reg.items():
            known |= {('minecraft:' + x if ':' not in x else x) for x in v}
        missing = []
        for fam in families.values():
            missing += [d for d in fam if d not in known]
        missing += [b for b in classes if b not in known]
        missing += [s for s in structures if s not in known]
        for o in ores.values():
            missing += [p for p in o if p not in known] + [c for c in o.values() if c not in known]
        facts['missingFromVendoredRegistries'] = missing
        out = os.path.join(os.environ['MSM_OUT'], f'facts-{target}.json')
        with open(out, 'w') as fh:
            json.dump(facts, fh, indent=2, sort_keys=True)
            fh.write('\n')
        print(target, 'biomes', len(classes), 'structures', len(structures), 'missing', len(missing))


if __name__ == '__main__':
    main()
