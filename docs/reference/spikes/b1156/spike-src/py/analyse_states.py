# B1156 TQ1-TQ4: summarises a state sweep (states.json from StateSweep) and builds the compact encoding Try it would
# carry: a shape table in pixels, a sound table, and per block each field as a constant or a table over only the
# properties it depends on (last property fastest). 26.4 is stored as differences from 26.3. Checks the round trip.
# Usage: python3 -I analyse_states.py <states-26.3.json> <states-26.4.json> <out-dir>
import json
import os
import sys
import zlib
from collections import Counter
from fractions import Fraction

FIELDS = ['collision', 'outline', 'emission', 'dampening', 'flags', 'sound', 'fluid', 'faceOcclusion', 'occlusion',
          'collisionByEntity', 'blockEntity']
FLAG_BITS = ['skylightDown', 'canOcclude', 'solidRender', 'replaceable', 'replaceClicked', 'replaceAdjacent', 'sturdyUp', 'air']


def state_props(props, index):
    out = {}
    for name, values in reversed(props):
        out[name] = values[index % len(values)]
        index //= len(values)
    return out


def values_of(state, shape_key):
    flags = 0
    for i, f in enumerate(FLAG_BITS):
        if state.get(f):
            flags |= 1 << i
    return {
        'collision': shape_key(state['collision']),
        'outline': shape_key(state['outline']),
        'emission': state['emission'],
        'dampening': state['dampening'],
        'flags': flags,
        'sound': state['sound'],
        'fluid': state.get('fluid', ''),
        'faceOcclusion': tuple(shape_key(i) for i in state['faceOcclusion']) if 'faceOcclusion' in state else None,
        'occlusion': shape_key(state['occlusion']) if 'occlusion' in state else None,
        'collisionByEntity': tuple(shape_key(i) for i in state['collisionByEntity']) if 'collisionByEntity' in state else None,
        'blockEntity': state.get('blockEntity', ''),
    }


def depends(props, column, keep):
    """Whether the column is a function of the properties in keep."""
    seen = {}
    for idx, v in enumerate(column):
        sp = state_props(props, idx)
        key = tuple(sp[props[i][0]] for i in keep)
        if seen.setdefault(key, v) != v:
            return False
    return True


def encode_column(props, column):
    if all(v == column[0] for v in column):
        return column[0]
    keep = list(range(len(props)))
    for i in range(len(props)):
        trial = [k for k in keep if k != i]
        if depends(props, column, trial):
            keep = trial
    # the table over the kept properties, last fastest
    radix = [len(props[i][1]) for i in keep]
    size = 1
    for r in radix:
        size *= r
    table = [None] * size
    for idx, v in enumerate(column):
        sp = state_props(props, idx)
        pos = 0
        for i in keep:
            pos = pos * len(props[i][1]) + props[i][1].index(sp[props[i][0]])
        table[pos] = v
    return {'p': keep, 'v': table}


def decode_column(props, enc, n):
    if not isinstance(enc, dict):
        return [enc] * n
    out = []
    for idx in range(n):
        sp = state_props(props, idx)
        pos = 0
        for i in enc['p']:
            pos = pos * len(props[i][1]) + props[i][1].index(sp[props[i][0]])
        out.append(enc['v'][pos])
    return out


def jsonable(v):
    if isinstance(v, tuple):
        return list(v)
    if isinstance(v, dict):
        return {k: jsonable(x) for k, x in v.items()}
    if isinstance(v, list):
        return [jsonable(x) for x in v]
    return v


def pixels(box_list):
    out = []
    for b in box_list:
        row = []
        for v in b:
            f = Fraction(v).limit_denominator(1 << 12)
            p = f * 16
            row.append(int(p) if p.denominator == 1 else round(float(v) * 16, 6))
        out.append(row)
    return out


def build(sweep):
    """The encoding of one sweep: shapes in pixels, de-duplicated by content."""
    shapes = sweep['shapes']
    table = {}
    order = []

    def shape_key(i):
        key = json.dumps(pixels(shapes[i]))
        if key not in table:
            table[key] = len(order)
            order.append(pixels(shapes[i]))
        return table[key]

    blocks = {}
    for bid, b in sweep['blocks'].items():
        props = b['properties']
        rows = [values_of(s, shape_key) for s in b['states']]
        enc = {'props': props, 'default': b['default']}
        for k in ('friction', 'speedFactor', 'jumpFactor'):
            if b[k] != {'friction': 0.6, 'speedFactor': 1.0, 'jumpFactor': 1.0}[k]:
                enc[k] = b[k]
        if 'offsetGrid' in b:
            enc['offset'] = True
        fields = {}
        for f in FIELDS:
            col = [r[f] for r in rows]
            e = encode_column(props, col)
            if e is None or e == '':
                continue
            fields[f] = jsonable(e)
        enc['f'] = fields
        blocks[bid] = enc
    sounds = sweep['soundTypes']
    return {'shapes': order, 'sounds': sounds, 'blocks': blocks}, shape_key


def size(obj):
    raw = json.dumps(obj, separators=(',', ':'), sort_keys=True).encode()
    return {'plainBytes': len(raw), 'deflatedBytes': len(zlib.compress(raw, 9))}


def check_round_trip(sweep, enc):
    shapes = sweep['shapes']
    bad = 0
    for bid, b in sweep['blocks'].items():
        e = enc['blocks'][bid]
        n = len(b['states'])
        cols = {f: decode_column(b['properties'], e['f'].get(f, None if f in ('faceOcclusion', 'occlusion', 'collisionByEntity') else ''), n) for f in FIELDS}
        for idx, s in enumerate(b['states']):
            if enc['shapes'][cols['collision'][idx]] != pixels(shapes[s['collision']]):
                bad += 1
            if enc['shapes'][cols['outline'][idx]] != pixels(shapes[s['outline']]):
                bad += 1
            if cols['emission'][idx] != s['emission'] or cols['dampening'][idx] != s['dampening'] or cols['sound'][idx] != s['sound']:
                bad += 1
    return bad


def summary(sweep):
    shapes = sweep['shapes']
    blocks = sweep['blocks']
    col = Counter()
    out = Counter()
    nonsixteenth = set()
    for bid, b in blocks.items():
        for s in b['states']:
            col[s['collision']] += 1
            out[s['outline']] += 1
    for i, sh in enumerate(shapes):
        for box in sh:
            for v in box:
                if (Fraction(v).limit_denominator(1 << 12) * 16).denominator != 1:
                    nonsixteenth.add(i)
    users_off16 = sorted({bid for bid, b in blocks.items() for s in b['states'] if s['collision'] in nonsixteenth or s['outline'] in nonsixteenth})
    emission_by_state = sorted(bid for bid, b in blocks.items() if len({s['emission'] for s in b['states']}) > 1)
    emitting = sorted(bid for bid, b in blocks.items() if any(s['emission'] for s in b['states']))
    damp = Counter(s['dampening'] for b in blocks.values() for s in b['states'])
    sound_by_state = sorted(bid for bid, b in blocks.items() if len({s['sound'] for s in b['states']}) > 1)
    sounds_used = Counter(s['sound'] for b in blocks.values() for s in b['states'])
    replaceable = sorted(bid for bid, b in blocks.items() if any(s['replaceable'] for s in b['states']))
    replaceable_some = sorted(bid for bid, b in blocks.items() if len({s['replaceable'] for s in b['states']}) > 1)
    clicked_differs = sorted(bid for bid, b in blocks.items() if any(s['replaceable'] != s['replaceClicked'] for s in b['states']))
    adjacent_differs = sorted(bid for bid, b in blocks.items() if any(s['replaceable'] != s['replaceAdjacent'] for s in b['states']))
    by_entity = {bid: sorted({json.dumps([pixels(shapes[i]) for i in s['collisionByEntity']]) for s in b['states'] if 'collisionByEntity' in s})
                 for bid, b in blocks.items() if any('collisionByEntity' in s for s in b['states'])}
    offsets = {}
    for bid, b in blocks.items():
        if 'offsetGrid' in b:
            g = b['offsetGrid']
            offsets[bid] = {'x': [min(r[3] for r in g), max(r[3] for r in g)], 'y': [min(r[4] for r in g), max(r[4] for r in g)],
                            'z': [min(r[5] for r in g), max(r[5] for r in g)],
                            'sameAtEveryY': all(r1[3:] == r2[3:] for r1 in g for r2 in g if r1[0] == r2[0] and r1[2] == r2[2]),
                            'hasCollision': any(s['collision'] != 0 for s in b['states'])}
    surface = {bid: {k: b[k] for k in ('friction', 'speedFactor', 'jumpFactor')} for bid, b in blocks.items()
               if (b['friction'], b['speedFactor'], b['jumpFactor']) != (0.6, 1.0, 1.0)}
    placed = Counter(bid for bid, b in blocks.items() for s in b['states'] if 'placedAs' in s)
    return {
        'blocks': len(blocks), 'states': sum(len(b['states']) for b in blocks.values()), 'shapes': len(shapes),
        'collisionShapesUsed': len(col), 'outlineShapesUsed': len(out),
        'statesCollisionDiffersFromOutline': sum(1 for b in blocks.values() for s in b['states'] if s['collision'] != s['outline']),
        'shapesNotOnSixteenths': len(nonsixteenth), 'blocksUsingShapesNotOnSixteenths': users_off16,
        'maxBoxesInAShape': max(len(s) for s in shapes),
        'emittingBlocks': len(emitting), 'blocksWhoseEmissionDependsOnState': emission_by_state,
        'emissionValues': dict(sorted(Counter(s['emission'] for b in blocks.values() for s in b['states']).items())),
        'dampeningValues': dict(sorted(damp.items())),
        'soundTypesUsed': len(sounds_used), 'soundTypesInTable': len(sweep['soundTypes']),
        'blocksWhoseSoundDependsOnState': sound_by_state,
        'soundTypesNotPlainVolumePitch': {k: [v['volume'], v['pitch']] for k, v in sweep['soundTypes'].items() if (v['volume'], v['pitch']) != (1.0, 1.0)},
        'replaceableBlocks': replaceable, 'blocksReplaceableInSomeStatesOnly': replaceable_some,
        'blocksWhereClickedPlacementDiffers': clicked_differs, 'blocksWhereAdjacentPlacementDiffers': adjacent_differs,
        'collisionByEntity': by_entity, 'offsetBlocks': offsets, 'surfaceFactors': surface,
        'statesChangedWhenPlaced': dict(placed),
    }


def diff(enc_a, enc_b):
    """26.4 as differences from 26.3: shapes appended, blocks added, changed or removed, sounds changed."""
    a_shapes = {json.dumps(s): i for i, s in enumerate(enc_a['shapes'])}
    extra = []
    remap = {}
    for i, s in enumerate(enc_b['shapes']):
        k = json.dumps(s)
        if k in a_shapes:
            remap[i] = a_shapes[k]
        else:
            remap[i] = len(enc_a['shapes']) + len(extra)
            extra.append(s)

    content = {json.dumps(v, sort_keys=True): k for k, v in enc_a['sounds'].items()}
    sound_map = {k: content.get(json.dumps(v, sort_keys=True), k) for k, v in enc_b['sounds'].items()}

    def re(v, field):
        if v is None:
            return None
        if field == 'sound':
            return sound_map.get(v, v)
        if field in ('collision', 'outline', 'occlusion'):
            return remap[v]
        if field in ('faceOcclusion', 'collisionByEntity'):
            return [remap[x] for x in v]
        return v

    def re_field(field, e):
        if isinstance(e, dict):
            return {'p': e['p'], 'v': [re(x, field) for x in e['v']]}
        return re(e, field)

    changed = {}
    for bid, e in enc_b['blocks'].items():
        e2 = dict(e)
        e2['f'] = {f: re_field(f, v) for f, v in e['f'].items()}
        if enc_a['blocks'].get(bid) != e2:
            changed[bid] = e2
    removed = sorted(set(enc_a['blocks']) - set(enc_b['blocks']))
    sounds = {k: v for k, v in enc_b['sounds'].items() if sound_map[k] == k}
    return {'shapesAppended': extra, 'blocks': changed, 'removed': removed, 'sounds': sounds, 'soundNames': sound_map}


def main():
    a_path, b_path, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    a, b = json.load(open(a_path)), json.load(open(b_path))
    enc_a, _ = build(a)
    enc_b, _ = build(b)
    report = {'mc-26.3': summary(a), 'mc-26.4': summary(b)}
    report['roundTripMismatches'] = {'mc-26.3': check_round_trip(a, enc_a), 'mc-26.4': check_round_trip(b, enc_b)}
    d = diff(enc_a, enc_b)
    report['sizes'] = {
        'sweepJson26.3': {'plainBytes': os.path.getsize(a_path), 'deflatedBytes': len(zlib.compress(open(a_path, 'rb').read(), 9))},
        'packed26.3': size(enc_a), 'packed26.4': size(enc_b), 'diff26.4From26.3': size(d),
        'packed26.3ShapesOnly': size(enc_a['shapes']), 'packed26.3BlocksOnly': size(enc_a['blocks']),
    }
    report['diff26.4'] = {'shapesAppended': len(d['shapesAppended']), 'blocksAddedOrChanged': len(d['blocks']),
                          'blocksAdded': sorted(k for k in d['blocks'] if k not in enc_a['blocks']),
                          'blocksChanged': sorted(k for k in d['blocks'] if k in enc_a['blocks']), 'removed': d['removed'],
                          'soundSetsWithout26.3Twin': sorted(d['sounds'])}
    report['soundNames26.4To26.3'] = d['soundNames']
    names_a, names_b = set(a['soundTypes']), set(b['soundTypes'])
    report['soundNames'] = {'only26.3': sorted(names_a - names_b), 'only26.4': sorted(names_b - names_a)}
    json.dump(report, open(f'{out}/states-summary.json', 'w'), indent=1, sort_keys=True)
    for name, enc in (('mc-26.3', enc_a), ('mc-26.4-diff', d)):
        raw = json.dumps(enc, separators=(',', ':'), sort_keys=True).encode()
        open(f'{out}/{name}.packed.json.zz', 'wb').write(zlib.compress(raw, 9))
    print(json.dumps({k: report[k] for k in ('sizes', 'roundTripMismatches', 'diff26.4', 'soundNames')}, indent=1)[:4000])


if __name__ == '__main__':
    main()
