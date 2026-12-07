"""B1030 (throwaway): the play checks of one target in one file, and a Markdown table for the README.

Usage: python3 play_summary.py <play root> <26.3|26.4> <results/mc-26.x dir>

Reads <play root>/<V>-<preset>/probe.json (B1030Probe's record of a dedicated server's world) and writes
<results dir>/s13-s21-play.json: per World Type the levels, the Nether's rules, the portal there and back, structure
starts, the End's entry, the dragon, its pillars and crystals, the exit portal and a gateway, as observed.
"""
import json
import os
import sys

root, version, res = sys.argv[1:4]
PRESETS = [('normal', "Minecraft's normal World Type (the control)"),
           ('play_a', "Nether: Minecraft's land with an own three-biome mix; End: vanilla's `end` settings with the four "
                      "outer biomes by the router's erosion (no `the_end`)"),
           ('play_b', "Nether: MCSuperMods Nether (type `minecraft:the_nether` by id); End: own settings over vanilla's "
                      "island density, `the_end` kept in the middle"),
           ('play_c', "Nether: MCSuperMods Nether, roof 256, an own dimension type (height 320, logical 192); End: own "
                      "settings, more outer islands"),
           ('play_d', 'No Nether and no End stem (S21)'),
           ('play_e', "Nether: Minecraft's land, warped forest everywhere; End: own settings, end_highlands outside the "
                      "middle")]
out = {}
rows = []
for pid, about in PRESETS:
    p = os.path.join(root, f'{version}-{pid}', 'probe.json')
    if not os.path.exists(p):
        out[pid] = {'about': about, 'missing': True}
        continue
    d = json.load(open(p))
    keep = {k: v for k, v in d.items() if k != 'log'}
    for k in list(keep):
        if k.startswith('starts_'):
            keep[k] = {a: b for a, b in keep[k].items() if a != 'where'}
    keep['about'] = about
    out[pid] = keep
    lv = {l['key']: l for l in d.get('levels', [])}
    nether = lv.get('minecraft:the_nether')
    portal = d.get('portal', {})
    rules = d.get('netherRules', {})
    dragon = d.get('dragon', {})
    gate = d.get('gateway', {})
    nc = d.get('starts_nether_complexes', {}).get('started', {})
    ec = d.get('starts_end_cities', {}).get('started', {})
    rows.append([
        pid,
        ', '.join(k.split(':')[1] for k in lv) or '-',
        f"{portal.get('netherPortalFound', '-')} (back {portal.get('homeDistance', '-')})" if portal.get('netherPortalFound') else (portal.get('error') or '-'),
        ('yes' if rules.get('waterEvaporates') and rules.get('bedDestroyOnUse') and not rules.get('piglinsZombify') else 'no') if rules else '-',
        f"{nc.get('minecraft:fortress', 0)} / {nc.get('minecraft:bastion_remnant', 0)}" if nether else '-',
        str(dragon.get('dragons', '-')),
        f"{dragon.get('spikesStanding', '-')} / {dragon.get('aliveCrystals', '-')}",
        str(d.get('exitPortal', {}).get('endPortalBlocks', '-')),
        f"{round(gate['exitDistance'])} ({gate.get('blockBelowExit', '-').split('.')[-1]})" if 'exitDistance' in gate else (gate.get('error') or '-'),
        str(ec.get('minecraft:end_city', '-')),
    ])
with open(os.path.join(res, 's13-s21-play.json'), 'w') as f:
    json.dump({'about': 'S13, S14, S18 and S21 on a dedicated server per World Type (seed 12345, structures on), '
                        'observed by spike-src/java/B1030Probe.java; one record a World Type.', 'version': version,
               'worldTypes': out}, f, indent=1, sort_keys=True)
    f.write('\n')
print('| World Type | Levels | Nether portal found (back, blocks) | Nether rules | Fortress / bastion starts of 36 '
      '| Dragons | Pillars / crystals | Exit portal blocks | Gateway exit (block) | End cities of 119 |')
print('|' + '---|' * 10)
for r in rows:
    print('| ' + ' | '.join(r) + ' |')
