"""Write the routes the site can walk: for each kind of question that has a mask, one set of stones that answers it.
From packs.json, wide.json and map.json (whatever is there; run again when map.py has stored more). Needs no model.
  site/routes.json   one entry per kind, in the order the kinds arrive on the ladder:
      kind    the page's name for the kind (site/questions.json)
      bits    base64 of one bit per stone in the published order (site/bank/index.json): on the route or not
      own     [answered, asked] of the kind's own questions on the 4-bit file with only these weights
      fresh   [answered, asked] of the later paired questions, never used to choose the mask
      also    other kinds the same weights answer, well past what any route answers of them: [kind, answered, asked]
A route is degree I plus what one search added for the kind. Where a wording has several masks, the one that answers
the most of its own questions is taken, the smaller on a tie; `mask` names it. Only the network's packs are marked
(attention, feed-forward groups and their shared strips): the core, the vocabulary and every value-embedding page
were present whenever a mask was asked. Kinds with one answer in the pool have no route (wide.md, section 1), and
neither has a kind whose best mask answers under half of its own questions: those weights are not a way to it.
usage: python routes.py"""
import base64, collections, json
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]
pool = {p['id']: p for p in json.load(open(HERE.parent/'ladder/pool.json'))}
listed = json.load(open(ROOT/'site/questions.json')); kind = {q['id']: q['kind'] for q in listed}
order = json.load(open(ROOT/'site/bank/index.json'))['order']
asked = collections.Counter(kind[i] for i in pool if i in kind)
def constant(k):
    a = collections.Counter(pool[i]['a'] for i in pool if kind.get(i) == k); return a.most_common(1)[0][1] >= 0.7 * sum(a.values())
M, T = {}, {}
for name in ('packs', 'wide', 'map'):
    if (HERE/(name + '.json')).exists():
        s = json.load(open(HERE/(name + '.json'))); T.update(s['targets']); M.update(s['masks'])
arrives = {}
for k in asked:
    at = [q['stage'] for q in listed if q['kind'] == k]; arrives[k] = at[len(at) >> 1]      # as the page: the degree that passes half
best = {}
for name, m in M.items():
    kinds = {kind[q] for q in T[m['wording']]}                                             # the kinds of the wording's targets
    answered = collections.Counter(kind[q] for q in m['exact'] if q in kind)
    for k in kinds:
        if constant(k): continue
        score = (-answered[k], m['net_mb'])
        if k not in best or score < best[k][0]: best[k] = (score, name, answered)
for k in [k for k, (_, name, answered) in best.items() if 2 * answered[k] < asked[k]]:
    print('no route: %-24s %-8s own %2d of %2d' % (k, best[k][1], best[k][2][k], asked[k])); del best[k]
# What any route answers of a kind: the middle share among the routes of the other kinds. A route is said to answer
# another kind too only when it answers at least half of it and 25 points more than that (the rule of map.md).
share = lambda k, o: 100 * best[k][2][o] / asked[o]
level = {o: sorted(share(k, o) for k in best if k != o)[(len(best) - 2) // 2] for o in asked}
routes = []
for k, (_, name, answered) in sorted(best.items(), key=lambda x: (arrives[x[0]], -asked[x[0]])):
    packs = set(M[name]['packs'])
    on = [int(s[0] in 'afd' and s in packs) for s in order]
    bits = bytearray((len(on) + 7) // 8)
    for i, v in enumerate(on): bits[i >> 3] |= v << (i & 7)
    also = sorted(([o, answered[o], asked[o]] for o in asked if o != k and not constant(o) and o != 'plain words' and share(k, o) >= max(50, level[o] + 25)), key=lambda x: -x[1] / x[2])
    routes.append(dict(kind=k, mask=name, bits=base64.b64encode(bits).decode(), own=[answered[k], asked[k]], also=also))
    print('%-32s %-8s %4d stones  own %2d of %2d  also %s' % (k, name, sum(on), answered[k], asked[k], ', '.join('%s %d/%d' % tuple(a) for a in also)))
print('answered by the middle route, in percent:', {o: round(v) for o, v in level.items() if v >= 25})
cases = [json.loads(line) for line in (HERE.parent/'fork/results.jsonl').read_text().splitlines()]
for route in routes:
    name = route['mask']
    fresh = [p['runs'][name]['exact'] for p in cases if p['route'] == name]
    route['fresh'] = [sum(fresh), len(fresh)]
(ROOT/'site/routes.json').write_text('[\n' + ',\n'.join(json.dumps(r, separators=(',', ':'), ensure_ascii=False) for r in routes) + '\n]\n')
print(len(routes), 'routes,', (ROOT/'site/routes.json').stat().st_size, 'bytes')
