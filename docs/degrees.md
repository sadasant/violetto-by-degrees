# What a degree brings, and where it is kept

The eight degrees and their sizes are in the [README](../README.md#what-arrives). This page is the detail under that table: what the counts leave out, what is stored on the device, and what leaves it.

## What the counts mean

Those counts exclude the index, UI, trace data, runtime and HTTP overhead. Compression libraries can vary; the page uses actual bundle sizes. The bank holds **2,531 disjoint packs** in 137 bundles, and no pack belongs to two degrees. There is no filler. Missing ranges of the original GGUF image are zeroed. The degrees are not equal instalments: each is a mask that was learned for a set of questions with the previous degree’s packs held open, then checked on the real file. A question is listed at the first degree whose weights answer it exactly, token for token through stop, in a browser. [How the ladder was found](../research/ladder/README.md) is the full record, with what it does not show. Before the ladder the site had six degrees and a first download of 221.6 MB.

## What a visitor keeps, and what the network sees

The first degree answers one tested question. A degree brings only the pages of 256 vocabulary rows that its questions read or write, so the whole vocabulary, and with it a question of your own, arrives with the last degree. Returning to an earlier question enables *its original mask* even when later bundles are on disk: adding weights can change greedy output, and 16 questions the second degree answers are wrong again on the third. Completed bundles survive pause or refresh in Cache Storage, subject to browser eviction. The current open tab can answer a saved question with the network disconnected. This is not an offline-installable PWA. Each inference starts a new prompt. No prompt or generated text is sent to Hugging Face. The Hub and its CDN receive ordinary file requests (including the visitor’s IP and the requested bundle), which can reveal the download degree. Weight downloads omit credentials and the page referrer.

## The working model file

Allow **another 670 MB of site storage** for one temporary model file, even at the first degree. The assembly worker exits before inference opens that file, so its full image need not stay resident alongside the model. This still needs substantial RAM.

One tab at a time holds the working GGUF in the origin-private file system (OPFS). A Web Lock protects it until the model exits. A new degree replaces it; pausing a download or reopening after an interruption discards the unfinished image, not the verified bundles. Without writable private files or enough quota, the loader stops rather than retrying with a full in-memory copy. **Field notes → Last run on this device** stores just the most recent degree, phase and outcome in local storage. A reload or closed tab can leave the same mark as a crash. No diagnostic is sent anywhere.
