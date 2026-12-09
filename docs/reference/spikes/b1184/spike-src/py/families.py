"""The push sweep's id pattern encoding (packages/targets/mc-26.x/src/redstone-sweep.ts, expandIds), used to size an id list.

encode(ids) -> pattern text; expand(text) -> ids. Named sets as in redstone-sweep.ts.
"""
import re

SETS = {
    'T': 'acacia birch cherry dark_oak jungle oak pale_oak poplar spruce'.split(' '),
    'C': 'black blue brown cyan gray green light_blue light_gray lime magenta orange pink purple red white yellow'.split(' '),
    'K': ' exposed_ oxidized_ weathered_ waxed_ waxed_exposed_ waxed_oxidized_ waxed_weathered_'.split(' '),
    'F': ('allium azure_bluet blue_orchid closed_eyeblossom cornflower dandelion golden_dandelion lily_of_the_valley '
          'open_eyeblossom orange_tulip oxeye_daisy pink_tulip poppy red_tulip torchflower white_tulip wither_rose').split(' '),
}
SETS['W'] = SETS['T'] + 'bamboo crimson mangrove warped'.split(' ')


def expand(text):
    out = []
    for pattern in text.split():
        ids = ['']
        for i, part in enumerate(re.split(r'[{}]', pattern)):
            if i % 2 == 1:
                words = []
                for w in part.split(','):
                    words.extend(SETS.get(w, [w]))
            else:
                words = [part]
            ids = [a + w for a in ids for w in words]
        out.extend(ids)
    return sorted(out)


def encode(ids):
    """Greedy: collapse each named set (largest first), then group by a shared tail as {a,b}tail."""
    rest = set(ids)
    patterns = []
    for key in ['W', 'T', 'C', 'K', 'F']:
        words = SETS[key]
        found = True
        while found:
            found = False
            for i in sorted(rest):
                for w in words:
                    if w == '':
                        continue
                    k = i.find(w)
                    while k >= 0:
                        pre, post = i[:k], i[k + len(w):]
                        members = {pre + x + post for x in words}
                        if members <= rest:
                            patterns.append(pre + '{' + key + '}' + post)
                            rest -= members
                            found = True
                            break
                        k = i.find(w, k + 1)
                    if found:
                        break
                if found:
                    break
    # group the rest by the text after the first word
    groups = {}
    for i in sorted(rest):
        if '_' in i:
            head, tail = i.split('_', 1)
            groups.setdefault('_' + tail, []).append(head)
        else:
            groups.setdefault('', []).append(i)
    for tail, heads in sorted(groups.items()):
        if tail and len(heads) > 1:
            patterns.append('{' + ','.join(heads) + '}' + tail)
        else:
            patterns.extend(h + tail for h in heads)
    text = ' '.join(sorted(patterns))
    assert expand(text) == sorted(ids), 'encoding does not round-trip'
    return text


def sizes(ids):
    plain = ' '.join(sorted(ids))
    enc = encode(ids)
    return {'plainChars': len(plain), 'patternChars': len(enc), 'patterns': enc}


if __name__ == '__main__':
    import json, sys
    ids = json.load(open(sys.argv[1]))
    print(json.dumps(sizes(ids), indent=1))
