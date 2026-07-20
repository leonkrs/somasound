# SOMA.TONE dev server — static, with Cache-Control: no-store so edited
# ES modules are never served stale. Usage: python serve.py [port]

import functools
import http.server
import os
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8093
ROOT = os.path.dirname(os.path.abspath(__file__))


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    # Python's mimetypes knows neither .mjs nor .wasm. Served as text/plain, the
    # vendored MediaPipe module is refused by strict MIME checking for module
    # scripts, HANDMADE's landmarker fails to build, and the sensor opens and
    # then closes again. The bundled app is unaffected — Tauri's asset protocol
    # sets these itself — so this is a dev-server correction only.
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.mjs': 'text/javascript',
        '.js': 'text/javascript',
        '.wasm': 'application/wasm',
    }

    def end_headers(self):
        # code is never stale; heavy forged assets may cache for an hour
        if self.path.startswith('/assets/'):
            self.send_header('Cache-Control', 'max-age=3600')
        else:
            self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass  # quiet — readouts breathe, they don't flicker


if __name__ == '__main__':
    handler = functools.partial(NoCacheHandler, directory=ROOT)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), handler)
    print(f'SOMA.TONE · serving {ROOT} at http://localhost:{PORT} (no-store)')
    server.serve_forever()
