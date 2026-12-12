# Live measurements in Explore

Explore measures the **same forward pass that generates the answer**. It does not replay a trajectory, run the network a second time, or send a question to a server. Guided degrees keep their separate [reference recordings](rebuild.md#what-a-recording-is).

## One frame per prediction

[`generate`](../site/inference.js) calls `onStep(text, input, written)` before reading the prompt, with `written` empty. On an Explore run (`q.route`), a step with new output IDs can also carry a fourth argument, `{ index, ff, attention }`:

* `index` is the zero-based index in `written` of the latest token, including the stop token. Frame 0 measures the **last prompt position**, frame 1 measures the position of output token 0, and so on. It is not an index into the displayed characters.
* `ff` is a `Uint8Array(1248)`. Entry `26 * layer + group` measures 128 of the 3,328 channels of `ffn_swiglu` at that layer. As in [`trace.cpp`](../tools/trace.cpp), the byte is `round(255 * sqrt(sum(group²) / sum(layer²)))`, or zero if the entire layer is zero. These are relative magnitudes within a layer, not a comparison of absolute amplitudes across layers.
* `attention` is a `Float32Array(48)`. Entry `layer` is the root mean square of the 1,280 values of `attn_out` at that layer. It measures the projected attention output, not attention probabilities, individual heads, or causal importance.

Each frame owns its arrays. The caller may keep it for replay. Missing observations have **no fourth argument**, not a zero frame. The return value, sampler, streamed text and token IDs are unchanged. Numerical backends can produce slightly different readings even for the same IDs.

## Static build

Run `python3 tools/prepare.py` as in [Running the quarry](run.md). Only the Python standard library is needed. The first build reads the two wllama 4.0.0 npm archives, or uses an existing copy of the verified originals. [`prepare.py`](../tools/prepare.py) checks SHA-256 both before and after instrumentation. The original model and bank are not needed to prepare or deploy the runtime. The generated files under `site/runtime/` stay out of git.

The offline cache needs the same paths as before: `runtime/wllama.js` and whichever of `runtime/wllama.wasm` or `runtime/compat.wasm` the browser selects. The worker and compressed [`cohorts.i32.gz`](../recipe/cohorts.i32.gz) channel assignments are embedded in the JS. The table contains group IDs, **not** activations. No extra request is needed. Bump the page cache version when the runtime changes.

## Where the values come from

[`instrument.py`](../tools/instrument.py) adds 43 bytes to each pinned WASM module. It exports a separate, initially empty function table named `violetto`. At the end of each operation in `ggml_graph_compute_thread`, before the abort check, it calls the observer if installed, passing `graph->nodes[node]`. This does not change ggml's existing function table, allocate model buffers, or write to tensors. In the compatibility build the call is inside the normal execution path, not Asyncify's unwind or rewind.

[`meter.js`](../tools/meter.js) runs synchronously in the inference worker, before ggml can reuse the tensor's memory. It counts rows of `attn_out-0` against the tokenized prompt length, skipping intermediate prompt batches. It reads only the last row of each required tensor. In particular, the last layer can have just one FFN row even when attention processed a batch. It checks the names, layout and order of all 96 measurements and posts only complete frames. The page matches them to streamed IDs by index. The hook is detached when generation ends or is cancelled. This assumes the site's single CPU thread, one sequence, and `cache_prompt: false`.

The offsets and struct layout are specific to these two binaries. For an upgrade, inspect the **originals** with `wasm-objdump -h -x -d` (WABT). Check the section offsets, graph function body, graph and node locals, the common post-operation branch, function type, table index, and `ggml_tensor` layout before changing any pin. Rebuild from a clean `site/runtime/` when checking changes to the instrumentation itself: an already verified output is reused.

## Reproduce the browser check

With a [locally rebuilt bank](rebuild.md#the-bank-from-the-source-file), a prepared static preview on port 8000, and the [Playwright setup](run.md), run:

```sh
node tools/runtime-check.mjs
```

The check seeds a disposable Chromium profile from `build/bank/` instead of downloading weights. It uses the real assembly worker, OPFS file, inference worker and service worker. On the multiplication route it runs “What is half the number 26?”, goes offline, reloads, omits `a36`, then restores it. It checks the IDs through stop (`13 → 10 → 13`), frame indices and shapes, zero activity outside the mask, FFN normalization, zero `attn_out-36` RMS during the cut, and exact restoration of every measured value.
