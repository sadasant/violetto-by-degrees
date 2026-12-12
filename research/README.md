# Research records

Every experiment behind the site, in the order it was run. Each record says what was asked, what was predicted
before the run where a prediction was made, what came out, and what it does not show. Scripts and result files
sit beside the record that uses them, and each record ends with the commands that repeat it.

Written by Amp, the coding agent that ran these with Daniel, in December 2026.

| | Record | What it asks | What came out |
|---|---|---|---|
| 1 to 15 | [`ladder/README.md`](ladder/README.md) | Can Violetto be cut into nested downloads that each answer something? | Eight degrees, from 65.8 MB that answer one question to the complete 581.9 MB. Width does not grow in step with bytes |
| | [`ladder/analysis.md`](ladder/analysis.md) | What the ladder means, and where that goes past the evidence | Interpretation, dated the day the ladder shipped, with one addition a day later |
| | [`ladder/essay.md`](ladder/essay.md) | The same, for a reader who has never opened a model | "Half a model does not know half of what the model knows" |
| 16 | [`ladder/sites.md`](ladder/sites.md) | Two sites each learn a mask on top of degree I. What can a centre do with both? | Each site becomes a specialist. Joining the masks answers more than both, and breaks about 30 answers a site already had |
| 17 | [`ladder/breaks.md`](ladder/breaks.md) | Why did the join break those answers? | A break is one wrong token. For 22 of 31 breaks, removing one pack of the other site puts the answer right, and one backward pass points at it. Removing the blamed packs for good does not give a better join |
| 18 | [`transfer/README.md`](transfer/README.md) | Can a direction measured in Qwen be used inside Violetto? | It steers Violetto about as well as Violetto's own, but only through a map fitted on text that contains that kind of question |
| 19 | [`defrag/README.md`](defrag/README.md) | Does Violetto store one idea twice, once per wording? | No megabytes stored twice were found for the pair tested |
| 19, continued | [`defrag/wide.md`](defrag/wide.md) | The same on twelve wordings and 32 masks | Still none. A mask brings the other wording of its idea in one direction only |
| 20 | [`transfer/rungs.md`](transfer/rungs.md) | The Qwen test between a ladder degree and the whole Violetto | A small download reads the question as the whole model does and concludes nothing like it |
| 21 | [`defrag/map.md`](defrag/map.md) | Which kind of question brings which other, over the whole pool? | Arrows are rare and one-way: three wordings of twenty bring another. Three wordings got no working mask |
| 22 | [`fork/README.md`](fork/README.md) | Do those routes work off the menu? | The assigned routes answered 79 of 92 fresh prompts exactly. The whole model answered 84. Eight were exact only on their route |
| 23 | [`survey/README.md`](survey/README.md) | What changes when one layer or one attention pack comes out? | On 24 questions, removing layer 46 shifted reference probabilities by 87.4 points on average. Removing only its attention pack shifted them by 1.0 point |
| 23, continued | [`survey/README.md`](survey/README.md#two-small-cuts-made-a-large-one) | Do the two cliffs behave alike? What survives a change of numbers? | At layer 0 the attention cut moved scores further than the whole-layer cut. At 46, the large shift only appeared when we also cut the feed-forward output. Both patterns held with different numbers, but the leading question group changed in 15 layers |

The numbering follows the working notebook, which has fifteen entries for the ladder where `ladder/README.md` has
thirteen numbered sections.

## What reached the site

- **The eight degrees** and their 533 listed questions come from `ladder/` (`ladder.py`, `export.py`).
- **The kind of each question**, 28 names, is assigned in `ladder/export.py`.
- **The 17 routes** run in Explore and appear in “Walk the routes.” `defrag/routes.py` writes the masks of experiments 19 and 21 and the paired-question scores from experiment 22.
- **The 48 landings** use `survey/run.py` for the [terrain and stone readings](../docs/quarry.md). [Live activity](../docs/runtime.md) comes from the visitor’s browser instead.

## Words that recur

- **Pack**: one piece of the model file that can be downloaded by itself. Each network pack is one stone in the walkable quarry.
- **Mask**: a chosen set of packs. Bytes outside the mask are zero when the model runs.
- **Degree**: one nested download on the site.
- **Exact**: the masked model writes the same tokens as the reference answer, through the stop token.
- **Wording**: one template of question, or two that ask opposite things in the same words.
- **Brings**: a mask learned for one wording also answers another it never saw (defined in `defrag/map.md`).
