"""Build the question pool: every evidence question the complete model answers, with reference tokens checked natively."""
import csv, json, sys, time
from lab import *
rows = [r for r in csv.DictReader(open(ROOT/'evidence/thousand-questions.csv')) if r['full_native_pass'] == 'True']
lab = Lab([dict(input=SYSTEM + TAIL, ref=[0])]); lab.set(degree(6))
pool = []
for r in rows:
    ref = lab.tok(r['full_native_text']) + [151643]
    pool.append(dict(id=r['id'], q=r['question'], a=r['answer'], topic=r['topic'], form=r['form'], split=r['split'], text=r['full_native_text'], input=lab.question(r['question']), ref=ref))
lab.proc.kill()
lab = Lab(pool); lab.set(degree(6)); t = time.time(); out = []
for i in range(0, len(pool), 50):
    out += lab.eval(range(i, min(i + 50, len(pool))), True); print(i, round(time.time() - t), sum(x['exact'] for x in out), flush=True)
for p, x in zip(pool, out): p['full_exact'] = x['exact']; p['full_margin'] = min(x['margin'])
json.dump(pool, open(str(Path(__file__).resolve().parent) + '/pool.json', 'w'))
print('pool', len(pool), 'exact on full', sum(p['full_exact'] for p in pool))
