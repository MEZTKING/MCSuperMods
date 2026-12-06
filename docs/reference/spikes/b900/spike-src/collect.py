# B900 spike: gathers the analysed runs into the spike's results (results/server-<target>.json, results/traces/<case>.json,
# results/builds/<contraption>.json) and writes facts.json from the targets' data reports (blocks.json, the block state
# properties) and the numbers measured in the traces (the measured block is in the README's answers).
# Usage: python3 collect.py <cases.json> <reports-dir> <out-spike-dir> <res-dir> [<res-dir> ...]
#   reports-dir holds <full-version>/gen/reports/blocks.json for 26.3 and 26.4-snapshot-7.
import fnmatch, glob, json, os, sys

TARGETS = {'26.3': '26.3', '26.4': '26.4-snapshot-7'}
M = 'minecraft:'


def load_runs(res_dirs):
    runs = {}
    for res in res_dirs:
        for f in glob.glob(f'{res}/traces/*.json'):
            base = os.path.basename(f)[:-5]
            label = base.split('.', 1)[1]
            name = base.split('.', 1)[0]
            runs.setdefault(name, {})[label] = json.load(open(f))
    return runs


def strip(s):
    return s.replace(M, '') if isinstance(s, str) else s


def same_blocks(a, b):
    def bl(tr):
        return {t: {k: v for k, v in tk.items() if k not in ('ent',)} for t, tk in tr.items()}
    return bl(a['trace']) == bl(b['trace'])


def main():
    cases = {c['name']: c for c in json.load(open(sys.argv[1]))['cases']}
    reports, out = sys.argv[2], sys.argv[3]
    runs = load_runs(sys.argv[4:])
    os.makedirs(f'{out}/results/traces', exist_ok=True)
    os.makedirs(f'{out}/results/builds', exist_ok=True)

    # ---- traces: one file a case, both targets, the first run's trace and the comparison of the eight
    for name, by in sorted(runs.items()):
        doc = {'case': name, 'group': cases.get(name, {}).get('group'), 'targets': {}}
        for label, r in sorted(by.items()):
            ex = r['extras']
            doc['targets'][label] = {'run': r['run'], 'comparison': r['comparison'], 'differences': r['differences'],
                                    'failed_checks': r['failed_checks'], 'checks': r['checks'],
                                    'trace': {t: {k: strip(v) for k, v in tk.items()} for t, tk in r['trace'].items()},
                                    'probes': ex['probes'], 'scheduled': ex['sched'][:400], 'block_events': ex['brun'][:200], 'commands': ex['cmd']}
        if len(by) == 2:
            doc['same_on_both_targets'] = same_blocks(by['26.3'], by['26.4'])
        json.dump(doc, open(f'{out}/results/traces/{name}.json', 'w'), separators=(',', ':'))

    # ---- server summaries
    for label, full in TARGETS.items():
        s = {'target': full, 'server': f'minecraft-server-{full}.jar with Fabric Loader 0.20.1 and Fabric API ' +
             ('0.165.2+26.3' if label == '26.3' else '0.165.4+26.4'),
             'world': 'flat (bedrock, 2 dirt, grass), random_tick_speed 0, time stopped at 1000, weather clear',
             'places': [[8, 4, 8], [-1013, 4, 523]], 'turns': ['none', 'clockwise_90', '180', 'counterclockwise_90'],
             'cases': {}}
        for name, by in sorted(runs.items()):
            if label in by:
                c = by[label]['comparison']
                s['cases'][name] = dict(c, group=cases.get(name, {}).get('group'),
                                        same_on_both_targets=same_blocks(by['26.3'], by['26.4']) if len(by) == 2 else None)
        json.dump(s, open(f'{out}/results/server-{label}.json', 'w'), indent=1)

    # ---- showroom builds (the form B905 turns into a template)
    for name, c in cases.items():
        if 'showroom' not in c:
            continue
        by = runs.get(name, {})
        b = {'name': name, 'group': c['showroom']['group'], 'sentence': c['showroom']['sentence'],
             'blocks': [[p, strip(s)] for p, s in c['build']], 'steps': c['steps'], 'setup': c.get('setup', []),
             'expect': c['showroom']['expect'],
             'measured': {label: {'works': r['comparison']['expect_ok'], 'trace_ticks': r['comparison']['last_change'],
                                  'same_in_all_places_and_turns': not r['comparison']['differs'],
                                  'same_blocks_in_all_places_and_turns': r['comparison']['same_blocks'] == r['comparison']['runs']}
                          for label, r in by.items()}}
        json.dump(b, open(f'{out}/results/builds/{name}.json', 'w'), indent=1)

    # ---- facts.json
    json.dump(facts(reports, runs, cases), open(f'{out}/facts.json', 'w'), indent=1, sort_keys=False)


FAMILIES = {
    'dust': ['redstone_wire'], 'torch': ['redstone_torch', 'redstone_wall_torch'], 'repeater': ['repeater'], 'comparator': ['comparator'],
    'observer': ['observer'], 'piston': ['piston', 'sticky_piston', 'piston_head', 'moving_piston'], 'lever': ['lever'],
    'button': ['*_button'], 'plate': ['*_pressure_plate'], 'lamp': ['redstone_lamp'], 'copper_bulb': ['*copper_bulb'],
    'door': ['*_door'], 'trapdoor': ['*_trapdoor'], 'fence_gate': ['*_fence_gate'], 'note_block': ['note_block'], 'hopper': ['hopper'],
    'dropper': ['dropper'], 'dispenser': ['dispenser'], 'daylight_detector': ['daylight_detector'], 'target': ['target'],
    'trapped_chest': ['trapped_chest'], 'tripwire': ['tripwire', 'tripwire_hook'], 'lightning_rod': ['*lightning_rod'],
    'redstone_block': ['redstone_block'], 'tnt': ['tnt'], 'rail': ['powered_rail', 'detector_rail', 'activator_rail'],
    'sculk_sensor': ['sculk_sensor', 'calibrated_sculk_sensor'], 'crafter': ['crafter'], 'bell': ['bell'],
    'command_block': ['command_block', 'chain_command_block', 'repeating_command_block'], 'sticky': ['slime_block', 'honey_block'],
    'jukebox': ['jukebox'], 'shelf': ['*_shelf'], 'copper_golem_statue': ['*copper_golem_statue'],
}


def parts(blocks):
    out = {}
    for fam, pats in FAMILIES.items():
        ids = sorted(k[len(M):] for k in blocks if any(fnmatch.fnmatch(k[len(M):], p) for p in pats))
        props = {}
        for i in ids:
            for p, vs in (blocks[M + i].get('properties') or {}).items():
                if p == 'waterlogged':
                    continue
                props.setdefault(p, [])
                for v in vs:
                    if v not in props[p]:
                        props[p].append(v)
        out[fam] = {'blocks': ids, 'properties': props}
    return out


def facts(reports, runs, cases):
    common = {
        'phases': ['player_actions', 'server_functions_tick', 'world_time', 'scheduled_block_ticks', 'fluid_ticks', 'random_ticks_and_chunks',
                   'spawners', 'block_events', 'entities', 'block_entities', 'network'],
        'updateOrder': 'tick_state',
        'timing': {
            'note': 'game ticks; an action at the start of tick N (a player using a block) with delay d shows in tick N+d-1, a change scheduled '
                    'inside the scheduled ticks with delay d shows d ticks later',
            'dust': 0, 'lampOff': 4, 'lampOn': 0, 'torch': 2, 'repeater': {'1': 2, '2': 4, '3': 6, '4': 8}, 'comparator': 2, 'observerDelay': 2,
            'observerPulse': 2, 'pistonMove': 2, 'pistonStartsInPhase': 'block_events', 'pistonFinishesInPhase': 'block_entities',
            'dropperDispenser': 4, 'crafter': 4, 'commandBlock': 1, 'doorsTrapdoorsGates': 0, 'noteBlock': 0,
            'buttonStone': 20, 'buttonWood': 30, 'buttonPolishedBlackstone': 20, 'plateStoneWood': 20, 'plateWeighted': 10, 'tripwire': 10,
            'targetArrow': 20, 'lightningRod': 8, 'detectorRail': 20, 'trappedChestRecheck': 5,
            'sculkSensorActive': 30, 'sculkSensorCooldown': 10, 'hopperPerItem': 8, 'daylightDetectorEvery': 20,
        },
        'priorities': {'repeater': [-1, -2, -3], 'comparator': [0, -1], 'torch': 0, 'observer': 0, 'lamp': 0,
                       'note': 'the values the game scheduled with (lower runs first among ticks due in the same game tick, then the order '
                               'they were scheduled); which repeater or comparator gets which value was not worked out (verify at implementation)'},
        'torchBurnout': {'offsBeforeBurnout': 8, 'observedWithinTicks': 29, 'window': '(verify at implementation)', 'relightCheckAfter': 160,
                         'recovery': 'lights again on the next neighbour change once the clock is broken'},
        'dust': {'loss': 1, 'max': 15, 'powers': ['block_under', 'block_pointed_into'], 'power': 'weak',
                 'dotPowersSides': False, 'crossPowersAllSides': True, 'sameTick': True,
                 'stepUpCutBy': 'a conductor over the lower dust', 'stepUpNotCutBy': ['glass', 'glowstone', 'slab_top', 'slab_bottom', 'leaves'],
                 'standsOn': ['conductors', 'glass', 'glowstone', 'slab_top', 'hopper', 'stairs_top'],
                 'notOn': ['slab_bottom'],
                 'stepDownCarriesOnlyFrom': 'a conductor (the upper dust must stand on one)'},
        'strongPower': {'measured': ['torch: the block above it', 'repeater: the block it points into', 'lever: the block it is on'],
                        'notMeasured': ['comparator, observer: the block they point into', 'button, plate, tripwire hook: the block they are on '
                                        '(verify at implementation)']},
        'buttons': {'arrowHoldsWooden': True, 'releaseAfterArrowGone': 1},
        'pistons': {'pushLimit': 12, 'stickyDropsBlockOnPulseShorterThan': 3},
        'quasiConnectivity': {'measured': True, 'pistonsPoweredFromAbove': True, 'actsOnlyOnANeighbourUpdate': True,
                              'droppersDispensers': '(verify at implementation)'},
        'comparator': {'fillRule': 'floor(1 + 14 * sum(count / maxStack) / slots), 0 when empty', 'readsThroughConductor': True,
                       'subtract': 'back minus the larger side, at least 0', 'compare': 'back if no side is larger, else 0'},
        'plates': {'stone': 'players and mobs (armour stands too), not items or arrows', 'wood': 'every entity',
                   'light_weighted': 'min(entities, 15)', 'heavy_weighted': 'min(ceil(entities / 10), 15)'},
        'target': {'centre': 15, 'measured': [[0.0, 15], [0.3, 6], [0.47, 1]],
                   'note': 'strength falls with the distance of the hit from the face centre; the rule between the measured points (verify at implementation)'},
        'daylightDetector': {'measured': {'1000': 10, '6000': 15, '18000_inverted': 11}},
    }
    # the comparator readings measured (comparator_reads, statue_and_shelf, comparator_fill)
    reads = []
    if 'comparator_reads' in runs and '26.3' in runs['comparator_reads']:
        c = cases['comparator_reads']
        blk = {tuple(p): strip(s) for p, s in c['build']}
        outs = {}
        for t, tk in runs['comparator_reads']['26.3']['trace'].items():
            for k, v in tk.items():
                if k.startswith('out ') and int(t) < 0:
                    outs[k[4:]] = v
        setup = c.get('setup', [])
        reads = []
        for k, v in sorted(outs.items(), key=lambda kv: int(kv[0].split(',')[2])):
            x, y, z = map(int, k.split(','))
            how = [strip(st.split(' with ')[-1]) if ' with ' in st else strip(st.split('} ')[0].split(' ', 5)[-1]) for st in setup
                   if f'$({x - 1},{y},{z})' in st]
            reads.append({'block': blk.get((x - 1, y, z)), 'holding': how, 'signal': v})
    fill = []
    if 'comparator_fill' in cases:
        meta = cases['comparator_fill'].get('meta') or []
        tr = runs.get('comparator_fill', {}).get('26.3', {}).get('trace', {})
        outs = {}
        for t, tk in tr.items():
            for k, v in tk.items():
                if k.startswith('out '):
                    outs[int(k[4:].split(',')[2])] = v
        for m in meta:
            fill.append(dict(m, signal=outs.get(m['z'], 0)))
    common['comparator']['fillMeasured'] = fill
    common['comparator']['otherBlocks'] = reads
    common['comparator']['copperGolemStatue'] = {'standing': 1, 'sitting': 2, 'running': 3, 'star': 4}
    common['comparator']['notRead'] = ['glass between (blocks the reading)', 'sculk_sensor (0)', 'ender_chest', 'creaking_heart', 'oak_shelf (0 with items: verify at implementation)',
                                       'item_frame (not measured: the summon was refused; verify at implementation)']
    movers = {'moves': [], 'breaks': [], 'stays': []}
    if 'piston_movers' in runs:
        c = cases['piston_movers']
        blk = {tuple(p): strip(s) for p, s in c['build']}
        fin = {}
        for t, tk in runs['piston_movers']['26.3']['trace'].items():
            if int(t) <= 5:
                for k, v in tk.items():
                    if k[0].isdigit() or k[0] == '-':
                        x, y, z = map(int, k.split(','))
                        fin[(x, z)] = strip(v)
        for m in c.get('meta') or []:
            z, name = m['z'], m['block']
            at2, at3 = fin.get((2, z)), fin.get((3, z))
            if at3 and at3.split('[')[0] == name.split('[')[0]:
                movers['moves'].append(name.split('[')[0])
            elif at2 and 'piston_head' in at2:
                movers['breaks'].append(name.split('[')[0])
            else:
                movers['stays'].append(name.split('[')[0])
    common['pistons'].update({'moves': movers['moves'], 'breaks': movers['breaks'], 'willNotMove': movers['stays'],
                              'sticky': {'slime_block': 'pulls every touching movable block but honey_block; also the ground under it',
                                         'honey_block': 'pulls every touching movable block but slime_block',
                                         'immovableNeighbours': 'not pulled and do not stop the push'}})
    out = {'schema': 1, 'measuredBy': 'B900 spike (docs/reference/spikes/b900/README.md)', 'targets': {}}
    for label, full in TARGETS.items():
        blocks = json.load(open(f'{reports}/{full}/gen/reports/blocks.json'))
        t = json.loads(json.dumps(common))
        t['parts'] = parts(blocks)
        t['conductors'] = '(the blocks whose full face is solid and which are not glass-like: measured cases in results/traces/conductors_*; '\
                          'a full list from the block data is B901\'s, verify at implementation)'
        t['honeySupports'] = label == '26.4'
        out['targets'][label] = t
    out['differences'] = [
        {'what': 'jukebox gains the property playlist_mode (true, false) in 26.4', 'where': 'parts.jukebox.properties'},
        {'what': 'honey_block holds levers, dust, torches, buttons and repeaters on 26.4; on 26.3 they drop off', 'where': 'honeySupports',
         'evidence': 'results/traces/honey_support.json, results/traces/conductors_lever.json'},
        {'what': 'no other redstone block, property, delay or trace differs between the targets in the cases run', 'where': 'results/server-*.json same_on_both_targets'},
    ]
    return out


if __name__ == '__main__':
    main()
