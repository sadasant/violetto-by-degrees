"""Serve site/ with a bundled quarry entry for high-latency development previews."""
import base64
import gzip
import hashlib
import io
import json
import os
import re
import subprocess
from functools import lru_cache, partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from time import perf_counter
from urllib.parse import urlsplit

SITE = Path(__file__).resolve().parents[1] / 'site'
ART = {
    'assets/NothingYouCouldDo.woff2': 'font/woff2',
}
FONT_LICENSE = 'assets/OFL-Nothing-You-Could-Do.txt'
INPUTS = ('index.html', 'classic.html', 'quarry.css', 'section.css', 'bank/index.json', 'routes.json',
          'questions.json', 'cuts.json', FONT_LICENSE, *ART)


@lru_cache(maxsize=2)
def quarry_page(classic, versions):
    entry = 'quarry' if classic else 'section'
    files = ('bank/index.json', 'questions.json', 'routes.json') if classic else ('bank/index.json', 'routes.json', 'cuts.json')
    js = subprocess.check_output(
        ['bun', 'build', f'{entry}.js', '--minify', '--target=browser', '--external', './runtime/*'],
        cwd=SITE, text=True,
    )
    html = (SITE / ('classic.html' if classic else 'index.html')).read_text()
    # The static entry preloads its font, modules and catalogs; this document already contains them.
    html = re.sub(r'\s*<link rel="(?:module)?preload"[^>]*>', '', html)
    css = f'/* {(SITE / FONT_LICENSE).read_text()} */\n' + (SITE / f'{entry}.css').read_text()
    for path, mime in ART.items():
        data = base64.b64encode((SITE / path).read_bytes()).decode('ascii')
        css = css.replace('./' + path, f'data:{mime};base64,{data}')
    html = html.replace(f'<link rel="stylesheet" href="./{entry}.css" />', f'<style>{css}</style>')
    catalog = json.dumps([json.loads((SITE / p).read_text()) for p in files], separators=(',', ':'))
    catalog = catalog.replace('<', r'\u003c')  # JSON is data, even inside an HTML script element.
    js = re.sub(r'</script', r'<\\/script', js, flags=re.I)
    html = html.replace(f'<script type="module" src="./{entry}.js"></script>',
                        f'<script id="quarry-catalog" type="application/json">{catalog}</script>'
                        f'<script type="module">{js}</script>')
    page = html.encode()
    return page, gzip.compress(page, compresslevel=6, mtime=0), f'W/"{hashlib.sha256(page).hexdigest()}"'


class Preview(SimpleHTTPRequestHandler):
    def send_head(self):
        path = urlsplit(self.path).path
        if path not in ('/', '/index.html', '/quarry.html', '/classic.html'):
            return super().send_head()
        # Rebuild on source edits, not on every navigation. No output goes into site/.
        start = perf_counter()
        try:
            sources = [*map(SITE.joinpath, INPUTS), *sorted(SITE.glob('*.js'))]
            page, compressed, etag = quarry_page(path == '/classic.html', tuple(p.stat().st_mtime_ns for p in sources))
        except (OSError, subprocess.CalledProcessError) as e:
            self.log_error('Quarry preview: %s', e)
            self.send_error(500, 'Could not build the quarry preview; see the server log.')
            return None
        matches = self.headers.get('If-None-Match', '').split(',')
        unchanged = any(tag.strip().removeprefix('W/') in ('*', etag[2:]) for tag in matches)
        self.send_response(304 if unchanged else 200)
        self.send_header('Server-Timing', f'quarry;dur={(perf_counter() - start) * 1000:.2f}')
        self.send_header('ETag', etag)
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('Vary', 'Accept-Encoding')
        if unchanged:
            self.end_headers()
            return None
        if 'gzip' in (e.strip() for e in self.headers.get('Accept-Encoding', '').lower().split(',')):
            self.send_header('Content-Encoding', 'gzip')
            page = compressed
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(page)))
        self.end_headers()
        return io.BytesIO(page)


if __name__ == '__main__':
    port = int(os.environ.get('PORT', '8000'))
    ThreadingHTTPServer(('127.0.0.1', port), partial(Preview, directory=SITE)).serve_forever()
