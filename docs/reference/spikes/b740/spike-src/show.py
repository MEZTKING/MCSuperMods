# Prints scenarios of a results file without the join and teleport noise.
import json, sys
r = json.load(open(sys.argv[1]))
keys = sys.argv[2:] or list(r['scenarios'])
SKIP = ('joined the game', 'saved data', 'Teleported', 'Added tag', 'Removed tag', 'Serialization', 'Failed to decode', 'Running function', 'B740SEE P', 'Set [b740.on]')
for k in keys:
    v = r['scenarios'].get(k)
    if not v or k == 'setup':
        continue
    print('=====', k)
    for l in v['console']:
        if any(x in l for x in SKIP):
            continue
        print(l[:360].replace('[STDOUT]: ', ''))
