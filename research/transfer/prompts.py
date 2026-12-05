"""The prompts both models read. Two kinds:
  generic: the thousand evidence questions, to fit the map between the models' activations.
  family:  pairs of questions that differ in one word and ask for opposite things, to find a direction and test it.
usage: python prompts.py"""
import csv, json, random
from tokenizers import Tokenizer
from common import HERE
V = Tokenizer.from_file('/tmp/qwen/violetto-tok/tokenizer.json')
tok = lambda s: V.encode(s, add_special_tokens=False).ids
rnd = random.Random(7); first = lambda n: str(n)[0]
# name: (wording, side a, side b, the evidence forms with this wording, which a map that "never saw the family" leaves out)
FAMILIES = {
    'least-greatest': ('Take the {w} of these integers: {x}.', 'least', 'greatest', ['comparison-2', 'comparison-3']),
    'half-double': ('What is {w} the number {x}?', 'half', 'double', ['arithmetic-6', 'arithmetic-7']),
    'smaller-larger': ('Which value is {w}: {x}?', 'smaller', 'larger', ['comparison-0', 'comparison-1']),
    'even-odd': ('Is the integer {x} {w}? Reply yes or no.', 'even', 'odd', ['parity-0', 'parity-1']),
}
def items(name, n):
    """n distinct items whose two answers begin with different tokens, so the first answer token tells them apart."""
    seen = {}
    while len(seen) < n:
        if name == 'least-greatest':
            t = rnd.sample(range(1, 100), 3)
            if len({first(x) for x in t}) < 3: continue
            x, a, b = ', '.join(map(str, t)), min(t), max(t)
        elif name == 'half-double':
            m = 2 * rnd.randint(1, 199); a, b = m // 2, 2 * m; x = str(m)     # even numbers up to 398: there are too few below 100
            if first(a) == first(b): continue
        elif name == 'smaller-larger':
            t = rnd.sample(range(1, 100), 2)
            if first(t[0]) == first(t[1]): continue
            x, a, b = '%d or %d' % tuple(t), min(t), max(t)
        else:
            m = rnd.randint(1, 99); x = str(m); a, b = ('yes', 'no') if m % 2 == 0 else ('no', 'yes')
        seen.setdefault(x, (a, b))
    return list(seen.items())
P = []
for r in csv.DictReader(open(HERE.parents[1]/'evidence/thousand-questions.csv')):
    P.append(dict(id=r['id'], set='generic', form=r['form'], text=r['question'], answer=r['answer'], q=tok(r['question'])))
for name, (wording, wa, wb, forms) in FAMILIES.items():
    for k, (x, (a, b)) in enumerate(items(name, 90 if name != 'even-odd' else 80)):
        qa, qb = tok(wording.format(w=wa, x=x)), tok(wording.format(w=wb, x=x))
        diff = [i for i in range(len(qa)) if qa[i] != qb[i]]; assert len(qa) == len(qb) and len(diff) == 1, (qa, qb)
        for side, q, ans in (('a', qa, a), ('b', qb, b)):
            P.append(dict(id='%s-%02d%s' % (name, k, side), set='family', family=name, item=k, side=side, split='fit' if k < 50 else 'test',
                          word=diff[0], text=wording.format(w=wa if side == 'a' else wb, x=x), answer=str(ans), q=q))
json.dump(dict(families={k: dict(wording=v[0], a=v[1], b=v[2], forms=v[3]) for k, v in FAMILIES.items()}, prompts=P), open(HERE/'prompts.json', 'w'))
print(len(P), 'prompts;', sum(len(p['q']) + 13 for p in P), 'paired positions')
for name in FAMILIES: print(' ', name, [p['text'] for p in P if p.get('family') == name][:2])
