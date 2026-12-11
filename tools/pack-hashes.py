"""Generate site/pack-hashes.json from bundles matching the published index, not a local re-cut."""
import argparse
import json
from pathlib import Path
from prepare import ROOT, sha


def generate(bank):
    site = ROOT/'site'
    groups = json.loads((site/'bank/index.json').read_text())['groups']
    hashes = {}
    for group in groups:
        path = bank/(group['hash']+'.bin')
        data = path.read_bytes()
        if len(data) != group['size'] or sha(data) != group['hash']:
            raise ValueError(f'Not the published bundle: {path}')
        pos = 0
        for key, size in group['members']:
            if key in hashes: raise ValueError('Duplicate pack: '+key)
            hashes[key] = sha(data[pos:pos+size])
            pos += size
        if pos != len(data): raise ValueError(f'Invalid pack lengths: {path}')
    (site/'pack-hashes.json').write_text(json.dumps(hashes, separators=(',', ':')))
    print(f'Hashed {len(hashes):,} compressed packs in {len(groups)} verified bundles')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bank', nargs='?', type=Path, default=ROOT/'build/bank',
                        help='Directory of published .bin files (default: build/bank if gzip matches)')
    generate(parser.parse_args().bank)
