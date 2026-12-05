"""Does one backward pass find the pack that breaks an answer? For each answer the join broke, the float32
checkpoint runs the join once and takes the gradient of the failing token's margin with respect to every gate.
A negative gradient on a pack says: closing this gate would raise the margin. breaks_report.py compares that
ranking with what the real file did when each pack was removed in turn.
usage: python breaks_grad.py     (run from /tmp, with the native bench stopped: the checkpoint needs the memory)"""
import json, time, warnings
warnings.filterwarnings('ignore')
import torch
from gates import Gated, load
from pathlib import Path
HERE = Path(__file__).resolve().parent
pool = json.load(open(HERE/'pool.json')); by = {p['id']: p for p in pool}
B = json.load(open(HERE/'breaks.json')); S = json.load(open(HERE/'sites.json'))['masks']
g = Gated(load()); out = {}; t0 = time.time()
for home in 'AB':
    m = B[home]; out[home] = {}
    for q in m['broken']:
        p = by[q]; tick = next(i for i, x in enumerate(m['join'][q]['m']) if x < 0)
        g.set(set(S[home]['packs']))
        with torch.no_grad(): site = g.score(p['input'], p['ref'])[0]
        g.set(set(S['A|B']['packs'])); margins, top, ga, gf = g.attribute_at(p['input'], p['ref'], tick)
        grads = {'a%d' % L: round(ga[L].item(), 4) for L in range(48)}
        grads.update({'f%d-%d' % (L, k): round(gf[L, k].item(), 4) for L in range(48) for k in range(26)})
        out[home][q] = dict(tick=tick, site=[round(x, 3) for x in site.tolist()], join=[round(x, 3) for x in margins.tolist()], grad=grads)
        print(home, q, 'tick', tick, 'float32 site', round(site.min().item(), 2), 'join at tick', round(margins[tick].item(), 2), 'native join', m['join'][q]['m'][tick], round(time.time() - t0), flush=True)
json.dump(out, open(HERE/'breaks-grad.json', 'w'))
print('done', flush=True)
