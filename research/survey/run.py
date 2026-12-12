"""Measure the full model and 96 independent cuts. Write the survey JSON to stdout."""
import argparse
import csv
import hashlib
import json
import sys
import tempfile
from contextlib import closing
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'ladder'))
sys.path.insert(0, str(HERE.parents[1] / 'tools'))
import lab
from prepare import MODEL_HASH


def questions():
    # This order also fixes the columns of every probability row.
    groups = {key: [] for key in ('ADD', 'MUL2', 'ZERO', 'SLf', 'SEQ', 'HD2')}
    with (HERE.parent / 'fork/questions.tsv').open() as f:
        for row in csv.DictReader(f, delimiter='\t'):
            if row['route'] in groups:
                group = groups[row['route']]
                form = 'template' if len(group) < 2 else 'reworded'
                group.append((row[form], row['answer']))
    groups['ZERO'] += [('What is 42 plus zero?', '42'), ('What is 16 plus zero?', '16')]
    groups['HD2'] += [('What is half of 12?', '6'), ('What is twice 26?', '52')]
    if any(len(group) != 4 for group in groups.values()):
        raise ValueError('Expected four questions of each kind')
    return groups


def measure(worker, groups):
    if worker.info != dict(ready=24, prefix=30, vocab=lab.NTOK):
        raise ValueError(f'Unexpected prompts or vocabulary: {worker.info}')
    entire = set(lab.SPANS)

    def score(cut, command='score'):
        if not cut <= entire:
            raise ValueError(f'Unknown packs: {cut - entire}')
        worker.set(entire - cut)  # All token and value pages stay present.
        row = worker.ask(command)
        if len(row) != 24 or not all(0 <= p <= 1 for p in row):
            raise ValueError(f'Invalid probabilities for {cut}: {row}')
        return row

    full = score(set())
    cold = score(set(), 'cold')
    for j, (a, b) in enumerate(zip(full, cold)):
        if a != b:
            print(f'Column {j}: {a:.2%} cached, {b:.2%} cold', file=sys.stderr)
    delta = max(abs(a - b) for a, b in zip(full, cold))
    print(f'Full model: largest cached vs cold difference {100 * delta:.6f} points', file=sys.stderr)
    data = dict(questions=groups, full=full)
    for mode in ('attention', 'layer'):
        data[mode] = []
        for i in range(48):
            cut = {f'a{i}'}
            if mode == 'layer':
                cut.add(f'd{i}')
                cut.update(f'f{i}-{j}' for j in range(26))
            row = score(cut)
            data[mode].append(row)
            shift = sum(abs(a - b) for a, b in zip(full, row)) / len(full)
            print(f'{mode} {i}: mean shift {100 * shift:.1f} points', file=sys.stderr)
        if score(set()) != full:
            raise RuntimeError(f'Full model scores did not return after {mode} cuts')
        print(f'{mode}: restored all 24 full model scores exactly', file=sys.stderr)
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bench', type=Path, help='ladder bench beside the llama.cpp CPU libraries')
    parser.add_argument('prospect', type=Path, help='survey worker built from prospect.cpp')
    args = parser.parse_args()
    bench = args.bench.resolve(strict=True)
    prospect = args.prospect.resolve(strict=True)
    with lab.FULL.open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != MODEL_HASH:
            raise ValueError(f'Wrong source GGUF: {lab.FULL}')

    groups = questions()
    with tempfile.TemporaryDirectory(prefix='survey-') as tmp:
        work = str(Path(tmp) / 'model.gguf')
        lab.BENCH, lab.BACKENDS = str(bench), str(bench.parent)
        with closing(lab.Lab([], work=work, threads=4)) as tok:
            prompts = []
            for group in groups.values():
                for question, answer in group:
                    tokens = tok.tok(answer + r'}\).')
                    if tokens[-2:] != [11035, 568]:
                        raise ValueError(f'Unexpected closing tokens: {tokens}')
                    # Include the delimiter (11035), not the punctuation (568) or stop.
                    prompts.append(dict(input=tok.question(question), ref=tokens[:-1]))
        lab.BENCH = str(prospect)
        with closing(lab.Lab(prompts, work=work, threads=4)) as worker:
            data = measure(worker, groups)
    json.dump(data, sys.stdout, allow_nan=False)


if __name__ == '__main__':
    main()
