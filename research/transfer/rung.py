"""The same tests as the Qwen experiment, between one ladder rung and the whole Violetto.
A rung is a site's download: the whole model with every pack outside its mask held at zero. The whole model is the
centre. Both are the same weights, so a state of one can be put into the other with no map at all: `raw`.
Stages, each stored in rung-K.json as it finishes (run again to continue):
  acts     the rung's state at every paired position of every prompt, as acts.py records the whole model's
  fit      how far the rung's state is from the whole's at the same layer, raw and through a fitted map
  steer    up: a direction measured in the rung, added to the whole. down: the whole's direction, added to the rung
  hybrid   the rung's weights below one layer and the whole's from there on, and the reverse
  finish   the eight answer positions of one model replaced by the other's state at one layer
usage: python rung.py K     (run from /tmp after acts.py v, steer.py and finish.py; K is 0 to 5, the rungs of ../ladder/ladder.json)"""
import json, sys, time
import numpy as np, torch
from tokenizers import Tokenizer
from common import *
sys.path.insert(0, str(HERE.parent/'ladder'))
from gates import Gated, load
K = int(sys.argv[1]); torch.set_num_threads(4); rnd = np.random.default_rng(K); t0 = time.time()
RUNG = json.load(open(HERE.parent/'ladder/ladder.json'))['rungs'][K]; MASK = set(RUNG['packs'])
ALL = {'a%d' % L for L in range(48)} | {'f%d-%d' % (L, g) for L in range(48) for g in range(26)}
OUT = HERE/('rung-%d.json' % K); out = json.load(open(OUT)) if OUT.exists() else dict(rung=K, net_mb=RUNG['net_mb'], packs=len(MASK))
def save(): json.dump(out, open(OUT, 'w'))
def log(*a): print(*a, round(time.time() - t0), flush=True)
P = prompts(); FAM = json.load(open(HERE/'prompts.json'))['families']; start = np.cumsum([0] + [len(p['q']) + 13 for p in P])
tokv = Tokenizer.from_file('/tmp/qwen/violetto-tok/tokenizer.json'); want = lambda p: tokv.encode(p['answer'], add_special_tokens=False).ids[0]
g = Gated(load()); model = g.model
def use(packs):
    """Which weights run: the rung's, the whole model's, or a mix chosen layer by layer."""
    g.set(packs); g.attn.requires_grad_(False); g.ffn.requires_grad_(False)
def mix(below, above, L): return {p for p in below if int(p[1:].split('-')[0]) < L} | {p for p in above if int(p[1:].split('-')[0]) >= L}
run = lambda idx, edit=None: first_tokens(model, P, idx, edit)

# ---- acts
ACTS = WORK/('acts-r%d.npy' % K)
if 'top' not in out:
    use(MASK); acts = np.lib.format.open_memmap(ACTS, 'w+', np.float32, (int(start[-1]), len(V_STATES), 1280)); top = {}; done = 0
    with torch.no_grad():
        for idx, ids, lens in batches(P, ids_v, 16):
            r = model.model(input_ids=torch.from_numpy(ids), output_hidden_states=True, use_cache=False, return_dict=True)
            lg = model._softcapped_logits(r.last_hidden_state[torch.arange(len(idx)), torch.tensor(lens) - 1])
            h = torch.stack([r.hidden_states[s] for s in V_STATES], 2)
            for b, i in enumerate(idx): acts[start[i]:start[i + 1]] = h[b, rows_v(len(P[i]['q']))].numpy(); top[P[i]['id']] = int(lg[b].argmax())
            done += len(idx)
            if done % 160 == 0: log('acts', done)
    acts.flush(); del acts; out['top'] = top; save()
whole = np.load(WORK/'acts-v.npy', mmap_mode='r'); rung = np.load(ACTS, mmap_mode='r'); top_w = json.load(open(WORK/'acts-v.json'))['top']; top_r = out['top']
W = lambda rows, s: np.asarray(whole[np.sort(rows), V_STATES.index(s)], dtype=np.float32)
R = lambda rows, s: np.asarray(rung[np.sort(rows), V_STATES.index(s)], dtype=np.float32)
gen = [i for i, p in enumerate(P) if p['set'] == 'generic']; span = lambda idx: np.concatenate([np.arange(start[i], start[i + 1]) for i in idx])
tail = lambda idx: np.concatenate([np.arange(start[i + 1] - 8, start[i + 1]) for i in idx]); last = lambda idx: np.array([start[i + 1] - 1 for i in idx])
topic = lambda p: next(t for t in ('comparison', 'arithmetic', 'parity', 'counting') if t in p['form'])
right = {i: want(p) for i, p in enumerate(P)}
out['right'] = dict(generic=dict(rung=sum(top_r[P[i]['id']] == right[i] for i in gen), whole=sum(top_w[P[i]['id']] == right[i] for i in gen),
                                 same=sum(top_r[P[i]['id']] == top_w[P[i]['id']] for i in gen), of=len(gen)))

# ---- fit: the rung's state against the whole's at the same layer
if 'fit' not in out:
    seen = [i for i in gen if not held(P[i])]; test = [i for i in gen if held(P[i])]; fit = {}
    for s in V_STATES:
        Y, Yt, X, Xt = W(span(seen), s), W(span(test), s), R(span(seen), s), R(span(test), s); m = Y.mean(0); f = ridge(X, Y)
        cos = ((Xt - X.mean(0)) * (Yt - m)).sum(1) / (np.linalg.norm(Xt - X.mean(0), axis=1) * np.linalg.norm(Yt - m, axis=1) + 1e-30)
        r = dict(all_raw=fvu(Yt, Xt, m), all_map=fvu(Yt, f(Xt), m), cosine=float(cos.mean()), length=float(np.linalg.norm(Xt, axis=1).mean() / np.linalg.norm(Yt, axis=1).mean()))
        Y, X = W(tail(seen), s), R(tail(seen), s); Yl, Xl = W(last(test), s), R(last(test), s); ml = W(last(seen), s).mean(0); f = ridge(X, Y, 1e-2)
        forms = {}
        for i in seen: forms.setdefault(P[i]['form'], []).append(i)
        fm = {k: W(last(v), s).mean(0) for k, v in forms.items()}; M = np.stack([fm[P[i]['form']] for i in sorted(test)])
        r.update(last_raw=fvu(Yl, Xl, ml), last_map=fvu(Yl, f(Xl), ml), within_raw=float(((Yl - Xl) ** 2).sum() / ((Yl - M) ** 2).sum()),
                 within_map=float(((Yl - f(Xl)) ** 2).sum() / ((Yl - M) ** 2).sum()), left_out={})
        for name in ('comparison', 'arithmetic', 'parity', 'counting'):                 # a map that never saw one topic, scored on it
            other = [i for i in seen if topic(P[i]) != name]; mine = [i for i in test if topic(P[i]) == name]
            r['left_out'][name] = fvu(W(last(mine), s), ridge(R(tail(other), s), W(tail(other), s), 1e-2)(R(last(mine), s)), ml)
        fit[str(s)] = r; log('fit', s, {k: round(v, 3) for k, v in r.items() if k != 'left_out'}, {k: round(v, 2) for k, v in r['left_out'].items()})
    out['fit'] = fit; save()

# ---- steer
by_id = {p['id']: i for i, p in enumerate(P)}; CELLS = json.load(open(HERE/'steer.json'))['transfer']
def pairs(fam, split, top):
    """Items where this model alone gives the right first token on both sides, and the two differ."""
    res = []
    for i, p in enumerate(P):
        if p.get('family') == fam and p['split'] == split and p['side'] == 'a':
            j = by_id[p['id'][:-1] + 'b']
            if top[p['id']] == right[i] and top[P[j]['id']] == right[j] and right[i] != right[j]: res.append((i, j))
    return res
def site_row(i, site): return start[i] + P[i]['word'] if site == 'word' else start[i + 1] - 1
def site_pos(i, site): return 30 + P[i]['word'] if site == 'word' else len(ids_v(P[i]['q'])) - 1
def means(fam, site, s, get):
    side = lambda x: np.array([site_row(i, site) for i, p in enumerate(P) if p.get('family') == fam and p['split'] == 'fit' and p['side'] == x])
    return get(side('a'), s).mean(0), get(side('b'), s).mean(0)
def steer(site, s, vec, alpha, sign, items, top):
    src = [(a, b) if sign > 0 else (b, a) for a, b in items]; vecs = vec if isinstance(vec, dict) else {i: vec for i, _ in src}
    tops, _ = run([i for i, _ in src], (s, {i: ([site_pos(i, site)], sign * alpha * vecs[i]) for i, _ in src}, False))
    r = dict(steered=0, unchanged=0, other=0)
    for i, j in src: r['steered' if tops[i] == top[P[j]['id']] else 'unchanged' if tops[i] == top[P[i]['id']] else 'other'] += 1
    return r
def noise(items, length):
    v = {}
    for a, b in items:
        for i in (a, b): x = rnd.standard_normal(1280).astype(np.float32); v[i] = x * length / np.linalg.norm(x)
    return v
cos = lambda x, y: float(x @ y / (np.linalg.norm(x) * np.linalg.norm(y) + 1e-30))
def sweep(name, vecs, site, s, items, top, res):
    for al in (1, 3):
        for k, v in vecs.items():
            both = [steer(site, s, v, al, sign, items, top) for sign in (+1, -1)]
            res['%s x%d' % (k, al)] = {c: both[0][c] + both[1][c] for c in both[0]}
    log(name, {k: v['steered'] for k, v in res.items()}, 'of', 2 * len(items))
out.setdefault('up', {}); out.setdefault('down', {})
for fam, sites in CELLS.items():
    for site, cell in sites.items():
        key = '%s %s' % (fam, site); s = cell['state']
        wa, wb = means(fam, site, s, W); ra, rb = means(fam, site, s, R); own, raw = wb - wa, rb - ra
        if key not in out['up']:                                                    # the rung's direction, added to the whole model
            forms = set(FAM[fam]['forms']); seen = [i for i in gen if not held(P[i])]
            w = seen + [i for i, p in enumerate(P) if p.get('family') == fam and p['split'] == 'fit']; wo = [i for i in seen if P[i]['form'] not in forms]
            f = {'saw': ridge(R(span(w), s), W(span(w), s)), 'never saw': ridge(R(span(wo), s), W(span(wo), s))}
            vec = {'own': own, 'raw': raw, **{k: f[k](rb[None])[0] - f[k](ra[None])[0] for k in f}}
            items = pairs(fam, 'test', top_w)[:30]; vec['random'] = noise(items, np.linalg.norm(raw)); res = {}
            use(ALL); sweep('up ' + key, vec, site, s, items, top_w, res)
            out['up'][key] = dict(state=s, items=len(items), length={k: float(np.linalg.norm(v)) for k, v in vec.items() if k != 'random'},
                                  cosine_with_own={k: cos(v, own) for k, v in vec.items() if k not in ('own', 'random')}, results=res); save()
        if key not in out['down']:                                                  # the whole model's direction, added to the rung
            items = pairs(fam, 'test', top_r)[:30]; res = {}
            if len(items) >= 4: use(MASK); sweep('down ' + key, {'whole': own, 'rung': raw, 'random': noise(items, np.linalg.norm(own))}, site, s, items, top_r, res)
            out['down'][key] = dict(state=s, items=len(items), results=res); save()

# ---- hybrid: one model's weights below a layer, the other's from there on
test = sorted((i for i in gen if int(P[i]['id'].split('-')[-1]) % 5 == 0), key=lambda i: len(P[i]['q']))
tw = {i: top_w[P[i]['id']] for i in test}; tr = {i: top_r[P[i]['id']] for i in test}; differ = [i for i in test if tw[i] != tr[i]]
def tally(tops): return dict(whole=sum(tops[i] == tw[i] for i in test), rung=sum(tops[i] == tr[i] for i in test), right=sum(tops[i] == right[i] for i in test),
                             where_they_differ=dict(whole=sum(tops[i] == tw[i] for i in differ), rung=sum(tops[i] == tr[i] for i in differ),
                                                    other=sum(tops[i] not in (tw[i], tr[i]) for i in differ)))
out['test'] = dict(prompts=len(test), disagree=len(differ), rung_right=sum(tr[i] == right[i] for i in test), whole_right=sum(tw[i] == right[i] for i in test))
out.setdefault('hybrid', {})
for L in (8, 16, 24, 32, 40):
    for name, packs in (('rung below, whole from', mix(MASK, ALL, L)), ('whole below, rung from', mix(ALL, MASK, L))):
        key = '%s %d' % (name, L)
        if key in out['hybrid']: continue
        use(packs); out['hybrid'][key] = tally(run(test)[0]); save(); log('hybrid', key, out['hybrid'][key])

# ---- finish: the eight answer positions of one model replaced by the other's state, with no map
pos = lambda i: list(range(len(ids_v(P[i]['q'])) - 8, len(ids_v(P[i]['q'])))); out.setdefault('finish', {})
for s in (24, 28, 32, 36, 40):
    for name, packs, get in (('rung into whole', ALL, R), ('whole into rung', MASK, W)):
        key = '%s %d' % (name, s)
        if key in out['finish']: continue
        use(packs); out['finish'][key] = tally(run(test, (s, {i: (pos(i), get(np.arange(start[i + 1] - 8, start[i + 1]), s)) for i in test}, True))[0]); save()
        log('finish', key, out['finish'][key])
log('done')
