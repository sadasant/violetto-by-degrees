# Run it, and check it

## From a clone to your first question

Python 3.10+ is the only installation prerequisite. From the repository root:

```sh
python3 tools/prepare.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Visit `http://localhost:8000` on that computer and choose a question. To visit from a phone, serve **`site/` over HTTPS** and open the link directly in Safari or Chrome. Ordinary HTTP on a LAN IP does not provide the required browser APIs. There is no account, application server, API key, WebGPU requirement or cross-origin isolation requirement.

Preparation installs only the SHA-256-checked wllama 4.0.0 runtime. Serve `site/`, including `bank/index.json` and `pack-hashes.json`. You do not need the source GGUF, local `.bin` files or a Hugging Face token. The quarry fetches missing weights from the [pinned public Hugging Face release](https://huggingface.co/sadasat/violetto-by-degrees/tree/ae68fb80ee7349b2f481e6585d2de99f42810f9e) only after a visitor chooses a download.

Mobile Safari can drop the `Range` header on a redirect. For partial bundles the worker follows the Hub redirect with a bodyless `HEAD` request, then asks the final host for just the selected bytes. If a proxy still strips the range, the worker stops. Reload and retry on the same site and path to reuse verified downloads. A preview and GitHub Pages have separate browser storage.

Every push to `main` that changes the site publishes `site/` to GitHub Pages through `.github/workflows/pages.yml`, with the same checked runtime. The weights are not copied there; visitors still fetch them from the pinned Hub revision.

## A preview for a slow connection

For a high-latency dev preview, run `python3 tools/preview.py` instead of `http.server` (requires Bun; `PORT` defaults to 8000). The first HTML response includes the quarry code, styles, font, weight index and question list. Browsers can request it compressed and revalidate it on reload. The runtime and model weights still wait for a question; production uses the original static files.

## Check the first fork and the ladder

Serve the prepared static site in one terminal. In another, use Node 22+ with `npm install --no-save --package-lock=false playwright@1.62.1`, then `npx playwright install chromium`. Alternatively `CHROME_BIN` can name an existing Chrome executable. These checks use real weights from the pinned release:

```sh
node tools/worker-check.mjs http://localhost:8000
node tools/explore-check.mjs http://localhost:8000
node tools/browser-check.mjs http://localhost:8000
```

The worker check exercises range boundaries, bad responses, pause and resume, and assembly from a mix of cached packs and bundles. The exploration check opens two empty browsers, one with emulated touch, and compares the requested ranges with the selected masks. It disconnects, reloads, asks new questions and tests a crossing, an intervention, its reversal and a notebook replay. The guided check walks all eight degrees, including pause and resume, offline answers, worked and free input and a stone’s sheet. It rejects a generation mismatch or duplicate weight request. `ALL=1` asks every listed question instead, about 12 seconds each, and `SHARD=0/3` takes every third for parallel runs.

## Two checks that need no weights

Two lighter checks need no weights. `python3 tools/data-check.py` confirms that the published index, the recipe, the questions, their recordings and the numbers in the field notes still describe the same quarry, including one recorded frame per token through stop. With the same Playwright install, `node tools/load-check.mjs http://localhost:8000/quarry.html static` opens the page as a first-time and a returning visitor. It rejects a request for weights, the runtime or a recording, a module or catalog that `index.html` does not preload, and a first load over its byte budget. It opens a stone by keyboard with only the map available. On the static entry it checks the empty menu and every saved degree using stand-in bundles. In portrait, short landscape and desktop windows the available questions and ways forward must fit above the footer without scrolling. For `tools/preview.py`, pass `bundled` instead of `static` to require a single request. GitHub Actions runs both modes on every pull request, and the acceptance check when `site/` changes or on a manual run.
