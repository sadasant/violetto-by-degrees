"""Apply the browser's verdict to the spec: a question the browser does not answer exactly at its degree
moves to the complete model, and its vocabulary pages stay where they were ('carried').
usage: python browser.py id [id...]   then  python pack.py spec.json"""
import json, sys
from pathlib import Path
HERE = Path(__file__).parent; spec = json.loads((HERE/'spec.json').read_text())
for q in sys.argv[1:]:
    for k, r in enumerate(spec['rungs']):
        if q in r['questions']:
            r['questions'].remove(q); r.setdefault('carried', []).append(q); spec['top'].append(q); print(q, 'moved from degree', k + 1, 'to the complete model')
(HERE/'spec.json').write_text(json.dumps(spec))
