# Violetto by Degrees

What is the only even prime number? Pick that question and your browser can generate Violetto’s answer before it has the whole model. Ask how many letters are in OX and the same weights answer again. Ask how many days there are in a week and you can watch another part arrive.

This is a static, opt-in experiment with Paradigma’s [Limite-1B-Violetto](https://paradigma.inc/blog/limite-1b-violetto/). Nothing on the server generates an answer. The visitor decides at each step whether to download more. **First question: 221.6 MB of compressed weights**, plus the runtime. Opening the page requests neither. Use Wi-Fi and a recent browser with enough storage and memory. This packaging reduces transfer, not peak RAM: the runtime opens a **669,623,744-byte image** even at the first stop.

## From a clone to your first question

Python 3.10+ is the only installation prerequisite. From the repository root:

```sh
python3 tools/prepare.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Visit `http://localhost:8000` on that computer and choose a question. To visit from a phone, serve **`site/` over HTTPS** and open the link directly in Safari or Chrome. Ordinary HTTP on a LAN IP does not provide the required browser APIs. There is no account, application server, API key, WebGPU requirement or cross-origin isolation requirement.

Preparation downloads the [pinned Q4_K_M GGUF](https://huggingface.co/mradermacher/limite-1b-violetto-GGUF/tree/aadad2620806b669ea81ac50f67749aacaed6d04) and pinned wllama 4.0.0 runtime. Allow about 1.4 GB of disk space. SHA-256 checks cover the model and executable assets. To reuse an existing model, pass `--model /path/to/full.gguf`. Only the maintainer runs preparation. Visitors receive static files, not Python or the source GGUF. To stage a future Pages release, use the **contents of `site/`** as the Pages artifact; asset paths are relative to the page, including on a repository subpath. No release or shared hosting is configured here.

## What arrives

| Degree | One offered question | New model bytes on this route | Total (decimal MB) |
| --- | --- | ---: | ---: |
| I | The only even prime | 221,585,128 | 221.6 |
| II | Days in a week | 70,136,650 | 291.7 |
| III | Half of 18 | 83,969,722 | 375.7 |
| IV | Hours in two days | 89,410,098 | 465.1 |
| V | Three shirts and four hats, with explanation | 95,381,458 | 560.5 |
| VI | Finish downloading; write a question of your own | 19,866,821 | 580.3 |

Those counts exclude the index, UI, trace data, runtime and HTTP overhead. Compression libraries can vary; the page uses actual bundle sizes. The original research count of 221,587,642 included a 2,514-byte per-question manifest. The demo groups the **same 1,943 disjoint packs** into fewer requests without moving any pack across a degree boundary. There is no filler. Missing ranges of the original GGUF image are zeroed. Grouping happens after the empirically selected weights are known, not by dividing the model into equal instalments.

The first degree also has a menu of 20 tested questions. Returning to an earlier question enables *its original mask* even when later bundles are on disk: adding weights can change greedy output. Completed bundles survive pause or refresh in Cache Storage, subject to browser eviction. The current open tab can answer a second starter question with the network disconnected. This is not an offline-installable PWA. Conversation history is in memory; each inference starts a new prompt. Hosts see file requests, so their logs can reveal the degree chosen.

## How to read the score

The first illustration is a **reference study** before any model download. During transfer, each chalk mark is a saved feed-forward group, not a firing neuron. The meter also counts attention, shared tables, metadata and lookup pages that do not have a ridge. At generation time the code runs single-thread CPU/WASM, greedy, with the complete 151,680-token vocabulary. A short question includes an empty answer-box prefix; the worked example includes only `Solution: ` after the closed thinking block. Inspect the generation to see the exact prompt, actual model text and token IDs.

For a menu question the browser hashes its **prompt IDs, output IDs and generated text**, checks the natural stop and compares to the recorded digest. No target token or reference activation goes into inference. Only after a match does the token slider open. A mismatch shows what the browser actually generated without displaying a score for it. There is no reference score for free input.

The slider shows native reference measurements, **not live telemetry from the visitor’s CPU**. For each output token including EOS we captured the `ffn_swiglu` tensor at the preceding input position on the matching physical slice. A row represents one of 48 layers, from 01 at the back to 48 at the front. Its 3,328 channels belong to 26 groups of 128 defined by the frozen pack layout. Height is `round(255 × sqrt(sum(group activation²) / sum(layer activation²)))`, zero for an all-zero layer. Ridge lines only join neighboring group samples. Group IDs correspond to pack order within each layer, not the same neurons across layers. Dots distinguish groups added on this request from groups already cached. This is neither an attention graph nor a claim of necessity or a unique path through the intact model.

## Inspect or reproduce a measurement

`recipe/ranges.json.gz` maps every pack to `[offset, rows, stride, width]` records in the source GGUF. `stages.json` adds only new pack IDs at each degree. `tools/inspect.py` independently scatters the delivered bundle contents back into an image. To verify that the finish button really completes the original model:

```sh
python3 tools/inspect.py 6
# 580,349,877 compressed bytes; reconstructed SHA-256
# 5be5ccafe0cbf21a0e0b4067d277ea99800c33288b5112718d9a53b99ec4ea64
```

For a worked trace reproduction on x86-64 Linux, set `SRC` to the unpacked [llama.cpp b11988 source](https://github.com/ggml-org/llama.cpp/tree/b11988) and `LIB` to the absolute directory containing that release’s Ubuntu CPU shared libraries. From the repository root:

```sh
mkdir -p build
python3 tools/inspect.py 1 --out build/starter.gguf
gzip -dc recipe/cohorts.i32.gz > build/cohorts.bin
python3 -c 'import json; print(json.dumps(json.load(open("recipe/trajectories.json"))["oddprime"]))' > build/prime.json
c++ -std=c++20 -O2 -I"$SRC/include" -I"$SRC/ggml/include" -I"$SRC/vendor" tools/trace.cpp -L"$LIB" -Wl,-rpath,"$LIB" -lllama -lggml -lggml-base -o build/trace
build/trace "$LIB" build/starter.gguf build/cohorts.bin build/prime.json build/prime.u8
cmp build/prime.u8 site/traces/oddprime.u8
```

Reference trajectories are teacher-forced **only for this offline measurement**. Each binary frame has 48 × 26 unsigned bytes in layer-major order. Different numerical backends can produce slightly different activations even when every emitted token matches. The trace data and question digests are small enough to ship; the source GGUF, prepared bank and runtime stay out of git.

To repeat the browser acceptance check, serve the prepared site in one terminal. In another, use Node 22+ with `npm install --no-save --package-lock=false playwright@1.62.1`, `npx playwright install chromium`, then `node tools/browser-check.mjs http://localhost:8000`. `CHROME_BIN` can name an existing Chrome executable. This runs real inference: the twenty starter questions with the network disabled, the rest of the five-question route online, and the explicit final download. It rejects a trace mismatch or duplicate weight request.

## What the questions do not establish

The [five matched answers](evidence/five-answers.jsonl) include their prompt and output IDs. The [before controls](evidence/previous-degree.jsonl) show where the preceding degree already diverged; these short probes stopped after a mismatching prefix. The [starter menu](evidence/menu.csv) is a selection, not an accuracy benchmark. Look at the [reversed comparisons](evidence/comparison-reversals.csv): on “4 or 9,” changing *smaller* to *larger* left the starter’s answer at 4.

We also tried [a thousand new questions](evidence/thousand-questions.csv). Three sub-200 MB masks each scored zero on 800 discovery prompts; the selected finalist scored zero on 200 held-out prompts. A 219.4 MB control did reproduce some answers. Empty CSV cells mean “not run.” These results do not set a lower bound on Violetto or locate a mathematical skill.

### Credits

Model: Paradigma. GGUF quantization: mradermacher. Weight distribution: [Apache 2.0](site/assets/MODEL-LICENSE). The browser backend is [wllama](https://github.com/ngxson/wllama), built on llama.cpp; see the [runtime notice](site/assets/WLLAMA-LICENSE). The notebook lettering uses Nothing You Could Do and Kalam Light under the SIL Open Font License; notices are in `site/assets/`. The drawings are made from the measurements on the visitor’s device; there is no rendered film or prerecorded answer.
