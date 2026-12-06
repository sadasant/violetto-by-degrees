# The ladder: how Violetto was cut into eight downloads

This is the record of how the site's eight degrees were found, checked and shipped. It is written so each step can be repeated and explained, mistakes included. Scripts are in this folder, raw logs in [`logs/`](logs/), and the questions in [`evidence/ladder-questions.csv`](../../evidence/ladder-questions.csv). What I think it means, and where that goes past the evidence, is in [`analysis.md`](analysis.md). One experiment that came after the ladder, two sites that each learn their own mask and a centre that combines them, is in [`sites.md`](sites.md). Why that join broke 29 answers, traced one pack at a time, is in [`breaks.md`](breaks.md). A short account of both for a reader who has never opened a model is in [`essay.md`](essay.md).

## Result

The first download is 65.8 MB and answers one question. Each further download adds weights and answers more. All eight together are the complete model.

| Degree | This download | Total here | New questions | Questions so far |
| --- | ---: | ---: | ---: | ---: |
| I | 65.8 MB | 65.8 MB | 1 | 1 |
| II | 28.6 MB | 94.4 MB | 23 | 24 |
| III | 65.9 MB | 160.3 MB | 56 | 80 |
| IV | 45.6 MB | 206.0 MB | 105 | 185 |
| V | 68.5 MB | 274.5 MB | 177 | 362 |
| VI | 36.1 MB | 310.6 MB | 111 | 473 |
| VII | 125.6 MB | 436.2 MB | 30 | 503 |
| VIII | 145.7 MB | 581.9 MB | 30, and free input | 533 |

![Tested questions answered exactly, against megabytes downloaded](ladder.svg)

Megabytes buy answers unevenly. The first 65.8 MB buy one answer. The 36.1 MB of degree VI buy 111. The last 271 MB, nearly half the file, buy 60 of these questions and the one thing the count cannot show: a question typed by hand. The model is not a pile of skills that arrive one by one. Most of its bytes are needed before it is general, and a small slice can still be exact on a few things.

A real browser confirmed every listed question at the degree that lists it: Chrome for all 533, Safari on macOS and Mobile Safari in an iPhone simulator for one question per degree.

## Words used here

- **Pack**: one piece of the model file that can be downloaded by itself. In the quarry a pack is a stone.
- **Mask**: a chosen set of packs. Bytes outside the mask are zero when the model runs, as if those weights were never there.
- **Degree**: one nested download on the site. Before the ladder there were six, from 221.6 MB. Now there are eight, from 65.8 MB.
- **Rung**: a degree while it is still a search result: a mask, before it is packed into files.
- **Exact**: the masked model writes the same tokens as the reference answer, through the stop token. This is the site's rule for a listed question.
- **Margin**: the score of the right token minus the best wrong one, at the answer's weakest token. Positive means exact.
- **Pool**: the 532 short questions the ladder was measured on. They are the questions from `evidence/thousand-questions.csv` and the site's menu that the complete model answers exactly.

## Where the bytes are

The file is 580.3 MB compressed when cut the old way. Tensor names come from the GGUF header, matched to the pack ranges in `recipe/ranges.json.gz`.

| Part | What it is | Packs | Compressed |
| --- | --- | ---: | ---: |
| Vocabulary (`token_embd`) | One row of 1,280 numbers per token. Read to turn a token into a vector, and read again to pick the next token, because input and output share the table. | 5 | 84.0 MB |
| Value embeddings (`value_embd`) | A second, smaller row per token, in pages of 256 tokens. | 593 | 21.3 MB |
| Attention | One pack per layer, 48 layers. | 48 | 106.5 MB |
| Feed-forward | 26 groups of 128 channels per layer, plus one shared strip per layer. | 1,296 | 366.6 MB |
| Core | File header, token list, small per-layer scalars. | 1 | 2.0 MB |

## The experiments, in order

### 1. Width does not grow in step with bytes

**Question.** How many unseen questions does each of the six old degrees answer?

**Method.** 40 questions the complete model answers, 10 each of comparison, arithmetic, parity and counting. Each degree's model file was built in a browser page and asked all 40.

| Old degree | Download | Correct of 40 |
| --- | ---: | ---: |
| I | 221.6 MB | 3 |
| II | 291.7 MB | 6 |
| III | 375.7 MB | 7 |
| IV | 465.1 MB | 20 |
| V | 560.5 MB | 36 |

**Reading.** The first three old degrees were each grown around one question, so they are narrow. Width arrives late and suddenly.

**Limits.** One run of 40 questions. The step from II to III is within noise.

### 2. Most of the vocabulary is never touched

**Question.** The vocabulary was 84.0 MB of a 221.6 MB first download. Do the questions need all of it?

**Method.** The 21 old starter questions use 97 distinct tokens. Every vocabulary row outside the 256-row pages of those tokens was zeroed, and the 21 questions asked again.

| Token rows kept | Rows | Compressed | Starters exact |
| --- | ---: | ---: | ---: |
| All | 151,680 | 84.0 MB | 21 of 21 |
| Every token in the 1,000 evidence questions | 31,104 | 26.9 MB | 21 of 21 |
| Only the starters' tokens | 9,344 | 8.5 MB | 21 of 21 |

**Reading.** A missing row has two effects. The model cannot read that token, and it cannot write it either: the output scores every token against its row, and a zero row scores zero. Listed questions are safe with few rows, since their tokens are known in advance. Free input needs the whole table, which is why it belongs to the last degree.

The rows people use compress worse (ratio 0.85) than the table as a whole (0.53). Rare tokens were barely trained and their rows are nearly empty.

### 3. The old first degree had no slack at the size of a layer

Each of its 26 attention layers and 23 feed-forward layers was removed in turn. 48 of 49 removals break the even-prime answer. This is the oldest move in interpretability: hold one part at zero and see what changes. It says the old mask was a local minimum. A smaller mask, if one exists, is a different set of packs, not a subset found by trimming.

### 4. Adding weights by hand makes it worse

The old degree I was given every attention layer, paid for with the vocabulary saving. At 219.7 MB it scored 0 of 40. It often wrote the right number and then malformed text such as `25\)\)\)`.

**Reading.** A mask is a tuned object. Its packs were chosen with the missing ones at zero, and bringing some back changes the sums everywhere downstream. This is why the site asks an old question with its original mask even when more weights are on disk.

### A faster test bench

The browser needs about 8 s per question, too slow to try thousands of masks. [`bench.cpp`](bench.cpp) is a native worker on the llama.cpp release the site's runtime comes from (b11988), driven by [`lab.py`](lab.py).

- The model file is copied once to shared memory and loaded through `mmap`. When a second program overwrites bytes in that file, the running model sees them at once. Changing a mask is a memory copy of the packs that differ, with no reload.
- A question is scored the way the site scores it: prompt in batches of 64 tokens, then one token at a time, taking the top token each step.
- One question takes about 0.35 s on four cores, about 20 times faster than the browser.

**Check.** On the complete model the bench reproduces all 24 recorded short answers token for token.

### 5. The same weights, fed differently, answer differently

One 64-token prompt, fed to the complete model in different batch splits, gave first-token margins of 1.81, 1.92, 1.87 and 1.88. Runs are repeatable and the thread count changes nothing.

**Likely cause.** Two rounding steps inside the runtime. Each vector entering a quantized matrix is itself rounded to 8 bits, and attention keys and values are stored at half precision once a batch is done. Which of the two dominates was not isolated.

**Consequence.** A margin under about 0.3 is not a property of the weights. It depends on batching and on the build. The native bench is a fast proxy. The browser is the judge for every question on the menu.

### 6. Removing packs in random order stalls early

Starting from the complete model, packs were removed while the even-prime answer stayed exact with a margin of at least 0.4. 294 MB after 100 trials, 245 MB after 400, 209 MB after 736, with almost every further trial refused. Script: [`search.py`](search.py), run by [`floor.py`](floor.py). Log: [`logs/random-order-removal-even-prime.jsonl`](logs/random-order-removal-even-prime.jsonl), which `floor.py` wrote as `floor-oddprime.jsonl`, one line per removal.

**Reading.** The margin is a budget. Every removal spends some, and a blind order spends it on packs that save few bytes.

### 7. A gate on every pack, and one backward pass

**Idea.** Put a multiplier, a gate, on the output of every attention layer and every group of feed-forward channels. A gate of 1 changes nothing and 0 is the same as zero weights. The gradient of the answer's margin with respect to a gate estimates what removing that pack would do. One forward and one backward pass gives all 1,296 estimates. Interpretability papers call this attribution patching.

**Setup.** llama.cpp has no gradients, so this runs on Paradigma's original PyTorch checkpoint, in float32 on CPU. Gates are plain PyTorch hooks ([`gates.py`](gates.py)), which is the mechanism nnsight wraps.

**Result.** Removing packs in order of least estimated harm per byte ([`guided.py`](guided.py)) reached 388 MB in 12 s, then stalled near 360 MB: 360.6 MB after 162 s and 49 trials. Log: [`logs/guided-removal-oddprime.jsonl`](logs/guided-removal-oddprime.jsonl), where `oddprime` is the id of the even-prime question.

**Reading.** The gradient describes a small nudge to a gate. Removing a pack is a jump from 1 to 0, and the two disagree once the mask is far from the complete model.

**A caution.** The float32 checkpoint and the 4-bit GGUF agree on the complete model. On small masks they drift apart by up to one logit. Anything found with gradients has to be confirmed on the real file.

### 8. Learning the mask instead of searching for it

**Idea.** Give every gate a number that gradient descent can move, and write what we want as one loss:

- a **margin term** that is zero while every answer token wins by at least 2 logits;
- a **size term**: the expected megabytes of the open gates, times a price.

The size term closes every gate a little on every step. The margin term reopens the ones the answer cannot do without. While learning, each gate is sampled with noise, so a half-open gate is unreliable and the solution drifts to open or shut. This is the hard-concrete gate of Louizos, Welling and Kingma (2018), used for finding subnetworks by Cao and others (2021). Script: [`learn.py`](learn.py).

**Run.** One question, "Add zero to 6. What do you get?". 300 steps of about 1.5 s.

| Step | Packs open | Network | Margin with gates rounded |
| ---: | ---: | ---: | ---: |
| 20 | 1,113 | 406 MB | 2.97 |
| 60 | 414 | 176 MB | 2.05 |
| 120 | 245 | 116 MB | 2.23 |
| 200 | 174 | 86 MB | 0.37 |
| 300 | 152 | 78 MB | 0.66 |

Log: [`logs/learned-mask-d-0864-lam300.jsonl`](logs/learned-mask-d-0864-lam300.jsonl), every twentieth step. Its last line is the mask.

Written into the real GGUF, the learned mask answered exactly with no repair. [`logs/finished-d-0864.jsonl`](logs/finished-d-0864.jsonl) has the margin of each of the four answer tokens on both: 3.36, 4.41, 0.66 and 2.63 on the float32 checkpoint, 3.86, 3.26, 0.33 and 2.36 on the real file. Ten minutes of learning beat both removal searches by a factor of three. The mask keeps 17 of 48 attention layers and 135 of 1,248 channel groups, spread over 44 layers. It is not a block of early layers. It is a thin path through nearly the whole depth.

**The price matters.** With the price at 10 instead of 300 nothing happened: after 60 steps 1,139 packs were still open, where the price of 300 had left 414 ([`logs/learned-mask-d-0864-lam10.jsonl`](logs/learned-mask-d-0864-lam10.jsonl)). The price sets how many logits of margin a megabyte is worth.

**A mistake worth keeping.** The first ladder run threw this result away. It kept, as its answer, the smallest mask whose rounded gates still held a margin of 1 on the float32 checkpoint. Late in learning the rounded margin hovers around zero, so that rule picked a mask from step 50, at 187 MB, while the last one was 50.6 MB ([`logs/ladder-log-first-attempt.jsonl`](logs/ladder-log-first-attempt.jsonl)). The fix: take the last mask, and let the native bench add back or remove packs on the real file.

### 9. How small can one answer be

With the shared strip of each feed-forward layer priced in, learning went to 46 to 57 MB, but every one of those masks sat at a margin of about zero and failed on the real file. Three repairs failed: adding back the packs the gradient ranks highest (300 packs, 170 MB), measuring candidates on the real file (0.01 logits each), and learning with rounded gates (one step flips enough gates to cross back over the edge).

The failed runs are kept, because the reading below rests on them:

| Log | What it holds |
| --- | --- |
| [`logs/ladder-log-second-attempt.jsonl`](logs/ladder-log-second-attempt.jsonl) | The last mask, 53.6 MB at a margin below zero, took 292 packs to pass on the real file: 170.1 MB |
| [`logs/ladder-log-third-attempt.jsonl`](logs/ladder-log-third-attempt.jsonl) | Candidates measured on the real file, three added per round. With 39 packs added the margin was still −0.21 |
| [`logs/ladder-log-fourth-attempt.jsonl`](logs/ladder-log-fourth-attempt.jsonl) | Learning ended at 56.8 MB, 0.07 logits short on the real file. With 18 packs added it was 0.001 short, and the best candidate was worth 0.001 |

**Reading.** A mask at zero margin cannot be patched cheaply. It is missing a little everywhere, not one pack.

**What worked.** Start from the mask of experiment 8, which had margin to spare, and let the native bench remove packs until no single pack can go while the margin stays at 0.3 or more ([`rung0.py`](rung0.py)). 672 native trials, six minutes: the first block of [`logs/ladder-log.jsonl`](logs/ladder-log.jsonl). An earlier run of the same squeeze, which stops at 118 packs, is [`logs/finished-d-0864.jsonl`](logs/finished-d-0864.jsonl).

**Result.** 58.3 MB of network in 98 packs: 16 attention layers, 52 channel groups and 30 shared strips. They touch 35 of the 48 layers, from the first to the last. With the 2.0 MB file header and 5.5 MB for 22 pages of token rows, that is the 65.8 MB first degree. It is the smallest found, not a proven minimum. Smaller packs, or a question with an easier answer, could go lower.

### 10. Growing the ladder

**Method.** Each rung learns a mask for a larger set of questions while the previous rung's packs are held open and cost nothing, so the masks nest ([`ladder.py`](ladder.py)). The sets hold 1, 3, 8, 20, 60 and 200 questions, one from each question form in turn. After each rung the native bench asks all 532 pool questions. Log: [`logs/ladder-log.jsonl`](logs/ladder-log.jsonl), every learning step, removal and repair of the six learned rungs.

| Rung | How it was made | Network | Pool questions exact |
| ---: | --- | ---: | ---: |
| 1 | Learned for 1 question | 60.3 MB | 1 |
| 2 | Learned for 3 | 81.2 MB | 27 |
| 3 | Learned for 8 | 144.9 MB | 85 |
| 4 | Learned for 20 | 189.0 MB | 171 |
| 5 | Learned for 60 | 256.6 MB | 348 |
| 6 | Learned for 200 | 292.3 MB | 462 |
| 7 | Rung 6 joined with the old degree IV | 417.5 MB | 483 |
| 8 | The whole network | 475.0 MB | 532 |

The network sizes include the 2.0 MB header and no vocabulary.

- **Learning beats joining, again.** Rung 6 was learned for 200 questions and answers 462. Rung 7 adds 125 MB by joining in a mask tuned for other questions, and gains 21.
- **A bigger download is not a superset of answers.** 16 questions that rung 2 answers are wrong again on rung 3, and 40 answered lower down are wrong on rung 4. This is why the page asks a question with the weights of the degree that lists it.
- **A rung does not reliably hold the questions it was learned for.** On the real file rung 3 holds 1 of its 8 targets, rung 4 holds 13 of 20, rung 5 holds 47 of 60 and rung 6 holds 174 of 200. The repair step of rung 3 added 42 packs and gave up. Each rung still answers many questions that were never targets: 288 of rung 6's 462. Learning steers a mask toward a region of questions and does not pin down which ones.
- **No rung belongs to one kind of question.** Arithmetic, comparison, counting and parity all appear among the new questions of every degree from II to VII.

**A memory lesson.** The float32 checkpoint is 4.1 GB on an 8 GB machine. With the bench's copy of the model in shared memory, or a browser tab open, the machine re-read weights from disk on every step and learning ran two to eight times slower.

### 11. From rungs to downloads

- **Vocabulary by page.** Each degree brings only the pages of 256 token rows that its own questions read or write, for both the vocabulary and the value embeddings. Written field by field inside each page (the 4-bit parts, the 2-bit parts, the scales) the whole table is 85.7 MB against 84.0 MB as five slabs. Row by row it would be 95.6 MB. The complete bank grew from 580.3 to 581.9 MB.
- **Which questions a degree lists.** Each question is listed once, at the first rung that answers it natively with a margin of at least 0.15 ([`spec.py`](spec.py)).
- **The recipe.** [`export.py`](export.py) writes `recipe/` and `site/questions.json`. `python3 tools/prepare.py --rebuild-bank` then cuts the bundles, and `python3 tools/reconstruct.py 8` puts the original file back together with the right SHA-256.

### 12. The whole ladder in a real browser

**Method.** Three headless Chrome windows, each a first-time visitor. Each clicks the first question, then Continue, degree by degree, and asks its third of the questions listed at each degree. A question passes if the page shows no warning. About 12 s per question, 45 minutes in all. This is now `ALL=1 SHARD=0/3 node tools/browser-check.mjs`.

**First pass.** 506 of 532 passed. [`logs/browser-verification-first-pass.jsonl`](logs/browser-verification-first-pass.jsonl) has what the page showed for each, in 534 lines because each of the three windows asks the first question.

**24 of the 26 failures were a mistake in the check.** The 24 questions that came from the site's own menu had no reference text in the pool file, so the packer hashed an empty string into their digest. The browser's answers were right and the check was wrong. With the texts recovered from `evidence/menu.csv` and `evidence/five-answers.jsonl`, the 24 digests equalled the ones the site already shipped, and all 24 passed. `tools/data-check.py` now recomputes every digest from the reference.

**Two were real.**

| Question | Degree | Native bench | Browser | Native margin |
| --- | --- | --- | --- | ---: |
| Is the sum of 17 and 4 odd? Reply yes or no. | IV | yes | 12 | 0.37 |
| Take the greatest of these integers: 30, 21, 17. | V | 30 | 37 | 0.32 |

Both sit near the 0.3 that experiment 5 called noise. They moved to the complete model, where the browser answers both ([`browser.py`](browser.py)). Their vocabulary pages stay in the degrees that had them, so not one byte of the verified downloads changed. The 26 asked again, all exact, are in [`logs/browser-verification-reask.jsonl`](logs/browser-verification-reask.jsonl).

**Reading.** 133 listed questions had a native margin under 0.5, and 131 of them held in the browser. The bench finds, the browser decides.

### 13. What each degree says when it is wrong

**Question.** Experiment 10 saw that each rung has a favourite answer. How much of a degree's count is a favourite answer that happens to be right?

**Method.** Each degree, with exactly the weights and token rows the site ships for it, wrote up to six tokens for all 532 pool questions ([`favourite.py`](favourite.py), `logs/what-each-degree-says.jsonl`).

| Degree | Exact | Wrong | Most common wrong answer | Its share of the wrong answers | Distinct answers written |
| --- | ---: | ---: | --- | ---: | ---: |
| II | 33 | 499 | 2 | 259, or 52% | 22 |
| III | 84 | 448 | 3 | 183, or 41% | 56 |
| IV | 173 | 359 | 6 | 27, or 8% | 75 |
| V | 349 | 183 | 4 | 39, or 21% | 72 |
| VI | 462 | 70 | 4 | 9, or 13% | 69 |
| VII | 484 | 48 | yes | 8, or 17% | 69 |

The pool has 70 distinct right answers.

**Reading.** Degree II is close to a machine that says 2. It writes 2 for more than half of everything it gets wrong, 19 of its 33 exact answers are 2, and across 532 questions it writes only 22 different answers. Degree III does the same with 3. From degree IV on there is no dominant wrong answer and the degree writes as many different answers as the pool has. So the first two steps mostly make an answer reachable. Something that tracks the question shows up between 160 and 206 MB.

**Limits.** The exact counts here differ a little from experiment 10 (33, 84, 173 against 27, 85, 171) because here only the shipped token rows are present, so fewer tokens compete. Degree I answers its one question and does not finish an answer for 520 of the other 531.

## Release checks

- **The Hub.** The 137 bundles are at revision `ae68fb80ee7349b2f481e6585d2de99f42810f9e` of `sadasat/violetto-by-degrees`. Every listed size matches the index. The 124 bundles of the six-degree release stay in the repository, so pages pinned to the old revision keep working.
- **Chrome.** `tools/browser-check.mjs` walks all eight degrees from the Hub: pause and resume, three questions per degree, answers with the network off, the worked answer, free input, a stone's sheet and the replay of an earlier question on its own mask.
- **Safari.** Safari 27.2 on macOS, driven through `safaridriver`, and Mobile Safari 27.2 in iPhone 17 and iPhone SE simulators walked the ladder from the Hub and asked one question per degree. Every answer was exact. A simulator has the Mac's memory, so this does not show that a phone with little memory can hold the last degrees.
- **Window sizes.** Every degree at 18 window sizes, 162 states, from 320 × 568 to 2560 × 1440, both orientations of a phone: the page never scrolls and no choice is cut off. A narrow or a low window offers one new question instead of two, so the way up stays in view.

The scripts are in [`browsers/`](browsers/), as they ran, and each wrote one log:

| Check | Script | What it reported |
| --- | --- | --- |
| Safari on macOS | [`safari-drive.mjs`](browsers/safari-drive.mjs), which speaks to `safaridriver` over HTTP with no packages | [`logs/safari-macos-1440.jsonl`](logs/safari-macos-1440.jsonl): one exact answer at each of degrees I to VII, a free question, and a stone's sheet. [`logs/safari-macos-1280.jsonl`](logs/safari-macos-1280.jsonl): the same through degree VII, then a WebDriver error, "no such element", before the free question |
| Mobile Safari | WebDriver could not open the simulator. [`safari-phone.js`](browsers/safari-phone.js) was added to a copy of the page, where it clicks what a visitor would click. [`safari-phone-serve.py`](browsers/safari-phone-serve.py) served the copy and saved what the script posted | [`logs/safari-iphone-17.jsonl`](logs/safari-iphone-17.jsonl) and [`logs/safari-iphone-se.jsonl`](logs/safari-iphone-se.jsonl): one exact answer at each of degrees I to VII, all 533 questions in the list, and a free question |
| Window sizes | [`window-sizes.cjs`](browsers/window-sizes.cjs), in Chrome: empty cache entries stand in for saved bundles, so nothing downloads | [`logs/window-sizes.txt`](logs/window-sizes.txt): 162 lines, then "all states fit" |

Run again on 6 December, on the page as it stood after the routes link and the sentence that names kinds were added to it, the window-size script reported 31 of the 162 states with the list link cut off, two of them with **Continue** as well. The menu now gives way to keep every way on in view (`fit` in `site/quarry.js`), all 162 states fit again, and `tools/load-check.mjs` holds 48 of them on every pull request.

The phone logs carry a field `fits` that is false at some steps: degrees II to VII on the iPhone SE, degree VI on the iPhone 17, and the free answer on both. The record has no explanation for it. In the same logs `scroll` is 0 at every step, and the Chrome run reports 375 × 548 and 402 × 714 as fitting.

- **Why the preview failed on a phone.** The page asks for weight bundles without credentials. The preview served the bundles from the same private host as the page, which redirects a request without credentials to a sign-in page. From the Hub this cannot happen.

## What the ladder does not show

- **One pool.** 532 short questions from a few dozen templates, in arithmetic, comparison, counting and parity, plus 24 from the site's old menu. A degree that lists 177 new questions answers 177 of these, not 177 kinds of thing.
- **Exact is a strict rule.** A degree may write the right number with different punctuation and not be listed.
- **Listed is not the same as able.** Each degree was tested only on the pool. It may answer questions nobody asked it.
- **Being right is not understanding.** See experiment 13.
- **One browser for the full sweep.** Chrome 158, headless, on one machine, each question asked once. A different build can round differently, and the page says so when it happens: "Generated here; this differs from the reference."

## Which tools fit this job

The job needs one estimate per pack: what removing it does to the answers.

| Tool | Fit | Why |
| --- | --- | --- |
| nnsight | Yes, and its method is in use | Wraps any PyTorch model. Experiments 7 and 8 use plain PyTorch hooks, which is the mechanism nnsight wraps. |
| TransformerLens | Only with new work | Needs an adapter for the `limite` architecture, and would then give what nnsight gives. |
| Circuit Tracer | No | Needs transcoders trained for every feed-forward layer. None exist for this model. Its output is a feature graph per prompt, not a list of bytes. |
| Transformer Debugger | No | Ships for GPT-2 small. |
| Netron | No | A viewer. The tensor layout is already read from the header. |
| Comgra | No | A GUI for debugging PyTorch training. |
| Marabou | No | Verifies small piecewise-linear networks. |
| ReLU-Trace | As a way to show it | Runs hand-built integer machines and cannot load Violetto. Its move, hold one gate at zero and find the first difference, is experiment 3. |

## How to repeat it

The scripts are kept as they ran. `lab.py` and `gates.py` name the paths of the machine they ran on: the native worker built from `bench.cpp` against llama.cpp b11988, the source GGUF in `build/full.gguf`, and Paradigma's PyTorch checkpoint. They read the pack ranges that were in `recipe/` before the ladder, with the vocabulary as five slabs; `six-degrees.json` is the old `recipe/stages.json`.

1. `pool.py` builds `pool.json`, the questions the complete model answers natively.
2. `ladder.py` learns the rungs and scores each on the pool: `ladder.json`.
3. `spec.py 600` chooses the questions each degree lists: `spec.json`.
4. `browser.py <ids>` moves questions the browser refused to the complete model.
5. `export.py` writes `recipe/`, `site/questions.json` and `evidence/ladder-questions.csv`. It needs no model.
6. `python3 tools/prepare.py --rebuild-bank` cuts the bundles into `build/bank/`.
7. `traces.py` records the replay of every listed question on its own degree's weights.
8. `ALL=1 node tools/browser-check.mjs` asks every question through the page.
9. `chart.py` draws `ladder.svg`.
