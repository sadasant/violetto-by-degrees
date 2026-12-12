# Violetto by Degrees changelog

## 2026-12-12 · What the stone remembers

- We repeated all 48 layer cuts with new numbers. A different group of questions moved most in 15 layers. Names now require a clear lead on both panels. Mist gathers where individual effects differed, stairs bend between unlike layers and the ground rises with the average shift. The [field guide](docs/quarry.md) explains the scales and their limits.
- **Compare the other cliff** connects layers 0 and 46. At 46, removing attention alone moved probabilities by 1.0 point on average, the shared scales alone by 13.6 and both together by 87.4. At 0 the attention cut alone moved scores further than removing the entire layer. The [survey](research/survey/README.md) includes both panels, the separate output cuts and the controls. The weights, 17 sets and live meter did not change.
- A saved wall shows which sets share it. On attention and shared output stones, a seam follows the 24 individual effects of lifting that pack. Tap a stone to inspect the same profile. **Change the numbers** compares the two whole-layer surveys. **What changed?** compares readings from your own first prediction with and without a stone.
- The [new walkthrough](https://sadasant.github.io/violetto-by-degrees/walkthrough.html) visits all six landscapes and replays nine fresh browser runs at 60 fps. [Jump to the two stones at layer 46](https://sadasant.github.io/violetto-by-degrees/walkthrough.html#t=236). The edit changes viewpoints and shortens waits. It does not measure inference speed. The 4K edition combines high-resolution stills and type with lower-resolution WebGL motion.
- Click or tap anywhere on the poster to play. If playback fails, retry or open the selected MP4 directly. The player still waits for Play before requesting video.

## 2026-12-12 · The walkable quarry

The [quarry](https://sadasant.github.io/violetto-by-degrees/) now opens inside layer 35. You can walk all 48 layers without a download, save a single stone you find, or ask from wherever you stand. [Watch the walkthrough](https://sadasant.github.io/violetto-by-degrees/walkthrough.html) or follow the [field guide](docs/quarry.md).

### The weights stayed the same

- We used Paradigma’s Limite-1B-Violetto from the [same pinned bank](https://huggingface.co/sadasat/violetto-by-degrees/tree/ae68fb80ee7349b2f481e6585d2de99f42810f9e). No retraining, new quantization, redistribution of packs or new route masks. Each experiment changes which byte ranges the browser fills in a temporary model file.
- The quarry previews the exact prompt, the proposed set and the additional bytes it needs. You can pick a different set, try the one you have, or stop and resume. Saved weights count toward every set that uses them. The model only sees the selected set.
- The [new meter](docs/runtime.md) reads attention output and feed-forward activity while the browser generates each token. You can replay those readings in the scene or on the map, omit a selected pack, and run the same prompt again. Restoring a pack uses the saved bytes.

### The landscape now records an experiment

- We measured the full model on 24 questions, then repeated the test after each of 48 whole-layer cuts and 48 attention-only cuts. The [recipe and controls](research/survey/README.md) explain how to reproduce the [2,328 scores](site/cuts.json). Each layer and attention pack has a sheet with the before and after scores.
- The 1,344 network packs have fixed addresses. Six kinds of terrain and the map contours summarize the whole-layer survey. The broadest shifts open up the view below the stairs. Mist settles under the arches and above low water. Saving weights lowers the waterline, fills outlines and lights the stone around them.
- The map tracks walks, shows the selected subset and replays the measured activity across layers. You can inspect a destination before moving, take a shortcut or stop at the next landing. The notebook-style menus keep the quarry in sight and mark the size of a shift beside each group.

### The original experiments are still here

- [Classic](docs/classic.md) keeps the volume-scaled view, the three crossings, live readings, token comparisons and exportable notebook. The eight guided degrees still check generation against 533 references and have separate native recordings. Old `#degrees` links open that view.
- The explorers and ladder share verified packs at the same site path. **Reset progress** asks before deleting them and the walk. It keeps the application runtime. See [storage and privacy](docs/degrees.md).
- A slow frame could make the browser report that another tab had the model open. Violetto now checks whether the working file is in use before starting the timeout.
- The [film](https://huggingface.co/datasets/sadasat/violetto-by-degrees-film) has English captions and 1080p and 4K editions. [Voice by Underdog Woof](https://underdog.ai/woof), Juno, under the [non-commercial license](https://huggingface.co/LoyalAI/Underdog-Woof/blob/be702960539777fc3f698e54335276a8391b00f9/LICENSE). The quarry does not load the film while you explore.
