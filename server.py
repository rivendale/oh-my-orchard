#!/usr/bin/env python3
"""Hardened localhost server for Oh! My Orchard! (127.0.0.1:8792) with Range video streaming."""

from __future__ import annotations

import argparse
import mimetypes
import os
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; "
    "media-src 'self'; connect-src 'self' blob:; frame-ancestors 'none'; form-action 'none'; "
    "base-uri 'none'; object-src 'none'"
)
RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")

mimetypes.add_type("video/mp4", ".mp4")
mimetypes.add_type("video/webm", ".webm")


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True


class OrchardHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def list_directory(self, path):
        self.send_error(404, "Not Found")
        return None

    def end_headers(self):
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _serve_range(self, file_path: Path, range_header: str) -> bool:
        m = RANGE_RE.match(range_header.strip())
        if not m or not file_path.is_file():
            return False
        file_size = file_path.stat().st_size
        start_s, end_s = m.groups()
        if start_s == "" and end_s == "":
            return False
        if start_s == "":
            length = int(end_s)
            start = max(0, file_size - length)
            end = file_size - 1
        else:
            start = int(start_s)
            end = int(end_s) if end_s else file_size - 1
        if start >= file_size or end < start:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{file_size}")
            self.end_headers()
            return True
        end = min(end, file_size - 1)
        chunk_len = end - start + 1
        ctype = self.guess_type(str(file_path))

        self.send_response(206)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
        self.send_header("Content-Length", str(chunk_len))
        self.end_headers()

        with file_path.open("rb") as f:
            f.seek(start)
            remaining = chunk_len
            while remaining > 0:
                buf = f.read(min(65536, remaining))
                if not buf:
                    break
                self.wfile.write(buf)
                remaining -= len(buf)
        return True

    def do_GET(self):
        host = (self.headers.get("Host") or "").split(":", 1)[0].lower()
        if host not in {"127.0.0.1", "localhost"}:
            self.send_error(403, "Forbidden Host")
            return
        if self.path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        clean_path = self.path.split("?", 1)[0]
        if clean_path.startswith("/tests/") or clean_path.endswith(".py") or clean_path.endswith(".md"):
            self.send_error(404, "Not Found")
            return

        range_header = self.headers.get("Range")
        if range_header:
            local_path = Path(self.translate_path(self.path)).resolve()
            if ROOT in local_path.parents and local_path.is_file():
                if self._serve_range(local_path, range_header):
                    return
        super().do_GET()

    def log_message(self, fmt, *args):
        print(f"[oh-my-orchard] {self.address_string()} - {fmt % args}", flush=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8792)
    args = p.parse_args()
    srv = ReusableThreadingHTTPServer((args.host, args.port), OrchardHandler)
    print(f"Oh! My Orchard! listening on http://{args.host}:{args.port}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
