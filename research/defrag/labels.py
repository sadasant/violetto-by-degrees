"""Can a pack be labelled with a subject?
From the masks of packs.py and wide.py, a pack is called particular to a wording when every seed of that wording chose
it and at most a fifth of the masks learned for other wordings did. Constant wordings are left out (see wide.md).
That is a label by association. The test here is whether it is also a label by need: the packs particular to one
wording are removed from the whole model, and the eight usable wordings are asked on the 4-bit file. If the label
means something, that wording should lose its answers and the others should keep theirs. As a control, the same
number of other packs outside degree I is removed, drawn at random twice.
usage: python labels.py     (run from /tmp; needs /tmp/llama and build/full.gguf; writes labels.json)"""
import json, random, sys, time
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'ladder'))
from search import *
pool = json.load(open(HERE.parent/'ladder/pool.json'))
WORDINGS = dict(LG=('comparison-2', 'comparison-3'), SL=('comparison-0', 'comparison-1'), SUB=('arithmetic-1',), DIST=('arithmetic-9',),
                MEMBER=('parity-2', 'parity-3'), ENTRIES=('counting-1',), NUMBERS=('counting-6',), HD=('arithmetic-6', 'arithmetic-7'))
asked = sorted(i for i, p in enumerate(pool) if any(p['form'] in f for f in WORDINGS.values()))
M = {n: dict(m, share=0.6) for n, m in json.load(open(HERE/'packs.json'))['masks'].items()}; M.update(json.load(open(HERE/'wide.json'))['masks'])
M = {n: set(m['packs']) for n, m in M.items() if m['share'] == 0.6 and m['wording'] in WORDINGS}
of = {n: m['wording'] for n, m in dict(json.load(open(HERE/'packs.json'))['masks'], **json.load(open(HERE/'wide.json'))['masks']).items() if n in M}
floor = set(json.load(open(HERE.parent/'ladder/ladder.json'))['rungs'][0]['packs'])          # degree I
outside = sorted(k for k in NET if k[0] in 'af' and k not in floor)
def particular(w):
    mine = [n for n in M if of[n] == w]; others = [n for n in M if of[n] != w]
    return sorted(k for k in outside if all(k in M[n] for n in mine) and sum(k in M[n] for n in others) <= 0.2 * len(others))
OUT = HERE/'labels.json'; out = json.load(open(OUT)) if OUT.exists() else {}; t0 = time.time()
lab = Lab(pool); rnd = random.Random(5)
def ask(key, removed, **more):
    if key in out: return
    lab.set(set(NET) - set(removed)); r = lab.eval(asked); exact = {pool[x['i']]['id'] for x in r if x['exact']}
    out[key] = dict(removed=len(removed), removed_mb=round(sum(SIZES['packs'][k] for k in removed) / 1e6, 2), packs=sorted(removed),
                    **{w: sum(pool[i]['id'] in exact for i in asked if pool[i]['form'] in f) for w, f in WORDINGS.items()}, **more)
    json.dump(out, open(OUT, 'w')); print(key, {k: v for k, v in out[key].items() if k != 'packs'}, round(time.time() - t0), flush=True)
ask('nothing removed', [])
for w in ('LG', 'HD', 'SUB'):                # least/greatest has five seeds; the other two have two
    part = particular(w); rest = [k for k in outside if k not in part]
    ask('particular to %s' % w, part, seeds=sum(of[n] == w for n in M))
    for draw in (1, 2): ask('as many others as %s, draw %d' % (w, draw), rnd.sample(rest, len(part)))
lab.close(); print('done', flush=True)
