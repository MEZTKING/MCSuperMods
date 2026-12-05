# Prints one scenario of a results file: its steps and console lines, chat seen by many players squashed.
import json, re, sys
d = json.load(open(sys.argv[1]))
for name in sys.argv[2:]:
    sc = d['scenarios'][name]
    print('=====', name)
    seen = {}
    for l in sc['console']:
        m = re.match(r'(\[STDOUT\]: )?B880SEE (\S+) (chat|deathscreen) (.*)$', l)
        if m:
            k = (m.group(3), m.group(4))
            seen[k] = seen.get(k, 0) + 1
            if seen[k] > 1:
                continue
        print(l[:400])
