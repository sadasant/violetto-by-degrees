"""Does knowing what broke an answer give a better join? Removes from the join the packs that breaks.py blamed,
and asks the whole pool again. Controls remove packs of the same kind that were not blamed.
usage: python breaks_repair.py     (run from /tmp, after breaks.py; a restart picks up from breaks-repair.json)"""
import json, time
from sites import tidy, pool, HERE, OUT
from search import *
STATE = HERE/'breaks-repair.json'
S = json.load(open(HERE/'sites.json'))['masks']; B = json.load(open(HERE/'breaks.json'))
floor = set(json.load(open(HERE/'ladder.json'))['rungs'][0]['packs']); JOIN = set(S['A|B']['packs'])
A, Bm = set(S['A']['packs']), set(S['B']['packs'])
only = {'A': {p for p in A - Bm if p[0] == 'a'}, 'B': {p for p in Bm - A if p[0] == 'a'}}   # attention layers only one site chose

def blamed(home, least=3):
    """Attention layers of the other site that, removed alone, restore at least `least` of this site's broken answers."""
    m = B[home]; count = {}
    for k in m:
        if k.startswith('minus:a'): count[k[6:]] = sum(m[k][q]['x'] for q in m['broken'])
    return {p for p, n in count.items() if n >= least}

if __name__ == '__main__':
    state = json.load(open(STATE)) if STATE.exists() else {}
    f = open(OUT/'breaks-log.jsonl', 'a'); t0 = time.time()
    def log(e): e['t'] = round(time.time() - t0); f.write(json.dumps(e) + '\n'); f.flush(); print(e, flush=True)
    from_b, from_a = blamed('A'), blamed('B')           # site A's answers are broken by packs of site B, and the other way round
    jobs = [('join again', set()),                       # a check of the bench: sites.json says 337
            ('minus blamed, both', from_a | from_b), ('minus blamed, from B', from_b), ('minus blamed, from A', from_a),
            ('minus not blamed, from B', only['B'] - from_b), ('minus not blamed, from A', only['A'] - from_a)]
    jobs += [('minus ' + p, {p}) for p in sorted(from_a | from_b, key=lambda p: int(p[1:]))]      # each blamed layer alone, last: the slowest part
    log(dict(event='repair', blamed_from_b=sorted(from_b), blamed_from_a=sorted(from_a), only_a=sorted(only['A']), only_b=sorted(only['B'])))
    lab = Lab(pool)
    for name, gone in jobs:
        if name in state: continue
        mask = tidy(JOIN - gone, floor); lab.set(mask); r = lab.eval(range(len(pool)))
        state[name] = dict(removed=sorted(gone), net_mb=round(mb(mask), 2), exact={pool[x['i']]['id']: round(min(x['margin']), 3) for x in r if x['exact']})
        json.dump(state, open(STATE, 'w')); log(dict(event='repair surveyed', name=name, net_mb=round(mb(mask), 2), exact=len(state[name]['exact'])))
    log(dict(event='repair done')); lab.close()
    time.sleep(10**8)   # under a supervisor: finishing must not look like a crash
