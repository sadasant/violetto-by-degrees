# The quarry survey: what changes when a layer comes out?

**Taking out layer 46 moved the scores by 87.4 percentage points on average. Taking out just its attention pack moved them by 1.0 point.** At layer 37 the smaller cut moved them *more* than the larger one. The two cuts ask different questions. Subtracting one reading from the other does not tell us what the feed-forward packs would do on their own.

We asked the same 24 questions of the complete Violetto and of 96 versions with weights removed. Each score is the probability the model assigns to the expected digits and a closing delimiter, not a count of correct answers. Here are mean **absolute** changes in percentage points, measured against the complete model:

| Layer | All 28 packs out | Only attention out |
| ---: | ---: | ---: |
| 0 | 85.6 | 89.9 |
| 35 | 5.7 | 4.7 |
| 36 | 6.7 | 5.7 |
| 37 | 38.6 | 42.0 |
| 46 | 87.4 | 1.0 |

## Read a cut

[`site/cuts.json`](../../site/cuts.json) holds 2,328 probabilities: 24 with the model intact and 2,304 after cuts. All indices start at zero.

- `questions` lists `[question, expected answer]` pairs. Read the groups in file order, four pairs each: sums (`ADD`), products (`MUL2`), adding zero (`ZERO`), comparisons (`SLf`), sequences (`SEQ`), halves and doubles (`HD2`). Keep this order even if you sort the groups for display.
- `full[j]` is the intact model’s score on question `j`. `attention[i][j]` is the score with `a{i}` zeroed. `layer[i][j]` zeros that same pack, the shared output `d{i}` and all 26 groups `f{i}-0` through `f{i}-25` together. Each cut starts from the full set of weights, not the previous cut. Core and all token and value pages stay in place. We zero the [pack ranges](../../recipe/ranges.json.gz), not the residual stream or the entire computation graph.
- A shift is `100 × abs(cut[j] − full[j])`. Average the four shifts for one kind, or all 24 for the layer or attention pack. Round only after averaging. A rise counts as much as a fall.

For instance, without `a36`, the score for **24** on “Of 24 and 13, which is larger?” rose from 49.4% to 69.1% (column 15). For **43** on “Counting up by two: 37, 39, 41. What comes next?” it fell from 66.2% to 7.3% (column 19). Those changes contribute **19.6** and **58.9** points respectively. One question accounts for most of the 17.4-point mean shift on sequences for this pack.

Check the table and any group without downloading a model. From the repository root:

```sh
python3 - <<'PY'
import json
from statistics import mean
with open('site/cuts.json') as f:
    data = json.load(f)
for i in (0, 35, 36, 37, 46):
    for cut in ('layer', 'attention'):
        shifts = [100 * abs(a - b) for a, b in zip(data['full'], data[cut][i])]
        groups = {k: round(mean(shifts[4*j:4*j+4]), 1) for j, k in enumerate(data['questions'])}
        print(i, cut, round(mean(shifts), 1), groups)
PY
```

## What the score measures

[`run.py`](run.py) takes the first two template questions and, where present, the next two reworded questions of each kind from [the route study](../fork/questions.tsv). That gives 20 questions. We added 42 and 16 plus zero, half of 12 and twice 26. The names identify the questions, **not** masks used to answer them.

[`Lab.question`](../ladder/lab.py) supplies the short-answer prompt through the opening of the box. [`prospect.cpp`](prospect.cpp) scores the reference by **teacher forcing**: give it each expected digit even if it would have chosen a different one. For `42` we multiply the probability of `4`, the probability of `2` given `4`, and the probability of the closing token given `42`. Each probability is a softmax over all 151,680 tokens. The closing token (11035) includes a brace and a backslash. This distinguishes `42` from the start of `420`. We do **not** score the remaining `).` (568) or the stop token (151643).

We make no adjustment for length, so longer answers have more factors. A low score may reflect the format, not just the arithmetic. This is not [the route study’s](../fork/README.md) greedy exact match through stop, a live activation reading, or a prediction of what a browser will write with a particular route. Even the `a36` experiment on the multiplication route starts from different weights.

## What changed with caching

For each mask the native worker starts with an empty key/value cache. After the first question it keeps the 30 tokens shared by all prompts, discarding everything after them before each later question. One causal batch per question holds the uncached prompt tokens and expected digits (capacity 128, context 512). The cache never crosses masks. All published rows use this shared prefix.

With a fresh cache for *every* question, 20 intact-model scores matched exactly. All four sequence scores changed. The largest difference was **4.22 points** for 19 after 13, 15, 17: 85.82% with the shared prefix, 81.60% without. Changing the batch can change [numerical rounding](../ladder/README.md#5-the-same-weights-fed-differently-answer-differently). This comparison checks only the intact model. It is not an error bound for the cuts. After each sweep of 48 cuts, restoring the weights reproduced all 24 shared-prefix control scores exactly.

**Limits.** Four examples per kind, selected from familiar question forms, are not a representative test set. Sequences had the largest mean shift for 35 of 48 whole-layer cuts, but their intact scores also started lower on average (75.6% versus 99.4% for products). Neither a large shift nor a small one establishes where the model stores a skill. We did not test individual channel groups, combinations of layers or other models.

## Repeat the measurement

Use the [pinned Q4_K_M model and llama.cpp b11988](../../docs/rebuild.md) on x86-64 Linux. From the repository root, `python3 tools/prepare.py --rebuild-bank` supplies `build/full.gguf` if you do not already have it. Set `SRC` to the unpacked llama.cpp source and `LIB` to the absolute directory of that release’s Ubuntu CPU libraries. As in [the route study](../fork/README.md#repeat), put the tokenizer bench beside those libraries. Allow room for a temporary 670 MB copy of the GGUF.

```sh
c++ -std=c++20 -O2 -I"$SRC/include" -I"$SRC/ggml/include" -I"$SRC/vendor" research/ladder/bench.cpp -L"$LIB" -Wl,-rpath,"$LIB" -lllama -lggml -lggml-base -o "$LIB/bench"
c++ -std=c++20 -O2 -I"$SRC/include" -I"$SRC/ggml/include" -I"$SRC/vendor" research/survey/prospect.cpp -L"$LIB" -Wl,-rpath,"$LIB" -lllama -lggml -lggml-base -o build/prospect
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=4 uv run --no-project --python 3.13 --with numpy==2.5.5 python -B research/survey/run.py "$LIB/bench" build/prospect > build/cuts.json
cmp build/cuts.json site/cuts.json
```

The driver checks the source SHA-256, edits a memory-mapped copy and uses four CPU threads. Progress and the cold-cache and restoration checks go to standard error. Only the completed survey goes to standard output. Compare the new file with the published one rather than overwriting it. A different CPU backend or batch split can change the probabilities even when greedy answers agree.
