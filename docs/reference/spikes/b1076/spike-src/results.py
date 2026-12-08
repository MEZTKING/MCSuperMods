"""Writes results/<target>/cases-<subject>.json and traces-<subject>.json from the tracer's analysed runs.

usage: python3 results.py <cases.json> <res dir 26.3> <res dir 26.4> <results dir>
The traces are the first run's (place 0, turn 0) block trace in expectations.json's format: positions relative to the
case's origin, ids without `minecraft:`, properties sorted, from the build (tick -20) on; entities, inventories and
comparator outputs are left out. Each case in cases-<subject>.json carries `measured` per target: how many of its runs
(two places, four turns; two turns for a case with `variants`) gave the same block trace.
"""
import json, os, re, sys

cases_file, res3, res4, outdir = sys.argv[1:5]
cases = json.load(open(cases_file))['cases']
RES = {'mc-26.3': (res3, '26.3'), 'mc-26.4': (res4, '26.4')}


def norm(state):
    s = state.replace('minecraft:', '')
    m = re.match(r'^([^\[]+)\[(.*)\]$', s)
    if not m:
        return s
    props = sorted(m.group(2).split(','))
    return f'{m.group(1)}[{",".join(props)}]'


def trace_of(d):
    out = {}
    for t, tk in d['trace'].items():
        row = {k: norm(v) for k, v in tk.items() if re.fullmatch(r'-?\d+,-?\d+,-?\d+', k)}
        if row:
            out[t] = dict(sorted(row.items()))
    return dict(sorted(out.items(), key=lambda kv: int(kv[0])))


subjects = sorted({c['subject'] for c in cases})
for target, (res, tg) in RES.items():
    os.makedirs(f'{outdir}/{target}', exist_ok=True)
    for subject in subjects:
        cs, traces = [], {}
        for c in cases:
            if c['subject'] != subject:
                continue
            d = json.load(open(f'{res}/traces/{c["name"]}.{tg}.json'))
            cmp = d['comparison']
            c2 = dict(c)
            c2['measured'] = {'runs': cmp['runs'], 'sameBlockTrace': cmp['same_blocks'], 'sameTrace': cmp['same_trace'],
                              'placeSensitive': cmp['same_blocks'] != cmp['runs']}
            cs.append(c2)
            traces[c['name']] = {'end': cmp['last_change'], 'trace': trace_of(d)}
        json.dump({'about': f'B1076 cases of the subject "{subject}" in the parity fixture\'s case format 1 '
                            '(fixtures/redstone-parity/README.md), from spike-src/cases.py; group "B1076". `variants` '
                            '(when present) names the [place, turn] runs the tracer made; `measured` is this target\'s '
                            'result over those runs.',
                   'format': 1, 'cases': cs}, open(f'{outdir}/{target}/cases-{subject}.json', 'w'), indent=1, sort_keys=True)
        json.dump({'about': f'B1076 traces of the subject "{subject}" on {target}, measured by the B900 tracer with the '
                            'B1076 additions on a dedicated server (first run: place (8, 4, 8), turn 0), in '
                            'fixtures/redstone-parity/expectations.json\'s format; B1086 re-records them through '
                            'RedstoneParityTest.',
                   'format': 1, 'targets': {target: traces}}, open(f'{outdir}/{target}/traces-{subject}.json', 'w'),
                  indent=1, sort_keys=True)
        print(target, subject, len(cs))
