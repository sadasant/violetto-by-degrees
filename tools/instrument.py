"""Instrument only the exact wllama 4.0.0 files checked by prepare.py. See docs/runtime.md."""
import base64
import json
from pathlib import Path


def leb(n):
    """Unsigned LEB128: WASM section and function body lengths."""
    return bytes([128 | n & 127]) + leb(n >> 7) if n >= 128 else bytes([n])


def instrument_wasm(name, data):
    # Original file offsets (wasm-objdump -h/-d). Both builds have the same graph
    # and node locals. The compat insertion is inside its Asyncify normal-run guard.
    table, exports, code, body, hook = {
        'wllama.wasm': (0x355e, 0x35a4, 0x7344, 0x2b1a55, 0x2fb4e6),
        'compat.wasm': (0x2eb9, 0x2f09, 0x697a, 0x4e85b5, 0x53de70),
    }[name]
    # ggml_graph_compute_thread, after the op, before the abort check. Table 1
    # is a single optional (i32)->void observer; no changes to ggml's table 0.
    observe = bytes.fromhex(
        '41 00 25 01 d1 45 04 40 '  # if (!ref.is_null(table.get 1 (i32.const 0)))
        '20 55 28 02 0c '           #   graph->nodes (local 85)
        '20 56 41 02 74 6a 28 02 00 '  #   [node] (local 86)
        '41 00 11 00 01 0b'         #   call_indirect table 1, type 0, slot 0; end
    )
    if not data.startswith(bytes.fromhex('20 00 28 02 90 04'), hook):
        raise ValueError('Unexpected ggml graph loop')

    def length(offset):
        n = 0
        for i in range(5):
            b = data[offset+i]
            n |= (b & 127) << (7*i)
            if b < 128:
                return n, offset+i+1
        raise ValueError('Invalid WASM length')

    # Apply from the end so all offsets remain relative to the original module.
    out = bytearray(data)
    out[hook:hook] = observe
    for at in (body, code+1):
        n, start = length(at)
        out[at:start] = leb(n + len(observe))
    for at, entry in [(exports, b'\x08violetto\x01\x01'), (table, b'\x70\x01\x01\x01')]:
        n, start = length(at+1)
        out[start+n:start+n] = entry
        out[start] += 1  # both vector counts fit in a single LEB byte
        out[at+1:start] = leb(n + len(entry))
    return out


def instrument_js(data):
    tools = Path(__file__).parent
    source = data.decode()
    prefix = 'var LLAMA_CPP_WORKER_CODE = '
    at = source.index(prefix) + len(prefix)
    worker, end = json.JSONDecoder().raw_decode(source, at)
    # Keep the compressed group assignments inside the worker; no new request.
    cohorts = (tools.parent/'recipe/cohorts.i32.gz').read_bytes()
    meter = (tools/'meter.js').read_text().replace('COHORTS_GZIP', base64.b64encode(cohorts).decode())
    worker = worker.replace('WebAssembly.instantiate(wasmModule, imports)',
                            'WebAssembly.instantiate(wasmModule, imports).then(installMeter)')
    worker = worker.replace("if (verb === 'fs.read_res')", "if (verb === 'violetto') return measure(args[0]);\n  if (verb === 'fs.read_res')")
    source = source[:at] + json.dumps(meter + '\n' + worker) + source[end:]
    return source.replace('  createCompletion(options) {', '''  observe(promptLength, listener) {
    const worker = this.proxy.worker;
    const receive = ({ data }) => { if (data.verb === 'violetto') listener(data.frame); };
    worker.addEventListener('message', receive);
    worker.postMessage({ verb: 'violetto', args: [promptLength] });
    return () => {
      worker.removeEventListener('message', receive);
      worker.postMessage({ verb: 'violetto', args: [0] });
    };
  }
  createCompletion(options) {''').encode()
