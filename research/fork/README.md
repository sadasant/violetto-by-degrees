# What the routes answer off the menu

**The assigned routes answered 79 of 92 fresh prompts exactly; the whole model answered 84.** They disagreed on which ones: eight exact only on the route, thirteen only on the whole model. This uses a different mask for each kind, chosen by the question writer, not an automatic router.

| Kind | Route: template | Route: reworded | Degree V | Degree VI | Whole |
| --- | ---: | ---: | ---: | ---: | ---: |
| SEQ | 2/4 | 3/4 | 2/8 | 7/8 | 7/8 |
| NEXT | 4/4 | 4/4 | 3/8 | 5/8 | 6/8 |
| SLf | 4/4 | 2/4 | 7/8 | 8/8 | 8/8 |
| LG5 | 4/4 | 4/4 | 5/8 | 7/8 | 6/8 |
| ADD | 3/4 | 4/4 | 8/8 | 7/8 | 8/8 |
| MUL2 | 4/4 | 4/4 | 4/8 | 4/8 | 8/8 |
| Other 11 | 21/22 | 16/22 | 29/44 | 41/44 | 41/44 |
| **Total** | **42/46** | **37/46** | **58/92** | **79/92** | **84/92** |

Degrees I–VIII scored **0, 2, 10, 28, 58, 79, 82, 84** on those same 92. The whole model scored 44/46 on templates and 40/46 on rewordings. Rewording broke seven route answers and fixed two. For “Which number comes right before 14?” NEXT wrote 13 and the whole model wrote 15. For “Calculate the sum of 23 and 8.” ADD wrote 21 and the whole model wrote 31.

## A smaller first visit can become a bigger collection

Treat each of the 92 prompts as a separate visit with an empty cache. Summing the compressed pack sizes in the [index](../../site/bank/index.json) for each assigned mask gives a mean of **278,759,593 weight bytes** per visit. Degree VI took **310,556,781** for the same total of 79 exact answers. The browser’s wording rules picked the assigned masks on these 92 prompts and left the eight factual probes unmatched. This checks the rules against a known set. It does not measure routing accuracy on unseen wording.

Two empty Chromium profiles requested 283,756,058 bytes for multiplication and 272,913,041 for two-number comparisons. Both answered a second question after disconnecting and reloading. The routes share 213,861,499 bytes, so collecting both costs **342,807,600**. The union of all 17 costs **503,234,326**. How much a visitor saves depends on where they go next. [Setup, temporary storage and memory](../../docs/degrees.md) are separate from these weight totals.

## The route with the right name lost a comparison

We tried six more questions in the browser after the benchmark. One visitor started with `11 × 5` → 55. Another started with “Which value is larger: 18 or 27?” → 27. After an offline reload the second visitor got 21 for the smaller of 34 and 21.

The first visitor spent **59,051,542** more weight bytes to add comparisons. “Which value is larger: 12 or 38?” returned **88**. After disconnecting and reloading, both routes worked on other examples: `22 × 4` → 88 and the smaller of 31 and 17 → 17.

We repeated the failure in a clean profile, switched routes without changing the question, then switched back. The two-number comparison route (SLf) wrote 88, the least-or-greatest-of-three route (LG5) wrote 38, and SLf wrote 88 again. Both times, every 8 MiB block of the SLf model image matched the native image by SHA-256. The native bench wrote **18** with SLf, **38** with LG5 and **38** with the whole model. The two runtimes agree that SLf failed and disagree on the first digit. We have not isolated why.

## Crossing and cutting

- **No numbers in the question.** Every route got the same eight facts. Only ADD got “How many hours are in a day?” (24), but it also wrote 24 for days in a week and minutes in an hour. MUL2 got days in a week (7). Only LG5 got wheels on a bicycle (2). LG5 and ENTRIES led at 3/8 each, the median was 1/8, and the whole model got 8/8. These are examples picked after looking, not evidence of a general ability.
- **Nearby questions.** All 17 masks also took the eight two-number comparisons. LG5 got 7/8, SLf itself 6/8, median 4/8. Of the extra crossings in `run.py`, SEQ on NEXT and NEXT on SEQ each scored 0/8, yet SEQ got both wordings of 4 plus 5 (2/8 on ADD).
- **One attention pack at a time.** We cut every active attention pack on the first two template prompts each of SEQ and SLf. In 42/114 trials the generated tokens changed, sometimes only the punctuation. All 42 returned to the original output when the pack was restored. For “The sequence is 2, 4, 6. If it continues by twos, what comes next?” cutting `a37` took 8 → 7 → 8. For “Which value is larger: 7 or 15?” cutting `a28` took 15 → 7 → 15. Not every cut hurts: on 13, 15, 17 cutting `a25` took 17 → 19 → 17.

## One stone helped one answer and hurt another

In a separate search after the benchmark, we tried removing one active attention pack at a time on the multiplication route. We looked for a cut that fixed one of 13 short prompts and broke another. [The browser check](../../tools/explore-check.mjs) repeats the pair we found, offline, using the same weights for both questions.

| Question on MUL2 | Original | Without `a36` | Restored |
| --- | ---: | ---: | ---: |
| What is half the number 26? | 13 | 10 | 13 |
| What is half the number 12? | 12 | 6 | 12 |

Both restorations matched the control token for token. This tells us how the pack affected these two answers, not what it represents. The benchmark counted half of 26 on the **halving** route. Neither cut contributed to the scores above.

## Method

[`questions.tsv`](questions.tsv) fixes 46 new examples, each in the old template and a second wording with the same numbers. None of the 92 prompts or the eight separate factual questions occurs verbatim in the menu or the 1,700 transfer prompts (including the thousand evidence questions). The set was written before generation; nothing was dropped for a wrong answer, even from the whole model. These are paired examples, not 92 independent draws.

Each route uses its [`site/routes.json`](../../site/routes.json) bits in bank order, plus core and **all** token and value pages. The ladder runs the cumulative packs in [`recipe/stages.json`](../../recipe/stages.json), including only the pages shipped at each degree. This compares the actual masks, not equal vocabularies or equal download sizes. For example, degree V lacks a page needed to read both questions containing “minus”. Degree VIII is the complete model.

[`Lab.question`](../ladder/lab.py) supplies the boxed short-answer prefix, not a worked solution. Generation is greedy, in batches of 64 for the prompt and one token at a time thereafter, up to 16 output tokens. **Exact** requires every token of the expected decimal answer, `}\).` and stop token 151643. [`results.jsonl`](results.jsonl) records every output, including malformed and truncated ones, one line per prompt. In `runs`, `SEQ-a25` means zero that active attention pack; `SEQ-a25+a25` means restore it and ask again.

## Repeat

From the repository root, with the [pinned `build/full.gguf`](../../docs/rebuild.md) and [`bench.cpp`](../ladder/bench.cpp) compiled against llama.cpp b11988. Pass the binary's path; its directory must also hold the CPU libraries. With `SRC` and `LIB` set as in the rebuild guide, the build and run commands are:

```sh
c++ -std=c++20 -O2 -I"$SRC/include" -I"$SRC/ggml/include" -I"$SRC/vendor" research/ladder/bench.cpp -L"$LIB" -Wl,-rpath,"$LIB" -lllama -lggml -lggml-base -o "$LIB/bench"
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=4 uv run --no-project --with numpy==2.5.5 python -B research/fork/run.py "$LIB/bench"
```

This run took 17 minutes on four CPU threads for 1,372 generations. The worker edits a temporary 670 MB copy, not the source. Native results are candidates for browser tests: the browser can round differently.
