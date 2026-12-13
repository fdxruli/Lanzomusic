"""Preview-only metadata resolver. Never downloads or proxies audio."""
import json
import os
import subprocess
import sys
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler
from importlib.metadata import version
from urllib.parse import unquote, urlsplit

VERSION = "2026.12.12"
SOURCES = {
  "goldberg-01": {
    "id": "goldberg-01",
    "title": "Goldberg Variations, BWV 988 — Variatio 1",
    "duration": 116,
    "file": "Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations,_BWV_988_(Piano)_-_02_Variatio_1_a_1_Clav.mp3",
    "dir": "6/6c",
    "artist": "Kimiko Ishizaka",
    "album": "The Open Goldberg Variations",
    "license": "https://creativecommons.org/publicdomain/zero/1.0/",
    "url": "https://upload.wikimedia.org/wikipedia/commons/6/6c/Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations%2C_BWV_988_(Piano)_-_02_Variatio_1_a_1_Clav.mp3",
    "evidence": "https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations%2C_BWV_988_(Piano)_-_02_Variatio_1_a_1_Clav.mp3"
  },
  "goldberg-02": {
    "id": "goldberg-02",
    "title": "Goldberg Variations, BWV 988 — Variatio 2",
    "duration": 124,
    "file": "Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations,_BWV_988_(Piano)_-_03_Variatio_2_a_1_Clav.mp3",
    "dir": "a/a9",
    "artist": "Kimiko Ishizaka",
    "album": "The Open Goldberg Variations",
    "license": "https://creativecommons.org/publicdomain/zero/1.0/",
    "url": "https://upload.wikimedia.org/wikipedia/commons/a/a9/Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations%2C_BWV_988_(Piano)_-_03_Variatio_2_a_1_Clav.mp3",
    "evidence": "https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations%2C_BWV_988_(Piano)_-_03_Variatio_2_a_1_Clav.mp3"
  }
}
TTL = 60
LOCK = threading.Lock()
RATE_LOCK = threading.Lock()
REQUESTS = deque()
CACHE = {}
BRANCH = "fix/lm-playback-002"
ALIAS = "lanzo-music-git-fix-lm-playback-002-fdxrulis-projects.vercel.app"
UA = "LanzoMusic/0.2 (authorized CC0 audio pilot; https://github.com/fdxruli/Lanzomusic)"

class ResolverError(Exception):
    def __init__(self, status, code):
        super().__init__(code)
        self.status = status
        self.code = code

def allowed_request(headers, env=None):
    # Existing Vercel Deployment Protection is the authentication boundary.
    # Origin validation is CSRF defense, not independent authentication.
    env = os.environ if env is None else env
    host = headers.get("Host", "")
    return (env.get("VERCEL_ENV") == "preview"
            and env.get("VERCEL_GIT_COMMIT_REF") == BRANCH
            and bool(env.get("VERCEL_URL"))
            and host in (env["VERCEL_URL"], ALIAS)
            and headers.get("Origin") == "https://" + host
            and headers.get("Sec-Fetch-Site", "same-origin") == "same-origin")

def same_resource(value, expected):
    if not isinstance(value, str):
        return False
    try:
        a, b = urlsplit(value), urlsplit(expected)
        return (a.scheme == "https" and a.netloc == "upload.wikimedia.org"
                and not a.query and not a.fragment
                and unquote(a.path) == unquote(b.path))
    except ValueError:
        return False

def rate_limit():
    now = time.monotonic()
    with RATE_LOCK:
        while REQUESTS and now - REQUESTS[0] >= 60:
            REQUESTS.popleft()
        if len(REQUESTS) >= 20:
            raise ResolverError(429, "RATE_LIMIT")
        REQUESTS.append(now)

def resolve(track_id):
    if not isinstance(track_id, str) or track_id not in SOURCES:
        raise ResolverError(404, "SOURCE_NOT_REGISTERED")
    rate_limit()
    started = time.monotonic()
    if not LOCK.acquire(timeout=1):
        raise ResolverError(429, "RESOLVER_BUSY")
    try:
        cached = CACHE.get(track_id)
        now = time.monotonic()
        if cached and cached["deadline"] > now:
            return {**cached["value"], "ttlMs": max(1, int((cached["deadline"]-now)*1000)),
                    "cached": True, "resolutionMs": round((now-started)*1000)}
        CACHE.pop(track_id, None)
        source = SOURCES[track_id]
        if version("yt-dlp") != VERSION:
            raise ResolverError(503, "VERSION_MISMATCH")
        # Fixed URL, generic extractor only, no shell, no cookies, no downloads.
        cmd = [sys.executable, "-m", "yt_dlp", "--ignore-config",
               "--use-extractors", "generic", "--force-generic-extractor",
               "--skip-download", "--dump-single-json", "--no-playlist",
               "--no-cache-dir", "--no-warnings", "--socket-timeout", "5",
               "--retries", "0", "--extractor-retries", "0",
               "--user-agent", UA, "--", source["url"]]
        try:
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=9,
                                    check=False, env={**os.environ, "PYTHONPATH": os.pathsep.join(sys.path)})
        except subprocess.TimeoutExpired:
            raise ResolverError(504, "RESOLUTION_TIMEOUT") from None
        if result.returncode != 0 or len(result.stdout) > 262144:
            raise ResolverError(502, "SOURCE_UNAVAILABLE")
        try:
            info = json.loads(result.stdout)
        except (TypeError, ValueError):
            raise ResolverError(502, "INVALID_RESOLUTION") from None
        if (not isinstance(info, dict) or not same_resource(info.get("url"), source["url"])
                or info.get("ext") != "mp3" or info.get("extractor_key") != "Generic"):
            raise ResolverError(502, "UNAPPROVED_MEDIA")
        value = {"id": track_id, "url": source["url"], "format": "mp3", "version": VERSION}
        CACHE[track_id] = {"value": value, "deadline": time.monotonic()+TTL}
        return {**value, "ttlMs": TTL*1000, "cached": False,
                "resolutionMs": round((time.monotonic()-started)*1000)}
    finally:
        LOCK.release()

class handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, value):
        body = json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        self.reply(405, {"error": "METHOD_NOT_ALLOWED"})

    def do_POST(self):
        if not allowed_request(self.headers):
            self.reply(403, {"error": "PREVIEW_ONLY"})
            return
        try:
            if self.headers.get("Content-Type", "").split(";")[0] != "application/json":
                raise ResolverError(415, "CONTENT_TYPE")
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 512:
                raise ResolverError(400, "INVALID_REQUEST")
            body = json.loads(self.rfile.read(size))
            if body == {"action": "status"}:
                if version("yt-dlp") != VERSION:
                    raise ResolverError(503, "VERSION_MISMATCH")
                self.reply(200, {"version": VERSION, "available": True, "sources": len(SOURCES),
                                 "download": False, "stream": True})
                return
            if not isinstance(body, dict) or set(body) != {"id"}:
                raise ResolverError(400, "INVALID_REQUEST")
            self.reply(200, resolve(body["id"]))
        except ResolverError as exc:
            self.reply(exc.status, {"error": exc.code})
        except (ValueError, TypeError):
            self.reply(400, {"error": "INVALID_REQUEST"})
        except Exception:
            self.reply(503, {"error": "RESOLVER_UNAVAILABLE"})
