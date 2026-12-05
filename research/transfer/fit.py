"""How well does one layer of Qwen predict one layer of Violetto? For every pair of recorded layers, fit an affine
map on nine tenths of the evidence questions and score it on the other tenth: at every position, and at the last
position alone, where every prompt has the same token and all that differs is what the model has worked out.
usage: python fit.py"""
import json, time
import numpy as np
from common import *
A = Acts(); fit = A.rows(lambda p: p['set'] == 'generic' and not held(p)); test = A.rows(held)
ends = np.array(A.start[1:]) - 1; fit_last, test_last = np.isin(np.sort(fit), ends), np.isin(np.sort(test), ends)
print('rows: fit', len(fit), 'held out', len(test), 'of which last positions', int(test_last.sum()), flush=True)
out = dict(q_states=Q_STATES, v_states=V_STATES, fvu=[], fvu_last=[], cosine=[], shuffled=[]); t0 = time.time()
rnd = np.random.default_rng(0)
for t in Q_STATES:
    X, Xt = A.Q(fit, t), A.Q(test, t); row = [[], [], [], []]
    for s in V_STATES:
        Y, Yt = A.V(fit, s), A.V(test, s); f = ridge(X, Y); H = f(Xt); m = Y.mean(0)
        cos = ((H - m) * (Yt - m)).sum(1) / (np.linalg.norm(H - m, axis=1) * np.linalg.norm(Yt - m, axis=1))
        row[0].append(round(fvu(Yt, H, m), 4)); row[1].append(round(fvu(Yt[test_last], H[test_last], Y[fit_last].mean(0)), 4))
        row[2].append(round(float(cos.mean()), 4))
        if s == 24: g = ridge(X, Y[rnd.permutation(len(Y))]); row[3].append(round(fvu(Yt, g(Xt), m), 4))   # control: the pairing destroyed
    for k, key in enumerate(('fvu', 'fvu_last', 'cosine', 'shuffled')): out[key].append(row[k])
    print('Qwen', t, 'fvu', row[0], 'last', row[1], round(time.time() - t0), flush=True)
json.dump(out, open(HERE/'fit.json', 'w'))
