"""Print the tables of shared.md from shared.json and shared-steer.json. Needs no model.
usage: python shared_report.py"""
import json
from pathlib import Path
HERE = Path(__file__).resolve().parent; C = json.load(open(HERE/'shared.json')); FAMS = ['least-greatest', 'smaller-larger', 'half-double', 'even-odd']
for name, sites in C.items():
    for site in ('last', 'word'):
        r = sites[site]; print('\n%s, at the %s: cosine between two families\' directions, by layer' % (name, site))
        print('| Pair | ' + ' | '.join(str(s) for s in r['states']) + ' |'); print('|---|' + '---|' * len(r['states']))
        for k, v in r['pairs'].items(): print('| %s | ' % k.replace(' | ', ' and ') + ' | '.join('%.2f' % x for x in v) + ' |')
        for k, v in r['again'].items(): print('| %s, measured twice on different items | ' % k + ' | '.join('%.2f' % x for x in v) + ' |')
try: S = json.load(open(HERE/'shared-steer.json'))
except FileNotFoundError: raise SystemExit
for layer in (32, 36):
    print('\nVioletto, layer %d, last position: answers turned when one family\'s direction is added to another family\'s questions, at strength 1 and 3' % layer)
    print('| Questions asked | Tested | ' + ' | '.join('%s direction' % f for f in FAMS) + ' | random |'); print('|---|---|' + '---|' * (len(FAMS) + 1))
    for target in FAMS[:3]:
        cells = []; n = None
        for source in FAMS + ['random']:
            a, b = (S.get('layer %d | %s | %s | own length | x%d' % (layer, target, source, al)) for al in (1, 3))
            if a is None or b is None: cells.append('pending'); continue
            n = a['items']; cells.append(('**%d, %d**' if source == target else '%d, %d') % (a['steered'], b['steered']) + ' (broke %d, %d)' % (a['other'], b['other']))
        print('| %s | %s | %s |' % (target, n, ' | '.join(cells)))
print('\nVioletto, last position: where the two comparison wordings join. Answers turned of 40, at strength 1 and 3, by the layer the direction is added at')
print('| Layer | least-greatest: own | smaller-larger\'s | half-double\'s | random | smaller-larger: own | least-greatest\'s | half-double\'s | random |'); print('|---|' + '---|' * 8)
for layer in range(4, 48, 4):
    cells = []
    for target in FAMS[:2]:
        for source in [target, FAMS[1 - FAMS.index(target)], 'half-double', 'random']:
            a, b = (S.get('layer %d | %s | %s | own length | x%d' % (layer, target, source, al)) for al in (1, 3))
            cells.append('pending' if a is None or b is None else '%d, %d' % (a['steered'], b['steered']))
    print('| %d | %s |' % (layer, ' | '.join(cells)))
