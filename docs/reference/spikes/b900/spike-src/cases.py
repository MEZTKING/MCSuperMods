# B900 spike: the cases (builds of vanilla block names, steps at fixed ticks, a box) for the tracer mod.
# Coordinates are relative to the build's origin (x east, y up, z south); y 0 stands on the grass floor (y -1).
# Facing rules observed in the facing smoke case: a repeater's and a comparator's `facing` is the side its input comes
# from (facing=west sends east); an observer's `facing` is the side it watches (it outputs the other way); a piston's,
# dropper's, dispenser's and hopper's `facing` is where it pushes or puts out.
# Usage: python3 cases.py <out.json> [group ...]
import json, sys

M = 'minecraft:'
CASES = []


def b(*parts):
    return [list(parts[:3]), parts[3] if ':' in parts[3].split('[')[0] else M + parts[3]]


def case(name, group, build, steps, lo=None, hi=None, **kw):
    xs = [p[0][0] for p in build] or [0]
    ys = [p[0][1] for p in build] or [0]
    zs = [p[0][2] for p in build] or [0]
    c = {'name': name, 'group': group, 'build': build, 'steps': steps,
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


def probe(at, *pos):
    return {'at': at, 'do': 'probe', 'at_pos': [list(p) for p in pos]}


LEVER = 'lever[face=floor,facing=north]'

# ---------------------------------------------------------------- R1 tick phases
build = [b(0, 0, 0, LEVER), b(1, 0, 0, 'redstone_wire'), b(2, 0, 0, 'repeater[facing=west,delay=1]'), b(3, 0, 0, 'redstone_wire'),
         b(4, 0, 0, 'piston[facing=east]'), b(5, 0, 0, 'stone'), b(3, 0, 1, 'note_block'),
         b(2, 1, 3, 'chest'), b(2, 0, 3, 'hopper[facing=east]'), b(3, 0, 3, 'chest'), b(1, 0, 3, 'comparator[facing=east]'),
         b(0, 0, 5, 'stone_button[face=floor,facing=north]'), b(1, 0, 5, 'redstone_wire'), b(2, 0, 5, 'command_block[facing=east]'),
         b(3, 0, 5, 'chain_command_block[facing=east]'), b(0, 0, 7, 'redstone_torch'), b(1, 0, 7, 'observer[facing=west]')]
case('phases', 'R1', build, [use(0, 0, 0, 0), use(0, 0, 0, 5), cmd(0, 'summon item $(2,3,3) {Item:{id:"minecraft:stone",count:1}}'),
                             place(2, (0, 0, 7), 'redstone_torch[lit=false]'), use(30, 0, 0, 0)],
     setup=['item replace block $(2,1,3) container.0 with minecraft:stone 3', 'data merge block $(2,0,5) {Command:"say impulse"}',
            'data merge block $(3,0,5) {Command:"say chain",auto:1b}'], phases=True, variants=[[0, 0]], quiet=20)

# ---------------------------------------------------------------- R2 dust
case('dust_line16', 'R2', [b(0, 0, 0, LEVER)] + [b(x, 0, 0, 'redstone_wire') for x in range(1, 17)] + [b(17, 0, 0, 'redstone_lamp'), b(16, 0, 1, 'redstone_lamp'), b(15, 0, 1, 'redstone_lamp')],
     [use(0, 0, 0, 0), use(20, 0, 0, 0)])
# what a dust line powers: the block it points into, the block under it, the sides; strong or weak (probes: [any, strong])
case('dust_powers', 'R2', [b(x, 0, z, 'stone') for x in range(0, 5) for z in range(-1, 2)] +
     [b(0, 1, 0, LEVER), b(1, 1, 0, 'redstone_wire'), b(2, 1, 0, 'redstone_wire'), b(3, 1, 0, 'stone'), b(4, 1, 0, 'redstone_lamp'),
      b(2, 1, 1, 'stone'), b(2, 1, -1, 'stone'), b(3, 1, 1, 'redstone_wire'), b(2, 0, 2, 'redstone_lamp'), b(5, 0, 0, 'redstone_lamp')],
     [use(0, 0, 1, 0), probe(2, (3, 1, 0), (2, 0, 0), (2, 1, 1), (2, 1, -1), (1, 0, 0), (2, 0, 1), (4, 0, 0), (3, 0, 0)), use(10, 0, 1, 0)])
# a single dust on a redstone block: a cross; used, a dot; the four sides probed each time
case('dust_cross_dot', 'R2', [b(0, -1, 0, 'redstone_block'), b(0, 0, 0, 'redstone_wire'), b(1, 0, 0, 'stone'), b(-1, 0, 0, 'stone'),
                             b(0, 0, 1, 'stone'), b(0, 0, -1, 'stone'), b(2, 0, 0, 'redstone_lamp'), b(0, 0, 2, 'redstone_lamp')],
     [probe(1, (1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1)), use(5, 0, 0, 0), probe(7, (1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1)),
      use(15, 0, 0, 0), probe(17, (1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1))])
# up a step, with something over the lower dust (none, stone, glass, glowstone, a top and a bottom slab, an upside-down slab under)
lines = []
for i, over in enumerate([None, 'stone', 'glass', 'glowstone', 'smooth_stone_slab[type=top]', 'smooth_stone_slab[type=bottom]', 'oak_leaves[persistent=true]']):
    z = i * 2
    lines += [b(0, 0, z, LEVER), b(1, 0, z, 'redstone_wire'), b(2, 0, z, 'stone'), b(2, 1, z, 'redstone_wire'), b(3, 0, z, 'stone'), b(3, 1, z, 'redstone_wire'),
              b(4, 1, z, 'redstone_lamp')]
    if over:
        lines.append(b(1, 1, z, over))
case('dust_up_step', 'R2', lines, [use(0, 0, 0, z) for z in range(0, 14, 2)] + [use(20, 0, 0, z) for z in range(0, 14, 2)])
# down a step: the upper dust stands on stone, glass, glowstone, an upside-down slab, a top-half stair, hopper; the lower beside it
lines = []
for i, under in enumerate(['stone', 'glass', 'glowstone', 'smooth_stone_slab[type=top]', 'stone_stairs[half=top,facing=east]', 'hopper', 'observer[facing=up]']):
    z = i * 2
    lines += [b(0, 0, z, 'stone'), b(0, 1, z, LEVER), b(1, 0, z, under), b(1, 1, z, 'redstone_wire'), b(2, 0, z, 'redstone_wire'),
              b(3, 0, z, 'redstone_wire'), b(4, 0, z, 'redstone_lamp')]
case('dust_down_step', 'R2', lines, [use(0, 0, 1, z) for z in range(0, 14, 2)] + [use(20, 0, 1, z) for z in range(0, 14, 2)])
# up a step onto glass and similar (the upper dust on a transparent block, fed from below)
lines = []
for i, under in enumerate(['stone', 'glass', 'glowstone', 'smooth_stone_slab[type=top]', 'smooth_stone_slab[type=bottom]']):
    z = i * 2
    lines += [b(0, 0, z, LEVER), b(1, 0, z, 'redstone_wire'), b(2, 0, z, under), b(2, 1, z, 'redstone_wire'), b(3, 1, z, 'stone'), b(3, 2, z, 'redstone_wire'),
              b(4, 2, z, 'redstone_lamp')]
case('dust_up_transparent', 'R2', lines, [use(0, 0, 0, z) for z in range(0, 10, 2)])
# which blocks carry a signal: lever on one side of a block, dust on the other (strong power through a solid block only)
lines = []
for i, mid in enumerate(['stone', 'glass', 'glowstone', 'smooth_stone_slab[type=bottom]', 'oak_leaves[persistent=true]', 'redstone_lamp', 'slime_block', 'honey_block', 'oak_planks', 'ice', 'sea_lantern', 'piston[facing=up]']):
    z = i * 3
    lines += [b(0, 0, z, 'lever[face=wall,facing=west]'), b(1, 0, z, mid), b(2, 0, z, 'redstone_wire'), b(3, 0, z, 'redstone_wire'), b(1, 1, z, 'redstone_wire'),
              b(1, 0, z + 1, 'redstone_lamp')]
    # the lever is placed with face=wall facing west: it hangs on the east block (x 1)
case('conductors_lever', 'R2', lines, [use(0, 0, 0, z, face='west') for z in range(0, 36, 3)] +
     [probe(1, *[(1, 0, z) for z in range(0, 36, 3)])])
# weak power through a block from dust: dust points into a block; dust on the far side, lamp on a side
lines = []
for i, mid in enumerate(['stone', 'glass', 'glowstone', 'oak_planks']):
    z = i * 3
    lines += [b(0, 0, z, LEVER), b(1, 0, z, 'redstone_wire'), b(2, 0, z, mid), b(3, 0, z, 'redstone_wire'), b(2, 0, z + 1, 'redstone_lamp')]
case('dust_through_block', 'R2', lines, [use(0, 0, 0, z) for z in range(0, 12, 3)] + [probe(1, *[(2, 0, z) for z in range(0, 12, 3)])])

# ---------------------------------------------------------------- R3 update order
# two pistons on one dust line, a dust loop, a BUD (a piston under a powered block place), a ring of dust
case('order_two_pistons', 'R3', [b(0, 0, 0, 'stone'), b(1, 0, 0, 'stone'), b(3, 0, 0, 'stone'), b(5, 0, 0, 'stone'), b(0, 1, 0, LEVER)] +
     [b(x, 1, 0, 'redstone_wire') for x in range(1, 6)] +
     [b(2, 0, 0, 'sticky_piston[facing=south]'), b(2, 0, 1, 'stone'), b(4, 0, 0, 'sticky_piston[facing=north]'), b(4, 0, -1, 'stone'),
      b(6, 1, 0, 'sticky_piston[facing=east]'), b(7, 1, 0, 'stone')],
     [use(0, 0, 1, 0), use(1, 0, 1, 0), use(10, 0, 1, 0), use(12, 0, 1, 0), use(40, 0, 1, 0)])
case('order_dust_loop', 'R3', [b(0, 0, 0, LEVER)] + [b(x, 0, z, 'redstone_wire') for x, z in
                                                       [(1, 0), (2, 0), (3, 0), (3, 1), (3, 2), (2, 2), (1, 2), (1, 1)]] + [b(2, 0, 1, 'redstone_lamp'), b(4, 0, 1, 'redstone_lamp')],
     [use(0, 0, 0, 0), use(10, 0, 0, 0)])
case('order_bud', 'R3', [b(0, 0, 0, 'sticky_piston[facing=up]'), b(0, 1, 0, 'stone'), b(2, 0, 0, 'stone')],
     [place(0, (1, 1, 0), 'redstone_block'), place(10, (1, 0, 1), 'stone'), place(20, (-1, 0, 0), 'stone'), brk(30, 1, 1, 0), place(40, (0, 0, -1), 'stone')])
case('order_wire_fan', 'R3', [b(0, 0, 0, LEVER)] + [b(1, 0, z, 'redstone_wire') for z in range(-3, 4)] +
     [b(2, 0, z, 'redstone_wire') for z in range(-3, 4)] + [b(3, 0, z, 'piston[facing=east]') for z in (-3, 0, 3)] +
     [b(4, 0, z, 'stone') for z in (-3, 0, 3)] + [b(3, 0, z, 'redstone_lamp') for z in (-2, -1, 1, 2)],
     [use(0, 0, 0, 0), use(10, 0, 0, 0)])

# ---------------------------------------------------------------- R4 torches
case('torch_basic', 'R4', [b(1, 0, 0, 'stone'), b(0, 0, 0, 'lever[face=wall,facing=west]'), b(2, 0, 0, 'redstone_wall_torch[facing=east]'),
                          b(3, 0, 0, 'redstone_lamp'), b(2, 1, 0, 'stone'), b(2, 2, 0, 'redstone_wire'), b(1, 1, 0, 'redstone_torch'), b(1, 2, 0, 'stone'),
                          b(2, 1, 1, 'redstone_lamp')],
     [probe(1, (2, 1, 0), (1, 2, 0), (1, 0, 0)), use(5, 0, 0, 0), probe(8, (2, 1, 0), (1, 2, 0), (1, 0, 0)), use(20, 0, 0, 0)])
case('torch_burnout', 'R4', [b(0, 0, 0, 'stone'), b(0, 1, 0, 'stone'), b(1, 1, 0, 'redstone_wall_torch[facing=east]'), b(1, 2, 0, 'stone'),
                            b(1, 3, 0, 'redstone_wire'), b(0, 2, 0, 'redstone_wire'), b(2, 1, 0, 'redstone_lamp')],
     [brk(150, 0, 2, 0), place(250, (0, 3, 1), 'stone'), place(320, (2, 0, 1), 'stone')], settle=0, cap=460, quiet=60)

# ---------------------------------------------------------------- R5 repeaters
lines = []
for d in range(1, 5):
    z = (d - 1) * 2
    lines += [b(0, 0, z, LEVER), b(1, 0, z, 'redstone_wire'), b(2, 0, z, f'repeater[facing=west,delay={d}]'), b(3, 0, z, 'redstone_lamp')]
case('repeater_delays', 'R5', lines, [use(0, 0, 0, z) for z in range(0, 8, 2)] + [use(20, 0, 0, z) for z in range(0, 8, 2)])
# short pulses into each delay: a 1-tick pulse (a redstone block placed then broken) and an observer's pulse
lines = []
for d in range(1, 5):
    z = (d - 1) * 2
    lines += [b(1, 0, z, 'redstone_wire'), b(2, 0, z, f'repeater[facing=west,delay={d}]'), b(3, 0, z, 'redstone_lamp')]
steps = []
for d in range(1, 5):
    z = (d - 1) * 2
    steps += [place(0, (0, 0, z), 'redstone_block'), brk(1, 0, 0, z), place(30, (0, 0, z), 'redstone_block'), brk(32, 0, 0, z),
              place(60, (0, 0, z), 'redstone_block'), brk(63, 0, 0, z)]
case('repeater_short_pulse', 'R5', lines, steps)
# locking: a repeater with a repeater (z 0) or a comparator (z 4) pointing into its side
case('repeater_lock', 'R5', [b(0, 0, 0, LEVER), b(1, 0, 0, 'redstone_wire'), b(2, 0, 0, 'repeater[facing=west,delay=1]'), b(3, 0, 0, 'redstone_lamp'),
                             b(2, 0, 2, LEVER), b(2, 0, 1, 'repeater[facing=south,delay=1]'),
                             b(0, 0, 4, LEVER), b(1, 0, 4, 'redstone_wire'), b(2, 0, 4, 'repeater[facing=west,delay=1]'), b(3, 0, 4, 'redstone_lamp'),
                             b(2, 0, 6, LEVER), b(2, 0, 5, 'comparator[facing=south]')],
     [use(0, 2, 0, 2), use(0, 2, 0, 6), use(10, 0, 0, 0), use(10, 0, 0, 4), use(30, 2, 0, 2), use(30, 2, 0, 6), use(50, 0, 0, 0), use(50, 0, 0, 4),
      use(52, 2, 0, 2), use(52, 2, 0, 6), use(53, 0, 0, 0), use(53, 0, 0, 4)])
# what a repeater powers: the block in front strongly (dust beside that block lights), nothing at the sides
case('repeater_powers', 'R5', [b(0, 0, 0, LEVER), b(1, 0, 0, 'repeater[facing=west]'), b(2, 0, 0, 'stone'), b(2, 0, 1, 'redstone_wire'), b(3, 0, 0, 'redstone_wire'),
                               b(1, 0, 1, 'redstone_lamp'), b(1, 0, -1, 'redstone_lamp'), b(2, 1, 0, 'redstone_wire')],
     [use(0, 0, 0, 0), probe(3, (2, 0, 0), (1, 0, 1), (1, 0, -1)), use(10, 0, 0, 0)])

# ---------------------------------------------------------------- R6 comparators
# compare and subtract: rear from a chest of a known fill, side from a dust line of a known strength
lines = []
setup = []
steps = []
z = 0
for mode in ('compare', 'subtract'):
    for rear_items, side_len in [(27 * 64 // 2, 8), (27 * 64 // 2, 4), (27 * 64, 3), (64, 0), (27 * 64 * 12 // 14, 6)]:
        lines += [b(0, 0, z, 'chest'), b(1, 0, z, f'comparator[facing=west,mode={mode}]')]
        # side dust: a lever and side_len dust coming in from the north side (z-1 ... ) is too close; feed from the south
        if side_len:
            lines += [b(1, 0, z + 1, 'redstone_wire')] + [b(1 + k, 0, z + 1, 'redstone_wire') for k in range(1, side_len)] + [b(1 + side_len, 0, z + 1, LEVER)]
            steps.append(use(0, 1 + side_len, 0, z + 1))
        n = rear_items
        slot = 0
        while n > 0:
            setup.append(f'item replace block $(0,0,{z}) container.{slot} with minecraft:stone {min(64, n)}')
            n -= 64
            slot += 1
        z += 3
case('comparator_modes', 'R6', lines, steps, setup=setup, quiet=30)
# container fill: each container with stacks of 64 (stone), 16 (ender pearls) and 1 (a sword)
lines = []
setup = []
z = 0
fills = {'chest': 27, 'barrel': 27, 'hopper[facing=down]': 5, 'dropper[facing=up]': 9, 'dispenser[facing=up]': 9, 'shulker_box': 27, 'trapped_chest': 27}
meta = []
for cont, slots in fills.items():
    for item, mx, counts in [('stone', 64, [1, 2, 32, 64, 65, 64 * slots // 2, 64 * slots - 1, 64 * slots]), ('ender_pearl', 16, [1, 16, 16 * slots]),
                             ('iron_sword', 1, [1, slots // 2, slots])]:
        for n in counts:
            lines += [b(0, 0, z, cont), b(1, 0, z, 'comparator[facing=west]')]
            k = n
            slot = 0
            while k > 0:
                setup.append(f'item replace block $(0,0,{z}) container.{slot} with minecraft:{item} {min(mx, k)}')
                k -= mx
                slot += 1
            meta.append({'z': z, 'container': cont.split('[')[0], 'slots': slots, 'item': item, 'max': mx, 'count': n})
            z += 2
case('comparator_fill', 'R6', lines, [], setup=setup, meta=meta, quiet=20, variants=[[0, 0], [1, 1]])
# reading through a full block, and every other block a comparator reads
lines = [b(0, 0, 0, 'chest'), b(1, 0, 0, 'stone'), b(2, 0, 0, 'comparator[facing=west]'),
         b(0, 0, 2, 'chest'), b(1, 0, 2, 'glass'), b(2, 0, 2, 'comparator[facing=west]')]
setup = ['item replace block $(0,0,0) container.0 with minecraft:stone 64', 'item replace block $(0,0,2) container.0 with minecraft:stone 64']
others = [('cake[bites=0]', None), ('cake[bites=3]', None), ('cake[bites=6]', None), ('composter[level=0]', None), ('composter[level=4]', None),
          ('composter[level=8]', None), ('water_cauldron[level=1]', None), ('water_cauldron[level=3]', None), ('lava_cauldron', None),
          ('powder_snow_cauldron[level=2]', None), ('cauldron', None),
          ('end_portal_frame[eye=true]', None), ('end_portal_frame[eye=false]', None), ('beehive[honey_level=0]', None), ('beehive[honey_level=3]', None),
          ('beehive[honey_level=5]', None), ('respawn_anchor[charges=1]', None), ('respawn_anchor[charges=4]', None), ('copper_bulb[lit=true]', None),
          ('copper_bulb[lit=false]', None), ('jukebox', 'item replace block $(0,0,{z}) container.0 with minecraft:music_disc_cat'),
          ('jukebox', 'item replace block $(0,0,{z}) container.0 with minecraft:music_disc_13'),
          ('lectern[has_book=true]', 'data merge block $(0,0,{z}) {Book:{id:"minecraft:writable_book",count:1,components:{"minecraft:writable_book_content":{pages:["a","b","c","d"]}}},Page:1}'),
          ('chiseled_bookshelf', 'item replace block $(0,0,{z}) container.2 with minecraft:book'),
          ('chiseled_bookshelf', 'item replace block $(0,0,{z}) container.5 with minecraft:book'),
          ('crafter[orientation=up_north]', 'item replace block $(0,0,{z}) container.0 with minecraft:stone 1'),
          ('crafter[orientation=up_north]', 'item replace block $(0,0,{z}) container.4 with minecraft:stone 1'),
          ('decorated_pot', 'item replace block $(0,0,{z}) container.0 with minecraft:stone 32'),
          ('decorated_pot', 'item replace block $(0,0,{z}) container.0 with minecraft:stone 64'),
          ('command_block', 'data merge block $(0,0,{z}) {SuccessCount:5}'), ('sculk_sensor', None), ('calibrated_sculk_sensor[facing=north]', None),
          ('chest', None), ('furnace', 'item replace block $(0,0,{z}) container.0 with minecraft:iron_ore 32'),
          ('brewing_stand', 'item replace block $(0,0,{z}) container.0 with minecraft:potion 1'), ('ender_chest', None),
          ('creaking_heart[axis=y]', None)]
meta = []
z = 4
for blk, s in others:
    lines += [b(0, 0, z, blk), b(1, 0, z, 'comparator[facing=west]')]
    if s:
        setup.append(s.replace('{z}', str(z)))
    meta.append({'z': z, 'block': blk, 'setup': s})
    z += 2
case('comparator_reads', 'R6', lines, [use(5, 0, 0, z) for z in []], setup=setup, meta=meta, quiet=20, variants=[[0, 0], [1, 1]])
# an item frame (an entity hanging on the block behind the comparator's input)
case('comparator_item_frame', 'R6', [b(-1, 0, 0, 'stone'), b(1, 0, 0, 'comparator[facing=west]'), b(-1, 0, 2, 'stone'), b(2, 0, 2, 'comparator[facing=west]'), b(1, 0, 2, 'stone')],
     [cmd(0, 'summon item_frame $(0,0,0) {Facing:5b,block_pos:[I;$c(0,0,0)],Item:{id:"minecraft:stone",count:1},ItemRotation:3b}'),
      cmd(0, 'summon item_frame $(0,0,2) {Facing:5b,block_pos:[I;$c(0,0,2)],Item:{id:"minecraft:stone",count:1},ItemRotation:5b}')], variants=[[0, 0], [1, 0]], quiet=20)

# ---------------------------------------------------------------- R7 observers
case('observer_sees', 'R7', [b(0, 0, 0, 'note_block'), b(1, 0, 0, 'observer[facing=west]'), b(2, 0, 0, 'stone'), b(3, 0, 0, 'redstone_wire'), b(2, 0, 1, 'redstone_lamp'),
                             b(1, 0, 2, 'observer[facing=west]'), b(2, 0, 2, 'redstone_lamp'),
                             b(0, 0, 4, 'redstone_wire'), b(-1, 0, 4, LEVER), b(1, 0, 4, 'observer[facing=west]'), b(2, 0, 4, 'redstone_lamp'),
                             b(0, 0, 6, 'redstone_lamp'), b(-1, 0, 6, LEVER), b(1, 0, 6, 'observer[facing=west]'), b(2, 0, 6, 'redstone_lamp')],
     [use(0, 0, 0, 0), probe(1, (2, 0, 0)), place(20, (0, 0, 2), 'stone'), brk(40, 0, 0, 2), use(60, -1, 0, 4), use(80, -1, 0, 4), use(100, -1, 0, 6), use(120, -1, 0, 6)])
case('observer_pair', 'R7', [b(0, 0, 0, 'observer[facing=east]'), b(1, 0, 0, 'observer[facing=west]'), b(2, 0, 0, 'redstone_lamp'), b(-1, 0, 0, 'redstone_lamp')],
     [], settle=0, cap=60, quiet=60)

# ---------------------------------------------------------------- R8 pistons
case('piston_basic', 'R8', [b(0, 0, 0, LEVER), b(1, 0, 0, 'piston[facing=east]'), b(2, 0, 0, 'stone'),
                            b(0, 0, 2, LEVER), b(1, 0, 2, 'sticky_piston[facing=east]'), b(2, 0, 2, 'stone')],
     [use(0, 0, 0, 0), use(0, 0, 0, 2), use(10, 0, 0, 0), use(10, 0, 0, 2)])
lines = []
for i, n in enumerate([12, 13]):
    z = i * 2
    lines += [b(0, 0, z, LEVER), b(1, 0, z, 'piston[facing=east]')] + [b(2 + k, 0, z, 'stone') for k in range(n)]
case('piston_limit', 'R8', lines, [use(0, 0, 0, 0), use(0, 0, 0, 2), use(10, 0, 0, 0), use(10, 0, 0, 2)])
movers = ['obsidian', 'crying_obsidian', 'bedrock', 'chest', 'furnace', 'hopper', 'barrel', 'jukebox', 'beacon', 'enchanting_table', 'ender_chest',
          'respawn_anchor', 'note_block', 'observer[facing=up]', 'white_glazed_terracotta', 'cobweb', 'pumpkin', 'carved_pumpkin[facing=north]',
          'melon', 'dandelion', 'redstone_wire', 'redstone_torch', 'lever[face=floor,facing=north]', 'oak_door[half=lower,facing=north]', 
          'dragon_egg', 'moss_carpet', 'end_rod[facing=up]', 'lantern', 'redstone_block', 'piston[facing=up]',
          'slime_block', 'honey_block', 'oak_sign', 'bell[attachment=floor,facing=north]', 'reinforced_deepslate', 'scaffolding', 'decorated_pot',
          'bamboo', 'sugar_cane', 'cactus', 'redstone_lamp', 'target', 'sculk_sensor', 'crafter[orientation=up_north]', 'copper_bulb', 'heavy_core',
          'stone_pressure_plate', 'tripwire_hook[facing=north]', 'composter', 'lectern', 'grindstone[face=floor,facing=north]', 'anvil[facing=north]',
          'trapped_chest', 'shulker_box', 'chiseled_bookshelf', 'spawner', 'command_block', 'structure_block', 'jigsaw', 'sand', 'vault', 'trial_spawner']
lines = []
meta = []
for i, m in enumerate(movers):
    z = i * 2
    lines += [b(0, 0, z, LEVER), b(1, 0, z, 'sticky_piston[facing=east]'), b(2, 0, z, m)]
    if m in ('dandelion', 'bamboo', 'sugar_cane'):
        lines.append(b(2, -1, z, 'grass_block'))
    if m == 'sugar_cane':
        lines += [b(2, -1, z, 'sand'), b(2, -1, z + 1, 'water')]
    if m.startswith('oak_door'):
        lines.append(b(2, 1, z, 'oak_door[half=upper,facing=north]'))
    if m == 'cactus':
        lines.append(b(2, -1, z, 'sand'))
    meta.append({'z': z, 'block': m})
case('piston_movers', 'R8', lines, [use(0, 0, 0, z) for z in range(0, 2 * len(movers), 2)] + [use(10, 0, 0, z) for z in range(0, 2 * len(movers), 2)],
     meta=meta, variants=[[0, 0], [1, 1]])
# a sticky piston on short pulses: 0-tick (placed and broken in one tick), 1-tick, 2-tick (an observer), 3-tick
lines = []
steps = []
for i, w in enumerate([0, 1, 2, 3]):
    z = i * 2
    lines += [b(1, 0, z, 'sticky_piston[facing=east]'), b(2, 0, z, 'stone')]
    steps += [place(0, (0, 0, z), 'redstone_block'), brk(w, 0, 0, z)]
case('piston_short_pulse', 'R8', lines, steps)
# quasi-connectivity: a redstone block placed two above the piston (no update), then a neighbour update
case('piston_qc', 'R8', [b(0, 0, 0, 'piston[facing=east]'), b(1, 0, 0, 'stone'), b(0, 0, 3, 'sticky_piston[facing=east]'), b(1, 0, 3, 'stone')],
     [place(0, (0, 2, 0), 'redstone_block'), place(0, (-1, 1, 3), 'redstone_block'),
      place(20, (-1, 0, 0), 'stone'), place(20, (0, 0, 4), 'stone'),
      brk(40, 0, 2, 0), brk(40, -1, 1, 3), place(60, (0, 0, -1), 'stone'), place(60, (-1, 0, 3), 'stone')])
# sticking: a sticky piston pushing slime (with stone, glass, an obsidian, a honey block and a second slime stuck on), and honey
case('piston_sticking', 'R8', [b(0, 0, 0, LEVER), b(1, 0, 0, 'sticky_piston[facing=east]'), b(2, 0, 0, 'slime_block'), b(2, 1, 0, 'stone'),
                               b(2, 0, 1, 'glass'), b(2, 0, -1, 'honey_block'), b(2, 1, -1, 'stone'), b(3, 0, 0, 'stone'), b(2, 2, 0, 'obsidian'),
                               b(0, 0, 4, LEVER), b(1, 0, 4, 'sticky_piston[facing=east]'), b(2, 0, 4, 'honey_block'), b(2, 1, 4, 'stone'), b(2, 0, 5, 'slime_block'),
                               b(2, 0, 3, 'oak_planks'), b(2, 1, 5, 'stone')],
     [use(0, 0, 0, 0), use(0, 0, 0, 4), use(10, 0, 0, 0), use(10, 0, 0, 4)])

# ---------------------------------------------------------------- R9 doors, trapdoors, gates
lines = []
kinds = [('oak_door', 'door'), ('iron_door', 'door'), ('oak_trapdoor', 'trap'), ('iron_trapdoor', 'trap'), ('oak_fence_gate', 'gate'), ('copper_door', 'door'),
         ('copper_trapdoor', 'trap')]
for i, (k, kind) in enumerate(kinds):
    z = i * 3
    lines.append(b(0, 0, z, LEVER))
    if kind == 'door':
        lines += [b(1, 0, z, f'{k}[half=lower,facing=east,hinge=left]'), b(1, 1, z, f'{k}[half=upper,facing=east,hinge=left]')]
    elif kind == 'trap':
        lines.append(b(1, 0, z, f'{k}[half=bottom,facing=east]'))
    else:
        lines.append(b(1, 0, z, f'{k}[facing=east]'))
steps = [use(0, 0, 0, z) for z in range(0, 21, 3)] + [use(10, 0, 0, z) for z in range(0, 21, 3)] + [use(20, 1, 0, z, face='west') for z in range(0, 21, 3)] + \
        [use(30, 1, 0, z, face='west') for z in range(0, 21, 3)]
case('doors', 'R9', lines, steps)
case('double_door', 'R9', [b(1, 0, 0, 'oak_door[half=lower,facing=east,hinge=left]'), b(1, 1, 0, 'oak_door[half=upper,facing=east,hinge=left]'),
                           b(1, 0, 1, 'oak_door[half=lower,facing=east,hinge=right]'), b(1, 1, 1, 'oak_door[half=upper,facing=east,hinge=right]'),
                           b(2, 0, 0, 'stone_button[face=floor,facing=north]'), b(0, 0, 1, 'stone_pressure_plate')],
     [use(0, 2, 0, 0), {'at': 40, 'do': 'step_on', 'pos': [0, 0, 1]}, {'at': 50, 'do': 'step_off'}])

# ---------------------------------------------------------------- R10 lamps and the copper bulb
case('lamp_and_bulb', 'R10', [b(0, 0, 0, LEVER), b(1, 0, 0, 'redstone_lamp'), b(0, 0, 2, LEVER), b(1, 0, 2, 'copper_bulb'), b(2, 0, 2, 'comparator[facing=west]'),
                              b(3, 0, 2, 'redstone_lamp'), b(0, 0, 4, LEVER), b(1, 0, 4, 'exposed_copper_bulb'), b(0, 0, 6, LEVER), b(1, 0, 6, 'oxidized_copper_bulb')],
     [use(0, 0, 0, 0), use(1, 0, 0, 0), use(10, 0, 0, 0), use(20, 0, 0, 0)] + [use(t, 0, 0, z) for z in (2, 4, 6) for t in (0, 10, 20, 30, 31, 40, 41, 42)])

# ---------------------------------------------------------------- R11 buttons and plates
case('buttons', 'R11', [b(0, 0, 0, 'stone_button[face=floor,facing=north]'), b(1, 0, 0, 'redstone_lamp'), b(0, 0, 2, 'oak_button[face=floor,facing=north]'),
                        b(1, 0, 2, 'redstone_lamp'), b(0, 0, 4, 'oak_button[face=floor,facing=north]'), b(1, 0, 4, 'redstone_lamp'),
                        b(0, 0, 6, 'stone_button[face=floor,facing=north]'), b(1, 0, 6, 'redstone_lamp'), b(0, 0, 8, 'polished_blackstone_button[face=floor,facing=north]'),
                        b(1, 0, 8, 'redstone_lamp'), b(0, 0, 10, 'bamboo_button[face=floor,facing=north]'), b(1, 0, 10, 'redstone_lamp')],
     [use(0, 0, 0, 0), use(0, 0, 0, 2), use(5, 0, 0, 0), cmd(0, 'summon arrow $f(0.5,1.5,4.5) {Motion:[0.0,-1.0,0.0],pickup:0b}'),
      cmd(0, 'summon arrow $f(0.5,1.5,6.5) {Motion:[0.0,-1.0,0.0],pickup:0b}'), use(0, 0, 0, 8), use(0, 0, 0, 10), cmd(60, 'kill @e[type=arrow]')], cap=200)
# plates: who presses which (a stand-in player, a pig, an item), the weighted plates by count, how long they stay down
glass_ring = lambda x, z: [b(x + dx, 0, z + dz, 'glass') for dx in (-1, 0, 1) for dz in (-1, 0, 1) if dx or dz] + [b(x + dx, 1, z + dz, 'glass') for dx in (-1, 0, 1) for dz in (-1, 0, 1) if dx or dz]
plates = ['stone_pressure_plate', 'oak_pressure_plate', 'light_weighted_pressure_plate', 'heavy_weighted_pressure_plate']
for who in ('player', 'pig', 'item', 'arrow', 'armor_stand'):
    lines = []
    steps = []
    for i, pl in enumerate(plates):
        x = i * 4
        lines += glass_ring(x, 0) + [b(x, 0, 0, pl), b(x, -1, 0, 'stone')]
        if who == 'player':
            steps += [{'at': 0 + i * 60, 'do': 'step_on', 'pos': [x, 0, 0]}, {'at': 30 + i * 60, 'do': 'step_off'}]
        elif who == 'pig':
            steps += [cmd(0, f'summon pig $f({x + .5},0.0,0.5)'), cmd(30, 'kill @e[type=pig]')]
        elif who == 'item':
            steps += [cmd(0, f'summon item $f({x + .5},0.3,0.5) {{Item:{{id:"minecraft:stone",count:1}},PickupDelay:32767}}'), cmd(30, 'kill @e[type=item]')]
        elif who == 'arrow':
            steps += [cmd(0, f'summon arrow $f({x + .5},1.0,0.5) {{Motion:[0.0,-0.5,0.0],pickup:0b}}'), cmd(60, 'kill @e[type=arrow]')]
        else:
            steps += [cmd(0, f'summon armor_stand $f({x + .5},0.0,0.5)'), cmd(30, 'kill @e[type=armor_stand]')]
    case(f'plates_{who}', 'R11', lines, steps, cap=260)
# weighted plates by count: 1, 2, 5, 10, 11, 15, 16, 20, 21, 150, 151 items as separate entities
lines = []
steps = []
counts = [1, 2, 5, 10, 11, 15, 16, 20, 21, 141, 150, 151]
for i, pl in enumerate(['light_weighted_pressure_plate', 'heavy_weighted_pressure_plate']):
    x = i * 4
    lines += glass_ring(x, 0) + [b(x, 0, 0, pl)]
t = 0
have = 0
for n in counts:
    for i in range(2):
        steps.append({'at': t, 'do': 'items', 'pos': [i * 4 + .5, 0.2, 0.5], 'n': n - have})
    have = n
    t += 30
steps += [cmd(t, 'kill @e[type=item]')]
case('plates_weighted_count', 'R11', lines, steps, cap=t + 120, counts=counts)

# ---------------------------------------------------------------- R12 other sources
case('sources', 'R12', [b(1, 0, 0, 'redstone_wire'), b(2, 0, 0, 'redstone_lamp'),
                        b(0, 0, 2, 'target'), b(1, 0, 2, 'redstone_wire'), b(0, 0, 4, 'target'), b(1, 0, 4, 'redstone_wire'), b(0, 0, 6, 'target'),
                        b(1, 0, 6, 'redstone_wire'), b(0, 0, 8, 'daylight_detector'), b(1, 0, 8, 'redstone_wire'), b(0, 0, 10, 'daylight_detector[inverted=true]'),
                        b(1, 0, 10, 'redstone_wire'), b(0, 0, 12, 'trapped_chest[facing=west]'), b(1, 0, 12, 'redstone_wire'), b(0, -1, 12, 'stone'),
                        b(0, 0, 14, 'lightning_rod'), b(1, 0, 14, 'redstone_wire'),
                        b(0, 0, 18, 'sculk_sensor'), b(1, 0, 18, 'redstone_wire'), b(-1, 0, 18, 'note_block'), b(-2, 0, 18, LEVER)],
     [place(0, (0, 0, 0), 'redstone_block'), brk(10, 0, 0, 0),
      cmd(0, 'summon arrow $f(0.5,1.6,2.5) {Motion:[0.0,-1.5,0.0],pickup:0b}'), cmd(0, 'summon arrow $f(0.8,1.6,4.5) {Motion:[0.0,-1.5,0.0],pickup:0b}'),
      cmd(0, 'summon arrow $f(0.97,1.6,6.5) {Motion:[0.0,-1.5,0.0],pickup:0b}'),
      cmd(5, 'time set 6000'), cmd(60, 'time set 18000'), cmd(120, 'time set 1000'),
      use(0, 0, 0, 12), {'at': 20, 'do': 'close'},
      cmd(0, 'summon lightning_bolt $f(0.5,1.0,14.5)'),
      use(0, -2, 0, 18), use(10, -2, 0, 18)], cap=300)
# tripwire: two hooks on stone with string between; a stand-in player walks onto it, then off
case('tripwire', 'R12', [b(-1, 0, 0, 'stone'), b(0, 0, 0, 'tripwire_hook[facing=east]'), b(1, 0, 0, 'tripwire'), b(2, 0, 0, 'tripwire'), b(3, 0, 0, 'tripwire'),
                         b(4, 0, 0, 'tripwire_hook[facing=west]'), b(5, 0, 0, 'stone'), b(-2, 0, 0, 'redstone_wire'), b(6, 0, 0, 'redstone_wire'),
                         b(-1, 0, 1, 'redstone_lamp')],
     [{'at': 0, 'do': 'step_on', 'pos': [2, 0, 0]}, {'at': 30, 'do': 'step_off'}, brk(60, 2, 0, 0)], cap=200)

# ---------------------------------------------------------------- R13 note blocks
lines = [b(0, 0, 0, LEVER), b(1, 0, 0, 'note_block'), b(0, 0, 2, LEVER), b(1, 0, 2, 'note_block[note=12]'), b(1, 1, 2, 'zombie_head')]
for i, under in enumerate(['oak_planks', 'stone', 'sand', 'glass', 'gold_block', 'clay', 'packed_ice', 'white_wool', 'bone_block', 'iron_block',
                           'soul_sand', 'pumpkin', 'emerald_block', 'hay_block', 'glowstone', 'dirt']):
    z = 4 + i * 2
    lines += [b(1, -1, z, under), b(1, 0, z, 'note_block')]
case('note_blocks', 'R13', lines, [use(0, 0, 0, 0), use(10, 0, 0, 0), use(20, 0, 0, 0), use(21, 0, 0, 0), use(22, 0, 0, 0), use(0, 0, 0, 2),
                                   use(30, 1, 0, 0, face='west'), use(31, 1, 0, 0, face='west')], variants=[[0, 0], [1, 1]])

# ---------------------------------------------------------------- R14 hoppers
case('hopper_line', 'R14', [b(0, 1, 0, 'chest'), b(0, 0, 0, 'hopper[facing=east]'), b(1, 0, 0, 'hopper[facing=east]'), b(2, 0, 0, 'hopper[facing=east]'),
                            b(3, 0, 0, 'chest'), b(4, 0, 0, 'comparator[facing=west]'), b(5, 0, 0, 'redstone_wire'),
                            b(1, 0, 1, LEVER)],
     [use(60, 1, 0, 1), use(100, 1, 0, 1)], setup=['item replace block $(0,1,0) container.0 with minecraft:stone 20'], cap=600, quiet=60)
case('hopper_pull_item', 'R14', [b(0, 0, 0, 'hopper[facing=east]'), b(1, 0, 0, 'chest')],
     [cmd(0, 'summon item $f(0.5,1.2,0.5) {Item:{id:"minecraft:stone",count:3}}')], cap=200)

# ---------------------------------------------------------------- R15 droppers and dispensers
case('droppers', 'R15', [b(0, 0, 0, LEVER), b(1, 0, 0, 'dropper[facing=east]'), b(2, 0, 0, 'chest'),
                         b(0, 0, 2, 'stone_button[face=floor,facing=north]'), b(1, 0, 2, 'dispenser[facing=up]'),
                         b(0, 0, 4, LEVER), b(1, 0, 4, 'dropper[facing=east]'),
                         b(0, 0, 6, LEVER), b(1, 0, 6, 'dispenser[facing=east]'), b(2, 0, 6, 'air')],
     [use(0, 0, 0, 0), use(10, 0, 0, 0), use(11, 0, 0, 0), use(12, 0, 0, 0), use(0, 0, 0, 2), use(0, 0, 0, 4), use(0, 0, 0, 6), cmd(80, 'kill @e[type=arrow]')],
     setup=['item replace block $(1,0,0) container.0 with minecraft:stone 10', 'item replace block $(1,0,2) container.0 with minecraft:arrow 10',
            'item replace block $(1,0,4) container.0 with minecraft:stone 10', 'item replace block $(1,0,6) container.0 with minecraft:arrow 4'],
     cap=200)

# ---------------------------------------------------------------- R16 everything else that takes a signal
case('tnt', 'R16', [b(0, 0, 0, LEVER), b(2, 0, 0, 'redstone_wire'), b(1, 0, 0, 'tnt')], [use(0, 0, 0, 0)], cap=200, variants=[[0, 0], [1, 1]])
case('others', 'R16', [b(0, 0, 3, LEVER)] + [b(x, 0, 3, 'powered_rail[shape=east_west]') for x in range(1, 12)] +
     [b(0, 0, 5, LEVER), b(1, 0, 5, 'bell[attachment=floor,facing=north]'),
      b(0, 0, 7, LEVER), b(1, 0, 7, 'crafter[orientation=east_up]'), b(0, 0, 9, LEVER), b(1, 0, 9, 'activator_rail[shape=east_west]'),
      b(1, 0, 11, 'detector_rail[shape=east_west]'), b(2, 0, 11, 'redstone_lamp'), b(0, 0, 13, LEVER), b(1, 0, 13, 'redstone_wire'), b(2, 0, 13, 'oak_trapdoor[facing=north]'),
      ],
     [use(0, 0, 0, 3), use(30, 0, 0, 3), use(0, 0, 0, 5), use(0, 0, 0, 7), use(0, 0, 0, 9), use(0, 0, 0, 13),
      cmd(0, 'summon minecart $f(1.5,0.1,11.5)'), cmd(30, 'kill @e[type=minecart]')],
     setup=['item replace block $(1,0,7) container.0 with minecraft:oak_log 1'],
     cap=200, lo=[-2, -1, -2], hi=[16, 4, 17])

# ---------------------------------------------------------------- R17 clocks and loops
case('clock_observer', 'R17', [b(0, 0, 0, 'observer[facing=east]'), b(1, 0, 0, 'observer[facing=west]'), b(2, 0, 0, 'redstone_wire'), b(3, 0, 0, 'redstone_lamp')],
     [], settle=0, cap=80, quiet=80)
case('clock_comparator', 'R17', [b(0, 0, 0, LEVER), b(1, 0, 0, 'comparator[facing=west,mode=subtract]'), b(2, 0, 0, 'redstone_wire'), b(2, 0, 1, 'redstone_wire'),
                                 b(1, 0, 1, 'redstone_wire')],
     [use(0, 0, 0, 0), use(80, 0, 0, 0)], cap=140, quiet=40)
case('clock_repeater_loop', 'R17', [b(0, 0, 0, 'repeater[facing=south,delay=2]'), b(0, 0, 1, 'redstone_wire'), b(1, 0, 1, 'repeater[facing=east,delay=2]'),
                                    b(2, 0, 1, 'redstone_wire'), b(2, 0, 0, 'repeater[facing=north,delay=2]'), b(2, 0, -1, 'redstone_wire'),
                                    b(1, 0, -1, 'repeater[facing=west,delay=2]'), b(0, 0, -1, 'redstone_wire'), b(3, 0, 1, 'redstone_lamp')],
     [place(0, (-1, 0, -1), 'redstone_block'), brk(1, -1, 0, -1)], cap=120, quiet=120)
case('clock_torch', 'R17', [b(0, 0, 0, 'stone'), b(1, 0, 0, 'redstone_wall_torch[facing=east]'), b(1, 0, 1, 'redstone_wire'), b(0, 0, 1, 'redstone_wire'),
                            b(-1, 0, 1, 'redstone_wire'), b(-2, 0, 1, 'redstone_wire'), b(-2, 0, 0, 'redstone_wire'),
                            b(-1, 0, 0, 'repeater[facing=west,delay=1]'), b(2, 0, 0, 'redstone_lamp')],
     [], settle=0, cap=200, quiet=200)

# ---------------------------------------------------------------- R19 command blocks on a travelling signal
case('command_blocks', 'R19', [b(0, 0, 0, LEVER), b(1, 0, 0, 'redstone_wire'), b(2, 0, 0, 'redstone_wire'), b(3, 0, 0, 'command_block[facing=east]'),
                               b(4, 0, 0, 'chain_command_block[facing=east]'),
                               b(0, 0, 2, LEVER), b(1, 0, 2, 'repeater[facing=west,delay=2]'), b(2, 0, 2, 'command_block[facing=east]'),
                               b(0, 0, 4, LEVER), b(1, 0, 4, 'comparator[facing=west]'), b(2, 0, 4, 'command_block[facing=east]'),
                               b(0, 0, 6, LEVER), b(1, 0, 6, 'redstone_wire'), b(2, 0, 6, 'repeating_command_block[facing=east]'),
                               b(0, 0, 8, 'stone_button[face=floor,facing=north]'), b(1, 0, 8, 'redstone_wire'), b(2, 0, 8, 'redstone_wire'),
                               b(3, 0, 8, 'command_block[facing=east]')],
     [use(0, 0, 0, 0), use(0, 0, 0, 2), use(0, 0, 0, 4), use(0, 0, 0, 6), use(0, 0, 0, 8), use(5, 0, 0, 6), use(20, 0, 0, 0)],
     setup=['data merge block $(3,0,0) {Command:"say dust"}', 'data merge block $(4,0,0) {Command:"say chain",auto:1b}',
            'data merge block $(2,0,2) {Command:"say repeater"}', 'data merge block $(2,0,4) {Command:"say comparator"}',
            'data merge block $(2,0,6) {Command:"say repeating"}', 'data merge block $(3,0,8) {Command:"say button"}'])


# ---------------------------------------------------------------- R21 the showroom's builds
# Each contraption: its group, the sentence it is shown with, its build (vanilla block names only), steps, and what must be
# true at given ticks ([tick, pos, text the state must contain, or "!" + text it must not]).
def show(name, group, sentence, build, steps, expect, **kw):
    case(name, 'R21', build, steps, showroom={'group': group, 'sentence': sentence, 'expect': expect}, **kw)


ON, OFF = 'lit=true', 'lit=false'
show('lever_and_lamp', 'basics', 'A lever is on or off; the lamp beside it lights at once and goes out a moment later.',
     [b(0, 0, 0, LEVER), b(1, 0, 0, 'redstone_lamp')], [use(0, 0, 0, 0), use(20, 0, 0, 0)], [[0, [1, 0, 0], ON], [22, [1, 0, 0], ON], [23, [1, 0, 0], OFF]])
show('wire_strength', 'basics', 'Each block of wire loses one strength: after 15 blocks the signal is gone.',
     [b(0, 0, 0, LEVER)] + [b(x, 0, 0, 'redstone_wire') for x in range(1, 16)] + [b(16, 0, 0, 'redstone_lamp')] +
     [b(0, 0, 2, LEVER)] + [b(x, 0, 2, 'redstone_wire') for x in range(1, 17)] + [b(17, 0, 2, 'redstone_lamp')],
     [use(0, 0, 0, 0), use(0, 0, 0, 2)], [[0, [16, 0, 0], ON], [0, [15, 0, 0], 'power=1'], [5, [17, 0, 2], OFF], [0, [16, 0, 2], 'power=0']])
show('button_iron_door', 'basics', 'A button gives a short signal: the iron door opens, then shuts by itself.',
     [b(0, 0, 0, 'stone_button[face=floor,facing=north]'), b(1, 0, 0, 'iron_door[half=lower,facing=east,hinge=left]'),
      b(1, 1, 0, 'iron_door[half=upper,facing=east,hinge=left]')], [use(0, 0, 0, 0)], [[0, [1, 0, 0], 'open=true'], [18, [1, 0, 0], 'open=true'], [19, [1, 0, 0], 'open=false']])
show('pressure_plate_door', 'basics', 'Step on the plate and the door opens; step off and it shuts again.',
     [b(0, 0, 0, 'stone_pressure_plate'), b(1, 0, 0, 'oak_door[half=lower,facing=east,hinge=left]'), b(1, 1, 0, 'oak_door[half=upper,facing=east,hinge=left]'),
      b(2, 0, 0, 'stone_pressure_plate')], [{'at': 0, 'do': 'step_on', 'pos': [0, 0, 0]}, {'at': 10, 'do': 'step_off'}],
     [[0, [1, 0, 0], 'open=true'], [19, [1, 0, 0], 'open=true'], [20, [1, 0, 0], 'open=false']])
show('torch_inverter', 'basics', 'The torch that says no: when its block is powered the torch goes out, and the lamp with it.',
     [b(0, 0, 0, 'lever[face=wall,facing=west]'), b(1, 0, 0, 'stone'), b(2, 0, 0, 'redstone_wall_torch[facing=east]'), b(3, 0, 0, 'redstone_lamp')],
     [use(0, 0, 0, 0), use(20, 0, 0, 0)], [[-1, [3, 0, 0], ON], [1, [2, 0, 0], OFF], [4, [3, 0, 0], ON], [5, [3, 0, 0], OFF], [21, [3, 0, 0], ON]])
show('repeater_delay_line', 'timing', 'Each repeater waits 1 to 4 ticks before passing the signal on; the lamps light one after another.',
     [b(0, 0, 0, LEVER), b(1, 0, 0, 'repeater[facing=west,delay=1]'), b(2, 0, 0, 'redstone_lamp'), b(3, 0, 0, 'repeater[facing=west,delay=2]'),
      b(4, 0, 0, 'redstone_lamp'), b(5, 0, 0, 'repeater[facing=west,delay=3]'), b(6, 0, 0, 'redstone_lamp'), b(7, 0, 0, 'repeater[facing=west,delay=4]'),
      b(8, 0, 0, 'redstone_lamp')], [use(0, 0, 0, 0), use(40, 0, 0, 0)],
     [[1, [2, 0, 0], ON], [4, [4, 0, 0], OFF], [5, [4, 0, 0], ON], [10, [6, 0, 0], OFF], [11, [6, 0, 0], ON], [18, [8, 0, 0], OFF], [19, [8, 0, 0], ON]])
show('observer_clock', 'timing', 'Two observers watch each other: each flash makes the other flash, so the lamps blink for ever.',
     [b(0, 0, 0, 'observer[facing=east]'), b(1, 0, 0, 'observer[facing=west]'), b(-1, 0, 0, 'redstone_lamp'), b(2, 0, 0, 'redstone_lamp')],
     [], [], settle=0, cap=60, quiet=60)
show('comparator_clock', 'timing', 'A comparator that subtracts its own output: the signal switches itself off and on again, fast.',
     [b(0, 0, 0, LEVER), b(1, 0, 0, 'comparator[facing=west,mode=subtract]'), b(2, 0, 0, 'redstone_wire'), b(2, 0, 1, 'redstone_wire'),
      b(1, 0, 1, 'redstone_wire'), b(2, -1, 0, 'redstone_lamp')], [use(0, 0, 0, 0), use(60, 0, 0, 0)], [], cap=120, quiet=30)
show('pulse_lengthener', 'timing', 'A button signal also goes the long way round through slow repeaters, so the lamp stays on longer.',
     [b(0, 0, 0, 'stone_button[face=floor,facing=north]'), b(1, 0, 0, 'redstone_wire'), b(2, 0, 0, 'redstone_wire'), b(3, 0, 0, 'redstone_wire'),
      b(4, 0, 0, 'redstone_wire'), b(4, 0, 1, 'redstone_wire'), b(4, 0, 2, 'redstone_lamp'), b(1, 0, 1, 'redstone_wire'),
      b(1, 0, 2, 'repeater[facing=north,delay=4]'), b(1, 0, 3, 'repeater[facing=north,delay=4]'), b(1, 0, 4, 'redstone_wire'), b(2, 0, 4, 'redstone_wire'),
      b(3, 0, 4, 'redstone_wire'), b(4, 0, 4, 'redstone_wire'), b(4, 0, 3, 'redstone_wire')], [use(0, 0, 0, 0)], [[0, [4, 0, 2], ON], [30, [4, 0, 2], ON]])
show('rising_edge', 'timing', 'Turning the lever on gives one short pulse; turning it off gives none.',
     [b(0, 0, 0, LEVER), b(1, 0, 0, 'redstone_wire'), b(2, 0, 0, 'comparator[facing=west,mode=subtract]'), b(3, 0, 0, 'redstone_lamp'),
      b(1, 0, 1, 'redstone_wire'), b(1, 0, 2, 'redstone_wire'), b(2, 0, 2, 'redstone_wire'), b(2, 0, 1, 'repeater[facing=south,delay=2]')],
     [use(0, 0, 0, 0), use(30, 0, 0, 0)], [[1, [3, 0, 0], ON], [20, [3, 0, 0], OFF]])
show('and_gate', 'logic', 'AND: the lamp lights only when both levers are on.',
     [b(0, 0, 0, 'stone'), b(0, 0, 1, 'stone'), b(0, 0, 2, 'stone'), b(0, 1, 0, 'redstone_torch'), b(0, 1, 2, 'redstone_torch'), b(0, 1, 1, 'redstone_wire'),
      b(-1, 0, 0, 'lever[face=wall,facing=west]'), b(-1, 0, 2, 'lever[face=wall,facing=west]'), b(1, 0, 1, 'redstone_wall_torch[facing=east]'),
      b(2, 0, 1, 'redstone_lamp')], [use(0, -1, 0, 0), use(10, -1, 0, 2), use(30, -1, 0, 0)],
     [[5, [2, 0, 1], OFF], [12, [2, 0, 1], OFF], [13, [2, 0, 1], ON], [40, [2, 0, 1], OFF]])
show('or_gate', 'logic', 'OR: either lever lights the lamp.',
     [b(0, 0, 0, LEVER), b(1, 0, 0, 'redstone_wire'), b(2, 0, 0, 'redstone_lamp'), b(2, 0, 1, 'redstone_wire'), b(2, 0, 2, LEVER)],
     [use(0, 0, 0, 0), use(10, 0, 0, 0), use(20, 2, 0, 2), use(30, 2, 0, 2)], [[0, [2, 0, 0], ON], [20, [2, 0, 0], ON], [34, [2, 0, 0], OFF]])
show('xor_switch', 'logic', 'XOR, the two-way light switch: flipping either lever changes the light.',
     [b(0, 0, 0, LEVER), b(1, 0, 0, 'observer[facing=west]'), b(2, 0, 0, 'copper_bulb'), b(3, 0, 0, 'observer[facing=east]'), b(4, 0, 0, LEVER)],
     [use(0, 0, 0, 0), use(20, 4, 0, 0), use(40, 0, 0, 0), use(60, 4, 0, 0)], [[-1, [2, 0, 0], ON], [5, [2, 0, 0], OFF], [25, [2, 0, 0], ON], [45, [2, 0, 0], OFF], [65, [2, 0, 0], ON]])
show('memory_latch', 'logic', 'Memory: while the side repeater is on, the front repeater is locked and keeps what it had.',
     [b(0, 0, 0, LEVER), b(1, 0, 0, 'repeater[facing=west]'), b(2, 0, 0, 'redstone_lamp'), b(1, 0, 1, 'repeater[facing=south]'), b(1, 0, 2, LEVER)],
     [use(0, 0, 0, 0), use(10, 1, 0, 2), use(20, 0, 0, 0), use(40, 1, 0, 2)], [[1, [2, 0, 0], ON], [30, [2, 0, 0], ON], [42, [1, 0, 0], 'powered=true'], [43, [1, 0, 0], 'powered=false'], [47, [2, 0, 0], OFF]])
show('toggle', 'logic', 'Toggle: each press of the button switches the copper bulb, which stays as it is between presses.',
     [b(0, 0, 0, 'stone_button[face=floor,facing=north]'), b(1, 0, 0, 'copper_bulb'), b(2, 0, 0, 'comparator[facing=west]'), b(3, 0, 0, 'redstone_lamp')],
     [use(0, 0, 0, 0), use(40, 0, 0, 0), use(80, 0, 0, 0)], [[10, [1, 0, 0], ON], [30, [1, 0, 0], ON], [50, [1, 0, 0], OFF], [90, [1, 0, 0], ON]])
door = [b(0, 0, 0, 'sticky_piston[facing=east]'), b(0, 1, 0, 'sticky_piston[facing=east]'), b(1, 0, 0, 'stone'), b(1, 1, 0, 'stone'),
        b(-1, 0, 0, 'redstone_wall_torch[facing=east]'), b(-2, 0, 0, 'stone'), b(-1, 1, 0, 'stone'),
        b(5, 0, 0, 'sticky_piston[facing=west]'), b(5, 1, 0, 'sticky_piston[facing=west]'), b(4, 0, 0, 'stone'), b(4, 1, 0, 'stone'),
        b(6, 0, 0, 'redstone_wall_torch[facing=west]'), b(7, 0, 0, 'stone'), b(6, 1, 0, 'stone'), b(2, 0, -3, LEVER)] + \
       [b(x, 0, -2, 'redstone_wire') for x in range(-2, 8)] + [b(-2, 0, -1, 'redstone_wire'), b(7, 0, -1, 'redstone_wire')]
show('piston_door_2x2', 'movement', 'A 2 by 2 door: torches keep four sticky pistons out; the lever turns the torches off and the pistons pull the door open.',
     door, [use(0, 2, 0, -3), use(40, 2, 0, -3)], [[-1, [2, 0, 0], 'stone'], [-1, [3, 1, 0], 'stone'], [10, [2, 0, 0], 'air'], [10, [1, 1, 0], 'stone'], [50, [2, 1, 0], 'stone']])
show('sticky_piston', 'movement', 'A sticky piston pushes its block out and pulls it back.',
     [b(0, 0, 0, LEVER), b(1, 0, 0, 'sticky_piston[facing=east]'), b(2, 0, 0, 'gold_block')], [use(0, 0, 0, 0), use(20, 0, 0, 0)],
     [[2, [3, 0, 0], 'gold_block'], [22, [2, 0, 0], 'gold_block']])
show('hopper_meter', 'items', 'Hoppers carry items into a chest; the comparator reads how full it is and the wire shows it.',
     [b(0, 1, 0, 'chest'), b(0, 0, 0, 'hopper[facing=east]'), b(1, 0, 0, 'hopper[facing=east]'), b(2, 0, 0, 'chest'), b(3, 0, 0, 'comparator[facing=west]')] +
     [b(x, 0, 0, 'redstone_wire') for x in range(4, 19)], [], [], setup=['item replace block $(0,1,0) container.%d with minecraft:iron_sword' % k for k in range(27)],
     cap=320, quiet=40)
show('dropper_and_dispenser', 'items', 'On a button the dropper puts one item into the chest and the dispenser shoots an arrow.',
     [b(0, 0, 0, 'stone_button[face=floor,facing=north]'), b(1, 0, 0, 'dropper[facing=east]'), b(2, 0, 0, 'chest'),
      b(0, 0, 2, 'stone_button[face=floor,facing=north]'), b(1, 0, 2, 'dispenser[facing=east]')], [use(0, 0, 0, 0), use(0, 0, 0, 2), cmd(40, 'kill @e[type=arrow]')], [],
     setup=['item replace block $(1,0,0) container.0 with minecraft:stone 8', 'item replace block $(1,0,2) container.0 with minecraft:arrow 8'], cap=80)
show('doorbell', 'sound_light', 'A button on a note block: one note each press; the gold block under it makes it a bell.',
     [b(0, 0, 0, 'stone_button[face=floor,facing=north]'), b(1, 0, 0, 'note_block'), b(1, -1, 0, 'gold_block')], [use(0, 0, 0, 0), use(30, 0, 0, 0)], [])
show('daylight_lamp', 'sound_light', 'An inverted daylight detector turns the lamp on at night.',
     [b(0, 0, 0, 'daylight_detector[inverted=true]'), b(1, 0, 0, 'redstone_lamp')], [cmd(0, 'time set 18000'), cmd(60, 'time set 6000')], [[50, [1, 0, 0], ON], [100, [1, 0, 0], OFF]],
     cap=140)
show('combination_lock', 'map_parts', 'Three levers: the lamp lights only for on, off, on.',
     [b(x, 0, 0, 'stone') for x in range(5)] + [b(0, 1, 0, 'redstone_torch'), b(1, 1, 0, 'redstone_wire'), b(2, 1, 0, 'redstone_wire'), b(3, 1, 0, 'redstone_wire'),
                                                b(4, 1, 0, 'redstone_torch'), b(0, 0, 1, 'lever[face=wall,facing=south]'), b(2, 0, 1, 'lever[face=wall,facing=south]'),
                                                b(4, 0, 1, 'lever[face=wall,facing=south]'), b(1, 0, -1, 'redstone_wall_torch[facing=north]'), b(1, 0, -2, 'redstone_lamp')],
     [use(0, 0, 0, 1), use(10, 2, 0, 1), use(20, 2, 0, 1), use(30, 4, 0, 1)], [[15, [1, 0, -2], OFF], [25, [1, 0, -2], OFF], [35, [1, 0, -2], ON]])
show('tripwire_arrow_trap', 'map_parts', 'Walk through the string and the dispenser beside the hook shoots.',
     [b(-1, 0, 0, 'stone'), b(0, 0, 0, 'tripwire_hook[facing=east]'), b(1, 0, 0, 'tripwire'), b(2, 0, 0, 'tripwire'), b(3, 0, 0, 'tripwire'),
      b(4, 0, 0, 'tripwire_hook[facing=west]'), b(5, 0, 0, 'stone'), b(-1, 0, 1, 'dispenser[facing=east]')],
     [{'at': 0, 'do': 'step_on', 'pos': [2, 0, 0]}, {'at': 30, 'do': 'step_off'}, cmd(60, 'kill @e[type=arrow]')], [],
     setup=['item replace block $(-1,0,1) container.0 with minecraft:arrow 8'], cap=120)
show('start_button', 'map_parts', 'A button sends a signal down the wire to a command block that starts the round.',
     [b(0, 0, 0, 'stone_button[face=floor,facing=north]'), b(1, 0, 0, 'redstone_wire'), b(2, 0, 0, 'redstone_wire'), b(3, 0, 0, 'command_block[facing=east]')],
     [use(0, 0, 0, 0), use(40, 0, 0, 0)], [], setup=['data merge block $(3,0,0) {Command:"say The round starts"}'])

# added after v3: the item sorter (the classic: a filter hopper with 18 + 4 fillers over a hopper the torch locks)
srt = [b(0, 3, 0, 'hopper[facing=east]'), b(1, 3, 0, 'hopper[facing=east]'), b(2, 3, 0, 'hopper[facing=east]'), b(3, 3, 0, 'chest'),
       b(1, 2, 0, 'hopper[facing=south]'), b(1, 1, 0, 'hopper[facing=down]'), b(1, 0, 0, 'chest'),
       b(1, 1, 1, 'stone'), b(1, 2, 1, 'comparator[facing=north]'), b(1, 1, 2, 'stone'), b(1, 2, 2, 'redstone_wire'),
       b(1, 0, 3, 'stone'), b(1, 1, 3, 'redstone_wire'), b(1, 1, 4, 'stone'), b(1, 1, 5, 'redstone_wall_torch[facing=south]'),
       b(2, 0, 5, 'stone'), b(2, 1, 5, 'redstone_wire')] + \
      [x for z in range(0, 6) for x in (b(3, 0, z, 'stone'), b(3, 1, z, 'redstone_wire'))] + [b(2, 0, 0, 'stone'), b(2, 1, 0, 'redstone_wire')]
show('item_sorter', 'items', 'The item sorter: iron goes down into the chest below, everything else runs on along the hoppers.', srt, [], [],
     setup=['item replace block $(1,2,0) container.0 with minecraft:iron_ingot 18'] +
           ['item replace block $(1,2,0) container.%d with minecraft:stick 1' % k for k in range(1, 5)] +
           ['item replace block $(0,3,0) container.0 with minecraft:iron_ingot 6', 'item replace block $(0,3,0) container.1 with minecraft:cobblestone 6'],
     cap=400, quiet=60)
case('statue_and_shelf', 'R6', [b(0, 0, 2 * k, 'copper_golem_statue[copper_golem_pose=%s,facing=north]' % p) for k, p in enumerate(['standing', 'sitting', 'running', 'star'])] +
     [b(1, 0, 2 * k, 'comparator[facing=west]') for k in range(4)] +
     [b(0, 0, 9, 'oak_shelf[facing=north]'), b(1, 0, 9, 'comparator[facing=west]'), b(-1, 0, 9, LEVER), b(0, 0, 11, 'oak_shelf[facing=north]'),
      b(1, 0, 11, 'comparator[facing=west]')],
     [use(0, -1, 0, 9), use(20, -1, 0, 9)],
     setup=['item replace block $(0,0,11) container.0 with minecraft:stone 64', 'item replace block $(0,0,11) container.1 with minecraft:stone 1'])

# added after v3: piston_sticking touched the grass floor (slime and honey stick to it, so nothing moved); this one floats
case('piston_sticking_air', 'R8', [b(1, 2, 0, 'sticky_piston[facing=east]'), b(2, 2, 0, 'slime_block'), b(2, 3, 0, 'stone'),
                                   b(2, 2, 1, 'glass'), b(2, 2, -1, 'honey_block'), b(3, 2, 0, 'stone'), b(2, 4, 0, 'obsidian'),
                                   b(1, 2, 4, 'sticky_piston[facing=east]'), b(2, 2, 4, 'honey_block'), b(2, 3, 4, 'stone'), b(2, 2, 5, 'slime_block'),
                                   b(2, 2, 3, 'oak_planks'), b(2, 1, 4, 'obsidian'), b(2, 2, 6, 'furnace')],
     [place(0, (0, 2, 0), 'redstone_block'), place(0, (0, 2, 4), 'redstone_block'), brk(10, 0, 2, 0), brk(10, 0, 2, 4)])

# R18 project blocks (needs the content jar of r18/, so only when asked: `cases.py out.json R18`): an emitter of 7,
# a listener that sets gold (on_powered) or iron (on_unpowered) above itself, a 3-row crate read by a comparator, a press
# machine on redstone power
case('r18_emit', 'R18', [b(0, 0, 0, 'b900:emitter'), b(1, 0, 0, 'redstone_lamp'), b(-1, 0, 0, 'redstone_wire'), b(-2, 0, 0, 'redstone_lamp'),
                         b(0, 0, 1, 'stone'), b(0, 0, 2, 'redstone_wire'), b(0, 0, 3, 'redstone_lamp'), b(1, 0, 1, 'redstone_lamp'),
                         b(0, 1, 0, 'redstone_lamp')],
     [probe(1, (1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, 2), (0, 1, 0), (1, 0, 1))])
case('r18_listener', 'R18', [b(0, 0, 0, LEVER), b(1, 0, 0, 'b900:listener'), b(-1, 0, 0, 'redstone_lamp'),
                             b(0, 0, 3, LEVER), b(1, 0, 3, 'redstone_wire'), b(2, 0, 3, 'repeater[facing=west,delay=2]'), b(3, 0, 3, 'b900:listener'),
                             b(3, 0, 2, 'redstone_lamp')],
     [use(0, 0, 0, 0), use(0, 0, 0, 3), use(20, 0, 0, 0), use(20, 0, 0, 3)])
case('r18_crate', 'R18', [b(0, 0, 0, 'b900:crate'), b(1, 0, 0, 'comparator[facing=west]'), b(0, 0, 2, 'b900:crate'), b(1, 0, 2, 'comparator[facing=west]'),
                          b(0, 0, 4, 'b900:crate'), b(1, 0, 4, 'comparator[facing=west]')],
     [cmd(0, 'item replace block $(0,0,2) container.0 with minecraft:stone 64'), cmd(10, 'item replace block $(0,0,4) container.0 with minecraft:ender_pearl 16')])
case('r18_press', 'R18', [b(0, 0, 0, LEVER), b(1, 0, 0, 'b900:press[axis=y]'), b(2, 0, 0, 'comparator[facing=west]'), b(1, 0, 2, 'b900:press[axis=y]')],
     [use(0, 0, 0, 0), use(60, 0, 0, 0)],
     setup=['item replace block $(1,0,0) container.0 with minecraft:clay_ball 4', 'item replace block $(1,0,2) container.0 with minecraft:clay_ball 4'], cap=200)

# added after v3: 26.3 and 26.4 differed on conductors_lever's honey row (a wall lever and dust on honey); support checked alone
case('honey_support', 'R2', [b(1, 0, 0, 'honey_block'), b(0, 0, 0, 'lever[face=wall,facing=west]'), b(1, 1, 0, 'redstone_wire'),
                             b(1, 0, 2, 'honey_block'), b(1, 1, 2, 'redstone_torch'), b(2, 0, 2, 'redstone_wall_torch[facing=east]'),
                             b(1, 0, 4, 'slime_block'), b(0, 0, 4, 'lever[face=wall,facing=west]'), b(1, 1, 4, 'redstone_wire'),
                             b(1, 0, 6, 'honey_block'), b(1, 1, 6, 'stone_button[face=floor,facing=north]'), b(1, 0, 8, 'honey_block'),
                             b(1, 1, 8, 'repeater[facing=west]')], [])


def main():
    out = sys.argv[1]
    groups = set(sys.argv[2:])
    cs = [c for c in CASES if (not groups and c['group'] != 'R18') or c['group'] in groups or c['name'] in groups]
    json.dump({'cases': cs}, open(out, 'w'), indent=1)
    print(len(cs), 'cases,', sum(len(c.get('variants', [0] * 8)) for c in cs), 'runs')


if __name__ == '__main__':
    main()
