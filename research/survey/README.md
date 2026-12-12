# The quarry survey: what changes when a layer comes out?

**Layer 34 almost became Multiplication Ridge.** In the first survey, products moved most when we removed this layer. We kept the wording, changed the numbers and ran all 48 layer cuts again. Sums moved most at 34 this time. In 15 of the 48 layers, a different group led on the second panel.

We scored 24 questions with complete Violetto, then with a whole layer, its attention pack or its shared output pack removed. We repeated only the whole-layer sweep on 24 more questions. Each score is the probability of the expected digits and a closing delimiter. The table shows mean **absolute** changes in percentage points against the intact model on each panel.

| Layer | All 28 packs out | Attention out | Shared output out | All 28 out, new numbers |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 85.6 | 89.9 | 1.0 | 83.4 |
| 35 | 5.7 | 4.7 | 4.5 | 7.8 |
| 36 | 6.7 | 5.7 | 3.8 | 4.4 |
| 37 | 38.6 | 42.0 | 20.0 | 42.9 |
| 46 | 87.4 | 1.0 | 13.6 | 86.1 |

## Two small cuts made a large one

At 46, subtracting the attention shift from the whole-layer shift would suggest 86.4 points for the rest of the layer. We measured it instead: **13.6 points**. In a [follow-up](ridge.json) we tried all eight combinations of attention (`a`), the shared output scales (`d`) and the 26 channel groups together (`f`). Letters mark what we removed. We repeated this at both cliffs on both panels. Each row below averages 24 absolute shifts, in percentage points.

| Layer | Numbers | `a` | `d` | `ad` | All 28 |
| ---: | --- | ---: | ---: | ---: | ---: |
| 0 | Original | 89.9 | 1.0 | 85.6 | 85.6 |
| 0 | Changed | 87.6 | 2.1 | 83.4 | 83.4 |
| 46 | Original | 1.0 | 13.6 | 87.4 | 87.4 |
| 46 | Changed | 1.5 | 15.5 | 86.1 | 86.1 |

The cliffs have similar heights for different reasons. At 0, removing attention alone moved scores **more** on average than removing the entire layer. At 46, neither individual cut approached the effect of removing the pair. Both patterns survived the substitution.

- Removing `d` alone, `f` alone or both produced identical scores on every question. The groups need the shared scales to deliver their output.
- Removing both `a` and `d` matched removing `a` and `f`, or all 28 packs, on every question. Restoring the weights recovered the intact scores exactly.

This is an interaction in the measured probabilities. It does not locate an arithmetic operation or show which computation compensates. The cuts change what subsequent layers receive, and probabilities themselves are nonlinear. The follow-up is separate from the map survey. In `ridge.json`, choose `original` or `repeat`, then `0` or `46`, then the letters of the cut, `full` or `restored`.

## What survived a change of numbers?

Each second-panel question keeps the template, operand lengths and answer length of its partner. Both panels use four questions per group. At 34 the first panel moved products **54.1** points and sums **43.3**. The second moved products **35.1** and sums **39.8**. At 33, sequences led both times, at **56.2** and **49.3**. The [map](../../docs/quarry.md) calls these places Ridge and Sequence Ridge.

We also kept the sign of each effect. For each question, subtract the intact score from the cut score. Compare that difference with its partner on the other panel and average the 24 absolute gaps. At 34 this gives **10.4 points**. The mist draws on this measure. A rise of five points followed by a fall of five counts as a ten-point disagreement, even though the two absolute shifts are equal. This measures sensitivity to these particular substitutions, not uncertainty about an arbitrary new question.

## Read a cut

[The raw rows](results.json) hold 4,656 probabilities: 3,480 for the original questions and 1,176 for the repeat. [`site/cuts.json`](../../site/cuts.json) rounds them to seven decimal places to keep the first visit small. All indices start at zero.

- `questions` lists `[question, expected answer]` pairs. Read the groups in file order, four pairs each: sums (`ADD`), products (`MUL2`), adding zero (`ZERO`), comparisons (`SLf`), sequences (`SEQ`), halves and doubles (`HD2`). Keep this order even if you sort the groups for display.
- `full[j]` is the intact model’s score on question `j`. `attention[i][j]` zeros only `a{i}`. `output[i][j]` zeros only `d{i}`. `layer[i][j]` zeros both and all 26 groups `f{i}-0` through `f{i}-25` together. Each cut starts from the full set of weights. Core and all token and value pages stay in place. We zero the [pack ranges](../../recipe/ranges.json.gz), not the residual stream or the entire computation graph.
- `repeat` contains its own `questions`, `full` and `layer` rows. Always compare a cut against its own panel’s `full` row.
- A shift is `100 × abs(cut[j] − full[j])`. Average the four shifts for one kind, or all 24 for the layer or attention pack. Round only after averaging. A rise counts as much as a fall.

For instance, without `a36`, the score for **24** on “Of 24 and 13, which is larger?” rose from 49.4% to 69.1% (column 15). For **43** on “Counting up by two: 37, 39, 41. What comes next?” it fell from 66.2% to 7.3% (column 19). Those changes contribute **19.6** and **58.9** points respectively. One question accounts for most of the 17.4-point mean shift on sequences for this pack.

Check the table and any group without downloading a model. From the repository root:

```sh
python3 - <<'PY'
import json
from statistics import mean
with open('research/survey/results.json') as f:
    data = json.load(f)
for i in (0, 33, 34, 35, 36, 37, 46):
    for cut in ('layer', 'attention', 'output', 'repeat'):
        panel = data['repeat'] if cut == 'repeat' else data
        row = panel['layer' if cut == 'repeat' else cut][i]
        shifts = [100 * abs(a - b) for a, b in zip(panel['full'], row)]
        groups = {k: round(mean(shifts[4*j:4*j+4]), 1) for j, k in enumerate(panel['questions'])}
        print(i, cut, round(mean(shifts), 1), groups)
PY
```

## What the score measures

[`run.py`](run.py) takes the first two template questions and, where present, the next two reworded questions of each kind from [the route study](../fork/questions.tsv). That gives 20 questions. We added 42 and 16 plus zero, half of 12 and twice 26. The names identify the questions, **not** masks used to answer them.

[`Lab.question`](../ladder/lab.py) supplies the short-answer prompt through the opening of the box. [`prospect.cpp`](prospect.cpp) scores the reference by **teacher forcing**: give it each expected digit even if it would have chosen a different one. For `42` we multiply the probability of `4`, the probability of `2` given `4`, and the probability of the closing token given `42`. Each probability is a softmax over all 151,680 tokens. The closing token (11035) includes a brace and a backslash. This distinguishes `42` from the start of `420`. We do **not** score the remaining `).` (568) or the stop token (151643).

We make no adjustment for length, so longer answers have more factors. A low score may reflect the format, not just the arithmetic. This is not [the route study’s](../fork/README.md) greedy exact match through stop, a live activation reading, or a prediction of what a browser will write with a particular route. Even the `a36` experiment on the multiplication route starts from different weights.

## What changed with caching

For each mask the native worker starts with an empty key/value cache. After the first question it keeps the 30 tokens shared by all prompts, discarding everything after them before each later question. One causal batch per question holds the uncached prompt tokens and expected digits (capacity 128, context 512). The cache never crosses masks. All published rows use this shared prefix.

With a fresh cache for *every* question, 20 intact-model scores matched exactly on each panel. All four sequence scores changed on each. The largest difference was **4.22 points** for 19 after 13, 15, 17: 85.82% with the shared prefix, 81.60% without. On the second panel the maximum was **3.59 points**. Changing the batch can change [numerical rounding](../ladder/README.md#5-the-same-weights-fed-differently-answer-differently). This comparison checks only the intact model. It is not an error bound for the cuts. After each sweep of 48 cuts, restoring the weights reproduced all 24 shared-prefix control scores exactly.

**Limits.** Four examples per kind, selected from familiar question forms, are not a representative test set. Sequences had the largest mean shift for 35 of 48 whole-layer cuts, but their intact scores also started lower on average (75.6% versus 99.4% for products). Neither a large shift nor a small one establishes where the model stores a skill. We did not test individual channel groups, combinations of layers or other models.

## Repeat the measurement

Use the [pinned Q4_K_M model and llama.cpp b11988](../../docs/rebuild.md) on x86-64 Linux. From the repository root, `python3 tools/prepare.py --rebuild-bank` supplies `build/full.gguf` if you do not already have it. Set `SRC` to the unpacked llama.cpp source and `LIB` to the absolute directory of that release’s Ubuntu CPU libraries. As in [the route study](../fork/README.md#repeat), put the tokenizer bench beside those libraries. Allow room for a temporary 670 MB copy of the GGUF.

```sh
c++ -std=c++20 -O2 -I"$SRC/include" -I"$SRC/ggml/include" -I"$SRC/vendor" research/ladder/bench.cpp -L"$LIB" -Wl,-rpath,"$LIB" -lllama -lggml -lggml-base -o "$LIB/bench"
c++ -std=c++20 -O2 -I"$SRC/include" -I"$SRC/ggml/include" -I"$SRC/vendor" research/survey/prospect.cpp -L"$LIB" -Wl,-rpath,"$LIB" -lllama -lggml -lggml-base -o build/prospect
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=4
uv run --no-project --python 3.13 --with numpy==2.5.5 python -B research/survey/run.py "$LIB/bench" build/prospect > build/results.json
uv run --no-project --python 3.13 --with numpy==2.5.5 python -B research/survey/run.py --ridge "$LIB/bench" build/prospect > build/ridge.json
cmp build/results.json research/survey/results.json
cmp build/ridge.json research/survey/ridge.json
python3 research/survey/catalog.py < build/results.json > build/cuts.json
cmp build/cuts.json site/cuts.json
```

The driver checks the source SHA-256, edits a memory-mapped copy and uses four CPU threads. Progress and the cold-cache and restoration checks go to standard error. Only the completed survey goes to standard output. Compare the new file with the published one rather than overwriting it. A different CPU backend or batch split can change the probabilities even when greedy answers agree.
