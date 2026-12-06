"""Does Violetto hold one "take the smaller / take the larger" or one per wording? (The question of the UFO paper,
Sheppard et al. 2026, asked of states that are already recorded.)
Three families ask for the smaller or the larger thing in different words: least/greatest of three, smaller/larger of
two, half/double of one. Even/odd is the unrelated one. For each, the direction is the mean state of side b minus
side a at the last position. This prints the cosine between every pair of directions, layer by layer, for the whole
Violetto and for Qwen. A unified representation predicts that least/greatest and smaller/larger point the same way.
Needs no model.
usage: python shared.py     (run from /tmp after ../transfer/acts.py v and q)"""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'transfer'))   # the prompts, the recorded states and the loaders live there
import numpy as np
from common import *
P = prompts(); start = np.cumsum([0] + [len(p['q']) + 13 for p in P]); FAMS = ['least-greatest', 'smaller-larger', 'half-double', 'even-odd']
def directions(acts, states, site, split='fit'):
    out = {}
    for fam in FAMS:
        row = lambda i: start[i] + P[i]['word'] if site == 'word' else start[i + 1] - 1
        a = np.array([row(i) for i, p in enumerate(P) if p.get('family') == fam and p['split'] == split and p['side'] == 'a'])
        b = np.array([row(i) for i, p in enumerate(P) if p.get('family') == fam and p['split'] == split and p['side'] == 'b'])
        A, B = np.asarray(acts[a], dtype=np.float32), np.asarray(acts[b], dtype=np.float32)        # items, states, width
        out[fam] = (B.mean(0) - A.mean(0), np.sqrt(((B - B.mean(0)) ** 2).sum(-1).mean(0) + ((A - A.mean(0)) ** 2).sum(-1).mean(0)))
    return out
cos = lambda x, y: float(x @ y / (np.linalg.norm(x) * np.linalg.norm(y) + 1e-30))
PAIRS = [(a, b) for i, a in enumerate(FAMS) for b in FAMS[i + 1:]]
res = {}
for name, path, states in [('Violetto', 'acts-v.npy', V_STATES), ('Qwen', 'acts-q.npy', Q_STATES)]:
    acts = np.load(WORK/path, mmap_mode='r'); res[name] = {}
    for site in ('last', 'word'):
        d = directions(acts, states, site); e = directions(acts, states, site, 'test')
        res[name][site] = dict(states=states, pairs={'%s | %s' % (a, b): [round(cos(d[a][0][j], d[b][0][j]), 3) for j in range(len(states))] for a, b in PAIRS},
                               again={a: [round(cos(d[a][0][j], e[a][0][j]), 3) for j in range(len(states))] for a in FAMS},     # the same family measured on other items
                               size={a: [round(float(np.linalg.norm(d[a][0][j]) / d[a][1][j]), 2) for j in range(len(states))] for a in FAMS})
        print('\n%s, at the %s. Cosine between two families\' directions, by layer' % (name, site)); print('%-34s' % '' + ''.join('%6d' % s for s in states))
        for k, v in res[name][site]['pairs'].items(): print('%-34s' % k + ''.join('%6.2f' % x for x in v))
        for a in FAMS: print('%-34s' % (a + ', same family, other items') + ''.join('%6.2f' % x for x in res[name][site]['again'][a]))
json.dump(res, open(Path(__file__).resolve().parent/'shared.json', 'w'))
