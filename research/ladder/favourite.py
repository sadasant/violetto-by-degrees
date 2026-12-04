"""What does each degree say to every pool question, right or wrong? Looks for a favourite answer.
Each degree runs as the page serves it: its packs, and only the vocabulary pages its questions touch.
usage: python favourite.py <out.jsonl> [first degree]   (run from /tmp, with nothing else using /dev/shm/work.gguf)
One line per degree, with everything it wrote, so the reading can be redone without the bench."""
import collections, json, sys
from lab import *
HERE = ROOT/'research/ladder'
spec = json.loads((HERE/'spec.json').read_text()); pool = json.loads((HERE/'pool.json').read_text())
by = {p['id']: p for p in pool}
lab = Lab([dict(input=p['input'], ref=p['ref']) for p in pool])
tokens = set(); first = int(sys.argv[2]) if len(sys.argv) > 2 else 1
done = {json.loads(l)['degree'] for l in open(sys.argv[1])} if os.path.exists(sys.argv[1]) else set()   # a restart picks up where it stopped
for k, rung in enumerate(spec['rungs']):
    for q in rung['questions'] + rung.get('carried', []): tokens |= set(by[q]['input'] + by[q]['ref'])
    if k + 1 < first or k + 1 in done: continue
    rows = pages(tokens); lab.set(rung['packs'], rows, rows); lab.img.flush()
    said = []
    for at in range(0, len(pool), 32):
        said += lab.gen(range(at, min(at + 32, len(pool))), 6)
    exact = [g['ids'] == p['ref'] for g, p in zip(said, pool)]
    with open(sys.argv[1], 'a') as f:
        f.write(json.dumps(dict(degree=k + 1, said=[dict(id=p['id'], a=p['a'], topic=p['topic'], text=g['text'], exact=e) for g, p, e in zip(said, pool, exact)])) + '\n')
    print('degree', k + 1, sum(exact), 'exact', flush=True)
lab.close()
time.sleep(10**8)   # under a supervisor: finishing must not look like a crash

