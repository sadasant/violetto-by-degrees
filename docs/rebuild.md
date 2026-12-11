# Rebuild the bank, or a recording

## The bank from the source file

`recipe/ranges.json.gz` maps every pack to `[offset, rows, stride, width]` records in the source GGUF. `stages.json` adds only new pack IDs at each degree. The vocabulary is cut into pages `t0` to `t592`, each written field by field so it compresses nearly as well as a whole slab. To rebuild from the [pinned source GGUF](https://huggingface.co/mradermacher/limite-1b-violetto-GGUF/tree/aadad2620806b669ea81ac50f67749aacaed6d04) and independently reconstruct the full image, allow about 1.4 GB of disk space. If you have the GGUF, pass its path after `--rebuild-bank`. Rebuilt bundles stay in `build/bank/`: local gzip versions can produce different compressed bytes, and must not overwrite the site’s published index.

```sh
python3 tools/prepare.py --rebuild-bank
python3 tools/reconstruct.py 8
# 581,895,302 compressed bytes; reconstructed SHA-256
# 5be5ccafe0cbf21a0e0b4067d277ea99800c33288b5112718d9a53b99ec4ea64
```

To reproduce `site/pack-hashes.json`, run `python3 tools/pack-hashes.py` with the directory of the published `.bin` files. It defaults to `build/bank/` and refuses a rebuild that differs from the published bundle sizes or SHA-256 hashes. Each entry is the digest of one **compressed** member. An exact byte range can then be checked without fetching unselected members of the same bundle.

## One recording, byte for byte

For a worked trace reproduction on x86-64 Linux, set `SRC` to the unpacked [llama.cpp b11988 source](https://github.com/ggml-org/llama.cpp/tree/b11988) and `LIB` to the absolute directory containing that release’s Ubuntu CPU shared libraries. From the repository root:

```sh
mkdir -p build
python3 tools/reconstruct.py 1 --out build/first.gguf
gzip -dc recipe/cohorts.i32.gz > build/cohorts.bin
python3 -c 'import json; print(json.dumps(json.load(open("recipe/trajectories.json"))["d-0864"]))' > build/first.json
c++ -std=c++20 -O2 -I"$SRC/include" -I"$SRC/ggml/include" -I"$SRC/vendor" tools/trace.cpp -L"$LIB" -Wl,-rpath,"$LIB" -lllama -lggml -lggml-base -o build/trace
build/trace "$LIB" build/first.gguf build/cohorts.bin build/first.json build/first.u8
cmp build/first.u8 site/traces/d-0864.u8
```

## What a recording is

The [reference recordings](../site/traces/) are research data, not live browser activations. For each generated token including EOS, a frame records `ffn_swiglu` at the preceding position: 48 layers × 26 groups of 128 channels, in layer-major order. A byte is `round(255 × sqrt(sum(group activation²) / sum(layer activation²)))`, zero for an all-zero layer. It measures activity within a layer, not importance to the answer. Reference trajectories are teacher-forced **only for this offline measurement**. Different numerical backends can produce slightly different activations even when every emitted token matches. The source GGUF, weight bundles and runtime stay out of git.
