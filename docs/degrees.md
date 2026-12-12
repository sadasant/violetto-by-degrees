# What a download brings, and where it is kept

Explore and Guided degrees draw from the same 581,895,302 weight bytes. The [eight degrees](../README.md#half-a-model-does-not-know-half-of-what-the-model-knows) grow in one fixed order. In Explore, two devices can go different ways from the first question.

## The first fork

The 17 routes share a file header, small tensors and all 593 pages each of vocabulary and value embeddings: **108,887,107 bytes**. Fetching every page lets you write your own question without a network request for its token rows. The rest is the exact set of attention and feed-forward packs selected by the route. **Questions** (**Routes** in Classic) lists the extra bytes each route would need. A run uses only the selected packs, even if you’ve saved others.

| Selected packs | Compressed bytes |
| --- | ---: |
| On both multiplication and comparison of two | 213,861,499 |
| Only on multiplication, of these two | 69,894,559 |
| Only on comparison, of these two | 59,051,542 |
| Both routes on disk | 342,807,600 |

These totals count weights. On a fresh static visit, also allow up to 337 kB for the page, including the route selection code and masks. First use adds the [metered runtime](runtime.md) (233,614 bytes of JavaScript and either 10,838,695 or 17,641,937 bytes of WASM), 188,715 bytes of checksums for partial bundles, the workers and a cached copy of the page. Allow 19 MB for that setup. These are file sizes before HTTP compression. HTTP headers, redirects, retries and browser storage overhead vary. Many small ranges can take longer than a larger uninterrupted download.

## What the counts mean

Those counts exclude the index, UI, trace data, runtime and HTTP overhead. Compression libraries can vary; the page uses actual bundle sizes. The bank holds **2,531 disjoint packs** in 137 bundles, and no pack belongs to two degrees. There is no filler. Missing ranges of the original GGUF image are zeroed. The degrees are not equal instalments: each is a mask that was learned for a set of questions with the previous degree’s packs held open, then checked on the real file. A question is listed at the first degree whose weights answer it exactly, token for token through stop, in a browser. [How the ladder was found](../research/ladder/README.md) is the full record, with what it does not show. Before the ladder the site had six degrees and a first download of 221.6 MB.

## What a visitor keeps, and what the network sees

The first guided degree answers one tested question. Intermediate degrees bring only the pages of 256 vocabulary rows their listed questions read or write. Returning to an earlier question enables *its original mask* even when more is on disk: 16 questions the second degree answers are wrong again on the third.

Cache Storage keeps verified bundles and individual packs across pauses and reloads, subject to browser eviction. After you approve an exploratory run, a service worker saves the page and the runtime your browser uses. Once that run has completed, try disconnecting and reloading the same address. If service workers are disabled or the browser clears storage, you may need to reconnect. Recordings are never required to generate answers.

The walkable quarry remembers your layer, direction, traversed stairs and last set in local storage. **Reset progress** in the map or title menu removes this trail, the current run, saved weights for this site path and the temporary model file. It leaves the runtime and any files you exported alone. Close other tabs running Violetto first. Browsers on other devices and other sites keep their own copies.

Each inference starts a new prompt. The app sends no exploratory question, answer or notebook entry to a server. Weight downloads omit credentials and the page referrer. The Hub and CDN see your IP address and which bundles and ranges you request, which can reveal a topic or degree. The site host can identify a **guided** question from its recording request. There is no such request for exploration. Exported notes contain the question and output in plain text.

## The working model file

Allow **another 670 MB of site storage** for one temporary model file, even at the first degree. Use a regular browser tab. A private window can run out of site storage even when the device has room, and closing it can erase the weights. The assembly worker exits before inference opens that file, so its full image need not stay resident alongside the model. This still needs substantial RAM.

One tab at a time holds the working GGUF in the origin-private file system (OPFS). A Web Lock protects it until the model exits. Changing the mask replaces it. Pausing a download or reopening after an interruption discards the unfinished image and keeps verified packs. Without writable private files or enough quota, the loader stops rather than retrying with a full in-memory copy. **Field notes → Last run on this device** stores the mode or degree, phase and outcome in local storage. A reload or closed tab can leave the same mark as a crash. No diagnostic is sent anywhere.
