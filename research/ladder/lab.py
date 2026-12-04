"""Driver for the native bench: edits the mapped model file in place and asks the worker to score it."""
import gzip, json, mmap, os, shutil, subprocess, time
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
FULL = ROOT/'build/full.gguf'
BENCH = '/tmp/llama/bench'; BACKENDS = '/tmp/llama/bin/llama-b11988'
SPANS = json.loads(gzip.decompress((ROOT/'recipe/ranges.json.gz').read_bytes()))
STAGES = json.loads((Path(__file__).resolve().parent/'six-degrees.json').read_text())   # the six degrees shipped before the ladder
EMB, EMB_ROW, VAL, VAL_ROW, NTOK = 5960320, 1050, 165224320, 144, 151680
SYSTEM = [151643,151644,8948,198,2610,525,264,10950,17847,624,5501,2874,3019,553,3019,11,323,2182,697,1590,4226,2878,1124,79075,46391,151645,198,151644,872,198]
TAIL = [151645,198,151644,77091,198,151665,198,151666,271,785,1590,4226,374,1124,11520,79075,90]

def is_vocab(k): return k[0] in 'etv'   # vocabulary slabs (before the ladder), their pages (after it), value-embedding pages
def degree(n): return {k for s in STAGES[:n] for k in s}

class Lab:
    def __init__(self, prompts, work='/dev/shm/work.gguf', threads=4):
        self.work = work
        if not os.path.exists(work) or os.path.getsize(work) != FULL.stat().st_size: shutil.copyfile(FULL, work)
        self.full = np.memmap(FULL, dtype=np.uint8, mode='r')
        self.img = np.memmap(work, dtype=np.uint8, mode='r+')
        self.packs = None; self.rows = None; self.vrows = None
        self.prompts = prompts
        pfile = work + '.prompts.json'; Path(pfile).write_text(json.dumps(prompts))
        self.proc = subprocess.Popen([BENCH, BACKENDS, work, pfile, str(threads)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        self.info = json.loads(self.proc.stdout.readline())

    def close(self):
        """Stop the worker and give back the shared memory, for phases that only use PyTorch."""
        self.proc.kill(); self.proc.wait(); del self.img; del self.full
        for f in (self.work, self.work + '.prompts.json'):
            if os.path.exists(f): os.remove(f)

    def ask(self, line):
        self.proc.stdin.write(line + '\n'); self.proc.stdin.flush()
        out = self.proc.stdout.readline()
        if not out: raise RuntimeError('bench died: %s' % self.proc.poll())
        return json.loads(out)

    def _view(self, arr, seg):
        off, rows, stride, width = seg
        if rows == 1: return arr[off:off+width]
        return np.lib.stride_tricks.as_strided(arr[off:], shape=(rows, width), strides=(stride, 1), writeable=arr is self.img)

    def _write(self, key, on):
        for seg in SPANS[key]:
            dst = self._view(self.img, seg)
            if on: dst[...] = self._view(self.full, seg)
            else: dst[...] = 0

    def _rows(self, base, width, old, new):
        old = np.ones(NTOK, bool) if old is None else old; new = np.ones(NTOK, bool) if new is None else new
        a = self.img[base:base+NTOK*width].reshape(NTOK, width); f = self.full[base:base+NTOK*width].reshape(NTOK, width)
        add = np.flatnonzero(new & ~old); rm = np.flatnonzero(old & ~new)
        if len(add): a[add] = f[add]
        if len(rm): a[rm] = 0

    def set(self, packs, rows=None, vrows=None):
        """packs: non-vocabulary pack IDs. rows / vrows: boolean arrays of kept token rows (None keeps all)."""
        packs = {k for k in packs if not is_vocab(k)} | {'core'}
        if self.packs is None:
            for k in SPANS:
                if not is_vocab(k): self._write(k, k in packs)
            self._rows(EMB, EMB_ROW, np.zeros(NTOK, bool), None); self._rows(VAL, VAL_ROW, np.zeros(NTOK, bool), None)
            self.rows = self.vrows = None
        else:
            for k in packs - self.packs: self._write(k, True)
            for k in self.packs - packs: self._write(k, False)
        self.packs = set(packs)
        self._rows(EMB, EMB_ROW, self.rows, rows); self.rows = None if rows is None else rows.copy()
        self._rows(VAL, VAL_ROW, self.vrows, vrows); self.vrows = None if vrows is None else vrows.copy()

    def eval(self, ids, full=False): return self.ask('eval %d ' % full + ' '.join(map(str, ids)))
    def gen(self, ids, limit=16): return self.ask('gen %d ' % limit + ' '.join(map(str, ids)))
    def tok(self, text): return self.ask('tok ' + json.dumps(text))
    def question(self, q):
        t = self.tok('user\n' + q); assert t[:2] == [872, 198], t[:4]
        return SYSTEM + t[2:] + TAIL

def pages(tokens, size=256):
    m = np.zeros(NTOK, bool)
    for p in {t // size for t in tokens}: m[p*size:(p+1)*size] = True
    return m
def only(tokens):
    m = np.zeros(NTOK, bool); m[list(set(tokens))] = True; return m
def vpages_of(packs):
    m = np.zeros(NTOK, bool)
    for k in packs:
        if k[0] == 'v': p = int(k[1:]); m[p*256:(p+1)*256] = True
    return m
