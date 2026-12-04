"""Find a small mask that keeps a list of target questions exact, by removing packs and re-testing."""
import json, random, sys, time
from lab import *
SIZES = json.load(open(str(Path(__file__).resolve().parent) + '/sizes.json'))
NET = sorted(k for k in SPANS if not is_vocab(k) and k != 'core')

def mb(packs): return sum(SIZES['packs'][k] for k in set(packs) | {'core'} if not is_vocab(k)) / 1e6
def vocab_mb(tokens):
    ps = {t // 256 for t in tokens}
    return (sum(SIZES['emb_pages'][p] for p in ps) + sum(SIZES['packs']['v%d' % p] for p in ps)) / 1e6

class Search:
    def __init__(self, lab, targets, tau, log=None):
        self.lab, self.targets, self.tau, self.trials, self.log = lab, list(targets), tau, 0, log
    def ok(self, packs):
        self.lab.set(packs); self.trials += 1
        for n, i in enumerate(self.targets):
            r = self.lab.eval([i])[0]
            if not r['exact'] or min(r['margin']) < self.tau:
                self.targets.insert(0, self.targets.pop(n)); return False   # test the fragile one first next time
        return True
    def margin(self, packs):
        self.lab.set(packs); return min(min(self.lab.eval([i], True)[0]['margin']) for i in self.targets)

    def reduce(self, have, units, chunk):
        """units: lists of pack IDs. Try to drop them chunk by chunk, halving a chunk that cannot go as a whole."""
        have = set(have)
        def attempt(us):
            nonlocal have
            keys = {k for u in us for k in u} & have
            if not keys: return
            if self.ok(have - keys):
                have -= keys
                if self.log: self.log(dict(event='removed', n=len(keys), left=len(have), mb=round(mb(have), 2), trials=self.trials))
                return
            if len(us) > 1:
                attempt(us[:len(us)//2]); attempt(us[len(us)//2:])
        for i in range(0, len(units), chunk): attempt(units[i:i+chunk])
        self.lab.set(have)
        return have

def layer_units(have):
    """One unit per attention layer, one per feed-forward layer (its channel groups and shared strip)."""
    units = []
    for L in range(48):
        if 'a%d' % L in have: units.append(['a%d' % L])
        f = [k for k in have if k.startswith('f%d-' % L) or k == 'd%d' % L]
        if f: units.append(sorted(f))
    return units
def group_units(have):
    return [[k] for k in sorted(have) if k[0] == 'f']
def strip_units(have):
    """A shared strip is useless once its layer has no channel group left."""
    return [['d%d' % L] for L in range(48) if 'd%d' % L in have]

def minimal(lab, targets, tau, protect=(), start=None, seed=0, log=None):
    """Greedy removal to a mask from which no single unit can be dropped."""
    s = Search(lab, targets, tau, log); rng = random.Random(seed); protect = set(protect)
    have = set(NET) if start is None else set(start)
    assert s.ok(have), 'targets fail on the starting mask'
    free = lambda units: [u for u in ([k for k in u if k not in protect] for u in units) if u]
    # rank whole layers by how little the margin drops without them, then remove the harmless ones first
    units = free(layer_units(have)); scored = []
    for u in units: scored.append((s.margin(have - set(u)), u))
    scored.sort(key=lambda x: -x[0])
    if log: log(dict(event='layer-ranking', ranking=[(round(m, 2), u[0].split('-')[0]) for m, u in scored]))
    have = s.reduce(have, [u for _, u in scored], 8)
    while True:
        before = len(have); first = s.trials < 400
        g = free(group_units(have)); rng.shuffle(g); have = s.reduce(have, g, 16 if first else 2)
        have = s.reduce(have, free(strip_units(have)), 4)
        u = free(layer_units(have)); rng.shuffle(u); have = s.reduce(have, u, 1)
        if log: log(dict(event='pass', left=len(have), mb=round(mb(have), 2), trials=s.trials))
        if len(have) == before: break
    return have
