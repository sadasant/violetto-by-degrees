# The classic explorer and guided degrees

Open [Classic](https://sadasant.github.io/violetto-by-degrees/classic.html) for the three views, the notebook and the guided ladder. The [walkable quarry](quarry.md) draws the same weights by layer instead of by file size.

The stone measures how many bytes you need. The ripples show activity when Violetto answers. **To find out whether a stone mattered, try taking it away.**

## Ask the same question two ways

Start in the **Cleft**. Try `1 + 1`, or type a question of your own. Words and operators suggest one of 17 routes. If nothing matches, the explorer offers a route already here or the whole model. **Ask** runs a matching saved route immediately. Before downloading new weights it shows the wording, cost and storage requirements. [What the network sees](degrees.md) explains how a download can reveal the topic even though your question stays local.

As verified packs arrive, the stones brighten and you climb towards the **Vault**. Pause if you need to. Finished packs count toward your next attempt. When you reach the Vault, try `6 × 7`:

1. Choose **Try without downloading** to run the question on Sums alone. Keep the answer, even if it is wrong.
2. Choose **Add Multiplication**. From Sums, that route reuses 232.0 MB and costs another 51.7 MB. Confirm the download to cross to the **Ridge**.
3. Compare the answers side by side. Both came from Violetto on your device. There is no calculator, reference answer or automatic fallback to a larger model.

Open **Routes** to see what’s ready and what each other route would add. With an empty input, choosing a route gives you an example. With a draft or an experiment open, it keeps your question. A route describes one set of weights that worked for a set of questions. Its name says little about other questions those weights might answer.

## Follow a token back to the wall

During Explore, the browser [measures the same pass that generates each token](runtime.md). **Replay answer** slows down the observations for the visible answer. Open the map and choose **Replay from above** to see the same signals across the quarry. Neither replay runs the model again.

| Mark | What it measures |
| --- | --- |
| Volume of a stone | One scene unit³ per 14,000 compressed weight bytes. Steps, platforms and trim carry no weights. |
| Dim or pale footprint | Missing or saved here. The five vocabulary slabs fill a page at a time. |
| Heavy edge while choosing a route | This network pack is included, whether or not it is saved. Every Explore route also uses the core and all vocabulary and value pages. |
| Hairlines across the Cleft | Row addresses for the most recent 64 token positions. The newest token has a brighter line. White marks also locate the corresponding value pages. |
| Contours on an attention wall | Strength of the projected attention output (RMS), relative to the strongest layer for that token. |
| Contours on a feed-forward group | That group’s share of its layer’s squared activation. Shared output packs have no separate reading. |
| Ripple back to the writing | One measured, active face in view. Its selection, the speed and the shapes of the lines are illustrative. They do not trace a computation path or measure confidence. |

Drag sideways or use the arrow keys to look around. The map in the corner shows the ground ahead, with your position and field of view. Tap it for the entire quarry. Visiting a place changes only the view. The 1,943 stones keep their locations. The Vault groups widely shared packs; towards the far edge of the Ridge are groups that no named route uses. Placement is a reading aid, not a claim that nearby stones compute the same thing.

Tap a wall or a footprint to see its pack, route membership, size, family and any reading from the current frame. A ring locates the selected stone. **Inspect in file order** works by keyboard, including without WebGL2. Previous and Next follow the source file. Escape returns to the map button.

![Inspecting a wall in the Vault](assets/stone.png)

## Test a stone on two questions

Under the multiplication answer, choose **Experiment**. The scores come from the original search and [a later test on pairs of new questions](../research/fork/README.md). Try the suggested halving question on the same multiplication weights.

1. Ask for half of 26. Lift `a36`, the attention weights of layer 36. Violetto reruns the exact prompt with just that pack zeroed in a fresh model image. The pack stays on disk.
2. Read the first changed token. Restore the stone and check whether the original answer returns, token for token.
3. Repeat for half of 12. Did removing the same stone help or hurt? An unchanged answer on another prompt would still leave its role open.

Choose another network pack in the list or select **Test this stone** on a participating wall. A cutaway brings distant packs into view without changing their location on the map.

**Menu → My notebook** keeps observations in this tab until reload. Export a note to keep the question, route, outputs, token IDs, intervention, restoration and your words as JSON. Importing runs nothing. **Review & repeat** proposes the question and route. You must generate your own control before lifting the recorded stone.

## Guided degrees use a separate reference

**Menu → Guided degrees** (or `#degrees`) opens the original tutorial. The [eight degrees](degrees.md) share storage with Explore. Continue only downloads. The menu offers new questions and a list folded by kind. A saved question runs with the degree that introduced it, even after you add more packs.

![First guided degree in the Cleft](assets/first-visit.png)

**Walk the routes** previews the 17 sets of network packs without changing a guided question’s weights. Each includes the first degree’s network packs. Of the 1,246 others, 995 are on at least one route.

![The multiplication route in the Vault](assets/route.png)

Generation runs greedily on single-thread CPU/WASM. A short question supplies the opening of an empty answer box and allows up to 16 tokens. The worked example supplies only `Solution: ` after the closed thinking block. Degree VIII also offers long-form free input. That input reports no output IDs, so only its prompt rows show.

![A worked answer being written on the whole model](assets/writing.png)

For each of the 533 listed questions, the browser checks a digest of the prompt IDs, output IDs and text, plus a natural stop. A mismatch or a token limit is labeled. The answer you see is always the local generation.

![At degree V Violetto answers 29 multiplied by 6 with 174](assets/answered.png)

Only an exact match requests a [native recording](rebuild.md#what-a-recording-is). It measures feed-forward activity before each token, including stop. A heavier rim marks packs introduced at the question’s degree. An unavailable recording never hides an answer. The site host can identify a guided question from its recording filename. Free questions request no recording.

![A guided recording replayed from the Vault](assets/recording.png)
