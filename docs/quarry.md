# Field guide to the quarry

[Enter the quarry](https://sadasant.github.io/violetto-by-degrees/) or [watch the walk](https://sadasant.github.io/violetto-by-degrees/walkthrough.html). You can explore without downloading any weights. The title at the upper left opens the guide and reset controls.

Look for three different clocks. **The ground** remembers experiments with the complete model. **The stone** fills in as you save weights. **The light** changes with each prediction on your device. You can stand still and watch all three, or take the same answer to a different layer and replay it there.

## Can the pieces you have answer a new question?

Choose **Try 1 + 1**. Read the sentence above **Sums**. That is what Violetto will see inside its short-answer prompt. Words and operators suggest one of 17 sets of weights. The [signposts](../site/signs.js) expand simple expressions without calculating them. If they miss, **Questions** lets you choose another set for the same prompt. With no draft, it offers examples.

1. Confirm **Download 278.3 MB & ask**. In our browser run, Sums used 415 stones across 47 layers and wrote `2`.
2. Choose **Try 6 × 7**, then **Try with Sums**. We got `49`. That wrong answer costs no new weights.
3. Choose **Add Multiplication**. The browser reuses 232.0 MB and requests 51.7 MB more. This time we got `42`. You have 330.0 MB saved, but this run reads only the 283.8 MB in Multiplication. The rest of the file is zeroed.
4. Try *What is 24 times 3?* in your own words. Change one word at a time. Did the suggested set change? Did the answer change when you held the set fixed?

These are observations, not a promise of accuracy. No calculator corrects the answers. Leave room for the runtime and a 670 MB working file. The browser keeps your text local, but [downloads can reveal the topic](degrees.md).

## What did the pulse tell you?

Tap **Replay**, then open the map at the upper right and choose **Replay on the map**. Both views use readings from the same generation on your device. Each visible step shows activity **before** the next token appeared. The browser slows those observations down for display. Replaying makes no new prediction.

| What you see | What it means |
| --- | --- |
| Broken outline, solid wall, bright edge | A missing pack, a saved pack, a pack selected for the question. Selection and storage are independent. |
| `a36` | The attention pack at layer 36. The reading measures the size of its projected output (RMS). Pulse strength compares it with the strongest attention output for that token. |
| `f36-0` through `f36-25` | Groups of 128 feed-forward channels. A reading is the group’s share of the squared activity in its layer. A large share can occur in a quiet layer. |
| `d36` | The output scales shared by those groups. It has no separate pulse reading. |
| A thread reaching the answer | One active face the camera can see. The camera samples a few spots and picks the strongest visible pulse among them. The thread does not trace a signal through the model. |

Tap a stone or its name for its size, membership and any readings. **Save just this stone** lowers the future cost of every set that needs it. It cannot run alone. The network has 48 × 28 = 1,344 stones. All sets also use the same 108.9 MB of core, vocabulary and value pages, which count toward storage but have no landing. For byte-scaled geometry and token IDs, see [Classic](classic.md).

## What stays on the wall when the pulse fades?

Each saved face has 17 positions for **vertical veins**, one for each set in catalog order. A vein appears only if the set includes the stone. The selected set shines brighter. A channel pillar grows taller with every set that shares it. That height says nothing about how much it contributed to this answer.

Look for a **seam across** an attention or shared output stone. Tap its name to see the same line with labels. Each of the 24 points records what happened to one expected answer when we removed just this stone from full Violetto. Above the baseline the score rose, below it fell. The height of these two kinds of stone reflects the average distance moved. Both scales use square roots to keep small changes visible. We never surveyed the channel groups individually, so they have no such seam.

Read the seam from left to right: sums, products, adding zero, comparisons, sequences, halves and doubles. Choose **See the 24 tests** and expand a group for the actual scores. At `a36`, one sequence fell from 66.2% to 7.3% while a comparison rose from 49.4% to 69.1%. The ranked list puts the biggest group first. The seam keeps the same order everywhere.

## Try to disprove your first explanation

After a multiplication answer, choose **Walk to a36**. Keep the Multiplication set even though the next questions ask for halves. Run the control, lift the stone and run again, then restore it. Lifting omits that pack from the working model. It stays on disk.

| Question | With `a36` | Lifted | Restored |
| --- | ---: | ---: | ---: |
| What is half the number 26? | 13 | 10 | 13 |
| What is half the number 12? | 12 | 6 | 12 |

Before restoring, choose **What changed?** Both runs saw exactly the same words up to the first prediction. After that they might be reading different digits, so the map stops the comparison there. Filled circles mark readings that rose, hollow circles mark readings that fell. Their size follows the change relative to the larger of the pair. Tap a layer number for the two values. A blank means we saw no change at the precision of the meter, or had no reading for that stone.

In both experiments, the first 36 layers looked identical to the meter. In every layer from 36 through 47 at least one reading changed. Yet one removal broke an answer and the other fixed one. Calling `a36` the “halving stone” would hide the most interesting observation. Try a third number, or open another selected stone and choose **Lift … and ask again**. See [how the meter works](runtime.md) and [how the sets fared on fresh questions](../research/fork/README.md).

## Where do the stairs lead?

Choose **Walk**. Tap a stair label, drag sideways to look, or turn around. Left and right arrow keys take a stair; down turns you around. The initial right stair goes from 35 to 36, and the next to 37. The other stair cuts across the map. The map wraps: there are exactly 48 layers, numbered 0 to 47. The stairs are walking directions, never connections inside the network. **Ask here** works anywhere.

The corner map follows you on foot and widens to the network for a question. Open it and tap a number or use the slider to inspect a layer without traveling. The arrow marks you. Choose **Walk to layer** to follow a short path. **Reset progress** returns to 35, erases the trail and removes the weights shared with Classic and the guided degrees after confirmation.

## Why does this place look like this?

Choose **Why Strata?** at layer 37. The two banks show how similarly products and sums reacted when we took out all 28 packs here. The map comes from a [separate survey](../research/survey/README.md) of the **full** model. It stays fixed while you experiment with subsets. We scored the expected digits and a closing delimiter on 24 questions, four per group. A shift counts how far the score moved, in either direction. The pencil stroke marks the group's mean shift on a 0 to 100 point scale.

Choose **Change the numbers**. We kept the wording and the number of digits and repeated every whole-layer cut. At **34**, products led on the original questions (54.1 points). Sums led on the repeat (39.8). So this is simply **Ridge**. At **33**, sequences led both times (56.2 and 49.3). This is **Sequence Ridge**. In 15 layers the leader changed. Four questions per group can suggest where to look, never what a layer is for.

The first survey sets the shape. The [terrain rules](../site/geology.js) use the first matching row. A subject earns a name only if it leads by a clear margin on **both** panels: its shift reaches 10 points and the runner-up falls below 80% of that shift. Low water keeps its name. A cliff on both panels earns **Great Ridge**.

| Place | Survey result |
| --- | --- |
| Ridge with a drop | The mean shift across all questions reaches 50 points. Look down at layers 0 and 46. |
| Strata | The second group’s shift is at least 80% of the first’s. The two shifts set the bank heights. |
| Ridge | The largest group shift reaches 40 points. Six outcrops follow the six ranked shifts. |
| Cleft | The leader reaches 10 points and exceeds four times the runner-up. The larger the contrast, the narrower the cut. |
| Low water | The mean is below 4 points and sequences lead or the largest shift is below 7.5 points. |
| Vault | Sequences lead among the remaining cases. Each of the four sequence shifts lifts one arch above its span. |
| Lode | Four mineral bands follow the four questions in the leading group in the remaining cases. |

**Ground and stairs.** The floor rises with the average shift across all 24 questions, gently near the shore and on a logarithmic scale above four points. The map blends individual shifts around each landing, one sixth of a circle per group. The stairs bend more where two layers changed the same answers differently. A five-point rise at one end and a five-point fall at the other count as ten points of difference.

**Water and mist.** The waterline falls with the fraction of the entire weight bank saved, measured in bytes. The pale mist compares the two surveys at a single layer. We average the 24 differences just as we do for stairs. Mist thickens up to a 12-point difference, especially over water and inside vaults. It says how much these particular changes of numbers mattered. It cannot predict how confident Violetto will be about your next question.

The black sky, chalk grain, perspective, exact paths of the ripples and pace of the walk help you see depth and motion. We chose them. They carry no additional readings.

## Why is the ground at 46 so much higher than its stones suggest?

At **Great Ridge**, removing `a46` shifted scores by just **1.0 point** on average. Removing `d46` alone shifted them by **13.6**. We left all 26 channel groups in place and lifted those two stones together. The shift reached **87.4 points**. All 24 scores matched the whole-layer cut exactly. Restoring the weights recovered every original score.

Open **Why Ridge?** and choose **Compare the other cliff**. The ground at **0** is almost as high, but here the attention stone towers over the one at 46. Removing `a0` alone moved the scores **89.9 points**, more on average than removing its whole layer (85.6). [We checked both cliffs with different numbers](../research/survey/README.md#two-small-cuts-made-a-large-one). The contrast held. We can draw the interaction. We still don’t know what computation explains it.
