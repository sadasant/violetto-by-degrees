"""Print the tables of wide.md from wide.json and packs.json. Needs no model, and prints what is there while wide.py runs.
usage: python wide_report.py"""
import json, itertools
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent; LADDER = HERE.parent/'ladder'
pool = json.load(open(LADDER/'pool.json')); by = {p['id']: p for p in pool}
SIZES = json.load(open(LADDER/'sizes.json'))['packs']; floor = set(json.load(open(LADDER/'ladder.json'))['rungs'][0]['packs'])
IDEAS = dict(comparison=('LG', 'SL', 'YN'), subtraction=('SUB', 'AWAY', 'DIST'), parity=('IS', 'SUM', 'MEMBER'), listing=('ENTRIES', 'NUMBERS'), scaling=('HD',))
WORDINGS = dict(LG=('comparison-2', 'comparison-3'), SL=('comparison-0', 'comparison-1'), YN=('comparison-8', 'comparison-9'),
                SUB=('arithmetic-1',), AWAY=('arithmetic-8',), DIST=('arithmetic-9',),
                IS=('parity-0', 'parity-1'), SUM=('parity-6', 'parity-7'), MEMBER=('parity-2', 'parity-3'),
                ENTRIES=('counting-1',), NUMBERS=('counting-6',), HD=('arithmetic-6', 'arithmetic-7'))
idea = {w: i for i, ws in IDEAS.items() for w in ws}; ORDER = [w for ws in IDEAS.values() for w in ws]
total = {w: sum(p['form'] in f for p in pool) for w, f in WORDINGS.items()}
M = {n: dict(m, share=0.6) for n, m in json.load(open(HERE/'packs.json'))['masks'].items()}                 # the five masks of the first run
W = json.load(open(HERE/'wide.json')) if (HERE/'wide.json').exists() else dict(masks={}, targets={})
M.update(W['masks']); T = dict(json.load(open(HERE/'packs.json'))['targets'], **W['targets'])
def count(m, w): return sum(by[q]['form'] in WORDINGS[w] for q in m['exact'])
def added(m): return {k for k in m['packs'] if k not in floor and k != 'core'}
def mb(packs): return sum(SIZES[k] for k in packs) / 1e6
def common(a, b):
    x, y = added(M[a]), added(M[b]); return 100 * mb(x & y) / min(mb(x), mb(y))
plain = {n: m for n, m in M.items() if m['share'] == 0.6}; learned = [w for w in ORDER if any(m['wording'] == w for m in plain.values())]
import collections
top = {w: collections.Counter(p['a'] for p in pool if p['form'] in f).most_common(1)[0] for w, f in WORDINGS.items()}
CONSTANT = [w for w in ORDER if top[w][1] >= 0.7 * total[w]]            # one answer fits most of the wording: a mask can learn to write it
real = [w for w in learned if w not in CONSTANT]
print('Wordings with one answer for most questions, which a mask can satisfy by always writing it: ' + '; '.join('%s "%s" for %d of %d' % (w, top[w][0], top[w][1], total[w]) for w in CONSTANT) + '\n')

print('Masks: %d learned at the recipe\'s margin, %d firmer' % (len(plain), len(M) - len(plain)))
print('| Mask | Learned for | Seed | Margin kept while learning | Network MB | Its targets kept | Whole pool, of %d |' % len(pool)); print('|---|---|---|---|---|---|---|')
for n, m in sorted(M.items(), key=lambda x: (ORDER.index(x[1]['wording']), x[1]['share'], x[1]['seed'])):
    t = T[m['wording']]; print('| %s | %s | %d | %.1f | %.1f | %d of %d | %d |' % (n, m['wording'], m['seed'], m['share'], m['net_mb'], sum(q in m['exact'] for q in t), len(t), len(m['exact'])))

print('\nShare of each wording\'s questions a mask answers, in percent, averaged over the seeds of the wording it was learned for')
print('(a wording\'s own column is mostly its targets; every other column is unseen)')
print('| Learned for | MB | ' + ' | '.join('%s (%d)' % (w, total[w]) for w in ORDER) + ' |'); print('|---|---|' + '---|' * len(ORDER))
share = {}
for r in learned:
    ms = [m for m in plain.values() if m['wording'] == r]
    share[r] = {c: float(np.mean([100 * count(m, c) / total[c] for m in ms])) for c in ORDER}
    print('| %s, %s, %d seeds | %.0f | ' % (r, idea[r], len(ms), np.mean([m['net_mb'] for m in ms])) + ' | '.join(('**%.0f**' if c == r else '%.0f') % share[r][c] for c in ORDER) + ' |')
if learned: print('| every mask of another idea, constant wordings left out | | ' + ' | '.join('%.0f' % np.mean([share[r][c] for r in real if idea[r] != idea[c]] or [float('nan')]) for c in ORDER) + ' |')

print('\nPairs of wordings of one idea, constant wordings left out: what a mask for one answers of the other, in percent')
print('(level: what masks of other ideas, constant wordings left out, answer of that wording)')
print('| Mask for | Asked | Answered | Level | Per seed |'); print('|---|---|---|---|---|')
for ws in IDEAS.values():
    for a, b in itertools.permutations([w for w in ws if w in real], 2):
        level = np.mean([share[x][b] for x in real if idea[x] != idea[b]]); seeds = ', '.join('%d' % count(m, b) for m in plain.values() if m['wording'] == a)
        print('| %s | %s | %.0f | %.0f | %s of %d |' % (a, b, share[a][b], level, seeds, total[b]))

print('\nMegabytes two masks have in common, as a share of what the smaller adds to degree I')
groups = dict(same=[], idea=[], other=[])
for a, b in itertools.combinations(sorted(plain), 2):
    wa, wb = M[a]['wording'], M[b]['wording']; groups['same' if wa == wb else 'idea' if idea[wa] == idea[wb] else 'other'].append((common(a, b), a, b))
for key, label in (('same', 'two seeds of one wording'), ('idea', 'two wordings of one idea'), ('other', 'wordings of different ideas')):
    v = sorted(x[0] for x in groups[key])
    if v: print('  %-30s %3d pairs: mean %.0f%%, middle half %.0f%% to %.0f%%, range %.0f%% to %.0f%%' % (label, len(v), np.mean(v), np.percentile(v, 25), np.percentile(v, 75), v[0], v[-1]))
for key, label in (('idea', 'one idea, constant wordings left out'), ('other', 'different ideas, constant left out')):
    v = sorted(c for c, x, y in groups[key] if M[x]['wording'] not in CONSTANT and M[y]['wording'] not in CONSTANT)
    if v: print('  %-36s %3d pairs: mean %.0f%%, middle half %.0f%% to %.0f%%, range %.0f%% to %.0f%%' % (label, len(v), np.mean(v), np.percentile(v, 25), np.percentile(v, 75), v[0], v[-1]))
for pa, pb in (('LG', 'SL'), ('SUB', 'DIST'), ('ENTRIES', 'NUMBERS')):
    v = sorted(c for c, x, y in groups['idea'] if {M[x]['wording'], M[y]['wording']} == {pa, pb})
    if v: print('  %s and %s: %d pairs, mean %.0f%%, range %.0f%% to %.0f%%' % (pa, pb, len(v), np.mean(v), v[0], v[-1]))
for w in ('LG', 'SL'):
    ms = [added(m) for m in plain.values() if m['wording'] == w]
    if len(ms) > 2: print('  %s, %d seeds: each adds %.0f to %.0f MB; in all of them %.0f MB; in at least one %.0f MB' % (w, len(ms), min(map(mb, ms)), max(map(mb, ms)), mb(set.intersection(*ms)), mb(set.union(*ms))))
print('  by wording, two seeds: ' + '; '.join('%s %s' % (w, ', '.join('%.0f%%' % c for c, a, b in groups['same'] if M[a]['wording'] == w)) for w in learned if any(M[a]['wording'] == w for _, a, _ in groups['same'])))
print('  by idea, two wordings: ' + '; '.join('%s %.0f%% (%d pairs)' % (i, np.mean(v), len(v)) for i in IDEAS for v in [[c for c, a, b in groups['idea'] if idea[M[a]['wording']] == i]] if v))

OUTSIDE = sum(v for k, v in SIZES.items() if k[0] in 'afd' and k not in floor) / 1e6        # network megabytes a mask can add to degree I
print('\nThe same with chance taken out, constant wordings left out. Chance is what two random picks of those sizes from the %.0f MB outside degree I would share;' % OUTSIDE)
print('the last column is (observed - chance) / (100 - chance): 0 is chance, 100 is one mask inside the other')
print('| Pairs of masks | Pairs | In common | By chance | Above chance, of what is possible | Range of that |'); print('|---|---|---|---|---|---|')
G = {}
for a, b in itertools.combinations(sorted(plain), 2):
    wa, wb = M[a]['wording'], M[b]['wording']
    if wa in CONSTANT or wb in CONSTANT: continue
    x, y = added(M[a]), added(M[b]); obs = mb(x & y) / min(mb(x), mb(y)); ch = max(mb(x), mb(y)) / OUTSIDE; v = (100 * obs, 100 * ch, 100 * (obs - ch) / (1 - ch))
    same = wa == wb; kin = idea[wa] == idea[wb]
    for key in (['1 two seeds of one wording', '2 seeds of %s' % wa] if same else ['3 two wordings of one idea', '4 %s and %s' % tuple(sorted((wa, wb), key=ORDER.index))] if kin else ['5 wordings of different ideas']): G.setdefault(key, []).append(v)
for key in sorted(G, key=lambda k: (k[0], -len(G[k]))):
    v = np.array(G[key])
    if key[0] == '2' and len(v) < 2: continue
    print('| %s | %d | %.0f%% | %.0f%% | %.0f%% | %.0f%% to %.0f%% |' % (key[2:], len(v), v[:, 0].mean(), v[:, 1].mean(), v[:, 2].mean(), v[:, 2].min(), v[:, 2].max()))

firm = {n: m for n, m in M.items() if m['share'] != 0.6}
if firm:
    print('\nSmaller/larger learned with a firmer margin')
    print('| Mask | Margin kept while learning | Network MB | Its targets kept | least/greatest, of %d | smaller/larger, of %d | half/double, of %d |' % (total['LG'], total['SL'], total['HD'])); print('|---|---|---|---|---|---|---|')
    for n, m in sorted(M.items(), key=lambda x: (x[1]['share'], x[1]['seed'])):
        if m['wording'] == 'SL': print('| %s | %.1f | %.1f | %d of 20 | %d | %d | %d |' % (n, m['share'], m['net_mb'], sum(q in m['exact'] for q in T['SL']), count(m, 'LG'), count(m, 'SL'), count(m, 'HD')))
