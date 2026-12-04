"""Turn the ladder search result into the bank spec: which questions each degree lists."""
import json, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
CAP, FLOOR = int(sys.argv[1]) if len(sys.argv) > 1 else 24, 0.15
state = json.loads((HERE/'ladder.json').read_text()); pool = json.loads((HERE/'pool.json').read_text()); by = {p['id']: p for p in pool}
rungs = [r for r in state['rungs'] if r.get('degree') != 5]   # the union with degree V is the complete network already; the packer adds the complete model
taken, spec = set(), dict(rungs=[])
def pick(cands, n):
    """Spread over question forms, sturdiest first."""
    forms = {}
    for q, m in sorted(cands, key=lambda x: -x[1]): forms.setdefault(by[q]['form'], []).append(q)
    out, depth = [], 0
    while len(out) < n and any(len(f) > depth for f in forms.values()):
        for f in sorted(forms):
            if len(forms[f]) > depth and len(out) < n: out.append(forms[f][depth])
        depth += 1
    return out
for r in rungs:
    first = [q for q in r['targets'] if q in r['exact'] and q not in taken]
    cands = [(q, m) for q, m in r['exact'].items() if q not in taken and q not in first and m >= FLOOR]
    qs = first[:CAP] + pick(cands, CAP - len(first[:CAP])); taken |= set(qs)
    spec['rungs'].append(dict(packs=r['packs'], questions=qs))
    print('degree', len(spec['rungs']), r['net_mb'], 'MB network;', len(r['exact']), 'exact natively;', len(qs), 'listed', flush=True)
rest = [(p['id'], p['full_margin'] or 1) for p in pool if p['id'] not in taken]
spec['top'] = pick(rest, CAP)
json.dump(spec, open(HERE/'spec.json', 'w')); print('complete model:', len(spec['top']), 'listed; total', len(taken) + len(spec['top']))
