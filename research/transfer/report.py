"""Print the tables of transfer.md from fit.json and steer.json. Needs no model.
usage: python report.py"""
import json
from pathlib import Path
HERE = Path(__file__).resolve().parent
F = json.load(open(HERE/'fit.json')); QS, VS = F['q_states'], F['v_states']
def grid(key, title):
    print('\n' + title); print('Qwen \\ Violetto ' + ''.join('%7d' % s for s in VS))
    for t, row in zip(QS, F[key]): print('%15s ' % ('embeddings' if t == 0 else t) + ''.join('%7.2f' % x for x in row))
grid('fvu', 'Variance of Violetto left unexplained by the best affine map from Qwen, on held-out questions (0 perfect, 1 useless)')
grid('fvu_last', 'The same at the last position only, where both models are about to write the answer')
grid('cosine', 'Mean cosine between the carried and the true activation, both measured from the mean')
print('\nControl, pairing destroyed (Violetto layer 24): ' + ' '.join('%.2f' % r[0] for r in F['shuffled']))
try: S = json.load(open(HERE/'steer.json'))
except FileNotFoundError: S = None
def steering():
    print('\nBest Qwen layer for each Violetto layer:', S['best_q'])
    print('\nItems that can be scored (Violetto alone is right on both sides), and how often Qwen is right on the same prompts')
    for fam, u in S['usable'].items(): print('  %-16s test %d of %d   Qwen right %d of %d' % (fam, u['test'], u['of'], u['qwen_right'], u['qwen_of']))
    print('\nStage 1. Share of 16 answers the native direction turns into the other side\'s, by Violetto layer (best of x1, x3)')
    for fam, sites in S['sweep'].items():
        for site, row in sites.items(): print('  %-16s %-5s ' % (fam, site) + ' '.join('%4d:%3.0f%%' % (int(s), 100 * max(r.values())) for s, r in row.items()))
    print('\nStage 2. Answers turned into the other side\'s, of the items tested (both directions added together)')
    for fam, sites in S['transfer'].items():
        for site, t in sites.items():
            v = S['vectors'][fam][site]; n = 2 * t['items']
            print('  %s, at the %s, Violetto layer %d from Qwen layer %d. cosine with native: with %.2f, without %.2f. length: native %.0f, with %.0f, without %.0f'
                  % (fam, site, t['state'], v['qwen_state'], v['cosine_with_native']['with'], v['cosine_with_native']['without'], v['norm']['native'], v['norm']['with'], v['norm']['without']))
            for al in (1, 3):
                cells = []
                for k in ('native', 'with', 'without', 'random'):
                    r = [t['results']['%s x%d %s' % (k, al, d)] for d in ('a>b', 'b>a')]
                    cells.append('%s %d (broke %d)' % (k, sum(x['steered'] for x in r), sum(x['other'] for x in r)))
                print('      x%d of %d:  ' % (al, n) + '   '.join(cells))
    print('\nStage 2 in one table: answers turned, at strength x1 and x3')
    print('| Family | Site | Violetto layer | Qwen layer | Tested | Violetto\'s own | Carried, map saw the family | Carried, map never saw it | Random |'); print('|---|---|---|---|---|---|---|---|---|')
    tot = {k: [0, 0] for k in ('native', 'with', 'without', 'random')}; n_all = 0
    for fam, sites in S['transfer'].items():
        for site, t in sites.items():
            n = 2 * t['items']; n_all += n; cells = []
            for k in tot:
                c = [sum(t['results']['%s x%d %s' % (k, al, d)]['steered'] for d in ('a>b', 'b>a')) for al in (1, 3)]
                tot[k][0] += c[0]; tot[k][1] += c[1]; cells.append('%d, %d' % tuple(c))
            print('| %s | %s | %d | %d | %d | %s |' % (fam, site, t['state'], S['vectors'][fam][site]['qwen_state'], n, ' | '.join(cells)))
    print('| all | | | | %d | %s |' % (n_all, ' | '.join('%d, %d' % tuple(tot[k]) for k in tot)))
    print('\nStage 3. One whole layer of Violetto replaced, on held-out questions: first answer tokens that stay the same')
    for s, r in S['swap'].items():
        print('  layer %2s from Qwen layer %2d: carried %d of %d (KL %.2f)   mean activation %d of %d (KL %.2f)'
              % (s, r['qwen_state'], r['carried']['same'], r['carried']['of'], r['carried']['kl'], r['mean']['same'], r['mean']['of'], r['mean']['kl']))

if S: steering()

def load(name):
    try: return json.load(open(HERE/name))
    except FileNotFoundError: return None
T = load('fit-tail.json')
if T:
    print('\nThe map fitted only on the eight answer-slot positions: variance left unexplained at the last position of held-out questions')
    print('Qwen \\ Violetto ' + ''.join('%7d' % s for s in VS))
    for t, row in zip(QS, T['fvu_last']): print('%15s ' % ('embeddings' if t == 0 else t) + ''.join('%7.2f' % x for x in row))
K = load('fit-kinds.json')
if K:
    print('\nOne map or one per kind of question? Variance left unexplained at the last position (1 is useless)')
    print('| Qwen > Violetto layer | Topic | Map saw the topic | Map never saw the topic | Saw it, measured from each form\'s own average |'); print('|---|---|---|---|---|')
    for pair, res in K['pairs'].items():
        for topic, r in res.items(): print('| %s | %s | %.2f | %.2f | %.2f |' % (pair, topic, r['seen'], r['left_out'], r['within']))
    print('\nA map for what is left once the form is removed, by ridge strength: ' + '; '.join('%s: %s' % (k, v['fvu_by_lambda']) for k, v in K['local'].items()))
    print('Effective rank of what the two models share at the last position: ' + '; '.join('%s: %s of %d' % (k, v['cross'], v['widths'][0]) for k, v in K['rank'].items()))
E = load('finish.json')
if E:
    n = E['prompts']
    print('\nVioletto: the last eight positions replaced at one layer, %d held-out questions. Alone, Violetto is right on %d and Qwen on %d; they disagree on %d.' % (n, E['violetto_right'], E['qwen_right'], E['disagree']))
    names = [k for k in ('carried', 'local', 'kind', 'mean') if all(k in v for v in E['states'].values())]
    print('| Violetto layer | Qwen layer | ' + ' | '.join('%s: same, right' % k for k in names) + ' | where they disagree, carried gives Violetto\'s / Qwen\'s / another | the same for kind |'); print('|---|---|' + '---|' * (len(names) + 2))
    for s, r in E['states'].items():
        w = lambda k: '%d / %d / %d' % (r[k]['where_they_differ']['violetto'], r[k]['where_they_differ']['qwen'], r[k]['where_they_differ']['other'])
        print('| %s | %d | ' % (s, r['qwen_state']) + ' | '.join('%d, %d' % (r[k]['same'], r[k]['right']) for k in names) + ' | %s | %s |' % (w('carried'), w('kind')))
