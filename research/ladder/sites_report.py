"""Read sites.json and print the tables of the two-site experiment. Needs no model: python sites_report.py [margin]
With a margin, an answer counts only if its weakest token won by at least that much on the native bench."""
import json, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
pool = json.load(open(HERE/'pool.json')); by = {p['id']: p for p in pool}
SIZES = json.load(open(HERE/'sizes.json'))['packs']
S = json.load(open(HERE/'sites.json'))['masks']; floor = set(json.load(open(HERE/'ladder.json'))['rungs'][0]['packs'])
TAU = float(sys.argv[1]) if len(sys.argv) > 1 else 0.0
GROUPS = dict(A=('arithmetic',), B=('comparison', 'parity'), neither=('counting',), menu=('menu',))
group = {p['id']: next(g for g, t in GROUPS.items() if p['topic'] in t) for p in pool}
total = {g: sum(v == g for v in group.values()) for g in GROUPS}

def mb(packs): return sum(SIZES[k] for k in set(packs) | {'core'}) / 1e6
def exact(name): return {q for q, m in S[name]['exact'].items() if m >= TAU}
def split(qs): return {g: sum(group[q] == g for q in qs) for g in GROUPS}
def row(label, size, qs, extra=''):
    c = split(qs); print('| %s | %.1f | %d | %d | %d | %d | %d |%s' % (label, size, c['A'], c['B'], c['neither'], c['menu'], len(qs), extra))

print('margin at least', TAU); print('questions per group', total)
print('\n| Mask | Network MB | A: arithmetic | B: comparison, parity | Neither: counting | Menu | All |')
print('| --- | ---: | ---: | ---: | ---: | ---: | ---: |')
for name in S: row(name, S[name]['net_mb'], exact(name))

print('\nTargets held on the real file')
for name, m in S.items():
    if 'targets' in m: print(' ', name, sum(t in exact(name) for t in m['targets']), 'of', len(m['targets']), '| learned in', m['seconds'], 's')

print('\nWhat two masks share, beyond the floor of degree I')
for a, b in (('A', 'B'), ('R1', 'R2'), ('A', 'A2'), ('A', 'J'), ('B', 'J'), ('A', 'J50'), ('B', 'J50'), ('A|B', 'J50')):
    if a not in S or b not in S: continue
    pa, pb = set(S[a]['packs']) - floor, set(S[b]['packs']) - floor; ea, eb = exact(a), exact(b)
    sizes = (mb(pa) - mb(()), mb(pb) - mb(()), mb(pa & pb) - mb(()))
    free = sum(1 for k in SIZES if k[0] in 'af') - sum(1 for k in floor if k[0] in 'af'); pa, pb = {k for k in pa if k[0] in 'af'}, {k for k in pb if k[0] in 'af'}   # a strip follows its groups, so it is not a choice
    print('  %s and %s: packs %d and %d, shared %d (Jaccard %.2f, %.0f expected by chance) | MB %.1f and %.1f, shared %.1f | answers %d and %d, shared %d' % (
        a, b, len(pa), len(pb), len(pa & pb), len(pa & pb) / len(pa | pb), len(pa) * len(pb) / free, *sizes, len(ea), len(eb), len(ea & eb)))

def centres(a, b, relearned=()):
    if not all(n in S for n in (a, b, a + '|' + b)): return
    ea, eb, ej = exact(a), exact(b), exact(a + '|' + b); size = S[a + '|' + b]['net_mb']
    print('\nCentres for sites %s and %s' % (a, b))
    print('| Centre | Network MB | A: arithmetic | B: comparison, parity | Neither: counting | Menu | All |'); print('| --- | ---: | ---: | ---: | ---: | ---: | ---: |')
    row('Joined: one mask, the union', size, ej)
    for r in relearned:
        if r in S: row('Relearned: one mask for both sets, price %d' % S[r].get('lam', 100), S[r]['net_mb'], exact(r), ' %d site answers lost, %d gained' % (len((ea | eb) - exact(r)), len(exact(r) - ea - eb)))
    if (a, b) == ('A', 'B'): row('Evidence, by site: each kind asked on its own site\'s mask', size, {q for q in ea if group[q] == 'A'} | {q for q in eb if group[q] == 'B'})
    row('Evidence, by table: each question asked on a mask known to answer it', size, ea | eb)
    row('Joined, with the table: a question the join breaks goes back to its site\'s mask', size, ej | ea | eb)
    if a + '&' + b in S: row('Shared core: only the packs both sites chose', S[a + '&' + b]['net_mb'], exact(a + '&' + b))
    print('Joining: %d answers of %s lost, %d of %s lost, %d gained that neither site had' % (len(ea - ej), a, len(eb - ej), b, len(ej - ea - eb)))
    lost = sorted((ea | eb) - ej)
    print('Lost by kind:', split(lost)); print('Gained by kind:', split(ej - ea - eb))
    # was a broken answer weak before the join? A site's margin for an answer is the better of the two masks' margins
    site = {q: max(S[a]['exact'].get(q, -9), S[b]['exact'].get(q, -9)) for q in ea | eb}
    weak = {q for q in site if site[q] < 0.3}; med = lambda xs: sorted(xs)[len(xs) // 2] if xs else float('nan')
    print('Site margin of the answers the join broke: median %.2f; of those it kept: %.2f' % (med([site[q] for q in lost]), med([site[q] for q in site if q in ej])))
    print('Broken: %d of %d answers with a site margin under 0.3, %d of %d at or above' % (len(weak - ej), len(weak), len(set(site) - weak - ej), len(set(site) - weak)))
    rose = [S[a + '|' + b]['exact'][q] - site[q] for q in site if q in ej]
    print('Kept answers whose margin rose on the join: %d of %d, median change %+.2f' % (sum(x > 0 for x in rose), len(rose), med(rose)))

centres('A', 'B', ('J', 'J50')); centres('R1', 'R2', ('J', 'J50')); centres('A', 'A2')
