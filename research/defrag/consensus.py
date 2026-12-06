"""If five searches for one job find masks that differ, is the difference redundancy that can be pruned?
For least/greatest and for smaller/larger, wide.py and packs.py learned five masks each. This builds, for k = 5 to 1,
the mask of the packs that at least k of the five chose (k = 5 is what all agree on, k = 1 is everything any of them
used), on top of degree I, and asks it the three wordings of packs.py on the 4-bit file.
If the packs outside the agreed part were spare, the agreed part alone would answer. If they are alternatives, of
which some are needed, it would not, and the answers would return as k falls.
usage: python consensus.py     (run from /tmp; needs /tmp/llama and build/full.gguf; writes consensus.json)"""
import json, sys, time
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'ladder'))
from search import *
from sites import tidy
pool = json.load(open(HERE.parent/'ladder/pool.json')); index = {p['id']: i for i, p in enumerate(pool)}
WORDINGS = dict(LG=('comparison-2', 'comparison-3'), SL=('comparison-0', 'comparison-1'), HD=('arithmetic-6', 'arithmetic-7'))
asked = sorted(i for i, p in enumerate(pool) if any(p['form'] in f for f in WORDINGS.values()))
M = dict(json.load(open(HERE/'packs.json'))['masks']); W = json.load(open(HERE/'wide.json')); M.update(W['masks'])
T = dict(json.load(open(HERE/'packs.json'))['targets'], **W['targets'])
floor = set(json.load(open(HERE.parent/'ladder/ladder.json'))['rungs'][0]['packs'])          # degree I
OUT = HERE/'consensus.json'; out = json.load(open(OUT)) if OUT.exists() else {}; t0 = time.time()
lab = Lab(pool)
for w in ('LG', 'SL'):
    seeds = [set(m['packs']) for n, m in sorted(M.items(), key=lambda x: x[1]['seed']) if m['wording'] == w and m.get('share', 0.6) == 0.6]
    assert len(seeds) == 5, len(seeds)
    votes = {}
    for s in seeds:
        for k in s:
            if k[0] in 'af' and k not in floor: votes[k] = votes.get(k, 0) + 1
    for k in (5, 4, 3, 2, 1):
        key = '%s in at least %d of 5' % (w, k)
        if key in out: continue
        mask = tidy({p for p, v in votes.items() if v >= k}, floor); lab.set(mask); r = lab.eval(asked)
        exact = {pool[x['i']]['id']: round(min(x['margin']), 3) for x in r if x['exact']}
        out[key] = dict(wording=w, k=k, net_mb=round(mb(mask), 2), added_mb=round(mb(mask) - mb(floor), 2), targets=sum(q in exact for q in T[w]),
                        **{c: sum(pool[index[q]]['form'] in f for q in exact) for c, f in WORDINGS.items()})
        json.dump(out, open(OUT, 'w')); print(key, out[key], round(time.time() - t0), flush=True)
lab.close(); print('done', flush=True)
