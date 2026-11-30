#!/usr/bin/env python3
"""Local server for FlipCard.

Works like `python3 -m http.server`, with one difference: the app's page addresses
(/scan, /contacts, /follow-up, /events) return index.html, so reloading the browser
on any page shows that page instead of a 404. Real files are served as usual, and a
missing file (for example a wrong .js path) still returns 404.

Usage: python3 server.py [port]   (default port 8000)
"""
import http.server
import os
import sys
from urllib.parse import urlsplit

APP_ROUTES = {"/scan", "/contacts", "/follow-up", "/events"}
ROOT = os.path.dirname(os.path.abspath(__file__))


class AppHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def _rewrite_app_route(self):
        parts = urlsplit(self.path)
        route = parts.path.rstrip("/") or "/"
        if route in APP_ROUTES:
            self.path = "/index.html" + (f"?{parts.query}" if parts.query else "")

    def do_GET(self):
        self._rewrite_app_route()
        super().do_GET()

    def do_HEAD(self):
        self._rewrite_app_route()
        super().do_HEAD()

    def end_headers(self):
        # Always load the latest code while developing
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    # Localhost only: the app is not meant to be reachable from other machines
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), AppHandler) as httpd:
        print(f"FlipCard running at http://localhost:{port}  (Ctrl+C to stop)")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
