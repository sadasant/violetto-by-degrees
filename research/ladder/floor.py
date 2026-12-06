"""Experiment 6: the smallest mask that still answers one question, for a few easy questions."""
import json, sys, time
from search import *
OUT = HERE/'logs'; OUT.mkdir(parents=True, exist_ok=True)
pool = json.load(open(ROOT/'research/ladder/pool.json'))
ids = sys.argv[2:]; tau = float(sys.argv[1])
index = {p['id']: i for i, p in enumerate(pool)}
lab = Lab(pool, work='/dev/shm/work.gguf')
for qid in ids:
    i = index[qid]; t = time.time(); f = open(OUT/('floor-%s.jsonl' % qid), 'w')
    def log(e): e['t'] = round(time.time() - t); f.write(json.dumps(e) + '\n'); f.flush()
    log(dict(event='start', id=qid, q=pool[i]['q'], tau=tau, full_margin=pool[i]['full_margin']))
    have = minimal(lab, [i], tau, log=log)
    toks = pool[i]['input'] + pool[i]['ref']
    log(dict(event='done', packs=sorted(have), net_mb=round(mb(have), 2), vocab_mb=round(vocab_mb(toks), 2), margin=lab.eval([i], True)[0]['margin']))
    print(qid, round(mb(have), 2), round(vocab_mb(toks), 2), round(time.time() - t), flush=True)
