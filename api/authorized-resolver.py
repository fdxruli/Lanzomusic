"""Preview-only audio resolver. Never downloads or proxies audio."""
import json
import os
import re
import subprocess
import sys
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler
from importlib.metadata import version
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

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
YOUTUBE_TTL = 60
YOUTUBE_IDS = re.compile(r"^[A-Za-z0-9_-]{11}$")
YOUTUBE_REGISTRY_PATH = Path(__file__).resolve().parents[1] / ".vercel" / "youtube-authorizations.json"
YOUTUBE_REGISTRY_ENV = "LANZO_YOUTUBE_AUTHORIZATIONS_JSON"
PERSONAL_YOUTUBE_ENV = "LANZO_PERSONAL_YOUTUBE_ENABLED"
YOUTUBE_REGISTRY_MAX_BYTES = 65536
LOCK = threading.Lock()
RATE_LOCK = threading.Lock()
REQUESTS = deque()
CACHE = {}
BRANCH = "fix/lm-playback-002"
ALIAS = "lanzo-music-git-fix-lm-playback-002-fdxrulis-projects.vercel.app"
UA = "LanzoMusic/0.2 (authorized CC0 audio pilot; https://github.com/fdxruli/Lanzomusic)"
WORKER = "import json\nimport sys\nimport urllib.request\nfrom urllib.parse import unquote, urlsplit\nfrom yt_dlp import YoutubeDL\nfrom yt_dlp.networking.common import Response\nfrom yt_dlp.networking.exceptions import RequestError\n\nurl, ua = sys.argv[1:]\nexpected = urlsplit(url)\n\nclass NoRedirect(urllib.request.HTTPRedirectHandler):\n    def redirect_request(self, req, fp, code, msg, headers, newurl):\n        return None\n\n# No inherited proxy settings; redirects and every non-registered request are rejected.\nopener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())\nopened = []\nclass RestrictedYDL(YoutubeDL):\n    def urlopen(self, req):\n        target = req if isinstance(req, str) else req.url\n        p = urlsplit(target)\n        if (p.scheme != \"https\" or p.netloc != \"upload.wikimedia.org\"\n                or p.query or p.fragment or unquote(p.path) != unquote(expected.path)\n                or getattr(req, \"method\", \"GET\") != \"GET\"):\n            raise RequestError(\"Unregistered transport\")\n        try:\n            res = opener.open(urllib.request.Request(url, headers={\n                \"User-Agent\": ua, \"Accept-Encoding\": \"identity\",\n                \"Range\": \"bytes=0-1023\"\n            }), timeout=5)\n        except Exception as exc:\n            raise RequestError(\"Authorized source unavailable\", cause=exc) from None\n        if res.status not in (200,206) or res.headers.get_content_type() not in (\"audio/mpeg\",\"audio/mp3\",\"audio/x-mpeg\"):\n            res.close()\n            raise RequestError(\"Unexpected media type\")\n        opened.append(res)\n        # GenericIE detects direct audio from Content-Type. Only a bounded Range\n        # request is opened; no output file or transcoding is produced.\n        return Response(res, url, dict(res.headers.items()), res.status)\n\nopts = {\"quiet\": True, \"no_warnings\": True, \"skip_download\": True,\n        \"noplaylist\": True, \"cachedir\": False, \"socket_timeout\": 5,\n        \"extractor_retries\": 0, \"retries\": 0, \"allowed_extractors\": [\"generic\"]}\ntry:\n    with RestrictedYDL(opts) as ydl:\n        info = ydl.extract_info(url, download=False, ie_key=\"Generic\")\n        print(json.dumps({k: info.get(k) for k in (\"url\",\"ext\",\"extractor_key\",\"direct\")}))\nfinally:\n    for res in opened:\n        res.close()\n"
YOUTUBE_WORKER = "import json\nimport re\nimport sys\nfrom urllib.parse import urlsplit\nfrom yt_dlp import YoutubeDL\nfrom yt_dlp.networking.exceptions import RequestError\n\nvideo_id = sys.argv[1]\nif not re.fullmatch(r\"[A-Za-z0-9_-]{11}\", video_id):\n    raise SystemExit(2)\nweb_hosts = {\"youtube.com\", \"www.youtube.com\", \"music.youtube.com\", \"youtubei.googleapis.com\", \"youtube.googleapis.com\"}\n\nclass RegisteredYoutubeDL(YoutubeDL):\n    def urlopen(self, req):\n        target = req if isinstance(req, str) else req.url\n        method = getattr(req, \"method\", \"GET\").upper()\n        parsed = urlsplit(target)\n        host = (parsed.hostname or \"\").lower()\n        web_request = host in web_hosts and parsed.path.startswith(\"/\") and method in (\"GET\", \"POST\")\n        media_request = (host.endswith(\".googlevideo.com\") and parsed.path == \"/videoplayback\" and method == \"GET\")\n        if (parsed.scheme != \"https\" or parsed.username or parsed.password or parsed.port\n                or parsed.fragment or not (web_request or media_request)):\n            raise RequestError(\"Unregistered YouTube transport\")\n        return super().urlopen(req)\n\nopts = {\"quiet\": True, \"no_warnings\": True, \"skip_download\": True,\n        \"noplaylist\": True, \"cachedir\": False, \"ignoreconfig\": True,\n        \"socket_timeout\": 5, \"extractor_retries\": 0, \"retries\": 0,\n        \"allowed_extractors\": [\"youtube\"],\n        \"format\": \"140/bestaudio[ext=m4a]/bestaudio[ext=aac]\"}\nwith RegisteredYoutubeDL(opts) as ydl:\n    info = ydl.extract_info(\"https://www.youtube.com/watch?v=\" + video_id, download=False, ie_key=\"Youtube\")\n    print(json.dumps({k: info.get(k) for k in (\"url\", \"ext\", \"format_id\", \"acodec\", \"vcodec\", \"extractor_key\")}))\n"

def reject_duplicate_keys(pairs):
    value = {}
    for key, item in pairs:
        if key in value:
            raise ValueError("Duplicate registry key")
        value[key] = item
    return value

def load_youtube_sources(path=None):
    registry_path = YOUTUBE_REGISTRY_PATH if path is None else Path(path)
    try:
        if path is None and YOUTUBE_REGISTRY_ENV in os.environ:
            text = os.environ[YOUTUBE_REGISTRY_ENV]
            if len(text.encode("utf-8")) > YOUTUBE_REGISTRY_MAX_BYTES:
                raise ValueError("Registry too large")
        else:
            with registry_path.open("rb") as registry_file:
                contents = registry_file.read(YOUTUBE_REGISTRY_MAX_BYTES + 1)
            if len(contents) > YOUTUBE_REGISTRY_MAX_BYTES:
                raise ValueError("Registry too large")
            text = contents.decode("utf-8")
        raw = json.loads(text, object_pairs_hook=reject_duplicate_keys)
    except FileNotFoundError:
        if path is None and YOUTUBE_REGISTRY_ENV not in os.environ:
            return {}
        raise ResolverError(503, "INVALID_YOUTUBE_REGISTRY") from None
    except (OSError, UnicodeError, ValueError, RecursionError):
        raise ResolverError(503, "INVALID_YOUTUBE_REGISTRY") from None
    if (not isinstance(raw, dict) or set(raw) != {"videos"} or not isinstance(raw["videos"], list)
            or len(raw["videos"]) > 100):
        raise ResolverError(503, "INVALID_YOUTUBE_REGISTRY")
    sources = {}
    for item in raw["videos"]:
        if not isinstance(item, dict) or set(item) != {"id", "title", "artist", "album", "duration", "evidence"}:
            raise ResolverError(503, "INVALID_YOUTUBE_REGISTRY")
        video_id, title, artist, album, duration, evidence = (item[k] for k in ("id", "title", "artist", "album", "duration", "evidence"))
        try:
            evidence_url = urlsplit(evidence) if isinstance(evidence, str) else None
            duration_ok = type(duration) is int and 0 < duration <= 86400
        except (TypeError, ValueError):
            raise ResolverError(503, "INVALID_YOUTUBE_REGISTRY") from None
        if (not isinstance(video_id, str) or not YOUTUBE_IDS.fullmatch(video_id) or video_id in sources
                or not isinstance(title, str) or not title.strip() or len(title) > 240
                or not isinstance(artist, str) or not artist.strip() or len(artist) > 240
                or not isinstance(album, str) or len(album) > 240 or not duration_ok
                or not evidence_url or evidence_url.scheme != "https" or not evidence_url.hostname
                or evidence_url.username or evidence_url.password or evidence_url.fragment or len(evidence) > 2048):
            raise ResolverError(503, "INVALID_YOUTUBE_REGISTRY")
        sources[video_id] = {"id": video_id, "title": title.strip(), "artist": artist.strip(),
                             "album": album.strip(), "duration": duration, "evidence": evidence}
    return sources

def public_youtube_sources():
    return [{key: source[key] for key in ("id", "title", "artist", "album", "duration")}
            for source in load_youtube_sources().values()]

def youtube_resource(value):
    if not isinstance(value, str):
        return None
    try:
        parsed = urlsplit(value)
        host = (parsed.hostname or "").lower()
        expires = int(parse_qs(parsed.query).get("expire", [""])[0])
        if (parsed.scheme != "https" or not (host == "googlevideo.com" or host.endswith(".googlevideo.com"))
                or parsed.username or parsed.password or parsed.port or parsed.path != "/videoplayback"
                or parsed.fragment or not parsed.query):
            return None
        return expires
    except (TypeError, ValueError, IndexError):
        return None

def personal_youtube_enabled(env=None):
    env = os.environ if env is None else env
    if env.get(PERSONAL_YOUTUBE_ENV) != "1":
        return False
    if env.get("VERCEL_ENV") == "preview":
        return env.get("VERCEL_GIT_COMMIT_REF") == BRANCH and bool(env.get("VERCEL_URL"))
    # Only a loopback development adapter may opt in; the HTTP guard stays unchanged.
    return not env.get("VERCEL") and env.get("VERCEL_ENV") in (None, "development")

def classify_youtube_failure(stderr):
    # Only fixed diagnostic codes leave the backend; raw stderr may contain URLs.
    message = (stderr or "").lower()
    if "unregistered youtube transport" in message:
        return 502, "YOUTUBE_TRANSPORT_REJECTED"
    if re.search(r"sign in|log in|login required|confirm you.re not a bot|captcha|http(?: error| status)? (?:401|403|429|451)\b|not available in your country|age.restricted|private video|members.only", message):
        return 403, "YOUTUBE_ACCESS_REJECTED"
    if "requested format is not available" in message or "no video formats found" in message:
        return 502, "NO_COMPATIBLE_AUDIO"
    if re.search(r"modulenotfounderror|importerror|no module named|permissionerror|filenotfounderror", message):
        return 503, "YOUTUBE_WORKER_ERROR"
    if re.search(r"certificate verify failed|sslerror|connection refused|network is unreachable|temporary failure in name resolution|timed out|unable to download webpage|unable to download api page", message):
        return 502, "YOUTUBE_NETWORK_ERROR"
    if "video unavailable" in message or "this video is unavailable" in message:
        return 502, "YOUTUBE_VIDEO_UNAVAILABLE"
    return 502, "YOUTUBE_UNAVAILABLE"


def resolve_youtube(video_id):
    if not isinstance(video_id, str) or not YOUTUBE_IDS.fullmatch(video_id):
        raise ResolverError(400, "INVALID_VIDEO_ID")
    sources = load_youtube_sources()
    if video_id not in sources and not personal_youtube_enabled():
        raise ResolverError(404, "YOUTUBE_VIDEO_NOT_REGISTERED")
    rate_limit()
    started = time.monotonic()
    if not LOCK.acquire(timeout=1):
        raise ResolverError(429, "RESOLVER_BUSY")
    cache_id = "youtube:" + video_id
    try:
        now = time.monotonic()
        for key in list(CACHE):
            if CACHE[key]["deadline"] <= now:
                CACHE.pop(key, None)
        cached = CACHE.get(cache_id)
        if cached and cached["deadline"] > now:
            return {**cached["value"], "ttlMs": max(1, int((cached["deadline"] - now) * 1000)),
                    "cached": True, "resolutionMs": round((now - started) * 1000)}
        CACHE.pop(cache_id, None)
        if version("yt-dlp") != VERSION:
            raise ResolverError(503, "VERSION_MISMATCH")
        cmd = [sys.executable, "-c", YOUTUBE_WORKER, video_id]
        child_env = {key: os.environ[key] for key in ("PATH", "LANG", "LC_ALL", "SSL_CERT_FILE", "SSL_CERT_DIR") if key in os.environ}
        child_env.update(PYTHONPATH=os.pathsep.join(sys.path), PYTHONNOUSERSITE="1", HOME=os.environ.get("TEMP", "/tmp"))
        try:
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=9, check=False, env=child_env)
        except subprocess.TimeoutExpired:
            raise ResolverError(504, "RESOLUTION_TIMEOUT") from None
        if result.returncode != 0:
            status, code = classify_youtube_failure(result.stderr)
            print("LM_YOUTUBE_RESOLVER " + json.dumps({"code": code, "status": status, "exitCode": result.returncode, "latencyMs": round((time.monotonic() - started) * 1000)}), flush=True)
            raise ResolverError(status, code)
        if len(result.stdout) > 262144:
            raise ResolverError(502, "INVALID_RESOLUTION")
        try:
            info = json.loads(result.stdout)
        except (TypeError, ValueError):
            raise ResolverError(502, "INVALID_RESOLUTION") from None
        if not isinstance(info, dict):
            raise ResolverError(502, "INVALID_RESOLUTION")
        ext, audio_codec = info.get("ext"), info.get("acodec")
        if (info.get("extractor_key") != "Youtube"
                or info.get("vcodec") != "none" or ext not in ("m4a", "aac")
                or not isinstance(audio_codec, str) or not audio_codec.lower().startswith(("mp4a", "aac"))
                or not isinstance(info.get("format_id"), str)):
            raise ResolverError(502, "NO_COMPATIBLE_AUDIO")
        expires = youtube_resource(info.get("url"))
        remaining = expires - int(time.time()) - 10 if expires else 0
        ttl_ms = min(YOUTUBE_TTL * 1000, remaining * 1000)
        if ttl_ms <= 0:
            raise ResolverError(410, "YOUTUBE_RESOURCE_EXPIRED")
        value = {"videoId": video_id, "url": info["url"], "format": ext,
                 "formatId": info["format_id"], "expiresAt": expires, "version": VERSION}
        if len(CACHE) >= 100:
            CACHE.pop(next(iter(CACHE)))
        CACHE[cache_id] = {"value": value, "deadline": time.monotonic() + ttl_ms / 1000}
        return {**value, "ttlMs": ttl_ms, "cached": False,
                "resolutionMs": round((time.monotonic() - started) * 1000)}
    finally:
        LOCK.release()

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
        cmd = [sys.executable, "-c", WORKER, source["url"], UA]
        child_env = {key: os.environ[key] for key in ("PATH","LANG","LC_ALL","SSL_CERT_FILE","SSL_CERT_DIR") if key in os.environ}
        child_env.update(PYTHONPATH=os.pathsep.join(sys.path), PYTHONNOUSERSITE="1", HOME="/tmp")
        try:
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=9,
                                    check=False, env=child_env)
        except subprocess.TimeoutExpired:
            raise ResolverError(504, "RESOLUTION_TIMEOUT") from None
        if result.returncode != 0 or len(result.stdout) > 262144:
            raise ResolverError(502, "SOURCE_UNAVAILABLE")
        try:
            info = json.loads(result.stdout)
        except (TypeError, ValueError):
            raise ResolverError(502, "INVALID_RESOLUTION") from None
        if (not isinstance(info, dict) or not same_resource(info.get("url"), source["url"])
                or info.get("ext") != "mp3" or info.get("extractor_key") != "Generic" or info.get("direct") is not True):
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
                                 "download": False, "stream": True, "youtubeVideos": public_youtube_sources(),
                                 "youtubePersonal": personal_youtube_enabled()})
                return
            if not isinstance(body, dict):
                raise ResolverError(400, "INVALID_REQUEST")
            if set(body) == {"youtubeId"}:
                self.reply(200, resolve_youtube(body["youtubeId"]))
            elif set(body) == {"id"}:
                self.reply(200, resolve(body["id"]))
            else:
                raise ResolverError(400, "INVALID_REQUEST")
        except ResolverError as exc:
            self.reply(exc.status, {"error": exc.code})
        except (ValueError, TypeError):
            self.reply(400, {"error": "INVALID_REQUEST"})
        except Exception:
            self.reply(503, {"error": "RESOLVER_UNAVAILABLE"})
