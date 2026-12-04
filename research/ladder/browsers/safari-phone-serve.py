"""Serve a copy of site/ whose page also loads auto.js, and collect what it reports."""
import sys, time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

class Handler(SimpleHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get('content-length', 0))).decode()
        with open(sys.argv[3], 'a') as f: f.write(body + '\n')
        self.send_response(204); self.end_headers()
    def log_message(self, *a): pass

ThreadingHTTPServer(('127.0.0.1', int(sys.argv[2])), partial(Handler, directory=sys.argv[1])).serve_forever()
