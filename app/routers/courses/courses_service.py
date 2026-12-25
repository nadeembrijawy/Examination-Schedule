import psycopg
from fastapi import HTTPException

from app.security import clean

SPEC_YEARS = (1, 4, 5)


def for_student(conn, year: int, specialization: str | None, semester: int):
    """مواد سنة الطالب (الفصل الحالي) ومواد الحملة (فصلا كل سنة أدنى)."""
    offerings = conn.execute(
        """SELECT c.id, c.name, c.year, o.semester, o.specialization, o.label, o.carry_only
           FROM courses c JOIN course_offerings o ON o.course_id = c.id
           WHERE c.is_active AND c.year <= %s ORDER BY c.year, o.semester, c.id""",
        (year,),
    ).fetchall()
    own, carried, seen = [], [], set()
    for o in offerings:
        if specialization and o["specialization"] not in (None, specialization):
            continue
        is_own = o["year"] == year
        if is_own and (o["semester"] != semester or o["carry_only"]):
            # مادة "للحملة فقط" من سنة الطالب لا تظهر له
            continue
        if o["id"] in seen:
            continue
        seen.add(o["id"])
        name = o["label"] if specialization and o["label"] else o["name"]
        item = {"id": o["id"], "name": name, "year": o["year"], "semester": o["semester"]}
        (own if is_own else carried).append(item)
    return {"own": own, "carried": carried}


def all_courses(conn):
    return conn.execute(
        """SELECT c.id, c.name, c.year, c.is_active, o.semester, o.specialization, o.curriculum
           FROM courses c JOIN course_offerings o ON o.course_id = c.id
           ORDER BY c.year, o.semester, c.id"""
    ).fetchall()


def add(conn, name: str, year: int, semester: int, specialization: str | None, curriculum: str):
    name = " ".join(clean(name).split())
    if not name:
        raise HTTPException(422, "اكتب اسم المادة")
    if specialization and year not in SPEC_YEARS:
        raise HTTPException(422, "هالسنة ما فيها اختصاص")
    course = conn.execute(
        "INSERT INTO courses (name, year) VALUES (%s, %s) "
        "ON CONFLICT (name, year) DO UPDATE SET is_active = TRUE RETURNING id",
        (name, year),
    ).fetchone()
    try:
        conn.execute(
            "INSERT INTO course_offerings (course_id, semester, specialization, curriculum) VALUES (%s, %s, %s, %s)",
            (course["id"], semester, specialization, curriculum),
        )
    except psycopg.errors.UniqueViolation:
        raise HTTPException(409, "المادة موجودة من قبل")
    return {"id": course["id"]}


def edit(conn, course_id: int, name: str | None, is_active: bool | None):
    if not conn.execute("SELECT 1 FROM courses WHERE id = %s", (course_id,)).fetchone():
        raise HTTPException(404, "المادة غير موجودة")
    if name is not None:
        name = " ".join(clean(name).split())
        if not name:
            raise HTTPException(422, "اكتب اسم المادة")
        try:
            conn.execute("UPDATE courses SET name = %s WHERE id = %s", (name, course_id))
        except psycopg.errors.UniqueViolation:
            raise HTTPException(409, "في مادة بنفس الاسم بهالسنة")
    if is_active is not None:
        conn.execute("UPDATE courses SET is_active = %s WHERE id = %s", (is_active, course_id))
    return {"ok": True}
