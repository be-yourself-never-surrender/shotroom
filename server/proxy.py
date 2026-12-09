#!/usr/bin/env python3
"""
Shotroom Local Python AI & ComfyUI Relay Server (Zero External Dependencies).

Useful for film workstations running local ComfyUI, Ollama, or custom 9router gateways
that need a lightweight CORS-enabled /api/ai-proxy companion server.

Usage:
    python3 server/proxy.py --host 127.0.0.1 --port 8787
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOP_BY_HOP = {
    "host",
    "content-length",
    "connection",
    "accept-encoding",
    "transfer-encoding",
}


class ShotroomProxyHandler(BaseHTTPRequestHandler):
    allow_local = os.environ.get("SHOTROOM_ALLOW_LOCAL_PROXY", "true").lower() == "true"

    def _send_json(self, status: int, data: dict) -> None:
        raw = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()
        self.wfile.write(raw)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()

    def do_GET(self) -> None:
        if self.path.rstrip("/") == "/api/health":
            self._send_json(200, {"ok": True, "service": "shotroom-python-proxy"})
            return
        self._send_json(405, {"error": "Method not allowed"})

    def do_POST(self) -> None:
        if self.path.rstrip("/") != "/api/ai-proxy":
            self._send_json(404, {"error": "Not found"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(length)
            payload = json.loads(raw_body.decode("utf-8"))
        except Exception:
            self._send_json(400, {"error": "Invalid JSON body"})
            return

        target_url = str(payload.get("url", "")).strip()
        parsed = urllib.parse.urlparse(target_url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            self._send_json(400, {"error": "Only http:// and https:// URLs are supported"})
            return

        if not self.allow_local and (
            parsed.hostname in ("localhost", "127.0.0.1", "0.0.0.0", "::1")
            or parsed.hostname.startswith("169.254.")
        ):
            self._send_json(403, {"error": "Target host blocked by proxy policy"})
            return

        method = str(payload.get("method", "POST")).upper()
        headers = {"User-Agent": "Shotroom-Python-Proxy/1.0"}
        for key, value in (payload.get("headers") or {}).items():
            if str(key).lower() not in HOP_BY_HOP:
                headers[str(key)] = str(value)

        body_data = None
        if "body" in payload and payload["body"] is not None and method != "GET":
            body_val = payload["body"]
            body_data = (
                body_val.encode("utf-8")
                if isinstance(body_val, str)
                else json.dumps(body_val).encode("utf-8")
            )

        req = urllib.request.Request(
            target_url, data=body_data, headers=headers, method=method
        )
        try:
            with urllib.request.urlopen(req, timeout=170) as upstream:
                status = upstream.status
                ctype = upstream.headers.get("Content-Type", "application/octet-stream")
                content = upstream.read()
        except urllib.error.HTTPError as err:
            status = err.code
            ctype = err.headers.get("Content-Type", "application/json")
            content = err.read()
        except Exception as err:
            self._send_json(502, {"error": str(err)})
            return

        if payload.get("responseType") == "base64":
            self._send_json(
                status,
                {
                    "ok": 200 <= status < 300,
                    "status": status,
                    "contentType": ctype,
                    "base64": base64.b64encode(content).decode("ascii"),
                },
            )
            return

        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(content)


def main() -> None:
    parser = argparse.ArgumentParser(description="Shotroom Python AI Proxy Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8787)
    args = parser.parse_args()
    httpd = ThreadingHTTPServer((args.host, args.port), ShotroomProxyHandler)
    print(f"Shotroom Python AI Proxy listening on http://{args.host}:{args.port}")
    httpd.serve_forever()


if __name__ == "__main__":
    main()
