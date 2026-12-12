// Added to wllama's main inference worker by instrument.py. Read the CPU node
// synchronously: ggml may give its storage to the very next operation.
let measure = () => {};

async function installMeter(instance) {
  const table = instance.exports.violetto;
  if (!table) return instance;
  try {
    const bytes = Uint8Array.from(atob('COHORTS_GZIP'), (c) => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const group = new Uint32Array(await new Response(stream).arrayBuffer());
    if (group.length !== 48 * 3328 || group.some((g) => g >= 26)) throw Error('Invalid cohorts');

    // Re-export the JS function with type (i32)->void for the funcref table:
    // (module (import "m" "f" (func $f (param i32))) (export "f" (func $f)))
    const bridge = new WebAssembly.Module(Uint8Array.of(
      0,97,115,109,1,0,0,0, 1,5,1,96,1,127,0, 2,7,1,1,109,1,102,0,0, 7,5,1,1,102,0,0,
    ));
    const callback = new WebAssembly.Instance(bridge, { m: { f: observe } }).exports.f;
    const energy = new Float64Array(26);
    let index, ff, attention, count, heap;
    measure = (promptLength) => {
      index = -promptLength;
      ff = attention = heap = null;
      count = 0;
      table.set(0, promptLength ? callback : null);
    };

    // An observer failure must never unwind through ggml or stop generation.
    function observe(ptr) {
      try {
        read(ptr >>> 0);
      } catch (error) {
        measure(0);
        msg({ verb: 'console.warn', args: ['Activation measurement stopped:', String(error)] });
      }
    }

    function read(t) {
      // ggml_tensor in these wasm32 builds: type @0, ne @8, nb @40, data @176, name @180.
      if (heap?.buffer !== Module.wasmMemory.buffer) heap = getHeapU8();
      const p = t + 180;
      if (heap[p + 8] !== 45 && heap[p + 10] !== 45) return; // '-' after either name
      const name = String.fromCharCode(...heap.subarray(p, p + 14));
      const match = /^(ffn_swiglu|attn_out)-(\d+)\0/.exec(name);
      if (!match) return;
      const layer = +match[2], ffn = match[1] === 'ffn_swiglu';
      const fields = new Uint32Array(heap.buffer, t, 45);
      const width = fields[2], rows = fields[4], data = fields[44];
      // Count positions at layer 0. wllama splits prompts into uneven batches,
      // and the final FFN may only compute a single row even in a longer batch.
      if (!ffn && layer === 0) {
        index += rows;
        if (index < 0) return;
        if ((!ff && index !== 0) || (ff && (count !== 96 || rows !== 1))) return measure(0);
        ff = new Uint8Array(48 * 26);
        attention = new Float32Array(48);
        count = 0;
      }
      if (index < 0) return; // intermediate prompt batch
      if (count !== layer * 2 + Number(ffn) || layer >= 48 || fields[0] !== 0 ||
          width !== (ffn ? 3328 : 1280) || !rows || rows > 64 || fields[6] !== 1 ||
          fields[8] !== 1 || fields[10] !== 4 ||
          fields[11] !== 4 * width || !data || data % 4 || data + 4 * rows * width > heap.length) {
        measure(0);
        return;
      }
      const row = new Float32Array(heap.buffer, data + (rows - 1) * width * 4, width);
      let total = 0;
      if (ffn) {
        energy.fill(0);
        for (let i = 0; i < width; i++) {
          const sq = row[i] * row[i];
          total += sq;
          energy[group[layer * width + i]] += sq;
        }
        if (total) {
          for (let j = 0; j < 26; j++)
            ff[layer * 26 + j] = Math.round(255 * Math.sqrt(energy[j] / total));
        }
      } else {
        // Float products, double sum, as in the native RMS probe.
        for (let i = 0; i < width; i++) total += Math.fround(row[i] * row[i]);
        attention[layer] = Math.sqrt(total / width);
      }
      if (!Number.isFinite(total)) return measure(0);
      if (++count === 96) msg({ verb: 'violetto', frame: { ff, attention, index } });
    }
  } catch (error) {
    msg({ verb: 'console.warn', args: ['Activation measurement unavailable:', String(error)] });
  }
  return instance;
}
