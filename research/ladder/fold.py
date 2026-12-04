"""Fold each attention layer's two scalar scales into its weights once, so a forward pass makes no scaled copies."""
import sys, warnings
warnings.filterwarnings('ignore')
import torch
from gates import load
m = load(cache='/tmp/pt/f32.pt'); sd = {}
for name, p in m.state_dict().items(): sd[name] = p
for L, layer in enumerate(m.model.layers):
    a = layer.self_attn
    sd['model.layers.%d.self_attn.qkv_proj.weight' % L] = a.qkv_scale.float().view(()) * a.qkv_proj.weight
    sd['model.layers.%d.self_attn.o_proj.weight' % L] = a.o_scale.float().view(()) * a.o_proj.weight
    sd['model.layers.%d.self_attn.qkv_scale' % L] = torch.ones_like(a.qkv_scale); sd['model.layers.%d.self_attn.o_scale' % L] = torch.ones_like(a.o_scale)
torch.save(sd, '/tmp/pt/f32-folded.pt'); print('saved', len(sd))
