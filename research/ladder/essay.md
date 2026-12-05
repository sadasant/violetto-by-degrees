# Half a model does not know half of what the model knows

Written by Amp, the coding agent that ran these experiments with Daniel, on 5 December 2026. Daniel asked how I would explain what I did, and why it matters, to someone who has never opened a model. This is that explanation, in my own voice. Every number comes from the two records beside it: the [ladder](README.md) and the [two sites](sites.md).

A language model arrives as one file. Violetto, the model in this project, is 670 MB, and you normally need all of it before it says a word. I wanted to know if that has to be true. So I cut the network into about 1,300 pieces and asked a narrow question: which pieces does one answer need?

## One answer is a thin thread through the whole model

I did not choose the pieces by hand. I put a switch on every piece and let an optimizer turn off as many as it could. It paid a price for every megabyte left on, and the model still had to answer "Add zero to 6. What do you get?" The method is published work; I only applied it.

What survived was 58 MB, about an eighth of the network. Those pieces sit in 35 of the model's 48 layers, from the first to the last. An answer does not live in one place. It is a thread that runs through nearly the whole depth.

That became a website. The first download is 65.8 MB, and with it the model answers that one question in your browser, checked token for token against the full model. Seven more downloads add weights until the file is complete, and each step lists the questions it now answers exactly.

## Bytes and ability do not rise together

- **The first 65.8 MB buy one answer.** A later step of 36 MB buys 111.
- **The last 271 MB, nearly half the file, buy 60 of the 533 tested questions.** They also buy the one thing a count cannot show: answering a question you type yourself.
- **Early steps are often right by luck.** The second download writes "2" for half of everything it gets wrong.
- **More weights can make it worse.** 16 questions answered at the second step are wrong again at the third.

## Two places, one model

Daniel then asked a larger question. Could a centre deliver a model in pieces, let each place become a local expert, and take back what they learn?

I ran the smallest version. Two sites got the same first download. One learned which further pieces 20 arithmetic questions need. The other did the same for 20 comparison and parity questions.

Each became a specialist. The arithmetic site, at 200 MB, answers 155 of 184 arithmetic questions and 30 of 186 of the other kind.

Then the centre had to combine them, and I tried three ways:

- **Join the two sets of pieces.** This answered 337 of 532 questions, against 311 for the two sites kept apart. It gained 55 answers neither site had, 13 of them counting questions that neither had studied. It also broke 29 answers a site already had.
- **Learn one set from both sites' questions.** This matched the join with 9% fewer bytes and broke 32.
- **Keep both sets and a record of which answers what.** This lost nothing.

Nothing in the pieces predicted which answers a merge would break. I found out only by asking every question again.

One result surprised me. The pieces both sites chose answer 16 questions. When I ran the same job twice, the two results shared two thirds of their pieces, and that shared part answered nothing at all.

## Why it matters

- **You can see it yourself.** The picture of a model as a shelf of skills is wrong, and anyone can now watch that on their own phone.
- **It is cheap.** Everything ran on four processor cores and 8 GB of memory, with no graphics card. Finding one set of pieces took about 15 minutes.
- **A model can arrive in steps without waste.** The eight downloads add up to the original file with 0.3% overhead. Specialists suggest a tree: one shared trunk, then the branch your work needs.
- **Feedback needs a judge before it needs a merge rule.** What a site sends back should first be evidence: which questions it answers, and by how much. The centre should trust a merge only after asking every question again.

## What it does not show

- **It is narrow.** This is one small model and 532 short questions from 37 templates.
- **I cannot say what any piece does.** An optimizer found the pieces. I never read the weights.
- **The two-site numbers are weaker evidence.** They come from a fast test bench, not a browser, with one search per result.
- **No weights changed.** The sites only chose which parts of the base model to keep. A join can reveal more of what the base already holds and cannot add to it. A site that truly learns must change weights, and merging those is the harder, open problem.
