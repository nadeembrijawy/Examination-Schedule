CREATE TABLE IF NOT EXISTS courses (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  year SMALLINT NOT NULL CHECK (year BETWEEN 1 AND 5),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (name, year)
);
CREATE TABLE IF NOT EXISTS course_offerings (
  id SERIAL PRIMARY KEY,
  course_id INT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  semester SMALLINT NOT NULL CHECK (semester IN (1,2)),
  specialization TEXT CHECK (specialization IN ('برمجيات','ذكاء','شبكات')),
  curriculum TEXT NOT NULL CHECK (curriculum IN ('old','new')),
  label TEXT,
  carry_only BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE NULLS NOT DISTINCT (course_id, semester, specialization, curriculum)
);
CREATE TABLE IF NOT EXISTS survey_periods (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  semester SMALLINT NOT NULL CHECK (semester IN (1,2)),
  opens_at DATE NOT NULL DEFAULT CURRENT_DATE,
  closes_at DATE,
  is_open BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_period ON survey_periods (is_open) WHERE is_open;
CREATE TABLE IF NOT EXISTS submissions (
  id SERIAL PRIMARY KEY,
  period_id INT NOT NULL REFERENCES survey_periods(id),
  university_number TEXT NOT NULL,
  full_name TEXT NOT NULL,
  year SMALLINT NOT NULL CHECK (year BETWEEN 1 AND 5),
  specialization TEXT,
  notes TEXT NOT NULL DEFAULT '',
  client_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (period_id, university_number)
);
-- لكشف الردود الآلية؛ فارغة للردود الأقدم
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS source TEXT;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS took REAL;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS trap BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS submission_courses (
  submission_id INT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  course_id INT NOT NULL REFERENCES courses(id),
  rank SMALLINT NOT NULL CHECK (rank >= 1),
  is_carried BOOLEAN NOT NULL,
  PRIMARY KEY (submission_id, course_id),
  UNIQUE (submission_id, rank)
);
CREATE TABLE IF NOT EXISTS admins (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rate_events (
  bucket TEXT NOT NULL,
  client TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rate_events_lookup ON rate_events (bucket, client, at);
