"""Print the tables of the pack measurement from packs.json. Needs no model.
usage: python packs_report.py"""
import json
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent; LADDER = HERE.parent/'ladder'; CUT = 32
S = json.load(open(HERE/'packs.json')); pool = json.load(open(LADDER/'pool.json')); by = {p['id']: p for p in pool}
SIZES = json.load(open(LADDER/'sizes.json'))['packs']; rung0 = json.load(open(LADDER/'ladder.json'))['rungs'][0]; floor = set(rung0['packs'])
WORDINGS = dict(LG=('comparison-2', 'comparison-3'), SL=('comparison-0', 'comparison-1'), HD=('arithmetic-6', 'arithmetic-7'))
NAMES = dict(LG='least/greatest', SL='smaller/larger', HD='half/double')
total = {w: sum(p['form'] in f for p in pool) for w, f in WORDINGS.items()}
layer = lambda k: int(k[1:].split('-')[0])
def mb(packs, lo=0, hi=48): return sum(SIZES[k] for k in packs if k != 'core' and lo <= layer(k) < hi) / 1e6
def count(exact): return {w: sum(by[q]['form'] in f for q in exact) for w, f in WORDINGS.items()}
def answers(label, size, exact, targets=None):
    c = count(exact); kept = '' if targets is None else '%d of %d' % (sum(q in exact for q in targets), len(targets))
    print('| %s | %.1f | %s | %d | %d | %d | %d |' % (label, size, kept, c['LG'], c['SL'], c['HD'], len(exact)))

M = S['masks']
print('What each mask answers on the 4-bit file. The pool has %d least/greatest, %d smaller/larger and %d half/double questions, %d in all' % (total['LG'], total['SL'], total['HD'], len(pool)))
print('| Mask | Network MB | Its own 20 targets | least/greatest | smaller/larger | half/double | Whole pool |'); print('|---|---|---|---|---|---|---|')
answers('degree I, which every mask contains', rung0['net_mb'], rung0['exact'] if not isinstance(rung0['exact'], int) else [])
for name, m in M.items():
    answers('%s, learned for %s, seed %d' % (name, NAMES[m['wording']], m['seed']), m['net_mb'], m['exact'], S['targets'][m['wording']])

print('\nMegabytes two masks have in common, counting only what each adds to degree I')
OUTSIDE = sum(v for k, v in SIZES.items() if k[0] in 'afd' and k not in floor) / 1e6        # network megabytes a mask can add to degree I
print('(by chance: what two random picks of those sizes from the %.0f MB outside degree I would share)' % OUTSIDE)
print('| Pair | First adds | Second adds | In common | By chance | Below layer %d: first, second, common | From layer %d: first, second, common |' % (CUT, CUT)); print('|---|---|---|---|---|---|---|')
for a, b in [('LG', 'LG2'), ('SL', 'SL2'), ('LG', 'SL'), ('LG2', 'SL2'), ('LG', 'SL2'), ('LG2', 'SL'), ('LG', 'HD'), ('SL', 'HD')]:
    if a not in M or b not in M: continue
    x, y = set(M[a]['packs']) - floor, set(M[b]['packs']) - floor; both = x & y
    part = lambda lo, hi: '%.0f, %.0f, %.0f (%.0f%% of the smaller)' % (mb(x, lo, hi), mb(y, lo, hi), mb(both, lo, hi), 100 * mb(both, lo, hi) / max(1e-9, min(mb(x, lo, hi), mb(y, lo, hi))))
    print('| %s and %s | %.0f | %.0f | %.0f (%.0f%% of the smaller) | %.0f%% | %s | %s |' % (a, b, mb(x), mb(y), mb(both), 100 * mb(both) / min(mb(x), mb(y)), 100 * max(mb(x), mb(y)) / OUTSIDE, part(0, CUT), part(CUT, 48)))

A = S.get('attribution', {})
if A:
    vec = lambda key: np.concatenate([np.array(A[key]['attn'])[:, None], np.array(A[key]['ffn'])], 1)        # layers, 1 attention pack + 26 channel groups
    mean = {w: (vec('%s half 0' % w) + vec('%s half 1' % w)) / 2 for w in WORDINGS}
    def corr(x, y, lo, hi): return float(np.corrcoef(x[lo:hi].ravel(), y[lo:hi].ravel())[0, 1])
    def top(x, y, lo, hi, k=100):
        a, b = (set(np.argsort(-v[lo:hi].ravel())[:k]) for v in (x, y)); return len(a & b)
    print('\nAttribution in the whole model: how alike two sets of questions are in which packs their margin leans on')
    print('(correlation across packs of the gradient of the margin with respect to each pack\'s gate; in brackets, packs in common among each one\'s 100 most needed)')
    print('| Pair | All layers | Below layer %d | From layer %d |' % (CUT, CUT)); print('|---|---|---|---|')
    rows = [('%s, two halves of its questions' % NAMES[w], vec('%s half 0' % w), vec('%s half 1' % w)) for w in WORDINGS]
    rows += [('%s and %s' % (NAMES[a], NAMES[b]), mean[a], mean[b]) for a, b in (('LG', 'SL'), ('LG', 'HD'), ('SL', 'HD'))]
    for label, x, y in rows:
        print('| %s | %s |' % (label, ' | '.join('%.2f (%d)' % (corr(x, y, lo, hi), top(x, y, lo, hi)) for lo, hi in ((0, 48), (0, CUT), (CUT, 48)))))
    print('\nWhere the need sits: share of each wording\'s positive attribution that is below layer %d' % CUT)
    for w in WORDINGS: print('  %s %.0f%%' % (NAMES[w], 100 * mean[w][:CUT].clip(0).sum() / mean[w].clip(0).sum()))

if S.get('hybrids'):
    print('\nHybrids: one mask\'s packs below layer %d and another\'s from there on' % CUT)
    print('| Below | From layer %d | Network MB | least/greatest | smaller/larger | half/double |' % CUT); print('|---|---|---|---|---|---|')
    for name, h in S['hybrids'].items():
        c = count(h['exact']); print('| %s | %s | %.1f | %d | %d | %d |' % (h['below'], h['above'], h['net_mb'], c['LG'], c['SL'], c['HD']))
    print('For comparison, each mask whole: ' + '; '.join('%s %d, %d, %d' % ((n,) + tuple(count(m['exact'])[w] for w in WORDINGS)) for n, m in M.items()))
