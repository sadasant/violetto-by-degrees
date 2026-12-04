"""Grow a ladder of nested masks. Each rung learns a mask for a larger set of questions with the
previous rung's packs held open, then the native bench counts what the whole pool answers on it."""
import json, sys, time
from guided import *
from learn import learn
HERE = ROOT/'research/ladder'; OUT = HERE/'logs'; STATE = HERE/'ladder.json'
pool = json.load(open(HERE/'pool.json')); index = {p['id']: i for i, p in enumerate(pool)}
PLAN = [dict(n=1, lam=300, steps=320, finish='prune'), dict(n=3, lam=300, steps=260, finish='prune'), dict(n=8, lam=200, steps=260, finish='repair'),
        dict(n=20, lam=100, steps=260), dict(n=60, lam=50, steps=200), dict(n=200, lam=25, steps=200)]

def order():
    """The first two by hand, then one question from each form in turn, sturdiest first."""
    forms = {}
    for i, p in enumerate(pool):
        if p['split'] != 'menu': forms.setdefault(p['form'], []).append(i)
    for f in forms.values(): f.sort(key=lambda i: -pool[i]['full_margin'])
    seq = [index['d-0864'], index['oddprime']]; names = sorted(forms, key=lambda f: (int(f.split('-')[1]), f))
    depth = 0
    while any(len(forms[f]) > depth for f in names):
        seq += [forms[f][depth] for f in names if len(forms[f]) > depth and forms[f][depth] not in seq]; depth += 1
    return seq

def strips(mask): return set(mask) | {'d%d' % L for L in range(48) if any(('f%d-%d' % (L, j)) in mask for j in range(26))}

if __name__ == '__main__':
    G = Guide(pool); state = json.load(open(STATE)) if STATE.exists() else dict(rungs=[])
    f = open(OUT/'ladder-log.jsonl', 'a'); t0 = time.time()
    def log(e): e['t'] = round(time.time() - t0); f.write(json.dumps(e) + '\n'); f.flush()
    G.lab.set(NET)
    for i, p in enumerate(pool):
        if p['full_margin'] is None: p['full_margin'] = min(G.lab.eval([i], True)[0]['margin'])
    seq = order(); tau = {i: min(2.0, 0.6 * pool[i]['full_margin']) for i in range(len(pool))}
    def survey(mask):
        G.lab.set(mask); r = G.lab.eval(range(len(pool)))
        return {pool[x['i']]['id']: round(min(x['margin']), 3) for x in r if x['exact']}
    for k, step in enumerate(PLAN):
        if k < len(state['rungs']): continue
        S = seq[:step['n']]; floor = set(state['rungs'][-1]['packs']) if state['rungs'] else None
        log(dict(event='rung', k=k, targets=[pool[i]['id'] for i in S], **step))
        G.lab.close()                                      # learning needs the memory; the bench comes back for the checks
        best, last = learn(G.g, pool, S, step['steps'], step['lam'], tau, lambda e: log(dict(e, k=k)), floor=floor, batch=min(len(S), 2))
        G.lab = Lab(pool)
        mask = strips(((best if step.get('finish') == 'prune' else None) or last) | (floor or set()))  # the smallest mask of the last phase that held its margin, else the last one
        if step.get('finish') == 'prune': mask = G.finish(mask, S, 0.3, protect=floor or (), log=lambda e: log(dict(e, k=k)))
        elif step.get('finish') == 'repair':
            s = Search(G.lab, S, 0.2); added = 0
            while not s.ok(mask) and added < 40:
                h = G.harm(mask, s.targets[:1])            # the target that just failed is first in line
                absent = sorted((u for u in NET if u[0] in 'af' and u not in mask), key=lambda u: -h[u] / SIZES['packs'][u])
                mask = strips(mask | set(absent[:3])); added += 3
            log(dict(event='repaired', k=k, added=added, mb=round(mb(mask), 2)))
        exact = survey(mask)
        state['rungs'].append(dict(k=k, targets=[pool[i]['id'] for i in S], packs=sorted(mask), net_mb=round(mb(mask), 2), exact=exact, plan=step))
        json.dump(state, open(STATE, 'w')); log(dict(event='rung done', k=k, net_mb=round(mb(mask), 2), exact=len(exact), targets_exact=sum(pool[i]['id'] in exact for i in S)))
        print('rung', k, round(mb(mask), 1), 'MB', len(exact), 'exact', round(time.time() - t0), flush=True)
    top = set(state['rungs'][-1]['packs'])
    for n in (4, 5):          # the complete model answers the whole pool by construction
        if any(r.get('degree') == n for r in state['rungs']): continue
        mask = top | {x for x in degree(n) if not is_vocab(x)}; exact = survey(mask)
        state['rungs'].append(dict(k=len(state['rungs']), degree=n, targets=[], packs=sorted(mask), net_mb=round(mb(mask), 2), exact=exact))
        json.dump(state, open(STATE, 'w')); print('union with degree', n, round(mb(mask), 1), 'MB', len(exact), 'exact', flush=True)
