"""Writes make_designs.py's climate tables (phase 2 of S16) from analyse.py's s16-nether-climate.json.

Usage: python3 tables.py <results dir>/s16-nether-climate.json <out tables.json>
"""
import json
import sys

d = json.load(open(sys.argv[1]))['tables']['b1030_n_vanilla']
json.dump({'vanilla_nether_temperature': {'cdf': d['temperatureCdf']},
           'vanilla_nether_vegetation': {'cdf': d['humidityCdf']}}, open(sys.argv[2], 'w'), indent=1)
