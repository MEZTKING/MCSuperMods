"""B1030 (throwaway): drafts the additions to `WorldDesignerFacts` (ADR 0139 D23) for one target from the spike's
results, and checks every id against that target's vendored registries.

Usage (from the repository root):
  python3 docs/reference/spikes/b1030/spike-src/facts.py <results/mc-26.x dir> <mc-26.x>

Writes `<results dir>/facts-draft.json`; exits 1 if an id is missing from `packages/targets/<t>/vendor/mcmeta/
registries.json`. The values are numbers and ids measured or read by the spike, never a copied vanilla file.
"""
import json
import os
import sys

RES, TARGET = sys.argv[1], sys.argv[2]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..', '..'))
REG = json.load(open(os.path.join(ROOT, 'packages', 'targets', TARGET, 'vendor', 'mcmeta', 'registries.json')))

sea = json.load(open(os.path.join(RES, 's29-sea-thresholds.json')))['edges']
climate = json.load(open(os.path.join(RES, 's16-nether-climate.json')))['tables']['b1030_n_vanilla']

NETHER_BIOMES = [
    ('minecraft:basalt_deltas', 'Basalt deltas'),
    ('minecraft:crimson_forest', 'Crimson forest'),
    ('minecraft:nether_wastes', 'Nether wastes'),
    ('minecraft:soul_sand_valley', 'Soul sand valley'),
    ('minecraft:warped_forest', 'Warped forest'),
]
END_OUTER = [
    ('minecraft:end_barrens', 'End barrens'),
    ('minecraft:end_highlands', 'End highlands'),
    ('minecraft:end_midlands', 'End midlands'),
    ('minecraft:small_end_islands', 'Small End islands'),
]

facts = {
    'minecraftLand': {
        'seaThresholds': {
            'deepOcean': sea['deep|ocean']['threshold'],
            'ocean': sea['ocean|land']['threshold'],
            'coast': sea['coast|land']['threshold'],
        },
    },
    'nether': {
        'noiseSettings': 'minecraft:nether',
        'dimensionType': 'minecraft:the_nether',
        'biomeParameterList': 'minecraft:nether',
        'biomes': [{'id': i, 'name': n} for i, n in NETHER_BIOMES],
        'carvers': ['minecraft:nether_cave'],
        # The share of vanilla's Nether climate below each value from -1 to 1 by 0.05 (S16 b), the form of the
        # worldgen plugin's CLIMATE_CDF; what the allocator lays a mix over for "Minecraft's Nether, my own biomes".
        'climate': {'temperature': climate['temperatureCdf'], 'vegetation': climate['humidityCdf']},
    },
    'end': {
        'noiseSettings': 'minecraft:end',
        'dimensionType': 'minecraft:the_end',
        'materialRule': 'minecraft:end',
        'middleBiome': 'minecraft:the_end',
        'outerBiomes': [{'id': i, 'name': n} for i, n in END_OUTER],
        # The density functions an End of the design's own names by id (S18, S19): the island field and the
        # sloped cheese of vanilla's End, so the middle island stays vanilla's.
        'islands': 'minecraft:end/islands',
        'slopedCheese': 'minecraft:end/sloped_cheese',
        # Blocks from the middle within which the_end must stay (vanilla's End biome source keeps it inside 64
        # chunks, observed in S20), and where the outer terms may start.
        'middleRadius': 1024,
        'outerFrom': 1100,
        'outerFull': 1500,
    },
}

CHECKS = [
    ('worldgen/noise_settings', facts['nether']['noiseSettings']),
    ('dimension_type', facts['nether']['dimensionType']),
    ('worldgen/multi_noise_biome_source_parameter_list', facts['nether']['biomeParameterList']),
    *[('worldgen/biome', b['id']) for b in facts['nether']['biomes']],
    *[('worldgen/carver', c) for c in facts['nether']['carvers']],
    ('worldgen/noise_settings', facts['end']['noiseSettings']),
    ('dimension_type', facts['end']['dimensionType']),
    ('worldgen/material_rule', facts['end']['materialRule']),
    ('worldgen/biome', facts['end']['middleBiome']),
    *[('worldgen/biome', b['id']) for b in facts['end']['outerBiomes']],
    ('worldgen/density_function', facts['end']['islands']),
    ('worldgen/density_function', facts['end']['slopedCheese']),
]
missing = []
for reg, ident in CHECKS:
    ns, path = ident.split(':')
    if ns != 'minecraft' or path not in REG.get(reg, []):
        missing.append(f'{reg} {ident}')
facts['checked'] = {'ids': len(CHECKS), 'missing': missing,
                    'against': f'packages/targets/{TARGET}/vendor/mcmeta/registries.json'}
with open(os.path.join(RES, 'facts-draft.json'), 'w') as f:
    json.dump(facts, f, indent=1, sort_keys=True)
    f.write('\n')
print(f'{TARGET}: {len(CHECKS)} ids checked, {len(missing)} missing {missing}')
sys.exit(1 if missing else 0)
