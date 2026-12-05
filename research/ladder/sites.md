# Two sites and a centre

Written by Amp on 5 December 2026, the day after the ladder shipped. This is one experiment that follows the [ladder](README.md). It uses the ladder's words (pack, mask, exact, margin, pool) and its tools.

## The question

Daniel asked what it would take for one centre to deliver a model to many places, let each place become a local expert, and feed what they learn back into the centre.

This experiment is the smallest version of that I could run with what exists. A centre hands the same first download, degree I, to two **sites**. Each site learns which further weights its own questions need. Then the centre has two masks and two lists of answers, and has to decide what to do with them.

Nothing here changes a weight. A site differs from the centre only in which packs are present. Feedback made of changed weights is not tested.

## Result

Each site became a specialist in its own kind of question. Joining the two masks gave one mask that answers more than both sites together, at no cost in compute. A mask relearned at the centre matched it with 9% fewer bytes. Both broke about 30 answers a site already had, so the centre has to keep the sites' own record of what they answer. The packs two sites agree on are not a usable model.

| What the centre does | Network | Arithmetic, of 184 | Comparison and parity, of 186 | Counting, of 138 | All, of 532 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Keeps site A's mask only | 200.2 MB | 155 | 30 | 1 | 198 |
| Keeps site B's mask only | 185.1 MB | 33 | 109 | 6 | 165 |
| **Joins** the two masks into one | 261.5 MB | 162 | 140 | 15 | 337 |
| Keeps both masks and a **table** of which mask answers which question | 261.5 MB | 157 | 128 | 7 | 311 |
| Joins, and uses the table for the answers the join breaks | 261.5 MB | 172 | 153 | 20 | 366 |
| **Relearns** one mask on both sites' questions, same price on size | 189.2 MB | 107 | 110 | 3 | 238 |
| Relearns at half the price on size | 237.0 MB | 153 | 151 | 10 | 335 |
| Keeps only the packs **both** sites chose | 123.7 MB | 1 | 10 | 1 | 16 |

Sizes are the network with its 2.0 MB header and no vocabulary, as in experiment 10 of the ladder. Degree I is 60.3 MB of every row. The 24 menu questions are counted in the last column only.

## Method

- **The floor.** Both sites start from degree I. Its packs are held open and cost nothing while learning, the way each rung of the ladder holds the rung below.
- **Site A** learns from 20 arithmetic questions, two from each of the 10 arithmetic forms. **Site B** learns from 20 comparison and parity questions: one from each of the 6 comparison and 10 parity forms, and a second from four of the comparison forms. Within a form the questions the complete model answers by the widest margin come first. Counting questions belong to neither site.
- **The recipe** is the ladder's for a rung of 20 questions: 260 steps, a price of 100 on size, two questions per step. The mask is taken as learned, with no repair and no pruning.
- **The measure.** Every mask is written into the real 4-bit file and asked all 532 pool questions on the native bench. An answer counts when it is exact.
- **A join** is the union of two masks. **A shared core** is their intersection. Both keep degree I. A layer's shared strip is present exactly when one of its channel groups is.
- **The table** is what the sites report: for each question, which mask answered it exactly, and by what margin.

Scripts: [`sites.py`](sites.py) learns and measures, [`sites_report.py`](sites_report.py) prints every table here from [`sites.json`](sites.json) with no model. Log: [`logs/sites-log.jsonl`](logs/sites-log.jsonl). One mask takes about 15 minutes to learn and 4 to measure, on 4 cores with no GPU.

## What happened

### 1. A site becomes a specialist

| Site | Learned from | Network | Its own kind | The other site's kind | Counting | Targets held |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| A | 20 arithmetic | 200.2 MB | 155 of 184 | 30 of 186 | 1 of 138 | 20 of 20 |
| B | 20 comparison and parity | 185.1 MB | 109 of 186 | 33 of 184 | 6 of 138 | 15 of 20 |

Site A answers 84% of all arithmetic questions in the pool after seeing 20 of them, and 16% of the other site's kind.

The ladder found the opposite: no rung belonged to one kind of question. The ladder's rungs were learned from a mix of kinds. A mask is a specialist when the questions it learns from are of one kind.

### 2. Two specialists choose mostly different weights

Beyond degree I, site A added 383 attention layers and channel groups and site B added 336. They share 165. Two random choices of those sizes would share about 105.

In bytes: A added 139.8 MB, B added 124.8 MB, and 63.4 MB is in both. A centre serving both could send degree I, then the shared 63.4 MB, then 76.4 MB only to A and 61.4 MB only to B.

### 3. Joining two specialists works, and breaks some answers

The join answers 337. The two sites between them answered 311.

- **55 answers are new.** Neither site had them. 13 of them are counting questions, a kind no site learned from.
- **29 answers are broken.** A site's mask answered them and the join does not: 10 arithmetic, 13 comparison and parity, 5 counting, 1 from the menu.
- **Most surviving answers got sturdier.** Of the 282 answers that survived, 201 have a wider margin on the join than on the better of the two site masks. The median change is +0.39.

The broken answers were weak before the join. Their median margin on their site's mask was 0.53, against 1.56 for the answers that survived. The join broke 13 of the 34 answers with a margin under 0.3, and 16 of the 277 with more.

So the join is good and not safe. A centre that joins and also keeps the table can send the 29 broken questions back to the mask that answered them, and holds 366.

### 4. What two sites agree on is not a model

The packs both A and B chose, with degree I, are 123.7 MB and answer 16 questions.

The control in section 6 is starker. Two searches for the same job agree on two thirds of their packs, and that agreed part, 150.3 MB, answers nothing. Asked 41 questions across the pool, it writes broken text such as `26 = 5` and `</think>\) if we want` ([`sites_says.py`](sites_says.py), [`logs/sites-shared-core-says.txt`](logs/sites-shared-core-says.txt)).

A mask is not a core plus optional extras. Each mask's own part carries weight that the rest was tuned around, which is experiment 4 of the ladder seen from the other side.

### 5. Relearning at the centre saves 9% and is no safer

The other way to merge is to learn one mask on all 40 questions, with both sites' steps. The price on size decides where it lands, so it was run at two prices.

| One mask for | Price on size | Network | Answers | Targets held | Site answers lost | New answers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| The join of A and B | none: no learning | 261.5 MB | 337 | 35 of 40 | 29 of 311 | 55 |
| Both sets, relearned | 50 | 237.0 MB | 335 | 36 of 40 | 32 of 311 | 56 |
| Both sets, relearned | 100, the sites' price | 189.2 MB | 238 | 32 of 40 | 96 of 311 | 23 |

At half the price the relearned mask answers as many questions as the join with 24.5 MB less, 9% of the join. That is what joining costs here against learning in one place.

Relearning is not the safer merge. It loses 32 of the 311 answers the sites had, where the join loses 29. The two masks are different solutions of the same size of problem: they share 372 of their 554 and 473 packs, and 296 of their answers.

Relearning needs both sites' questions in one place and 27 minutes of compute. Joining needs only the two masks and no compute.

The ladder has a mask of almost the join's size that was learned in one place: rung 5, 256.6 MB, from 60 questions of all four kinds. It answers 348: 145 arithmetic, 140 comparison and parity, 43 counting. On the two kinds the sites learned, the join answers 302 and rung 5 answers 285. Rung 5 is ahead overall through counting, which it was taught and no site was.

### 6. Controls

**Is the join's gain only more bytes?** No. Site A's job was learned a second time with another random seed, and the two masks for that one job were joined.

| Join of | Network | Bytes added to site A | Answers | Answers added to site A |
| --- | ---: | ---: | ---: | ---: |
| Site A and site B, different kinds | 261.5 MB | 61.3 MB | 337 | 139 |
| Site A and its second search, same job | 250.3 MB | 50.1 MB | 227 | 29 |

The second join answers fewer questions than its own table would (235).

**Does the join need specialists?** The same 40 questions were dealt into two mixed sites, 10 arithmetic and 10 comparison or parity each.

| Sites | Each site alone | Answers both sites have | Table | Join | Broken by the join | New from the join |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Two specialists | 198 and 165 | 52 | 311 | 337 at 261.5 MB | 29 | 55 |
| Two mixed sites | 289 and 250 | 190 | 349 | 356 at 267.7 MB | 31 | 38 |

Both joins end near the same size and count. Specialists know little in common, so their join creates much that neither had. Mixed sites already agree on most answers, so their join adds little to the table. A mixed site is also a generalist alone: 289 answers at 220.5 MB from 20 questions.

**How much of a mask is the job, and how much is the search?**

| Two masks | Packs added | Shared | Shared by chance | Shared, of all packs in either |
| --- | ---: | ---: | ---: | ---: |
| Site A, two seeds: the same 20 questions | 383 and 385 | 246 | 120 | 47% |
| Two mixed sites: the same kinds, other questions | 442 and 392 | 251 | 141 | 43% |
| Site A and site B: different kinds | 383 and 336 | 165 | 105 | 30% |

Two searches for one job end within 0.2 MB of each other (200.2 and 200.4 MB) and are both arithmetic specialists (155 and 134 of 184). They agree on about two thirds of each mask's packs. The size and the speciality belong to the job. About a third of the packs belong to the search.

**Is the bench the same bench?** Yes. The ladder's rung 4 was measured again at the end of these runs: 171 exact, the same 171 questions with the same margins as in the ladder's log.

## Reading

This part is interpretation.

- **Delivery of specialists is the ladder with branches.** The ladder is one path: every visitor takes the same degrees. Sites are a tree: the same floor, then the branch for your kind of question. Site A is a working arithmetic model at 200 MB, and it never downloads the 61 MB only site B needs.
- **Feedback has grades, and the safe one is the cheapest.** A site can send back answers with margins, or its mask, or changed weights. The table of answers moves no weights, costs a few kilobytes, and was the only centre that lost nothing. The join gained more and broke 29 answers. Relearning gained as much in fewer bytes and broke 32. Changed weights were not tested.
- **Joining is nearly as good as learning in one place.** I expected the opposite. The ladder's record says twice that learning beats joining, and here it does, by 9% of the bytes. For that 9% the centre needs no questions from any site and no compute. This is one pair of sites, and the ladder's own join of rung 6 with an old degree did much worse, so I would not lean on the number.
- **The centre needs a judge more than it needs a merge rule.** Nothing in the two masks said which 29 answers the join would break. A low margin made a break likelier and did not predict it. The centre found out by asking every question again, which is the site's exact-answer check run at the centre.
- **Agreement between sites is a weak signal.** It is tempting to read the packs every site chose as the important ones. They are the least useful thing measured here.
- **A join can know what no site knew.** The 55 new answers, 13 of them of a kind no site saw, are in the complete model already. No site taught the centre anything the base did not contain. The join exposed more of it. That is the limit of feedback made only of masks: it can find more of the base model, and cannot add to it.

## Limits

- **The native bench only.** No browser asked these questions. On the ladder, 131 of 133 answers with a native margin under 0.5 held in the browser. Counting only answers with a margin of at least 0.3, the join answers 307, the mask relearned at half the price 315, and the table 277.
- **One search per mask**, except site A. The seed control shows a second search for one job moves the count by 16 answers and a third of the packs.
- **Two sites, two kinds, 40 questions**, from the pool's 37 templates. Whether a site's speciality holds on new wording is untested, as for the ladder.
- **The mask is taken as learned.** The ladder repaired and pruned its first three rungs on the real file. No site was.
- **Masks only.** A real local expert would change weights. The Librarian in Daniel's essay does. How weight edits from two sites combine is the next question, and the harder one.

## How to repeat it

`sites.py` needs what `ladder.py` needs: the native bench, the source GGUF and the PyTorch checkpoint. It learns seven masks and measures fourteen, about three hours on 4 cores. It writes `sites.json` after every mask and picks up from it when restarted. `sizes.json`, the compressed size of every pack, is what `sizes.py` writes; it is kept here so the report runs without the model. `python3 sites_report.py` prints the tables from `sites.json` alone. `python3 sites_report.py 0.3` counts only answers with a margin of at least 0.3.
