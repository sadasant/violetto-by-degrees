"""Do two wordings of one comparison need the same megabytes?
shared.py found that "least/greatest of three" and "smaller/larger of two" point the same way only from layer 32 on.
This asks the same of the weights, in the ladder's own unit, the pack. Three wordings from the ladder's pool:
  LG  Take the least / greatest of these integers: a, b, c.
  SL  Which value is smaller / larger: a or b?
  HD  What is half / double the number a?           (the unrelated one)
Stages, each stored in packs.json as it finishes (run again to continue):
  attribution  the gradient of each question's margin with respect to every pack's gate, in the whole model:
               a first-order guess at what removing that pack would cost. Averaged per wording, over two halves of its questions.
  masks        a mask learned for 20 questions of one wording on top of degree I, by the ladder's recipe (sites.py).
               LG and SL are learned twice, with two seeds: how far two searches for one job differ is the noise to beat.
               Each mask is then asked the whole pool on the native bench.
  hybrids      one mask's packs below a layer and another's from there on, asked the three wordings.
               If the wordings are stored apart below layer 32 and together above, "SL below, LG above" should still answer SL.
usage: python packs.py [--plan]     (run from /tmp; needs the ladder's setup: /tmp/pt, /tmp/llama, build/full.gguf)"""
import json, sys, time
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'ladder'))
from guided import *
from learn import learn
from sites import tidy, N, LAM, STEPS                           # the ladder's recipe for a rung of 20 questions
STATE = HERE/'packs.json'; CUT = 32
pool = json.load(open(HERE.parent/'ladder/pool.json'))
WORDINGS = dict(LG=('comparison-2', 'comparison-3'), SL=('comparison-0', 'comparison-1'), HD=('arithmetic-6', 'arithmetic-7'))
members = {w: [i for i, p in enumerate(pool) if p['form'] in forms] for w, forms in WORDINGS.items()}
asked = sorted(i for w in members for i in members[w])           # the three wordings: what a hybrid is asked

def pick(w, n):
    """One question from each of the wording's two forms in turn, sturdiest first, as the ladder chose its targets."""
    forms = [sorted((i for i in members[w] if pool[i]['form'] == f), key=lambda i: -pool[i]['full_margin']) for f in WORDINGS[w]]
    return [i for pair in zip(*forms) for i in pair][:n]

targets = {w: pick(w, N) for w in WORDINGS}
layer = lambda k: int(k[1:].split('-')[0])
def splice(below, above, cut=CUT): return {k for k in below if layer(k) < cut} | {k for k in above if layer(k) >= cut}
LEARN = [('LG', 'LG', 0), ('SL', 'SL', 0), ('HD', 'HD', 0), ('LG2', 'LG', 1), ('SL2', 'SL', 1)]      # name, wording, seed
HYBRIDS = [('SL', 'LG'), ('LG', 'SL'), ('LG', 'LG2'), ('LG2', 'LG'), ('SL', 'SL2'), ('SL2', 'SL'), ('SL', 'HD'), ('HD', 'SL'), ('LG', 'HD'), ('HD', 'LG')]   # below, above

if __name__ == '__main__':
    if '--plan' in sys.argv:
        for w in WORDINGS: print(w, len(members[w]), 'in the pool;', [(pool[i]['q'], round(pool[i]['full_margin'], 2)) for i in targets[w][:4]])
        sys.exit()
    state = json.load(open(STATE)) if STATE.exists() else {}
    state.setdefault('targets', {w: [pool[i]['id'] for i in targets[w]] for w in WORDINGS}); state.setdefault('masks', {}); state.setdefault('hybrids', {})
    floor = set(json.load(open(HERE.parent/'ladder/ladder.json'))['rungs'][0]['packs'])          # degree I
    t0 = time.time(); g = None
    def save(): json.dump(state, open(STATE, 'w'))
    def survey(mask, ids):
        lab = Lab(pool); lab.set(mask); r = lab.eval(ids); lab.close()   # the bench is up only while it is asked: learning needs the memory
        return {pool[x['i']]['id']: round(min(x['margin']), 3) for x in r if x['exact']}

    if 'attribution' not in state:
        g = Gated(load()); g.set({'a%d' % L for L in range(48)} | {'f%d-%d' % (L, k) for L in range(48) for k in range(26)}); state['attribution'] = {}
        for w in WORDINGS:
            for half in (0, 1):
                ga = torch.zeros(48); gf = torch.zeros(48, 26); mine = members[w][half::2]
                for i in mine:
                    _, _, a, f = g.attribute(pool[i]['input'], pool[i]['ref']); ga += a; gf += f
                state['attribution']['%s half %d' % (w, half)] = dict(questions=len(mine), attn=[round(x, 4) for x in (ga / len(mine)).tolist()],
                                                                     ffn=[[round(x, 4) for x in row] for row in (gf / len(mine)).tolist()])
                print('attribution', w, half, len(mine), round(time.time() - t0), flush=True)
        save()
    tau = {i: min(2.0, 0.6 * pool[i]['full_margin']) for i in range(len(pool)) if pool[i]['full_margin'] is not None}
    for name, w, seed in LEARN:
        if name in state['masks']: continue
        g = g or Gated(load()); t = time.time()
        _, last = learn(g, pool, targets[w], STEPS, LAM, tau, lambda e: None, floor=floor, batch=2, seed=seed)
        mask = tidy(last, floor)
        state['masks'][name] = dict(wording=w, seed=seed, packs=sorted(mask), net_mb=round(mb(mask), 2), seconds=round(time.time() - t), exact=survey(mask, range(len(pool)))); save()
        print('mask', name, round(mb(mask), 1), 'MB', len(state['masks'][name]['exact']), 'exact', round(time.time() - t0), flush=True)
    for below, above in HYBRIDS:
        name = '%s below %d, %s above' % (below, CUT, above)
        if name in state['hybrids']: continue
        mask = tidy(splice(state['masks'][below]['packs'], state['masks'][above]['packs']), floor)
        state['hybrids'][name] = dict(below=below, above=above, net_mb=round(mb(mask), 2), exact=survey(mask, asked)); save()
        print('hybrid', name, round(mb(mask), 1), 'MB', len(state['hybrids'][name]['exact']), 'exact', round(time.time() - t0), flush=True)
    print('done', flush=True)
