"""Shared by the Qwen-to-Violetto experiments: the prompt both models read, the layers that are recorded, and the loaders."""
import json, sys
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent
WORK = Path('/tmp/transfer')                                   # activations: large, rebuilt by acts.py
QWEN = '/tmp/qwen/model'                                       # Qwen/Qwen2.5-0.5B-Instruct at 7ae5576, the Librarian's base
SYSTEM = [151643,151644,8948,198,2610,525,264,10950,17847,624,5501,2874,3019,553,3019,11,323,2182,697,1590,4226,2878,1124,79075,46391,151645,198,151644,872,198]
TURN = [151645,198,151644,77091,198]                           # <|im_end|>\n<|im_start|>assistant\n
THINK = [151665,198,151666,271]                                # <think>\n</think>\n\n : the two tokens Qwen does not have
ANSWER = [785,1590,4226,374,1124,11520,79075,90]               # The final answer is \(\boxed{
PAD = 151643
V_STATES = list(range(4, 48, 4))                               # Violetto: the residual entering layers 4, 8, ... 44 (of 48)
Q_STATES = [0] + list(range(2, 24, 2))                         # Qwen: its token embeddings (0: no context yet), then the residual entering layers 2, 4, ... 22 (of 24)

def ids_v(q): return SYSTEM + q + TURN + THINK + ANSWER       # what Violetto reads
def ids_q(q): return SYSTEM + q + TURN + ANSWER               # what Qwen reads: the same tokens without the think block
def rows_v(n): return list(range(30, 30 + n + 5)) + list(range(30 + n + 9, 30 + n + 17))   # positions paired with rows_q
def rows_q(n): return list(range(30, 30 + n + 13))             # every position after the shared system prompt

def prompts(): return json.load(open(HERE/"prompts.json"))["prompts"]

def violetto():
    sys.path.insert(0, str(HERE.parent/'ladder'))
    from gates import load
    return load()

def qwen():
    import torch
    from transformers import AutoModelForCausalLM
    return AutoModelForCausalLM.from_pretrained(QWEN, dtype=torch.float32).eval()

def batches(P, key, size):
    """Prompts of similar length together, padded on the right: with causal attention the padding changes nothing before it."""
    order = sorted(range(len(P)), key=lambda i: len(P[i]['q']))
    for s in range(0, len(order), size):
        idx = order[s:s + size]; seqs = [key(P[i]['q']) for i in idx]; T = max(map(len, seqs))
        yield idx, np.array([x + [PAD] * (T - len(x)) for x in seqs]), [len(x) for x in seqs]

class Acts:
    """The recorded activations of both models, row for row, and where each prompt's rows are."""
    def __init__(self):
        self.P = prompts(); self.v = np.load(WORK/'acts-v.npy', mmap_mode='r'); self.q = np.load(WORK/'acts-q.npy', mmap_mode='r')
        mv, mq = json.load(open(WORK/'acts-v.json')), json.load(open(WORK/'acts-q.json'))
        assert mv['start'] == mq['start'] and self.v.shape[0] == self.q.shape[0]
        self.start = mv['start']; self.top_v, self.top_q = mv['top'], mq['top']
    def rows(self, keep):
        """Every row of the prompts that keep(prompt) accepts."""
        return np.concatenate([np.arange(self.start[i], self.start[i + 1]) for i, p in enumerate(self.P) if keep(p)])
    def site(self, i, site):
        """One row of prompt i: the word that differs between the two sides, or the last position, where the answer is written."""
        return self.start[i] + self.P[i]['word'] if site == 'word' else self.start[i + 1] - 1
    def V(self, rows, s): return np.asarray(self.v[np.sort(rows), V_STATES.index(s)], dtype=np.float32)
    def Q(self, rows, s): return np.asarray(self.q[np.sort(rows), Q_STATES.index(s)], dtype=np.float32)

def ridge(X, Y, lam=1e-3):
    """The affine map that takes X to Y with least squared error: closed form, no gradient steps.
    lam is relative to the mean variance of X's directions. Returns f with f(x) = y."""
    mx, my = X.mean(0), Y.mean(0); Xc = (X - mx).astype(np.float64); G = Xc.T @ Xc
    W = np.linalg.solve(G + lam * np.trace(G) / len(G) * np.eye(len(G)), Xc.T @ (Y - my)).astype(np.float32)
    return lambda x: (x - mx) @ W + my

def fvu(Y, Yhat, mean):
    """Fraction of variance unexplained: 0 is perfect, 1 is no better than always saying the mean."""
    return float(((Y - Yhat) ** 2).sum() / ((Y - mean) ** 2).sum())

held = lambda p: p['set'] == 'generic' and int(p['id'].split('-')[-1]) % 10 == 0      # a tenth of the evidence questions, kept out of every fit

def first_tokens(model, P, idx, edit=None):
    """Violetto's first answer token, and the log-probability of every token, for prompts idx.
    edit = (state, {prompt: (positions, vectors)}, replace): at the residual entering layer `state`, add the vectors
    at those positions, or put them in place of what is there."""
    import torch
    tops, logp = {}, {}
    for s0 in range(0, len(idx), 20):
        part = idx[s0:s0 + 20]; seqs = [ids_v(P[i]['q']) for i in part]; T = max(map(len, seqs))
        ids = torch.tensor([x + [PAD] * (T - len(x)) for x in seqs]); hook = None
        if edit:
            state, what, replace = edit
            def change(m, args, out, part=part):
                h = out[0].clone()
                for b, i in enumerate(part):
                    pos, vec = what[i]; vec = torch.as_tensor(vec, dtype=h.dtype)
                    h[b, pos] = vec if replace else h[b, pos] + vec
                return (h,) + tuple(out[1:])
            hook = model.model.layers[state - 1].register_forward_hook(change)   # the output of layer state-1 is what layer state reads
        with torch.no_grad():
            h = model.model(input_ids=ids, use_cache=False, return_dict=True).last_hidden_state
            lg = model._softcapped_logits(h[torch.arange(len(part)), torch.tensor([len(x) - 1 for x in seqs])])
        if hook: hook.remove()
        for b, i in enumerate(part): tops[i] = int(lg[b].argmax()); logp[i] = torch.log_softmax(lg[b], 0)
    return tops, logp
