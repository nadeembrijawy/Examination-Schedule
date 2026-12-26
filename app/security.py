"""حماية مشتركة: عنوان الزائر، حدود المعدل، وفحص إعدادات النشر."""
import os
import re

from fastapi import HTTPException, Request

ON_VERCEL = bool(os.getenv("VERCEL"))
ON_RENDER = bool(os.getenv("RENDER"))
ON_RAILWAY = bool(os.getenv("RAILWAY_ENVIRONMENT") or os.getenv("RAILWAY_PROJECT_ID"))
PRODUCTION = ON_VERCEL or ON_RENDER or ON_RAILWAY or os.getenv("COOKIE_SECURE") == "1"
DEFAULT_PASSWORD = "ad1234min"


def client_ip(request: Request) -> str:
    # Vercel يكتب هذه الترويسة بنفسه، فلا يستطيع الزائر تزويرها هناك
    if ON_VERCEL:
        forwarded = request.headers.get("x-real-ip") or request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        if forwarded:
            return forwarded
    if ON_RENDER:
        # حافة Render تستبدل أي قيمة يرسلها الزائر هنا. لا نعتمد X-Forwarded-For لأنه قابل للتزوير
        real = request.headers.get("true-client-ip", "").strip()
        if real:
            return real
    if ON_RAILWAY:
        # حافة Railway تكتب X-Real-IP بنفسها وتستبدل ما يرسله الزائر
        real = request.headers.get("x-real-ip", "").strip()
        if real:
            return real
    return request.client.host if request.client else "?"


def hit(conn, bucket: str, client: str, limit: int, seconds: int, message: str) -> None:
    """يسجل محاولة ويرفضها إذا تجاوزت الحد. القفل يمنع الطلبات المتوازية من تجاوزه."""
    conn.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (bucket + client,))
    count = conn.execute(
        "SELECT count(*) AS n FROM rate_events WHERE bucket = %s AND client = %s "
        "AND at > now() - make_interval(secs => %s)",
        (bucket, client, seconds),
    ).fetchone()["n"]
    if count >= limit:
        raise HTTPException(429, message)
    conn.execute("INSERT INTO rate_events (bucket, client) VALUES (%s, %s)", (bucket, client))


def clean(value: str) -> str:
    """يحذف محارف التحكم (منها NUL الذي ترفضه PostgreSQL)، ويبقي الأسطر."""
    return re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", value)


def check_config() -> None:
    """على الإنترنت لا يقلع الموقع بإعدادات ضعيفة."""
    if not PRODUCTION:
        return
    password = os.getenv("ADMIN_PASSWORD", "")
    if len(password) < 12 or password == DEFAULT_PASSWORD:
        raise RuntimeError("ADMIN_PASSWORD مطلوبة: 12 محرفاً على الأقل وغير الافتراضية")
    if len(os.getenv("SECRET_KEY", "")) < 32:
        raise RuntimeError("SECRET_KEY مطلوب: 32 محرفاً على الأقل")
