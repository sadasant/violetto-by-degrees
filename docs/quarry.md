# Field guide to the quarry

[Enter the quarry](https://sadasant.github.io/violetto-by-degrees/) or [watch the walk](https://sadasant.github.io/violetto-by-degrees/walkthrough.html). You can explore without downloading any weights. The title at the upper left opens the guide and reset controls.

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
| `d36` | The shared output that combines those groups. It has no separate pulse reading. |
| A thread reaching the answer | One active face the camera can see. The thread, the exact lines on a wall and their speed are artistic choices. They do not measure confidence or prove that a stone caused an answer. |

Tap a stone or its name for its size, membership and any readings. **Save just this stone** lowers the future cost of every set that needs it. It cannot run alone. The network has 48 × 28 = 1,344 stones. All sets also use the same 108.9 MB of core, vocabulary and value pages, which count toward storage but have no landing. For byte-scaled geometry and token IDs, see [Classic](classic.md).

## Try to disprove your first explanation

After a multiplication answer, choose **Walk to a36**. Keep the Multiplication set even though the next questions ask for halves. Run the control, lift the stone and run again, then restore it. Lifting omits that pack from the working model. It stays on disk.

| Question | With `a36` | Lifted | Restored |
| --- | ---: | ---: | ---: |
| What is half the number 26? | 13 | 10 | 13 |
| What is half the number 12? | 12 | 6 | 12 |

One removal broke an answer and fixed another. Calling `a36` the “halving stone” would hide the most interesting observation. Try a third number, or open another selected stone and choose **Lift … and ask again**. An unchanged answer leaves open whether another stone could compensate. See [how the meter works](runtime.md) and [how the sets fared on fresh questions](../research/fork/README.md).

## Where do the stairs lead?

Choose **Walk**. Tap a stair label, drag sideways to look, or turn around. Left and right arrow keys take a stair; down turns you around. The initial right stair goes from 35 to 36, and the next to 37. The other stair cuts across the map. The map wraps: there are exactly 48 layers, numbered 0 to 47. The stairs are walking directions, never connections inside the network. **Ask here** works anywhere.

The corner map follows you on foot and widens to the network for a question. Open it and tap a number or use the slider to inspect a layer without traveling. The arrow marks you. Choose **Walk to layer** to follow a short path. **Reset progress** returns to 35, erases the trail and removes the weights shared with Classic and the guided degrees after confirmation.

## Why does this place look like this?

Choose **Why Strata?** at layer 37. The two banks show how similarly products and sums reacted when we took out all 28 packs here. The map comes from a [separate survey](../research/survey/README.md) of the **full** model. It stays fixed while you experiment with subsets. We scored the expected digits and a closing delimiter on 24 questions, four per group. A shift counts how far the score moved, in either direction. Expand any group to see the individual rises and falls. The pencil stroke marks the group's mean shift on a 0 to 100 point scale.

The [terrain rules](../site/geology.js) use the first matching row. These are choices about how to draw a small sample, not discovered categories of intelligence.

| Place | Survey result |
| --- | --- |
| Ridge with a drop | The mean shift across all questions reaches 50 points. Look down at layers 0 and 46. |
| Strata | The second group’s shift is at least 80% of the first’s. The two shifts set the bank heights. |
| Ridge | The largest group shift reaches 40 points. |
| Cleft | The leader reaches 10 points and exceeds four times the runner-up. |
| Low water | The mean is below 4 points and sequences lead or the largest shift is below 7.5 points. |
| Vault | Sequences lead among the remaining cases. The repeating arches mark this pattern. |
| Lode | A seam marks the leading group in the remaining cases. |

Map contours blend the 24 shifts around each landing. Attention height draws on the separate attention-only cut. Channel pillars grow with the number of sets that share them, scaled by terrain. Water falls as the saved fraction of the bank grows. Mist makes the drop to the water and the depth of an arch easier to see. Neither mist nor stairs represent extra packs.

Try comparing **layer 46** with **`a46` alone**. The shifts average 87.4 points and 1.0 point respectively. That difference is a question to investigate. It does not measure what removing the other 27 stones alone would do.
