"""Writes results/contraptions.json: the four R32 contraptions in the library's contraption shape
(packages/plugins/library/src/redstone/contraption.ts `ContraptionInput`, less the functions), from the cases and
both targets' traces. Template coordinates: the case's smooth stone floor (y -1) is the template's y 0, x and z start
at the case's `lo`. Expectations are read from the trace (the state at that tick) and checked to be the same on both
targets.
usage: python3 contraptions.py <cases.json> <res 26.3> <res 26.4> <out.json>
"""
import json, re, sys

cases_file, res3, res4, out = sys.argv[1:5]
cases = {c['name']: c for c in json.load(open(cases_file))['cases']}


def norm(s):
    return s.replace('minecraft:', '')


def props(state):
    m = re.match(r'^[^\[]+\[(.*)\]$', state)
    return dict(sorted(p.split('=') for p in m.group(1).split(','))) if m else {}


def states_at(trace, tick):
    st = {}
    for t in sorted(trace, key=int):
        if int(t) > tick:
            break
        for k, v in trace[t].items():
            if re.fullmatch(r'-?\d+,-?\d+,-?\d+', k):
                st[k] = norm(v)
    return st


SPEC = {
    'flying_machine': dict(case='contraption_flying_machine_a', title='Flying machine', group='Movement',
        sentence='Two sticky pistons and two slime blocks push and pull each other along, and the observers start the '
                 'next push each time. Play the note block and the machine flies, carrying the note block in front of it, '
                 'until it meets the obsidian wall, which a piston cannot move.',
        ticks=[1, 5, 7, 9, 11, 49, 99], keep=('sticky_piston', 'observer'),
        parts=[((0, 2, 0), 'Sticky piston', 'This piston pushes the top slime block and pulls the machine after it.'),
               ((1, 1, 0), 'Sticky piston', 'This piston faces back and pulls the rest along.'),
               ((1, 2, 0), 'Slime block', 'Slime carries every block that touches it.'),
               ((0, 1, 0), 'Slime block', 'The lower slime block holds the back piston and the observer.'),
               ((1, 3, 0), 'Observer', 'It sees the machine move and powers the next push.'),
               ((-1, 1, 0), 'Observer', 'It watches the note block: playing it starts the machine.'),
               ((-2, 1, 0), 'Note block', 'Play it to start the flying machine.'),
               ((-12, 2, 0), 'Obsidian', 'A piston cannot move obsidian, so the machine stops here.')]),
    'slime_door': dict(case='contraption_slime_door', title='Slime door', group='Movement',
        sentence='A sticky piston pushes two slime blocks, and the planks stuck to them close the doorway. Pull the lever '
                 'again and the piston pulls the whole wall back.',
        ticks=[0, 2, 30, 32, 60, 62], keep=('sticky_piston', 'lever'),
        parts=[((0, 0, 0), 'Lever', 'Pull it to open or close the door.'),
               ((1, 0, 0), 'Sticky piston', 'It pushes the slime blocks and pulls them back.'),
               ((2, 0, 0), 'Slime block', 'The slime blocks carry the planks in front of them.'),
               ((3, 0, 0), 'Planks', 'The door itself.'),
               ((2, -1, 0), 'Obsidian', 'Slime would stick to the floor; obsidian will not move, so it stays.')]),
    'twelve_and_no_more': dict(case='contraption_twelve_and_no_more', title='Twelve and no more', group='Movement',
        sentence='A piston can push 12 blocks. One lever powers two pistons: the row of 12 moves, the row of 13 does not.',
        ticks=[0, 2, 30, 32], keep=('piston', 'lever'),
        parts=[((0, 0, 1), 'Lever', 'It powers both pistons.'),
               ((0, 0, 0), 'Piston', 'Twelve blocks in front of it: it pushes them.'),
               ((0, 0, 2), 'Piston', 'Thirteen blocks in front of it: too many, it stays in.')]),
    'powered_from_above': dict(case='contraption_powered_from_above', title='Powered from above', group='Logic',
        sentence='The lever is beside the space above the piston, not beside the piston, yet it powers it: a piston '
                 'feels power one block up. It only notices when something next to it changes, such as the note block.',
        ticks=[0, 20, 22, 40, 60, 62], keep=('piston', 'lever', 'note_block'),
        parts=[((0, 1, 0), 'Lever', 'It powers the space above the piston.'),
               ((1, 0, 0), 'Piston', 'It moves only when a block beside it changes.'),
               ((1, 0, 1), 'Note block', 'Playing it changes a block beside the piston, so the piston looks again.')]),
}
res = {'about': 'B1076 R32: the four new showroom contraptions (ADR 0138 D15) in the library\'s contraption shape '
                '(ContraptionInput of packages/plugins/library/src/redstone/contraption.ts, without the functions), '
                'template coordinates (floor y 0); measured the same at both places and in all four turns on both '
                'targets. `sentence`, `title` and `parts` are drafts for B1081.', 'format': 1, 'contraptions': []}
traces = {}
for name, spec in SPEC.items():
    c = cases[spec['case']]
    lo, hi = c['lo'], c['hi']
    off = [-lo[0], 1, -lo[2]]
    T = lambda p: [p[0] + off[0], p[1] + off[1], p[2] + off[2]]
    tr = {tg: json.load(open(f'{r}/traces/{spec["case"]}.{tg}.json')) for tg, r in (('26.3', res3), ('26.4', res4))}
    for tg in tr:
        assert tr[tg]['comparison']['same_blocks'] == tr[tg]['comparison']['runs'], (name, tg)
    blocks = []
    for (x, y, z), state in c['build']:
        if y == -1 and state == 'minecraft:smooth_stone':
            continue
        blocks.append([*T((x, y, z)), state])
    steps, last = [], 0
    for s in sorted(c['steps'], key=lambda s: s['at']):
        assert s['do'] == 'use'
        if s['at'] > last:
            steps.append({'do': 'wait', 'ticks': s['at'] - last})
            last = s['at']
        steps.append({'do': 'use', 'pos': T(s['pos'])})
    expect = []
    for t in spec['ticks']:
        a = states_at(tr['26.3']['trace'], t)
        b = states_at(tr['26.4']['trace'], t)
        row = tr['26.3']['trace'].get(str(t), {})
        for k in sorted(row):
            if not re.fullmatch(r'-?\d+,-?\d+,-?\d+', k):
                continue
            st = a.get(k, 'air')
            if st.split('[')[0] not in spec['keep']:
                continue
            assert st == b.get(k), (name, t, k, st, b.get(k))
            expect.append({'tick': t, 'pos': T(list(map(int, k.split(',')))), 'state': props(st)})
    res['contraptions'].append({
        'name': name, 'title': spec['title'], 'group': spec['group'], 'sentence': spec['sentence'],
        'size': [hi[0] - lo[0] + 1, hi[1] - lo[1] + 1, hi[2] - lo[2] + 1],
        'blocks': blocks, 'parts': [{'pos': T(p), 'name': n, 'explanation': e} for p, n, e in spec['parts']],
        'steps': steps, 'expect': expect,
        'source': {'spikeCase': spec['case'], 'offset': off[:1] + [1] + off[2:], 'buildTick': -20,
                   'end': tr['26.3']['comparison']['last_change']},
    })
    print(name, len(blocks), 'blocks', len(expect), 'expectations, end', tr['26.3']['comparison']['last_change'])
json.dump(res, open(out, 'w'), indent=1, sort_keys=True)
