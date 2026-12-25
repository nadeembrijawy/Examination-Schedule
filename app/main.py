from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.db import db
from app.routers.auth import auth_router
from app.routers.courses import courses_router
from app.routers.periods import periods_router
from app.routers.results import results_router
from app.routers.submissions import submissions_router
from app.security import PRODUCTION, check_config
from app.seed import seed

BASE = Path(__file__).parent


@asynccontextmanager
async def lifespan(app: FastAPI):
    check_config()
    with db() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(1)")  # نسختان تقلعان معاً لا تزرعان مرتين
        conn.execute((BASE / "schema.sql").read_text(encoding="utf-8"))
        seed(conn)
        conn.execute("DELETE FROM rate_events WHERE at < now() - interval '1 day'")
    yield


app = FastAPI(title="استطلاع برنامج الامتحان النظري", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.exception_handler(RequestValidationError)
async def invalid(request: Request, error: RequestValidationError):
    message = error.errors()[0]["msg"]
    message = message.removeprefix("Value error, ") if message.startswith("Value error, ") else "تأكد من البيانات المدخلة"
    return JSONResponse({"detail": message}, status_code=422)


MAX_BODY = 100_000


@app.middleware("http")
async def security_headers(request: Request, call_next):
    length = request.headers.get("content-length", "0")
    if not length.isdigit() or int(length) > MAX_BODY:
        return JSONResponse({"detail": "الطلب كبير جداً"}, status_code=413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; "
        "base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
    )
    if PRODUCTION:
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


app.add_middleware(GZipMiddleware, minimum_size=1000)


for module in (auth_router, periods_router, courses_router, submissions_router, results_router):
    app.include_router(module.router)
    if hasattr(module, "admin"):
        app.include_router(module.admin)


@app.get("/")
def student_page():
    return FileResponse(BASE / "static" / "index.html")


@app.get("/admin")
def admin_page():
    return FileResponse(BASE / "static" / "admin.html")


app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")
