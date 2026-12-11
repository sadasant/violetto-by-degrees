const bank =
  'https://huggingface.co/sadasat/violetto-by-degrees/resolve/ae68fb80ee7349b2f481e6585d2de99f42810f9e/bank/';
const evicted = 'A saved part was evicted. Choose again to see the new cost.';

// Offsets refer to the original bundle, including every skipped or already saved member.
// Never join runs across a gap: a Range must contain only bytes the visitor approved.
function plan(g, selected, approved, has) {
  const key = `./bank/${g.hash}.bin`,
    whole = has(key),
    packs = [],
    runs = [];
  let end = 0, run;
  for (const [id, length] of g.members) {
    const start = end;
    end += length;
    if (!selected.has(id)) continue;
    const pack = { id, start, end, key: `./bank/${id}.pack` };
    packs.push(pack);
    if (whole || has(pack.key)) continue;
    if (!approved.has(id)) throw Error(evicted);
    if (run?.end !== start) {
      run = { start, packs: [] };
      runs.push(run);
    }
    run.end = end;
    run.packs.push(pack);
  }
  return { g, key, whole, packs, runs };
}

async function request(url, signal, options) {
  const response = await fetch(url, {
    ...options,
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
  });
  if (!response.ok) throw Error(`Download returned ${response.status}. Choose again to resume.`);
  return response;
}

async function download(url, size, { start, end }, signal) {
  const partial = end - start !== size,
    range = `${start}-${end - 1}`;
  const response = await request(url, signal, partial ? { headers: { Range: `bytes=${range}` }, redirect: 'error' } : {});
  if (partial && (response.status !== 206 || response.headers.get('Content-Range') !== `bytes ${range}/${size}`))
    throw Error('The server did not honor the requested byte range. Download stopped.');
  const length = response.headers.get('Content-Length');
  if (length !== null && Number(length) !== end - start)
    throw Error('The server returned an unexpected weight file size. Download stopped.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length !== end - start) throw Error('A weight file was incomplete. Please retry.');
  return bytes;
}

// A new worker (and a zero-filled image) for each distinct mask. Never decode a cached superset.
// With `only`, weights are checked and saved and no model file is written.
self.onmessage = async ({ data: { groups, wanted, size, cacheName, consent, imageName, only } }) => {
  const stop = new AbortController();
  self.onmessage = ({ data }) => {
    if (data.pause) stop.abort(new DOMException('Paused. Completed downloads are saved.', 'AbortError'));
  };
  let io;
  try {
    if (!only) {
      const dir = await navigator.storage.getDirectory();
      const handle = await dir.getFileHandle(imageName, { create: true });
      if (!handle.createSyncAccessHandle)
        throw Error(
          'This browser cannot write the temporary model file. Try a recent browser with site storage enabled.',
        );
      io = await handle.createSyncAccessHandle();
      io.truncate(size); // Ask for the working space before downloading weights.
      stop.signal.throwIfAborted();
    }
    postMessage({
      phase: consent.length ? 'Downloading and unpacking' : 'Unpacking saved weights',
    });
    const cache = await caches.open(cacheName),
      cached = new Set((await cache.keys()).map((r) => r.url)),
      has = (key) => cached.has(new URL(key, self.location).href),
      selected = new Set(wanted),
      approved = new Set(consent),
      jobs = groups.map((g) => plan(g, selected, approved, has)),
      image = only ? null : new Uint8Array(size);

    async function read(key) {
      const response = await cache.match(key);
      if (!response) throw Error(evicted);
      return response.blob();
    }
    async function save(key, bytes, expected, saved) {
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
        (n) => n.toString(16).padStart(2, '0'),
      ).join('');
      if (hash !== expected) throw Error('A weight file failed its SHA-256 check. Please retry.');
      stop.signal.throwIfAborted();
      const blob = new Blob([bytes]);
      await cache.put(key, new Response(blob)); // Cache Storage cannot store a 206 response.
      postMessage({ saved });
      return blob;
    }

    // Share one checksum request across all ranges. Whole bundles and offline assembly
    // from saved packs do not depend on this extra catalog.
    let hashes;
    async function copyGroup() {
      while (jobs.length) {
        stop.signal.throwIfAborted();
        const { g, key, whole, packs, runs } = jobs.shift();
        let bundle = whole && !only ? await read(key) : null;
        const url = `${bank}${g.hash}.bin`;
        let direct;
        for (const run of runs) {
          stop.signal.throwIfAborted();
          if (run.packs.length === g.members.length) {
            const bytes = await download(url, g.size, run, stop.signal);
            bundle = await save(key, bytes, g.hash, packs.map((p) => p.id));
            continue;
          }
          hashes ??= fetch('./pack-hashes.json', { signal: stop.signal }).then((r) => {
            if (!r.ok) throw Error('Could not load the pack checksums. Please retry.');
            return r.json();
          });
          const checksums = await hashes;
          if (run.packs.some((p) => !checksums[p.id]))
            throw Error('Missing pack checksums. Please reload the page.');
          // Mobile Safari drops Range on the Hub's cross-origin redirect. Follow it once
          // without a body, then request only the approved ranges from the final URL.
          direct ??= (await request(url, stop.signal, { method: 'HEAD' })).url;
          const bytes = await download(direct, g.size, run, stop.signal);
          for (const p of run.packs) {
            stop.signal.throwIfAborted();
            const part = bytes.subarray(p.start - run.start, p.end - run.start);
            p.blob = await save(p.key, part, checksums[p.id], [p.id]);
          }
        }
        if (only) continue;
        for (const p of packs) {
          stop.signal.throwIfAborted();
          const blob = bundle ? bundle.slice(p.start, p.end) : p.blob ?? await read(p.key);
          const stream = blob.stream().pipeThrough(new DecompressionStream('gzip'));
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
    if (only) return postMessage({ ready: true });
    postMessage({ phase: 'Writing the model file' });
    const block = 4 * 1024 * 1024;
    for (let off = 0; off < size; off += block) {
      const chunk = image.subarray(off, off + block);
      if (io.write(chunk, { at: off }) !== chunk.length)
        throw Error('Could not finish the model file. Check free site storage and try again.');
      // Synchronous OPFS writes otherwise block the Cancel message until after ready.
      if (off % (8 * block) === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        stop.signal.throwIfAborted();
      }
    }
    io.flush();
    io.close();
    io = null;
    postMessage({ ready: true });
  } catch (e) {
    io?.close();
    postMessage({ error: e.message || String(e), name: e.name });
  }
};
