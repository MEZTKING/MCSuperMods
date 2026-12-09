"""R41: where a frame hangs by hand, against PreviewFacts' flags and shapes.

python3 r41.py <frames-sweep.json> <measured.jsonl> [out.json]
Faces in the game's order: down, up, north, south, west, east (the sweep's strings and PreviewFacts' faceOcclusion).
"""
import json, sys, itertools
from collections import Counter, defaultdict

FACES = ['down', 'up', 'north', 'south', 'west', 'east']
sweep = json.load(open(sys.argv[1]))
measured = [json.loads(l) for l in open(sys.argv[2])]
shapes = {r['shape']: r['boxes'] for r in measured if 'shape' in r and 'boxes' in r}
rows = {r['block'][10:]: r for r in measured if 'block' in r}

def at_default(row, key):
    f = row.get(key)
    if f is None:
        return None
    if isinstance(f, dict) and 'by' in f:
        props = row['properties']
        # default state's value index of each property, the last property fastest
        idx = row['defaultState']
        sizes = [len(p[1]) for p in props]
        vals = []
        for s in reversed(sizes):
            vals.append(idx % s)
            idx //= s
        vals = list(reversed(vals))
        k = 0
        for b in f['by']:
            k = k * sizes[b] + vals[b]
        return f['values'][k]
    return f

def face_full(shape_id, face):
    """The shape's boxes cover the whole face square on the block's boundary (pixels 0..16)."""
    boxes = shapes.get(shape_id, [])
    if shape_id == 1:
        return True
    if shape_id == 0 or not boxes:
        return False
    axis = {'down': 1, 'up': 1, 'north': 2, 'south': 2, 'west': 0, 'east': 0}[face]
    edge = 0 if face in ('down', 'north', 'west') else 16
    other = [a for a in range(3) if a != axis]
    # boxes touching the boundary
    touching = [b for b in boxes if (b[axis] <= 0.0001 if edge == 0 else b[axis + 3] >= 15.9999)]
    if not touching:
        return False
    # check coverage of the 16x16 square on a grid of the boxes' edges
    xs = sorted({0, 16} | {b[other[0]] for b in touching} | {b[other[0] + 3] for b in touching})
    ys = sorted({0, 16} | {b[other[1]] for b in touching} | {b[other[1] + 3] for b in touching})
    for x0, x1 in zip(xs, xs[1:]):
        for y0, y1 in zip(ys, ys[1:]):
            if x1 <= 0 or x0 >= 16 or y1 <= 0 or y0 >= 16:
                continue
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            if not any(b[other[0]] <= cx <= b[other[0] + 3] and b[other[1]] <= cy <= b[other[1] + 3] for b in touching):
                return False
    return True

def face_any(shape_id, face):
    boxes = shapes.get(shape_id, [])
    if shape_id == 1:
        return True
    axis = {'down': 1, 'up': 1, 'north': 2, 'south': 2, 'west': 0, 'east': 0}[face]
    edge = 0 if face in ('down', 'north', 'west') else 16
    return any((b[axis] <= 0.0001 if edge == 0 else b[axis + 3] >= 15.9999) for b in boxes)

place = sweep['places']['A']
blocks = place['blocks']
other = sweep['places'].get('B', {}).get('blocks', {})
diff_places = [b for b in blocks if other and other.get(b) != blocks[b]]

FLAG_NAMES = ['skyPassesDown', 'canOcclude', 'solidRender', 'replaceable', 'replaceableWhenClicked',
              'replaceableBeside', 'sturdyTop', 'air']

FRAME_BOX = {  # the frame's box in block pixels of the block behind (from the sweep's extras), per face
    'down': [2, -1, 2, 14, 0, 14], 'up': [2, 16, 2, 14, 17, 14], 'north': [2, 2, -1, 14, 14, 0],
    'south': [2, 2, 16, 14, 14, 17], 'west': [-1, 2, 2, 0, 14, 14], 'east': [16, 2, 2, 17, 14, 14]}

def boxes_of(shape_id):
    if shape_id == 1:
        return [[0, 0, 0, 16, 16, 16]]
    return shapes.get(shape_id, []) or []

def protrudes(shape_id, face):
    f = FRAME_BOX[face]
    for b in boxes_of(shape_id):
        if all(b[a] < f[a + 3] and f[a] < b[a + 3] for a in range(3)):
            return True
    return False

def legacy_solid(shape_id, a=0.7291666, h=16):
    bs = boxes_of(shape_id)
    if not bs:
        return False
    lo = [min(b[k] for b in bs) for k in range(3)]
    hi = [max(b[k + 3] for b in bs) for k in range(3)]
    size = [(hi[k] - lo[k]) / 16 for k in range(3)]
    return sum(size) / 3 >= a or (hi[1] - lo[1]) >= h

samples = []  # (block, face, hung, features)
for b, r in sorted(blocks.items()):
    row = rows.get(b)
    if row is None:
        continue
    flags = at_default(row, 'flags') or 0
    col = at_default(row, 'collision')
    out = at_default(row, 'outline')
    fo = at_default(row, 'faceOcclusion')
    for i, face in enumerate(FACES):
        hung = r['sneakFrame'][i] == 'Y'
        feats = {
            'legacySolidByCollision': legacy_solid(col),
            'notProtruding': not protrudes(col, face),
            'legacySolidByCollision and notProtruding': legacy_solid(col) and not protrudes(col, face),
            'collisionFaceFull': face_full(col, face),
            'outlineFaceFull': face_full(out, face),
            'collisionFaceAny': face_any(col, face),
            'solidRender(flag)': bool(flags & 4),
            'canOcclude(flag)': bool(flags & 2),
            'notReplaceable(flag)': not (flags & 8),
            'notAir': not (flags & 128),
            'faceOcclusionFull': (fo is not None and fo[i] == 1) or (fo is None and bool(flags & 4)),
        }
        samples.append((b, face, hung, feats, r))

def score(pred):
    exc = [(b, f, h) for (b, f, h, ft, r) in samples if pred(ft) != h]
    return exc

candidates = {}
names = list(samples[0][3].keys())
for n in names:
    candidates[n] = lambda ft, n=n: ft[n]
for a, c in itertools.combinations(names, 2):
    candidates[a + ' and ' + c] = lambda ft, a=a, c=c: ft[a] and ft[c]
    candidates[a + ' or ' + c] = lambda ft, a=a, c=c: ft[a] or ft[c]
for a, c in itertools.permutations(names, 2):
    candidates[a + ' and not ' + c] = lambda ft, a=a, c=c: ft[a] and not ft[c]
results = sorted(((len(score(p)), n) for n, p in candidates.items()))
best_n = results[0][1]
best = score(candidates[best_n])

out = {
    'blocks': len(blocks),
    'faces': len(samples),
    'hungFaces': sum(1 for s in samples if s[2]),
    'hungBlocksAllSix': sum(1 for b, r in blocks.items() if r['sneakFrame'] == 'YYYYYY'),
    'notPlaced': sorted(b for b, r in blocks.items() if not r['placed']),
    'placesDiffer': diff_places,
    'glowSameAsFrame': sum(1 for b, r in blocks.items() if r['sneakGlow'] == r['sneakFrame']),
    'glowDiffers': sorted(b for b, r in blocks.items() if r['sneakGlow'] != r['sneakFrame']),
    'plainDiffers': sorted(b for b, r in blocks.items() if r['plainFrame'] != r['sneakFrame']),
    'plainChangedBlock': sorted(b for b, r in blocks.items() if 'Y' in r['plainChangedBlock']),
    'questionMarks': sorted(b for b, r in blocks.items() if '?' in r['sneakFrame'] + r['sneakGlow'] + r['plainFrame']),
    'ranking': [[n, k] for k, n in results[:15]],
    'best': best_n,
    'bestExceptions': len(best),
}
# the game's own isSolid (recorded, not a PreviewFacts field) against the shape rule
out['legacySolidByCollisionVsGame'] = sorted(b for b, r in blocks.items() if b in rows and legacy_solid(at_default(rows[b], 'collision')) != r['solid'])
game_rule = [(b, f) for (b, f, h, ft, r) in samples if (r['solid'] and not protrudes(at_default(rows[b], 'collision'), f)) != h]
out['gameSolidAndNotProtrudingExceptions'] = len(game_rule)
# the proposed rule: the block behind counts as solid when its collision shape's bounds average at least 0.7291666 of a
# block an edge or are a block tall, flipped for the listed blocks (measured), or it is a repeater or comparator hung on
# a side; and the frame's box (in the cell in front) does not cut into the block's own collision shape
DIODES = {'repeater', 'comparator'}
flips = sorted(b for b, r in blocks.items() if b in rows and legacy_solid(at_default(rows[b], 'collision')) != r['solid'])
def rule(b, face):
    col = at_default(rows[b], 'collision')
    solid = legacy_solid(col) != (b in flips)
    if b in DIODES and face not in ('up', 'down'):
        solid = True
    return solid and not protrudes(col, face)
residual = [(b, f, h) for (b, f, h, ft, r) in samples if rule(b, f) != h]
import families
out['rule'] = ('solid(collision bounds average >= 0.7291666 or height >= 1, flipped for solidFlips) or a diode on a side,'
               ' and the frame box clear of the collision shape')
out['solidFlips'] = flips
out['solidFlipsSizes'] = families.sizes(flips)
out['ruleResidual'] = [[b, f, h] for b, f, h in residual]
# the hanging faces of all blocks plainly (the alternative to a rule): blocks whose six faces are not all alike
mixed = sorted(b for b, r in blocks.items() if r['sneakFrame'] not in ('YYYYYY', 'NNNNNN'))
out['blocksAllSix'] = len([b for b, r in blocks.items() if r['sneakFrame'] == 'YYYYYY'])
out['blocksNone'] = len([b for b, r in blocks.items() if r['sneakFrame'] == 'NNNNNN'])
out['blocksMixed'] = {b: blocks[b]['sneakFrame'] for b in mixed}
hang_all = sorted(b for b, r in blocks.items() if r['sneakFrame'] == 'YYYYYY')
none = sorted(b for b, r in blocks.items() if r['sneakFrame'] == 'NNNNNN')
out['tableSizes'] = {'allSixPlain': len(' '.join(hang_all)), 'allSixPatterns': len(families.encode(hang_all)),
                     'nonePlain': len(' '.join(none)), 'nonePatterns': len(families.encode(none))}
# exceptions of the best predicate, by block: which faces and which way
by_block = defaultdict(list)
for b, f, h in best:
    by_block[b].append(('+' if h else '-') + f)
out['bestExceptionsByBlock'] = {b: v for b, v in sorted(by_block.items())}
# the hanging faces per block as a pattern list where all six or none are not the rule
if len(sys.argv) > 3:
    json.dump(out, open(sys.argv[3], 'w'), indent=1, sort_keys=True)
print(json.dumps({k: (v if not isinstance(v, (list, dict)) or len(v) < 40 else len(v)) for k, v in out.items() if k not in ('bestExceptionsByBlock',)}, indent=1)[:6000])
print('exceptions by block:', len(by_block))
for b, v in []:
    print(' ', b, v)
