"""A readable digest of a probe cases file: per case, whether every run gave the same, what differs, and the first
variant's events (without the sensors' own clicking), sounds and watched changes.

python3 digest.py <cases-*.json> [name filter]
"""
import json, sys


def far(pos):
    return pos is not None and any(abs(v) > 200 for v in pos)


def clean(data):
    """Drops sounds of another place (a sound of the previous case can arrive at a run's first tick)."""
    d = dict(data)
    if 'sounds' in d:
        d['sounds'] = [s for s in d['sounds'] if not (len(s) > 2 and far(s[2]))]
    return d


def key(data):
    d = clean(data)
    if 'sounds' in d:
        d['sounds'] = [s[:2] for s in d['sounds']]
    return json.dumps(d, sort_keys=True)


def regroup(case):
    """Variants again after cleaning: [(runs, data)]."""
    groups = {}
    order = []
    for v in case['variants']:
        k = key(v['data'])
        if k not in groups:
            groups[k] = [[], clean(v['data'])]
            order.append(k)
        groups[k][0].extend(v['runs'])
    return [groups[k] for k in order]


def differing(groups):
    if len(groups) < 2:
        return []
    keys = set()
    base = groups[0][1]
    for runs, d in groups[1:]:
        for k in set(base) | set(d):
            a, b = base.get(k), d.get(k)
            if k == 'sounds':
                a = [s[:2] for s in a or []]
                b = [s[:2] for s in b or []]
            if a != b:
                keys.add(k)
    return sorted(keys)


def main():
    d = json.load(open(sys.argv[1]))
    flt = sys.argv[2] if len(sys.argv) > 2 else None
    for c in d['cases']:
        if flt and flt not in c['name']:
            continue
        g = regroup(c)
        print('==', c['name'], '| runs', c['runs'], '| same' if len(g) == 1 else '| DIFFERS in %s (%d variants)' % (
            ', '.join(differing(g)), len(g)))
        print('   about:', c['about'])
        data = g[0][1]
        for e in data.get('events', []):
            if e[2] == 'sculk_sensor_tendrils_clicking':
                continue
            print('   ev', e)
        for s in data.get('sounds', []):
            print('   snd', s)
        for k, w in sorted(data.get('watch', {}).items()):
            print('   watch', k, w)
        for k, w in sorted(data.get('notes', {}).items()):
            print('   note', k, w)
        if data.get('entities'):
            print('   ent', data['entities'][:12])


if __name__ == '__main__':
    main()
