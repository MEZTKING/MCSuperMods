# Squashes a results file for keeping: lines every player was sent ("B880SEE <name> chat <text>") are kept once per
# text and scenario, with the names of those who got it; everything else is kept as it was.
import json, re, sys
src, dst = sys.argv[1:3]
d = json.load(open(src))
for k, s in d['scenarios'].items():
    out, seen = [], {}
    for l in s['console']:
        m = re.match(r'(\[STDOUT\]: )?B880SEE (\S+) (chat|deathscreen) (.*)$', l)
        if m:
            key = (m.group(3), m.group(4))
            if key in seen:
                out[seen[key]][1].append(m.group(2))
                continue
            seen[key] = len(out)
            out.append([key, [m.group(2)]])
        else:
            out.append(l)
    s['console'] = [x if isinstance(x, str) else f'B880SEE [{",".join(x[1])}] {x[0][0]} {x[0][1]}' for x in out]
json.dump(d, open(dst, 'w'), indent=1)
