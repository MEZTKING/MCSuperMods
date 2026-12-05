# Starts one version's server with the b880 pack and prints load problems (functions, registries, dialogs).
import re, sys, time, srv
v = sys.argv[1]
s = srv.Server(v, packs={'b880': f'{srv.S}/packs/{v}/b880'})
print('start', s.start_seconds)
for l in s.startup:
    if re.search(r'ERROR|WARN|Failed|Couldn|Unknown|missed|LOAD|Not a|Invalid|Parsing', l) and 'Can\'t keep up' not in l:
        print(l[:900])
time.sleep(1)
if s.p.poll() is None:
    print(s.cmd('datapack list enabled'))
    s.stop()
