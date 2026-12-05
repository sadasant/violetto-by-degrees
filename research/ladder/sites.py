"""Two sites and three centres. Two sites start from degree I and each learns a mask for its own kind
of question. A centre can then use what they found in three ways: join the two masks, learn one mask
for both sets of questions, or keep both masks and a table of which mask answers which question.
usage: python sites.py [--plan]     (run from /tmp; a restart picks up where it stopped, from sites.json)"""
import json, sys, time
from guided import *
from learn import learn
HERE = ROOT/'research/ladder'; OUT = HERE/'logs'; STATE = HERE/'sites.json'
pool = json.load(open(HERE/'pool.json')); index = {p['id']: i for i, p in enumerate(pool)}
N, LAM, STEPS = 20, 100, 260                                   # the ladder's recipe for a rung of 20 questions
KINDS = dict(A=('arithmetic',), B=('comparison', 'parity'))    # counting belongs to neither site

def pick(topics, n):
    """One question from each form in turn, sturdiest first, as the ladder chose its targets."""
    forms = {}
    for i, p in enumerate(pool):
        if p['topic'] in topics: forms.setdefault(p['form'], []).append(i)
    for f in forms.values(): f.sort(key=lambda i: -pool[i]['full_margin'])
    names = sorted(forms); seq = []; depth = 0
    while len(seq) < n and any(len(forms[f]) > depth for f in names):
        seq += [forms[f][depth] for f in names if len(forms[f]) > depth]; depth += 1
    return seq[:n]

def tidy(mask, floor):
    """A shared strip belongs to a mask exactly when one of its layer's channel groups does."""
    keep = {k for k in mask if k[0] != 'd'} | set(floor)
    return keep | {'d%d' % L for L in range(48) if any(('f%d-%d' % (L, j)) in keep for j in range(26))}

ta, tb = pick(KINDS['A'], N), pick(KINDS['B'], N)
both = [i for pair in zip(ta, tb) for i in pair]
# name, targets, steps, seed, and a price when it is not LAM. J has both sites' questions and both sites' steps. R1 and R2 are the same 40 questions
# dealt into two mixed sites. A2 is site A again with another seed: how far two searches for one job differ.
JOBS = [('A', ta, STEPS, 0), ('B', tb, STEPS, 0), ('A|B', 'A', 'B', set.union), ('A&B', 'A', 'B', set.intersection), ('J', both, 2 * STEPS, 0),
        ('R1', ta[0::2] + tb[0::2], STEPS, 0), ('R2', ta[1::2] + tb[1::2], STEPS, 0), ('R1|R2', 'R1', 'R2', set.union), ('R1&R2', 'R1', 'R2', set.intersection),
        ('A2', ta, STEPS, 1), ('A|A2', 'A', 'A2', set.union), ('A&A2', 'A', 'A2', set.intersection),   # a join or a shared core follows the two masks it is made of
        ('J50', both, 2 * STEPS, 0, 50)]   # J again at half the price on size, to compare with the join at about its size

if __name__ == '__main__':
    if '--plan' in sys.argv:
        for job in JOBS: print(job[0], job[1:] if callable(job[3]) else (job[2], job[3], [(pool[i]['id'], pool[i]['form']) for i in job[1]]))
        sys.exit()
    state = json.load(open(STATE)) if STATE.exists() else dict(masks={})
    floor = set(json.load(open(HERE/'ladder.json'))['rungs'][0]['packs'])          # degree I
    f = open(OUT/'sites-log.jsonl', 'a'); t0 = time.time()
    def log(e): e['t'] = round(time.time() - t0); f.write(json.dumps(e) + '\n'); f.flush()
    def survey(name, mask, **more):
        lab = Lab(pool); lab.set(mask); r = lab.eval(range(len(pool))); lab.close()   # the bench is up only while it is asked: learning needs the memory
        exact = {pool[x['i']]['id']: round(min(x['margin']), 3) for x in r if x['exact']}
        state['masks'][name] = dict(packs=sorted(mask), net_mb=round(mb(mask), 2), exact=exact, **more)
        json.dump(state, open(STATE, 'w')); log(dict(event='surveyed', name=name, net_mb=round(mb(mask), 2), exact=len(exact)))
        print(name, round(mb(mask), 1), 'MB', len(exact), 'exact', round(time.time() - t0), flush=True)
    tau = {i: min(2.0, 0.6 * pool[i]['full_margin']) for i in range(len(pool)) if pool[i]['full_margin'] is not None}
    g = None
    for name, targets, steps, seed, *price in JOBS:
        if name in state['masks']: continue
        lam = price[0] if price else LAM
        if callable(seed):                                      # a join or a shared core: targets and steps name the two masks
            survey(name, tidy(seed(set(state['masks'][targets]['packs']), set(state['masks'][steps]['packs'])), floor), of=[targets, steps]); continue
        g = g or Gated(load())
        log(dict(event='learn', name=name, targets=[pool[i]['id'] for i in targets], steps=steps, lam=lam, seed=seed)); t = time.time()
        _, last = learn(g, pool, targets, steps, lam, tau, lambda e: log(dict(e, name=name)), floor=floor, batch=2, seed=seed)
        survey(name, tidy(last, floor), targets=[pool[i]['id'] for i in targets], steps=steps, seed=seed, lam=lam, seconds=round(time.time() - t))
    if 'ladder rung 4 again' not in state['masks']:   # a check of the bench: the ladder's log says 171
        survey('ladder rung 4 again', set(json.load(open(HERE/'ladder.json'))['rungs'][3]['packs']))
    log(dict(event='done')); print('done', flush=True)
    time.sleep(10**8)   # under a supervisor: finishing must not look like a crash
