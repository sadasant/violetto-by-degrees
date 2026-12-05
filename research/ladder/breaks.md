# Where a join goes wrong

Written by Amp on 5 December 2026. This follows the [two sites](sites.md): the join of two sites' masks answers more than the sites did and breaks 29 answers a site already had. That record could say that they broke and not why. This one holds parts of the join at zero, one at a time, and watches which broken answers come back.

It uses the words of the [ladder](README.md): pack, mask, exact, margin, pool. A **site answer** is a question a site's own mask answers exactly.

## Where the idea comes from

Daniel's [ReLU-Trace](https://github.com/sadasant/ReLU-Trace) debugs small hand-built networks with one move. It holds one gate at zero on one tick, runs again, and reports the first difference from the original run. A machine that goes wrong does so at one gate, on one tick.

ReLU-Trace cannot load Violetto. The move can still be made on it, at a coarser grain:

| ReLU-Trace | Here |
| --- | --- |
| A tick | One token of the answer |
| A gate | A pack: one attention layer, or one group of 128 feed-forward channels in one layer |
| Hold a gate at zero | Write zeros over that pack in the model file |
| The reference run | The site's own mask, which answers the question |
| The run with the fault | The join, which does not |
| First difference | The first answer token the join gets wrong, and the pack whose removal puts it right |

## Result

A break is one wrong token. For 22 of the 31 breaks, removing a single pack of the other site from the join puts the answer right, and most often that pack is an attention layer. One backward pass points at that pack. Removing the blamed layers for good does not give a better join: each one holds up other answers.

| What was held at zero in the join | Broken answers that come back, of 31 | Kept answers that break, of 31 |
| --- | ---: | ---: |
| The other site's packs in one layer | 23 | 5 |
| One pack of the other site | 22 | 5 |
| Either | 24 | |

The join breaks 29 distinct questions. Two of them were answered by both sites, so there are 31 cases: 18 where the reference is site A's mask and 13 where it is site B's. The **kept answers** are a control: for each broken answer, the answer the join kept whose margin on the site's mask is nearest to it.

## Method

- **The reference and the fault.** The site's mask and the join, both written into the real 4-bit file and asked on the native bench. The join is the site's mask plus the packs only the other site chose: 171 for site A (7 attention layers, 164 channel groups) and 218 for site B (8 and 210).
- **The tick.** Each answer is scored token by token with the reference answer fed in, so a later token can be judged after an earlier one went wrong.
- **Four ways to hold packs at zero.**
  - *A path.* The site's mask plus the other site's packs below layer k, for k from 1 to 47. This walks from the site to the join.
  - *One layer out.* The join without the other site's packs in one layer.
  - *One layer in.* The site's mask with the other site's packs in one layer only.
  - *One pack out.* The join without one pack of the other site: 389 masks.
- **Controls.** Every mask was also asked the kept answers, except on the path.
- **One backward pass.** On the float32 checkpoint, the gradient of the failing token's margin with respect to every gate, with the join's gates open. A gate that goes from 1 to 0 should change the margin by about minus its gradient.

Scripts: [`breaks.py`](breaks.py) asks, [`breaks_grad.py`](breaks_grad.py) takes the gradients, [`breaks_repair.py`](breaks_repair.py) tries the repairs. [`breaks_report.py`](breaks_report.py) prints every number here from [`breaks.json`](breaks.json), [`breaks-grad.json`](breaks-grad.json) and [`breaks-repair.json`](breaks-repair.json), with no model; `-v` lists every answer. Log: [`logs/breaks-log.jsonl`](logs/breaks-log.jsonl).

## What happened

### 1. A break is one wrong token

In all 31 cases the join gets exactly one answer token wrong. It is the first token in 20 cases, the second in 10 and the third in 1. With that token corrected, every later token is right, through the closing brace and the stop token.

The join does not fall apart on these questions. It writes a well-formed answer with a wrong number in it:

| Question | Reference | The join writes |
| --- | --- | --- |
| Take the least of these integers: 11, 28, 13. | 11 | 13 |
| Find the even member of this trio: 5, 2, 7. | 2 | 7 |
| Calculate 15 multiplied by 8. | 120 | 128 |
| Find the whole-number quotient 54 ÷ 6. | 9 | 8 |
| How many are left if you start with 24 and take away 24? | 0 | 24 |

In 9 of the 29 questions the wrong number is one that appears in the question.

### 2. There is no single layer where the runs part

On the path from a site's mask to the join, an answer does not go wrong once and stay wrong. It changes between right and wrong a median of 3 times for site A's answers and 5 for site B's, and up to 13 times. Only 10 of the 31 change exactly once.

Each row below is one of site A's answers. The first column is site A's mask, each further column adds one more layer of site B's packs from the bottom, and the last is the join. `#` is right, `.` is wrong.

```text
d-0115  ####......############..#.####...................
d-0558  ##################..#....................#.......
d-0598  ####.....#..............###.########.............
d-0825  #############################....................
d-0856  ############################..#######............
t-060   ##################.....#.###############.#.......
```

So "the first layer where it goes wrong" is not a cause. Packs added later can put right what an earlier pack broke. This is the ladder's finding that more weights can make it worse, seen one layer at a time.

### 3. One layer added alone does more harm than the whole join

Adding the other site's packs in a single layer to a site's mask breaks 21 of the 31 answers the join breaks. It also breaks 16 of the 31 answers the join keeps.

A single added layer is a worse neighbour than the whole other site. The rest of the join repairs much of what one layer disturbs, so this test does not tell broken answers from kept ones.

### 4. One pack removed from the join puts most answers right

This is the test that separates them. Removing one pack of the other site restores 22 of the 31 broken answers and breaks 5 of the 31 kept ones.

**Attention layers do most of it.**

| Packs of site B in the join | How many | Site A's broken answers each restores, of 18 | Size of one |
| --- | ---: | --- | ---: |
| Attention layers 9, 15, 17 | 3 | 8, 6, 6 | 2.2 MB |
| Attention layers 29, 36 | 2 | 4, 4 | 2.2 MB |
| Attention layers 21, 23 | 2 | 2, 0 | 2.2 MB |
| Channel groups | 164 | 0.9 on average, 4 at most; 59 restore none | 0.28 MB |

Site A's packs do the same to site B's answers, less sharply. Its attention layer 14 restores 4 of 13, its other seven attention layers 2 or fewer, and its 210 channel groups 0.5 on average.

**Different kinds of question are broken by different layers.** The answers that attention layers 9, 15 and 17 restore are arithmetic, 16 of 20. Three answers of another shape, "take the least of these" and "find the odd member of this trio", come back only when attention layer 29 is removed, and by no other pack.

**Some breaks are near-misses.** Eight cases were wrong on the join by less than 0.16. Each is restored by 6 to 87 different single removals, half of them by 16 or more. Nearly any change tips them back. The ladder calls margins under 0.3 noise, and these are that.

**Some breaks have no single cause.** In 9 cases no one pack restores the answer. They are the deep ones: their median margin on the join is −1.29, against −0.38 for the 22 that a single removal restores. Seven of them are not restored by removing a whole layer either.

### 5. One backward pass finds the pack

The exhaustive test asked 389 masks and took most of two hours. The gradient takes about two seconds per answer.

| For the 22 breaks a single removal can restore | Cases |
| --- | ---: |
| The gradient's first choice restores the answer on the real file | 16 |
| One of its first five choices does | 20 |

Over all packs the gradient is rough: its ranking agrees with the measured change with a rank correlation of 0.63 at the median, and it has the direction right for 70% of packs. It is good at the top of the list, which is the part a repair needs.

The ladder's record says the gradient fails for pruning, because removing many packs moves the mask far from where the gradient was taken. Here one pack is removed from a fixed mask, which is the small step a gradient describes.

**A caution.** The float32 checkpoint gets the failing token wrong on the join in only 21 of the 31 cases. In the other 10 it answers correctly where the 4-bit file does not, and for three "how many are left" questions it is right by more than 2 logits. Part of those breaks is in the rounding of the 4-bit file or of the runtime. The gradient still pointed at a pack that restores them.

### 6. Knowing the cause does not give a repair

If a layer breaks answers, the join might be better without it. Each row below removes attention layers from the join for good and asks all 532 pool questions. A layer is **blamed** when removing it alone restored at least 3 of a site's broken answers: layers 9, 15, 17, 29 and 36 of site B, and layer 14 of site A.

| Removed from the join | Network | Answers, of 532 | Site answers broken, of 311 | Traced answers restored, of 29 | Join answers lost | New answers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Nothing: the join | 261.5 MB | 337 | 29 | | | |
| Layer 9 | 259.4 MB | 342 | 24 | 9 | 11 | 16 |
| Layer 15 | 259.4 MB | 340 | 24 | 6 | 8 | 11 |
| Layer 14 | 259.3 MB | 339 | 26 | 8 | 14 | 16 |
| Layer 36 | 259.4 MB | 333 | 35 | 5 | 18 | 14 |
| Layer 17 | 259.3 MB | 328 | 31 | 7 | 19 | 10 |
| Layer 29 | 259.3 MB | 327 | 34 | 7 | 28 | 18 |
| The five blamed layers of site B | 250.5 MB | 327 | 30 | 14 | 33 | 23 |
| All six blamed layers | 248.2 MB | 296 | 49 | 10 | 59 | 18 |
| Control: site B's two layers that are not blamed | 257.1 MB | 326 | 36 | 3 | 20 | 9 |
| Control: site A's seven layers that are not blamed | 246.0 MB | 274 | 73 | 7 | 79 | 16 |

- **Every removal is a trade.** Taking out layer 9 restores 9 of the traced answers and loses 11 answers the join had. The layer that breaks some answers is holding up others.
- **The best row is not an improvement I would claim.** 342 against 337 is 5 answers. In the two-sites record, learning one mask a second time moved its count by 16.
- **Removals do not add up.** Five layers that each restore 5 to 9 traced answers restore 14 together and lose 33. All six leave 296.
- **Blame carries some information.** The five blamed layers of site B cost 33 join answers and restore 14. Its two other layers cost 20 and restore 3. Two layers are a thin control.

**The bench.** The join was measured again at the start, 337 as before. The join without layer 14 was measured twice and gave the same 339.

## Reading

This part is interpretation.

- **The break has the shape ReLU-Trace describes, at a coarser grain.** One tick goes wrong, and for most breaks one gate held at zero puts it right. The grain is far coarser: a gate here is a whole attention layer of 2.2 MB, and I cannot say which of its heads or weights matters.
- **A merge fails where one site's attention reads what the other site's weights wrote.** That is a guess from the shape of the result. Attention layers are 15 of the 389 packs one site adds to the other and they account for most restored answers. An attention layer moves information between positions, and the wrong answers are often a number from the wrong position in the question. I did not look inside a layer to check.
- **A cause is not a fix.** The pack whose removal restores an answer is not a faulty part. It is a working part that this answer and others lean on in opposite ways. This is the two-sites finding about the shared core again: a mask is tuned as a whole, and no pack is good or bad by itself. A finer grain, single heads inside an attention layer, or a change to weights instead of a removal, might separate the harm from the use. Neither was tried.
- **For a centre, this makes the judge cheaper, not optional.** The centre still has to ask every question to learn which answers a merge broke. Once it knows, one backward pass per broken answer names a suspect pack. That is a diagnosis a centre could send back to a site: this answer of yours fails in the join, and this layer of the other site is why.

## Limits

- **Native bench only**, as for the two sites. No browser asked these questions.
- **One join.** Two sites, one search per mask, 29 broken answers.
- **An attention pack is eight times the bytes of a channel group.** Removing more bytes changes more. Attention layers restore four to five times as many answers as a group does, so size alone may explain much of the difference between them.
- **Single removals only.** The 9 cases with no single cause may have a cause made of two packs. Pairs were not tried: there are 14,535 of them for site A alone.
- **Holding at zero is one counterfactual.** As ReLU-Trace's own docs say of a clamp, it does not prove a pack is needed in every context. Section 2 shows how much context matters here.
- **The reference answer is fed in.** The tick is judged with the earlier answer tokens correct, which is how the site scores an answer and not how a wrong answer would continue by itself.
- **The gradient was checked on breaks I already knew.** It was not used to find a break nobody had measured.

## How to repeat it

`breaks.py` needs the native bench and the source GGUF; `breaks_grad.py` needs the PyTorch checkpoint, with the bench stopped. Run them from `/tmp` in that order, then `breaks_repair.py`. `breaks.py` asks 18,645 questions and takes about 2 hours 20 minutes on 4 cores. The gradients take one minute after the checkpoint loads. The repairs are 12 surveys of the pool, 43 minutes. `python3 breaks_report.py` prints the numbers from the three result files alone.
