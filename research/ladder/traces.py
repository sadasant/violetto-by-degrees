"""Record the feed-forward activity of every listed question on its own degree's weights, for the page's replay."""
import json, subprocess, sys
from lab import *
HERE = ROOT/'research/ladder'
spec = json.loads((HERE/'spec.json').read_text()); pool = {p['id']: p for p in json.loads((HERE/'pool.json').read_text())}
keep = {q['id'] for q in json.loads((ROOT/'site/questions.json').read_text())}
lab = Lab([dict(input=SYSTEM + TAIL, ref=[0])], work='/dev/shm/work.gguf'); lab.proc.kill()
ONLY = set(filter(None, os.environ.get('ONLY', '').split(',')))   # re-record just these, leaving the rest
if not ONLY:
    for old in (ROOT/'site/traces').glob('*.u8'): old.unlink()
tokens = set(); rungs = spec['rungs'] + [dict(packs=[k for k in SPANS if not is_vocab(k)], questions=spec['top'], everything=True)]
for k, rung in enumerate(rungs):
    for q in rung['questions'] + rung.get('carried', []): tokens |= set(pool[q]['input'] + pool[q]['ref'])
    if ONLY and not ONLY & set(rung['questions']): continue
    rows = None if rung.get('everything') else pages(tokens)
    lab.set(rung['packs'], rows, rows); lab.img.flush()
    for q in rung['questions']:
        if q not in keep or (ONLY and q not in ONLY): continue
        Path('/tmp/trace.json').write_text(json.dumps(dict(input=pool[q]['input'], ids=pool[q]['ref'])))
        r = subprocess.run(['/tmp/llama/trace', BACKENDS, lab.work, '/tmp/llama/cohorts.i32', '/tmp/trace.json', str(ROOT/'site/traces'/(q + '.u8'))], capture_output=True)
        if r.returncode: print('trace failed', q, r.returncode)
    print('degree', k + 1, 'recorded', flush=True)
