"""Free greedy answers from the published routes, their cuts and the shipped ladder."""
import base64
import csv
import json
import sys
import tempfile
from contextlib import closing
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE.parent / 'ladder'))
import lab

ORDER = json.loads((ROOT / 'site/bank/index.json').read_text())['order']
STAGES = json.loads((ROOT / 'recipe/stages.json').read_text())
ROUTES = json.loads((ROOT / 'site/routes.json').read_text())
# Every mask gets the two-number comparisons and the facts, plus these extra crossings.
CROSS = {'SEQ': ['NEXT', 'ADD'], 'NEXT': ['SEQ'], 'SLf': ['LG5'],
         'SUB2': ['LG5'], 'ADD': ['MUL2'], 'MUL2': ['ADD', 'HD2']}


def questions():
    with (HERE / 'questions.tsv').open() as f:
        cases = [dict(route=r['route'], form=form, q=r[form], answer=r['answer'], runs={})
                 for r in csv.DictReader(f, delimiter='\t')
                 for form in ('template', 'reworded') if r[form]]
    seen = {p['text'] for p in json.loads((HERE.parent / 'transfer/prompts.json').read_text())['prompts']}
    seen.update(p['q'] for p in json.loads((ROOT / 'site/questions.json').read_text()))
    assert len({p['q'] for p in cases} - seen) == len(cases)
    assert {p['route'] for p in cases} == {r['mask'] for r in ROUTES} | {'facts'}
    return cases


def measure(worker, cases, prompts):
    def ask(name, ids):
        for g in worker.gen(ids, limit=16):
            i = g.pop('i')
            g['exact'] = g['stop'] and g['ids'] == prompts[i]['ref']
            cases[i]['runs'][name] = g

    masks = {}
    for route in ROUTES:
        bits = base64.b64decode(route['bits'])
        masks[route['mask']] = {p for i, p in enumerate(ORDER) if bits[i // 8] & (1 << (i % 8))}

    for name in dict.fromkeys(p['route'] for p in cases if p['route'] != 'facts'):
        packs = masks[name]
        worker.set(packs)  # Lab adds core and keeps every token and value page by default.
        kinds = {name, 'facts', 'SLf', *CROSS.get(name, [])}
        ask(name, [i for i, p in enumerate(cases) if p['route'] in kinds])
        own = [i for i, p in enumerate(cases) if p['route'] == name]
        print(name, [cases[i]['runs'][name]['text'] for i in own], flush=True)

        if name in ('SEQ', 'SLf'):
            probes = [i for i in own if cases[i]['form'] == 'template'][:2]
            for stone in ORDER:
                if stone not in packs or not stone.startswith('a'):
                    continue
                worker.set(packs - {stone})
                ask(f'{name}-{stone}', probes)
                worker.set(packs)
                changed = [i for i in probes if cases[i]['runs'][f'{name}-{stone}'] != cases[i]['runs'][name]]
                if changed:
                    restored = f'{name}-{stone}+{stone}'
                    ask(restored, changed)
                    for i in changed:
                        runs = cases[i]['runs']
                        assert runs[restored] == runs[name]
                        print(i, stone, runs[f'{name}-{stone}']['text'], 'restored', runs[name]['text'], flush=True)

    # lab.degree() describes the old six degrees; use the actual eight downloads instead.
    packs = set()
    for n, stage in enumerate(STAGES, 1):
        packs.update(stage)
        rows = lab.vpages_of(packs)
        assert {k[1:] for k in packs if k.startswith('t')} == {k[1:] for k in packs if k.startswith('v')}
        worker.set(packs, rows, rows)
        key = f'degree{n}'
        ask(key, range(len(cases)))
        print(key, sum(p['runs'][key]['exact'] for p in cases), '/', len(cases), flush=True)
    assert packs == set(lab.SPANS)


def main():
    bench = Path(sys.argv[1]).resolve(strict=True)
    lab.BENCH, lab.BACKENDS = str(bench), str(bench.parent)
    cases = questions()
    scratch = ROOT / '.amp/in/orb-backup'
    scratch.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=scratch, prefix='fork-') as tmp:
        work = str(Path(tmp) / 'model.gguf')
        with closing(lab.Lab([], work=work, threads=4)) as tokenizer:
            prompts = [dict(input=tokenizer.question(p['q']),
                            ref=tokenizer.tok(p['answer'] + r'}\).') + [151643]) for p in cases]
        with closing(lab.Lab(prompts, work=work, threads=4)) as worker:
            measure(worker, cases, prompts)
    with (HERE / 'results.jsonl').open('w') as f:
        for p in cases:
            print(json.dumps(p, ensure_ascii=False, separators=(',', ':')), file=f)


if __name__ == '__main__':
    main()
