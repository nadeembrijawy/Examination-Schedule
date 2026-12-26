from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from app.db import close_pool, db, open_pool
from app.edge import Edge
from app.routers.auth import auth_router
from app.routers.courses import courses_router
from app.routers.periods import periods_router
from app.routers.results import results_router
from app.routers.submissions import submissions_router
from app.security import check_config
from app.seed import seed

BASE = Path(__file__).parent


@asynccontextmanager
async def lifespan(app: FastAPI):
    check_config()
    open_pool()
    with db() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(1)")  # نسختان تقلعان معاً لا تزرعان مرتين
        conn.execute((BASE / "schema.sql").read_text(encoding="utf-8"))
        seed(conn)
        conn.execute("DELETE FROM rate_events WHERE at < now() - interval '1 day'")
    yield
    close_pool()


app = FastAPI(title="استطلاع برنامج الامتحان النظري", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.exception_handler(RequestValidationError)
async def invalid(request: Request, error: RequestValidationError):
    message = error.errors()[0]["msg"]
    message = message.removeprefix("Value error, ") if message.startswith("Value error, ") else "يرجى التأكد من البيانات المدخلة"
    return JSONResponse({"detail": message}, status_code=422)


app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(Edge)  # تُضاف أخيراً، فتكون أول من يستقبل الطلب


for module in (auth_router, periods_router, courses_router, submissions_router, results_router):
    app.include_router(module.router)
    if hasattr(module, "admin"):
        app.include_router(module.admin)

