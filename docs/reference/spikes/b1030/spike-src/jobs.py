"""Writes the spike's GameTest jobs files (one a server run) from the packs' design lists.

Usage: python3 jobs.py <nether-end pack dir> <overworld pack dir> <out dir>
"""
import json
import os
import sys

pack, ow, out = sys.argv[1:4]
designs = json.load(open(os.path.join(pack, 'designs.json')))['designs']
overworld = json.load(open(os.path.join(ow, 'overworld.json')))['designs']
NETHER = 'minecraft:the_nether'
END = 'minecraft:the_end'
OW = 'minecraft:overworld'
VANILLA_DIMS = ['overworld_plains', 'overworld_climate', 'caves_plains', 'amplified_meadow', 'large_biomes_forest',
                'floating_islands_plains']
jobs = {
    'a-nether': ['sweep -'] + [f"nether p:{d['id']}#{NETHER}" for d in designs if d['dim'] == 'nether'],
    'b-end': [f"end p:{d['id']}#{END}" for d in designs if d['dim'] == 'end'],
    'c-carvers': [f"carvers p:b1030ow:{d['id']}#{OW}" for d in overworld if d['group'] == 'carvers' and d['id'] != 'c_board']
    + [f'carvers d:worldgen_vanilla:{d}' for d in VANILLA_DIMS]
    + [f'carvers p:b1030:n_vanilla#{NETHER}', 'carvers d:worldgen_vanilla:nether_wastes', f'strip p:b1030ow:c_board#{OW}'],
    'd-heights': [f"heights p:b1030ow:{d['id']}#{OW}" for d in overworld if d['group'] == 'mountains'],
}
os.makedirs(out, exist_ok=True)
for name, lines in jobs.items():
    with open(os.path.join(out, name + '.txt'), 'w') as f:
        f.write('\n'.join(lines) + '\n')
    print(name, len(lines))
