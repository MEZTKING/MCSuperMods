# B1076 spike: the cases of R25 to R39 (ADR 0138 Part 2) for B900's tracer (two places, four turns) and for the parity
# GameTest's record path (`RedstoneParityTest`, the fixture's case format 1). Coordinates are relative to the build's origin
# (x east, y up, z south); y 0 stands on the floor (y -1: grass in a case, smooth stone in a showroom build).
# Facing rules (B900): a repeater's and comparator's `facing` is the side its input comes from; an observer's `facing` is
# the side it watches (it outputs the other way); a piston's, dropper's and dispenser's `facing` is where it pushes.
# A wall lever's or button's `facing` points away from the block it hangs on.
# Usage: python3 cases.py <out.json> [subject or case ...]   (subjects: qc sticking attached frames fluids things vibrations
# contraptions timing commands)
import json, sys

M = 'minecraft:'
CASES = []


def b(*parts):
    return [list(parts[:3]), parts[3] if ':' in parts[3].split('[')[0] else M + parts[3]]


def case(name, subject, build, steps, lo=None, hi=None, **kw):
    xs = [p[0][0] for p in build] or [0]
    ys = [p[0][1] for p in build] or [0]
    zs = [p[0][2] for p in build] or [0]
    c = {'name': name, 'group': 'B1076', 'subject': subject, 'build': build, 'steps': steps,
         'lo': lo or [min(xs) - 2, -1, min(zs) - 2], 'hi': hi or [max(xs) + 2, max(ys) + 3, max(zs) + 2]}
    c.update(kw)
    CASES.append(c)


def use(at, *pos, face=None):
    s = {'at': at, 'do': 'use', 'pos': list(pos)}
    if face:
        s['face'] = face
    return s


def cmd(at, c):
    return {'at': at, 'do': 'cmd', 'cmd': c}


def place(at, pos, block):
    return {'at': at, 'do': 'place', 'pos': list(pos), 'block': block if block.startswith(M) else M + block}


def brk(at, *pos):
    return {'at': at, 'do': 'break', 'pos': list(pos)}


def frame(at, pos, facing=None, item=None, rotation=None):
    s = {'at': at, 'do': 'frame', 'pos': list(pos)}
    if facing:
        s['facing'] = facing
    if item:
        s['item'] = item
    if rotation is not None:
        s['rotation'] = rotation
    return s


def items(at, pos, n):
    return {'at': at, 'do': 'items', 'pos': list(pos), 'n': n}


LEVER = 'lever[face=floor,facing=north]'
RB = 'redstone_block'

# =============================================================== qc: R25 quasi-connectivity of pistons, R26 other parts
# R25 sources: each lane a piston facing east with stone in front; a source that powers the space above the piston (and not
# the piston) is made at tick 0, a stone placed beside the piston at 20 (a neighbour update), the source taken away at 40
# and the stone broken at 60 (an update again). Lanes 4 blocks apart.
lanes = []
steps = []
L = 4


def lane_piston(z, piston='piston'):
    return [b(0, 0, z, piston + '[facing=east]'), b(1, 0, z, 'stone')]


def wake(z):
    return [place(20, (0, 0, z - 1), 'stone'), brk(60, 0, 0, z - 1)]


z = 0  # redstone block two above
lanes += lane_piston(z); steps += [place(0, (0, 2, z), RB), brk(40, 0, 2, z)] + wake(z)
z = 4  # redstone block above and behind (diagonal to the piston)
lanes += lane_piston(z); steps += [place(0, (-1, 1, z), RB), brk(40, -1, 1, z)] + wake(z)
z = 8  # redstone block three above (control: not beside the space above)
lanes += lane_piston(z); steps += [place(0, (0, 3, z), RB), brk(40, 0, 3, z)] + wake(z)
z = 12  # a lever beside the space above, hanging on a stone pillar behind
lanes += lane_piston(z) + [b(-2, 0, z, 'stone'), b(-2, 1, z, 'stone'), b(-1, 1, z, 'lever[face=wall,facing=east]')]
steps += [use(0, -1, 1, z, face='east'), use(40, -1, 1, z, face='east')] + wake(z)
z = 16  # dust on glass pointing into the space above
lanes += lane_piston(z) + [b(-3, 0, z, 'glass'), b(-2, 0, z, 'glass'), b(-1, 0, z, 'glass'), b(-3, 1, z, LEVER),
                           b(-2, 1, z, 'redstone_wire'), b(-1, 1, z, 'redstone_wire')]
steps += [use(0, -3, 1, z), use(40, -3, 1, z)] + wake(z)
z = 20  # a repeater on glass into the space above
lanes += lane_piston(z) + [b(-2, 0, z, 'glass'), b(-1, 0, z, 'glass'), b(-2, 1, z, LEVER), b(-1, 1, z, 'repeater[facing=west,delay=1]')]
steps += [use(0, -2, 1, z), use(40, -2, 1, z)] + wake(z)
z = 24  # a torch beside the space above, placed at 0 on a stone beside the piston, broken at 40
lanes += lane_piston(z) + [b(0, 0, z + 1, 'stone')]
steps += [place(0, (0, 1, z + 1), 'redstone_torch'), brk(40, 0, 1, z + 1)] + wake(z)
z = 28  # the block two above strongly powered by a lever on it
lanes += lane_piston(z) + [b(0, 2, z, 'stone'), b(-1, 2, z, 'lever[face=wall,facing=west]')]
steps += [use(0, -1, 2, z, face='west'), use(40, -1, 2, z, face='west')] + wake(z)
z = 32  # the block two above weakly powered by dust on it (a lever on a stone beside)
lanes += lane_piston(z) + [b(0, 2, z, 'stone'), b(1, 2, z, 'stone'), b(0, 3, z, 'redstone_wire'), b(1, 3, z, LEVER)]
steps += [use(0, 1, 3, z), use(40, 1, 3, z)] + wake(z)
z = 36  # control: a redstone block right above (direct power)
lanes += lane_piston(z); steps += [place(0, (0, 1, z), RB), brk(40, 0, 1, z)] + wake(z)
z = 40  # a sticky piston, redstone block two above
lanes += lane_piston(z, 'sticky_piston'); steps += [place(0, (0, 2, z), RB), brk(40, 0, 2, z)] + wake(z)
z = 44  # a piston facing up: the space above is its front (a stone); a redstone block beside that stone
lanes += [b(0, 0, z, 'piston[facing=up]'), b(0, 1, z, 'stone')]
steps += [place(0, (1, 1, z), RB), brk(40, 1, 1, z)] + wake(z)
case('qc_sources', 'qc', lanes, steps, cap=160)

# R25 wakes: every lane gets a redstone block two above the piston at 0 (no update reaches the piston) and loses it at 40;
# each lane wakes the piston its own way at 20 and at 60.
lanes = []
steps = []
for i in range(9):
    z = i * 4
    lanes += lane_piston(z)
    steps += [place(0, (0, 2, z), RB), brk(40, 0, 2, z)]
# 0: none
# 1: a stone placed and broken beside the piston
steps += [place(20, (0, 0, 3), 'stone'), brk(60, 0, 0, 3)]
# 2: a stone placed and broken beside the block above (not beside the piston)
steps += [place(20, (0, 1, 7), 'stone'), brk(60, 0, 1, 7)]
# 3: a stone placed and broken in the space above
steps += [place(20, (0, 1, 12), 'stone'), brk(60, 0, 1, 12)]
# 4: dust beside the piston changing strength (a line past it, not into it)
lanes += [b(-2, 0, 17, LEVER), b(-1, 0, 17, 'redstone_wire'), b(0, 0, 17, 'redstone_wire'), b(1, 0, 17, 'redstone_wire')]
steps += [use(20, -2, 0, 17), use(60, -2, 0, 17)]
# 5: an observer beside the piston firing, its output not into the piston (a note block it watches is used)
lanes += [b(0, 0, 19, 'observer[facing=west]'), b(-1, 0, 19, 'note_block')]
steps += [use(20, -1, 0, 19), use(60, -1, 0, 19)]
# 6: a note block beside the piston used
lanes += [b(0, 0, 23, 'note_block')]
steps += [use(20, 0, 0, 23), use(60, 0, 0, 23)]
# 7: a lamp beside the piston lit by a lever (diagonal to the piston)
lanes += [b(0, 0, 27, 'redstone_lamp'), b(-1, 0, 27, LEVER)]
steps += [use(20, -1, 0, 27), use(60, -1, 0, 27)]
# 8: a block placed and broken diagonally (beside the stone in front)
steps += [place(20, (1, 0, 31), 'stone'), brk(60, 1, 0, 31)]
case('qc_wakes', 'qc', lanes, steps, cap=160)

# R26: droppers, dispensers and the crafter (and controls: lamp, note block, hopper, iron trapdoor, iron door) with a
# redstone block two above at 0, a stone placed beside at 20, the power gone at 40, the stone broken at 60, placed at 80.
lanes = []
steps = []
parts = [('dropper[facing=east]', 'chest'), ('dispenser[facing=east]', None), ('crafter[orientation=east_up]', None),
         ('redstone_lamp', None), ('note_block', None), ('hopper[facing=east]', 'chest'), ('iron_trapdoor[facing=north,half=bottom]', None)]
setup = []
for i, (p, after) in enumerate(parts):
    z = i * 4
    lanes.append(b(0, 0, z, p))
    if after:
        lanes.append(b(1, 0, z, after))
    steps += [place(0, (0, 2, z), RB), brk(40, 0, 2, z), place(20, (0, 0, z - 1), 'stone'), brk(60, 0, 0, z - 1),
              place(80, (0, 0, z - 1), 'stone')]
setup += ['item replace block $(0,0,0) container.0 with minecraft:stone 10', 'item replace block $(0,0,4) container.0 with minecraft:stone 10',
          'item replace block $(0,0,20) container.0 with minecraft:stone 10']
# an iron door: its lower half with a redstone block two above the upper half (three above the lower)
z = 28
lanes += [b(0, 0, z, 'iron_door[half=lower,facing=east,hinge=left]'), b(0, 1, z, 'iron_door[half=upper,facing=east,hinge=left]')]
steps += [place(0, (0, 3, z), RB), brk(40, 0, 3, z), place(20, (0, 0, z - 1), 'stone'), brk(60, 0, 0, z - 1)]
case('qc_others', 'qc', lanes, steps, setup=setup, cap=200)

# =============================================================== sticking: R27 sticking, R28 the push limit, R29 structures
def air_push(z, mover, piston='sticky_piston', y=2):
    return [b(0, y, z, piston + '[facing=east]'), b(1, y, z, mover)]


def power(z, on=0, off=10, y=2):
    return [place(on, (-1, y, z), RB)] + ([brk(off, -1, y, z)] if off is not None else [])


# R27: slime and honey with a stone on each free face, pushed east, up and down, then pulled back
lanes = []
steps = []
for i, mover in enumerate(['slime_block', 'honey_block']):
    z = i * 6
    lanes += air_push(z, mover) + [b(1, 3, z, 'stone'), b(1, 1, z, 'stone'), b(1, 2, z - 1, 'stone'), b(1, 2, z + 1, 'stone'), b(2, 2, z, 'stone')]
    steps += power(z)
for i, mover in enumerate(['slime_block', 'honey_block']):
    z = 12 + i * 6  # facing up from the floor
    lanes += [b(0, 0, z, 'sticky_piston[facing=up]'), b(0, 1, z, mover), b(1, 1, z, 'stone'), b(-1, 1, z, 'stone'), b(0, 1, z - 1, 'stone'),
              b(0, 1, z + 1, 'stone'), b(0, 2, z, 'stone')]
    steps += [place(0, (1, 0, z), RB), brk(10, 1, 0, z)]
for i, mover in enumerate(['slime_block', 'honey_block']):
    z = 24 + i * 6  # facing down
    lanes += [b(0, 6, z, 'sticky_piston[facing=down]'), b(0, 5, z, mover), b(1, 5, z, 'stone'), b(-1, 5, z, 'stone'), b(0, 5, z - 1, 'stone'),
              b(0, 5, z + 1, 'stone'), b(0, 4, z, 'stone')]
    steps += [place(0, (0, 7, z), RB), brk(10, 0, 7, z)]
case('stick_faces', 'sticking', lanes, steps, cap=80)

# R27: pairs and chains: slime with honey beside, honey with slime beside, slime chains, honey chains
lanes = []
steps = []
pairs = [['slime_block', 'honey_block', 'stone'], ['honey_block', 'slime_block', 'stone'], ['slime_block', 'slime_block', 'stone'],
         ['honey_block', 'honey_block', 'stone'], ['slime_block', 'stone', 'stone']]
for i, (a, c2, c3) in enumerate(pairs):
    z = i * 5
    lanes += air_push(z, a) + [b(1, 2, z - 1, c2), b(1, 2, z - 2, c3)]
    steps += power(z)
case('stick_pairs', 'sticking', lanes, steps, cap=80)

# R27: what a slime block carries from its north side (in the air)
kinds = ['stone', 'glass', 'white_glazed_terracotta', 'obsidian', 'chest', 'furnace', 'observer[facing=up]', 'piston[facing=up]',
         'cobweb', 'pumpkin', 'redstone_block', 'note_block', 'redstone_lamp', 'target', 'dropper[facing=up]', 'oak_leaves[persistent=true]',
         'oak_log', 'honey_block', 'slime_block', 'sculk_sensor']
lanes = []
steps = []
for i, k in enumerate(kinds):
    z = i * 3
    lanes += air_push(z, 'slime_block') + [b(1, 2, z - 1, k)]
    steps += power(z)
case('stick_kinds', 'sticking', lanes, steps, cap=80)

# R27: a slime or honey block on the floor (grass: the floor is pulled and stops the push), on obsidian, on a lone stone
lanes = []
steps = []
for i, (mover, under) in enumerate([('slime_block', None), ('slime_block', 'obsidian'), ('honey_block', None), ('honey_block', 'obsidian')]):
    z = i * 3
    lanes += [b(0, 0, z, 'sticky_piston[facing=east]'), b(1, 0, z, mover)]
    if under:
        lanes.append(b(1, -1, z, under))
    steps += [place(0, (-1, 0, z), RB), brk(10, -1, 0, z)]
for i, mover in enumerate(['slime_block', 'honey_block']):
    z = 12 + i * 3
    lanes += air_push(z, mover) + [b(1, 1, z, 'stone')]
    steps += power(z)
case('stick_ground', 'sticking', lanes, steps, cap=80)

# R28: the push limit across a structure: a column of n slime blocks pushed at its foot (11, 12, 13), and pulled back
lanes = []
steps = []
for i, n in enumerate([11, 12, 13]):
    z = i * 3
    lanes += [b(0, 2, z, 'sticky_piston[facing=east]')] + [b(1, 2 + k, z, 'slime_block') for k in range(n)]
    steps += power(z, off=20)
# pulled back: an extended sticky piston holding a column of 12 and of 13 (powered in the build, unpowered at 0)
for i, n in enumerate([12, 13]):
    z = 9 + i * 3
    lanes += [b(-1, 2, z, RB), b(0, 2, z, 'sticky_piston[facing=east,extended=true]'), b(1, 2, z, 'piston_head[facing=east,type=sticky]')]
    lanes += [b(2, 2 + k, z, 'slime_block') for k in range(n)]
    steps += [brk(0, -1, 2, z)]
case('limit_column', 'sticking', lanes, steps, cap=80, hi=[6, 18, 16])

# R28: blocks in front and at the sides count: slime + 2 side stones + k stones in front (k 9: 12 blocks, k 10: 13);
# slime + 1 side stone + k stones in front of the side stone (k 10: 12, k 11: 13); a cobweb after 12 counted blocks
lanes = []
steps = []
for i, k in enumerate([9, 10]):
    z = i * 4
    lanes += air_push(z, 'slime_block') + [b(1, 2, z - 1, 'stone'), b(1, 2, z + 1, 'stone')] + [b(2 + j, 2, z, 'stone') for j in range(k)]
    steps += power(z, off=20)
for i, k in enumerate([10, 11]):
    z = 8 + i * 4
    lanes += air_push(z, 'slime_block') + [b(1, 2, z - 1, 'stone')] + [b(2 + j, 2, z - 1, 'stone') for j in range(k)]
    steps += power(z, off=20)
z = 16
lanes += air_push(z, 'slime_block') + [b(1, 2, z - 1, 'stone'), b(1, 2, z + 1, 'stone')] + [b(2 + j, 2, z, 'stone') for j in range(9)] + [b(11, 2, z, 'cobweb')]
steps += power(z, off=20)
case('limit_mixed', 'sticking', lanes, steps, cap=80)

# R28: a block that will not move in the way and at the side; blocks that break in the way and at the side
lanes = []
steps = []
ways = [[(2, 2, 0, 'obsidian')], [(1, 2, -1, 'stone'), (2, 2, -1, 'obsidian')], [(1, 2, -1, 'obsidian')], [(1, 2, -1, 'stone'), (1, 2, -2, 'obsidian')],
        [(2, 2, 0, 'cobweb')], [(1, 2, -1, 'cobweb')], [(1, 2, -1, 'stone'), (2, 2, -1, 'cobweb')], [(2, 2, 0, 'pumpkin')],
        [(1, 2, -1, 'chest')], [(2, 2, 0, 'chest')]]
for i, w in enumerate(ways):
    z = i * 4
    lanes += air_push(z, 'slime_block') + [b(x, y, z + dz, s) for x, y, dz, s in w]
    steps += power(z)
case('limit_in_the_way', 'sticking', lanes, steps, cap=80)

# R29: pistons inside a moved structure: a retracted piston beside the slime (carried, then fired), an extended piston
# beside it (left), an extended piston in front of it (stops the push)
lanes = [b(0, 2, 0, 'sticky_piston[facing=east]'), b(1, 2, 0, 'slime_block'), b(1, 2, -1, 'piston[facing=north]'),
         b(0, 2, 5, 'sticky_piston[facing=east]'), b(1, 2, 5, 'slime_block'), b(1, 2, 4, 'piston[facing=north,extended=true]'), b(1, 2, 3, 'piston_head[facing=north,type=normal]'),
         b(1, 1, 4, RB),
         b(0, 2, 9, 'sticky_piston[facing=east]'), b(1, 2, 9, 'slime_block'), b(2, 2, 9, 'piston[facing=east,extended=true]'), b(3, 2, 9, 'piston_head[facing=east,type=normal]'),
         b(2, 1, 9, RB),
         # a carried sticky piston powered once it has moved (a redstone block placed beside it at 10), then unpowered
         b(0, 2, 13, 'sticky_piston[facing=east]'), b(1, 2, 13, 'slime_block'), b(1, 3, 13, 'sticky_piston[facing=north]'), b(1, 3, 12, 'stone')]
steps = power(0, off=None) + power(5, off=None) + power(9, off=None) + power(13, off=30) + [place(10, (3, 3, 13), RB), brk(20, 3, 3, 13)]
case('pistons_in_structure', 'sticking', lanes, steps, cap=100)

# R29: two structures meeting: gap 1 (both push into one space), gap 2 (they meet and stick), then both pulled back
lanes = []
steps = []
for i, gap in enumerate([1, 2]):
    z = i * 4
    lanes += [b(0, 2, z, 'sticky_piston[facing=east]'), b(1, 2, z, 'slime_block'), b(2 + gap, 2, z, 'slime_block'), b(3 + gap, 2, z, 'sticky_piston[facing=west]')]
    steps += [place(0, (-1, 2, z), RB), place(0, (4 + gap, 2, z), RB), brk(10, -1, 2, z), brk(10, 4 + gap, 2, z)]
# a structure pushed into a block that is moving: piston A pushes a stone across at 0; piston B's slime moves into its
# path at 0, 1 and 2
for i, t in enumerate([0, 1, 2]):
    z = 8 + i * 5
    lanes += [b(2, 2, z - 2, 'piston[facing=south]'), b(2, 2, z - 1, 'stone'),
              b(0, 2, z, 'sticky_piston[facing=east]'), b(1, 2, z, 'slime_block')]
    steps += [place(0, (2, 3, z - 2), RB), place(t, (-1, 2, z), RB)]
case('structures_meet', 'sticking', lanes, steps, cap=80)

# =============================================================== attached: R31 parts on a moved block
FAM = {
    'lever': {'top': 'lever[face=floor,facing=north]', 'side': 'lever[face=wall,facing=north]', 'bottom': 'lever[face=ceiling,facing=north]',
              'front': 'lever[face=wall,facing=east]'},
    'button': {'top': 'stone_button[face=floor,facing=north]', 'side': 'stone_button[face=wall,facing=north]',
               'bottom': 'stone_button[face=ceiling,facing=north]', 'front': 'stone_button[face=wall,facing=east]'},
    'torch': {'top': 'redstone_torch', 'side': 'redstone_wall_torch[facing=north]', 'front': 'redstone_wall_torch[facing=east]'},
    'dust': {'top': 'redstone_wire'},
    'repeater': {'top': 'repeater[facing=north]'},
    'comparator': {'top': 'comparator[facing=north]'},
    'rail': {'top': 'rail'},
    'plate': {'top': 'stone_pressure_plate'},
    'carpet': {'top': 'white_carpet'},
    'door': {'top': 'oak_door[half=lower,facing=north]'},
    'ladder': {'side': 'ladder[facing=north]', 'front': 'ladder[facing=east]'},
    'tripwire_hook': {'side': 'tripwire_hook[facing=north]', 'front': 'tripwire_hook[facing=east]'},
    'sign': {'top': 'oak_sign', 'side': 'oak_wall_sign[facing=north]', 'bottom': 'oak_hanging_sign', 'front': 'oak_wall_sign[facing=east]'},
    'lantern': {'top': 'lantern[hanging=false]', 'bottom': 'lantern[hanging=true]'},
}
POS = {'top': (1, 3, 0), 'side': (1, 2, -1), 'bottom': (1, 1, 0), 'front': (2, 2, 0)}
for carrier, piston in [('stone', 'piston'), ('slime_block', 'sticky_piston'), ('honey_block', 'sticky_piston')]:
    # one lane a part, 4 apart; a redstone torch on top would power the space above the piston (QC), so its lane
    # pushes through a stone spacer from one block further west
    lanes = []
    steps = []
    meta = []
    i = 0
    for fam, where in FAM.items():
        for w, st in where.items():
            z = i * 4
            i += 1
            spacer = fam == 'torch' and w == 'top'
            if spacer:
                lanes += [b(-1, 2, z, piston + '[facing=east]'), b(0, 2, z, 'stone'), b(1, 2, z, carrier)]
                steps += [place(0, (-2, 2, z), RB)] + ([brk(10, -2, 2, z)] if piston == 'sticky_piston' else [])
            else:
                lanes += air_push(z, carrier, piston)
                steps += power(z, off=10 if piston == 'sticky_piston' else None)
            x, y, dz = POS[w]
            lanes.append(b(x, y, z + dz, st))
            if fam == 'door':
                lanes.append(b(x, y + 1, z + dz, 'oak_door[half=upper,facing=north]'))
            meta.append({'z': z, 'family': fam, 'where': w, 'part': [x, y, z + dz]})
    case('attached_' + carrier.replace('_block', ''), 'attached', lanes, steps, meta=meta, cap=80)

# =============================================================== frames: R35 item frames
# lane 0: the template's source (a stone with a frame on its west side, stone in it, turned 3) saved by a structure block
# at 2 and placed by `place template` at 6 so that the stone lands behind a comparator; a stone placed beside the
# comparator at 30 (a neighbour update). lane 1: the same frame hung by the fixture's step at 6. lane 2: a comparator and
# lamp placed inside the template too (both from the template).
lanes = [b(1, 0, 0, 'comparator[facing=west]'), b(2, 0, 0, 'redstone_wire'), b(3, 0, 0, 'redstone_lamp'),
         b(0, 0, 4, 'stone'), b(1, 0, 4, 'comparator[facing=west]'), b(2, 0, 4, 'redstone_wire'), b(3, 0, 4, 'redstone_lamp'),
         b(0, 0, 10, 'stone'), b(1, 0, 10, 'comparator[facing=west]'), b(2, 0, 10, 'redstone_wire'), b(3, 0, 10, 'redstone_lamp')]
steps = [frame(0, (-1, 0, 10), 'west', 'minecraft:stone', 3),
         cmd(2, 'setblock $(-3,0,9) minecraft:structure_block[mode=save]{mode:"SAVE",name:"b1076:frame_src",posX:2,posY:0,posZ:0,sizeX:2,sizeY:1,sizeZ:3,ignoreEntities:0b}'),
         cmd(3, 'setblock $(-3,1,9) minecraft:redstone_block'),
         cmd(4, 'setblock $(-3,0,13) minecraft:structure_block[mode=save]{mode:"SAVE",name:"b1076:frame_all",posX:2,posY:0,posZ:-4,sizeX:5,sizeY:1,sizeZ:3,ignoreEntities:0b}'),
         cmd(5, 'setblock $(-3,1,13) minecraft:redstone_block'),
         cmd(6, 'place template b1076:frame_src $(-1,0,-1)'),
         frame(6, (-1, 0, 4), 'west', 'minecraft:stone', 3),
         cmd(10, 'fill $(-1,0,15) $(3,0,17) minecraft:air'),
         cmd(12, 'place template b1076:frame_all $(-1,0,15)'),
         place(30, (1, 0, 1), 'stone'), place(30, (1, 0, 5), 'stone'), place(30, (1, 0, 17), 'stone')]
case('frames_template', 'frames', lanes, steps, lo=[-4, -1, -2], hi=[5, 3, 19], variants=[[0, 0], [1, 0]], cap=120)
# frames hung by the step: a frame turned every 5 ticks while a lever beside the comparator is used (does the read wait?)
lanes = [b(0, 0, 0, 'stone'), b(1, 0, 0, 'comparator[facing=west]'), b(2, 0, 0, 'redstone_wire'), b(3, 0, 0, 'redstone_lamp'),
         b(0, 0, 3, 'stone'), b(1, 0, 3, 'comparator[facing=west,mode=subtract]'), b(1, 0, 4, 'redstone_wire'), b(0, 0, 4, LEVER), b(2, 0, 3, 'redstone_wire'), b(3, 0, 3, 'redstone_lamp')]
steps = [frame(0, (-1, 0, 0), 'west', 'minecraft:stone', 0), frame(0, (-1, 0, 3), 'west', 'minecraft:stone', 6)] + \
        [frame(5 * k, (-1, 0, 0), rotation=k) for k in range(1, 8)] + [use(10, 0, 0, 4), use(20, 0, 0, 4)]
case('frames_turned', 'frames', lanes, steps, cap=120)

# =============================================================== fluids: R36 water and lava
case('fluid_spread', 'fluids', [], [place(0, (0, 0, 0), 'water')], lo=[-10, -1, -10], hi=[10, 2, 10], cap=200)
case('fluid_fall', 'fluids', [b(0, 4, 0, 'stone')], [place(0, (0, 5, 0), 'water')], lo=[-10, -1, -10], hi=[10, 7, 10], cap=240)
case('fluid_recede', 'fluids', [], [place(0, (0, 0, 0), 'water'), cmd(60, 'setblock $(0,0,0) minecraft:air')], lo=[-10, -1, -10], hi=[10, 2, 10], cap=240)
case('fluid_infinite', 'fluids', [b(-1, 0, -1, 'stone'), b(0, 0, -1, 'stone'), b(1, 0, -1, 'stone'), b(2, 0, -1, 'stone'), b(3, 0, -1, 'stone'),
                                  b(-1, 0, 1, 'stone'), b(0, 0, 1, 'stone'), b(1, 0, 1, 'stone'), b(2, 0, 1, 'stone'), b(3, 0, 1, 'stone'),
                                  b(-1, 0, 0, 'stone'), b(3, 0, 0, 'stone')],
     [place(0, (0, 0, 0), 'water'), place(0, (2, 0, 0), 'water')], lo=[-3, -1, -3], hi=[5, 2, 3], cap=120)
case('lava_spread', 'fluids', [], [place(0, (0, 0, 0), 'lava'), cmd(150, 'setblock $(0,0,0) minecraft:air')], lo=[-6, -1, -6], hi=[6, 2, 6], cap=500, quiet=120)
# what water and lava do to parts: a channel of stone each, the source at x 0, the part at x 1, a lamp lane for dust
PARTS = ['redstone_wire', 'redstone_torch', LEVER, 'stone_button[face=floor,facing=north]', 'repeater[facing=west]', 'comparator[facing=west]',
         'rail', 'stone_pressure_plate', 'white_carpet', 'tripwire', 'tripwire_hook[facing=west]', 'ladder[facing=west]', 'dandelion',
         'lantern[hanging=false]', 'oak_sign', 'lightning_rod', 'oak_trapdoor[facing=north,half=bottom]', 'oak_door[half=lower,facing=east]',
         'detector_rail', 'scaffolding', 'iron_chain', 'sculk_sensor', 'observer[facing=up]']
for fluid in ('water', 'lava'):
    lanes = []
    steps = []
    meta = []
    for i, p in enumerate(PARTS):
        z = i * 3
        lanes += [b(x, 0, z - 1, 'stone') for x in range(-1, 4)] + [b(x, 0, z + 1, 'stone') for x in range(-1, 4)] + [b(-1, 0, z, 'stone'), b(1, 0, z, p)]
        lanes.append(b(3, 0, z, 'stone'))
        if p.startswith('ladder') or p.startswith('tripwire_hook'):
            lanes.append(b(2, 0, z, 'stone'))
        if p.startswith('oak_door'):
            lanes.append(b(1, 1, z, 'oak_door[half=upper,facing=east]'))
        steps.append(place(0, (0, 0, z), fluid))
        meta.append({'z': z, 'part': p})
    case(fluid + '_parts', 'fluids', lanes, steps, meta=meta, cap=200 if fluid == 'water' else 400, quiet=60 if fluid == 'water' else 120)
# the fluid tick phase: water placed at 1 beside repeaters of delay 1 to 4 powered at 0, so that a scheduled block tick
# and a fluid tick fall in the same game tick
lanes = []
steps = [place(1, (0, 0, 0), 'water')]
for i, dl in enumerate([1, 2, 3, 4]):
    z = 10 + i * 3
    lanes += [b(0, 0, z, LEVER), b(1, 0, z, 'repeater[facing=west,delay=%d]' % dl), b(2, 0, z, 'redstone_lamp')]
    steps.append(use(0, 0, 0, z))
case('fluid_phase', 'fluids', lanes, steps, lo=[-8, -1, -8], hi=[8, 2, 21], cap=60, quiet=30)
# waterlogged parts as sources (a waterlogged rail, ladder, lantern, sign and lightning rod in a stone channel)
lanes = []
for i, p in enumerate(['rail[waterlogged=true]', 'ladder[facing=east,waterlogged=true]', 'lantern[hanging=false,waterlogged=true]',
                       'oak_sign[waterlogged=true]', 'lightning_rod[waterlogged=true]']):
    z = i * 3
    lanes += [b(x, 0, z - 1, 'stone') for x in range(-1, 5)] + [b(x, 0, z + 1, 'stone') for x in range(-1, 5)] + [b(-1, 0, z, 'stone'), b(0, 0, z, p)]
case('fluid_waterlogged', 'fluids', lanes, [], cap=120, quiet=60)

# =============================================================== things: R37
# items dropped straight down (no sideways speed) from 2 blocks above onto plates, a wooden button and a target, at 0
lanes = []
steps = []
for i, p in enumerate(['stone_pressure_plate', 'oak_pressure_plate', 'light_weighted_pressure_plate', 'heavy_weighted_pressure_plate',
                       'oak_button[face=floor,facing=north]', 'target']):
    z = i * 3
    lanes += [b(0, 0, z, p), b(1, 0, z, 'redstone_lamp')]
    steps.append(items(0, (0.5, 2.0, z + 0.5), 3))
steps.append(cmd(60, 'kill @e[type=item]'))
case('things_items', 'things', lanes, steps, cap=160)
# arrows straight down onto the same parts, killed at 60
lanes = []
steps = []
for i, p in enumerate(['stone_pressure_plate', 'oak_pressure_plate', 'light_weighted_pressure_plate', 'heavy_weighted_pressure_plate',
                       'oak_button[face=floor,facing=north]', 'target']):
    z = i * 3
    lanes += [b(0, 0, z, p), b(1, 0, z, 'redstone_lamp')]
    steps.append(cmd(0, 'summon arrow $f(0.5,2.5,%d.5) {Motion:[0.0,-0.5,0.0],pickup:0b}' % z))
steps.append(cmd(60, 'kill @e[type=arrow]'))
case('things_arrows', 'things', lanes, steps, cap=160)
# a pig on plates killed at 20 (its body and its drops); no AI, silent
lanes = []
steps = []
for i, p in enumerate(['stone_pressure_plate', 'oak_pressure_plate', 'light_weighted_pressure_plate']):
    z = i * 3
    lanes += [b(0, 0, z, p), b(1, 0, z, 'redstone_lamp')]
    steps.append(cmd(0, 'summon pig $f(0.5,0.1,%d.5) {NoAI:1b,Silent:1b}' % z))
steps += [cmd(20, 'kill @e[type=pig]'), cmd(100, 'kill @e[type=item]')]
case('things_mob', 'things', lanes, steps, cap=200)
# a minecart on a detector rail (placed at 0, killed at 40), and on a powered detector rail line with a comparator
case('things_minecart', 'things', [b(0, 0, 0, 'detector_rail[shape=east_west]'), b(0, 0, 1, 'redstone_lamp'), b(1, 0, 0, 'comparator[facing=west]'),
                                   b(2, 0, 0, 'redstone_wire'), b(3, 0, 0, 'redstone_lamp')],
     [cmd(0, 'summon minecart $f(0.5,0.1,0.5)'), cmd(40, 'kill @e[type=minecart]'), cmd(41, 'kill @e[type=item]')], cap=120)
# lit TNT: primed by a lever, its fuse and the blocks its explosion breaks (stone, dirt, glass, obsidian, planks round it)
ring = []
for dx in range(-3, 4):
    for dz in range(-3, 4):
        if max(abs(dx), abs(dz)) in (2, 3) and not (dz == 0 and dx < 0):
            ring.append(b(dx + 4, 0, dz, ['stone', 'dirt', 'glass', 'oak_planks', 'obsidian'][(dx * 7 + dz * 3) % 5]))
case('things_tnt', 'things', [b(0, 0, 0, LEVER), b(1, 0, 0, 'redstone_wire'), b(4, 0, 0, 'tnt'), b(2, 0, 0, 'redstone_wire'), b(3, 0, 0, 'redstone_wire')] + ring,
     [use(0, 0, 0, 0), cmd(120, 'kill @e[type=item]')], cap=200)
# a lightning bolt summoned on a lightning rod at 0 and at 40 (a lamp and dust beside it)
case('things_lightning', 'things', [b(0, 0, 0, 'lightning_rod'), b(1, 0, 0, 'redstone_lamp'), b(0, 0, 1, 'redstone_wire'), b(0, 0, 2, 'redstone_lamp')],
     [cmd(0, 'summon lightning_bolt $f(0.5,1.0,0.5)'), cmd(40, 'summon lightning_bolt $f(0.5,1.0,0.5)'), cmd(80, 'kill @e[type=item]')], cap=160)

# =============================================================== vibrations: R38
# which changes a sculk sensor hears: lanes 20 apart; the sensor at x 3, the change at x 0; redstone changes are driven
# by a lever 12 blocks west through a line of dust (out of the sensor's range but for the dust near it)
lanes = []
steps = []
meta = []
VZ = 20
tests = ['place_step', 'break_step', 'setblock_cmd', 'player_places', 'lever_use', 'dust_only', 'lamp', 'piston', 'note_block', 'iron_door',
         'oak_trapdoor', 'dispenser', 'repeater', 'observer_watched']


def dust_line(z, upto=-1):
    return [b(-12, 0, z, LEVER)] + [b(x, 0, z, 'redstone_wire') for x in range(-11, upto + 1)]


setup = []
for i, t in enumerate(tests):
    z = i * VZ
    lanes.append(b(3, 0, z, 'sculk_sensor'))
    meta.append({'z': z, 'test': t})
    if t == 'place_step':
        steps.append(place(20, (0, 0, z), 'stone'))
    elif t == 'break_step':
        lanes.append(b(0, 0, z, 'stone')); steps.append(brk(20, 0, 0, z))
    elif t == 'setblock_cmd':
        steps.append(cmd(20, 'setblock $(0,0,%d) minecraft:stone' % z))
    elif t == 'player_places':
        lanes.append(b(0, 0, z, 'stone')); steps.append(use(20, 0, 0, z, face='up'))
        setup.append('item replace entity Pat weapon.mainhand with minecraft:stone 64')
    elif t == 'lever_use':
        lanes.append(b(0, 0, z, LEVER)); steps.append(use(20, 0, 0, z))
    elif t == 'dust_only':
        lanes += dust_line(z, 0); steps.append(use(20, -12, 0, z))
    elif t == 'lamp':
        lanes += dust_line(z) + [b(0, 0, z, 'redstone_lamp')]; steps.append(use(20, -12, 0, z))
    elif t == 'piston':
        lanes += dust_line(z) + [b(0, 0, z, 'piston[facing=up]'), b(0, 1, z, 'stone')]; steps += [use(20, -12, 0, z), use(60, -12, 0, z)]
    elif t == 'note_block':
        lanes += dust_line(z) + [b(0, 0, z, 'note_block')]; steps.append(use(20, -12, 0, z))
    elif t == 'iron_door':
        lanes += dust_line(z) + [b(0, 0, z, 'iron_door[half=lower,facing=east]'), b(0, 1, z, 'iron_door[half=upper,facing=east]')]; steps += [use(20, -12, 0, z), use(60, -12, 0, z)]
    elif t == 'oak_trapdoor':
        lanes += dust_line(z) + [b(0, 0, z, 'oak_trapdoor[facing=north,half=bottom]')]; steps += [use(20, -12, 0, z), use(60, -12, 0, z)]
    elif t == 'dispenser':
        lanes += dust_line(z) + [b(0, 0, z, 'dispenser[facing=up]')]; steps.append(use(20, -12, 0, z))
        setup.append('item replace block $(0,0,%d) container.0 with minecraft:stone 5' % z)
    elif t == 'repeater':
        lanes += dust_line(z, -2) + [b(-1, 0, z, 'repeater[facing=west]'), b(0, 0, z, 'redstone_lamp')]; steps.append(use(20, -12, 0, z))
    elif t == 'observer_watched':
        lanes += dust_line(z) + [b(0, 0, z, 'redstone_lamp'), b(0, 1, z, 'observer[facing=down]')]; steps.append(use(20, -12, 0, z))
case('vib_events', 'vibrations', lanes, steps, setup=setup, meta=meta, cap=160, quiet=60)
# distance: a stone broken at x 0, the sensor at x d (1 to 9), each lane 20 apart
lanes = []
steps = []
for i, d in enumerate(range(1, 10)):
    z = i * VZ
    lanes += [b(0, 0, z, 'stone'), b(d, 0, z, 'sculk_sensor')]
    steps.append(brk(20, 0, 0, z))
case('vib_distance', 'vibrations', lanes, steps, cap=140, quiet=60)
# wool between: none, one wool in the line, one wool beside the line, a wall of wool 3 by 3
lanes = []
steps = []
for i, w in enumerate([[], [(1, 0, 0)], [(1, 0, 1)], [(2, y, dz) for y in range(0, 3) for dz in (-1, 0, 1)], [(1, 0, 0), (2, 0, 0)]]):
    z = i * VZ
    lanes += [b(0, 0, z, 'stone'), b(4, 0, z, 'sculk_sensor')] + [b(x, y, z + dz, 'white_wool') for x, y, dz in w]
    steps.append(brk(20, 0, 0, z))
case('vib_wool', 'vibrations', lanes, steps, cap=140, quiet=60)
# cooldown: a stone broken every 4 ticks from 20 to 116 at distance 3 (placed again 2 ticks after each break, unheard)
lanes = [b(0, 0, 0, 'stone'), b(3, 0, 0, 'sculk_sensor'), b(3, 0, 1, 'redstone_wire'), b(3, 0, 2, 'redstone_lamp')]
steps = []
for t in range(20, 120, 4):
    steps += [brk(t, 0, 0, 0), place(t + 2, (0, 0, 0), 'stone')]
case('vib_cooldown', 'vibrations', lanes, steps, cap=220, quiet=60)
# the calibrated sensor: no input; input 12, 13, 15 from dust into its back (south) and its sides; a stone broken at 20
# and a stone placed by the player at 60 at distance 3
lanes = []
steps = []
setup = ['item replace entity Pat weapon.mainhand with minecraft:stone 64']
cal = [('none', None), ('south12', 's'), ('east12', 'e'), ('west12', 'w'), ('south13', 's'), ('south15', 's')]
meta = []
for i, (label, side) in enumerate(cal):
    z = i * VZ
    # the sensor at (3,0,z) faces north; the stone broken at 20 is 3 north of it, the stone the player builds on at 60 too
    lanes += [b(3, 0, z, 'calibrated_sculk_sensor[facing=north]'), b(3, 0, z - 3, 'stone'), b(5, 0, z - 3, 'stone')]
    meta.append({'z': z, 'input': label})
    if side:
        n = int(label[-2:])
        k = 16 - n  # dusts, so the last one beside the sensor has strength n
        if side == 's':
            lanes += [b(3, 0, z + 1 + k, LEVER)] + [b(3, 0, z + j, 'redstone_wire') for j in range(1, k + 1)]
            steps.append(use(0, 3, 0, z + 1 + k))
        elif side == 'e':
            lanes += [b(4 + k, 0, z, LEVER)] + [b(3 + j, 0, z, 'redstone_wire') for j in range(1, k + 1)]
            steps.append(use(0, 4 + k, 0, z))
        else:
            lanes += [b(2 - k, 0, z, LEVER)] + [b(3 - j, 0, z, 'redstone_wire') for j in range(1, k + 1)]
            steps.append(use(0, 2 - k, 0, z))
    steps += [brk(20, 3, 0, z - 3), use(60, 5, 0, z - 3, face='up')]
case('vib_calibrated', 'vibrations', lanes, steps, setup=setup, meta=meta, cap=160, quiet=60)

# =============================================================== timing: R33 torch burnout, R34 priorities
# R33: a torch on its block; the block made a redstone block for a ticks every p ticks (then stone again), 12 times
lanes = []
steps = []
meta = []
for i, (p, a) in enumerate([(4, 2), (6, 3), (7, 3), (8, 4), (9, 4), (10, 5), (12, 6), (16, 8)]):
    z = i * 3
    lanes += [b(0, 0, z, 'stone'), b(0, 1, z, 'redstone_torch'), b(1, 1, z, 'redstone_lamp')]
    for k in range(12):
        steps += [place(k * p, (0, 0, z), RB), place(k * p + a, (0, 0, z), 'stone')]
    meta.append({'z': z, 'period': p, 'on': a})
case('burnout_window', 'timing', lanes, steps, meta=meta, cap=400, quiet=200)
# R33 recovery: burnt out by 10 pulses of 4 ticks, then left; a stone placed beside the torch at +20, +60, +100, +150, +170
lanes = []
steps = []
for i, w in enumerate([None, 20, 60, 100, 150, 170]):
    z = i * 3
    lanes += [b(0, 0, z, 'stone'), b(0, 1, z, 'redstone_torch'), b(1, 1, z, 'redstone_lamp')]
    for k in range(10):
        steps += [place(k * 4, (0, 0, z), RB), place(k * 4 + 2, (0, 0, z), 'stone')]
    if w:
        steps.append(place(40 + w, (0, 1, z + 1), 'stone'))
case('burnout_recovery', 'timing', lanes, steps, cap=400, quiet=250)
# R34: priorities. Lane 0: repeater B (delay 2, scheduled at tick 1) and lock repeater L (delay 1, scheduled at tick 3)
# are due together at tick 5; L faces into B's side. Lane 1: the same with a comparator as L. Lane 2: B faces into another
# repeater's side too. Lane 3: B is a comparator.
lanes = []
steps = []
for i, (lock, bpart, bside) in enumerate([('repeater[facing=south,delay=1]', 'repeater[facing=west,delay=2]', None),
                                          ('comparator[facing=south]', 'repeater[facing=west,delay=2]', None),
                                          ('repeater[facing=south,delay=1]', 'repeater[facing=west,delay=2]', 'repeater[facing=south,delay=1]'),
                                          ('repeater[facing=south,delay=1]', 'comparator[facing=west]', None)]):
    z = i * 6
    lanes += [b(0, 0, z, LEVER), b(1, 0, z, 'repeater[facing=west,delay=1]'), b(2, 0, z, bpart), b(3, 0, z, 'redstone_lamp'),
              b(0, 0, z + 1, 'redstone_wire'), b(0, 0, z + 2, 'redstone_wire'), b(1, 0, z + 2, 'repeater[facing=west,delay=2]'),
              b(2, 0, z + 2, 'redstone_wire'), b(2, 0, z + 1, lock)]
    if bside:
        lanes += [b(3, 0, z, bside.replace('south', 'north')), b(4, 0, z, 'redstone_lamp')]
    steps += [use(0, 0, 0, z), use(40, 0, 0, z)]
case('priority_race', 'timing', lanes, steps, cap=120)

# =============================================================== commands: R39 a part set by a command
# A wall lever on a stone; behind the stone a lamp; a torch on the stone; dust beside the lever. The lever is set
# powered by `setblock` (lane 0), by `fill` (1), used by the player (2, the baseline), set unpowered by `setblock` after
# being used (3); a redstone block set by `setblock` beside a lamp (4); a powered repeater set into a stone (5). A stone placed beside the lamp
# at 20 (a neighbour update).
lanes = []
steps = []
for i in range(4):
    z = i * 4
    lanes += [b(1, 0, z, 'stone'), b(2, 0, z, 'redstone_lamp'), b(1, 1, z, 'redstone_torch'), b(0, 0, z + 1, 'redstone_wire'),
              b(1, 0, z + 1, 'redstone_lamp')]
LW = 'minecraft:lever[face=wall,facing=west,powered=%s]'
steps += [cmd(0, 'setblock $(0,0,0) ' + LW % 'true'), cmd(0, 'fill $(0,0,4) $(0,0,4) ' + LW % 'true')]
lanes += [b(0, 0, 8, 'lever[face=wall,facing=west]'), b(0, 0, 12, 'lever[face=wall,facing=west]')]
steps += [use(0, 0, 0, 8, face='west'), use(0, 0, 0, 12, face='west'), cmd(10, 'setblock $(0,0,12) ' + LW % 'false')]
lanes += [b(1, 0, 16, 'redstone_lamp'), b(1, 0, 20, 'stone'), b(2, 0, 20, 'redstone_lamp'), b(1, 1, 20, 'redstone_torch')]
steps += [cmd(0, 'setblock $(0,0,16) minecraft:redstone_block'), cmd(0, 'setblock $(0,0,20) minecraft:repeater[facing=west,powered=true]')]
for z in (0, 4, 8, 12, 16, 20):
    steps.append(place(20, (2, 0, z - 1), 'stone'))
    steps.append(place(30, (1, 2, z), 'stone'))
case('command_lever', 'commands', lanes, steps, cap=100, variants=[[0, 0], [1, 0]])  # `setblock` states are not turned with a run

# =============================================================== contraptions: R32, the showroom's way (smooth stone floor)
def floor(x0, x1, z0, z1, extra=()):
    keep = {(x, z) for x, z in extra}
    return [b(x, -1, z, 'smooth_stone') for x in range(x0, x1 + 1) for z in range(z0, z1 + 1) if (x, z) not in keep]


# Flying machines (moving east): sticky piston A (or a piston) on top of slime B's row, slime A in front of A; sticky
# piston B facing back under slime A; observers outputting into each slime; a note block the back observer watches
# starts it; an obsidian wall stops it. Designs a to d: they fly west (the way piston B pushes) once the note block is
# used; the observers' firing at the build moves them one block east first, then they rest (RL13).
def flying(z, pa='sticky_piston', pb='sticky_piston', sa='slime_block', sb='slime_block', obs='top'):
    blocks = [b(0, 2, z, pa + '[facing=east]'), b(1, 2, z, sa), b(0, 1, z, sb), b(1, 1, z, pb + '[facing=west]')]
    if obs == 'top':
        blocks += [b(1, 3, z, 'observer[facing=up]'), b(-1, 1, z, 'observer[facing=west]'), b(-2, 1, z, 'note_block')]
        start = (-2, 1, z)
    else:
        blocks += [b(1, 2, z + 1, 'observer[facing=south]'), b(0, 1, z + 1, 'observer[facing=south]'), b(0, 1, z + 2, 'note_block')]
        start = (0, 1, z + 2)
    blocks += [b(-12, y, z + dz, 'obsidian') for y in range(1, 4) for dz in (-1, 0, 1)]
    return blocks, start


for name, kw in [('a', {}), ('b', {'pa': 'piston'}), ('c', {'sa': 'honey_block', 'sb': 'honey_block'}), ('d', {'obs': 'side'})]:
    blocks, start = flying(0, **kw)
    case('contraption_flying_machine_' + name, 'contraptions', floor(-14, 4, -2, 4) + blocks, [use(0, *start)], lo=[-14, -1, -2], hi=[4, 5, 4], cap=240, quiet=40)


def flying_mid(z, pa='sticky_piston'):
    # the state after piston A's push: A out with its head, slime A and piston B one block on
    t = 'sticky' if pa == 'sticky_piston' else 'normal'
    return [b(0, 2, z, pa + '[facing=east,extended=true]'), b(1, 2, z, 'piston_head[facing=east,type=%s]' % t), b(2, 2, z, 'slime_block'),
            b(0, 1, z, 'slime_block'), b(2, 1, z, 'sticky_piston[facing=west]'), b(2, 3, z, 'observer[facing=up]'), b(-1, 1, z, 'observer[facing=west]')] + \
        [b(12, y, z + dz, 'obsidian') for y in range(1, 4) for dz in (-1, 0, 1)]


for name, pa in [('e', 'sticky_piston'), ('f', 'piston')]:
    case('contraption_flying_machine_' + name, 'contraptions', floor(-4, 14, -2, 4) + flying_mid(0, pa), [], lo=[-4, -1, -2], hi=[14, 5, 4], settle=0, cap=200, quiet=40)

# Slime door: a sticky piston pushes two stacked slime blocks carrying two planks into a doorway in a stone brick frame;
# obsidian set into the floor under the slime's two places (slime sticks to the floor otherwise)
door = [b(0, 0, 0, LEVER), b(1, 0, 0, 'sticky_piston[facing=east]'), b(2, 0, 0, 'slime_block'), b(2, 1, 0, 'slime_block'),
        b(3, 0, 0, 'oak_planks'), b(3, 1, 0, 'oak_planks')] + \
       [b(4, y, dz, 'stone_bricks') for y in range(0, 3) for dz in (-1, 1)] + [b(4, 2, 0, 'stone_bricks')] + \
       [b(2, -1, 0, 'obsidian'), b(3, -1, 0, 'obsidian')]
case('contraption_slime_door', 'contraptions', floor(-2, 6, -3, 3, extra=[(2, 0), (3, 0)]) + door, [use(0, 0, 0, 0), use(30, 0, 0, 0), use(60, 0, 0, 0)],
     lo=[-2, -1, -3], hi=[6, 4, 3], cap=160)
# Twelve and no more: one lever between two pistons, 12 blocks in front of one and 13 in front of the other
twelve = [b(0, 0, 0, 'piston[facing=east]'), b(0, 0, 2, 'piston[facing=east]'), b(0, 0, 1, LEVER)] + \
         [b(1 + k, 0, 0, 'yellow_concrete' if k % 2 else 'orange_concrete') for k in range(12)] + \
         [b(1 + k, 0, 2, 'light_blue_concrete' if k % 2 else 'blue_concrete') for k in range(13)]
case('contraption_twelve_and_no_more', 'contraptions', floor(-2, 16, -1, 3) + twelve, [use(0, 0, 0, 1), use(30, 0, 0, 1)], lo=[-2, -1, -1], hi=[16, 2, 3], cap=120)
# Powered from above: a lever beside the space above the piston (on a stone pillar) powers it only once the note block
# beside it changes
above = [b(-1, 0, 0, 'stone'), b(-1, 1, 0, 'stone'), b(0, 1, 0, 'lever[face=wall,facing=east]'), b(1, 0, 0, 'piston[facing=east]'), b(2, 0, 0, 'gold_block'),
         b(1, 0, 1, 'note_block')]
case('contraption_powered_from_above', 'contraptions', floor(-3, 5, -2, 3) + above,
     [use(0, 0, 1, 0, face='east'), use(20, 1, 0, 1), use(40, 0, 1, 0, face='east'), use(60, 1, 0, 1)], lo=[-3, -1, -2], hi=[5, 3, 3], cap=160)


def main():
    out = sys.argv[1]
    want = set(sys.argv[2:])
    cs = [c for c in CASES if not want or c['subject'] in want or c['name'] in want]
    json.dump({'cases': cs}, open(out, 'w'), indent=1)
    print(len(cs), 'cases,', sum(len(c.get('variants', [0] * 8)) for c in cs), 'runs')


if __name__ == '__main__':
    main()
