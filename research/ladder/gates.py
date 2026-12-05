"""The PyTorch checkpoint with one gate per pack. A gate of 1 leaves the pack alone; 0 removes it.
The gradient of an answer's score with respect to every gate comes from a single backward pass."""
import gzip, json, sys, time
import numpy as np, torch
from transformers import AutoModelForCausalLM
ROOT = str(__import__('pathlib').Path(__file__).resolve().parents[2])
torch.set_num_threads(4)

def load(path='/tmp/pt/model', cache=None):
    import os, gc
    folded = cache is None and os.path.exists('/tmp/pt/f32-folded.pt')
    cache = cache or ('/tmp/pt/f32-folded.pt' if folded else '/tmp/pt/f32.pt')
    from transformers import AutoConfig
    if os.path.exists(cache):                                   # float32 copy written on the first run, mapped from disk afterwards
        config = AutoConfig.from_pretrained(path, trust_remote_code=True)
        with torch.device('meta'): model = AutoModelForCausalLM.from_config(config, trust_remote_code=True)
        model.load_state_dict(torch.load(cache, mmap=True), assign=True, strict=False)
        for m in model.modules():                                # buffers that are derived, not stored
            if hasattr(m, '_build_frequency'): m.frequency = m._build_frequency(device='cpu')
        left = [n for n, b in model.named_buffers() if b is not None and b.is_meta] + [n for n, p in model.named_parameters() if p.is_meta]
        assert not left, left
    else:
        model = AutoModelForCausalLM.from_pretrained(path, trust_remote_code=True, dtype=torch.bfloat16, low_cpu_mem_usage=True)
        for p in model.parameters(): p.data = p.data.float()   # one tensor at a time: the orb has 8 GB
        for name, b in model.named_buffers():
            if b is not None and b.dtype == torch.bfloat16: b.data = b.data.float()
        gc.collect(); torch.save(model.state_dict(), cache)
    if folded: type(model.model.layers[0].self_attn)._scaled = staticmethod(lambda weight, scale, dtype: weight)   # scales are already in the weights
    model.train()                                               # eval mode keeps half-precision copies; there is no dropout
    for p in model.parameters(): p.requires_grad_(False)
    return model

class Gated:
    def __init__(self, model):
        self.model = model
        cohorts = np.frombuffer(gzip.decompress(open(ROOT + '/recipe/cohorts.i32.gz', 'rb').read()), dtype='<i4').reshape(48, 3328)
        self.cohort = torch.from_numpy(cohorts.astype(np.int64))            # channel -> group, per layer
        self.attn = torch.ones(48, requires_grad=True)                       # one gate per attention layer
        self.ffn = torch.ones(48, 26, requires_grad=True)                    # one gate per channel group
        layers = model.model.layers
        for L, layer in enumerate(layers):
            layer.mlp.down_proj.register_forward_pre_hook(lambda m, args, L=L: (args[0] * self.ffn[L][self.cohort[L]],))
            layer.self_attn.register_forward_hook(lambda m, args, out, L=L: (out[0] * self.attn[L],) + tuple(out[1:]))
    def set(self, packs):
        """packs: the pack IDs that stay. Fresh leaf tensors, so gradients can be read from them."""
        self.attn = torch.tensor([float('a%d' % L in packs) for L in range(48)], requires_grad=True)
        self.ffn = torch.tensor([[float('f%d-%d' % (L, g) in packs) for g in range(26)] for L in range(48)], requires_grad=True)
    def logits(self, ids, keep=0):
        return self.model(input_ids=torch.tensor([ids]), use_cache=False, logits_to_keep=keep).logits[0]
    def score(self, prompt, ref):
        """Teacher-forced margins of the reference tokens: right token minus best wrong token, per step."""
        ids = prompt + ref[:-1]; lg = self.logits(ids, len(ref))
        want = torch.tensor(ref); right = lg.gather(1, want[:, None])[:, 0]
        other = lg.scatter(1, want[:, None], float('-inf')).max(1).values
        return right - other, lg.argmax(1)
    def attribute(self, prompt, ref):
        for g in (self.attn, self.ffn): g.grad = None
        margins, top = self.score(prompt, ref)
        margins.sum().backward()
        return margins.detach(), top, self.attn.grad.clone(), self.ffn.grad.clone()
    def attribute_at(self, prompt, ref, tick):
        """The same, for the margin of one answer token only."""
        for g in (self.attn, self.ffn): g.grad = None
        margins, top = self.score(prompt, ref)
        margins[tick].backward()
        return margins.detach(), top, self.attn.grad.clone(), self.ffn.grad.clone()

if __name__ == '__main__':
    t = time.time(); g = Gated(load()); print('loaded', round(time.time() - t, 1), flush=True)
    pool = json.load(open(ROOT + '/research/ladder/pool.json')); q = next(p for p in pool if p['id'] == 'oddprime')
    t = time.time()
    with torch.no_grad(): m, top = g.score(q['input'], q['ref'])
    print('forward', round(time.time() - t, 1), m.tolist(), top.tolist(), q['ref'], flush=True)
    t = time.time(); m, top, ga, gf = g.attribute(q['input'], q['ref']); print('backward', round(time.time() - t, 1))
    print('attention', [round(x, 2) for x in ga.tolist()]); print('ffn layer sums', [round(x, 2) for x in gf.sum(1).tolist()])
