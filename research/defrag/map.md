# Which ability brings which? A map of the pool (Experiment 21)

`wide.md` found that a mask learned for one wording can answer another it never saw, in one direction only: a
mask for "least of three" answers "smaller of two", and not the reverse. That was read from three pairs. This
record asks the same of every kind of question in the pool, so the result is a map and not an anecdote.

**Status: both seeds are in.** The rule and the predictions below were written before the run started and before the
masks of `wide.json` were read against the forms they were not learned for. "Results" at the end holds them against
both seeds, and says which of the readings made after seed 0 did not survive seed 1.

## Words used here

- **Form**: one template of question in the pool, such as "Take the least of these integers: a, b, c." There are 36.
- **Wording**: one form, or two forms that are the same question in two directions (least/greatest, follows/precedes).
  There are 24 with a mask: twelve from `wide.py`, twelve from `map.py`.
- **Mask, degree I, constant wording**: as in `wide.md`.
- **Level** of a form: the share of its questions answered by the middle mask (the median) among all masks learned
  for other, non-constant wordings. It is what a mask answers of a form for no reason particular to that mask.
- **Brings**: wording A brings form B when, on every seed, A's mask answers at least half of B's questions and at
  least 25 points more than B's level. B is then *inside* A. Wording A brings *wording* B when the same holds for
  B's questions taken together; predictions 1, 2 and 9 count those.
- **Degree** of a form or wording: the first degree at which the site offers at least half of its questions.

## Method

1. Learn one mask per wording and seed on top of degree I, by the recipe of `wide.py` (20 targets, or all the
   wording has). Twelve new wordings, two seeds each: 24 masks, about 16 minutes each.
2. Ask each mask the whole pool on the 4-bit file.
3. For every mask and every form, count the questions answered. Apply the rule above.
4. Draw the forms with an arrow from A to B where A brings B.

Constant wordings (YN, IS, SUM, AWAY) keep their columns and are left out as rows, since their masks learn to write
one token. `counting-8` has two questions and is a column only.

## Predictions

1. **One-way is the rule.** Of the pairs where at least one wording brings the other, fewer than a quarter go both ways.
2. **Later brings earlier.** Where A brings B and not the reverse, A first appears at the same degree of the ladder as
   B or later, in at least four of five such arrows.
3. **The earliest forms come for free.** "Add zero" and "product with one" have a level of at least 50%, and their
   own masks bring no other form.
4. **Multiplying brings adding, not the reverse.** MUL answers at least half of ADD on both seeds; ADD stays at the
   level on MUL.
5. **Continuing a sequence brings the next integer.** SEQ answers at least half of follows/precedes on both seeds.
6. **Counting a range does not bring subtracting.** RANGE stays below half of SUB, although the answer is a
   difference plus one.
7. **Arrows cross topics.** At least three arrows join forms of different topics (arithmetic, comparison, counting,
   parity), so the map is not four separate trees.
8. **Size follows the ladder.** The masks for ZERO and ONE are under 110 MB; those for MUL, SEQ and RANGE are over
   160 MB.
9. **More than one top.** At least three wordings are brought by nothing else.

## Limits known before the run

- Only NEXT has questions its mask did not see while learning. For every other new wording all questions are
  targets, so its own column says "targets kept" and nothing more.
- EVENS has 6 questions, ONE 11, CHARS 13, BETWEEN 14. A count out of 6 is weak evidence either way.
- "Brings" is defined on the 4-bit file with first-answer exactness, on top of degree I only.
- Two seeds per wording, except least/greatest and smaller/larger, which have five.

## Results

Tables: `python research/defrag/map_report.py`. Twenty-four new masks, two seeds of twelve wordings, read with the 30
older ones: 54 masks for 24 wordings. A count such as "8 and 6 of 18" is seed 0 and seed 1.

### The searches

| Wording | Seed 0: MB, own questions answered | Seed 1 |
|---|---|---|
| ADD | 171.4, 18 of 18 | 175.9, 17 of 18 |
| MUL | 186.6, 17 of 17 | 176.9, 17 of 17 |
| DIV | 197.8, 20 of 20 | 198.1, 19 of 20 |
| ZERO | 127.9, 20 of 20 | 120.2, 16 of 20 |
| ONE | 127.6, 11 of 11 | 113.7, 10 of 11 |
| NEXT | 185.8, 40 of 40 | 180.7, 38 of 40 |
| DIGITS | 150.3, 15 of 18 | 153.2, 18 of 18 |
| RANGE | 171.0, 16 of 17 | 186.7, 17 of 17 |
| SEQ | 164.5, 16 of 16 | 173.8, 14 of 16 |
| BETWEEN | 113.9, 1 of 14 | 115.3, 5 of 14 |
| CHARS | 108.6, 0 of 13 | 99.7, 4 of 13 |
| EVENS | 108.0, 2 of 6 | 110.4, 2 of 6 |

**Three wordings have no working mask, on either seed**: BETWEEN, CHARS and EVENS. Their six masks are six of
the seven smallest of the 24 (100 to 115 MB; the seventh is ONE's second, 113.7 MB, which works), so the search
probably gave up weights these wordings need. That was not tested. Their rows say nothing about what those wordings bring, and the site shows no route for them.
NEXT is the one wording with questions its mask did not see: 20 were targets, and the masks answer 40 and 38 of all 40.

### The arrows

Three wordings bring another wording, each in one direction:

| Mask for | Brings | Answered, per seed | Level |
|---|---|---|---|
| DIST (distance between two numbers) | SUB (subtraction) | 10, 10 of 20 | 5% |
| LG (least or greatest of three) | SL (smaller or larger of two) | 31 to 35 of 39, five seeds | 44% |
| DIV (division) | ONE (product with one) | 11, 11 of 11 | 68% |

The third is weak: the middle mask already answers 68% of ONE. Form by form there are three more: LG brings each of
"smaller" and "larger" separately, DIV brings "half the number" (12 and 18 of 20, level 0%) but not "double", and SUB
brings "greatest of three" (14 and 10 of 20, level 20%). Seventeen of the 20 wordings with a row bring no other
wording. The six counting wordings (DIGITS, NEXT, ENTRIES, NUMBERS, RANGE, SEQ) neither bring nor are brought.

### Predictions

| | Prediction | Result |
|---|---|---|
| 1 | One-way is the rule | **Held.** 3 pairs with an arrow, none both ways |
| 2 | Later brings earlier | **Held**, on three arrows where five were hoped for: 3 of 3 |
| 3 | The earliest forms come for free | **Held.** Levels are 80% (ZERO) and 68% (ONE), and neither mask brings a form |
| 4 | Multiplying brings adding | **Wrong.** MUL answers 8 and 6 of 18 sums. ADD answers 3 and 6 of 17 products |
| 5 | A sequence brings the next integer | **Wrong.** SEQ answers 1 and 2 of 40 |
| 6 | A range does not bring subtracting | **Held.** RANGE answers 1 and 4 of 20 |
| 7 | Arrows cross topics | **Wrong.** At least three were predicted; there is one, SUB into "greatest of three" |
| 8 | Size follows the ladder | **Half.** MUL, RANGE and SEQ are 164 to 187 MB. ZERO and ONE are 114 to 128 MB, not under 110 |
| 9 | More than one top | **Held.** 17 wordings are brought by no other |

### What seed 0 suggested and seed 1 took back

- **DIV brings ADD.** 9 of 18 on seed 0, 6 of 18 on seed 1. The description of pull request #13 first reported it,
  marked as one seed.
- **ZERO, ADD and DIV bring "greatest of three".** 11, 12 and 11 of 20 on seed 0; 8, 4 and 8 on seed 1. Only SUB's
  arrow into that form stands, and its two seeds are from `wide.py`.

### Reading

- **The map is mostly empty.** A mask for one kind of question answers that kind and, as a rule, nothing else beyond
  what any mask answers. Arrows are the exception: three wordings of twenty bring another.
- **Where there is an arrow, the larger task brings the smaller**: three numbers bring two, a distance brings a
  difference, dividing brings halving. None runs the other way. This is the nesting `wide.md` reported, now with a
  count of how seldom it happens.
- **Arithmetic is not one ability at the size of a mask.** Multiplying does not bring adding, and counting a range does
  not bring subtracting, although a person would compute one through the other.
- **A single seed overstates.** Four of the arrows seen after seed 0 were gone after seed 1.

### Limits after the run

- Two seeds for the twelve new wordings. An arrow at 10 of 20 on both seeds, such as DIST into SUB, sits exactly on
  the rule's line.
- For three wordings there is no mask to read, so three of the twelve new wordings have no row worth reading.
- "Level" is a median over masks that are not independent: several wordings have five masks, most have two.

### The site's routes

`python research/defrag/routes.py` picks, per kind, the mask that answers the most of the kind's own questions. With
seed 1 three routes change: multiplication (MUL2, the same 17 of 17 on 9.7 MB less), digits of a number (DIGITS2,
18 of 18 where seed 0 had 15) and integers in a range (RANGE2, 17 of 17 where seed 0 had 16). There are still 17
routes. Every route contains degree I's 98 network packs; of the 1,246 others, 995 are on at least one route and 19
on all of them.

## Reproduce

Run from `/tmp` after the setup of `../ladder`. Each stage stores every mask in `map.json` as it finishes and
continues from there. On 4 threads the two stages took 3 hours 42 minutes and 3 hours 35 minutes.

```
cd /tmp
python research/defrag/map.py a        # twelve masks, seed 0
python research/defrag/map.py b        # seed 1
python research/defrag/map_report.py   # every table above, no model
python research/defrag/routes.py       # site/routes.json from the masks, no model
```
