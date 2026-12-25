from datetime import datetime, timedelta, timezone

DAMASCUS = timezone(timedelta(hours=3))


def current(conn):
    """آخر فترة، ومعها accepting = مفتوحة ولم يمرّ تاريخ إغلاقها."""
    period = conn.execute("SELECT * FROM survey_periods ORDER BY id DESC LIMIT 1").fetchone()
    today = datetime.now(DAMASCUS).date()
    period["accepting"] = period["is_open"] and (period["closes_at"] is None or today <= period["closes_at"])
    return period


def update(conn, changes: dict):
    period_id = current(conn)["id"]
    if changes.get("is_open") is not None:
        conn.execute("UPDATE survey_periods SET is_open = %s WHERE id = %s", (changes["is_open"], period_id))
    if "closes_at" in changes:
        conn.execute("UPDATE survey_periods SET closes_at = %s WHERE id = %s", (changes["closes_at"], period_id))
    return current(conn)


def create(conn, title: str, semester: int):
    """فترة جديدة مغلقة؛ ردود الفترات السابقة تبقى محفوظة."""
    conn.execute("UPDATE survey_periods SET is_open = FALSE WHERE is_open")
    conn.execute("INSERT INTO survey_periods (title, semester) VALUES (%s, %s)", (title, semester))
    return current(conn)
