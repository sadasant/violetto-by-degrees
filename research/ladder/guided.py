"""Removal search guided by gradients: PyTorch ranks the packs, the native bench decides."""
import json, sys, time, warnings
warnings.filterwarnings('ignore')
import torch
from search import *
from gates import Gated, load

class Guide:
    def __init__(self, pool):
        self.pool = pool; self.lab = Lab(pool); self.g = Gated(load())
    def harm(self, have, targets, cap=3.0):
        """Estimated loss of margin if a present pack were removed (and gain if an absent one came back)."""
        self.g.set(have); ga = torch.zeros(48); gf = torch.zeros(48, 26)
        for i in targets:
            for x in (self.g.attn, self.g.ffn): x.grad = None
            m, _ = self.g.score(self.pool[i]['input'], self.pool[i]['ref'])
            m.clamp(max=cap).sum().backward(); ga += self.g.attn.grad; gf += self.g.ffn.grad
        h = {'a%d' % L: ga[L].item() for L in range(48)}
        h.update({'f%d-%d' % (L, k): gf[L, k].item() for L in range(48) for k in range(26)})
        return h

    def prune(self, targets, tau, start=None, protect=(), log=None, frac=0.08):
        s = Search(self.lab, targets, tau); protect = set(protect); have = set(NET) if start is None else set(start)
        assert s.ok(have), 'targets fail on the starting mask'
        kept = set()            # packs that could not be removed alone from the current mask
        k = None; grads = 0
        while True:
            # a shared strip goes for free once its layer has no channel group
            idle = {'d%d' % L for L in range(48) if 'd%d' % L in have and not any(('f%d-%d' % (L, j)) in have for j in range(26))} - protect
            if idle and s.ok(have - idle): have -= idle
            cand = [u for u in have if u[0] in 'af' and u not in protect and u not in kept]
            if not cand: break
            h = self.harm(have, targets); grads += 1
            cand.sort(key=lambda u: h[u] / SIZES['packs'][u])
            k = max(1, int(frac * len(cand))) if k is None else k
            progressed = False
            while cand and not progressed:
                chunk = set(cand[:k])
                if s.ok(have - chunk):
                    have -= chunk; progressed = True; k = max(1, min(int(k * 1.5) + 1, len(cand) // 4))
                    if log: log(dict(event='removed', n=len(chunk), left=len(have), mb=round(mb(have), 2), trials=s.trials, grads=grads))
                elif k > 1: k = max(1, k // 2)
                else: kept |= chunk; cand = cand[1:]
            if progressed: kept = set()      # the mask changed, so earlier refusals may no longer hold
            elif not cand: break
        # strips that are still needed stay; try each remaining one
        for d in sorted(u for u in have if u[0] == 'd' and u not in protect):
            if s.ok(have - {d}): have.discard(d)
        self.lab.set(have)
        if log: log(dict(event='done', left=len(have), mb=round(mb(have), 2), trials=s.trials, grads=grads))
        return have

    def finish(self, mask, targets, tau, protect=(), log=None):
        """Take a mask learned on the float32 checkpoint to the real file: add packs back until the
        targets pass natively, then remove whatever the real file does not need."""
        s = Search(self.lab, targets, tau); have = {k for k in mask if k[0] in 'af'} | set(protect)
        have |= {'d%d' % L for L in range(48) if any(('f%d-%d' % (L, j)) in have for j in range(26))}
        added = 0
        while not s.ok(have) and added < 60:
            # Shortlist absent packs by the gradient, then measure each on the real file and keep the best three.
            h = self.harm(have, s.targets[:1])                 # the target that just failed is first in line
            out = [u for u in NET if u[0] in 'af' and u not in have]
            absent = list(dict.fromkeys(sorted(out, key=lambda u: -h[u] / SIZES['packs'][u])[:16] + sorted(out, key=lambda u: -h[u])[:16]))   # best per byte, and best outright
            if not absent: break
            with_strip = lambda u: {u, 'd' + u[1:].split('-')[0]} if u[0] == 'f' else {u}
            base = s.margin(have); gains = sorted(((s.margin(have | with_strip(u)) - base, u) for u in absent), reverse=True)
            for gain, u in gains[:3]: have |= with_strip(u); added += 1
            if log: log(dict(event='repair step', margin=round(base, 3), best_gain=round(gains[0][0], 3), added=added))
        if log: log(dict(event='repaired', added=added, mb=round(mb(have), 2), trials=s.trials))
        if not s.ok(have): return have                         # could not be repaired within the cap: report it as it is
        return self.prune(targets, tau, start=have, protect=protect, log=log)

if __name__ == '__main__':
    OUT = HERE/'logs'; OUT.mkdir(parents=True, exist_ok=True)
    pool = json.load(open(ROOT/'research/ladder/pool.json')); index = {p['id']: i for i, p in enumerate(pool)}
    tau = float(sys.argv[1]); G = Guide(pool)
    for qid in sys.argv[2:]:
        i = index[qid]; t = time.time(); f = open(OUT/('guided-removal-%s.jsonl' % qid), 'w')
        def log(e): e['t'] = round(time.time() - t); f.write(json.dumps(e) + '\n'); f.flush()
        log(dict(event='start', id=qid, q=pool[i]['q'], tau=tau))
        have = G.prune([i], tau, log=log)
        toks = pool[i]['input'] + pool[i]['ref']
        log(dict(event='result', packs=sorted(have), net_mb=round(mb(have), 2), vocab_mb=round(vocab_mb(toks), 2), margin=G.lab.eval([i], True)[0]['margin']))
        print(qid, round(mb(have), 2), round(vocab_mb(toks), 2), round(time.time() - t), flush=True)
