# Which weights should Violetto use?

On a quantized copy of Violetto, two subnetworks answered **42 of 96** comparisons correctly. Choosing the best fixed set of weights for each subnetwork after seeing all the answers yielded **70**. A rule we specified before running the comparisons yielded **72**: if the first number has fewer digits, use the original subnetwork. Otherwise, add the first set of weights, including when both numbers have the same length.

We used 24 new pairs of numbers. We asked “Of 25 and 147, which is smaller?” and the reverse, for example, on each of two starting subnetworks. That makes 24 × 2 × 2 = 96 comparisons. These are repeated measurements on 24 pairs. The two extra correct answers over the best fixed choices are an observation on this set, not an estimate of a general advantage.

## Asking the same question both ways

| Weights for subnetwork A | 25 first | 147 first |
| --- | ---: | ---: |
| Original | 25 | 12 |
| Add set 1 | 14 | 25 |
| Add set 2 | 14 | 25 |
| Add set 3 | 147 | 25 |
| Count digits | 25 | 25 |

In this example the rule uses the original weights on the left and adds four attention blocks and 159 groups of feed-forward channels on the right. The extra attention blocks are in layers 6, 15, 27 and 30. Each column in Figure 4 of the essay runs from the attention block at the top through the 26 groups of 128 channels below it. All runs used the full vocabulary.

## How the choices compared

| Choice | A, out of 48 | B, out of 48 | Total, out of 96 |
| --- | ---: | ---: | ---: |
| Original | 13 | 29 | 42 |
| Add set 1 | 25 | 39 | 64 |
| Add set 2 | 31 | 25 | 56 |
| Add set 3 | 25 | 18 | 43 |
| Best fixed choice in hindsight | 31 | 39 | 70 |
| Highest predicted confidence, four derivatives | 23 | 30 | 53 |
| Highest predicted confidence, gates at 7/8 | 22 | 24 | 46 |
| Highest predicted confidence, two partial runs | 27 | 30 | 57 |
| Count digits | 33 | 39 | 72 |

Counting digits recovered 32 answers and lost two relative to the original subnetworks. Both orders were correct in 28 of the 48 pair/subnetwork combinations, up from 16. The rule chose the original weights 32 times and added set 1 the other 64 times. It only reads the question. We measured answers, not inference time or power consumption.

The three confidence estimates use the gap between the two highest next-token scores before generating any answer. We made those choices on the source model and tested them on the quantized model. Testing whether a **known** answer survives is a different task: we can check every token of that answer. Four derivative measurements predicted survival correctly in 135 of 147 such tests on the source model and 100 of 126 on the quantized copy. Each initially correct answer was tested with three additions. See the [protocol](protocol.md) for the primary ranking test and the separate selection experiment.

## Why we tried changing the order

In an earlier experiment, adding 176 components changed 28 to 18. Adding attention block 29 alone favored the first digit 2 over 1. Adding it last had the opposite effect. No single omission restored 28. Leaving out the first four components in our ranking restored 28 but spoiled another correct answer, 21, on the quantized copy.

On a separate set of 96 questions, the original source subnetwork answered 48 correctly. We identified all 22 losses and 26 retained answers using four derivative measurements. Extrapolating from two partial runs tied that result. After seeing the answers we noticed that the order of the numbers alone would have predicted 46 of 48 outcomes. That led us to specify the digit-count rule and try both orders on fresh pairs.

## Replay Figure 4

Run `python3 research/weight-selection/replay.py` from the repository root. It uses the Python standard library and the saved answers, without downloading Violetto. To regenerate the figure data, redirect its standard output to `selection.js`.

- [Questions and masks](panel.json): A and B are arithmetic masks 31000 and 31002. Sets 1, 2 and 3 are comparison and parity masks 32001, 32003 and 32005. Adding a set means taking the union, counting shared weights once.
- [Answers for A](q4-31000.json) and [answers for B](q4-31002.json): greedy token sequences from the Q4_K_M checkpoint in llama.cpp on the Ice Lake CPU backend. We require exact agreement through the stop token.
- [All choices and scores](routes.csv) and the [replay script](replay.py). The two downloadable archives in the essay’s references include the earlier gate experiment, source-model forecasts, model hashes, protocols and full replay instructions.
