"""Check that the published index, questions, recordings and page copy still describe the same quarry."""
import base64
import csv
import gzip
import hashlib
import json
import re
from prepare import ROOT

SITE = ROOT/'site'
FRAME = 48*26  # One recorded byte per feed-forward layer and channel group.

def check_survey():
    survey = ROOT/'research/survey'
    raw = json.loads((survey/'results.json').read_text())
    cuts = json.loads((SITE/'cuts.json').read_text())
    for source, catalog, modes in ((raw, cuts, ('layer', 'attention', 'output')),
                                   (raw['repeat'], cuts['repeat'], ('layer',))):
        questions = source['questions']
        if list(questions) != ['ADD', 'MUL2', 'ZERO', 'SLf', 'SEQ', 'HD2'] or any(len(q) != 4 for q in questions.values()):
            raise ValueError('Stone seams require six groups of four questions in survey order')
        if list(questions.items()) != list(catalog['questions'].items()):
            raise ValueError('Survey question order changed in cuts.json')
        for mode in ('full', *modes):
            rows = [source[mode]] if mode == 'full' else source[mode]
            if len(rows) != (1 if mode == 'full' else 48) or any(len(row) != 24 or not all(0 <= v <= 1 for v in row) for row in rows):
                raise ValueError('Invalid survey scores: '+mode)
            rounded = [[round(v, 7) for v in row] for row in rows]
            if catalog[mode] != (rounded[0] if mode == 'full' else rounded):
                raise ValueError('Rebuild cuts.json from the survey: '+mode)
    ridge = json.loads((survey/'ridge.json').read_text())
    for panel, source in [('original', raw), ('repeat', raw['repeat'])]:
        for i in (0, 46):
            rows = ridge[panel][str(i)]
            if source is raw and (rows['a'] != raw['attention'][i] or rows['d'] != raw['output'][i]):
                raise ValueError(f'Layer {i} single cuts disagree with the survey')
            for keys, row in [('full restored', source['full']), ('d f fd', rows['d']),
                              ('ad af afd', source['layer'][i])]:
                if any(rows[key] != row for key in keys.split()):
                    raise ValueError(f'Layer {i} follow-up disagrees on {panel}: {keys}')

def check():
    check_survey()
    bank = json.loads((SITE/'bank/index.json').read_text())
    stages = json.loads((ROOT/'recipe/stages.json').read_text())
    questions = json.loads((SITE/'questions.json').read_text())
    packs = {}
    for group in bank['groups']:
        if not re.fullmatch(r'[0-9a-f]{64}', group['hash']): raise ValueError('Bundle name is not a SHA-256')
        if group['size'] != sum(size for _, size in group['members']): raise ValueError('Bundle size disagrees with its packs: '+group['hash'])
        for key, _ in group['members']:
            if key in packs: raise ValueError('Pack published twice: '+key)
            packs[key] = group['stage']
    hashes = json.loads((SITE/'pack-hashes.json').read_text())
    if hashes.keys() != packs.keys() or not all(re.fullmatch(r'[0-9a-f]{64}', h) for h in hashes.values()):
        raise ValueError('Every compressed pack needs one SHA-256 for range downloads')
    # A pack that moved to another degree would change what an earlier question downloads.
    if packs != {key: stage for stage, keys in enumerate(stages) for key in keys}: raise ValueError('Index and recipe disagree on which degree introduces a pack')
    # The stones: every pack except the pages of vocabulary rows, which fill the five slabs.
    slabs = [f'e{part}' for part in range(5)]
    if sorted(bank['order']) != sorted([key for key in packs if key[0] != 't'] + slabs): raise ValueError('Pack order is not the published packs with the vocabulary as five slabs')
    cells = {tuple(map(int, m.groups())) for m in (re.fullmatch(r'f(\d+)-(\d+)', key) for key in packs) if m}
    if cells != {(layer, group) for layer in range(48) for group in range(26)}: raise ValueError('Feed-forward packs do not match the recorded 48 × 26 groups')

    # The explorer now runs these masks. Their order must agree with the native searches.
    masks = {}
    for name in ('packs', 'wide', 'map'):
        masks.update(json.loads((ROOT/f'research/defrag/{name}.json').read_text())['masks'])
    cases = [json.loads(line) for line in (ROOT/'research/fork/results.jsonl').read_text().splitlines()]
    for route in json.loads((SITE/'routes.json').read_text()):
        name = route['mask']
        bits = base64.b64decode(route['bits'], validate=True)
        active = {k for i, k in enumerate(bank['order']) if bits[i // 8] & (1 << (i % 8))}
        if active != {k for k in masks[name]['packs'] if k[0] in 'afd'}:
            raise ValueError('Route does not match the measured network: '+name)
        trials = [p['runs'][name]['exact'] for p in cases if p['route'] == name]
        if not trials or route['fresh'] != [sum(trials), len(trials)]:
            raise ValueError('Route score differs from the new questions: '+name)

    # The live locator is only valid for contiguous pages of 256 value_embd rows.
    # Pinned GGUF: 151,680 rows of 144 quantized bytes, starting at offset 165,224,320.
    ranges = json.loads(gzip.decompress((ROOT/'recipe/ranges.json.gz').read_bytes()))
    for token in range(0, 151680, 256):
        key = f'v{token // 256}'
        expected = [[165224320 + 144*token, 1, 0, 144*min(256, 151680-token)]]
        if key not in packs or ranges.get(key) != expected: raise ValueError('Incorrect token row mapping: '+key)
    # The row marks on the vocabulary slabs rely on token_embd holding a 1,050-byte row for each of
    # 151,680 tokens in order, drawn as five column slices of 210 bytes, and on the output layer
    # reusing that tensor. It is published as 593 pages of 256 rows, each written field by field,
    # so that a degree brings only the rows its questions read or write.
    for page in range(593):
        rows = min(256, 151680 - 256*page)
        expected = [[5960320 + 1050*256*page + 210*part + start, rows, 1050, width]
                    for part in range(5) for start, width in ((0, 128), (128, 64), (192, 16), (208, 2))]
        if ranges.get(f't{page}') != expected: raise ValueError(f'Incorrect vocabulary page: t{page}')
    if any(key[0] in 'et' and not re.fullmatch(r't\d+', key) for key in packs) or sum(key[0] == 't' for key in packs) != 593: raise ValueError('Expected 593 vocabulary pages')
    if "const vocabulary = 151680;" not in (SITE/'volume.js').read_text(): raise ValueError('volume.js no longer states the vocabulary size')

    ids = [q['id'] for q in questions]
    if len(set(ids)) != len(ids): raise ValueError('Duplicate question id')
    for q in questions:
        if not 0 <= q['stage'] < len(stages) or not re.fullmatch(r'[0-9a-f]{64}', q['digest']): raise ValueError('Invalid question: '+q['id'])
    if sorted({q['stage'] for q in questions}) != list(range(len(stages))): raise ValueError('A degree has no question to offer')
    traces = {path.stem: path.stat().st_size for path in (SITE/'traces').glob('*.u8')}
    if sorted(traces) != sorted(ids): raise ValueError('Questions and recordings differ: '+', '.join(sorted(set(traces) ^ set(ids))))
    trajectories = json.loads((ROOT/'recipe/trajectories.json').read_text())
    if traces.keys() != trajectories.keys(): raise ValueError('Recordings and token trajectories have different question ids')
    for name, size in traces.items():
        tokens = len(trajectories[name]['ids'])  # Includes the stop token, like the browser replay.
        if not tokens or size != tokens*FRAME:
            raise ValueError(f'{name}: expected {tokens} recorded frames ({tokens*FRAME} bytes), found {size} bytes')

    # A question can be read and written only with the rows its degree has brought. An absent row
    # scores zero for every token, so the answer would differ without any pack being wrong.
    here = set()
    for stage, keys in enumerate(stages):
        here |= {int(key[1:]) for key in keys if key[0] == 't'}
        if here != {int(key[1:]) for degree in stages[:stage+1] for key in degree if key[0] == 'v'}: raise ValueError(f'Degree {stage+1} brings vocabulary and value pages for different tokens')
        for q in questions:
            lost = {token // 256 for token in trajectories[q['id']]['input'] + trajectories[q['id']]['ids']} - here
            if q['stage'] == stage and lost: raise ValueError(f"{q['id']}: degree {stage+1} lacks vocabulary pages {sorted(lost)}")
    # The page checks an answer against a digest of its prompt tokens, answer tokens and text.
    # An empty reference text once made 24 right answers look wrong.
    texts = {row['id']: row['reference_text'] for row in csv.DictReader((ROOT/'evidence/ladder-questions.csv').open(newline=''))}
    for q in questions:
        t = trajectories[q['id']]; body = json.dumps([t['input'], t['ids'], texts[q['id']]], separators=(',', ':'), ensure_ascii=False)
        if not texts[q['id']] or hashlib.sha256(body.encode()).hexdigest() != q['digest']: raise ValueError('Digest does not match the reference: '+q['id'])

    # The visitor decides from these numbers; the page states them in prose.
    notes = ' '.join((SITE/'classic.html').read_text().split())
    total = sum(group['size'] for group in bank['groups'])
    for claim in (f'There are {len(bank["order"]):,} in the full quarry', f'The full bank is {total/1e6:.1f} MB',
                  f'Allow another {bank["size"]/1e6:.0f} MB of site storage',
                  f'The first degree answers {["none", "one"][sum(q["stage"] == 0 for q in questions)]}.'):
        if claim not in notes: raise ValueError('Field notes no longer say: '+claim)
    print(f'{len(packs):,} packs in {len(bank["groups"])} bundles over {len(stages)} degrees, {total:,} bytes; {len(questions)} questions with recordings')

if __name__ == '__main__':
    check()
