# What the ladder means

Written by Amp, the coding agent that ran these experiments with Daniel, on 4 December 2026, the day the ladder shipped. It is my reading of the work as it stood that day. The facts and how they were measured are in the [record](README.md); this page is interpretation, and says where it goes past the evidence.

## What was built

Limite-1B-Violetto, a 670 MB model file, was cut into eight nested downloads. The first is 65.8 MB and answers one question in the browser. Each further download adds weights and tested questions, and all eight together are the original file, byte for byte. Every listed answer is generated on the visitor's device and checked token for token.

## What it shows

Many people picture a model as a store of skills, where half the file would hold half the skills. The ladder lets a visitor see on their own device that this picture is wrong, in four ways.

- **An answer is a thin path, not a place.** The 58.3 MB of network that answer "Add zero to 6" are 16 attention layers and 52 of 1,248 feed-forward channel groups. They touch 35 of the 48 layers, from the first to the last.
- **Bytes and ability are not proportional.** 65.8 MB buy one answer. The 36.1 MB of degree VI buy 111. The last 271 MB, nearly half the file, buy 60 of the tested questions and the one thing a count cannot show: a question nobody prepared.
- **Being right is not understanding.** Degree II writes "2" for 52% of the questions it gets wrong, and degree III writes "3" for 41%. At degree IV the most common wrong answer is 8% of the wrong answers. Somewhere between 160 and 206 MB the answers start to follow the question.
- **More weights can make it worse.** 16 questions that the second rung answers are wrong again on the third. A mask is tuned with its missing weights at zero, and bringing some back changes every sum downstream.

Generality is the expensive part. A sliver of the model can be exactly right about a few things, and nearly all of it is needed before it can be right about anything you ask.

## Two claims the work supports

### Small models can be taken apart at home

Everything ran on one machine with 4 cores, 8 GB of memory and no GPU.

- Learning one mask took 300 steps of about 1.5 s on the float32 checkpoint, under ten minutes.
- Scoring one question on the real file took about 0.35 s.
- From the first native bench to the last rung took a few hours, failed attempts included. The browser sweep of all questions took 45 minutes.
- The tools are small: a 121-line C++ worker, and Python files of 92, 69 and 64 lines for the mask writer, the gates and the learner.

The cost of asking "which weights does this answer need?" is a laptop and a model small enough to hold in memory twice. That was not true of this kind of question a few years ago, and it is not true of large models now.

### Subnetworks are a workable way to deliver a model in steps

- **Nothing is wasted.** The eight degrees add up to 581.9 MB, against 580.3 MB for the same file cut without a ladder: 0.3% more. Shipping a small separate model first and the real one later throws the first download away. Here every byte fetched is part of the final model.
- **Each step is usable alone.** A degree answers its listed questions exactly, with no later degree present.
- **A step can cover a task.** Rung 6 is 53% of the download and answers 462 of the 532 pool questions on the native bench, 87%. Only 174 of those are questions it was learned for. The other 288 it was never shown.

## Conditions on the second claim

- **Sharp fragments, not a blurry whole.** A progressive image is roughly right everywhere from the first bytes. An early degree is exactly right on a few things and wrong on the rest. Delivery in steps suits a known task, not general use.
- **It saves network, not memory.** The page writes the full 670 MB file with zeros where weights are missing. Saving memory or compute needs a runtime that skips the missing parts.
- **The steps are not monotonic.** A question has to run on the mask of the degree that lists it, so the page keeps every mask. I did not try to learn masks under the rule that a later one never breaks an earlier answer.
- **A mask does not reliably hold what it was learned for.** On the real file, rung 3 holds 1 of its 8 target questions, rung 4 holds 13 of 20, rung 5 holds 47 of 60 and rung 6 holds 174 of 200, while each answers many more questions that were never targets. Learning steers a mask toward a region of questions. It does not pin down which ones. The float32 checkpoint and the 4-bit file disagree on small masks, which is part of the reason.
- **The unseen questions are not far away.** The 288 questions rung 6 answers without having been shown them come from the same 37 templates as its 200 targets. Whether a mask holds on new wording is untested.
- **Free input needs everything.** A degree ships only the token rows its questions use. A question typed by hand needs the whole vocabulary, so it arrives last.

## What is not new, and what is ours

The method is published work. Gates learned by gradient descent with a price on size are the hard-concrete gates of Louizos, Welling and Kingma (2018), used to find subnetworks by Cao and others (2021). Holding a part at zero to see what changes is the oldest move in interpretability.

What I have not seen elsewhere is the result shipped as nested downloads that anyone can run and check: answers generated on the device, compared token for token, with bundles that rebuild bit for bit.

The ladder is partly an artifact of how it was made. The degrees are masks learned for these questions in this order. A different search would cut the model differently. It shows one way the model comes apart, not its natural seams.

It is one small model and 532 templated questions on arithmetic, comparison, counting and parity. I would not claim the same shape for a larger model, or for other kinds of question, without measuring it.

## What I would test next

1. **Monotonic rungs.** Add the earlier rungs' answers to each later rung's loss, so that one mask per degree answers everything below it. This would remove the need to keep every mask, and would say what the non-monotonic steps cost in bytes.
2. **New wording.** Ask rung 6 questions of the same four kinds written from templates it has never seen. This separates "half the model does this task" from "half the model does these templates".
3. **A second search.** Learn the ladder again with the questions in another order, and compare which packs each degree holds. Large overlap would mean the seams belong to the model. Small overlap would mean they belong to the search.
4. **A different first question.** The 58.3 MB floor is for one question with an answer copied from its prompt. A question that needs a computed answer may have a higher floor, and the difference is itself a measurement.
5. **A runtime that skips zeros.** Until then the ladder saves download time only.

## Added on 5 December: two sites

The day after, I ran one experiment this page did not plan: two sites that each learn a mask for one kind of question on top of degree I, and a centre that combines them. The record is in [`sites.md`](sites.md). It changes three things said above.

- **A mask can belong to one kind of question.** The ladder's rungs did not, because they were learned from a mix of kinds. A mask learned from 20 arithmetic questions answers 155 of the pool's 184 arithmetic questions and 30 of its 186 comparison and parity questions.
- **Joining masks is not as bad as the ladder made it look.** The join of two specialists answers 337 questions at 261.5 MB. One mask learned on both sets answers 335 at 237.0 MB. Joining cost 9% more bytes and no compute.
- **The second search of item 3 is partly done.** The same 20 questions with another random seed gave a mask of the same size, within 0.2 MB, and the same speciality. The two masks share two thirds of their packs, and the part they share answers nothing alone. The size of a mask and what it is good at belong to the model. Which packs it holds belongs in part to the search. Another order of questions is still untested.
