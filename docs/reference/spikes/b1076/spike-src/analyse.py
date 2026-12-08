# B900 spike: reads the tracer's output (one folder a case, one file a place and turn) and
#  - builds each run's tick-by-tick trace: the last state of every block changed in a tick, comparator outputs, container
#    totals and entity counts at the end of the tick (the "trace" the engine must play);
#  - compares the eight runs of a case (two places, four turns): the same trace (tick-level) and the same order of changes
#    inside each tick (intra-tick);
#  - writes results/traces/<case>.json (the first run's trace and the comparison) for each case.
# Usage: python3 analyse.py <tracer-out-dir> <results-dir> <target-label> [--print case ...]
import glob, json, os, sys


def trace(run):
    ticks = {}
    for t, phase, kind, pos, data in run['events']:
        if kind in ('ph', 'sched', 'tick', 'bev', 'brun', 'used', 'probe'):
            continue
        tk = ticks.setdefault(t, {})
        if kind == 'set':
            tk[f'{pos[0]},{pos[1]},{pos[2]}'] = data
        elif kind == 'out':
            tk[f'out {pos[0]},{pos[1]},{pos[2]}'] = data
        elif kind in ('inv', 'ent'):
            tk[kind] = data
        elif kind == 'cmd':
            tk.setdefault('cmd', []).append(data)
        elif kind == 'step':
            tk.setdefault('step', []).append(json.loads(data)['do'])
    # drop sets that end the tick at the state they started it in is not done: the game sent both
    return {str(t): ticks[t] for t in sorted(ticks)}


def blocks_only(tr):
    return {t: {k: v for k, v in tk.items() if k != 'ent'} for t, tk in tr.items() if any(k != 'ent' for k in tk)}


def state_at(tr, pos, tick):
    key = f'{pos[0]},{pos[1]},{pos[2]}'
    st = None
    for t, tk in tr.items():
        if int(t) > tick:
            break
        if key in tk:
            st = tk[key]
    return st


def check(tr, expect):
    out = []
    for tick, pos, text in expect:
        st = state_at(tr, pos, tick) or ''
        ok = (text[1:] not in st) if text.startswith('!') else (text in st)
        out.append({'tick': tick, 'pos': pos, 'want': text, 'got': st.replace('minecraft:', ''), 'ok': ok})
    return out


def order(run):
    return [(t, kind, tuple(pos) if pos else None, data if kind != 'probe' else None) for t, phase, kind, pos, data in run['events']
            if kind in ('set', 'out', 'brun', 'tick', 'cmd')]


def extras(run):
    out = {'probes': [], 'sched': [], 'brun': [], 'cmd': [], 'used': []}
    for t, phase, kind, pos, data in run['events']:
        if kind == 'probe':
            out['probes'].append([t, data])
        elif kind == 'sched':
            out['sched'].append([t, phase, pos, data])
        elif kind == 'brun':
            out['brun'].append([t, pos, data])
        elif kind == 'cmd':
            out['cmd'].append([t, phase, data])
        elif kind == 'used':
            out['used'].append([t, data])
    return out


CASES = {}


def main():
    src, res, label = sys.argv[1], sys.argv[2], sys.argv[3]
    if os.environ.get('B900_CASES'):
        CASES.update({c['name']: c for c in json.load(open(os.environ['B900_CASES']))['cases']})
    show = sys.argv[sys.argv.index('--print') + 1:] if '--print' in sys.argv else []
    os.makedirs(f'{res}/traces', exist_ok=True)
    summary = {}
    for d in sorted(glob.glob(f'{src}/*/')):
        name = os.path.basename(d.rstrip('/'))
        runs = {os.path.basename(f)[:-5]: json.load(open(f)) for f in sorted(glob.glob(f'{d}*.json'))}
        traces = {k: trace(v) for k, v in runs.items()}
        orders = {k: order(v) for k, v in runs.items()}
        first = sorted(runs)[0]
        same = [k for k in runs if traces[k] == traces[first]]
        diff = [k for k in runs if traces[k] != traces[first]]
        same_order = [k for k in runs if orders[k] == orders[first]]
        same_blocks = [k for k in runs if blocks_only(traces[k]) == blocks_only(traces[first])]
        expect = CASES.get(name, {}).get('showroom', {}).get('expect')
        checks = {k: check(traces[k], expect) for k in runs} if expect else {}
        works = all(c['ok'] for k in checks for c in checks[k]) if expect else None
        detail = {}
        for k in diff:
            a, b2 = traces[first], traces[k]
            ts = sorted(set(a) | set(b2), key=int)
            for t in ts:
                if a.get(t) != b2.get(t):
                    keys = sorted(set(a.get(t, {})) | set(b2.get(t, {})))
                    detail[k] = {'first_tick': int(t), 'keys': [x for x in keys if a.get(t, {}).get(x) != b2.get(t, {}).get(x)][:8],
                                 'a': {x: a.get(t, {}).get(x) for x in keys if a.get(t, {}).get(x) != b2.get(t, {}).get(x)},
                                 'b': {x: b2.get(t, {}).get(x) for x in keys if a.get(t, {}).get(x) != b2.get(t, {}).get(x)}}
                    break
        summary[name] = {'runs': len(runs), 'same_trace': len(same), 'same_blocks': len(same_blocks), 'differs': diff, 'same_intra_tick_order': len(same_order),
                         'expect_ok': works,
                         'ticks_recorded': runs[first]['ticks'], 'last_change': max([int(t) for t in traces[first]] or [0])}
        out = {'case': name, 'target': label, 'run': first, 'comparison': summary[name], 'differences': detail,
               'checks': checks.get(first), 'failed_checks': {k: [c for c in v if not c['ok']] for k, v in checks.items() if any(not c['ok'] for c in v)},
               'trace': traces[first], 'extras': extras(runs[first])}
        json.dump(out, open(f'{res}/traces/{name}.{label}.json', 'w'), indent=None, separators=(',', ':'))
        if name in show or 'all' in show:
            print(f'== {name} ({label}) run {first}: {summary[name]}')
            for t, tk in traces[first].items():
                print(f'  t={t}: ' + '; '.join(f'{k}={v}' for k, v in tk.items()))
            ex = extras(runs[first])
            for k in ('probes', 'sched', 'brun', 'cmd'):
                if ex[k]:
                    print(f'  {k}: {ex[k][:40]}')
            if detail:
                print('  differences:', json.dumps(detail)[:1500])
    json.dump(summary, open(f'{res}/summary-{label}.json', 'w'), indent=1)
    for k, v in summary.items():
        flag = '' if not v['differs'] else '  <-- differs: ' + ','.join(v['differs'])
        e = '' if v['expect_ok'] is None else (' works' if v['expect_ok'] else ' FAILS')
        print(f'{k:28s} runs={v["runs"]} same={v["same_trace"]} blocks={v["same_blocks"]} order={v["same_intra_tick_order"]} last={v["last_change"]}{e}{flag}')


if __name__ == '__main__':
    main()
