"""Do Violetto and the Librarian's Qwen read text as the same tokens? The paper found that a map between two
model families only works when they do. Compares the two tokenizers on every pool question and on plain prose.
usage: python tokens.py"""
import json
from pathlib import Path
from tokenizers import Tokenizer
HERE = Path(__file__).resolve().parent
V = Tokenizer.from_file('/tmp/qwen/violetto-tok/tokenizer.json'); Q = Tokenizer.from_file('/tmp/qwen/model/tokenizer.json')
pool = json.load(open(HERE.parent/'ladder/pool.json'))
texts = [p['q'] for p in pool] + [p['text'] for p in pool] + [
    'You are a helpful assistant.\nPlease reason step by step, and put your final answer within \\boxed{}.',
    'El bibliotecario recuerda pasajes; ¿cuántos años tiene Daniel? Ñandú, façade, naïve — 3.14159 × 10^-7.',
    '<|im_start|>user\nWhat is 7 + 5?<|im_end|>\n<|im_start|>assistant\n', '<think>\n</think>\n\nThe final answer is \\(\\boxed{12}\\).<|endoftext|>']
same = sum(V.encode(t, add_special_tokens=False).ids == Q.encode(t, add_special_tokens=False).ids for t in texts)
print('texts tokenized the same:', same, 'of', len(texts))
for t in texts[-2:]: print(repr(t), V.encode(t, add_special_tokens=False).ids, Q.encode(t, add_special_tokens=False).ids, sep='\n  ')
v, q = V.get_vocab(with_added_tokens=True), Q.get_vocab(with_added_tokens=True)
print('vocabulary sizes: Violetto', len(v), 'Qwen', len(q))
print('same id for the same token:', sum(q.get(t) == i for t, i in v.items()), 'of', len(v))
print('only in Violetto:', sorted((i, t) for t, i in v.items() if t not in q))
print('only in Qwen:', sorted((i, t) for t, i in q.items() if t not in v))
print('same token, different id:', sorted((i, q[t], t) for t, i in v.items() if t in q and q[t] != i)[:10])
