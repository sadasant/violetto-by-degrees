"""Print the tables of rungs.md from rung-K.json. Needs no model.
usage: python rung_report.py"""
import json
from pathlib import Path
HERE = Path(__file__).resolve().parent
RUNGS = {k: json.load(open(HERE/('rung-%d.json' % k))) for k in range(6) if (HERE/('rung-%d.json' % k)).exists()}
VS = list(range(4, 48, 4)); name = lambda k: 'rung %d (%.0f MB of network)' % (k, RUNGS[k]['net_mb'])
print('First answer token on the 1,000 evidence questions')
for k, r in RUNGS.items():
    g = r['right']['generic']; print('  %s: right %d, whole model right %d, same token as the whole model %d, of %d' % (name(k), g['rung'], g['whole'], g['same'], g['of']))
for key, title in (('all_raw', 'Whole model\'s variance left unexplained by the rung\'s own state, no map, every position'), ('all_map', 'The same through a fitted map'),
                   ('last_raw', 'No map, last position only'), ('last_map', 'Fitted map, last position only'),
                   ('within_raw', 'No map, last position, measured from each form\'s own average'), ('within_map', 'Fitted map, the same'),
                   ('cosine', 'Mean cosine between the rung\'s state and the whole\'s, each from its own mean'), ('length', 'Length of the rung\'s state over the whole\'s')):
    print('\n' + title); print('%-28s' % 'layer' + ''.join('%7d' % s for s in VS))
    for k, r in RUNGS.items():
        if 'fit' in r: print('%-28s' % name(k) + ''.join('%7.2f' % r['fit'][str(s)][key] for s in VS))
print('\nA map that never saw one topic, scored on it at the last position (range over the four topics)'); print('%-28s' % 'layer' + ''.join('%12d' % s for s in VS))
for k, r in RUNGS.items():
    if 'fit' in r: print('%-28s' % name(k) + ''.join('%12s' % ('%.2f-%.2f' % (min(r['fit'][str(s)]['left_out'].values()), max(r['fit'][str(s)]['left_out'].values()))) for s in VS))
def steering(which, cols, title):
    print('\n' + title)
    for k, r in RUNGS.items():
        cells = r.get(which, {})
        if not cells: continue
        print('\n%s' % name(k)); print('| Family and site | Layer | Tested | ' + ' | '.join(cols) + ' |'); print('|---|---|---|' + '---|' * len(cols))
        tot = {c: [0, 0] for c in cols}; n_all = 0
        for key, c in cells.items():
            if not c['results']: print('| %s | %d | %d | too few items the rung answers on both sides |' % (key, c['state'], 2 * c['items'])); continue
            n = 2 * c['items']; n_all += n; row = []
            for col in cols:
                a, b = c['results']['%s x1' % col], c['results']['%s x3' % col]; tot[col][0] += a['steered']; tot[col][1] += b['steered']
                row.append('%d, %d' % (a['steered'], b['steered']))
            print('| %s | %d | %d | %s |' % (key, c['state'], n, ' | '.join(row)))
        print('| all | | %d | %s |' % (n_all, ' | '.join('%d, %d' % tuple(tot[c]) for c in cols)))
        if which == 'up': print('cosine of the rung\'s direction with the whole model\'s own: ' + '; '.join('%s %.2f' % (key, c['cosine_with_own']['raw']) for key, c in cells.items()))
steering('up', ['own', 'raw', 'saw', 'never saw', 'random'], 'Up: a direction measured in the rung, added to the whole model. Answers turned at strength 1 and 3')
steering('down', ['whole', 'rung', 'random'], 'Down: the whole model\'s direction, added to the rung')
def tally(which, title, cols):
    print('\n' + title)
    for k, r in RUNGS.items():
        if not r.get(which): continue
        t = r['test']; print('\n%s. Of %d held-out questions the rung is right on %d and the whole model on %d; their first tokens differ on %d.' % (name(k), t['prompts'], t['rung_right'], t['whole_right'], t['disagree']))
        print('| | Layer | Same as the whole | Same as the rung | Right | Where they differ: whole\'s / rung\'s / another |'); print('|---|---|---|---|---|---|')
        for key, v in r[which].items():
            a, L = key.rsplit(' ', 1); d = v['where_they_differ']
            print('| %s | %s | %d | %d | %d | %d / %d / %d |' % (a, L, v['whole'], v['rung'], v['right'], d['whole'], d['rung'], d['other']))
tally('hybrid', 'Hybrid: one model\'s weights below a layer and the other\'s from there on', None)
tally('finish', 'The eight answer positions of one model replaced by the other\'s state, no map', None)
