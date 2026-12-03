// A new worker (and a zero-filled image) for each distinct mask. Never decode a cached superset.
self.onmessage = async ({ data: { groups, size, cacheName, consent } }) => {
  const stop = new AbortController();
  self.onmessage = ({ data }) => {
    if (data.pause) stop.abort();
  };
  try {
    const cache = await caches.open(cacheName),
      image = new Uint8Array(size);
    let next = 0;
    async function copyGroup() {
      while (next < groups.length) {
        stop.signal.throwIfAborted();
        const g = groups[next++],
          url = `./bank/${g.hash}.bin`;
        let response = await cache.match(url);
        if (!response) {
          if (!consent.includes(g.hash))
            throw Error('A saved part was evicted. Pick the question again to see its new cost.');
          response = await fetch(url, { cache: 'no-store', signal: stop.signal });
          if (!response.ok)
            throw Error(`Download returned ${response.status}. Pick the question again to resume.`);
          const bytes = await response.arrayBuffer();
          const hash = Array.from(
            new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
            (n) => n.toString(16).padStart(2, '0'),
          ).join('');
          if (hash !== g.hash || bytes.byteLength !== g.size)
            throw Error('A weight file was incomplete. Please retry.');
          stop.signal.throwIfAborted();
          response = new Response(bytes);
          await cache.put(url, response.clone());
        }
        postMessage({ saved: g.hash });
        const blob = await response.blob();
        let pos = 0;
        for (const [, length] of g.members) {
          stop.signal.throwIfAborted();
          const stream = blob
            .slice(pos, pos + length)
            .stream()
            .pipeThrough(new DecompressionStream('gzip'));
          pos += length;
          const a = new Uint8Array(await new Response(stream).arrayBuffer()),
            v = new DataView(a.buffer);
          for (let i = 0; i < a.length; ) {
            let off = v.getUint32(i, true);
            const rows = v.getUint32(i + 4, true),
              stride = v.getUint32(i + 8, true),
              width = v.getUint32(i + 12, true);
            i += 16;
            if (width <= 8) {
              for (let j = 0; j < rows; j++, off += stride)
                for (let k = 0; k < width; k++) image[off + k] = a[i++];
            } else
              for (let j = 0; j < rows; j++, off += stride) {
                image.set(a.subarray(i, i + width), off);
                i += width;
              }
          }
        }
      }
    }
    // A Cache.put already handed to the browser cannot be aborted. Drain all three
    // writers before the UI refreshes its cache listing or quotes a resume cost.
    await Promise.all(
      [copyGroup(), copyGroup(), copyGroup()].map((p) =>
        p.catch((e) => {
          if (!stop.signal.aborted) stop.abort(e);
        }),
      ),
    );
    stop.signal.throwIfAborted();
    postMessage({ file: new File([image], 'violetto.gguf') });
  } catch (e) {
    postMessage({ error: e.message || String(e) });
  }
};
