"""Does a direction found in Qwen steer Violetto?
A family is a pair of questions that differ in one word and ask for opposite things ("Take the least ..." and
"Take the greatest ..."). The direction is the mean difference between the two sides at one layer and one site:
the word itself, or the last position, where the answer is about to be written. Added to Violetto while it reads
side a, does it give side b's answer?
  native   the direction measured in Violetto itself
  with     measured in Qwen and carried over by a map fitted on text that includes this family
  without  the same, with a map that never saw this family's wording in either model
  random   a random direction as long as the carried one (the paper's control)
Stage 1 sweeps the native direction over layers. Stage 2 runs all four where the native one works latest.
Stage 3 replaces a whole layer of Violetto with Qwen's, carried over, and counts the answers that survive.
usage: python steer.py     (run from /tmp, after acts.py v, acts.py q and fit.py)"""
import json, time
import numpy as np, torch
from tokenizers import Tokenizer
from common import *
torch.set_num_threads(4); rnd = np.random.default_rng(1)
A = Acts(); P = A.P; FAM = json.load(open(HERE/'prompts.json'))['families']; FIT = json.load(open(HERE/'fit.json'))
tokv = Tokenizer.from_file('/tmp/qwen/violetto-tok/tokenizer.json'); t0 = time.time()
model = violetto()
best_q = {s: Q_STATES[int(np.argmin([row[j] for row in FIT['fvu']]))] for j, s in enumerate(V_STATES)}   # the Qwen layer that predicts each Violetto layer best

run = lambda idx, edit=None: first_tokens(model, P, idx, edit)     # first answer token and log-probabilities; edit = (state, {prompt: (positions, vectors)}, replace)

# ---- which items can be scored: Violetto alone gives the right first token on both sides, and the two differ
by_id = {p['id']: i for i, p in enumerate(P)}; native_top = {i: A.top_v[p['id']] for i, p in enumerate(P)}
want = lambda p: tokv.encode(p['answer'], add_special_tokens=False).ids[0]      # the first token of the right answer: a digit, or yes, or no
def pairs(fam, split):
    out = []
    for i, p in enumerate(P):
        if p.get('family') == fam and p['split'] == split and p['side'] == 'a':
            j = by_id[p['id'][:-1] + 'b']
            if native_top[i] == want(p) and native_top[j] == want(P[j]) and native_top[i] != native_top[j]: out.append((i, j))
    return out
def site_pos(i, site): return 30 + P[i]['word'] if site == 'word' else len(ids_v(P[i]['q'])) - 1
def means(fam, site, s, model_):
    """Mean activation of each side at one site, over the items the direction is measured on."""
    ra = np.array([A.site(i, site) for i, p in enumerate(P) if p.get('family') == fam and p['split'] == 'fit' and p['side'] == 'a'])
    rb = np.array([A.site(i, site) for i, p in enumerate(P) if p.get('family') == fam and p['split'] == 'fit' and p['side'] == 'b'])
    get = A.V if model_ == 'v' else A.Q
    return get(ra, s).mean(0), get(rb, s).mean(0)
def steer(fam, site, s, vec, alpha, sign, items):
    """Add alpha * vec while Violetto reads one side; count answers that became the other side's, stayed, or broke."""
    src = [(a, b) if sign > 0 else (b, a) for a, b in items]
    vecs = vec if isinstance(vec, dict) else {i: vec for i, _ in src}
    tops, _ = run([i for i, _ in src], (s, {i: ([site_pos(i, site)], sign * alpha * vecs[i]) for i, _ in src}, False))
    r = dict(steered=0, unchanged=0, other=0)
    for i, j in src: r['steered' if tops[i] == native_top[j] else 'unchanged' if tops[i] == native_top[i] else 'other'] += 1
    return r

out = dict(best_q={str(k): v for k, v in best_q.items()}, usable={}, sweep={}, transfer={}, vectors={}, swap={})
save = lambda: json.dump(out, open(HERE/'steer.json', 'w'))
for fam in FAM:
    out['usable'][fam] = dict(fit=len(pairs(fam, 'fit')), test=len(pairs(fam, 'test')), of=sum(p.get('family') == fam and p['split'] == 'test' for p in P) // 2,
                              qwen_right=sum(A.top_q[p['id']] == want(p) for p in P if p.get('family') == fam), qwen_of=sum(p.get('family') == fam for p in P))
print('usable', out['usable'], flush=True)

# ---- stage 1: the native direction at every recorded layer, on 16 test items
FAMS = [fam for fam in FAM if out['usable'][fam]['test'] >= 8]            # a family Violetto cannot answer on both sides cannot be scored
for fam in FAMS:
    items = pairs(fam, 'test')[:16]; out['sweep'][fam] = {}
    for site in ('word', 'last'):
        out['sweep'][fam][site] = {}
        for s in V_STATES:
            ma, mb = means(fam, site, s, 'v')
            out['sweep'][fam][site][str(s)] = {str(al): steer(fam, site, s, mb - ma, al, +1, items)['steered'] / len(items) for al in (1, 3)}
            print('sweep', fam, site, s, out['sweep'][fam][site][str(s)], round(time.time() - t0), flush=True)
        save()

# ---- stage 2: at the last layer where the native direction still works, compare the four directions
def maps(fam, s):
    forms = set(FAM[fam]['forms']); t = best_q[s]
    w = A.rows(lambda p: (p['set'] == 'generic' and not held(p)) or (p.get('family') == fam and p['split'] == 'fit'))
    wo = A.rows(lambda p: p['set'] == 'generic' and not held(p) and p['form'] not in forms)
    return {'with': ridge(A.Q(w, t), A.V(w, s)), 'without': ridge(A.Q(wo, t), A.V(wo, s))}
cos = lambda x, y: float(x @ y / (np.linalg.norm(x) * np.linalg.norm(y)))
for fam in FAMS:
    out['transfer'][fam] = {}; out['vectors'][fam] = {}; items = pairs(fam, 'test')[:30]
    for site in ('word', 'last'):
        sw = out['sweep'][fam][site]; rate = {s: max(sw[str(s)].values()) for s in V_STATES}
        good = [s for s in V_STATES if rate[s] >= 0.75]; s = max(good) if good else max(V_STATES, key=lambda x: rate[x])
        f = maps(fam, s); ma, mb = means(fam, site, s, 'v'); qa, qb = means(fam, site, best_q[s], 'q')
        vec = dict(native=mb - ma, **{k: f[k](qb[None])[0] - f[k](qa[None])[0] for k in f})
        out['vectors'][fam][site] = dict(state=s, qwen_state=best_q[s], norm={k: float(np.linalg.norm(v)) for k, v in vec.items()},
                                         cosine_with_native={k: cos(vec[k], vec['native']) for k in f})
        res = {}
        for al in (1, 3):
            for sign, name in ((+1, 'a>b'), (-1, 'b>a')):
                noise = {}
                for a, b in items:
                    g = rnd.standard_normal(len(vec['native'])).astype(np.float32); noise[a if sign > 0 else b] = sign * g * np.linalg.norm(vec['without']) / np.linalg.norm(g)
                for k, v in list(vec.items()) + [('random', noise)]:
                    res['%s x%d %s' % (k, al, name)] = steer(fam, site, s, v, al, sign, items)
                    print('transfer', fam, site, s, '%s x%d %s' % (k, al, name), res['%s x%d %s' % (k, al, name)], round(time.time() - t0), flush=True)
        out['transfer'][fam][site] = dict(state=s, native_rate=rate[s], items=len(items), results=res); save()

# ---- stage 3: replace one whole layer of Violetto, at every position after the system prompt, with Qwen carried over
test = sorted((i for i, p in enumerate(P) if held(p)), key=lambda i: len(P[i]['q'])); base_top, base_lp = run(test)
fit_rows = A.rows(lambda p: p['set'] == 'generic' and not held(p))
for s in (4, 12, 20, 28, 36, 44):
    t = best_q[s]; f = ridge(A.Q(fit_rows, t), A.V(fit_rows, s)); mean = A.V(fit_rows, s).mean(0); res = {}
    for name in ('carried', 'mean'):
        what = {}
        for i in test:
            n = len(P[i]['q']); r = np.arange(A.start[i], A.start[i + 1])
            what[i] = (rows_v(n), f(A.Q(r, t)) if name == 'carried' else np.tile(mean, (len(r), 1)))
        tops, lp = run(test, (s, what, True))
        res[name] = dict(same=sum(tops[i] == base_top[i] for i in test), of=len(test),
                         kl=float(np.mean([(base_lp[i].exp() * (base_lp[i] - lp[i])).sum().item() for i in test])))
    out['swap'][str(s)] = dict(qwen_state=t, **res); print('swap', s, out['swap'][str(s)], round(time.time() - t0), flush=True); save()
print('done', flush=True)
