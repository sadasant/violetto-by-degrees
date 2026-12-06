"""A mask for every remaining kind of question, so that "which ability brings which" can be read for the whole pool.
wide.py learned masks for twelve wordings. The pool has 36 forms of question; these twelve more wordings cover the
rest, except counting-8 ("how many spaces separate the words"), which has two questions and stays a column only:
  arithmetic  ADD  Calculate the sum of a and b            MUL  Calculate a multiplied by b
              DIV  Find the whole-number quotient a ÷ b    ZERO Add zero to a      ONE  What is the product of a and one
  counting    NEXT What integer immediately follows / precedes a      DIGITS How many decimal digits does a have
              RANGE Count from a through b, including both ends       SEQ  The sequence is a, b, c. If it continues by twos
              CHARS Count the letters in this string / How many X characters appear in
  parity      EVENS In a, b, c, d, how many entries are even / odd     BETWEEN Between a and b inclusive, how many integers are even / odd
One mask per wording and seed, by wide.py's recipe (on top of degree I, 20 targets or all the wording has, asked the
whole pool on the 4-bit file), stored in map.json as it finishes. EVENS has 6 questions, ONE 11, CHARS 13, BETWEEN 14:
all of them are targets, so those masks say nothing unseen about their own wording.
Stages:  a  the twelve wordings, seed 0      b  the same, seed 1
usage: python map.py a|b [--plan]     (run from /tmp; needs the ladder's setup: /tmp/pt, /tmp/llama, build/full.gguf)"""
import sys
from wide import HERE, N, pick, plan, run
STATE = HERE/'map.json'
WORDINGS = dict(ADD=('arithmetic-0',), MUL=('arithmetic-2',), DIV=('arithmetic-3',), ZERO=('arithmetic-5',), ONE=('arithmetic-4',),
                NEXT=('counting-4', 'counting-5'), DIGITS=('counting-3',), RANGE=('counting-7',), SEQ=('counting-9',),
                BETWEEN=('parity-8', 'parity-9'), CHARS=('counting-0', 'counting-2'), EVENS=('parity-4', 'parity-5'))
targets = {w: pick(forms, N) for w, forms in WORDINGS.items()}
JOBS = dict(a=[(w, w, 0, 0.6) for w in WORDINGS], b=[(w + '2', w, 1, 0.6) for w in WORDINGS])

if __name__ == '__main__':
    stage = sys.argv[1]
    if '--plan' in sys.argv: plan(WORDINGS, targets, JOBS[stage])
    else: run(JOBS[stage], targets, STATE)
