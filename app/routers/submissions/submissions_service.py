import psycopg
from fastapi import HTTPException

from app.routers.courses import courses_service
from app.routers.periods import periods_service
from app.routers.submissions import submissions_guard as guard
from app.routers.submissions.submissions_schema import StudentNumber, SubmissionIn


TAKEN = "هذا الرقم مسجّل مسبقاً، ولا يمكن الإرسال أكثر من مرة."


def check(conn, data: StudentNumber):
    """يفحص الرقم قبل صفحة المواد. القيد الفريد عند الإرسال يبقى الحكم الأخير."""
    period = periods_service.current(conn)
    if not period["accepting"]:
        raise HTTPException(403, "الاستطلاع مغلق")
    row = conn.execute("SELECT client_key FROM submissions WHERE period_id = %s AND university_number = %s",
                       (period["id"], data.university_number)).fetchone()
    # نفس المتصفح بعد انقطاع النت: نسمح له يكمل، وإرساله لا ينشئ رداً ثانياً
    if row and row["client_key"] != data.client_key:
        raise HTTPException(409, TAKEN)
    return {"ok": True, "token": guard.make_token(data.university_number, data.client_key)}


def create(conn, data: SubmissionIn, source: str):
    period = periods_service.current(conn)
    if not period["accepting"]:
        raise HTTPException(403, "الاستطلاع مغلق")

    took = guard.seconds_since(data.token, data.university_number, data.client_key)
    needs_spec = data.year in courses_service.SPEC_YEARS
    specialization = data.specialization if needs_spec else None
    if needs_spec and not specialization:
        raise HTTPException(422, "يرجى اختيار الاختصاص")

    allowed = courses_service.for_student(conn, data.year, specialization, period["semester"])
    own = {c["id"] for c in allowed["own"]}
    carried = {c["id"] for c in allowed["carried"]}
    ids = data.course_ids
    if len(set(ids)) != len(ids) or not set(ids) <= own | carried:
        raise HTTPException(422, "تغيّرت قائمة المواد. يرجى العودة إلى صفحة البيانات ثم اختيار المواد من جديد.")

    try:
        with conn.transaction():
            row = conn.execute(
                """INSERT INTO submissions (period_id, university_number, full_name, year, specialization, notes, client_key, source, took, trap)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
                (period["id"], data.university_number, data.full_name, data.year, specialization,
                 data.notes.strip(), data.client_key, source, took, bool(data.extra.strip())),
            ).fetchone()
            with conn.cursor() as cur:
                cur.executemany(
                    "INSERT INTO submission_courses (submission_id, course_id, rank, is_carried) VALUES (%s, %s, %s, %s)",
                    [(row["id"], cid, rank, cid in carried) for rank, cid in enumerate(ids, 1)],
                )
    except psycopg.errors.UniqueViolation:
        # نفس المتصفح يعيد الإرسال بعد انقطاع النت: نعتبره ناجحاً دون رد ثانٍ
        same = conn.execute(
            "SELECT 1 FROM submissions WHERE period_id = %s AND university_number = %s AND client_key = %s",
            (period["id"], data.university_number, data.client_key),
        ).fetchone()
        if not same:
            raise HTTPException(409, TAKEN)
    return {"ok": True}


def list_current(conn):
    rows = conn.execute(
        """SELECT id, full_name, university_number, year, specialization, created_at, source, took, trap,
                  count(*) OVER (PARTITION BY source ORDER BY created_at
                    RANGE BETWEEN '1 minute' PRECEDING AND '1 minute' FOLLOWING) AS in_minute,
                  count(*) OVER (PARTITION BY source ORDER BY created_at
                    RANGE BETWEEN '1 hour' PRECEDING AND '1 hour' FOLLOWING) AS in_hour
           FROM submissions WHERE period_id = %s ORDER BY id DESC""",
        (periods_service.current(conn)["id"],),
    ).fetchall()
    hidden = ("source", "took", "trap", "in_minute", "in_hour")
    return [{**{k: v for k, v in r.items() if k not in hidden}, "flags": guard.flags(r)} for r in rows]


def delete(conn, submission_id: int):
    if not conn.execute("DELETE FROM submissions WHERE id = %s RETURNING id", (submission_id,)).fetchone():
        raise HTTPException(404, "الرد غير موجود")


def delete_many(conn, ids: list[int]) -> int:
    return conn.execute("DELETE FROM submissions WHERE id = ANY(%s)", (ids,)).rowcount
