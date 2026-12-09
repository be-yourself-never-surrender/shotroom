#!/usr/bin/env python3
"""Shotroom Python 3 Local Studio Engine Server.

Zero-dependency stdlib server that can host Shotroom locally without Node.js,
providing:
  - Static SPA serving from dist/
  - POST /api/ai-proxy   : SSRF-hardened BYOK AI gateway relay (OpenAI, 9router, Kling, Fal, etc.)
  - GET  /api/health     : Studio runtime diagnostics (Python, FFmpeg, project store)
  - GET/PUT/DELETE /api/projects[/:id] : Local disk project library (~/.shotroom/projects)
  - POST /api/export/edl : Instant CMX 3600 .edl conversion for DaVinci Resolve / Premiere
  - POST /api/export/otio: Instant ASWF OpenTimelineIO .otio conversion
  - POST /api/comfyui/queue : Local ComfyUI prompt queue bridge (when COMFYUI_URL is set)
"""

from __future__ import annotations

import base64
import ipaddress
import json
import mimetypes
import os
import re
import shutil
import socket
import sys
import urllib.error
import urllib.parse
import urllib.request
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from . import __version__
from .comfyui_compiler import compile_flux_still_workflow, compile_video_i2v_workflow
from .continuity_auditor import audit_project_continuity
from .fountain_parser import export_cmx3600_edl, export_fcpxml, export_opentimelineio
from .subtitle_engine import export_ass_karaoke
from dataclasses import asdict

ROOT_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT_DIR / "dist"
DEFAULT_PROJECTS_DIR = Path(
    os.environ.get("SHOTROOM_PROJECTS_DIR", str(Path.home() / ".shotroom" / "projects"))
)
MAX_BODY_BYTES = 18 * 1024 * 1024
ALLOWED_UPSTREAM_HEADERS = {
    "authorization",
    "content-type",
    "accept",
    "x-api-key",
    "xi-api-key",
    "anthropic-version",
    "openai-organization",
    "http-referer",
    "x-title",
}


def is_safe_upstream_url(raw_url: str, allow_local_ai: bool = False) -> tuple[bool, str]:
    """Validate an outbound AI proxy target URL against SSRF & cloud metadata endpoints."""
    try:
        parsed = urllib.parse.urlparse(raw_url)
    except ValueError:
        return False, "Malformed URL."

    if parsed.scheme not in ("http", "https"):
        return False, "Only http and https URLs are permitted."

    host = (parsed.hostname or "").strip().lower()
    if not host:
        return False, "Missing upstream hostname."

    if host in ("169.254.169.254", "metadata.google.internal", "metadata"):
        return False, "Cloud metadata endpoints are blocked."

    if host in ("localhost", "127.0.0.1", "::1", "0.0.0.0"):
        if allow_local_ai:
            return True, "ok"
        return False, "Loopback hosts are blocked (set ALLOW_LOCAL_AI=1 for local Ollama/ComfyUI)."

    # Direct IP check
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_link_local or ip.is_multicast or ip.is_reserved:
            return False, "Link-local or reserved IP addresses are blocked."
        if ip.is_private or ip.is_loopback:
            if allow_local_ai:
                return True, "ok"
            return False, "Private IP ranges are blocked."
        return True, "ok"
    except ValueError:
        pass

    # DNS resolution check to prevent DNS rebinding onto private ranges
    try:
        infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80))
        for info in infos:
            addr = info[4][0]
            ip = ipaddress.ip_address(addr)
            if ip.is_link_local or ip.is_multicast:
                return False, "Resolved link-local address is blocked."
            if (ip.is_private or ip.is_loopback) and not allow_local_ai:
                return False, "Resolved private/loopback address is blocked."
    except OSError:
        # Allow DNS failure to fail naturally during upstream fetch rather than crashing validation
        pass

    return True, "ok"


def sanitize_project_id(raw_id: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "", raw_id)[:80]
    return cleaned or "untitled"


class ShotroomStudioHandler(BaseHTTPRequestHandler):
    server_version = f"ShotroomPythonEngine/{__version__}"
    dist_dir: Path = DIST_DIR
    projects_dir: Path = DEFAULT_PROJECTS_DIR
    allow_local_ai: bool = os.environ.get("ALLOW_LOCAL_AI", "0") == "1"

    def log_message(self, fmt: str, *args: Any) -> None:
        sys.stdout.write(f"[shotroom-py] {self.address_string()} - {fmt % args}\n")

    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(raw)

    def _read_json_body(self) -> tuple[dict[str, Any] | None, str | None]:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return None, "Empty request body."
        if length > MAX_BODY_BYTES:
            return None, "Payload exceeds 18 MB limit."
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
            if not isinstance(data, dict):
                return None, "JSON object expected."
            return data, None
        except Exception:
            return None, "Invalid JSON payload."

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            self.projects_dir.mkdir(parents=True, exist_ok=True)
            saved_count = len(list(self.projects_dir.glob("*.shotroom.json")))
            self._send_json(
                200,
                {
                    "ok": True,
                    "service": "shotroom-python-engine",
                    "version": __version__,
                    "python": sys.version.split()[0],
                    "ffmpegAvailable": bool(shutil.which("ffmpeg")),
                    "comfyuiConfigured": bool(os.environ.get("COMFYUI_URL")),
                    "savedProjects": saved_count,
                },
            )
            return

        if path == "/api/projects":
            self.projects_dir.mkdir(parents=True, exist_ok=True)
            items = []
            for p in sorted(self.projects_dir.glob("*.shotroom.json"), key=lambda f: f.stat().st_mtime, reverse=True):
                try:
                    data = json.loads(p.read_text(encoding="utf-8"))
                    items.append(
                        {
                            "id": p.name.replace(".shotroom.json", ""),
                            "title": data.get("title", "UNTITLED PROJECT"),
                            "shotCount": len(data.get("shots") or []),
                            "updatedAt": data.get("updatedAt") or int(p.stat().st_mtime * 1000),
                        }
                    )
                except Exception:
                    continue
            self._send_json(200, {"projects": items})
            return

        if path.startswith("/api/projects/"):
            pid = sanitize_project_id(path.split("/api/projects/", 1)[1])
            target = self.projects_dir / f"{pid}.shotroom.json"
            if not target.exists():
                self._send_json(404, {"error": "Project not found."})
                return
            self._send_json(200, json.loads(target.read_text(encoding="utf-8")))
            return

        if path == "/api/ai-proxy":
            self._send_json(405, {"error": "Method not allowed. Use POST."})
            return

        self._serve_static(path)

    def do_PUT(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if not parsed.path.startswith("/api/projects/"):
            self._send_json(404, {"error": "Unknown endpoint."})
            return
        pid = sanitize_project_id(parsed.path.split("/api/projects/", 1)[1])
        body, err = self._read_json_body()
        if err or body is None:
            self._send_json(400, {"error": err or "Invalid body."})
            return
        self.projects_dir.mkdir(parents=True, exist_ok=True)
        target = self.projects_dir / f"{pid}.shotroom.json"
        target.write_text(json.dumps(body, indent=2), encoding="utf-8")
        self._send_json(200, {"ok": True, "id": pid, "path": str(target)})

    def do_DELETE(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if not parsed.path.startswith("/api/projects/"):
            self._send_json(404, {"error": "Unknown endpoint."})
            return
        pid = sanitize_project_id(parsed.path.split("/api/projects/", 1)[1])
        target = self.projects_dir / f"{pid}.shotroom.json"
        if target.exists():
            target.unlink()
        self._send_json(200, {"ok": True, "deleted": pid})

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/ai-proxy":
            self._handle_ai_proxy()
            return

        if path == "/api/export/edl":
            body, err = self._read_json_body()
            if err or body is None:
                self._send_json(400, {"error": err or "Invalid project JSON."})
                return
            edl = export_cmx3600_edl(body).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Disposition", 'attachment; filename="shotroom.edl"')
            self.send_header("Content-Length", str(len(edl)))
            self.end_headers()
            self.wfile.write(edl)
            return

        if path == "/api/export/otio":
            body, err = self._read_json_body()
            if err or body is None:
                self._send_json(400, {"error": err or "Invalid project JSON."})
                return
            self._send_json(200, export_opentimelineio(body))
            return

        if path == "/api/export/fcpxml":
            body, err = self._read_json_body()
            if err or body is None:
                self._send_json(400, {"error": err or "Invalid project JSON."})
                return
            xml_bytes = export_fcpxml(body).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/xml; charset=utf-8")
            self.send_header("Content-Disposition", 'attachment; filename="shotroom.fcpxml"')
            self.send_header("Content-Length", str(len(xml_bytes)))
            self.end_headers()
            self.wfile.write(xml_bytes)
            return

        if path == "/api/export/ass":
            body, err = self._read_json_body()
            if err or body is None:
                self._send_json(400, {"error": err or "Invalid project JSON."})
                return
            ass_bytes = export_ass_karaoke(body).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Disposition", 'attachment; filename="shotroom_karaoke.ass"')
            self.send_header("Content-Length", str(len(ass_bytes)))
            self.end_headers()
            self.wfile.write(ass_bytes)
            return

        if path == "/api/audit/continuity":
            body, err = self._read_json_body()
            if err or body is None:
                self._send_json(400, {"error": err or "Invalid project JSON."})
                return
            self._send_json(200, asdict(audit_project_continuity(body)))
            return

        if path == "/api/comfyui/compile":
            body, err = self._read_json_body()
            if err or body is None:
                self._send_json(400, {"error": err or "Invalid request payload."})
                return
            shot = body.get("shot") or {}
            bible = body.get("bible") or {}
            mode = str(body.get("mode") or "still")
            graph = (
                compile_video_i2v_workflow(shot, bible)
                if mode == "i2v"
                else compile_flux_still_workflow(shot, bible)
            )
            self._send_json(200, graph)
            return

        if path == "/api/comfyui/queue":
            comfy_base = os.environ.get("COMFYUI_URL", "").rstrip("/")
            if not comfy_base:
                self._send_json(
                    503,
                    {"error": "COMFYUI_URL is not configured (e.g. COMFYUI_URL=http://127.0.0.1:8188)."},
                )
                return
            body, err = self._read_json_body()
            if err or body is None:
                self._send_json(400, {"error": err or "Invalid workflow payload."})
                return
            req = urllib.request.Request(
                f"{comfy_base}/prompt",
                data=json.dumps(body).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=45) as resp:
                    resp_body = resp.read()
                    self.send_response(resp.status)
                    self.send_header("Content-Type", "application/json")
                    self.send_header("Content-Length", str(len(resp_body)))
                    self.end_headers()
                    self.wfile.write(resp_body)
            except Exception as exc:
                self._send_json(502, {"error": f"ComfyUI bridge error: {exc}"})
            return

        self._send_json(404, {"error": "Unknown API endpoint."})

    def _handle_ai_proxy(self) -> None:
        payload, err = self._read_json_body()
        if err or payload is None:
            self._send_json(400, {"error": err or "Invalid request."})
            return

        target_url = str(payload.get("url") or "").strip()
        if not target_url:
            self._send_json(400, {"error": "Missing target url."})
            return

        safe, reason = is_safe_upstream_url(target_url, allow_local_ai=self.allow_local_ai)
        if not safe:
            self._send_json(403, {"error": reason})
            return

        method = str(payload.get("method") or "POST").upper()
        if method not in ("GET", "POST", "PUT", "PATCH", "DELETE"):
            self._send_json(405, {"error": f"Unsupported method {method}."})
            return

        raw_headers = payload.get("headers") or {}
        forward_headers: dict[str, str] = {"User-Agent": f"ShotroomEngine/{__version__}"}
        if isinstance(raw_headers, dict):
            for k, v in raw_headers.items():
                if str(k).lower() in ALLOWED_UPSTREAM_HEADERS and v is not None:
                    forward_headers[str(k)] = str(v)

        out_body: bytes | None = None
        if method != "GET" and payload.get("body") is not None:
            if isinstance(payload["body"], str):
                out_body = payload["body"].encode("utf-8")
            else:
                out_body = json.dumps(payload["body"]).encode("utf-8")
                forward_headers.setdefault("Content-Type", "application/json")

        req = urllib.request.Request(
            target_url,
            data=out_body,
            headers=forward_headers,
            method=method,
        )

        try:
            with urllib.request.urlopen(req, timeout=110) as resp:
                raw_resp = resp.read()
                ctype = resp.headers.get("Content-Type", "application/json")
                if payload.get("responseType") == "base64":
                    self._send_json(
                        resp.status,
                        {
                            "contentType": ctype,
                            "base64": base64.b64encode(raw_resp).decode("ascii"),
                        },
                    )
                    return
                self.send_response(resp.status)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(raw_resp)))
                self.end_headers()
                self.wfile.write(raw_resp)
        except urllib.error.HTTPError as exc:
            err_raw = exc.read()
            self.send_response(exc.code)
            self.send_header("Content-Type", exc.headers.get("Content-Type", "application/json"))
            self.send_header("Content-Length", str(len(err_raw)))
            self.end_headers()
            self.wfile.write(err_raw)
        except Exception as exc:
            self._send_json(502, {"error": f"Upstream AI gateway error: {exc}"})

    def _serve_static(self, req_path: str) -> None:
        clean = req_path.lstrip("/") or "index.html"
        candidate = (self.dist_dir / clean).resolve()
        dist_root = self.dist_dir.resolve()
        if not str(candidate).startswith(str(dist_root)) or not candidate.is_file():
            candidate = dist_root / "index.html"
        if not candidate.is_file():
            self._send_json(
                503,
                {"error": "dist/index.html not found. Run 'yarn build' before starting the server."},
            )
            return
        mime, _ = mimetypes.guess_type(str(candidate))
        data = candidate.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        if "/assets/" in req_path:
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)


def run_server(host: str = "127.0.0.1", port: int = 8787) -> None:
    server = ThreadingHTTPServer((host, port), ShotroomStudioHandler)
    print(f"[shotroom-python-engine] Listening on http://{host}:{port} (dist={DIST_DIR})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[shotroom-python-engine] Shutting down cleanly.")
    finally:
        server.server_close()


if __name__ == "__main__":
    bind_host = os.environ.get("HOST", "127.0.0.1")
    bind_port = int(os.environ.get("PORT", "8787"))
    run_server(bind_host, bind_port)
