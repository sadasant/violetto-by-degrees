"""Print the tables of map.md from packs.json, wide.json and map.json. Needs no model, and prints what is there while map.py runs.
usage: python map_report.py [--json]     (--json prints the map as data, for a drawing)"""
import collections, json, sys
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]
pool = [p for p in json.load(open(HERE.parent/'ladder/pool.json')) if p['topic'] != 'menu']; by = {p['id']: p for p in pool}
listed = {q['id']: q['stage'] for q in json.load(open(ROOT/'site/questions.json'))}        # the degree at which the site offers a question
ROMAN = 'I II III IV V VI VII VIII'.split()
M, T = {}, {}
for name in ('packs', 'wide', 'map'):
    if (HERE/(name + '.json')).exists():
        s = json.load(open(HERE/(name + '.json'))); T.update(s['targets']); M.update({n: dict(share=0.6, **m) if 'share' not in m else m for n, m in s['masks'].items()})
M = {n: m for n, m in M.items() if m['share'] == 0.6}                                         # the recipe's margin only
WORDINGS = {w: sorted({by[q]['form'] for q in t}) for w, t in T.items()}                      # a wording's forms are those of its targets
FORMS = sorted({p['form'] for p in pool}, key=lambda f: (f.split('-')[0], int(f.split('-')[1])))
ids = {f: [p['id'] for p in pool if p['form'] == f] for f in FORMS}
def constant(qs): return collections.Counter(by[q]['a'] for q in qs).most_common(1)[0][1] >= 0.7 * len(qs)
def degree(qs):
    """The first degree at which the site lists at least half of these questions."""
    at = sorted(listed.get(q, 99) for q in qs); return at[(len(at) - 1) // 2]
CONSTANT = [w for w in WORDINGS if constant([q for f in WORDINGS[w] for q in ids[f]])]
ROWS = [w for w in WORDINGS if w not in CONSTANT and any(m['wording'] == w for m in M.values())]
ROWS.sort(key=lambda w: (WORDINGS[w][0].split('-')[0], degree([q for f in WORDINGS[w] for q in ids[f]]), w))
seeds = {w: [m for m in M.values() if m['wording'] == w] for w in ROWS}
def share(m, qs): return 100 * sum(q in m['exact'] for q in qs) / len(qs)
def level(qs, forms):
    """What the middle mask answers of these questions, among masks of non-constant wordings that were not learned for them."""
    v = [share(m, qs) for w in ROWS if not set(WORDINGS[w]) & set(forms) for m in seeds[w]]; return float(np.median(v)) if v else float('nan')
def brings(w, qs, forms):
    if set(WORDINGS[w]) & set(forms): return False
    low = min(share(m, qs) for m in seeds[w]); return low >= 50 and low >= level(qs, forms) + 25
whole = {w: [q for f in WORDINGS[w] for q in ids[f]] for w in WORDINGS}
example = {f: next(p['q'] for p in pool if p['form'] == f) for f in FORMS}
of = {f: next((w for w in WORDINGS if f in WORDINGS[w]), None) for f in FORMS}
arrows = [(w, f) for w in ROWS for f in FORMS if not constant(ids[f]) and brings(w, ids[f], [f])]
pairs = {(a, b) for a in ROWS for b in ROWS if a != b and brings(a, whole[b], WORDINGS[b])}

if '--json' in sys.argv:
    print(json.dumps(dict(
        forms=[dict(form=f, wording=of[f], topic=f.split('-')[0], example=example[f], questions=len(ids[f]), degree=degree(ids[f]) + 1, level=round(level(ids[f], [f])), constant=constant(ids[f])) for f in FORMS],
        wordings=[dict(wording=w, forms=WORDINGS[w], degree=degree(whole[w]) + 1, seeds=len(seeds[w]), mb=round(float(np.mean([m['net_mb'] for m in seeds[w]])), 1),
                       answers={f: [sum(q in m['exact'] for q in ids[f]) for m in seeds[w]] for f in FORMS}) for w in ROWS],
        arrows=[dict(wording=w, form=f) for w, f in arrows], pairs=sorted(pairs)), ensure_ascii=False)); sys.exit()

print('Masks read: %d, for %d wordings (%d constant and left out as rows: %s)' % (len(M), len(WORDINGS), len(CONSTANT), ', '.join(CONSTANT)))
print('One seed so far: ' + (', '.join(w for w in ROWS if len(seeds[w]) < 2) or 'none') + '\n')
print('| Form | Wording | Example | Questions | Offered from degree | Level |'); print('|---|---|---|---|---|---|')
for f in FORMS: print('| %s | %s | %s | %d | %s | %s |' % (f, of[f] or '', example[f], len(ids[f]), ROMAN[degree(ids[f])], 'one answer' if constant(ids[f]) else '%.0f%%' % level(ids[f], [f])))

print('\nWhat each wording\'s masks answer of each other wording, pooled over its forms: the lowest seed, in percent. Bold: the row brings the column.')
print('| Mask for (degree, MB) | ' + ' | '.join(ROWS) + ' |'); print('|---|' + '---|' * len(ROWS))
for a in ROWS:
    cells = ['·' if a == b else ('**%.0f**' if (a, b) in pairs else '%.0f') % min(share(m, whole[b]) for m in seeds[a]) for b in ROWS]
    print('| %s (%s, %.0f) | ' % (a, ROMAN[degree(whole[a])], np.mean([m['net_mb'] for m in seeds[a]])) + ' | '.join(cells) + ' |')
print('| level | ' + ' | '.join('%.0f' % level(whole[b], WORDINGS[b]) for b in ROWS) + ' |')

print('\nArrows, form by form')
print('| Mask for | Degree | Brings | Degree | Answered, per seed | Level |'); print('|---|---|---|---|---|---|')
for w, f in arrows:
    print('| %s | %s | %s (%s): %s | %s | %s of %d | %.0f%% |' % (w, ROMAN[degree(whole[w])], f, of[f] or 'no mask', example[f][:40], ROMAN[degree(ids[f])], ', '.join(str(sum(q in m['exact'] for q in ids[f])) for m in seeds[w]), len(ids[f]), level(ids[f], [f])))

one = sorted((a, b) for a, b in pairs if (b, a) not in pairs); both = sorted((a, b) for a, b in pairs if (b, a) in pairs and a < b)
later = [(a, b) for a, b in one if degree(whole[a]) >= degree(whole[b])]
print('\nWording to wording: %d pairs with an arrow, %d of them both ways (%s)' % (len(one) + len(both), len(both), ', '.join('%s and %s' % p for p in both) or 'none'))
print('One-way arrows: %d; the bringer is offered at the same degree or later in %d' % (len(one), len(later)))
print('  against the ladder: ' + (', '.join('%s (%s) brings %s (%s)' % (a, ROMAN[degree(whole[a])], b, ROMAN[degree(whole[b])]) for a, b in one if (a, b) not in later) or 'none'))
print('Across topics: ' + (', '.join('%s brings %s' % (w, f) for w, f in arrows if WORDINGS[w][0].split('-')[0] != f.split('-')[0]) or 'none'))
print('Brought by no other wording: ' + ', '.join(w for w in ROWS if not any(b == w for _, b in pairs)))
print('Bringing no other wording: ' + ', '.join(w for w in ROWS if not any(a == w for a, _ in pairs)))
print('Mask sizes, MB: ' + ', '.join('%s %.0f' % (w, np.mean([m['net_mb'] for m in seeds[w]])) for w in sorted(ROWS, key=lambda w: np.mean([m['net_mb'] for m in seeds[w]]))))
