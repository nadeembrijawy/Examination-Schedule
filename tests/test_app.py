"""تحتاج قاعدة PostgreSQL فارغة للاختبار، وتمسح محتواها:
TEST_DATABASE_URL=postgresql://exam:exam@localhost:5432/exam_test python -m pytest"""
import csv
import io
import os
import time
import uuid

import psycopg
import pytest

URL = os.getenv("TEST_DATABASE_URL", "postgresql://exam:exam@localhost:5432/exam_test")
os.environ["DATABASE_URL"] = URL
os.environ.pop("ADMIN_PASSWORD", None)

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app import security  # noqa: E402
from app.routers.submissions import submissions_guard, submissions_router  # noqa: E402


@pytest.fixture
def client():
    with psycopg.connect(URL) as conn:
        conn.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
    with TestClient(app) as c:
        yield c


def login(c):
    assert c.post("/api/admin/login", json={"username": "admin", "password": "ad1234min"}).status_code == 200


def courses(c, year, spec=None):
    return c.get("/api/courses", params={"year": year, **({"specialization": spec} if spec else {})}).json()


def names(items):
    return {x["name"] for x in items}


def submit(c, number, year, ids, spec=None, **extra):
    body = {"full_name": "طالب تجريبي ثالث", "university_number": number, "year": year, "specialization": spec,
            "course_ids": ids, "client_key": uuid.uuid4().hex, **extra}
    plain = number.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789"))
    body.setdefault("token", submissions_guard.make_token(plain, body["client_key"], time.time() - 60))
    return c.post("/api/submissions", json=body)


def test_course_lists(client):
    first = courses(client, 1, "شبكات")
    assert first["carried"] == [] and len(first["own"]) == 7
    assert "مهارات حاسوبية (مبادئ 1)" in names(first["own"])
    assert "الدارات الإلكترونية (1)" not in names(first["own"])
    third = courses(client, 3)
    assert {c["semester"] for c in third["own"]} == {1}
    assert {(c["year"], c["semester"]) for c in third["carried"]} == {(1, 1), (1, 2), (2, 1), (2, 2)}
    assert "الدارات الإلكترونية (1)" in names(third["carried"])
    fifth = names(c for c in courses(client, 5, "برمجيات")["carried"] if c["year"] == 4)
    assert "قواعد المعطيات (2)" in fifth and "نظم التشغيل (1)" in fifth
    assert "أمن المعلومات" not in fifth and "منطق الذكاء الصنعي" not in fifth


def test_validation_and_duplicates(client):
    ids = [c["id"] for c in courses(client, 2)["own"]]
    assert submit(client, "١٠٠١", 2, ids, full_name="اسم ناقص").json()["detail"] == "يرجى إدخال الاسم الثلاثي"
    assert submit(client, "12a", 2, ids).status_code == 422
    assert submit(client, "1001", 4, ids).status_code == 422  # بدون اختصاص
    assert submit(client, "1001", 2, ids + ids[:1]).status_code == 422
    assert submit(client, "1001", 2, [courses(client, 3)["own"][0]["id"]]).status_code == 422
    key = "same-browser-key"
    assert submit(client, "١٠٠١", 2, ids, client_key=key).status_code == 201
    assert submit(client, "1001", 2, ids, client_key=key).status_code == 201  # إعادة إرسال
    assert submit(client, "1001", 2, ids).status_code == 409
    login(client)
    assert len(client.get("/api/admin/submissions").json()) == 1


def test_index_matches_hand_calculation(client):
    a, b, c = [x["id"] for x in courses(client, 2)["own"][:3]]
    carried = a
    third = courses(client, 3)["own"][0]["id"]
    assert submit(client, "1", 2, [a, b, c]).status_code == 201   # a=1  b=0.5 c=0
    assert submit(client, "2", 2, [b, a, c]).status_code == 201   # b=1  a=0.5 c=0
    assert submit(client, "3", 3, [third, carried]).status_code == 201  # a=0
    assert submit(client, "4", 2, [c]).status_code == 201         # مادة واحدة: خارج المؤشر
    login(client)
    res = client.get("/api/admin/results", params={"year": 2}).json()
    by_id = {r["id"]: r for r in res["courses"]}
    assert (by_id[a]["index"], by_id[b]["index"], by_id[c]["index"]) == (50, 75, 0)
    assert by_id[c]["chosen"] == 3 and by_id[a]["small_sample"]
    assert (res["hardest"]["id"], res["easiest"]["id"]) == (b, c) and res["hardest"]["small_sample"]
    empty = client.get("/api/admin/results", params={"year": 5}).json()
    assert empty["hardest"] is None and empty["easiest"] is None
    only = client.get("/api/admin/results", params={"year": 2, "kind": "carried"}).json()["courses"]
    assert {r["id"]: r["chosen"] for r in only}[a] == 1


def test_closed_and_new_period(client):
    ids = [c["id"] for c in courses(client, 2)["own"]]
    login(client)
    client.patch("/api/admin/periods", json={"is_open": False})
    assert submit(client, "1", 2, ids).status_code == 403
    client.patch("/api/admin/periods", json={"is_open": True, "closes_at": "2020-01-01"})
    assert client.get("/api/survey/current").json()["accepting"] is False
    client.patch("/api/admin/periods", json={"closes_at": None})
    assert submit(client, "1", 2, ids).status_code == 201
    assert client.post("/api/admin/periods", json={"title": "الثاني", "semester": 2}).status_code == 201
    client.patch("/api/admin/periods", json={"is_open": True})
    assert client.get("/api/admin/submissions").json() == []
    second = courses(client, 2)
    assert {c["semester"] for c in second["own"]} == {2}


def test_courses_delete_and_export(client):
    assert client.get("/api/admin/results", params={"year": 1}).status_code == 401
    assert client.get("/api/admin/export").status_code == 401
    assert client.get("/api/admin/notes").status_code == 401
    login(client)
    added = client.post("/api/admin/courses", json={"name": "=مادة", "year": 2, "semester": 1}).json()["id"]
    assert added in [c["id"] for c in courses(client, 2)["own"]]
    low = courses(client, 1)["own"][0]["id"]
    assert submit(client, "7", 2, [added, low], notes="+ملاحظة").status_code == 201
    assert client.get("/api/admin/notes").json() == ["+ملاحظة"]
    for kind in ("statistics", "students"):
        raw = client.get("/api/admin/export", params={"file": kind}).content
        assert raw.startswith(b"\xef\xbb\xbf")
        cells = [v for row in csv.reader(io.StringIO(raw.decode("utf-8-sig"))) for v in row]
        assert "'=مادة" in cells and "'+ملاحظة" in cells
        assert ("طالب تجريبي ثالث" in cells) == (kind == "students")
    client.patch(f"/api/admin/courses/{added}", json={"is_active": False})
    assert added not in [c["id"] for c in courses(client, 2)["own"]]
    sid = client.get("/api/admin/submissions").json()[0]["id"]
    assert client.delete(f"/api/admin/submissions/{sid}").status_code == 204
    assert submit(client, "7", 2, [low]).status_code == 201


def test_login_limit(client):
    for _ in range(8):
        assert client.post("/api/admin/login", json={"username": "admin", "password": "x"}).status_code == 401
    assert client.post("/api/admin/login", json={"username": "admin", "password": "ad1234min"}).status_code == 429


def test_hardening(client, monkeypatch):
    for method, path in [("get", "/api/admin/submissions"), ("post", "/api/admin/submissions/delete"),
                         ("delete", "/api/admin/submissions/1"), ("get", "/api/admin/courses"),
                         ("post", "/api/admin/courses"), ("patch", "/api/admin/courses/1"),
                         ("patch", "/api/admin/periods"), ("post", "/api/admin/periods")]:
        kwargs = {} if method in ("get", "delete") else {"json": {}}
        assert getattr(client, method)(path, **kwargs).status_code in (401, 422), path
    for forged in ("admin|9999999999|00", "admin|9999999999|é".encode("latin-1"), "x"):
        assert client.get("/api/admin/submissions", headers={"Cookie": b"session=" + (forged if isinstance(forged, bytes) else forged.encode())}).status_code == 401
    assert client.post("/api/submissions", content=b"x" * 200_000).status_code == 413
    ids = [c["id"] for c in courses(client, 2)["own"]]
    assert submit(client, "5", 2, ids, notes="a\x00b", full_name="طالب\x00 تجريبي ثالث").status_code == 201
    assert "frame-ancestors" in client.get("/").headers["content-security-policy"]
    monkeypatch.setattr(submissions_router, "SUBMIT_LIMIT", 150)
    for i in range(149):
        submit(client, str(1000 + i), 2, ids)
    assert submit(client, "9999", 2, ids).status_code == 429
    monkeypatch.setattr(security, "PRODUCTION", True)
    with pytest.raises(RuntimeError):
        security.check_config()
    login_ok = client.post("/api/admin/login", json={"username": "admin", "password": "ad1234min"})
    assert login_ok.status_code == 200
    listed = [s["id"] for s in client.get("/api/admin/submissions", headers={"Cookie": f"session={login_ok.cookies['session']}"}).json()]
    done = client.post("/api/admin/submissions/delete", json={"ids": listed}, headers={"Cookie": f"session={login_ok.cookies['session']}"})
    assert done.json()["deleted"] == 150


def test_number_checked_before_courses(client):
    def check(number, key="k" * 12):
        return client.post("/api/submissions/check", json={"university_number": number, "client_key": key})
    ids = [c["id"] for c in courses(client, 2)["own"]]
    assert check("77").status_code == 200 and check("7a").status_code == 422 and check("").status_code == 422
    assert submit(client, "77", 2, ids, client_key="z" * 12).status_code == 201
    assert check("77").status_code == 409 and check("٧٧").status_code == 409
    assert check("77", "z" * 12).status_code == 200  # نفس المتصفح بعد انقطاع النت
    login(client)
    client.patch("/api/admin/periods", json={"is_open": False})
    assert check("78").status_code == 403


def test_specialization_filter(client):
    login(client)
    def listed(spec=None):
        params = {"year": 5, **({"specialization": spec} if spec else {})}
        return names(client.get("/api/admin/results", params=params).json()["courses"])
    everything, common = listed(), listed("common")
    assert everything == listed("برمجيات") | listed("ذكاء") | listed("شبكات")
    assert {"الروبوتية والرؤية الحاسوبية", "بيوانفورماتيك", "تجارة إلكترونية وتسويق"} <= common
    assert "الشبكات العصبونية" not in common and "الشبكات العصبونية" in everything
    ai, net = (submit(client, n, 5, [c["id"] for c in courses(client, 5, s)["own"]], spec=s) for n, s in (("1", "ذكاء"), ("2", "شبكات")))
    assert ai.status_code == net.status_code == 201
    def chosen(spec):
        rows = client.get("/api/admin/results", params={"year": 5, "specialization": spec}).json()["courses"]
        return next(r["chosen"] for r in rows if r["name"] == "الروبوتية والرؤية الحاسوبية")
    assert (chosen("common"), chosen("ذكاء")) == (2, 1)


def test_bot_guard(client):
    ids = [c["id"] for c in courses(client, 2)["own"]]
    make = submissions_guard.make_token
    key, now = "k" * 12, time.time()
    assert submit(client, "1", 2, ids, client_key=key, token="").status_code == 428
    assert submit(client, "1", 2, ids, client_key=key, token=make("1", key)).status_code == 428          # فوراً
    assert submit(client, "1", 2, ids, client_key=key, token=make("2", key, now - 60)).status_code == 428  # رمز رقم آخر
    assert submit(client, "1", 2, ids, client_key=key, token=make("1", key, now - 60)[:-1] + "x").status_code == 428
    assert submit(client, "1", 2, ids, client_key=key, token=make("1", key, now - 40 * 86400)).status_code == 428
    assert submit(client, "1", 2, ids, client_key=key, token=make("1", key, now - 60)).status_code == 201
    assert submit(client, "2", 2, ids, client_key=key, token=make("2", key, now - 5)).status_code == 201
    assert submit(client, "3", 2, ids, extra="http://x").status_code == 201
    assert submit(client, "4", 2, ids, full_name="xx11 22 33").status_code == 201
    login(client)
    seen = {r["university_number"]: r["flags"] for r in client.get("/api/admin/submissions").json()}
    assert seen == {"1": [], "2": ["سريع جداً"], "3": ["عبّى خانة مخفية"], "4": ["اسم غريب"]}
    for i in range(submissions_guard.MINUTE_BURST):
        assert submit(client, str(100 + i), 2, ids).status_code == 201
    rows = client.get("/api/admin/submissions").json()
    assert all("ردود كتيرة من نفس المصدر" in r["flags"] for r in rows) and "source" not in rows[0]


def test_names_not_flagged_by_mistake():
    good = ["عمار محمد مجد الدين", "عبد الرحمن آل سعيد", "مُحَمَّد علي حسن", "Omar Al-Ali Hasan", "لؤي أبو الخير", "محمـد علي حسن"]
    bad = ["ا ب ج", "شششششش علي حسن", "123 456 789", "a1 b2 c3", "علي @@ حسن"]
    assert not [n for n in good if submissions_guard.odd_name(n)] and all(submissions_guard.odd_name(n) for n in bad)
