import os
from contextlib import contextmanager

import psycopg
from psycopg.rows import dict_row

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://exam:exam@localhost:5432/exam_survey")


@contextmanager
def db():
    """اتصال واحد لكل طلب: commit عند النجاح و rollback عند أي خطأ."""
    with psycopg.connect(DATABASE_URL, row_factory=dict_row, prepare_threshold=None) as conn:
        yield conn
