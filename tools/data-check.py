"""Check that the published index, questions, recordings and page copy still describe the same quarry."""
import gzip
import json
import re
from prepare import ROOT

SITE = ROOT/'site'
FRAME = 48*26  # One recorded byte per feed-forward layer and channel group.

def check():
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
    # A pack that moved to another degree would change what an earlier question downloads.
    if packs != {key: stage for stage, keys in enumerate(stages) for key in keys}: raise ValueError('Index and recipe disagree on which degree introduces a pack')
    if sorted(bank['order']) != sorted(packs): raise ValueError('Pack order is not a permutation of the published packs')
    cells = {tuple(map(int, m.groups())) for m in (re.fullmatch(r'f(\d+)-(\d+)', key) for key in packs) if m}
    if cells != {(layer, group) for layer in range(48) for group in range(26)}: raise ValueError('Feed-forward packs do not match the recorded 48 × 26 groups')

    # The live locator is only valid for contiguous pages of 256 value_embd rows.
    # Pinned GGUF: 151,680 rows of 144 quantized bytes, starting at offset 165,224,320.
    ranges = json.loads(gzip.decompress((ROOT/'recipe/ranges.json.gz').read_bytes()))
    for token in range(0, 151680, 256):
        key = f'v{token // 256}'
        expected = [[165224320 + 144*token, 1, 0, 144*min(256, 151680-token)]]
        if key not in packs or ranges.get(key) != expected: raise ValueError('Incorrect token row mapping: '+key)
    # The row marks on the vocabulary slabs rely on token_embd being split into five column
    # slices, each holding 210 of a row's 1,050 bytes for all 151,680 tokens in order, and on
    # the output layer reusing that tensor: no other pack may hold a vocabulary-sized matrix.
    for part in range(5):
        if ranges.get(f'e{part}') != [[5960320 + 210*part, 151680, 1050, 210]]: raise ValueError(f'Incorrect vocabulary slice: e{part}')
    if sorted(key for key in packs if re.fullmatch(r'e\d+', key)) != [f'e{part}' for part in range(5)]: raise ValueError('Expected five vocabulary slabs')
    if "const vocabulary = 151680;" not in (SITE/'volume.js').read_text(): raise ValueError('volume.js no longer states the vocabulary size')

    ids = [q['id'] for q in questions]
    if len(set(ids)) != len(ids): raise ValueError('Duplicate question id')
    for q in questions:
        if not 0 <= q['stage'] < len(stages)-1 or not re.fullmatch(r'[0-9a-f]{64}', q['digest']): raise ValueError('Invalid question: '+q['id'])
    # The first menu is written into quarry.js; later degrees each offer their one question.
    opening = re.search(r"for \(const id of \[([^\]]+)\]\)", (SITE/'quarry.js').read_text())
    for name in re.findall(r"'([^']+)'", opening.group(1)):
        if next((q['stage'] for q in questions if q['id'] == name), None) != 0: raise ValueError('Opening question is not a first-degree question: '+name)
    if sorted({q['stage'] for q in questions}) != list(range(len(stages)-1)): raise ValueError('A degree has no question to offer')
    traces = {path.stem: path.stat().st_size for path in (SITE/'traces').glob('*.u8')}
    if sorted(traces) != sorted(ids): raise ValueError('Questions and recordings differ: '+', '.join(sorted(set(traces) ^ set(ids))))
    trajectories = json.loads((ROOT/'recipe/trajectories.json').read_text())
    if traces.keys() != trajectories.keys(): raise ValueError('Recordings and token trajectories have different question ids')
    for name, size in traces.items():
        tokens = len(trajectories[name]['ids'])  # Includes the stop token, like the browser replay.
        if not tokens or size != tokens*FRAME:
            raise ValueError(f'{name}: expected {tokens} recorded frames ({tokens*FRAME} bytes), found {size} bytes')

    # The visitor decides from these numbers; the page states them in prose.
    notes = ' '.join((SITE/'index.html').read_text().split())
    total = sum(group['size'] for group in bank['groups'])
    for claim in (f'There are {len(packs):,} in the full quarry', f'The full bank is {total/1e6:.1f} MB',
                  f'Allow another {bank["size"]/1e6:.0f} MB of site storage',
                  f'The first degree offers {sum(q["stage"] == 0 for q in questions)} tested questions'):
        if claim not in notes: raise ValueError('Field notes no longer say: '+claim)
    print(f'{len(packs):,} packs in {len(bank["groups"])} bundles, {total:,} bytes; {len(questions)} questions with recordings')

if __name__ == '__main__':
    check()
