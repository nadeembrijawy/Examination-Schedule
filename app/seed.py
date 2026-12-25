"""مواد ملحق الـ SRS وحساب الأدمن. آمن للتشغيل أكثر من مرة."""
import os

from app.routers.auth.auth_service import hash_password

SW, AI, NET = "برمجيات", "ذكاء", "شبكات"
CS = "مقدمة إلى علم الحاسوب / مهارات حاسوبية (مبادئ 1)"


def _split(text):
    return text.split("|")


def rows():
    """(المادة، السنة، الفصل، الاختصاص، المنهج، الاسم المعروض، للحملة فقط)"""
    def add(year, sem, names, specs=(None,), cur="old"):
        for name in _split(names):
            for spec in specs:
                yield (name, year, sem, spec, cur, None, False)

    yield from add(1, 1, "تحليل رياضي (رياضيات 1)|جبر خطي (رياضيات 2)|منطق رياضي (جبر بول)|برمجة (1)|لغة إنكليزية (1)|لغة عربية", cur="new")
    for spec, label in ((SW, "مقدمة إلى علم الحاسوب (مبادئ 1)"), (AI, "مقدمة إلى علم الحاسوب (مبادئ 1)"), (NET, "مهارات حاسوبية (مبادئ 1)")):
        yield (CS, 1, 1, spec, "new", label, False)
    yield ("الدارات الإلكترونية (1)", 1, 1, None, "old", None, True)
    yield from add(1, 2, "الدارات الإلكترونية (2)|تحليل عددي (1)|مبادئ عمل الحواسيب (2)|برمجة (2)|لغة إنكليزية (2)|الثقافة القومية الاشتراكية")
    yield from add(2, 1, "خوارزميات وبنى المعطيات (1)|دارات منطقية|برمجة الويب|تحليل عددي (2)|برمجة متقدمة (1)|لغة إنكليزية")
    yield from add(2, 2, "رياضيات متقطعة|احتمالات وإحصاء|بنيان الحواسيب (1)|تطبيقات الإنترنت|خوارزميات وبنى المعطيات (2)|لغة إنكليزية (4)")
    yield from add(3, 1, "قواعد المعطيات (1)|نظرية المعلومات|الأوتومات واللغات الصورية|بحوث العمليات (1)|هندسة البرمجيات (1)|بنيان الحواسيب (2)")
    yield from add(3, 2, "الاتصالات الرقمية|المترجمات|بحوث العمليات (2)|برمجة متقدمة (2)|الذكاء الصنعي|لغة إنكليزية تخصصية (1)")
    yield from add(4, 1, "نظم التشغيل (1)|الشبكات المعلوماتية (1)|الرسوم والحاسب|نظم الوسائط المتعددة|النمذجة والمحاكاة")
    yield from add(4, 1, "قواعد المعطيات (2)", (SW,))
    yield from add(4, 1, "أمن المعلومات", (NET,))
    yield from add(4, 1, "منطق الذكاء الصنعي", (AI,))
    yield from add(4, 2, "لغة إنكليزية تخصصية (2)|البرمجة التفرعية")
    yield from add(4, 2, "نظم التشغيل (2)", (SW, NET))
    yield from add(4, 2, "نظم المعلومات|هندسة البرمجيات (2)|لغات البرمجة", (SW,))
    yield from add(4, 2, "الشبكات المعلوماتية (2)|إدارة الشبكات الحاسوبية|تحليل وتصميم النظم الشبكية", (NET,))
    yield from add(4, 2, "البرمجة الشرطية|المنطق العائم|البرمجة المنطقية|معالجة الصوت", (AI,))
    yield from add(5, 1, "الروبوتية والرؤية الحاسوبية|لغة إنكليزية تخصصية (3)")
    yield from add(5, 1, "تجارة إلكترونية وتسويق", (SW, NET))
    yield from add(5, 1, "هندسة البرمجيات (3)", (SW,))
    yield from add(5, 1, "بيوانفورماتيك", (SW, AI))
    yield from add(5, 1, "نظم الزمن الحقيقي|الشبكات اللاسلكية", (NET,))
    yield from add(5, 1, "التعليم الإلكتروني|الشبكات العصبونية", (AI,))


def seed(conn):
    if not conn.execute("SELECT 1 FROM courses LIMIT 1").fetchone():
        for name, year, sem, spec, cur, label, carry_only in rows():
            course = conn.execute(
                "INSERT INTO courses (name, year) VALUES (%s, %s) "
                "ON CONFLICT (name, year) DO UPDATE SET name = EXCLUDED.name RETURNING id",
                (name, year),
            ).fetchone()
            conn.execute(
                "INSERT INTO course_offerings (course_id, semester, specialization, curriculum, label, carry_only) "
                "VALUES (%s, %s, %s, %s, %s, %s)",
                (course["id"], sem, spec, cur, label, carry_only),
            )
    if not conn.execute("SELECT 1 FROM survey_periods LIMIT 1").fetchone():
        conn.execute("INSERT INTO survey_periods (title, semester, is_open) VALUES (%s, 1, TRUE)", ("الفصل الأول",))

    env_password = os.getenv("ADMIN_PASSWORD")
    admin = conn.execute("SELECT id FROM admins WHERE username = 'admin'").fetchone()
    if not admin:
        conn.execute(
            "INSERT INTO admins (username, password_hash) VALUES ('admin', %s)",
            (hash_password(env_password or "ad1234min"),),
        )
    elif env_password:
        conn.execute("UPDATE admins SET password_hash = %s WHERE id = %s", (hash_password(env_password), admin["id"]))
