"""كشف الردود الآلية: رمز موقّع يربط الإرسال بفحص الرقم، وعلامات تساعد الأدمن على المراجعة."""
import hashlib
import hmac
import re
import time

from fastapi import HTTPException, Request

from app.routers.auth.auth_service import SECRET
from app.security import client_ip

MIN_SECONDS = 3           # أقل وقت بين صفحة البيانات والإرسال
MAX_SECONDS = 14 * 86400  # المسودة المحفوظة تبقى صالحة أسبوعين
FAST_SECONDS = 8          # أسرع من هيك مقبول، لكنه مشبوه
MINUTE_BURST, HOUR_BURST = 20, 60  # ردود من نفس المصدر


def _sign(*parts) -> str:
    return hmac.new(SECRET, "|".join(map(str, parts)).encode(), hashlib.sha256).hexdigest()[:32]


def make_token(number: str, client_key: str, at: float | None = None) -> str:
    stamp = int((time.time() if at is None else at) * 1000)
    return f"{stamp}.{_sign('start', number, client_key, stamp)}"


def seconds_since(token: str, number: str, client_key: str) -> float:
    """الوقت منذ فحص الرقم. الواجهة تطلب رمزاً جديداً وحدها عند 428."""
    stamp, _, signature = token.partition(".")
    if stamp.isascii() and stamp.isdigit() and len(stamp) < 16:
        if hmac.compare_digest(signature.encode(), _sign("start", number, client_key, stamp).encode()):
            seconds = time.time() - int(stamp) / 1000
            if MIN_SECONDS <= seconds <= MAX_SECONDS:
                return seconds
    raise HTTPException(428, "تعذّر التحقق من الإرسال. يرجى المحاولة مرة أخرى.")


def source_of(request: Request) -> str:
    """بصمة للشبكة ونوع المتصفح معاً. لا نحفظ العنوان نفسه."""
    return _sign("source", client_ip(request), request.headers.get("user-agent", ""))[:16]


def odd_name(name: str) -> bool:
    words = name.split()
    return (not all(re.fullmatch(r"[^\W\d_\u0640][\w\u0640\u064b-\u0652'’.\-]*", w) and not re.search(r"[\d_]", w) for w in words)
            or bool(re.search(r"(.)\1{3}", name)) or all(len(w) <= 2 for w in words))


def flags(row) -> list[str]:
    found = []
    if row["trap"]:
        found.append("عبّى خانة مخفية")
    if row["took"] is not None and row["took"] < FAST_SECONDS:
        found.append("سريع جداً")
    if row["source"] and (row["in_minute"] >= MINUTE_BURST or row["in_hour"] >= HOUR_BURST):
        found.append("ردود كتيرة من نفس المصدر")
    if odd_name(row["full_name"]):
        found.append("اسم غريب")
    return found
