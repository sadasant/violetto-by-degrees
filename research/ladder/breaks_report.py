"""Read breaks.json and print what broke each answer of the join. Needs no model: python breaks_report.py [-v]"""
import collections, json, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
pool = json.load(open(HERE/'pool.json')); by = {p['id']: p for p in pool}
B = json.load(open(HERE/'breaks.json')); S = json.load(open(HERE/'sites.json'))['masks']
SIZES = json.load(open(HERE/'sizes.json'))['packs']
V = '-v' in sys.argv

def low(r): return min(r['m'])
def layer(p): return int(p[1:].split('-')[0])
def names(m, kind): return sorted((k for k in m if k.startswith(kind + ':')), key=lambda k: (layer('x' + k.split(':')[1]) if kind != 'minus' else layer(k.split(':')[1]), k))
def med(xs): xs = sorted(xs); return xs[len(xs) // 2] if xs else float('nan')

for home in 'AB':
    m = B[home]; broken, controls = m['broken'], m['controls']; other = 'B' if home == 'A' else 'A'
    print('\n==== Site %s: %d answers the join broke, %d kept answers as controls' % (home, len(broken), len(controls)))
    # 1. the tick: the first answer token the join gets wrong
    ticks = collections.Counter(next(i for i, x in enumerate(m['join'][q]['m']) if x < 0) for q in broken)
    print('First wrong answer token (0 is the first):', dict(sorted(ticks.items())))
    print('Later tokens right once the wrong one is corrected: %d of %d' % (sum(sum(x < 0 for x in m['join'][q]['m']) == 1 for q in broken), len(broken)))
    if V:
        for q in broken: print('   %-7s %-10s %-52r wants %-10r join writes %r' % (q, by[q]['topic'], by[q]['q'][:50], by[q]['text'], m['says:join'][q]))
    # 2. the path from the site's mask to the join, adding the other site's packs layer by layer from the first
    up = names(m, 'upto')
    if up:
        first, flips = [], []
        for q in broken:
            ok = [True] + [m[k][q]['x'] for k in up] + [False]         # k = 0 is the site's mask, 48 the join
            first.append(ok.index(False)); flips.append(sum(a != b for a, b in zip(ok, ok[1:])))
        print('Path, other site added from layer 0 up. First layer count at which the answer is wrong:', sorted(first))
        print('  times the answer changes between right and wrong along the path: median %d, max %d; changes once: %d of %d' % (med(flips), max(flips), sum(f == 1 for f in flips), len(flips)))
    # 3. one layer of the other site's packs held at zero in the join, and one layer alone added to the site
    for kind, what, good in (('without', 'join without the other site in one layer', True), ('with', 'site with the other site in one layer only', False)):
        ks = names(m, kind)
        if not ks: continue
        print('%s (%d layers):' % (what.capitalize(), len(ks)))
        for label, qs in (('broken', broken), ('control', controls)):
            # an answer changes when it differs from what it was on the mask this one was made from: the join for 'without', the site for 'with'
            was = (label == 'control') if good else True
            hits = {q: [int(k.split(':')[1]) for k in ks if m[k][q]['x'] != was] for q in qs}
            n = [len(v) for v in hits.values()]; verb = 'broken' if was else 'restored'
            print('  %-7s answers %s by at least one layer: %d of %d; layers that do it per answer: median %d, max %d' % (label, verb, sum(x > 0 for x in n), len(qs), med(n), max(n)))
            per = collections.Counter(L for v in hits.values() for L in v)
            print('     layers by how many answers they %s:' % ('break' if was else 'restore'), ' '.join('%d:%d' % (L, c) for L, c in sorted(per.items(), key=lambda x: (-x[1], x[0]))[:16]))
            if V:
                for q in qs: print('     %-7s site %5.2f join %5.2f  %s by layers %s' % (q, low(m['home'][q]), low(m['join'][q]), verb, hits[q]))
    # 4. one pack held at zero in the join
    ks = names(m, 'minus')
    if ks:
        packs = [k.split(':')[1] for k in ks]
        print('Join without one pack of site %s (%d single removals):' % (other, len(ks)))
        restore = {q: [p for p in packs if m['minus:' + p][q]['x']] for q in broken}
        harm = {q: [p for p in packs if not m['minus:' + p][q]['x']] for q in controls}
        n = [len(v) for v in restore.values()]
        print('  broken answers restored by removing a single pack: %d of %d; packs that do it per answer: median %d, max %d' % (sum(x > 0 for x in n), len(broken), med(n), max(n)))
        print('  kept answers broken by removing a single pack: %d of %d' % (sum(len(v) > 0 for v in harm.values()), len(controls)))
        good = collections.Counter(p for v in restore.values() for p in v); bad = collections.Counter(p for v in harm.values() for p in v)
        print('  packs by answers restored (and controls broken):', ' '.join('%s:%d(%d)' % (p, c, bad[p]) for p, c in good.most_common(14)))
        gain = {p: med([low(m['minus:' + p][q]) - low(m['join'][q]) for q in broken]) for p in packs}
        ctrl = {p: med([low(m['minus:' + p][q]) - low(m['join'][q]) for q in controls]) for p in packs}
        top = sorted(packs, key=lambda p: -gain[p])[:10]
        print('  packs by median change of margin on the broken answers (and on controls):', ' '.join('%s:%+.2f(%+.2f)' % (p, gain[p], ctrl[p]) for p in top))
        kinds = collections.Counter(p[0] for p in good); print('  restoring packs: %d attention layers, %d channel groups' % (kinds['a'], kinds['f']))
        if V:
            for q in broken: print('     %-7s site %5.2f join %5.2f  restored by %s' % (q, low(m['home'][q]), low(m['join'][q]), restore[q][:12]))

# 5. does one backward pass on the float32 checkpoint find the packs that the real file says matter?
G = json.load(open(HERE/'breaks-grad.json')) if (HERE/'breaks-grad.json').exists() else {}
def ranks(xs):
    order = sorted(range(len(xs)), key=lambda i: xs[i]); r = [0] * len(xs)
    for n, i in enumerate(order): r[i] = n
    return r
def spearman(a, b):
    ra, rb = ranks(a), ranks(b); n = len(a); ma = (n - 1) / 2
    cov = sum((x - ma) * (y - ma) for x, y in zip(ra, rb)); var = sum((x - ma) ** 2 for x in ra)
    return cov / var if var else float('nan')
for home in G:
    m = B[home]; packs = [k.split(':')[1] for k in names(m, 'minus')]
    if not packs: continue
    print('\n==== Site %s: one backward pass against %d single removals' % (home, len(packs)))
    agree, rho, top1, top5, any_, sign = 0, [], 0, 0, 0, []
    for q in m['broken']:
        g = G[home][q]; t = g['tick']
        agree += g['join'][t] < 0                                              # does the float32 checkpoint also get this token wrong on the join?
        real = [m['minus:' + p][q]['m'][t] - m['join'][q]['m'][t] for p in packs]     # change of the failing token's margin on the real file
        guess = [-g['grad'][p] for p in packs]                                 # a gate going from 1 to 0 changes the margin by about minus its gradient
        rho.append(spearman(guess, real)); sign.append(sum((a > 0) == (b > 0) for a, b in zip(guess, real)) / len(packs))
        order = sorted(range(len(packs)), key=lambda i: -guess[i]); fixes = [m['minus:' + packs[i]][q]['x'] for i in order]
        any_ += any(fixes); top1 += fixes[0]; top5 += any(fixes[:5])
        if V: print('   %-7s tick %d float32 join %+.2f native %+.2f  rank correlation %+.2f  restoring packs %d, first at gradient rank %s' % (q, t, g['join'][t], m['join'][q]['m'][t], rho[-1], sum(fixes), fixes.index(True) + 1 if any(fixes) else '-'))
    n = len(m['broken'])
    print('The float32 checkpoint also gets the token wrong on the join: %d of %d' % (agree, n))
    print('Rank correlation between the gradient and the real change, per answer: median %+.2f, lowest %+.2f, highest %+.2f' % (med(rho), min(rho), max(rho)))
    print('Packs whose direction the gradient gets right: median %.0f%%' % (100 * med(sign)))
    print('Answers a single removal restores: %d of %d. The gradient\'s first choice restores %d, one of its first five restores %d' % (any_, n, top1, top5))

# 6. the join with blamed packs removed, asked the whole pool
R = json.load(open(HERE/'breaks-repair.json')) if (HERE/'breaks-repair.json').exists() else {}
if R:
    join = set(S['A|B']['exact']); sites = set(S['A']['exact']) | set(S['B']['exact']); cases = set(B['A']['broken']) | set(B['B']['broken'])
    print('\n==== The join with packs removed, all %d pool questions. The join answers %d and breaks %d of the %d answers a site had' % (len(pool), len(join), len(sites - join), len(sites)))
    print('| Removed from the join | Network MB | Answers | Site answers broken | Of the %d traced answers, restored | Join answers lost | New answers |' % len(cases))
    print('| --- | ---: | ---: | ---: | ---: | ---: | ---: |')
    for name, r in R.items():
        e = set(r['exact']); what = ', '.join(r['removed']) or 'nothing'
        print('| %s: %s | %.1f | %d | %d | %d | %d | %d |' % (name, what, r['net_mb'], len(e), len(sites - e), len(cases & e), len(join - e), len(e - join)))
