"""Reconstruct the actual browser input for a degree, optionally for native profiling."""
import argparse
import gzip
import hashlib
import json
import struct
from pathlib import Path
from prepare import ROOT, MODEL_HASH

def reconstruct(degree):
    bank = ROOT/'build/bank'
    index = json.loads((bank/'index.json').read_text())
    image = bytearray(index['size']); total = 0
    for group in index['groups']:
        if group['stage'] >= degree: continue
        body = (bank/(group['hash']+'.bin')).read_bytes(); pos = 0
        if hashlib.sha256(body).hexdigest() != group['hash']: raise ValueError('Bundle hash mismatch')
        for _, size in group['members']:
            data = gzip.decompress(body[pos:pos+size]); pos += size; i = 0
            while i < len(data):
                offset, rows, stride, width = struct.unpack_from('<IIII', data, i); i += 16
                block = data[i:i+rows*width]; i += len(block)
                if rows == 1: image[offset:offset+width] = block
                else:
                    for col in range(width):
                        image[offset+col:offset+col+rows*stride:stride] = block[col::width]
            if i != len(data): raise ValueError('Invalid scatter record')
        if pos != len(body): raise ValueError('Invalid bundle directory')
        total += len(body)
    digest = hashlib.sha256(image).hexdigest()
    print(f'Degree {degree}: {total:,} compressed bytes; reconstructed SHA-256 {digest}')
    if degree == 1 + max(group['stage'] for group in index['groups']) and digest != MODEL_HASH: raise ValueError('Full model was not restored')
    return image

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__); parser.add_argument('degree',type=int,choices=range(1,9)); parser.add_argument('--out', type=Path)
    args = parser.parse_args(); image = reconstruct(args.degree)
    if args.out: args.out.write_bytes(image)
