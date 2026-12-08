"""Folds the tracer's registry sweep (B1076Sweep, `b900 sweep <file>`) into results/<target>/push-sweep.json.

"breaks" under pull and slimePull are blocks that popped because the block they stood on or hung from moved (a wall
button on the pulled block's face, a carpet on it), not blocks a piston broke: they are counted as "stays" (not pulled,
not dragged) and listed under `pops`. The ids are checked against the vendored registry of the target.
usage: python3 sweep_post.py <sweep.json> <registries.json> <target id> <out.json>
       python3 sweep_post.py --project <sweep with the runtime.json> <out.json> <target id>
"""
import json, sys



def vanilla(src, reg, target, out):
    d = json.load(open(src))
    registry = json.load(open(reg))['block']
    blocks = {}
    pops = {'pull': [], 'slimePull': []}
    for full, r in d['blocks'].items():
        i = full.replace('minecraft:', '')
        row = dict(r)
        for mode in ('pull', 'slimePull'):
            if row[mode] == 'breaks':
                pops[mode].append(i)
                row[mode] = 'stays'
        blocks[i] = row
    counts = {m: {} for m in ('push', 'pull', 'slimePull')}
    for row in blocks.values():
        for m in counts:
            counts[m][row[m]] = counts[m].get(row[m], 0) + 1
    tried = sorted(blocks)
    missing = sorted(set(registry) - set(tried))
    extra = sorted(set(tried) - set(registry))
    real = [i for i in tried if blocks[i]['push'] not in ('air', 'unplaced')]
    res = {
        'about': 'B1076 R30: every block of the registry in its default state, pushed by a piston (push), pulled by an '
                 'extended sticky piston (pull) and dragged by a slime block a piston pushes (slimePull), measured on a '
                 'dedicated server by the B900 tracer (spike-src/mod/b900/B1076Sweep.java); moves, breaks or stays. '
                 '"air" are the air blocks; "unplaced" could not stand at the sweep\'s place (on grass) and was not tried. '
                 'pops: blocks that popped off the moved block (lost support) instead of being pulled, counted as stays.',
        'format': 1,
        'target': target,
        'count': len(tried),
        'registryCount': len(registry),
        'missingFromSweep': missing,
        'notInRegistry': extra,
        'counts': counts,
        'blocks': blocks,
        'pops': {k: sorted(v) for k, v in pops.items()},
        'exceptions': {
            'breaks': sorted(i for i in real if blocks[i]['push'] == 'breaks'),
            'stays': sorted(i for i in real if blocks[i]['push'] == 'stays'),
            'notPulled': sorted(i for i in real if blocks[i]['push'] == 'moves' and blocks[i]['pull'] != 'moves'),
            'notSticky': sorted(i for i in real if blocks[i]['push'] == 'moves' and blocks[i]['slimePull'] != 'moves'),
            'notTried': sorted(i for i in tried if blocks[i]['push'] in ('air', 'unplaced')),
        },
    }
    json.dump(res, open(out, 'w'), indent=1, sort_keys=True)
    print(target, 'count', res['count'], 'registry', res['registryCount'], 'missing', missing, 'extra', extra, counts,
          {k: len(v) for k, v in res['exceptions'].items()})


def project(src, out, target):
    """The project blocks of a sweep run with msm_runtime and a content jar (namespaces other than minecraft)."""
    d = json.load(open(src))
    rows = {}
    for full, r in d['blocks'].items():
        if full.startswith('minecraft:'):
            continue
        row = dict(r)
        for mode in ('pull', 'slimePull'):
            if row[mode] == 'breaks':
                row[mode] = 'stays (pops)'
        rows[full] = row
    json.dump({'about': 'B1076 R30, project blocks: the sweep run again with msm_runtime 1.5.27 and a content jar '
                        '(fixtures/redstone-parity/r18\'s four b900 blocks: crate = container, press = machine, emitter, '
                        'listener; and one b1076:t_<type> block for each of the runtime\'s 43 block types, minimal '
                        'definitions; spike-src/r18-types/). Ids with their namespace. "stays (pops)": it popped off the '
                        'moved block. The vanilla blocks gave the same results as without the runtime.',
               'format': 1, 'target': target, 'count': len(rows), 'blocks': rows}, open(out, 'w'), indent=1, sort_keys=True)
    print(target, 'project blocks', len(rows))


if __name__ == '__main__':
    if sys.argv[1] == '--project':
        project(*sys.argv[2:5])
    else:
        vanilla(*sys.argv[1:5])
