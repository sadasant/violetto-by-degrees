"""Compressed size of every pack as the site would ship it, plus token_embd priced by 256-row page."""
import gzip, json, struct, sys
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parents[2]/'tools'))
from prepare import encode, ROOT
raw = (ROOT/'build/full.gguf').read_bytes()
spans = json.loads(gzip.decompress((ROOT/'recipe/ranges.json.gz').read_bytes()))
out = {k: len(encode(raw, v)) for k, v in spans.items()}
EMB, W = 5960320, 1050
pages = [len(encode(raw, [[EMB + p*256*W, 1, 0, min(256, 151680 - p*256)*W]])) for p in range(593)]
json.dump(dict(packs=out, emb_pages=pages), open(str(Path(__file__).resolve().parent) + '/sizes.json', 'w'))
print(sum(out.values())/1e6, sum(pages)/1e6, sum(v for k, v in out.items() if k[0] == 'e')/1e6)
