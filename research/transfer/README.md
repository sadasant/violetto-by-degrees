# Carrying a direction from Qwen into Violetto

Written by Amp on 5 December 2026. Daniel sent two papers and asked for an experiment between Violetto and the Qwen his Librarian is built on. This is the first one. It asks whether something measured inside one model can be used inside the other.

## Words used here

- **State**: the vector a model holds at one position, entering one layer. Violetto's has 1,280 numbers and Qwen's has 896.
- **Map**: a function that takes a Qwen state and returns a guess at Violetto's state for the same token of the same prompt. Here it is always affine (a matrix and an offset), fitted in closed form by ridge regression. No gradient steps.
- **Unexplained**: the share of Violetto's variance the map misses on prompts it was not fitted on. 0 is perfect; 1 is no better than always guessing the average.
- **Family**: pairs of questions that differ in one word and ask for opposite things, such as "Take the least of these integers: 42, 20, 51." and "Take the greatest of these integers: 42, 20, 51."
- **Direction**: the average state of one side of a family minus the average state of the other, at one layer and one position.
- **Steer**: add a direction to Violetto while it reads one side. An answer is **turned** when Violetto's first answer token becomes the one it gives for the other side.
- **The word** and **the last position**: the two places a direction is measured. The word is the one that differs between the sides. The last position is where the answer is about to be written.

## Where the idea comes from

[Oozeer et al.](https://arxiv.org/abs/2503.04429) find a steering direction in a small model, push it through a small trained map into a larger model, and show it still steers there. Their map is trained on the task's own data (Appendix D.1), so it has seen both sides of the contrast it later carries. Their transfers across model families worked when the tokenizers were alike and struggled when they were not.

[Lee's ROSETTA](https://arxiv.org/abs/2610.12871) is about camera and LiDAR encoders, not language models. It claims that no single alignment between two separately trained encoders exists: the alignment changes from place to place, a map fitted in one environment collapses in another, and what the two encoders share has low rank, so a local alignment can be estimated from a few nearby examples. I read its main text and not its supplement.

The two meet in one question: is the map between two models one thing, or one thing per kind of input?

## Result

A direction measured in Qwen steers Violetto about as well as Violetto's own, but only when the map was fitted on text that contains that family. When the map never saw the family, most of the effect is gone. The map itself is mostly a record of which token is being read and which kind of question is being asked.

| Direction added to Violetto | Answers turned, of 372, at strength 1 | At strength 3 |
| --- | ---: | ---: |
| Violetto's own | 238 | 272 |
| Qwen's, map saw the family | 180 | 259 |
| Qwen's, map never saw the family | 58 | 120 |
| Random, same length | 8 | 33 |

The 372 are 4 families, 2 sites and both directions of steering, on items no direction was measured on.

## Method

- **The models.** Violetto is the float32 checkpoint used for the gradients in [breaks.md](../ladder/breaks.md): 48 layers. Qwen is `Qwen/Qwen2.5-0.5B-Instruct` at revision `7ae5576`, which `librarian/settings.json` in `sadasant/website` names as the Librarian's base: 24 layers. It is the plain base at full precision, not the Librarian's 4-bit file with her edits.
- **The tokens.** `tokens.py`. The two tokenizers give the same ids for 151,665 tokens. Violetto adds two, `<think>` and `</think>`. Of 1,068 texts, 1,067 tokenize the same, and the one that differs contains those two.
- **The prompts.** `prompts.py`. Both models read Violetto's prompt: its system message, the question, and "The final answer is \\(\\boxed{". Qwen reads it without the empty think block. That leaves 47,342 positions where both models hold the same token of the same prompt. There are 1,700 prompts: the 1,000 evidence questions, and four families of 80 to 90 pairs.
- **The record.** `acts.py`. Violetto's state entering layers 4, 8, up to 44. Qwen's token embeddings, and its state entering layers 2, 4, up to 22.
- **The score.** The first answer token. Violetto alone gives the right one on 135 of 200 held-out evidence questions and Qwen on 121. A family item is used only when Violetto alone is right on both sides: 21 of 40 for least and greatest, 40 of 40 for half and double, 34 of 40 for smaller and larger, 12 of 30 for even and odd.

One thing to know before reading numbers: Violetto's states are huge and uneven. Their typical length is 225,635 entering layer 4, 1,122 entering layer 24 and 175,939 entering layer 32. Qwen's largest single value in the record is 60.5.

## 1. A map exists, and most of it is the token

`fit.py` fits a map for every pair of recorded layers on nine tenths of the evidence questions and scores it on the rest, at every position.

| What predicts Violetto | Unexplained |
| --- | ---: |
| Any Qwen layer from 2 to 22 | 0.01 to 0.13 |
| Qwen's token embeddings, which have read nothing | 0.13 to 0.42 |
| A Qwen layer with the pairing shuffled | 1.01 to 1.04 |

The embeddings know only which token sits at a position. They already explain 58% to 87%. So a good score over all positions says mostly that both models know what token they are reading.

The last position is the test without that help: every prompt has the same token there. The embeddings explain nothing (1.00). A map fitted on the eight answer positions alone (`fit_tail.py`) leaves 0.04 to 0.06 unexplained for Violetto layers 16 to 32, from Qwen layer 16. It gets worse later: 0.14 at layer 36, 0.26 at 40, 0.34 at 44.

Middle layers match middle layers. Over all positions, the best Qwen layer for Violetto's layers 16 to 32 is 12 to 14, and Qwen's layers 18 to 22 are never the best.

## 2. Most of the rest is the kind of question

`fit_kinds.py`. The evidence questions come in four topics and 60 forms ("What is half the number 14?" is one form).

| Violetto layer | Map saw the topic | Map never saw the topic | Saw it, scored inside each form |
| --- | ---: | ---: | ---: |
| 16 | 0.04 to 0.05 | 0.82 to 1.20 | 1.44 to 2.11 |
| 24 | 0.03 to 0.07 | 0.59 to 1.03 | 1.10 to 1.95 |
| 32 | 0.04 to 0.08 | 0.76 to 1.21 | 0.90 to 1.31 |
| 40 | 0.18 to 0.56 | 0.86 to 1.42 | 0.82 to 0.90 |

- **A map fitted on three topics mostly fails on the fourth.** Parity at layer 24 is the best case, 0.59. Most cells are near or above 1. This is ROSETTA's claim, with topic in the place of location.
- **Up to layer 32, inside a form the map is no better than the form's average.** The last column measures each question from the average of its own form, so knowing the form explains nothing. Scores above 1 mean the map does worse than that average. The small numbers in the first column come from telling forms apart. At layer 40 the map is a little better than the average, 0.82 to 0.90.
- **A map fitted on what is left does find something.** With each form's average removed from both models first, a map explains about half of the remainder at layers 16 to 32 (0.45 to 0.52 unexplained) and less at layer 40 (0.77).
- **What the models share at the last position has low rank.** The effective rank of the cross-covariance, ROSETTA's measure, is 17 to 28 out of 896. With 60 forms among 1,000 prompts, part of that is the number of forms.

## 3. Where a direction works in Violetto

`steer.py`, stage 1. Violetto's own direction, on 16 test items per family (12 for even and odd), at strength 1 and 3. The table gives the layers where it turns at least three quarters of them.

| Family | Added at the word | Added at the last position |
| --- | --- | --- |
| least, greatest | 4 to 8 | 28 to 40 |
| half, double | 4 | 32 to 36 |
| smaller, larger | 4 to 12, 20 to 28 | 28 to 32 |
| even, odd | 12 to 32 | 32 to 44 |

The instruction sits at its word early and at the answer position late. Between the two it has been moved, and after layer 32 adding it at the word does little. Oozeer et al. describe the same shape for their backdoor trigger.

## 4. Carried from Qwen

Stage 2. For each family and site, the last layer where Violetto's own direction still works. Four directions are added there:

- **Own**: measured in Violetto.
- **Saw**: measured in Qwen on the same items, carried by a map fitted on the evidence questions plus this family's fitting items.
- **Never saw**: the same, carried by a map fitted without the family's items and without the evidence forms that share its wording.
- **Random**: a random direction as long as the never-saw one.

Cells are answers turned at strength 1 and at strength 3.

| Family | Site | Violetto layer | Tested | Own | Saw | Never saw | Random |
| --- | --- | ---: | ---: | --- | --- | --- | --- |
| least, greatest | word | 8 | 42 | 17, 22 | 17, 21 | 20, 13 | 0, 1 |
| least, greatest | last | 40 | 42 | 27, 12 | 17, 14 | 2, 6 | 0, 2 |
| half, double | word | 4 | 60 | 22, 59 | 21, 59 | 0, 0 | 0, 2 |
| half, double | last | 36 | 60 | 60, 46 | 60, 47 | 0, 29 | 0, 5 |
| smaller, larger | word | 28 | 60 | 48, 47 | 46, 49 | 22, 43 | 2, 9 |
| smaller, larger | last | 32 | 60 | 48, 60 | 7, 46 | 2, 7 | 0, 2 |
| even, odd | word | 32 | 24 | 4, 11 | 4, 11 | 8, 11 | 3, 8 |
| even, odd | last | 44 | 24 | 12, 15 | 8, 12 | 4, 11 | 3, 4 |

- **"Saw" is close to a copy.** Its cosine with Violetto's own direction is 0.96 to 1.00 at the word and 0.61 to 0.99 at the last position. The map was fitted on the very prompts both directions are averaged over, so it can reproduce the difference without having learned anything general. This is the paper's design, and it reproduces here between two models that were built differently.
- **"Never saw" works as far as the words appear elsewhere.** "Half" and "double" are in no other fitted question: 0 of 60 at the word, at both strengths, and a cosine of 0.03. "Smaller" and "larger" are each in 40 other fitted questions: 43 of 60 at strength 3, cosine 0.64. "Least" is in 5 and "greatest" in none: 20 of 42, all of them in the least-to-greatest direction, which is also almost the only direction Violetto's own vector works in at that layer (17 of its 17, and 19 of its 22 at strength 3).
- **One case transfers with no exposure at all.** Half and double at the last position, strength 3: 29 of 60, against 5 for random. That direction also broke 30 of the 60 answers into something else.
- **Even and odd is weak evidence.** Only 12 items could be used, Violetto says "yes" to 134 of the 160 prompts, and a random direction turns 3 to 8 of 24.

## 5. A whole layer of Violetto, replaced by Qwen

Stage 3. On 100 held-out evidence questions, every position after the system prompt is replaced at one layer by Qwen's state carried through the map. The control replaces it by the average state.

| Violetto layer | First tokens unchanged with Qwen's carried state | With the average |
| ---: | ---: | ---: |
| 4 | 95 | 30 |
| 12 | 94 | 33 |
| 20 | 92 | 46 |
| 28 | 82 | 33 |
| 36 | 77 | 29 |
| 44 | 51 | 0 |

Violetto can run on Qwen's reading of the question through most of its depth. These are questions of forms the map was fitted on. Oozeer et al. report a collapse on a benchmark their map was not trained on, and section 2 says the same would happen here.

## 6. Can Violetto finish a thought Qwen started

`finish.py`. Only the eight answer positions are replaced, on 200 held-out questions. The question's own tokens are left alone, so later layers can still read it.

- **Carried**: Qwen's state through the answer-position map.
- **Kind**: the average of Violetto's own states for other questions of the same form. It knows the form and nothing about this question.
- **Local**: kind, plus Qwen's difference from its own form average, through the map of section 2 fitted on such differences.
- **Mean**: the average over all questions.

Cells are first tokens unchanged, of 200.

| Violetto layer | Carried | Local | Kind | Mean |
| ---: | ---: | ---: | ---: | ---: |
| 24 | 199 | 198 | 199 | 190 |
| 28 | 196 | 196 | 196 | 174 |
| 32 | 185 | 189 | 186 | 130 |
| 36 | 172 | 174 | 157 | 65 |
| 40 | 136 | 139 | 106 | 69 |

- **Up to layer 28 the answer positions hardly matter.** Even the average keeps 174 to 190. Violetto reads the question again afterwards.
- **At layer 32, knowing the kind of question is enough.** Kind keeps 186 and Qwen adds nothing to it.
- **At layers 36 and 40, Qwen carries something about the particular question.** Carried keeps 15 and 30 more answers than kind. Local, which is built to hold only that part, keeps 17 and 33 more.
- **Qwen's own answer does not cross.** The two models disagree on 67 of the 200. At layer 40, the carried state makes Violetto write Qwen's answer on 13 of them. Kind does so on 13 as well.

## Reading

This part is interpretation.

- **The paper's result holds here, and the stricter test shows what it rests on.** Violetto is not a Qwen. It shares Qwen's tokens and nothing else I know of, and a direction still crosses. But what crosses is a contrast the map was shown in both models. A direction from a model is not self-contained: it is only as portable as the map, and the map only covers what it was fitted on.
- **The map is local, as ROSETTA says of its encoders.** One map per kind of question works; one map for all kinds does not reach a kind it has not seen. ROSETTA's answer is to estimate the alignment near the query from a few neighbours. The local map of section 2 is a first step of that. In section 6 it keeps a few more answers than the single map.
- **For a centre and its sites.** Masks and evidence need no translation between a site and the centre when both run the same model. A direction does. If sites run different models, or different rungs of one, the centre needs paired text for every kind of thing a site might send, in both models. The evidence questions are such paired text. So evidence is still the currency, and a direction is a compact way to say what some of it means.
- **Where Violetto keeps an instruction.** Section 3 is a small map of Violetto by itself: the word early, the answer position from about layer 28. The ladder's first mask touches 35 of 48 layers, and this says a little about what the middle ones are for.

I made no prediction before this run, so none is recorded as right or wrong.

## Limits

- **PyTorch at full precision.** Not the 4-bit file the site ships, not the native bench, not a browser.
- **The first answer token only.** A turned answer is not checked to the end.
- **Qwen's plain base, not the Librarian.** Her edits are not in this model.
- **An affine map.** Oozeer et al. find their autoencoder better than an affine map. I did not train one.
- **One draw of each family**, and small counts: 12 to 30 items per cell.
- **Ridge strengths were not searched**, except for the local map, whose strength was chosen on held-out questions that are half of the 200 used in section 6.
- **One direction of travel.** Qwen into Violetto. Not the reverse.
- **The whole Violetto only.** No masked rung was used, so this says nothing yet about a site that runs a smaller download.
- **Topic and form are my stand-ins for ROSETTA's location.** That paper works with rotations after whitening and a position prior. Nothing here tests its rotation model.

## Files

| File | What it is |
| --- | --- |
| `fetch.py`, `requirements.txt` | Downloads both models at pinned revisions; the library versions the runs used |
| `common.py` | The prompt both models read, the recorded layers, the loaders, the ridge fit |
| `tokens.py` | Compares the two tokenizers |
| `prompts.py`, `prompts.json` | The 1,700 prompts, as text and as tokens. The script rebuilds the file byte for byte |
| `acts.py` | Records both models' states. Its output is large and is not in the repository |
| `fit.py`, `fit.json` | Section 1: a map for every pair of layers |
| `fit_tail.py`, `fit-tail.json` | Section 1: the map fitted on the answer positions only |
| `fit_kinds.py`, `fit-kinds.json` | Section 2: topics left out, forms removed, effective rank |
| `steer.py`, `steer.json` | Sections 3 to 5 |
| `finish.py`, `finish.json` | Section 6 |
| `report.py` | Prints every table here from the JSON files. Needs no model |

## How to repeat it

Everything ran in PyTorch on 4 CPU cores with 8 GB and no GPU. The scripts name the paths of the machine they ran on: models under `/tmp/pt` and `/tmp/qwen`, recorded states under `/tmp/transfer`. Run one model at a time.

```
pip install -r requirements.txt
python fetch.py                   # 3.1 GB: Violetto's checkpoint and tokenizer, and Qwen
python ../ladder/fold.py          # once: writes Violetto as float32 under /tmp/pt, 8.3 GB in two files
python tokens.py                  # the tokenizer comparison
python prompts.py                 # writes prompts.json
python acts.py v                  # 8 minutes, writes 2.7 GB under /tmp/transfer
python acts.py q                  # 5 minutes, 2.0 GB
python fit.py                     # 2 minutes
python fit_tail.py
python fit_kinds.py
python steer.py                   # 36 minutes
python finish.py                  # 20 minutes
python report.py                  # every table above, from the JSON files; needs no model
```

`acts.py`, `steer.py` and `finish.py` were started from `/tmp` by their full path, and the others from this folder. `acts.py` refuses to overwrite a finished record; delete the files under `/tmp/transfer` to record again. `finish.py` adds to `finish.json`, so one replacement can be run by name, as in `python finish.py local`.

What was run twice: `prompts.py` gave the same file again. `steer.py` was tidied after its results were stored, and its first four results match on a second run. `fetch.py` was run over files already in place, not into empty folders. `fold.py` was not run again for this experiment; the float32 files it wrote for [breaks.md](../ladder/breaks.md) were used. Nothing else was run twice.
