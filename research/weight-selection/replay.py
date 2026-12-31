"""Recount the quantized answers and emit the data for Figure 4 on stdout."""

import csv
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

here = Path(__file__).parent
panel = json.loads((here / 'panel.json').read_text())
with (here / 'routes.csv').open(newline='') as stream:
    routes = [row for row in csv.DictReader(stream) if row['runtime'] == 'q4']

questions = [list(map(int, re.findall(r'\d+', r['q']))) for r in panel['rows']]
assert len(questions) == 48 and questions[1::2] == [q[::-1] for q in questions[::2]]
assert len({tuple(sorted(q)) for q in questions}) == 24
assert not {tuple(sorted(q)) for q in questions} & set(map(tuple, panel['prior']))
options = ['A', '32001', '32003', '32005']
methods = ['original', 'fixed', 'digits']
totals = [0, 0, 0]
starts = []
breakdown = defaultdict(Counter)
for seed in ['31000', '31002']:
    runs = json.loads((here / f'q4-{seed}.json').read_text())
    records = [row for row in routes if row['start'] == seed]
    scores = dict.fromkeys(options, 0)
    outputs = []
    for i, ((x, y), row) in enumerate(zip(questions, records, strict=True)):
        assert row['question'] == f'Of {x} and {y}, which is smaller?'
        assert row['wording'] == ('A' if len(str(x)) < len(str(y)) else '32001')
        ref = [15 + int(d) for d in str(min(x, y))] + [11035, 568, 151643]
        assert panel['rows'][i]['ref'] == ref
        answers = {}
        for key in options:
            tokens = runs[key][i]['w']
            assert tokens[-3:] == ref[-3:] and all(15 <= t <= 24 for t in tokens[:-3])
            assert (tokens == ref) == bool(int(row[key]))
            scores[key] += tokens == ref
            answers[key] = ''.join(str(t - 15) for t in tokens[:-3])
        outputs.append(answers)

    fixed = max(scores, key=scores.get)
    choices = [['A', fixed, row['wording']] for row in records]
    for (x, y), row in zip(questions, records):
        length = 'same' if len(str(x)) == len(str(y)) else 'different'
        original = int(row['A'])
        for name, key in [('original', 'A'), ('add set 1', '32001'), ('fixed', fixed),
                          ('four derivatives', row['four']), ('digits', row['wording'])]:
            correct = int(row[key])
            breakdown[name][length] += correct
            breakdown[name]['recovered'] += correct > original
            breakdown[name]['lost'] += correct < original
    counts = [sum(int(row[key]) for row, key in zip(records, keys)) for keys in zip(*choices)]
    print(seed, scores, dict(zip(methods, counts)), file=sys.stderr)
    totals = [a + b for a, b in zip(totals, counts)]
    starts.append({'seed': seed, 'choices': choices, 'answers': outputs})

# One column per layer. Row zero is attention, then feed-forward groups 0 to 25.
masks = {}
for seed, packs in panel['masks'].items():
    indices = []
    for pack in packs:
        if pack.startswith('d'):  # Shared packs have no attention or channel gate.
            continue
        layer, *group = map(int, pack[1:].split('-'))
        row = 0 if pack.startswith('a') else group[0] + 1
        assert 0 <= layer < 48 and 0 <= row <= 26
        indices.append(row * 48 + layer)
    masks[seed] = sorted(indices)

print('Totals:', dict(zip(methods, totals)), file=sys.stderr)
for name, counts in breakdown.items():
    print(name, dict(counts), file=sys.stderr)
data = dict(pairs=questions[::2], starts=starts, masks=masks, totals=totals)
print('export const selection = ' + json.dumps(data, separators=(',', ':')) + ';')
