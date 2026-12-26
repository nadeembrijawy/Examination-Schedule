import os
from contextlib import contextmanager

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://exam:exam@localhost:5432/exam_survey")
_pool: ConnectionPool | None = None


def open_pool():
    """اتصالات جاهزة تتشاركها الطلبات، لأن فتح اتصال جديد لكل طلب مكلف وقت الزحمة."""
    global _pool
    _pool = ConnectionPool(
        DATABASE_URL,
        kwargs={"row_factory": dict_row, "prepare_threshold": None},
        min_size=0, max_size=10,  # صفر وقت الهدوء حتى تقدر Neon تنام
        max_idle=120, timeout=20,
        check=ConnectionPool.check_connection,  # يستبدل الاتصال إذا قطعته القاعدة
        open=True,
    )


def close_pool():
    _pool.close()


@contextmanager
def db():
    """معاملة واحدة: commit عند النجاح و rollback عند أي خطأ."""
    with _pool.connection() as conn:
        yield conn
