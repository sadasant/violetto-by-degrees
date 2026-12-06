# A site's download against the whole model (Experiment 20)

The Qwen experiment (`README.md` here) asked what can be carried between Violetto and a different model. This one
asks the same between Violetto and a part of itself: a ladder degree, which is what a site has downloaded, and the
whole model, which is the centre. Both are the same weights, so a state of one can be put into the other with no
map at all.

**Result.** A small download reads the question the way the whole model does and concludes nothing like it. A
direction measured in the 60 MB degree turns the whole model's answers only at the word that was asked, or
through a map fitted on paired text. By this test the 145 MB degree is no closer to the whole model than Qwen is.
At 257 MB a direction moves both ways with no map. A degree that keeps only its first and last eight layers and borrows
the whole model's middle answers far more than it does alone, from 145 MB up.

| Source of the direction | First token right, of 1,000 | Direction with no map | Map that saw the contrast | Map that never saw it | Random |
|---|---|---|---|---|---|
| The whole model's own | 685 | 238, 272 | | | |
| Degree I, 60 MB of network | 3 | 5, 105 | 100, 234 | 72, 79 | 3, 8 |
| Degree III, 145 MB | 261 | 25, 150 | 172, 287 | 69, 95 | 2, 9 |
| Degree V, 257 MB | 602 | 135, 261 | 223, 268 | 121, 196 | 10, 31 |
| Qwen2.5-0.5B, from `README.md` | | not possible | 180, 259 | 58, 120 | 8, 33 |

Answers of the whole model turned, of 372, at strength 1 and 3.

No prediction was written down before this run.

## Words used here

- **Degree**: one rung of `../ladder/ladder.json`, run as the whole model with every pack outside its mask held at
  zero. Degrees I, III and V are rungs 0, 2 and 4.
- **Up**: a direction measured in the degree, added to the whole model. **Down**: the reverse.
- **Raw**: the degree's direction or state used as it is. **Map**: an affine function from the degree's state to the
  whole model's, fitted in closed form on 900 evidence questions.
- **Word** and **last**: the position of the one word that differs between the two sides of a family, and the last
  position, where the answer is written.
- Family, direction and turned are as in `README.md`. Each family is tested at the layer where Violetto's own
  direction worked best in that experiment.

## 1. What each degree answers

First answer token on the 1,000 evidence questions, in full-precision PyTorch:

| | Right | Same token as the whole model |
|---|---|---|
| Degree I | 3 | 4 |
| Degree III | 261 | 336 |
| Degree V | 602 | 660 |
| Whole model | 685 | |

Degree I mostly writes one of three tokens (" southeast", " vaguely", "5").

## 2. The degree's state is the whole model's, displaced

Share of the whole model's variance left unexplained by the degree's state at the same layer. 0 is perfect; 1 is no
better than always saying the mean.

| | Raw, every position | Through a map, every position | Through a map, last position | Cosine, each from its own mean | Length of the degree's state over the whole's |
|---|---|---|---|---|---|
| Degree I | 1.01 to 2.03 | 0.01 to 0.08 | 0.10 to 0.57 | 0.09 to 0.58 | 0.02 to 0.56 |
| Degree III | 0.19 to 1.15 | 0.00 to 0.09 | 0.04 to 0.45 | 0.36 to 0.88 | 0.38 to 0.76 |
| Degree V | 0.14 to 0.65 | 0.00 to 0.06 | 0.02 to 0.27 | 0.63 to 0.92 | 0.65 to 0.87 |

Ranges are over the eleven recorded layers.

- **Raw, a small degree's state says nothing about the whole model's.** It is shorter and points elsewhere. Every
  degree is closest at layer 4 and furthest around layer 24.
- **A map removes most of that**, as it did for Qwen, and for the same reason: over all positions most of the
  variance is which token is read.
- **A map does not carry to a new topic.** Fitted on three topics and scored on the fourth at the last position, it
  leaves 0.82 to 1.43 unexplained for degree I, 0.53 to 1.48 for degree III and 0.31 to 1.28 for degree V. The low
  ends are all at layer 4 or 8.

## 3. Up: a direction from the degree, added to the whole model

Answers turned at strength 1 and 3. "Own" is the whole model's own direction.

| Family and site | Layer | Tested | Own | I raw | I map | III raw | III map | V raw | V map |
|---|---|---|---|---|---|---|---|---|---|
| least/greatest, word | 8 | 42 | 17, 22 | 1, 16 | 17, 24 | 2, 19 | 17, 21 | 2, 13 | 17, 22 |
| half/double, word | 4 | 60 | 22, 59 | 0, 60 | 22, 59 | 3, 60 | 21, 59 | 4, 60 | 21, 59 |
| smaller/larger, word | 28 | 60 | 48, 47 | 4, 29 | 49, 48 | 14, 54 | 47, 49 | 42, 53 | 48, 48 |
| even/odd, word | 32 | 24 | 4, 11 | 0, 0 | 4, 11 | 1, 5 | 4, 11 | 0, 2 | 4, 11 |
| least/greatest, last | 40 | 42 | 27, 12 | 0, 0 | 2, 10 | 0, 0 | 3, 20 | 11, 22 | 22, 12 |
| half/double, last | 36 | 60 | 60, 46 | 0, 0 | 0, 60 | 0, 1 | 60, 60 | 56, 46 | 60, 44 |
| smaller/larger, last | 32 | 60 | 48, 60 | 0, 0 | 5, 17 | 4, 8 | 13, 55 | 16, 56 | 46, 60 |
| even/odd, last | 44 | 24 | 12, 15 | 0, 0 | 1, 5 | 1, 3 | 7, 12 | 4, 9 | 5, 12 |

"Map" is the map that saw the contrast. The same cells with a map that never saw it are in `rung_report.py`.

Cosine of the degree's raw direction with the whole model's own:

| | At the word, four families | At the last position, four families |
|---|---|---|
| Degree I | 0.36 to 0.88 | 0.02 to 0.06 |
| Degree III | 0.50 to 0.91 | 0.05 to 0.44 |
| Degree V | 0.61 to 0.93 | 0.31 to 0.82 |

- **At the word, every degree already has the whole model's direction.** Through a map, all three match the whole
  model's own direction in every cell. Raw, most cells need strength 3, because the degree's states are shorter,
  and even/odd hardly turns.
- **At the last position the direction arrives with megabytes.** Degree I's raw direction has nothing in common
  with the whole model's (0.02 to 0.06) and turns 0 of 186 answers. Degree V's turns 87 and 133 of 186.
- **A map that saw the contrast brings a small degree to where Qwen was.** Degree III: 172 and 287 of 372. Qwen:
  180 and 259. A map that never saw it: 69 and 95, against Qwen's 58 and 120.

## 4. Down: the whole model's direction, added to the degree

Only degree V answers enough items on both sides to be tested. Even/odd has too few.

| Family and site | Layer | Tested | The whole model's direction | The degree's own | Random |
|---|---|---|---|---|---|
| least/greatest, word | 8 | 18 | 7, 9 | 5, 7 | 2, 5 |
| least/greatest, last | 40 | 18 | 12, 4 | 9, 4 | 2, 0 |
| half/double, word | 4 | 60 | 1, 23 | 6, 26 | 0, 4 |
| half/double, last | 36 | 60 | 55, 9 | 55, 7 | 2, 6 |
| smaller/larger, word | 28 | 58 | 13, 14 | 22, 30 | 1, 5 |
| smaller/larger, last | 32 | 58 | 57, 49 | 48, 50 | 9, 29 |
| All | | 272 | 145, 108 | 145, 124 | 16, 49 |

The whole model's direction steers degree V as well as degree V's own does at strength 1. At strength 3 a random
direction turns 29 of 58 smaller/larger answers at the last position, so that column cannot be read there.

## 5. One model's weights below a layer and the other's from there on

First tokens right, of 200 held-out evidence questions. Alone, the whole model is right on 135, degree I on 0,
degree III on 53 and degree V on 117.

| Switch at layer | 8 | 16 | 24 | 32 | 40 |
|---|---|---|---|---|---|
| Degree I below, whole from there | 65 | 37 | 42 | 36 | 43 |
| Degree III below, whole from there | 121 | 70 | 73 | 63 | 47 |
| Degree V below, whole from there | 125 | 119 | 118 | 102 | 106 |
| Whole below, degree I from there | 21 | 28 | 35 | 51 | 100 |
| Whole below, degree III from there | 58 | 48 | 50 | 78 | 130 |
| Whole below, degree V from there | 118 | 128 | 128 | 137 | 151 |

- **The whole model cannot finish what a small degree started**, except from degree III's first eight layers (121).
- **A degree's last eight layers can write out what the whole model worked out**: 100, 130 and 151.
- **Degree V's last layers on the whole model's first forty are right more often than the whole model**: 151 against
  135. Its own last layers also do better than the whole model's on its own first forty (117 against 106). This is
  not explained. One guess is that the ladder's masks, learned to hold answer margins, leave out late packs that
  lower them.

## 6. One model's state at the answer positions, put into the other

The eight answer positions of one model replaced at one layer by the other's state, with no map. The first three
rows count first tokens that stay the same as the whole model's, of 200. The next three are from the Qwen
experiment on the same questions (`finish.json`), for comparison.

| Put into the whole model at layer | 24 | 28 | 32 | 36 | 40 |
|---|---|---|---|---|---|
| Degree I's state | 171 | 84 | 57 | 67 | 57 |
| Degree III's state | 172 | 152 | 104 | 69 | 69 |
| Degree V's state | 189 | 187 | 166 | 137 | 137 |
| One average state for every question | 190 | 174 | 130 | 65 | 69 |
| The average for that form of question | 199 | 196 | 186 | 157 | 106 |
| Qwen's state through a map | 199 | 196 | 185 | 172 | 136 |

The reverse, counted as first tokens right (alone: degree I 0, degree III 53, degree V 117, whole model 135):

| The whole model's state put into, at layer | 24 | 28 | 32 | 36 | 40 |
|---|---|---|---|---|---|
| Degree I | 2 | 0 | 1 | 29 | 81 |
| Degree III | 51 | 52 | 67 | 96 | 129 |
| Degree V | 126 | 121 | 131 | 143 | 149 |

- **Raw, a small degree's state is worse than an average.** Up to layer 32, degrees I and III keep fewer of the
  whole model's answers than one average state does. Even degree V keeps fewer than Qwen's mapped state until
  layer 40. A whole state carries the displacement of section 2; a direction, being a difference, does not.
- **At layer 24 the answer positions hardly matter.** Whatever is put there, 171 to 199 of 200 answers stay. `../defrag` found the same
  from the other side: nothing can be steered at the last position before layer 24.
- **Given the whole model's state late, every degree writes its answer.** At layer 40: 81, 129 and 149 right.

## 7. The split, run as one model

Sections 5 and 6 suggest that a small download can read a question and write an answer, and lacks the middle.
`split.py` runs that as one model: a degree's own packs below layer `lo` and from layer `hi` on, and every pack of
the whole model in between. First tokens right, of the same 200 held-out questions. The megabytes are the network
packs the site holds for its part, without the 2 MB core that the sizes in the other sections include.

| Whole model's packs in layers | Degree I | Site holds | Degree III | Site holds | Degree V | Site holds |
|---|---|---|---|---|---|---|
| none: the degree alone | 0 | 58 MB | 53 | 143 MB | 117 | 255 MB |
| 0 to 39 | 100 | 15 MB | 130 | 29 MB | 151 | 38 MB |
| 8 to 47 | 65 | 11 MB | 121 | 19 MB | 125 | 29 MB |
| 8 to 39 | 58 | 26 MB | 113 | 48 MB | 141 | 68 MB |
| 16 to 39 | 46 | 34 MB | 74 | 65 MB | 137 | 108 MB |
| 8 to 31 | 48 | 40 MB | 72 | 78 MB | 129 | 122 MB |
| all: the whole model | 135 | | 135 | | 135 | |

- **The split works from degree III up.** With its own first eight and last eight layers and the whole model's
  layers 8 to 39, degree III is right on 113 questions, against 53 alone. Degree V is right on 141, against 117.
- **It fails for degree I.** 58 is fewer than with either end alone replaced (65 and 100).
- **The more of the middle the whole model does, the better.** Leaving the degree its own layers 8 to 15 or 32 to
  39 costs degree III about 40 answers.
- **Two rows repeat hybrids of section 5** and give the same counts (100, 130, 151 and 65, 121, 125).

No prediction was written down before this run.

## Reading

This part is interpretation.

- **What a small site shares with the centre is the reading of the question, not the conclusion.** At the word,
  60 MB already has the centre's direction. At the answer, it has none of it.
- **A direction travels better than a state.** A difference cancels the displacement between a degree and the
  whole model. For a centre that takes things back from sites, contrasts are the cheaper thing to send.
- **Up to 145 MB a site is as foreign to the centre as another model with the same tokenizer.** It needs a map,
  and the map needs paired text that contains the contrast, as in the Qwen experiment. From 257 MB directions
  move both ways with no map.
- **A site's last layers are worth more than its size suggests.** They can write out a conclusion they could not
  reach. Section 7 runs the split this suggests, with the centre doing the middle of the work, and it holds from
  degree III up. As a system it would send a site's states to the centre and back for every token, and the centre
  would see the question. None of that was built.

## Limits

- **Full-precision PyTorch, first answer token only.** Nothing was run on the 4-bit file or in a browser.
- **Three degrees, one layer per family and site**, chosen from the whole model's own results.
- **No map and no average-state control in sections 5 and 6** for the degrees. The comparison rows in section 6
  come from the Qwen experiment.
- **Down is one degree.** Degrees I and III answer too few items on both sides.
- **Random directions are not harmless at strength 3** in degree V (49 of 272). Going up, a random direction has
  the length of the degree's raw direction, which is shorter than the whole model's own.
- **Even/odd is weak**, as before: 12 items.
- **The 151 against 135 in section 5 is one count on 200 questions** and has no control.
- **The megabytes in section 7 count network packs only**, not the vocabulary every degree downloads, and the split
  was run once.

## Reproduce

Run from `/tmp` after `acts.py v`, `steer.py` and `finish.py` of `README.md`. Each run stores its stages in
`rung-K.json` and continues from them: [`rung-0.json`](rung-0.json), [`rung-2.json`](rung-2.json) and
[`rung-4.json`](rung-4.json) are degrees I, III and V as measured. Degree I took 63 minutes on 4 threads, degree III 42 and degree V 49.

```
python research/transfer/rung.py 0      # then 2 and 4; K is a rung of ../ladder/ladder.json
python research/transfer/rung_report.py # the tables of sections 1 to 6, no model
python research/transfer/split.py       # section 7, 13 minutes; writes split.json
```
