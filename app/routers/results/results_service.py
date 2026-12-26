"""مؤشر الصعوبة: score = (n - r) / (n - 1) ، والمؤشر = المتوسط × 100."""
import csv
import io
from collections import Counter
from itertools import combinations

from app.routers.periods import periods_service
from app.routers.periods.periods_service import DAMASCUS

YEARS = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة"]
SEMESTERS = {1: "الأول", 2: "الثاني"}
SMALL_SAMPLE = 10


def _load(conn):
    period_id = periods_service.current(conn)["id"]
    submissions = conn.execute("SELECT * FROM submissions WHERE period_id = %s ORDER BY id", (period_id,)).fetchall()
    picks = conn.execute(
        """SELECT sc.* FROM submission_courses sc JOIN submissions s ON s.id = sc.submission_id
           WHERE s.period_id = %s ORDER BY sc.submission_id, sc.rank""",
        (period_id,),
    ).fetchall()
    by_submission = {s["id"]: [] for s in submissions}
    for p in picks:
        by_submission[p["submission_id"]].append(p)
    courses = {
        c["id"]: c
        for c in conn.execute(
            """SELECT c.id, c.name, c.year, c.is_active,
                      array_agg(DISTINCT o.semester ORDER BY o.semester) AS semesters,
                      array_agg(DISTINCT o.specialization) AS specs
               FROM courses c JOIN course_offerings o ON o.course_id = c.id GROUP BY c.id ORDER BY c.id"""
        ).fetchall()
    }
    return submissions, by_submission, courses


def _stats(submissions, by_submission, courses, keep_course, keep_pick):
    acc = {cid: {"chosen": 0, "scores": [], "first": 0} for cid, c in courses.items() if keep_course(c)}
    for s in submissions:
        picks = by_submission[s["id"]]
        n = len(picks)
        for p in picks:
            a = acc.get(p["course_id"])
            if a is None or not keep_pick(s, p):
                continue
            a["chosen"] += 1
            if n > 1:  # من اختار مادة واحدة لا يدخل في المؤشر
                a["scores"].append((n - p["rank"]) / (n - 1))
                a["first"] += p["rank"] == 1
    out = []
    for cid, a in acc.items():
        course, count = courses[cid], len(a["scores"])
        if not a["chosen"] and not course["is_active"]:
            continue
        mean = sum(a["scores"]) / count if count else None
        out.append({
            "id": cid, "name": course["name"], "year": course["year"],
            "semester": " و ".join(SEMESTERS[x] for x in course["semesters"]),
            "specs": [x for x in course["specs"] if x],
            "index": None if mean is None else int(mean * 100 + 0.5),
            "chosen": a["chosen"], "small_sample": count < SMALL_SAMPLE,
            # التقريب يمنع فروق الكسور العشرية الوهمية من كسر التعادل
            "_order": (mean is None, -round(mean or 0, 9), -round(a["first"] / count if count else 0, 9), -count),
        })
    return sorted(out, key=lambda r: r["_order"])


def results(conn, year: int, specialization: str | None, kind: str):
    submissions, by_submission, courses = _load(conn)
    spec = specialization if year in (1, 4, 5) else None

    def keep_course(course):
        offered = course["specs"]
        if spec == "common":  # مشتركة بين اختصاصين أو أكثر
            return course["year"] == year and (None in offered or len(offered) > 1)
        return course["year"] == year and (not spec or None in offered or spec in offered)

    def keep_pick(submission, pick):
        if spec and spec != "common" and submission["specialization"] not in (None, spec):
            return False
        return kind == "all" or pick["is_carried"] == (kind == "carried")

    stats = _stats(submissions, by_submission, courses, keep_course, keep_pick)
    # مواد العينة الكافية أولاً؛ وقبل أن تتوفر اثنتان نعرض نتيجة مبدئية من كل ما وصل
    ranked = [r for r in stats if r["index"] is not None]
    solid = [r for r in ranked if not r["small_sample"]]
    pool = solid if len(solid) > 1 else ranked
    return {
        "total": len(submissions),
        "by_year": {y: sum(s["year"] == y for s in submissions) for y in range(1, 6)},
        "courses": stats,
        "hardest": pool[0] if pool else None,
        "easiest": pool[-1] if len(pool) > 1 else None,
        "notes_count": sum(bool(s["notes"]) for s in submissions),
    }


def notes(conn):
    """ملاحظات الفترة الحالية بلا أسماء، الأحدث أولاً."""
    period_id = periods_service.current(conn)["id"]
    rows = conn.execute("SELECT notes FROM submissions WHERE period_id = %s AND notes <> '' ORDER BY id DESC", (period_id,))
    return [r["notes"] for r in rows.fetchall()]


def _safe(value):
    """يمنع Excel من تنفيذ القيمة كمعادلة."""
    text = str(value)
    return "'" + text if text.startswith(("=", "+", "-", "@", "\t", "\r")) else text


def _to_csv(rows):
    buffer = io.StringIO()
    csv.writer(buffer).writerows([[_safe(v) for v in row] for row in rows])
    return "\ufeff" + buffer.getvalue()


def statistics_csv(conn):
    submissions, by_submission, courses = _load(conn)
    stats = _stats(submissions, by_submission, courses, lambda c: True, lambda s, p: True)
    stats.sort(key=lambda r: (r["year"], r["semester"], r["_order"]))
    rows = [["1. إحصائيات المواد"],
            ["السنة", "الاختصاص", "الفصل", "المادة", "الصعوبة من 100", "عدد الطلاب", "ملاحظة"]]
    for r in stats:
        spec = " و ".join(sorted(r["specs"])) if 0 < len(r["specs"]) < 3 else "الكل"
        rows.append([YEARS[r["year"] - 1], spec, r["semester"], r["name"], "" if r["index"] is None else r["index"],
                     r["chosen"], "عينة صغيرة" if r["small_sample"] else ""])

    pairs = Counter()
    for picks in by_submission.values():
        for a, b in combinations([p["course_id"] for p in picks], 2):
            if courses[a]["year"] != courses[b]["year"]:
                pairs[tuple(sorted((a, b), key=lambda c: (-courses[c]["year"], c)))] += 1
    rows += [[], ["2. مواد من سنتين مختلفتين يقدمها نفس الطلاب (يفضل ألا تكون بنفس اليوم)"],
             ["السنة", "المادة", "السنة", "مادة الحملة", "عدد الطلاب المشتركين"]]
    for (a, b), count in pairs.most_common():
        rows.append([YEARS[courses[a]["year"] - 1], courses[a]["name"],
                     YEARS[courses[b]["year"] - 1], courses[b]["name"], count])

    rows += [[], ["3. ملاحظات الطلاب على البرنامج بشكل عام (بلا أسماء)"], ["السنة", "الملاحظة"]]
    rows += [[YEARS[s["year"] - 1], s["notes"]] for s in submissions if s["notes"]]
    return _to_csv(rows)


def students_csv(conn):
    submissions, by_submission, courses = _load(conn)
    width = max((len(p) for p in by_submission.values()), default=1)
    rows = [["الاسم الثلاثي", "الرقم الجامعي", "السنة", "الاختصاص",
             *[f"المادة {i}" for i in range(1, width + 1)], "ملاحظة على البرنامج", "تاريخ الإرسال"]]
    for s in submissions:
        names = [courses[p["course_id"]]["name"] for p in by_submission[s["id"]]]
        rows.append([s["full_name"], s["university_number"], YEARS[s["year"] - 1], s["specialization"] or "",
                     *names, *[""] * (width - len(names)), s["notes"],
                     s["created_at"].astimezone(DAMASCUS).date().isoformat()])
    return _to_csv(rows)
