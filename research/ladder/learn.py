"""Learn a mask by gradient descent: every pack gets a gate that is pushed towards 0 by its size
and held open by the answer's margin. Gates are noisy while learning so that half-open gates are
unreliable and the solution drifts to open-or-shut (the hard-concrete gate of Louizos et al., 2018)."""
import json, math, random, sys, time, warnings
warnings.filterwarnings('ignore')
import torch
from search import *
from gates import Gated, load
BETA, LO, HI = 2 / 3, -0.1, 1.1

def learn(g, pool, targets, steps, lam, tau, log, lr=0.1, init=1.5, seed=0, floor=None, keep=0.5, batch=None):
    torch.manual_seed(seed); random.seed(seed)
    size_a = torch.tensor([SIZES['packs']['a%d' % L] for L in range(48)], dtype=torch.float32)
    size_f = torch.tensor([[SIZES['packs']['f%d-%d' % (L, k)] for k in range(26)] for L in range(48)], dtype=torch.float32)
    size_d = torch.tensor([SIZES['packs']['d%d' % L] for L in range(48)], dtype=torch.float32)
    total = size_a.sum() + size_f.sum() + size_d.sum()
    ta = torch.full((48,), init, requires_grad=True); tf = torch.full((48, 26), init, requires_grad=True)
    if floor is not None:   # packs already paid for stay open and cost nothing
        fa = torch.tensor([float('a%d' % L in floor) for L in range(48)]); ff = torch.tensor([[float('f%d-%d' % (L, k) in floor) for k in range(26)] for L in range(48)])
    else: fa = torch.zeros(48); ff = torch.zeros(48, 26)
    opt = torch.optim.Adam([ta, tf], lr=lr, betas=(0.8, 0.9))   # short memory: the margin term switches on and off
    def gate(t, noisy):
        if noisy:
            u = torch.rand_like(t).clamp(1e-6, 1 - 1e-6); s = torch.sigmoid((u.log() - (1 - u).log() + t) / BETA)
        else: s = torch.sigmoid(t)
        return (s * (HI - LO) + LO).clamp(0, 1)
    def open_prob(t): return torch.sigmoid(t - BETA * math.log(-LO / HI))
    def binary():
        return {'d%d' % L for L in range(48) if (tf[L] > 0).any() or ff[L].any()} | {'a%d' % L for L in range(48) if ta[L] > 0 or fa[L]} | {'f%d-%d' % (L, k) for L in range(48) for k in range(26) if tf[L, k] > 0 or ff[L, k]}
    need = (lambda i: tau[i]) if isinstance(tau, dict) else (lambda i: tau)
    best = spare = None; check = targets if len(targets) <= 8 else targets[:8]
    for step in range(steps):
        for group in opt.param_groups: group['lr'] = lr * min(1.0, 0.1 + 3.0 * (1 - step / steps))   # settle over the last third
        opt.zero_grad()
        ga, gf = gate(ta, True), gate(tf, True)
        g.attn = torch.maximum(ga, fa); g.ffn = torch.maximum(gf, ff)
        hinge = 0; worst = 9e9
        for i in (targets if batch is None else random.sample(targets, batch)):
            m, _ = g.score(pool[i]['input'], pool[i]['ref']); hinge = hinge + torch.relu(need(i) - m).sum(); worst = min(worst, (m.min() - need(i)).item())
        pf = open_prob(tf) * (1 - ff)
        strips = (size_d * (1 - (1 - pf).prod(1)) * (1 - ff.max(1).values)).sum()      # a layer's shared strip is needed once any of its groups is open
        expected = ((open_prob(ta) * (1 - fa) * size_a).sum() + (pf * size_f).sum() + strips) / total
        price = lam if step < 0.7 * steps else lam * 0.1      # last phase: stop shrinking, win the margin back
        (hinge + price * expected).backward(); opt.step()
        late = step >= 0.7 * steps and len(targets) <= 3
        if step % 10 == 9 or step == steps - 1 or (late and step % 2):
            have = binary(); g.set(have)
            with torch.no_grad(): hard = min(g.score(pool[i]['input'], pool[i]['ref'])[0].min().item() / need(i) for i in check)
            if late and hard >= keep and (best is None or mb(have) < mb(best)): best = have
            if late and (spare is None or hard > spare[0]): spare = (hard, have)
            if not (step % 10 == 9 or step == steps - 1): continue
            log(dict(event='step', step=step + 1, hinge=round(float(hinge), 3), noisy_margin=round(worst, 2), expected_mb=round(float(expected * total) / 1e6, 1),
                     open=len(have), binary_mb=round(mb(have), 1), binary_margin=round(hard, 2)))
    return best or (spare and spare[1]), binary()   # the smallest late mask that held half its margin, else the sturdiest late mask

if __name__ == '__main__':
    OUT = HERE/'logs'; OUT.mkdir(parents=True, exist_ok=True)
    pool = json.load(open(ROOT/'research/ladder/pool.json')); index = {p['id']: i for i, p in enumerate(pool)}
    steps, lam, tau = int(sys.argv[1]), float(sys.argv[2]), float(sys.argv[3]); g = Gated(load())
    for qid in sys.argv[4:]:
        t = time.time(); f = open(OUT/('learned-mask-%s-lam%g.jsonl' % (qid, lam)), 'w')
        def log(e): e['t'] = round(time.time() - t); f.write(json.dumps(e) + '\n'); f.flush(); print(qid, e, flush=True)
        best, last = learn(g, pool, [index[qid]], steps, lam, tau, log)
        log(dict(event='mask', best=sorted(best or []), best_mb=round(mb(best), 1) if best else None, last=sorted(last)))
