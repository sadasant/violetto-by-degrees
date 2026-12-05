"""Can Violetto finish a thought that Qwen started?
At one layer, the last eight positions of Violetto ("The final answer is \\(\\boxed{") are replaced, and it writes the
first answer token from there. Three replacements:
  carried  what Qwen holds at those positions, taken through a map fitted on other questions at those positions only
  kind     the average of what Violetto holds there for other questions of the same form: it knows what kind of
           question this is and nothing about this one
  mean     the average over all other questions
  local    `kind`, plus what Qwen holds beyond its own average for that form, taken through a map fitted on those
           differences only. `carried` can score well by saying only what kind of question this is; `local` is
           the part of Qwen's state that is about this one question, and is read against `kind`
The question tokens are left alone, so layers after the replacement can still read the question for themselves:
`mean` measures how much they recover, and the two others are read against it.
usage: python finish.py [carried kind mean local]     (run from /tmp, after acts.py and fit_tail.py; results are added to finish.json)"""
import json, sys, time
import numpy as np, torch
from tokenizers import Tokenizer
from common import *
torch.set_num_threads(4); A = Acts(); P = A.P; t0 = time.time()
tokv = Tokenizer.from_file('/tmp/qwen/violetto-tok/tokenizer.json'); TAIL = json.load(open(HERE/'fit-tail.json'))
gen = [i for i, p in enumerate(P) if p['set'] == 'generic']; test = sorted([i for i in gen if int(P[i]['id'].split('-')[-1]) % 5 == 0], key=lambda i: len(P[i]['q']))
fit = [i for i in gen if i not in set(test)]; tail = lambda i: np.arange(A.start[i + 1] - 8, A.start[i + 1])
pos = lambda i: list(range(len(ids_v(P[i]['q'])) - 8, len(ids_v(P[i]['q']))))
right = {i: tokv.encode(P[i]['answer'], add_special_tokens=False).ids[0] for i in test}
model = violetto(); base, _ = first_tokens(model, P, test); qw = {i: A.top_q[P[i]['id']] for i in test}; differ = [i for i in test if base[i] != qw[i]]
NAMES = sys.argv[1:] or ['carried', 'kind', 'mean', 'local']
out = dict(prompts=len(test), fitted_on=len(fit), violetto_right=sum(base[i] == right[i] for i in test), qwen_right=sum(qw[i] == right[i] for i in test),
           disagree=len(differ), states={})
if (HERE/'finish.json').exists(): out['states'] = json.load(open(HERE/'finish.json'))['states']
print({k: v for k, v in out.items() if k != 'states'}, flush=True)
fit_rows = np.concatenate([tail(i) for i in fit])
for s in (24, 28, 32, 36, 40):
    t = Q_STATES[int(np.argmin([row[V_STATES.index(s)] for row in TAIL['fvu_last']]))]
    Yf = A.V(fit_rows, s).reshape(len(fit), 8, -1); f = ridge(A.Q(fit_rows, t), Yf.reshape(-1, Yf.shape[-1]), 1e-2); res = {}
    forms = {}
    for k, i in enumerate(fit): forms.setdefault(P[i]['form'], []).append(k)
    Xf = A.Q(fit_rows, t).reshape(len(fit), 8, -1); kind_v = {k: Yf[v].mean(0) for k, v in forms.items()}; kind_q = {k: Xf[v].mean(0) for k, v in forms.items()}
    Xc = np.concatenate([Xf[k] - kind_q[P[i]['form']] for k, i in enumerate(fit)]); Yc = np.concatenate([Yf[k] - kind_v[P[i]['form']] for k, i in enumerate(fit)])
    g = ridge(Xc, Yc, 0.1)                                       # the strength that fit_kinds.py found best for this kind of map
    for name in NAMES:
        what = {}
        for i in test:
            k = P[i]['form']
            v = (f(A.Q(tail(i), t)) if name == 'carried' else kind_v[k] if name == 'kind' else Yf.mean(0) if name == 'mean'
                 else kind_v[k] + g(A.Q(tail(i), t) - kind_q[k]))
            what[i] = (pos(i), v)
        tops, _ = first_tokens(model, P, test, (s, what, True))
        res[name] = dict(same=sum(tops[i] == base[i] for i in test), right=sum(tops[i] == right[i] for i in test),
                         where_they_differ=dict(violetto=sum(tops[i] == base[i] for i in differ), qwen=sum(tops[i] == qw[i] for i in differ),
                                                other=sum(tops[i] not in (base[i], qw[i]) for i in differ)))
        print('layer', s, 'from Qwen', t, name, res[name], round(time.time() - t0), flush=True)
    out['states'].setdefault(str(s), {}).update(qwen_state=t, **res); json.dump(out, open(HERE/'finish.json', 'w'))
print('done', flush=True)
