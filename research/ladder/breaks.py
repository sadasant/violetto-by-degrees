"""Where does a join first go wrong? The join of sites A and B answers 29 questions fewer than the sites did.
For each of those, and for a matched answer the join kept, this holds parts of the join at zero and asks again:
  upto:k      the site's mask plus the other site's packs in layers below k   (a path from the site to the join)
  without:L   the join without the other site's packs in layer L               (does the answer come back?)
  with:L      the site's mask with only the other site's packs in layer L      (is that layer enough to break it?)
  minus:p     the join without the single pack p
usage: python breaks.py     (run from /tmp; a restart picks up where it stopped, from breaks.json)"""
import json, time
from sites import tidy, pool, index, HERE, OUT
from search import *
STATE = HERE/'breaks.json'
S = json.load(open(HERE/'sites.json'))['masks']; floor = set(json.load(open(HERE/'ladder.json'))['rungs'][0]['packs'])
JOIN = set(S['A|B']['packs'])

def layer(p): return int(p[1:].split('-')[0])
def choices(mask): return {p for p in mask if p[0] in 'af'}      # a strip follows its groups, so it is not a choice

def cases(home):
    """The site's answers the join broke, and for each the kept answer nearest to it in margin on the site's mask."""
    mine, joined = S[home]['exact'], S['A|B']['exact']
    broken = sorted(q for q in mine if q not in joined); kept = sorted((q for q in mine if q in joined), key=lambda q: mine[q])
    controls = []
    for q in sorted(broken, key=lambda q: mine[q]):
        c = min((k for k in kept if k not in controls), key=lambda k: abs(mine[k] - mine[q])); controls.append(c)
    return broken, controls

def plan(home):
    """Every mask to ask for one site, by name, with the questions to ask it."""
    own = set(S[home]['packs']); extra = choices(JOIN) - choices(own); broken, controls = cases(home)
    layers = sorted({layer(p) for p in extra}); at = lambda L: {p for p in extra if layer(p) == L}
    jobs = [('home', own, broken + controls), ('join', JOIN, broken + controls)]
    jobs += [('upto:%d' % k, tidy(own | {p for p in extra if layer(p) < k}, floor), broken) for k in range(1, 48)]
    jobs += [('without:%d' % L, tidy(JOIN - at(L), floor), broken + controls) for L in layers]
    jobs += [('with:%d' % L, tidy(own | at(L), floor), broken + controls) for L in layers]
    jobs += [('minus:' + p, tidy(JOIN - {p}, floor), broken + controls) for p in sorted(extra, key=lambda p: (layer(p), p))]
    return jobs

if __name__ == '__main__':
    state = json.load(open(STATE)) if STATE.exists() else {}
    f = open(OUT/'breaks-log.jsonl', 'a'); t0 = time.time()
    def log(e): e['t'] = round(time.time() - t0); f.write(json.dumps(e) + '\n'); f.flush(); print(e, flush=True)
    lab = Lab(pool)
    def ask(mask, qs):
        lab.set(mask); out = {}
        for r in lab.eval([index[q] for q in qs], True):
            out[pool[r['i']]['id']] = dict(m=[round(x, 3) for x in r['margin']], x=r['exact'], **({} if r['exact'] else dict(g=r['got'])))
        return out
    for phase in ('home', 'join', 'upto', 'without', 'with', 'minus'):      # both sites' layers first, single packs last
        for home in 'AB':
            mine = state.setdefault(home, {}); broken, controls = cases(home)
            mine['broken'], mine['controls'] = broken, controls
            todo = [j for j in plan(home) if j[0].split(':')[0] == phase and j[0] not in mine]
            if not todo: continue
            log(dict(event='phase', home=home, phase=phase, masks=len(todo), questions=len(todo[0][2])))
            for n, (name, mask, qs) in enumerate(todo):
                mine[name] = ask(mask, qs)
                if phase in ('home', 'join'):                    # what each mask writes when it is not led by the reference
                    mine['says:' + name] = {pool[g['i']]['id']: g['text'] for g in lab.gen([index[q] for q in broken], 8)}
                if n % 8 == 7 or n + 1 == len(todo): json.dump(state, open(STATE, 'w'))
            log(dict(event='phase done', home=home, phase=phase))
    log(dict(event='done')); lab.close()
    time.sleep(10**8)   # under a supervisor: finishing must not look like a crash
