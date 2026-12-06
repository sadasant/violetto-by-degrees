"""The pack measurement of packs.py on more wordings, more seeds, and firmer masks for smaller/larger.
packs.py tested one pair of wordings. Here twelve wordings from the ladder's pool are grouped by the idea they ask for:
  comparison   LG  Take the least / greatest of these integers      SL  Which value is smaller / larger
               YN  In the pair (a, b), is the first number smaller / larger than the second? yes or no
  subtraction  SUB Subtract a from b      AWAY start with a and take away b      DIST the distance between a and b
  parity       IS  Is the integer a even / odd      SUM Is the sum of a and b even / odd      MEMBER Find the even / odd member of this trio
  listing      ENTRIES How many entries are listed      NUMBERS Count the numbers in this list
  scaling      HD  What is half / double the number
One mask is learned per wording and seed on top of degree I, by the ladder's recipe, and asked the whole pool on the
4-bit file. A wording with fewer than 20 questions has all of them as targets, so a mask's count on its own wording is
mostly "targets kept"; what it answers of every other wording is unseen. The five masks of packs.json are not learned again.
Stages, each mask stored in wide.json as it finishes (run again to continue):
  a  smaller/larger with a firmer margin (0.9 of the whole model's, where the recipe asks 0.6), two seeds;
     then the nine new wordings, seed 0
  b  half/double seed 1, then the nine new wordings, seed 1
  c  three more seeds of least/greatest and of smaller/larger
usage: python wide.py a|b|c [--plan]     (run from /tmp; needs the ladder's setup: /tmp/pt, /tmp/llama, build/full.gguf)"""
import json, sys, time
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'ladder'))
from guided import *
from learn import learn
from sites import tidy, N, LAM, STEPS                           # the ladder's recipe for a rung of 20 questions
STATE = HERE/'wide.json'
pool = json.load(open(HERE.parent/'ladder/pool.json'))
IDEAS = dict(comparison=('LG', 'SL', 'YN'), subtraction=('SUB', 'AWAY', 'DIST'), parity=('IS', 'SUM', 'MEMBER'), listing=('ENTRIES', 'NUMBERS'), scaling=('HD',))
WORDINGS = dict(LG=('comparison-2', 'comparison-3'), SL=('comparison-0', 'comparison-1'), YN=('comparison-8', 'comparison-9'),
                SUB=('arithmetic-1',), AWAY=('arithmetic-8',), DIST=('arithmetic-9',),
                IS=('parity-0', 'parity-1'), SUM=('parity-6', 'parity-7'), MEMBER=('parity-2', 'parity-3'),
                ENTRIES=('counting-1',), NUMBERS=('counting-6',), HD=('arithmetic-6', 'arithmetic-7'))
NEW = ['YN', 'SUB', 'AWAY', 'DIST', 'IS', 'SUM', 'MEMBER', 'ENTRIES', 'NUMBERS']

def pick(forms, n):
    """One question from each of the forms in turn, sturdiest first, as the ladder chose its targets."""
    forms = [sorted((i for i, p in enumerate(pool) if p['form'] == f), key=lambda i: -pool[i]['full_margin']) for f in forms]
    seq = []; depth = 0
    while len(seq) < n and any(len(f) > depth for f in forms):
        seq += [f[depth] for f in forms if len(f) > depth]; depth += 1
    return seq[:n]

targets = {w: pick(forms, N) for w, forms in WORDINGS.items()}
# name, wording, seed, share of the whole model's margin a target must keep while learning
JOBS = dict(a=[('SLf', 'SL', 0, 0.9), ('SLf2', 'SL', 1, 0.9)] + [(w, w, 0, 0.6) for w in NEW],
            b=[('HD2', 'HD', 1, 0.6)] + [(w + '2', w, 1, 0.6) for w in NEW],
            c=[('%s%d' % (w, s + 1), w, s, 0.6) for s in (2, 3, 4) for w in ('LG', 'SL')])

def run(jobs, targets, state_path):
    """Learn each job's mask on top of degree I, ask it the whole pool on the 4-bit file, and store it. Jobs already stored are skipped."""
    state = json.load(open(state_path)) if state_path.exists() else {}
    state.setdefault('targets', {w: [pool[i]['id'] for i in t] for w, t in targets.items()}); state.setdefault('masks', {})
    floor = set(json.load(open(HERE.parent/'ladder/ladder.json'))['rungs'][0]['packs'])          # degree I
    t0 = time.time(); g = None
    for name, w, seed, share in jobs:
        if name in state['masks']: continue
        g = g or Gated(load()); t = time.time(); print('learn', name, round(time.time() - t0), flush=True)
        tau = {i: min(2.0, share * pool[i]['full_margin']) for i in range(len(pool)) if pool[i]['full_margin'] is not None}
        _, last = learn(g, pool, targets[w], STEPS, LAM, tau, lambda e: None, floor=floor, batch=2, seed=seed)
        mask = tidy(last, floor); seconds = round(time.time() - t)
        lab = Lab(pool); lab.set(mask); r = lab.eval(range(len(pool))); lab.close()   # the bench is up only while it is asked: learning needs the memory
        exact = {pool[x['i']]['id']: round(min(x['margin']), 3) for x in r if x['exact']}
        state['masks'][name] = dict(wording=w, seed=seed, share=share, packs=sorted(mask), net_mb=round(mb(mask), 2), seconds=seconds, exact=exact)
        json.dump(state, open(state_path, 'w'))
        print('mask', name, round(mb(mask), 1), 'MB', sum(pool[i]['id'] in exact for i in targets[w]), 'of', len(targets[w]), 'targets,', len(exact), 'exact', round(time.time() - t0), flush=True)
    print('done', flush=True)

def plan(wordings, targets, jobs):
    for w in wordings: print(w, sum(p['form'] in wordings[w] for p in pool), 'in the pool,', len(targets[w]), 'targets;', [(pool[i]['q'][:44], round(pool[i]['full_margin'], 2)) for i in targets[w][:3]])
    print([j[0] for j in jobs])

if __name__ == '__main__':
    stage = sys.argv[1]
    if '--plan' in sys.argv: plan(WORDINGS, targets, JOBS[stage])
    else: run(JOBS[stage], targets, STATE)
