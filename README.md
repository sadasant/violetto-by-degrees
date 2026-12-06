# Violetto by Degrees

**A language model you download a piece at a time. Each piece answers more questions, in your browser.**

[![The quarry at the fifth of eight downloads, 274.5 MB of 581.9. Violetto has written 174 for “Calculate 29 multiplied by 6.” Hairlines on the tallest stones mark the vocabulary rows the answer used, packs not yet downloaded stand in outline, and the menu offers three more kinds of question and the next download](docs/assets/answered.png)](https://sadasant.github.io/violetto-by-degrees/)

A language model arrives as one file, and you normally need all of it before it says a word. Here Paradigma’s [Limite-1B-Violetto](https://paradigma.inc/blog/limite-1b-violetto/) is cut into eight nested downloads. The first is 65.8 MB and answers one question: *Add zero to 6. What do you get?* Each further download adds weights and answers more, until the whole model is on your device and you can write a question of your own.

Every answer is generated on your device, and every listed answer is checked token for token against a reference. Nothing on a server generates an answer, and nothing downloads until you choose it.

The page draws the model file as a quarry. Every pack of weights is a stone whose volume is its bytes. A stone that is not on your device stands in outline, and rises when its download is verified.

**[Open the quarry](https://sadasant.github.io/violetto-by-degrees/).** It needs no install or account. The first question costs a 65.8 MB download plus the runtime, and room for one 670 MB temporary file.

<p align="center">
  <img alt="A first visit on a phone, in real time: the first question is asked, 65.8 MB of stones rise, Violetto writes 6, a second download adds 23 questions, and it answers which prime is even" src="docs/assets/first-question.gif" width="300"><br>
  <sub>Forty seconds, unedited: real downloads and real inference. Recorded without a GPU, so the motion is coarser than on a phone.</sub>
</p>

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
- **No part of the file belongs to a kind of question.** For 17 kinds, such as sums, there is a set of packs that answers the kind with the rest of the network absent. The sets overlap everywhere: of the 1,246 packs outside the first degree, 995 are in at least one set and 19 are in all of them. **Walk the routes** on the page shows each set.
- **An ability rarely brings another.** Weights found for one kind of question answer that kind and little else. Where they do bring another, the larger task brings the smaller: weights for the least of three answer the smaller of two, and not the reverse.

These are measurements on one small model and 533 short questions. [The research records](research/README.md) hold all 21 experiments in order, with the predictions that were wrong, and [`evidence/`](evidence/README.md) says what the questions do not establish.

## Run it yourself

Python 3.10+ is the only prerequisite. From the repository root:

```sh
python3 tools/prepare.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open `http://localhost:8000` and choose a question. The weights come from a [pinned Hugging Face release](https://huggingface.co/sadasat/violetto-by-degrees/tree/ae68fb80ee7349b2f481e6585d2de99f42810f9e) when you ask for them, and each file is checked against its SHA-256 before it is saved. [Run it, and check it](docs/run.md) covers phones, the preview server and the three checks.

## Guides

| When you want to | Read |
| --- | --- |
| **Understand the drawing** | [Read the quarry](docs/quarry.md): what a stone, a hairline, a silver band and a route each mean, and what they do not |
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
| [`tools/`](tools/) | Prepare the runtime, rebuild the bank, and the three checks |
| [`docs/`](docs/) | The guides above, and the pictures on this page with [the script that takes them](docs/assets/capture.mjs) |

## Checked

Every pull request runs `tools/data-check.py`, which holds the published index, the recipe, the questions, their recordings and the numbers in the page’s field notes to one another, and `tools/load-check.mjs`, which opens the page as a first-time and a returning visitor and rejects any request for weights, the runtime or a recording, a first load over its byte budget, and a new question, **Continue**, the list or the routes falling under the fold at any of six window sizes on any degree. A change to `site/` also runs `tools/browser-check.mjs`: real inference in Chromium through all eight degrees, from the pinned release. A push to `main` that changes the site publishes it to GitHub Pages.

## License and credits

The project’s original code, documentation and research materials are available under the [MIT License](LICENSE). The third-party model, runtime and font keep their separate licenses below.

Model: Paradigma. GGUF quantization: mradermacher. Weight distribution: [Apache 2.0](site/assets/MODEL-LICENSE); the [distribution notice](site/assets/MODEL-NOTICE) identifies the original revisions, technical report and packaging changes. The Hub release includes only model bundles, index and documentation. The browser backend is [wllama](https://github.com/ngxson/wllama), built on llama.cpp; see the separate [wllama](site/assets/WLLAMA-LICENSE) and [llama.cpp](site/assets/LLAMA-CPP-LICENSE) MIT notices. The quarry’s handwriting font, Nothing You Could Do, has its own [SIL Open Font License](site/assets/OFL-Nothing-You-Could-Do.txt). There is no prerecorded answer.
