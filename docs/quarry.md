# Read the quarry

The page is one drawing of one model file. This is what each mark on it means, and what it does not.

The site root and `quarry.html` open the same explorer. Try `1 + 1`. As you type, the stones on the sums route brighten and the line below your question shows what it would cost. **Ask** shows the wording Violetto will read and asks permission before downloading any new weights. If the suggested route is already here, **Ask** runs it immediately.

Now type `6 × 7`. The multiplication route can reuse 232.0 MB from sums and needs 51.7 MB more. **Try without downloading** asks the question on a saved route instead. Choose **Try Multiplication** under that answer to see the cost again and ask the same question with different weights.

Open **Routes** to see what’s ready and what each other route would add. With an empty question, choosing a route brings up an example. With a question, it keeps your wording.

## Conduct an experiment

1. **Ask a question.** Words and operators suggest a set of weights. If nothing matches, the page offers a route already here or the whole model. The model gets a short-answer prefix and up to 16 tokens. There is no calculator, reference answer or fallback to a larger model. A partial or nonsensical answer stays visible.
2. **Choose Experiment** under the answer. The scores describe the route on its own topic in the original search and in [a later test on pairs of new questions](../research/fork/README.md).
3. **Lift a stone.** Choose a network pack from the list. You can also tap a participating stone and choose **Test this stone**. The white ring on the map locates it even behind other stones. **Lift & rerun** zeroes just that pack in a fresh model image. The page compares the actual generated token IDs. **Restore & rerun** repeats the original control. A difference tells you about this question on this route, with this intervention. A match does not mean the pack does nothing.
4. **Cross over.** Some routes offer a question of another kind on the same weights. Try half of 26 on the multiplication route, then half of 12. Lift `a36` and restore it on each. Does it help both questions? **Change route** keeps the question fixed instead.
5. **Open Menu, then My notebook.** The notebook lives in this tab until reload. Choose a run, write what you noticed and export it to keep or share it. The JSON includes that question, the route, the outputs and token IDs, any intervention and restoration, and your words. Importing a file runs nothing. **Review & repeat** proposes the same route and question. You must generate your own control before lifting the recorded stone. File observations never supply an answer.

**Menu → Guided degrees** (or `#degrees`) opens the original tutorial pictured below. The menu offers new questions and **Continue**, with what the next degree costs and how many questions it adds. Continue only downloads. A saved question costs no new weights. Degree VIII adds long-form input. You can switch back to exploration without losing downloaded packs.

![Guided degree V: Violetto answers 29 multiplied by 6 with 174. Hairlines on the tallest stones mark vocabulary rows the answer used.](assets/answered.png)

## A stone is a pack of weights

The geometry measures **compressed weight bytes, not activations**. Packs in first source-offset order are split near half the cumulative byte size. The top divisions form two banks along an aisle; each bank is recursively cut on its longest axis. Every cuboid has a permanent position and a volume of one scene unit³ per 50,000 bytes. Only placement and pencil marks are illustrative. Stones rise as new packs are verified and saved after you choose a download. Reloading restores saved stones in place without replaying the rise. Without WebGL2 the tutorial, the map and the numeric ledger still work.

**The dark is the rest of the model.** A stone that is not on this device yet stands in faint outline at its permanent position, so a first visit shows all 1,943 and each degree fills more of them in. A stone rises into its outline. Nothing is drawn beyond the model: there is no scenery, and past the last pack is black, except while a route shows or the quarry walks by. The ledger’s silver rule and the text under it both count saved bytes.

![A first visit: no weights are here, and every one of the 1,943 packs stands in outline](assets/first-visit.png)

## The page around the stones

**Words stand on open ground, and the ground holds still.** The camera uses a shifted lens, so every stone stays upright while the nearest stones meet the floor just above the text. In Explore the same thin line under the question tracks download progress. Long questions and experiments scroll beneath the stones.

**In Guided degrees**, the legend names the marks on screen at that moment: outlines before a download, rising stones during it, the prompt’s rows while Violetto reads, the bright row while it writes, and the recorded bands during a replay. Only listed questions have a reference or recording. The page names a difference from the reference or a token limit.

**The map** in the corner is the same layout from straight above, with the far end to the right. Packs that are not here are dim; stones are lighter the higher their top face stands; the vocabulary slabs and pages this answer has read are white. The dot is the camera and its two lines are the edges of the large view. It is drawn on a 2D canvas, so it still follows every saved pack without WebGL2.

## Ask a stone what it holds

**Any stone can be asked what it holds.** Tap a stone in the 3D view, or tap the map in Explore to start at the first pack. The sheet gives its kind, its place among the 1,943, one sentence on what it holds, its size, the degree that introduces it, whether it is on this device and what it downloads with. While the sheet is open the quarry keeps that stone and its family lit and the rest stand back; the map marks the same family and rings the stone. A family is one layer’s 26 feed-forward channel groups with the part they share, all 48 attention packs, the five vocabulary slabs or the 593 value-embedding pages. While an answer’s marks show, the sheet adds that stone’s own: its share of its layer’s recorded activation in the frame on screen, its marked rows, or that its page was read. Previous and Next follow source-file order, even without WebGL2. Escape or Back returns focus to **Inspect a stone**.

![A feed-forward stone chosen: its sheet lies over the text, its family stays lit and the rest stand back](assets/stone.png)

## Kinds of question, and routes

**Questions come by kind.** Each listed question has one of 28 kinds, such as sums or least or greatest of three (`research/ladder/export.py` names them). The menu offers up to three questions of different kinds, the caption says which kinds are mostly here at this degree, and the full list is folded by kind.

**Walk the routes** gives a heavier edge to one set of the network’s packs that answered a kind with every other network pack absent (`research/defrag/routes.py` writes the 17 routes to `site/routes.json`). In Guided degrees this is a view only: a listed question always runs on its original degree. In Explore the highlighted network plus the core and all vocabulary and value pages actually run. Every route includes the first degree’s network packs; of the 1,246 others, 995 are on at least one route. While a route shows the quarry repeats down the aisle, each repeat with the next route, and Next and Previous walk one length of it. Asking a guided question of a different kind than the last walks one length as well, past that kind’s route when it has one.

![Walk the routes: the stones of one route for multiplication keep a heavier edge, the rest stand back, and the quarry repeats down the aisle](assets/route.png)

## While Violetto answers

Generation runs greedy on single-thread CPU/WASM with the complete 151,680-token vocabulary. A short question supplies the opening of an empty answer box; the worked example supplies only `Solution: ` after the closed thinking block. For menu questions the browser hashes its prompt IDs, output IDs and generated text and checks the natural stop. A mismatch is labeled; the visitor always sees the local generation. No target token or activation trace goes into inference.

**Live writing** replaces the headline with the newest line of local output. The five tallest stones are the vocabulary: `token_embd` in five column slices, with one row for each token at the same height in each. The rows arrive as 593 pages of 256, so a slab is solid only at the heights of the pages that are here. [Violetto’s decode graph](https://github.com/ggml-org/llama.cpp/blob/0b51bb2/src/models/limite.cpp) reads those rows for every input token, and, because the file has no separate output matrix, picks every output token from them too. Hairlines mark the rows the prompt and the answer have used; a brighter one, with another just above and below it, and the dotted leader mark the token just written. Each comes in gradually. The same graph reads `value_embd[token ID]`, so each token read also lights its pack `v⌊ID / 256⌋` when that pack is present. These marks are row addresses, not influence on the next token. Stones that carry none are drawn at half tone so the marks stand out. The prompt’s rows appear together because the runtime reads the prompt as a batch. Only the long-form free input at degree VIII reports no IDs for what it writes, so it marks just the prompt’s rows.

![The worked answer being written on the whole model: hairlines on the vocabulary slabs mark the rows read so far, and the dotted leader runs from the writing to the row of the token just written](assets/writing.png)

## After an exact answer

**Survey contours** appear only after an exact match. For each token, wider silver bands on a feed-forward stone mean its channel group held a larger share of that layer’s squared activation in a native recording. Bands travel in opposite directions for gains and losses; the motion and spacing of the lines are illustrative, not timing or connections between groups. The fixed silver rim marks packs introduced at the question’s degree, even if they were already on disk. A saved question keeps its original mask. Later-degree stones stay unmarked. During the replay the heavier row on the vocabulary slabs is the token each frame comes just before. Bands fade out behind the signature so it stays readable; that fade says nothing about those stones.

All 533 listed questions have recordings, each made on the weights of its own degree. Only the matching file is requested, after generation, so the site host can infer which menu question was asked from that filename. Replay it without running the model again, or start the next question immediately. An unavailable recording never hides an answer. Free questions have no reference contours and request no recording.

![The recording of an exact answer replayed: silver bands on the feed-forward stones show recorded activity before the third of six tokens](assets/recording.png)
