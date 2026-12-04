"""First degree from the first learned mask (Experiment 8): take it to the real file, squeeze it, survey the pool."""
import json, sys, time
from guided import *
HERE = ROOT/'research/ladder'; OUT = HERE/'logs'
pool = json.load(open(HERE/'pool.json')); index = {p['id']: i for i, p in enumerate(pool)}; i = index['d-0864']
mask = [json.loads(l) for l in open(OUT/'learned-mask-d-0864-lam300.jsonl')][-1]['packs']
G = Guide(pool); t = time.time(); f = open(OUT/'ladder-log.jsonl', 'a')
def log(x): x['t'] = round(time.time() - t); x['k'] = 0; f.write(json.dumps(x) + '\n'); f.flush()
log(dict(event='rung', targets=['d-0864'], source='learned-mask-d-0864-lam300.jsonl'))
have = G.finish(mask, [i], 0.3, log=log)
G.lab.set(have); r = G.lab.eval(range(len(pool)))
exact = {pool[x['i']]['id']: round(min(x['margin']), 3) for x in r if x['exact']}
json.dump(dict(rungs=[dict(k=0, targets=['d-0864'], packs=sorted(have), net_mb=round(mb(have), 2), exact=exact, plan=dict(n=1, lam=300, steps=300, finish='prune'))]), open(HERE/'ladder.json', 'w'))
log(dict(event='rung done', net_mb=round(mb(have), 2), exact=len(exact))); print('rung 0', round(mb(have), 2), len(exact), flush=True)
