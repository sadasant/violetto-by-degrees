"""The same grid as fit.py, with the map fitted only on the eight positions of "The final answer is \\(\\boxed{".
Those tokens are the same in every prompt, so nothing can be explained by which token is there: the map has to carry
what the models have worked out. Scored at the last position of held-out questions, like fit.py's second table.
usage: python fit_tail.py"""
import json
import numpy as np
from common import *
A = Acts(); gen = lambda p: p['set'] == 'generic'
tail = lambda keep: np.concatenate([np.arange(A.start[i + 1] - 8, A.start[i + 1]) for i, p in enumerate(A.P) if keep(p)])
fit = tail(lambda p: gen(p) and not held(p)); test = np.array([A.start[i + 1] - 1 for i, p in enumerate(A.P) if held(p)])
fit_last = np.isin(fit, np.array(A.start[1:]) - 1); out = dict(q_states=Q_STATES, v_states=V_STATES, fvu_last=[])
print('rows: fit', len(fit), 'held out', len(test), flush=True)
for t in Q_STATES:
    X, Xt = A.Q(fit, t), A.Q(test, t); row = []
    for s in V_STATES:
        Y, Yt = A.V(fit, s), A.V(test, s); f = ridge(X, Y, 1e-2); row.append(round(fvu(Yt, f(Xt), Y[fit_last].mean(0)), 4))
    out['fvu_last'].append(row); print('Qwen', t, row, flush=True)
json.dump(out, open(HERE/'fit-tail.json', 'w'))
