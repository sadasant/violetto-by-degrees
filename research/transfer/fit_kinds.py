"""Is the map one map, or one per kind of question? (The ROSETTA paper's question, asked here.)
Fit the answer-slot map with one topic of question left out entirely, and score it on that topic. Compare with a
map that saw the topic, scored on held-out questions of it. Also the effective rank of what the two models share
at the last position: the entropy of the singular values of their cross-covariance, as in that paper.
Two finer scores. `within`: for the map that saw the topic, variance left unexplained when each form of question is
measured from its own average, so that knowing only the kind of question explains nothing. `left_out_centred`: for
the map that never saw the topic, the same score after the topic's average is removed from truth and prediction,
so that a constant offset for the unseen topic is forgiven.
usage: python fit_kinds.py"""
import json
import numpy as np
from common import *
A = Acts(); P = A.P; topic = lambda p: p['id'].split('-')[0] if p['set'] != 'generic' else next(t for t in ('comparison', 'arithmetic', 'parity', 'counting') if t in p['form'])
gen = [i for i, p in enumerate(P) if p['set'] == 'generic']; tail = lambda idx: np.concatenate([np.arange(A.start[i + 1] - 8, A.start[i + 1]) for i in idx])
last = lambda idx: np.array([A.start[i + 1] - 1 for i in idx]); out = dict(pairs={}, rank={})
for t, s in ((12, 16), (14, 24), (16, 32), (16, 40)):
    res = {}
    for name in ('comparison', 'arithmetic', 'parity', 'counting'):
        mine = [i for i in gen if topic(P[i]) == name]; test = [i for i in mine if held(P[i])]; other = [i for i in gen if topic(P[i]) != name]
        seen = [i for i in gen if not held(P[i])]; mean = A.V(last(seen), s).mean(0); Yt = A.V(last(test), s)
        f_out = ridge(A.Q(tail(other), t), A.V(tail(other), s), 1e-2); f_in = ridge(A.Q(tail(seen), t), A.V(tail(seen), s), 1e-2)
        H_out, H_in = f_out(A.Q(last(test), t)), f_in(A.Q(last(test), t))
        forms = {}
        for i in seen: forms.setdefault(P[i]['form'], []).append(i)
        fm = {k: A.V(last(v), s).mean(0) for k, v in forms.items() if any(P[i]['form'] == k for i in test)}
        order = sorted(test); M = np.stack([fm[P[i]['form']] for i in order])            # rows come back sorted by row number, which is prompt order
        res[name] = dict(n=len(test), left_out=round(fvu(Yt, H_out, mean), 3), seen=round(fvu(Yt, H_in, mean), 3),
                         within=round(float(((Yt - H_in) ** 2).sum() / ((Yt - M) ** 2).sum()), 3),
                         left_out_centred=round(float((((Yt - Yt.mean(0)) - (H_out - H_out.mean(0))) ** 2).sum() / ((Yt - Yt.mean(0)) ** 2).sum()), 3))
    out['pairs']['%d>%d' % (t, s)] = res; print('Qwen', t, 'Violetto', s, res, flush=True)
    X = A.Q(last(gen), t); Y = A.V(last(gen), s); X = X - X.mean(0); Y = Y - Y.mean(0)
    def erank(M): sv = np.linalg.svd(M, compute_uv=False); p = sv / sv.sum(); return float(np.exp(-(p * np.log(p + 1e-30)).sum()))
    out['rank']['%d>%d' % (t, s)] = dict(cross=round(erank(X.T @ Y), 1), qwen=round(erank(X.T @ X), 1), violetto=round(erank(Y.T @ Y), 1), widths=[X.shape[1], Y.shape[1]], prompts=len(gen))
    print('  effective rank', out['rank']['%d>%d' % (t, s)], flush=True)
json.dump(out, open(HERE/'fit-kinds.json', 'w'))

# ---- a map for what is left once the form is removed: each form of question (and each side of each family) is
# measured from its own average in both models, and the map is fitted on those differences at the last position.
key = lambda p: p['form'] if p['set'] == 'generic' else p['family'] + p['side']
fitp = [i for i, p in enumerate(P) if (p['set'] == 'generic' and not held(p)) or (p['set'] == 'family' and p['split'] == 'fit')]
testp = [i for i in range(len(P)) if i not in set(fitp)]; out['local'] = {}
for t, s in ((12, 16), (14, 24), (16, 32), (16, 40)):
    X, Y, Xt, Yt = A.Q(last(fitp), t), A.V(last(fitp), s), A.Q(last(testp), t), A.V(last(testp), s)
    kf = [key(P[i]) for i in sorted(fitp)]; kt = [key(P[i]) for i in sorted(testp)]; where = lambda k: [j for j, a in enumerate(kf) if a == k]
    mx = {k: X[where(k)].mean(0) for k in set(kf)}; my = {k: Y[where(k)].mean(0) for k in set(kf)}
    Xc, Yc = X - np.stack([mx[k] for k in kf]), Y - np.stack([my[k] for k in kf]); Xtc, Ytc = Xt - np.stack([mx[k] for k in kt]), Yt - np.stack([my[k] for k in kt])
    out['local']['%d>%d' % (t, s)] = dict(fit=len(fitp), test=len(testp), fvu_by_lambda={str(lam): round(float(((Ytc - ridge(Xc, Yc, lam)(Xtc)) ** 2).sum() / (Ytc ** 2).sum()), 3) for lam in (1e-2, 1e-1, 1, 10)})
    print('form removed first: Qwen', t, 'Violetto', s, out['local']['%d>%d' % (t, s)], flush=True)
json.dump(out, open(HERE/'fit-kinds.json', 'w'))
