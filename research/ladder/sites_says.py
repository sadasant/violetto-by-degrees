"""What does a mask from sites.json write, right or wrong? Asks every n-th pool question on the native bench.
usage: python sites_says.py <mask name> [how many questions]     (run from /tmp, with nothing else using /dev/shm/work.gguf)"""
import collections, json, sys
from lab import *
HERE = ROOT/'research/ladder'; pool = json.load(open(HERE/'pool.json')); S = json.load(open(HERE/'sites.json'))['masks']
lab = Lab(pool); lab.set(S[sys.argv[1]]['packs'])
ids = list(range(len(pool))) if len(sys.argv) < 3 else list(range(0, len(pool), len(pool) // int(sys.argv[2])))
said = []
for at in range(0, len(ids), 32): said += lab.gen(ids[at:at+32], 6)
print(sys.argv[1], ':', sum(g['ids'] == pool[i]['ref'] for g, i in zip(said, ids)), 'exact of', len(ids))
print('most common:', collections.Counter(g['text'] for g in said).most_common(8))
for g, i in zip(said, ids): print(repr(pool[i]['q']), '| reference', repr(pool[i]['text']), '| wrote', repr(g['text']))
lab.close()
