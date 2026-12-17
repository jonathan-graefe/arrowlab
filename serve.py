#!/usr/bin/env python3
"""Serve ArrowLab from this folder for local use and development.

    python3 serve.py            -> http://127.0.0.1:8765  (this computer only)
    python3 serve.py --lan      -> also reachable from a phone on the same Wi-Fi

Files are sent with caching switched off so edits show up on reload.
"""
import http.server
import os
import socket
import sys

PORT = 8765


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.webmanifest': 'application/manifest+json'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def send_head(self):
        # only the app itself is served: hidden files and folders (.git, .claude) stay private
        if any(part.startswith('.') for part in self.path.split('?')[0].split('/') if part):
            self.send_error(404)
            return None
        return super().send_head()

    def log_message(self, fmt, *args):
        pass


def main():
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    lan = '--lan' in sys.argv
    host = '0.0.0.0' if lan else '127.0.0.1'
    with http.server.ThreadingHTTPServer((host, PORT), Handler) as server:
        print(f'ArrowLab on http://127.0.0.1:{PORT}')
        if lan:
            try:
                probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
                probe.connect(('192.0.2.1', 9))
                print(f'On your phone (same Wi-Fi): http://{probe.getsockname()[0]}:{PORT}')
                probe.close()
            except OSError:
                pass
        server.serve_forever()


if __name__ == '__main__':
    main()
