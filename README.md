# Violetto by Degrees

**How much of a language model do you need for the question in front of you?**

[![Play the narrated walkthrough of Violetto by Degrees](docs/assets/walkthrough.webp)](https://sadasant.github.io/violetto-by-degrees/walkthrough.html)

**[Enter the quarry](https://sadasant.github.io/violetto-by-degrees/)** · [Watch the 4:59 walkthrough](https://sadasant.github.io/violetto-by-degrees/walkthrough.html) · [4K, 1080p and captions on Hugging Face](https://huggingface.co/datasets/sadasat/violetto-by-degrees-film) · [Changelog](CHANGELOG.md)

Daniel Rodríguez and Astra 6.3 split Paradigma’s [Limite-1B-Violetto](https://paradigma.inc/blog/limite-1b-violetto/) into pieces your browser can fetch as you need them. Walk through the model’s 48 layers for free, or ask a question. Your words and operators suggest one of 17 overlapping sets of weights. You can change the set, read the exact prompt and check the cost before you download. Violetto writes the answer on your device.

**Try `1 + 1`, then `6 × 7`.** In the film the Sums weights gave us `2`, then `49`. Multiplication reused 232.0 MB, added 51.7 MB and answered `42`. The browser leaves out everything outside the chosen set, even weights you already have. Allow space for the runtime, a 670 MB temporary file and substantial RAM. Your text stays local, though [downloads can give away the topic](docs/degrees.md).

**Did a moving wall matter?** The [terrain](docs/quarry.md) comes from [experiments on the full model](research/survey/README.md). The ripples on the walls and map come from [activity measured during your own run](docs/runtime.md). After multiplication, choose **Walk to a36**. Ask for half of 26, lift that attention pack and open **What changed?** Put it back and repeat with 12. The same cut broke one answer and fixed the other.

**Why isn't layer 34 called Multiplication Ridge?** Open the map, tap 34, choose **Why Ridge?** and **Change the numbers**. The largest shift moved from products to sums. Try the same thing at 33. That ridge kept its name.

**These are experiments.** A name like “multiplication” describes the questions used to find a route. It does not describe everything those weights do or guarantee a correct answer. See [what happened on new questions](research/fork/README.md). For the original, checked experiment choose **[Guided degrees](https://sadasant.github.io/violetto-by-degrees/#degrees)**. The eight downloads start with 65.8 MB and one question: *Add zero to 6. What do you get?*

## Half a model does not know half of what the model knows

| Degree | New tested questions | New model bytes | Total (decimal MB) | Questions so far |
| --- | ---: | ---: | ---: | ---: |
| I | 1 | 65,772,574 | 65.8 | 1 |
| II | 23 | 28,640,263 | 94.4 | 24 |
| III | 56 | 65,890,029 | 160.3 | 80 |
| IV | 105 | 45,647,618 | 206.0 | 185 |
| V | 177 | 68,517,067 | 274.5 | 362 |
| VI | 111 | 36,089,230 | 310.6 | 473 |
| VII | 30 | 125,631,769 | 436.2 | 503 |
| VIII | 30, and a question of your own | 145,706,752 | 581.9 | 533 |

- **Width does not grow in step with bytes.** The first 65.8 MB, a ninth of the file, answer one question. By 274.5 MB, under half of it, 362 of the 533 are answered. The last two downloads are 271.3 MB and add 60.
- **More weights can make an answer wrong.** 16 questions the second degree answers are wrong again on the third. The page reopens each question with the weights of its own degree.
- **The sets overlap.** Of the 1,246 network packs outside the first degree, 995 are in at least one of the 17 sets and 19 are in all of them. **Walk the routes** in Guided degrees shows each set.
- **An ability rarely brings another.** Weights found for one kind of question answer that kind and little else. Where they do bring another, the larger task brings the smaller: weights for the least of three answer the smaller of two, and not the reverse.

These are measurements on one small model and 533 listed questions. [The research records](research/README.md) hold the experiments in order, with the predictions that were wrong, and [`evidence/`](evidence/README.md) says what the questions do not establish.

## Run it yourself

Python 3.10+ is the only prerequisite. From the repository root:

```sh
python3 tools/prepare.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open `http://localhost:8000` and choose a question. The weights come from a [pinned Hugging Face release](https://huggingface.co/sadasat/violetto-by-degrees/tree/ae68fb80ee7349b2f481e6585d2de99f42810f9e) when you ask for them, and each pack or whole bundle is checked against its SHA-256 before it is saved. [Run it, and check it](docs/run.md) covers phones, the preview server and the checks.

## Guides

| When you want to | Read |
| --- | --- |
| **Understand the drawing** | [Field guide](docs/quarry.md): read the terrain, follow a token and try a cut |
| **Compare tokens or export a notebook entry** | [Classic explorer and guided degrees](docs/classic.md) |
| **Check the terrain against the measurements** | [Survey recipe, scores and controls](research/survey/README.md) |
| **Know what a download costs** | [What a degree brings, and where it is kept](docs/degrees.md): the counts, storage, and what the network sees |
| **Run or test it** | [Run it, and check it](docs/run.md) |
| **Verify a number** | [Rebuild the bank, or a recording](docs/rebuild.md) from the source model file, byte for byte |
| **See how it was found** | [The research records](research/README.md), starting with [the ladder](research/ladder/README.md) and [an essay for a reader who has never opened a model](research/ladder/essay.md) |

## What is in the repository

| Path | What it holds |
| --- | --- |
| [`site/`](site/) | The whole published page: static files, the questions, the routes, the index of weight bundles, and one recording per question |
| [`recipe/`](recipe/) | How the source model file is cut: the byte ranges of every pack, and the packs each degree adds |
| [`evidence/`](evidence/) | Questions and answers as measured |
| [`research/`](research/) | Every experiment, with its scripts and result files |
| [`tools/`](tools/) | Prepare the runtime, rebuild the bank, and check the quarry |
| [`docs/`](docs/) | The guides above and [the script that captures the Classic views](docs/assets/capture.mjs) |

## Checked

Every pull request checks the catalog against the recipe, the questions against their recordings, the first-load budget and the layout. Changes to `site/` also exercise the downloader, two different first visits, offline experiments and the original eight degrees with real weights in Chromium. A push to `main` that changes the site publishes it to GitHub Pages.

## License and credits

The project’s original code, documentation and research materials are available under the [MIT License](LICENSE). The film includes synthesized narration by Juno. [Voice by Underdog Woof](https://underdog.ai/woof), under the [Underdog Non-Commercial License](https://huggingface.co/LoyalAI/Underdog-Woof/blob/be702960539777fc3f698e54335276a8391b00f9/LICENSE). The voice audio is separate from the MIT release.

Model: Paradigma. GGUF quantization: mradermacher. Weight distribution: [Apache 2.0](site/assets/MODEL-LICENSE); the [distribution notice](site/assets/MODEL-NOTICE) identifies the original revisions, technical report and packaging changes. The Hub release includes only model bundles, index and documentation. The browser backend is [wllama](https://github.com/ngxson/wllama), built on llama.cpp; see the separate [wllama](site/assets/WLLAMA-LICENSE) and [llama.cpp](site/assets/LLAMA-CPP-LICENSE) MIT notices. The quarry’s handwriting font, Nothing You Could Do, has its own [SIL Open Font License](site/assets/OFL-Nothing-You-Could-Do.txt). There is no prerecorded answer.
