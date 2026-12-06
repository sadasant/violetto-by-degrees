# The pack measurement on more wordings (Experiment 19, continued)

`README.md` tested one pair of wordings, chosen because it looked separate, with two seeds, and its masks for
smaller/larger were weak. This widens all three: twelve wordings in five ideas, five seeds for the first pair, and
smaller/larger learned with a firmer margin. 27 more masks, 32 in all.

**Result.** No pair of wordings was found to be stored twice, and the first record's reading holds with more behind
it. Four things are new:

- **A third of the sample tested nothing.** Four of the twelve wordings have one answer, and a mask for them learns
  to write it.
- **A mask brings the other wording of its idea in one direction only**, in two of three usable pairs on every seed.
- **Megabytes do tell ideas apart once there are enough pairs.** Masks for the two comparison wordings have as much
  in common as two searches for one wording, and clearly more than masks for unrelated wordings. `README.md` called
  that difference noise.
- **The many routes to one answer are not spare weight**, and a single pack cannot be given a subject (sections 6
  and 7).

**What followed.** [`map.md`](map.md) asks the one-way result of every kind of question in the pool, with twelve more
wordings. It holds, and it is rare: three wordings of twenty bring another.

## Words used here

- **Wording, mask, degree I**: as in `README.md`.
- **Idea**: a group of wordings that ask for the same thing. `wide.py` lists them.
- **Level**: what masks learned for other ideas answer of a wording. Anything a mask answers of another wording has
  to be read against it.
- **Constant wording**: a wording where one answer fits most of its questions in the pool.

The wordings that matter below:

| Name | Idea | Example | Questions in the pool |
|---|---|---|---|
| LG | comparison | Take the least of these integers: 5, 26, 16. | 37 |
| SL | comparison | Which value is smaller: 11 or 4? | 39 |
| SUB | subtraction | Subtract 4 from 11. | 20 |
| DIST | subtraction | Compute the distance between 25 and 23 on the number line. | 19 |
| ENTRIES | listing | How many entries are listed: nut, pin, key, map? | 18 |
| NUMBERS | listing | Count the numbers in this list: 43, 38, 44, 49, 55. | 14 |
| MEMBER | parity | Find the even member of this trio: 59, 54, 57. | 22 |
| HD | scaling | What is half the number 14? | 40 |

## 1. Four of the twelve wordings have one answer

| Wording | Example | Answers in the pool |
|---|---|---|
| YN, comparison | In the pair (4, 9), is the first number smaller than the second? | "yes" for 20 of 20 |
| SUM, parity | Is the sum of 10 and 14 even? | "yes" for 20 of 20 |
| IS, parity | Is the integer 45 odd? | "yes" for 20 of 28 |
| AWAY, subtraction | How many are left if you start with 9 and take away 9? | "0" for 19 of 19 |

- **The masks learn the answer, not the question.** Both masks for IS and one for SUM answer exactly the same 60
  "yes" questions and nothing else in the pool. The masks for AWAY answer 19 and 13 of their own targets and nothing
  else. A mask for YN, a comparison wording, answers every SUM question, a parity wording.
- **The evidence set is balanced; the pool is not.** `evidence/thousand-questions.csv` has as many "no" as "yes" for
  each yes-or-no form. The pool keeps what the whole model answers exactly, and for four of the five forms that is
  only "yes" questions. This suggests the whole model says "yes" to those forms whatever is asked. That was not
  checked directly here.
- **These four are left out of everything below.** Parity is left with one usable wording, so it has no pair.
- **It also bears on the ladder.** 79 of the pool's 532 questions can be answered by writing one token.

## 2. Smaller/larger, learned firmly, still does not bring least/greatest

The recipe asks a target to keep 0.6 of its margin in the whole model while the mask is learned. SL's targets have
small margins and lose them on the 4-bit file. At 0.9:

| Mask for SL | Margin kept while learning | Network MB | Its targets kept | LG, of 37 | SL, of 39 |
|---|---|---|---|---|---|
| Five seeds | 0.6 | 131 to 147 | 12, 13, 4, 12, 12 of 20 | 11, 10, 8, 13, 7 | 19, 18, 6, 19, 15 |
| Seed 0 | 0.9 | 166.0 | 20 of 20 | 12 | 37 |
| Seed 1 | 0.9 | 159.0 | 20 of 20 | 11 | 31 |

The firmer masks answer 37 and 31 of 39 of their own wording and 12 and 11 LG questions. Masks of other ideas answer
24% of LG, which is 9 questions. So the one-sidedness of `README.md` was not a weakness of the masks.

## 3. A mask brings the other wording of its idea in one direction only

Questions of the other wording a mask answers, one count per seed:

| Mask for | Asked | Answered, per seed | In percent | Level |
|---|---|---|---|---|
| LG | SL | 34, 35, 31, 35, 33 of 39 | 86 | 40 |
| SL | LG | 11, 10, 8, 13, 7 of 37 | 26 | 24 |
| DIST | SUB | 10, 10 of 20 | 50 | 4 |
| SUB | DIST | 1, 1 of 19 | 5 | 5 |
| ENTRIES | NUMBERS | 12, 2 of 14 | 50 | 2 |
| NUMBERS | ENTRIES | 2, 2 of 18 | 11 | 4 |

- **Comparison and subtraction are one-sided on every seed.** One direction is far above the level and the other is
  at it.
- **Listing depends on the seed**, and the masks for NUMBERS keep only 9 and 3 of their 14 targets. Nothing can be
  said about it.
- **Much of SL comes with any mask.** Masks for SUB, MEMBER, ENTRIES and HD each answer 46% to 50% of it.

## 4. By megabytes, the two comparison wordings are one job

Megabytes two masks have in common, as a share of what the smaller adds to degree I. Larger masks overlap more by
chance, so the last column takes chance out: 0 is chance and 100 is one mask inside the other.

| Pairs of masks | Pairs | In common | By chance | Above chance, of what is possible | Range of that |
|---|---|---|---|---|---|
| Two seeds of one wording | 26 | 61% | 26% | 48% | 28% to 59% |
| LG and SL | 25 | 65% | 31% | 49% | 40% to 60% |
| ENTRIES and NUMBERS | 4 | 62% | 30% | 46% | 43% to 52% |
| SUB and DIST | 4 | 54% | 30% | 35% | 31% to 43% |
| Wordings of different ideas | 172 | 51% | 29% | 31% | 16% to 49% |

- **LG and SL share what two searches for one wording share** (49% against 48%), and more than unrelated wordings
  do (31%). With ten pairs `README.md` could not see that difference.
- **SUB and DIST do not.** They share little more than unrelated wordings, although a mask for DIST answers half of
  SUB. What a mask answers and which megabytes it holds are different measurements.

## 5. One job has a small common part and a large interchangeable one

| Five seeds of | Each adds to degree I | In all five | In at least one |
|---|---|---|---|
| LG | 125 to 135 MB | 52 MB | 230 MB |
| SL | 71 to 86 MB | 17 MB | 178 MB |

Every LG mask holds its 20 targets or 19 of them, and answers 31 to 35 SL questions. They agree on 52 MB and draw
the other 75 or so from a set of about 180 MB.

## 6. The interchangeable part is not spare

If the packs that five searches disagree on were spare, the part they agree on would be enough. `consensus.py`
builds the mask of the packs that at least k of the five searches chose, on top of degree I, and asks it the
comparison questions on the 4-bit file. No prediction was written before this step.

| Packs chosen by | LG: adds, MB | Targets kept, of 20 | LG, of 37 | SL, of 39 | SL: adds, MB | Targets kept, of 20 | SL, of 39 |
|---|---|---|---|---|---|---|---|
| all 5 searches | 52 | 0 | 2 | 1 | 15 | 0 | 0 |
| at least 4 | 82 | 0 | 0 | 0 | 32 | 0 | 0 |
| at least 3 | 124 | 19 | 32 | 31 | 59 | 14 | 20 |
| at least 2 | 163 | 20 | 33 | 35 | 105 | 18 | 27 |
| at least 1 | 230 | 20 | 37 | 39 | 178 | 20 | 35 |
| one search alone, range of five | 125 to 135 | 19 to 20 | 29 to 35 | 31 to 35 | 71 to 86 | 4 to 13 | 6 to 19 |

- **The agreed part alone answers nothing**, and neither does what four of five agree on. The packs outside it are
  alternatives of which some are needed, not spares.
- **A majority vote is a small pruning.** For SL the packs three of five chose are 59 MB, less than any single
  search's 71 to 86 MB, and keep 14 targets where a single search keeps 13 at most. For LG the gain is 1 to 11 MB.
- **Everything any search chose answers more than was asked for.** The 230 MB mask answers every comparison question
  in the pool and 32 of 40 half/double questions, which no search targeted.

A removal search starting from one mask would say how small a mask for this job can get. That was not run.

## 7. A pack cannot be given a subject

Could each pack carry a label, so that a subject lights up its own stones? `labels.py` calls a pack particular to a
wording when every seed of that wording chose it and at most a fifth of the masks for other wordings did. It then
removes those packs from the whole model and asks the eight usable wordings on the 4-bit file. As a control it
removes as many other packs from outside degree I, drawn at random, twice. No prediction was written before it.

Questions still answered:

| Removed from the whole model | Packs | MB | LG, of 37 | SL, of 39 | SUB, of 20 | DIST, of 19 | MEMBER, of 22 | ENTRIES, of 18 | NUMBERS, of 14 | HD, of 40 |
|---|---|---|---|---|---|---|---|---|---|---|
| Nothing | 0 | 0 | 37 | 39 | 20 | 19 | 22 | 18 | 14 | 40 |
| Particular to LG (five seeds) | 20 | 5.6 | **34** | 39 | 20 | 19 | 22 | 17 | 13 | 40 |
| As many others, two draws | 20 | 7.7, 9.6 | 36, 37 | 39, 39 | 20, 20 | 19, 17 | 22, 20 | 18, 16 | 13, 9 | 40, 40 |
| Particular to HD (two seeds) | 42 | 13.7 | 34 | 38 | 20 | 15 | 16 | 17 | 9 | **37** |
| As many others, two draws | 42 | 16.0, 11.9 | 36, 35 | 36, 37 | 20, 20 | 18, 19 | 22, 22 | 8, 17 | 0, 8 | 40, 40 |
| Particular to SUB (two seeds) | 46 | 15.0 | 34 | 39 | **20** | 13 | 21 | 16 | 4 | 40 |
| As many others, two draws | 46 | 13.2, 15.2 | 34, 34 | 39, 33 | 20, 20 | 18, 19 | 16, 16 | 18, 16 | 2, 7 | 40, 40 |

- **Few packs are particular to a wording.** With five seeds, 20 packs (5.6 MB) for LG and none for SL. With two
  seeds the count is 19 to 66 packs per wording, and two seeds overstate it.
- **The whole model does not need them.** Without the packs particular to it, LG keeps 34 of 37, HD 37 of 40 and
  SUB all 20. Random packs do about as much or as little.
- **Where removal does damage, it is not by subject.** NUMBERS falls to between 0 and 9 of 14 under most removals
  of 42 or more packs, whatever they were chosen for.

So a pack can be labelled "often chosen for this wording" and nothing stronger. What can be labelled is a set of
packs: a mask that is enough for a wording, of which there are several.

## Predictions, and how they did

Written in this file on 6 December 2026, before any mask of this run was learned.

| Prediction | Result |
|---|---|
| 1. SL at 0.9 keeps at least 17 of 20 targets, is 160 to 185 MB, and answers at least 15 LG questions, still fewer than LG's masks answer of SL | Targets right (20 and 20). Size right for one seed; the other is 159 MB. LG wrong: 12 and 11. The last part right |
| 2. A mask answers more of its own idea's other wording than of other ideas, in every pairing for subtraction and listing | Wrong as stated. Only one direction of each pair is above the level |
| 3. A mask for "is the sum even" answers more of "is the integer even" than the reverse; likewise "find the even member" | Could not be tested. Two of the three parity wordings are constant |
| 4. Masks of other ideas answer 30% to 50% of the yes-or-no wordings | Wrong, and already wrong when written: the five existing masks answered none, and I had not counted. Only masks learned for a yes-or-no wording answer them, and then nearly all |
| 5. Megabytes in common do not separate ideas: same-idea pairs within ten points of two seeds, and no more than fifteen above different ideas | The numbers are inside those bounds (63%, 61%, 51%), but the conclusion was wrong. Twelve points over 172 pairs is a separation |
| 6. Five seeds: LG masks share 60% to 75%, SL masks 45% to 65%, and every LG seed answers at least 30 of 39 SL | Right for LG (62% to 72%) and for SL's answers (31 to 35). One SL pair shares 41% |

## Reading

This part is interpretation.

- **Still nothing stored twice.** Three usable pairs is a small sample, but in none of them does a wording need
  megabytes of its own that the other wording of its idea lacks. For comparison the megabytes now agree with the
  answers: SL's masks are mostly a part of what LG's masks hold.
- **One wording contains the other.** Least of three needs everything smaller of two needs and more. Distance
  between two numbers needs a subtraction and something else. A mask for the larger task brings the smaller one. A
  ladder that picked the larger task as its target would get the smaller for nothing. That was not tried.
- **The slack is redundancy, now with a size.** Five searches for one job agree on 52 of about 130 MB. If that is
  typical, most of what a degree downloads for a question could be exchanged for something else.
- **Constant answers are a hazard for every count here and on the ladder.** A wording has to have more than one
  answer in the pool before a mask's score on it means anything.
- **For the next targets.** Nothing here gives B megabytes to remove. It gives C and D something to aim at: the
  order of tasks, largest first.

## Limits

- **Three usable pairs of wordings**, and one of them cannot be read. Eight usable wordings in all.
- **Two seeds for the new wordings.** Five for LG and SL.
- **Small counts**: 14 to 20 questions for the new wordings, and a wording with fewer than 20 has all of them as
  targets.
- **The level is itself large for SL and LG** (40% and 24%), so only large effects show.
- **A pack is coarse**, as before.
- **Masks are learned in full-precision PyTorch and scored on the 4-bit file.** Two masks keep fewer than half
  their targets there (one seed of SL at 4 of 20, one of NUMBERS at 3 of 14).
- **Whether the whole model says "yes" to every yes-or-no question was inferred from the pool**, not tested.

## Reproduce

Run from `/tmp` after the setup of `../ladder`. Each stage stores every mask in `wide.json` as it finishes and
continues from there. On 4 threads the stages took 3 hours 4 minutes, 2 hours 45 minutes and 1 hour 39 minutes.

```
python research/defrag/wide.py a          # smaller/larger at a firmer margin, then nine new wordings
python research/defrag/wide.py b          # second seeds
python research/defrag/wide.py c          # three more seeds of least/greatest and smaller/larger
python research/defrag/wide_report.py     # every table but section 6, no model
python research/defrag/consensus.py       # section 6, 8 minutes, the native bench only; writes consensus.json
python research/defrag/labels.py          # section 7, 16 minutes, the native bench only; writes labels.json
```
