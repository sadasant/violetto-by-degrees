"""Write the ladder into the files the site and its tools read. Nothing here needs the model.
From spec.json (which packs and questions each degree has) and pool.json (the questions):
  recipe/ranges.json.gz    the vocabulary slabs e0..e4 become 593 pages t0..t592 of 256 token rows
  recipe/stages.json       the packs each degree adds, in bundle order
  recipe/trajectories.json prompt and answer tokens of every listed question
  site/questions.json      the menu, with the digest the page checks an answer against and the kind of question it is
  evidence/ladder-questions.csv  the same questions for reading
Then `python3 tools/prepare.py --rebuild-bank` cuts the bundles."""
import csv, gzip, hashlib, json
from pathlib import Path

HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]
EMB, W, NTOK, PAGES = 5960320, 1050, 151680, 593
spec = json.loads((HERE/'spec.json').read_text()); pool = {p['id']: p for p in json.loads((HERE/'pool.json').read_text())}
ladder = json.loads((HERE/'ladder.json').read_text())['rungs']

spans = json.loads(gzip.decompress((ROOT/'recipe/ranges.json.gz').read_bytes()))
if 'e0' in spans:
    for c in range(5): del spans['e%d' % c]
    for p in range(PAGES):
        rows = min(256, NTOK - p*256)
        # A row is five 210-byte blocks. Written field by field a page compresses 10% better than row by row.
        spans['t%d' % p] = [[EMB + p*256*W + c*210 + off, rows, W, width] for c in range(5) for off, width in ((0, 128), (128, 64), (192, 16), (208, 2))]
    (ROOT/'recipe/ranges.json.gz').write_bytes(gzip.compress(json.dumps(spans, separators=(',', ':')).encode(), compresslevel=9, mtime=0))
first = lambda k: min(r[0] for r in spans[k])

# What the page calls each form of question. Two forms that ask the same thing in two directions are one kind.
KINDS = {'arithmetic-0': 'sums', 'arithmetic-1': 'subtraction', 'arithmetic-2': 'multiplication', 'arithmetic-3': 'division', 'arithmetic-4': 'multiplying by one',
         'arithmetic-5': 'adding zero', 'arithmetic-6': 'half or double', 'arithmetic-7': 'half or double', 'arithmetic-8': 'a number minus itself',
         'arithmetic-9': 'distance between two numbers', 'comparison-0': 'smaller or larger of two', 'comparison-1': 'smaller or larger of two',
         'comparison-2': 'least or greatest of three', 'comparison-3': 'least or greatest of three', 'comparison-8': 'is the first smaller or larger',
         'comparison-9': 'is the first smaller or larger', 'counting-0': 'letters in a string', 'counting-1': 'entries in a list', 'counting-2': 'one letter in a string',
         'counting-3': 'digits of a number', 'counting-4': 'next or previous integer', 'counting-5': 'next or previous integer', 'counting-6': 'numbers in a list',
         'counting-7': 'integers in a range', 'counting-8': 'spaces in a line', 'counting-9': 'next in a sequence', 'parity-0': 'is it even or odd',
         'parity-1': 'is it even or odd', 'parity-2': 'even or odd one of three', 'parity-3': 'even or odd one of three', 'parity-4': 'even or odd entries in a list',
         'parity-5': 'even or odd entries in a list', 'parity-6': 'is the sum even or odd', 'parity-7': 'is the sum even or odd',
         'parity-8': 'even or odd integers in a range', 'parity-9': 'even or odd integers in a range', 'menu': 'plain words', 'worked': 'worked answer'}

# The one worked answer the site already had. Only the complete model is asked for it.
worked = next(r for r in map(json.loads, (ROOT/'evidence/five-answers.jsonl').read_text().splitlines()) if r['id'] == 'outfits')
pool['outfits'] = dict(id='outfits', q='I have 3 shirts and 4 hats. How many different shirt-and-hat pairs can I wear? Show why.', a='12', topic='menu', form='worked',
                       input=worked['input'], ref=worked['ids'], text=worked['text'], full_margin=None, worked=True)

rungs = spec['rungs'] + [dict(packs=[k for k in spans if k[0] not in 'tv'], questions=spec['top'] + ['outfits'], everything=True)]
stages, seen, questions, rows = [], set(), [], []
for stage, rung in enumerate(rungs):
    # 'carried' questions were cut for this degree but the browser disagreed. Their pages stay, so the verified bundles do not change.
    pages = sorted({t // 256 for q in rung['questions'] + rung.get('carried', []) for t in pool[q]['input'] + pool[q]['ref']})
    keys = list(spans) if rung.get('everything') else ['core'] + [k for k in rung['packs'] if k[0] not in 'tve'] + ['t%d' % p for p in pages] + ['v%d' % p for p in pages]
    keys = sorted((k for k in dict.fromkeys(keys) if k not in seen), key=first); seen |= set(keys); stages.append(keys)
    for q in rung['questions']:
        p = pool[q]; body = json.dumps([p['input'], p['ref'], p['text']], separators=(',', ':'), ensure_ascii=False).encode()
        questions.append(dict(id=q, stage=stage, kind=KINDS[p['form']], q=p['q'], **(dict(worked=True) if p.get('worked') else {}), digest=hashlib.sha256(body).hexdigest()))
        moved = next((k for k, r in enumerate(spec['rungs']) if q in r.get('carried', [])), None)
        margin = ladder[stage]['exact'].get(q) if stage < len(spec['rungs']) else p['full_margin']
        rows.append([q, stage + 1, p['topic'], p['form'], p['q'], p['a'] or p['text'].split('}')[0], p['text'], '' if margin is None else '%.2f' % margin, '' if moved is None else moved + 1])
assert seen == set(spans)
# Where every question of a kind listed up to some degree has one answer, that answer needs no reading of the question.
# The page says so: such a question carries the answer its kind has had so far.
for q in questions:
    a = {pool[o['id']]['a'] for o in questions if o['kind'] == q['kind'] and o['stage'] <= q['stage']}
    if len(a) == 1 and min(a) and sum(o['kind'] == q['kind'] and o['stage'] <= q['stage'] for o in questions) >= 4: q['only'] = min(a)   # two or three alike can be chance
(ROOT/'recipe/stages.json').write_text(json.dumps(stages, separators=(',', ':')))
(ROOT/'recipe/trajectories.json').write_text(json.dumps({q['id']: dict(input=pool[q['id']]['input'], ids=pool[q['id']]['ref']) for q in questions}, separators=(',', ':')))
(ROOT/'site/questions.json').write_text('[\n' + ',\n'.join(json.dumps(q, separators=(',', ':'), ensure_ascii=False) for q in questions) + '\n]\n')
with open(ROOT/'evidence/ladder-questions.csv', 'w', newline='') as f:
    out = csv.writer(f); out.writerow(['id', 'degree', 'kind', 'form', 'question', 'answer', 'reference_text', 'native_margin', 'native_bench_first_listed_it_at_degree']); out.writerows(rows)
print([len(s) for s in stages], 'packs per degree;', [sum(q['stage'] == s for q in questions) for s in range(len(stages))], 'questions')
