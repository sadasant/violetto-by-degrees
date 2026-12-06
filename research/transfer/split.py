"""The split that rungs.md only guessed at, run as one model: a degree's packs in the first and the last layers, and the
whole model's packs in between. If a site can read the question and write the answer, and only lacks the middle, this
model should be right about as often as the whole one.
For each degree and each pair of layers (lo, hi): the degree's packs below lo and from hi on, every pack from lo to hi.
(0, 40) and (8, 48) repeat two hybrids of rung.py and must give its counts.
usage: python split.py     (run from /tmp after acts.py v; writes split.json)"""
import json, sys, time
import numpy as np, torch
from tokenizers import Tokenizer
from common import *
sys.path.insert(0, str(HERE.parent/'ladder'))
from gates import Gated, load
torch.set_num_threads(4); t0 = time.time()
P = prompts(); RUNGS = json.load(open(HERE.parent/'ladder/ladder.json'))['rungs']; SIZES = json.load(open(HERE.parent/'ladder/sizes.json'))['packs']
ALL = {'a%d' % L for L in range(48)} | {'f%d-%d' % (L, g) for L in range(48) for g in range(26)}
layer = lambda k: int(k[1:].split('-')[0])
tokv = Tokenizer.from_file('/tmp/qwen/violetto-tok/tokenizer.json'); right = {i: tokv.encode(p['answer'], add_special_tokens=False).ids[0] for i, p in enumerate(P)}
test = sorted((i for i, p in enumerate(P) if p['set'] == 'generic' and int(p['id'].split('-')[-1]) % 5 == 0), key=lambda i: len(P[i]['q']))   # rung.py's 200 held-out questions
top_w = json.load(open(WORK/'acts-v.json'))['top']
g = Gated(load()); model = g.model
OUT = HERE/'split.json'; out = json.load(open(OUT)) if OUT.exists() else {}
for K in (0, 2, 4):
    mask = {k for k in RUNGS[K]['packs'] if k[0] in 'afd'}
    for lo, hi in ((0, 40), (8, 48), (8, 40), (16, 40), (8, 32)):
        key = 'rung %d | whole from %d to %d' % (K, lo, hi)
        if key in out: continue
        site = {k for k in mask if not lo <= layer(k) < hi}                        # what the site holds: the degree's packs outside the middle
        g.set((site & ALL) | {k for k in ALL if lo <= layer(k) < hi}); g.attn.requires_grad_(False); g.ffn.requires_grad_(False)
        tops, _ = first_tokens(model, P, test)
        out[key] = dict(rung=K, lo=lo, hi=hi, site_mb=round(sum(SIZES[k] for k in site) / 1e6, 1), degree_mb=round(sum(SIZES[k] for k in mask) / 1e6, 1),
                        right=sum(tops[i] == right[i] for i in test), same_as_whole=sum(tops[i] == top_w[P[i]['id']] for i in test), of=len(test))
        json.dump(out, open(OUT, 'w')); print(key, out[key], round(time.time() - t0), flush=True)
print('done', flush=True)
