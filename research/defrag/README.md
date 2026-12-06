# Is one idea stored twice? (Experiment 19)

Violetto answers "Take the least of these integers" and "Which value is smaller" correctly. Both ask for the
smaller thing. This directory asks whether the model holds that idea once or once per wording, and, if twice,
whether the copies cost megabytes that a download could save.

**Answer for this pair: no megabytes stored twice were found.** A mask learned for least/greatest answers
smaller/larger better than the masks learned for smaller/larger do. The megabytes the two wordings have in common
are within what two searches for one wording have in common. Inside the model the two wordings share a direction
that turns answers from the first layer where either can be steered at all.

**A wider run is in [`wide.md`](wide.md)**: twelve wordings, 32 masks, five seeds for this pair. It confirms the
answer and corrects section 4 below. With enough pairs, the megabytes two masks have in common do tell the two
comparison wordings from unrelated ones.

**The map of the whole pool is in [`map.md`](map.md)** (Experiment 21): a mask for every remaining kind of question,
and which kind brings which. Arrows are rare and one-way.

The plan has four targets, in order. Each one decides whether the next is worth its cost.

| Target | What it does | Cost | Status |
|---|---|---|---|
| A. Measure | Where the two wordings join, and which packs each one needs | About 12 hours, no training | Done: this record and `wide.md` |
| B. Edit without training | Low-rank copies of packs; joining two wordings by hand | A day or two | Not started |
| C. Retrain toward the ladder | A second model trained so each degree answers as the whole does | Days, a GPU | Not started |
| D. Train from scratch with that pressure | A small model brought up to arrive in order | Unsized | Not started |

A and B look for what is already in Violetto. C and D make a different model.

## Words used here

- **Wording**: a pair of question forms that differ in one word and ask for opposite things. LG is least/greatest
  of three numbers, SL is smaller/larger of two, HD is half/double of one. Even/odd is used only in step 1.
- **Direction**: the mean state on one side of a wording minus the mean state on the other, at one layer.
- **Turned**: the first answer token became the one Violetto gives for the other side of the same item.
- **Pack, mask, degree I**: as in `../ladder`. Degree I is the 60 MB every mask here contains.

## 1. The two wordings point the same way late in the model

`shared.py` reads the states recorded by `../transfer/acts.py` and needs no model. It prints the cosine between
the directions of two wordings at the last position.

| Pair | Layers 4 to 28 | Layer 32 | Layers 36 to 44 |
|---|---|---|---|
| LG and SL | -0.15 to 0.40 | 0.68 | 0.59, 0.55, 0.48 |
| LG or SL with HD | 0.27 or less | 0.24 or less | 0.11 or less |
| Any wording with even/odd | -0.08 to 0.07 | 0.01 to 0.07 | -0.08 to 0.10 |
| One wording, measured on other items | 1.00 | 1.00 | 0.89 to 1.00 |

Qwen2.5-0.5B joins the same pair at 0.56 to 0.78 in layers 16 to 22 of 24, the same two thirds of the way through.

## 2. They share a direction from the first layer where either can be steered

`shared_steer.py` adds one wording's direction to another wording's questions in the whole model, at the last
position, rescaled to the length of the target's own direction. Answers turned of 40, at strength 1 and 3:

| Layer | LG questions: own | SL's | HD's | random | SL questions: own | LG's | HD's | random |
|---|---|---|---|---|---|---|---|---|
| 4 to 20 | 0, 0 | 0, 0 | 0, 0 | 0, 0 | 0, 3 at most | 0, 0 | 0, 2 at most | 0, 0 |
| 24 | 0, 7 | 0, 3 | 0, 2 | 0, 1 | 0, 4 | 0, 0 | 0, 0 | 0, 0 |
| 28 | 7, 28 | 3, 28 | 0, 13 | 0, 1 | 3, 33 | 2, 20 | 0, 0 | 0, 1 |
| 32 | 29, 37 | 12, 35 | 7, 17 | 1, 4 | 34, 40 | 30, 36 | 7, 10 | 1, 5 |
| 36 | 26, 24 | 4, 16 | 4, 5 | 0, 5 | 0, 14 | 5, 14 | 1, 8 | 0, 4 |
| 40 | 27, 12 | 8, 9 | 5, 6 | 0, 4 | 0, 4 | 4, 6 | 0, 7 | 0, 1 |
| 44 | 14, 20 | 4, 15 | 2, 8 | 0, 3 | 0, 4 | 2, 7 | 0, 3 | 0, 1 |

- Before layer 24 a wording's own direction turns nothing at the last position. The low cosines of step 1 in those
  layers therefore do not show separate storage. The answer is not at that position yet.
- At layer 28, the first layer that can be steered, the other wording's direction already turns 28 and 20 of 40
  at strength 3, against 13 and 0 for HD's. The cosine there is only 0.16.
- From layer 36 on, SL's own direction turns little, so those layers cannot be read for SL.

At layers 32 and 36 the same test was run with every wording as source and LG, SL and HD as target. HD questions
turn only with HD's own direction (20 and 40 of 40 at layer 32; 0 or 1 with any other).

## 3. A mask for one wording answers the other

`packs.py` learns a mask for 20 questions of one wording on top of degree I, by the ladder's recipe, and asks
each mask the ladder's whole pool on the 4-bit file. LG and SL are learned twice, with two seeds.

| Mask | Network MB | Its own 20 targets | LG, of 37 | SL, of 39 | HD, of 40 | Whole pool, of 532 |
|---|---|---|---|---|---|---|
| Degree I, which every mask contains | 60.3 | | 0 | 0 | 0 | 1 |
| LG, seed 0 | 187.0 | 20 | 29 | 34 | 1 | 129 |
| LG, seed 1 | 195.1 | 19 | 34 | 35 | 14 | 152 |
| SL, seed 0 | 134.6 | 12 | 11 | 19 | 0 | 86 |
| SL, seed 1 | 143.8 | 13 | 10 | 18 | 0 | 83 |
| HD, seed 0 | 177.3 | 20 | 15 | 19 | 38 | 145 |

- **LG's masks answer SL better than SL's own masks do**: 34 and 35 against 19 and 18.
- **Some of that comes with any mask of this size.** The HD mask, learned for neither comparison, answers 19 SL
  questions and 15 LG questions. What is particular to an LG mask is the step from 19 to 34 or 35.
- **Nothing shows in the other direction.** SL's masks answer 11 and 10 LG questions, fewer than the HD mask.
- **SL's masks are weak.** They are 34 to 61 MB smaller than the others, and on the 4-bit file they keep only 12 and 13 of their
  own 20 targets. SL's targets have the smallest margins in the whole model (1.27 to 2.00; LG's are 2.00 to 4.08).
  The counts for SL's masks are a lower bound on what a mask for SL can do.

## 4. The megabytes in common are within the noise of the search

Megabytes two masks have in common, as a share of what the smaller one adds to degree I:

| Pair | Whole | Below layer 32 | From layer 32 | By chance |
|---|---|---|---|---|
| LG, two seeds | 69% | 74% | 67% | 32% |
| SL, two seeds | 55% | 57% | 48% | 20% |
| LG and SL, four pairings | 62% to 64% | 62% to 68% | 46% to 63% | 31% to 32% |
| LG and HD | 51% | 56% | 49% | 31% |
| SL and HD | 53% | 55% | 45% | 28% |

Two searches for one wording share 55% and 69%. LG and SL share 62% to 64%, inside that range, and an unrelated
wording shares 51% to 53%, just under it. Seven of the eight pairs share more below layer 32 than from layer 32
on; the eighth differs by one point.

**Corrected in `wide.md`.** Ten pairs were too few. With 25 pairs of LG and SL masks and 172 pairs from different
ideas, and chance taken out, LG and SL share what two searches for one wording share (49% against 48% of what is
possible above chance) and unrelated wordings share 31%. The heading above should read: by megabytes, the two
comparison wordings are one job.

Pack attribution in the whole model does not separate the wordings either. The correlation across packs is 0.82
for LG and SL, 0.84 for LG and HD, and 0.75 for SL and HD. Two halves of one wording's questions give 0.97 to 0.99.

## 5. Masks can be spliced at layer 32, and LG's lower packs serve SL

A hybrid takes one mask's packs below layer 32 and another's from there on. Answers on the three wordings:

| Below layer 32 | From layer 32 | Network MB | LG | SL | HD |
|---|---|---|---|---|---|
| LG | LG, seed 1 | 181.4 | 28 | 35 | 2 |
| LG, seed 1 | LG | 200.7 | 33 | 37 | 4 |
| SL | SL, seed 1 | 135.8 | 10 | 18 | 2 |
| SL, seed 1 | SL | 142.6 | 14 | 18 | 0 |
| SL | LG | 155.7 | 12 | 19 | 0 |
| LG | SL | 165.9 | 20 | 25 | 0 |
| SL | HD | 161.1 | 3 | 13 | 0 |
| HD | SL | 150.8 | 10 | 19 | 0 |
| LG | HD | 192.5 | 23 | 26 | 20 |
| HD | LG | 171.9 | 13 | 22 | 8 |

- **Two seeds of one wording splice cleanly.** The hybrids answer what their parents answer (LG: 28 and 33 against
  29 and 34), although the two masks share only 55% to 69% of their megabytes.
- **LG's lower packs are not particular to LG.** With SL's packs from layer 32 on, LG's lower packs answer 25 SL
  questions; SL's own lower packs answer 19. If the wordings were stored apart below layer 32, LG's lower packs
  would not help SL.
- **What LG's mask has and SL's lacks is mostly below layer 32.** SL's lower packs with LG's upper packs answer 12
  LG questions, as SL's whole mask does (11).
- **Half/double leans on its own upper packs.** LG's lower packs with HD's upper packs answer 20 HD questions. HD's
  lower packs with another wording's upper packs answer 0 and 8.

## Predictions, and how they did

Written in this file on 5 December 2026, before each step ran.

| Prediction | Result |
|---|---|
| Before layer 32 the other wording's direction turns few answers, no more than HD's | Wrong at layer 28: 28 against 13, and 20 against 0 |
| A wording's own direction turns few answers at the last position in early layers | Right: nothing before layer 24 |
| LG's mask answers a larger share of SL's questions than of HD's | Right: 34 of 39 and 35 of 39, against 1 of 40 and 14 of 40 |
| LG and SL share fewer megabytes below layer 32 than above, and two seeds show the same gap | Wrong way round: seven of eight pairs share more below. The masks do not show separate storage, as expected |
| Most hybrids lose most answers, including those of two seeds, so the test says nothing | Wrong: hybrids of two seeds keep their answers |

I did not predict that a mask for an unrelated wording would answer half of SL.

## Reading

This part is interpretation.

- **For this pair there is nothing to defragment at the size of a pack.** The model does not appear to pay twice
  for "which is smaller". The first report said the two wordings stay apart for 28 layers; that was a reading of
  low cosines at a position where the answer had not arrived.
- **The relation is one-sided.** Least of three contains smaller of two, and a mask for the first serves the
  second, not the reverse. For the ladder this suggests choosing the harder wording as a target and getting the
  easier one with it. That was not tested as a ladder.
- **The slack that did show is a different kind.** Two searches for one job find masks that differ in a third to
  a half of their megabytes, and either half of one works with the other half of the other. Violetto has many
  sufficient sets of packs for one answer. Whether that is waste or what lets a 4-bit, masked model work at all
  is not settled here.
- **For the next targets.** B's "join two wordings by hand" has no megabytes to aim at. B's low-rank copies do not
  depend on this result. C would aim at the order abilities arrive in, not at duplicate storage.

## Limits

- **One pair of wordings**, chosen because it was the pair that looked separate. Nothing here says how much of
  Violetto is stored twice.
- **A pack is coarse**: a whole attention layer, or 128 feed-forward channels. Two copies inside one pack cannot
  be seen this way.
- **Steps 1 and 2 are the first answer token in full-precision PyTorch.** Steps 3 to 5 are exact answers on the
  4-bit file, with masks learned in PyTorch.
- **One seed for HD, two for LG and SL.** Counts of 37 to 40 questions per wording.
- **A direction is a difference of means over 50 items.** It can miss anything that is not linear.
- **SL's masks do not hold their own targets**, so every comparison with them is weaker than it looks.

## Reproduce

Everything runs from `/tmp` after the setup of `../ladder` and `../transfer` (the PyTorch checkpoint, the native
bench, and `acts.py v` and `acts.py q`). Each script continues from what it has stored.

```
python research/defrag/shared.py            # no model; writes shared.json
python research/defrag/shared_steer.py      # about 45 minutes on 4 threads; writes shared-steer.json
python research/defrag/packs.py             # 3 hours; writes packs.json
python research/defrag/shared_report.py     # the tables of steps 1 and 2, no model
python research/defrag/packs_report.py      # the tables of steps 3 to 5, no model
```
