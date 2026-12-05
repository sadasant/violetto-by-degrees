"""Download what the experiment reads, to the paths the scripts name. About 3.1 GB.
usage: python fetch.py"""
from huggingface_hub import hf_hub_download, snapshot_download
VIOLETTO = dict(repo_id='paradigma-inc/limite-1b-violetto', revision='190ee8d9c6777b7c5f8e7592cc00caf495a90ca7')
# Paradigma's checkpoint and the code that runs it: gates.py in ../ladder loads it from here. model.safetensors is 2.1 GB.
snapshot_download(**VIOLETTO, local_dir='/tmp/pt/model', allow_patterns=['*.py', '*.json', '*.jinja', 'README.md', 'model.safetensors'], ignore_patterns=['tokenizer*'])
# Violetto's tokenizer, kept apart from the checkpoint as it was when the experiment ran.
for name in ('tokenizer.json', 'tokenizer_config.json'): hf_hub_download(**VIOLETTO, filename=name, local_dir='/tmp/qwen/violetto-tok')
# The Librarian's base, as librarian/settings.json in sadasant/website names it. 1.0 GB.
snapshot_download('Qwen/Qwen2.5-0.5B-Instruct', revision='7ae557604adf67be50417f59c2c2f167def9a775', local_dir='/tmp/qwen/model')
print('fetched')
