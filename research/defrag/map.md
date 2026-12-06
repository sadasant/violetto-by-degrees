# Which ability brings which? A map of the pool (Experiment 21)

`wide.md` found that a mask learned for one wording can answer another it never saw, in one direction only: a
mask for "least of three" answers "smaller of two", and not the reverse. That was read from three pairs. This
record asks the same of every kind of question in the pool, so the result is a map and not an anecdote.

**Status: seed 0 is in, seed 1 is running.** The rule and the predictions below were written before the run started
and before the masks of `wide.json` were read against the forms they were not learned for. "Seed 0, so far" at the
end is provisional: the rule asks for every seed.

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

## Seed 0, so far

Tables: `python research/defrag/map_report.py`. Twelve new masks, one seed each, read with the 30 older ones.

**Three of the twelve searches failed.** BETWEEN kept 1 of 14 targets, CHARS 0 of 13, EVENS 2 of 6. They are also the
three smallest masks (108 to 114 MB), so the search gave up weights it needed. Their rows say nothing about what
those wordings bring, and the site shows no route for them (`routes.py` leaves out a kind whose best mask answers
under half of it). The other nine kept 15 of 18 or better.

| | Prediction | Seed 0 |
|---|---|---|
| 1 | One-way is the rule | Holding: 3 pairs with an arrow (DIST brings SUB, DIV brings ADD, LG brings SL), none both ways |
| 2 | Later brings earlier | Holding: 3 of 3 |
| 3 | The earliest forms come for free | Half: levels are 85% (ZERO) and 82% (ONE); but ZERO's mask brings "greatest of three" (11 of 20) |
| 4 | Multiplying brings adding | Wrong so far: MUL answers 8 of 18 sums. DIV is the one that reaches half (9 of 18) |
| 5 | A sequence brings the next integer | Wrong: SEQ answers 1 of 40 |
| 6 | A range does not bring subtracting | Holding: 1 of 20 |
| 7 | Arrows cross topics | Holding by the rule, weakly: four arrows, all into "greatest of three", each at 10 to 14 of 20 against a level of 25% |
| 8 | Size follows the ladder | Half: MUL 187, RANGE 171, SEQ 164 MB are over 160; ZERO and ONE are 128 MB, not under 110 |
| 9 | More than one top | Holding: 17 wordings are brought by no other |

What can be said from one seed: an arrow is rare. Of the 20 wordings with a row, 3 bring another wording. The counting
wordings (DIGITS, NEXT, ENTRIES, NUMBERS, RANGE, SEQ) neither bring nor are brought: each mask answers its own
wording and almost nothing else of the kind.

## Reproduce

```
cd /tmp
python research/defrag/map.py a        # twelve masks, seed 0
python research/defrag/map.py b        # seed 1
```
