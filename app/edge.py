"""أول طبقة تستقبل الطلب: ملفات الواجهة من الذاكرة، وترويسات الحماية، وحد حجم الطلب."""
import gzip
import hashlib
import mimetypes
import re
from pathlib import Path

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse, Response

from app.security import PRODUCTION

STATIC = Path(__file__).parent / "static"
MAX_BODY = 100_000
PAGES = {"/": "index.html", "/admin": "admin.html"}
TYPES = {".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".html": "text/html; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2"}

SECURITY = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; "
                               "base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
}
if PRODUCTION:
    SECURITY["Strict-Transport-Security"] = "max-age=31536000"


def _load():
    files = {}
    for path in STATIC.rglob("*"):
        if path.is_file():
            files["/static/" + path.relative_to(STATIC).as_posix()] = path.read_bytes()

    def version(match):
        # رقم النسخة من محتوى الملف، فالمتصفح يجيب الجديد تلقائياً بعد أي تعديل
        return f"{match[1]}?v={hashlib.sha256(files[match[1]]).hexdigest()[:10]}".encode()

    def stamp(body):
        return re.sub(rb"(/static/[\w./-]+)\?v=\w+", lambda m: version({1: m[1].decode()}), body)

    out = {}
    for url, body in [*files.items(), *((page, files["/static/" + name]) for page, name in PAGES.items())]:
        suffix = Path(PAGES.get(url, url)).suffix
        body = stamp(body) if suffix == ".html" else body
        kind = TYPES.get(suffix) or mimetypes.guess_type(url)[0] or "application/octet-stream"
        packed = gzip.compress(body, 9) if suffix in (".js", ".css", ".html", ".svg") else None
        out[url] = (body, packed, kind, f'"{hashlib.sha256(body).hexdigest()[:20]}"')
    return out


class Edge:
    def __init__(self, app):
        self.app, self.files = app, _load()

    def _file(self, scope, headers):
        body, packed, kind, etag = self.files[scope["path"]]
        if scope["path"] in PAGES:
            cache = "no-cache"
        elif scope["query_string"].startswith(b"v="):
            cache = "public, max-age=31536000, immutable"
        else:
            cache = "public, max-age=86400"
        extra = {"Cache-Control": cache, "ETag": etag, "Vary": "Accept-Encoding", **SECURITY}
        if etag in headers.get("if-none-match", ""):
            return Response(status_code=304, headers=extra)
        if packed and "gzip" in headers.get("accept-encoding", ""):
            body, extra["Content-Encoding"] = packed, "gzip"
        return Response(body, media_type=kind, headers=extra)

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        headers = Headers(scope=scope)
        if scope["method"] in ("GET", "HEAD") and scope["path"] in self.files:
            return await self._file(scope, headers)(scope, receive, send)
        length = headers.get("content-length", "0")
        # المتصفح يرسل الحجم دائماً؛ طلب بلا حجم معروف مرفوض حتى لا يملأ الذاكرة
        if "transfer-encoding" in headers or not length.isdigit() or int(length) > MAX_BODY:
            return await JSONResponse({"detail": "الطلب كبير جداً"}, 413, headers=SECURITY)(scope, receive, send)

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                out = MutableHeaders(scope=message)
                for name, value in SECURITY.items():
                    out[name] = value
                if scope["path"].startswith("/api/"):
                    out["Cache-Control"] = "no-store"
            await send(message)

        await self.app(scope, receive, send_with_headers)
