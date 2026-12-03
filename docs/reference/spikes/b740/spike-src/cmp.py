# Compares the spike's log lines (B740LOG, data get answers, errors) of two results files, scenario by scenario,
# with game times, timings and entity ids taken out.
import json, re, sys
a, b = (json.load(open(f)) for f in sys.argv[1:3])
def norm(l):
    l = l.replace('[STDOUT]: ', '')
    l = re.sub(r't=\d+', 't=', l); l = re.sub(r'#\d+', '#', l); l = re.sub(r'LastExecution: \d+L', 'LastExecution: L', l)
    l = re.sub(r'\d+\.\d+', 'N', l)
    return l
keep = re.compile(r'B740LOG|has the following|Malformed|Unknown|error|Expected|Test |B740SEE \S+ (title|subtitle|actionbar|chat|dialog|gamemode|deathscreen)')
for k in a['scenarios']:
    if k not in b['scenarios']: print('only in first', k); continue
    la = [norm(l) for l in a['scenarios'][k]['console'] if keep.search(l)]
    lb = [norm(l) for l in b['scenarios'][k]['console'] if keep.search(l)]
    sa, sb = set(la), set(lb)
    if sa != sb:
        print('=====', k)
        for l in sorted(sa - sb)[:15]: print('  26.3 only:', l[:240])
        for l in sorted(sb - sa)[:15]: print('  26.4 only:', l[:240])
