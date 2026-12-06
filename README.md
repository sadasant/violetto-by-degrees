# Violetto by Degrees

Add zero to 6. What do you get? Pick that question and your browser generates Violetto’s answer with 65.8 MB of a 581.9 MB model. Continue, and 28.6 MB more answer 23 more questions, the only even prime number among them. Each step up adds weights and questions until the whole model is here and you can write your own.

This is a static, opt-in experiment with Paradigma’s [Limite-1B-Violetto](https://paradigma.inc/blog/limite-1b-violetto/). Nothing on the server generates an answer. The visitor decides at each step whether to download more. **First question: 65.8 MB of compressed weights**, plus the runtime. Opening the page requests neither. Allow **another 670 MB of site storage** for one temporary model file, even at the first degree. The assembly worker exits before inference opens that file, so its full image need not stay resident alongside the model. This still needs substantial RAM.

## From a clone to your first question

Python 3.10+ is the only installation prerequisite. From the repository root:

```sh
python3 tools/prepare.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Visit `http://localhost:8000` on that computer and choose a question. To visit from a phone, serve **`site/` over HTTPS** and open the link directly in Safari or Chrome. Ordinary HTTP on a LAN IP does not provide the required browser APIs. There is no account, application server, API key, WebGPU requirement or cross-origin isolation requirement.

Preparation installs only the SHA-256-checked wllama 4.0.0 runtime. Serve `site/`, including the published `bank/index.json`. You do not need the source GGUF, local `.bin` files or a Hugging Face token. The quarry fetches missing weight bundles from the [pinned public Hugging Face release](https://huggingface.co/sadasat/violetto-by-degrees/tree/ae68fb80ee7349b2f481e6585d2de99f42810f9e) only after a visitor chooses a download. Each file must match the index’s size and SHA-256 before it is saved. Returning visitors reuse their completed downloads on the same site and path.

Every push to `main` that changes the site publishes `site/` to GitHub Pages through `.github/workflows/pages.yml`, with the same checked runtime. The weights are not copied there; visitors still fetch them from the pinned Hub revision.

## What arrives

| Degree | New tested questions | New model bytes | Total (decimal MB) | Questions so far |
| --- | ---: | ---: | ---: | ---: |
| I | 1 | 65,772,574 | 65.8 | 1 |
| II | 23 | 28,640,263 | 94.4 | 24 |
| III | 56 | 65,890,029 | 160.3 | 80 |
| IV | 105 | 45,647,618 | 206.0 | 185 |
| V | 177 | 68,517,067 | 274.5 | 362 |
| VI | 111 | 36,089,230 | 310.6 | 473 |
| VII | 30 | 125,631,769 | 436.2 | 503 |
| VIII | 30, and a question of your own | 145,706,752 | 581.9 | 533 |

Those counts exclude the index, UI, trace data, runtime and HTTP overhead. Compression libraries can vary; the page uses actual bundle sizes. The bank holds **2,531 disjoint packs** in 137 bundles, and no pack belongs to two degrees. There is no filler. Missing ranges of the original GGUF image are zeroed. The degrees are not equal instalments: each is a mask that was learned for a set of questions with the previous degree’s packs held open, then checked on the real file. A question is listed at the first degree whose weights answer it exactly, token for token through stop, in a browser. [How the ladder was found](research/ladder/README.md) is the full record, with what it does not show. Before the ladder the site had six degrees and a first download of 221.6 MB.

The first degree answers one tested question. A degree brings only the pages of 256 vocabulary rows that its questions read or write, so the whole vocabulary, and with it a question of your own, arrives with the last degree. Returning to an earlier question enables *its original mask* even when later bundles are on disk: adding weights can change greedy output, and 16 questions the second degree answers are wrong again on the third. Completed bundles survive pause or refresh in Cache Storage, subject to browser eviction. The current open tab can answer a saved question with the network disconnected. This is not an offline-installable PWA. Each inference starts a new prompt. No prompt or generated text is sent to Hugging Face. The Hub and its CDN receive ordinary file requests (including the visitor’s IP and the requested bundle), which can reveal the download degree. Weight downloads omit credentials and the page referrer.

One tab at a time holds the working GGUF in the origin-private file system (OPFS). A Web Lock protects it until the model exits. A new degree replaces it; pausing a download or reopening after an interruption discards the unfinished image, not the verified bundles. Without writable private files or enough quota, the loader stops rather than retrying with a full in-memory copy. **Field notes → Last run on this device** stores just the most recent degree, phase and outcome in local storage. A reload or closed tab can leave the same mark as a crash. No diagnostic is sent anywhere.

## The byte quarry

The site root and `quarry.html` open the same tutorial. Start on an empty field, ask the first question, and watch the verified packs rise. After that the menu offers the newest questions and **Continue**, with what the next degree costs and how many questions it adds. Continue only downloads; no model is opened until a question is asked. Every question the weights here answer is in one list, and a saved question costs no new weights. Degree VIII opens free input.

For a high-latency dev preview, run `python3 tools/preview.py` instead of `http.server` (requires Bun; `PORT` defaults to 8000). The first HTML response includes the quarry code, styles, font, weight index and question list. Browsers can request it compressed and revalidate it on reload. The runtime and model weights still wait for a question; production uses the original static files.

The geometry measures **compressed weight bytes, not activations**. Packs in first source-offset order are split near half the cumulative byte size. The top divisions form two banks along an aisle; each bank is recursively cut on its longest axis. Every cuboid has a permanent position and a volume of one scene unit³ per 50,000 bytes. Only placement and pencil marks are illustrative. Stones rise as new packs are verified and saved after you choose a download. Reloading restores saved stones in place without replaying the rise. Without WebGL2 the tutorial, the map and the numeric ledger still work.

Generation runs greedy on single-thread CPU/WASM with the complete 151,680-token vocabulary. A short question supplies the opening of an empty answer box; the worked example supplies only `Solution: ` after the closed thinking block. For menu questions the browser hashes its prompt IDs, output IDs and generated text and checks the natural stop. A mismatch is labeled; the visitor always sees the local generation. No target token or activation trace goes into inference.

**The dark is the rest of the model.** A stone that is not on this device yet stands in faint outline at its permanent position, so a first visit shows all 1,943 and each degree fills more of them in. A stone rises into its outline. Nothing is drawn beyond the model: there is no scenery, and past the last pack is black, except while a route shows or the quarry walks by. The ledger’s silver rule and the text under it both count saved bytes.

**Words stand on open ground, and the ground holds still.** The camera uses a shifted lens, so every stone stays upright while the line where the nearest stones meet the floor sits at the top of the page’s text, for any window shape. The text panel keeps one height in every state and the page itself never scrolls, so asking or answering does not move a stone; a long answer scrolls inside its own column. On a phone the panel is only as tall as the three first questions need, the stones take the rest, and the whole text column scrolls as one sheet beneath them. Only the signature stands over the stones, on a soft dark patch.

**One line says what the stones show.** Under the question, the legend names the marks on screen at that moment: outlines before a download, rising stones during it, the prompt’s rows while Violetto reads, the bright row while it writes, and the recorded bands during a replay. A free answer’s legend says that it has no token IDs or recording. The page says nothing after an exact answer and names a difference from the reference or a token limit.

**The map** in the corner is the same layout from straight above, with the far end to the right. Packs that are not here are dim; stones are lighter the higher their top face stands; the vocabulary slabs and pages this answer has read are white. The dot is the camera and its two lines are the edges of the large view. It is drawn on a 2D canvas, so it still follows every saved pack without WebGL2.

**Any stone can be asked what it holds.** Tap or click one and its sheet lies over the text: its kind, its place among the 1,943, one sentence on what it holds, its size, the degree that introduces it, whether it is on this device and what it downloads with. While the sheet is open the quarry keeps that stone and its family lit and the rest stand back; the map marks the same family and rings the stone. A family is one layer’s 26 feed-forward channel groups with the part they share, all 48 attention packs, the five vocabulary slabs or the 593 value-embedding pages. While an answer’s marks show, the sheet adds that stone’s own: its share of its layer’s recorded activation in the frame on screen, its marked rows, or that its page was read. Previous and next follow the first source-file order, not the ground. The stone is found with the ray the renderer draws it by, so this needs WebGL2; without it the hint is hidden.

**Questions come by kind.** Each listed question has one of 28 kinds, such as sums or least or greatest of three (`research/ladder/export.py` names them). The menu offers up to three questions of different kinds, the caption says which kinds are mostly here at this degree, and the full list is folded by kind.

**Walk the routes** gives a heavier edge to one set of the network’s packs that answered a kind with every other network pack absent (`research/defrag/routes.py` writes the 17 routes to `site/routes.json`). A route is one that works, not the only one, and not what runs when you ask. Every route includes the first degree’s network packs; of the 1,246 others, 995 are on at least one route, so no region of the quarry belongs to a kind. While a route shows the quarry repeats down the aisle, each repeat with the next route, and Next and Previous walk one length of it. Asking a question of a different kind than the last walks one length as well, past that kind’s route when it has one. No code reads the reduced-motion preference (`AGENTS.md`).

**Live writing** replaces the headline with the newest line of local output. The five tallest stones are the vocabulary: `token_embd` in five column slices, with one row per token at the same height in each. The rows arrive as 593 pages of 256, so a slab is solid only at the heights of the pages that are here. [Violetto’s decode graph](https://github.com/ggml-org/llama.cpp/blob/0b51bb2/src/models/limite.cpp) reads those rows for every input token, and, because the file has no separate output matrix, picks every output token from them too. Hairlines mark the rows the prompt and the answer have used; a brighter one, with another just above and below it, and the dotted leader mark the token just written. Each comes in gradually. The same graph reads `value_embd[token ID]`, so each token read also lights its pack `v⌊ID / 256⌋` when that pack belongs to the question’s degree. These marks are row addresses, not influence on the next token. While an answer’s marks show, stones that carry none are drawn at half tone so the marks stand out; every stone up to the question’s degree still takes part in the answer. The prompt’s rows appear together because the runtime reads the prompt as a batch. Free input reports no IDs for what it writes, so a free answer marks only the prompt’s rows.

**Survey contours** appear only after an exact match. For each token, wider silver bands on a feed-forward stone mean its channel group held a larger share of that layer’s squared activation in a native recording. Bands travel in opposite directions for gains and losses; the motion and spacing of the lines are illustrative, not timing or connections between groups. The fixed silver rim marks packs introduced at the question’s degree, even if they were already on disk. A saved question keeps its original mask. Later-degree stones stay unmarked. During the replay the heavier row on the vocabulary slabs is the token each frame comes just before. Bands fade out behind the signature so it stays readable; that fade says nothing about those stones.

All 533 listed questions have recordings, each made on the weights of its own degree. Only the matching file is requested, after generation, so the site host can infer which menu question was asked from that filename. Replay it without running the model again, or start the next question immediately. An unavailable recording never hides an answer. Free questions have no reference contours and request no recording.

## Inspect or reproduce a measurement

How the degrees and the routes were found, and every experiment run since, is indexed in [`research/README.md`](research/README.md).

`recipe/ranges.json.gz` maps every pack to `[offset, rows, stride, width]` records in the source GGUF. `stages.json` adds only new pack IDs at each degree. The vocabulary is cut into pages `t0` to `t592`, each written field by field so it compresses nearly as well as a whole slab. To rebuild from the [pinned source GGUF](https://huggingface.co/mradermacher/limite-1b-violetto-GGUF/tree/aadad2620806b669ea81ac50f67749aacaed6d04) and independently reconstruct the full image, allow about 1.4 GB of disk space. If you have the GGUF, pass its path after `--rebuild-bank`. Rebuilt bundles stay in `build/bank/`: local gzip versions can produce different compressed bytes, and must not overwrite the site’s published index.

```sh
python3 tools/prepare.py --rebuild-bank
python3 tools/reconstruct.py 8
# 581,895,302 compressed bytes; reconstructed SHA-256
# 5be5ccafe0cbf21a0e0b4067d277ea99800c33288b5112718d9a53b99ec4ea64
```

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

The [reference recordings](site/traces/) are research data, not live browser activations. For each generated token including EOS, a frame records `ffn_swiglu` at the preceding position: 48 layers × 26 groups of 128 channels, in layer-major order. A byte is `round(255 × sqrt(sum(group activation²) / sum(layer activation²)))`, zero for an all-zero layer. It measures activity within a layer, not importance to the answer. Reference trajectories are teacher-forced **only for this offline measurement**. Different numerical backends can produce slightly different activations even when every emitted token matches. The source GGUF, weight bundles and runtime stay out of git.

To repeat the browser acceptance check, serve the prepared site in one terminal. In another, use Node 22+ with `npm install --no-save --package-lock=false playwright@1.62.1`, `npx playwright install chromium`, then `node tools/browser-check.mjs http://localhost:8000`. `CHROME_BIN` can name an existing Chrome executable. This runs real inference from the pinned Hub revision: pause and resume, all eight degrees with three questions each, two of them with the network disabled, the worked answer, free input and a stone’s sheet. It rejects a generation mismatch or duplicate weight request. `ALL=1` asks every listed question instead, about 12 seconds each, and `SHARD=0/3` takes every third for parallel runs.

Two lighter checks need no weights. `python3 tools/data-check.py` confirms that the published index, the recipe, the questions, their recordings and the numbers in the field notes still describe the same quarry, including one recorded frame per token through stop. With the same Playwright install, `node tools/load-check.mjs http://localhost:8000/quarry.html static` opens the page as a first-time and a returning visitor. It rejects a request for weights, the runtime or a recording, a module or catalog that `index.html` does not preload, and a first load over its byte budget. For `tools/preview.py`, pass `bundled` instead of `static` to require a single request. GitHub Actions runs both modes on every pull request, and the acceptance check when `site/` changes or on a manual run.

## What the questions do not establish

The [five matched answers](evidence/five-answers.jsonl) include their prompt and output IDs. The [before controls](evidence/previous-degree.jsonl) show where the preceding degree already diverged; these short probes stopped after a mismatching prefix. These and the [starter menu](evidence/menu.csv) come from the six-degree release; the menu is a selection, not an accuracy benchmark. The [ladder’s questions](evidence/ladder-questions.csv) list the degree, reference text and native margin of each. Look at the [reversed comparisons](evidence/comparison-reversals.csv): on “4 or 9,” changing *smaller* to *larger* left the starter’s answer at 4.

We also tried [a thousand new questions](evidence/thousand-questions.csv). Three sub-200 MB masks each scored zero on 800 discovery prompts; the selected finalist scored zero on 200 held-out prompts. A 219.4 MB control did reproduce some answers. Empty CSV cells mean “not run.” These results do not set a lower bound on Violetto or locate a mathematical skill. Neither does the ladder: its second degree writes 2 for more than half of the questions it gets wrong.

### Credits

Model: Paradigma. GGUF quantization: mradermacher. Weight distribution: [Apache 2.0](site/assets/MODEL-LICENSE); the [distribution notice](site/assets/MODEL-NOTICE) identifies the original revisions, technical report and packaging changes. The Hub release includes only model bundles, index and documentation. The browser backend is [wllama](https://github.com/ngxson/wllama), built on llama.cpp; see the separate [wllama](site/assets/WLLAMA-LICENSE) and [llama.cpp](site/assets/LLAMA-CPP-LICENSE) MIT notices. The quarry’s handwriting font, Nothing You Could Do, has its own [SIL Open Font License](site/assets/OFL-Nothing-You-Could-Do.txt). There is no prerecorded answer.
