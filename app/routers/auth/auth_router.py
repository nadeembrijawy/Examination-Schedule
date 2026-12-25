from fastapi import APIRouter, Cookie, HTTPException, Request, Response

from app.db import db
from app.routers.auth import auth_service as service
from app.routers.auth.auth_schema import LoginIn
from app.security import PRODUCTION, clean, client_ip, hit

router = APIRouter(prefix="/api/admin", tags=["auth"])


def require_admin(session: str = Cookie(default="")):
    if not service.valid_token(session):
        raise HTTPException(401, "سجّل الدخول أولاً")


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response):
    client = client_ip(request)
    # تُسجل المحاولة في معاملة مستقلة حتى لا يلغيها رفض كلمة السر
    with db() as conn:
        hit(conn, "login", client, service.MAX_ATTEMPTS, service.WINDOW, "محاولات كثيرة. جرّب بعد ربع ساعة.")
    with db() as conn:
        admin = conn.execute("SELECT password_hash FROM admins WHERE username = %s", (clean(body.username),)).fetchone()
        if not admin or not service.verify_password(body.password, admin["password_hash"]):
            raise HTTPException(401, "اسم المستخدم أو كلمة السر غلط")
        conn.execute("DELETE FROM rate_events WHERE bucket = 'login' AND client = %s", (client,))
    response.set_cookie(
        "session", service.make_token(body.username), max_age=service.SESSION_SECONDS,
        httponly=True, samesite="strict", secure=PRODUCTION,
    )
    return {"ok": True}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie("session")
    return {"ok": True}
