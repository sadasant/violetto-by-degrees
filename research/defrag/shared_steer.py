"""The causal half of shared.py: does one family's direction turn another family's answers?
At the last position of Violetto, the direction of a source family is added while it reads one side of a target
family. An answer is turned when the first answer token becomes the one Violetto gives for the other side of that
same item, so a direction that only meant "write a bigger digit" would not score: it has to pick this item's answer.
  own      the target family's own direction
  another  the direction of each other family, rescaled to the length of the target's own
  random   a random direction as long as the target's own
Layers 32 and 36 have every family; the other recorded layers have the two comparison wordings, to see where they join.
usage: python shared_steer.py [threads]     (run from /tmp after ../transfer/acts.py v and q; continues from shared-steer.json)"""
import json, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'transfer'))   # the prompts, the recorded states and the loaders live there
import numpy as np, torch
from tokenizers import Tokenizer
from common import *
torch.set_num_threads(int(sys.argv[1]) if len(sys.argv) > 1 else 4); rnd = np.random.default_rng(3); t0 = time.time()
A = Acts(); P = A.P; FAMS = ['least-greatest', 'smaller-larger', 'half-double', 'even-odd']; by_id = {p['id']: i for i, p in enumerate(P)}
tokv = Tokenizer.from_file('/tmp/qwen/violetto-tok/tokenizer.json'); right = {i: tokv.encode(p['answer'], add_special_tokens=False).ids[0] for i, p in enumerate(P)}
top = {i: A.top_v[p['id']] for i, p in enumerate(P)}; model = violetto()
def pairs(fam):
    out = []
    for i, p in enumerate(P):
        if p.get('family') == fam and p['split'] == 'test' and p['side'] == 'a':
            j = by_id[p['id'][:-1] + 'b']
            if top[i] == right[i] and top[j] == right[j] and top[i] != top[j]: out.append((i, j))
    return out[:20]
def direction(fam, s):
    side = lambda x: np.array([A.start[i + 1] - 1 for i, p in enumerate(P) if p.get('family') == fam and p['split'] == 'fit' and p['side'] == x])
    return A.V(side('b'), s).mean(0) - A.V(side('a'), s).mean(0)
def steer(s, vec, items):
    """Both directions of steering together: +vec on side a, -vec on side b."""
    r = dict(steered=0, unchanged=0, other=0)
    for sign in (+1, -1):
        src = [(a, b) if sign > 0 else (b, a) for a, b in items]; v = vec if isinstance(vec, dict) else {i: vec for i, _ in src}
        tops, _ = first_tokens(model, P, [i for i, _ in src], (s, {i: ([len(ids_v(P[i]['q'])) - 1], sign * v[i]) for i, _ in src}, False))
        for i, j in src: r['steered' if tops[i] == top[j] else 'unchanged' if tops[i] == top[i] else 'other'] += 1
    return r
OUT = Path(__file__).resolve().parent/'shared-steer.json'; out = json.load(open(OUT)) if OUT.exists() else {}
for s in [32, 36] + [x for x in V_STATES if x not in (32, 36)]:
    wide = s in (32, 36)                      # every family at the two layers first run; at the others the two comparison wordings, with half/double and random as controls
    d = {f: direction(f, s) for f in FAMS}
    for target in FAMS[:3] if wide else FAMS[:2]:
        items = pairs(target); n = float(np.linalg.norm(d[target]))
        for source in (FAMS if wide else FAMS[:3]) + ['random']:
            for scale in ('own length',):
                for al in (1, 3):
                    key = 'layer %d | %s | %s | %s | x%d' % (s, target, source, scale, al)
                    if key in out: continue
                    if source == 'random':
                        vec = {}
                        for a, b in items:
                            for i in (a, b): g = rnd.standard_normal(1280).astype(np.float32); vec[i] = al * g * n / np.linalg.norm(g)
                    else: vec = al * d[source] * n / np.linalg.norm(d[source])
                    out[key] = dict(items=2 * len(items), **steer(s, vec, items)); json.dump(out, open(OUT, 'w'))
                    print(key, out[key], round(time.time() - t0), flush=True)
print('done', flush=True)
