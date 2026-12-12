"""Prepare a static site with Python 3.10+, without a training or inference environment."""
import argparse
import gzip
import hashlib
import io
import json
import struct
import tarfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODEL = 'https://huggingface.co/mradermacher/limite-1b-violetto-GGUF/resolve/aadad2620806b669ea81ac50f67749aacaed6d04/limite-1b-violetto.Q4_K_M.gguf'
MODEL_HASH = '5be5ccafe0cbf21a0e0b4067d277ea99800c33288b5112718d9a53b99ec4ea64'
RUNTIME = [
    ('wllama', 'esm/index.js', 'wllama.js', '062c3fbaa266dea3ee991c699c176c21cf22e7199b0cac6481182b8708fc703b'),
    ('wllama', 'esm/wasm/wllama.wasm', 'wllama.wasm', 'b012436a101ede8c877f2d26644c3181429d4fb8da4fd90c356110d86bfd74a6'),
    ('wllama-compat', 'wasm/wllama.wasm', 'compat.wasm', '6c5445f579a152c19ccad65aacebb57084d1db2f1b87ad473fa3acc0051ac72f'),
]
# Pin the shipped files too: a new upstream build must never inherit old graph offsets.
INSTRUMENTED = {
    'wllama.js': 'f021ed29e90f88746392cf3d109b25de302c8e5ea4b384b0580a51f50f8d77b0',
    'wllama.wasm': 'dee33fc047e751448e6a74b80a6ba438a56a5afa25de02aa4bec64011e1e6b09',
    'compat.wasm': 'b1df93ba55040c63260712c8ca52df877c782fcbde7af46fef9c5d1e8900c977',
}

def sha(data):
    return hashlib.sha256(data).hexdigest()

def runtime():
    if __package__:
        from .instrument import instrument_js, instrument_wasm
    else:
        from instrument import instrument_js, instrument_wasm
    dest = ROOT/'site/runtime'; dest.mkdir(exist_ok=True)
    archives = {}
    for package, source, name, digest in RUNTIME:
        path = dest/name
        data = path.read_bytes() if path.exists() else b''
        cached = sha(data)
        if cached == INSTRUMENTED[name]: continue
        if cached != digest:
            if package not in archives:
                url = f'https://registry.npmjs.org/@wllama/{package}/-/{package}-4.0.0.tgz'
                with urllib.request.urlopen(url) as response:
                    archives[package] = tarfile.open(fileobj=io.BytesIO(response.read()), mode='r:gz')
            data = archives[package].extractfile('package/'+source).read()
            if sha(data) != digest: raise ValueError('Unexpected runtime: '+name)
        built = instrument_js(data) if name == 'wllama.js' else instrument_wasm(name, data)
        if sha(built) != INSTRUMENTED[name]: raise ValueError('Unexpected instrumented runtime: '+name)
        path.write_bytes(built)

def encode(raw, segments):
    payload = bytearray()
    for offset, rows, stride, width in segments:
        payload.extend(struct.pack('<IIII', offset, rows, stride, width))
        if rows == 1:
            payload.extend(raw[offset:offset+width]); continue
        block = bytearray(rows*width)
        for col in range(width):
            block[col::width] = raw[offset+col:offset+col+rows*stride:stride]
        payload.extend(block)
    return gzip.compress(payload, compresslevel=6, mtime=0)

def rebuild_bank(model):
    if not model.exists():
        model.parent.mkdir(exist_ok=True, parents=True)
        partial = model.with_suffix('.part'); print('Downloading pinned 670 MB GGUF…', flush=True)
        urllib.request.urlretrieve(MODEL, partial)
        if sha(partial.read_bytes()) != MODEL_HASH: raise ValueError('Unexpected source model')
        partial.replace(model)
    raw = model.read_bytes()
    if sha(raw) != MODEL_HASH: raise ValueError('Wrong source GGUF')
    dest = ROOT/'build/bank'; dest.mkdir(parents=True, exist_ok=True)
    spans = json.loads(gzip.decompress((ROOT/'recipe/ranges.json.gz').read_bytes()))
    stages = json.loads((ROOT/'recipe/stages.json').read_text())
    groups = []; keys = [k for stage in stages for k in stage]
    if sorted(keys) != sorted(spans): raise ValueError('Ranges and stages disagree')
    for stage, keys in enumerate(stages):
        parts, names = [], []
        def flush():
            data = b''.join(parts); digest = sha(data)
            (dest/(digest+'.bin')).write_bytes(data)
            groups.append(dict(hash=digest, stage=stage, size=len(data), members=list(names)))
            parts.clear(); names.clear()
        for key in keys:
            packed = encode(raw, spans[key]); parts.append(packed); names.append([key,len(packed)])
            if sum(map(len,parts)) >= 4_000_000: flush()
        if parts: flush()
        print('Prepared degree', stage+1, flush=True)
    # The stones, in file order. The 593 pages of vocabulary rows (t0..t592) are drawn as the five
    # column slabs of token_embd they fill, e0..e4, which stand where the first page starts.
    order = sorted(spans, key=lambda k: min(r[0] for r in spans[k]))
    at = order.index('t0'); order = [k for k in order if k[0] != 't']; order[at:at] = ['e%d' % part for part in range(5)]
    (dest/'index.json').write_text(json.dumps(dict(size=len(raw), groups=groups, order=order), separators=(',',':')))

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--rebuild-bank', '--model', nargs='?', type=Path, const=ROOT/'build/full.gguf', metavar='GGUF',
                        help='Also rebuild the bundles in build/bank from the hash-checked Q4_K_M file (default: build/full.gguf)')
    args = parser.parse_args()
    runtime()
    if args.rebuild_bank is not None: rebuild_bank(args.rebuild_bank)
