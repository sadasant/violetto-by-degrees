"""Record what each model holds at every paired position of every prompt, and the first answer token it would give.
Both models read the same tokens (Qwen without the think block), so row k of one file is the same token of the
same prompt as row k of the other.
usage: python acts.py v|q [limit]     (run from /tmp; one model at a time: the orb has 8 GB)"""
import json, sys, time
import numpy as np, torch
from common import *
which = sys.argv[1]; P = prompts(); limit = int(sys.argv[2]) if len(sys.argv) > 2 else len(P); P = P[:limit]
WORK.mkdir(exist_ok=True); torch.set_num_threads(4)
if (WORK/('acts-%s.json' % which)).exists(): sys.exit('already recorded: delete %s to record again' % (WORK/('acts-%s.*' % which)))   # a supervised service restarts when it ends
start = np.cumsum([0] + [len(p['q']) + 13 for p in P])
model, states, key, rows = (violetto(), V_STATES, ids_v, rows_v) if which == 'v' else (qwen(), Q_STATES, ids_q, rows_q)
width = model.config.hidden_size
out = np.lib.format.open_memmap(WORK/('acts-%s.npy' % which), 'w+', np.float32, (int(start[-1]), len(states), width))
top = {}; peak = 0.0; t0 = time.time(); done = 0
with torch.no_grad():
    for idx, ids, lens in batches(P, key, 16):
        ends = torch.tensor(lens) - 1; x = torch.from_numpy(ids)
        if which == 'v':                                                           # the head only where the answer starts: it is a fifth of the time
            r = model.model(input_ids=x, output_hidden_states=True, use_cache=False, return_dict=True)
            logits = model._softcapped_logits(r.last_hidden_state[torch.arange(len(idx)), ends])
        else:
            r = model(input_ids=x, output_hidden_states=True, use_cache=False); logits = r.logits[torch.arange(len(idx)), ends]
        h = torch.stack([r.hidden_states[s] for s in states], 2)                   # batch, position, state, width
        for b, i in enumerate(idx):
            a = h[b, rows(len(P[i]['q']))]; peak = max(peak, a.abs().max().item())
            out[start[i]:start[i + 1]] = a.numpy()                                  # float32: Violetto's values reach 145,000, past what float16 holds
            top[P[i]['id']] = int(logits[b].argmax())
        done += len(idx); print(done, round(time.time() - t0), flush=True)
out.flush(); json.dump(dict(start=start.tolist(), top=top, peak=peak, states=states), open(WORK/('acts-%s.json' % which), 'w'))
print('done', which, out.shape, 'largest value', round(peak, 1), flush=True)
