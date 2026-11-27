"""
database.py
===========
SQLite persistence layer for the Student Performance Prediction System.

The database file lives at  backend/student_prediction.db  and contains:
    users        - login accounts (passwords are PBKDF2 hashes, never plain text)
    students     - student records
    predictions  - every prediction made, with the inputs used

Set the SPP_DB_PATH environment variable to use a different database file
(handy for tests).
"""

from __future__ import annotations

import csv
import os
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

from security import hash_password

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("SPP_DB_PATH", BASE_DIR / "student_prediction.db"))
DATASET_PATH = BASE_DIR / "data" / "students.csv"

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('admin', 'student')),
    full_name     TEXT NOT NULL,
    student_id    INTEGER REFERENCES students(id) ON DELETE SET NULL,
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT NOT NULL,
    register_number TEXT NOT NULL UNIQUE COLLATE NOCASE,
    department      TEXT NOT NULL,
    year            INTEGER NOT NULL CHECK (year BETWEEN 1 AND 4),
    section         TEXT NOT NULL,
    email           TEXT,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS predictions (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id       INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    previous_marks   REAL NOT NULL,
    internal_marks   REAL NOT NULL,
    attendance       REAL NOT NULL,
    assignment_score REAL NOT NULL,
    study_hours      REAL NOT NULL,
    predicted_marks  REAL NOT NULL,
    estimate_low     REAL NOT NULL,
    estimate_high    REAL NOT NULL,
    grade            TEXT NOT NULL,
    category         TEXT NOT NULL,
    confidence       REAL NOT NULL,
    suggestions      TEXT NOT NULL,
    model_version    TEXT NOT NULL,
    algorithm        TEXT NOT NULL,
    created_at       TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_predictions_student ON predictions(student_id);
CREATE INDEX IF NOT EXISTS idx_predictions_created ON predictions(created_at);
CREATE INDEX IF NOT EXISTS idx_students_department ON students(department);
"""


# ---------------------------------------------------------------------------
# Connection helpers
# ---------------------------------------------------------------------------
def get_connection() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH, timeout=15)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def query_all(sql: str, params: tuple = ()) -> list[dict]:
    with get_connection() as connection:
        rows = connection.execute(sql, params).fetchall()
    return [dict(row) for row in rows]


def query_one(sql: str, params: tuple = ()) -> dict | None:
    with get_connection() as connection:
        row = connection.execute(sql, params).fetchone()
    return dict(row) if row else None


def execute(sql: str, params: tuple = ()) -> int:
    """Run an INSERT/UPDATE/DELETE and return lastrowid (INSERT) or rowcount."""
    with get_connection() as connection:
        cursor = connection.execute(sql, params)
        connection.commit()
        if sql.lstrip()[:6].upper() == "INSERT":
            return int(cursor.lastrowid or 0)
        return int(cursor.rowcount)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------
def get_user_by_username(username: str) -> dict | None:
    return query_one(
        """
        SELECT id, username, password_hash, role, full_name, student_id, created_at
        FROM users WHERE username = ?
        """,
        (username.strip(),),
    )


def get_user_by_id(user_id: int) -> dict | None:
    return query_one(
        """
        SELECT id, username, role, full_name, student_id, created_at
        FROM users WHERE id = ?
        """,
        (user_id,),
    )


def create_user(
    username: str,
    password: str,
    role: str,
    full_name: str,
    student_id: int | None = None,
) -> int:
    return execute(
        """
        INSERT INTO users (username, password_hash, role, full_name, student_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (username, hash_password(password), role, full_name, student_id, now_iso()),
    )


# ---------------------------------------------------------------------------
# Students
# ---------------------------------------------------------------------------
STUDENT_SELECT = """
SELECT
    s.*,
    (SELECT COUNT(*) FROM predictions p WHERE p.student_id = s.id) AS prediction_count,
    lp.predicted_marks AS latest_predicted_marks,
    lp.grade           AS latest_grade,
    lp.created_at      AS latest_prediction_at
FROM students s
LEFT JOIN predictions lp
       ON lp.id = (SELECT id FROM predictions WHERE student_id = s.id ORDER BY id DESC LIMIT 1)
"""


def count_students() -> int:
    row = query_one("SELECT COUNT(*) AS total FROM students")
    return int(row["total"]) if row else 0


def get_student(student_id: int) -> dict | None:
    return query_one(f"{STUDENT_SELECT} WHERE s.id = ?", (student_id,))


def get_student_by_register(register_number: str) -> dict | None:
    return query_one(
        f"{STUDENT_SELECT} WHERE s.register_number = ? COLLATE NOCASE",
        (register_number.strip(),),
    )


def list_students(
    search: str = "",
    department: str = "",
    year: int | None = None,
    section: str = "",
    page: int = 1,
    per_page: int = 10,
) -> dict:
    clauses = []
    params: list = []

    if search.strip():
        term = f"%{search.strip()}%"
        clauses.append("(s.name LIKE ? OR s.register_number LIKE ? OR s.email LIKE ?)")
        params.extend([term, term, term])
    if department.strip():
        clauses.append("s.department = ?")
        params.append(department.strip())
    if year:
        clauses.append("s.year = ?")
        params.append(int(year))
    if section.strip():
        clauses.append("s.section = ?")
        params.append(section.strip().upper())

    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    total_row = query_one(f"SELECT COUNT(*) AS total FROM students s {where}", tuple(params))
    total = int(total_row["total"]) if total_row else 0

    per_page = max(1, min(int(per_page), 100))
    page = max(1, int(page))
    pages = max(1, (total + per_page - 1) // per_page)
    page = min(page, pages)
    offset = (page - 1) * per_page

    items = query_all(
        f"{STUDENT_SELECT} {where} ORDER BY s.id DESC LIMIT ? OFFSET ?",
        tuple(params) + (per_page, offset),
    )
    return {
        "items": items,
        "total": total,
        "page": page,
        "per_page": per_page,
        "pages": pages,
    }


def list_student_options() -> list[dict]:
    return query_all(
        """
        SELECT id, name, register_number, department, year, section
        FROM students ORDER BY name COLLATE NOCASE
        """
    )


def create_student(
    name: str,
    register_number: str,
    department: str,
    year: int,
    section: str,
    email: str | None = None,
) -> int:
    timestamp = now_iso()
    return execute(
        """
        INSERT INTO students (name, register_number, department, year, section, email, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            name.strip(),
            register_number.strip().upper(),
            department.strip(),
            int(year),
            section.strip().upper(),
            (email or "").strip() or None,
            timestamp,
            timestamp,
        ),
    )


def update_student(
    student_id: int,
    name: str,
    register_number: str,
    department: str,
    year: int,
    section: str,
    email: str | None = None,
) -> bool:
    rowcount = execute(
        """
        UPDATE students
           SET name = ?, register_number = ?, department = ?, year = ?, section = ?,
               email = ?, updated_at = ?
         WHERE id = ?
        """,
        (
            name.strip(),
            register_number.strip().upper(),
            department.strip(),
            int(year),
            section.strip().upper(),
            (email or "").strip() or None,
            now_iso(),
            student_id,
        ),
    )
    return rowcount > 0


def delete_student(student_id: int) -> bool:
    return execute("DELETE FROM students WHERE id = ?", (student_id,)) > 0


# ---------------------------------------------------------------------------
# Predictions
# ---------------------------------------------------------------------------
PREDICTION_SELECT = """
SELECT
    p.*,
    s.name           AS student_name,
    s.register_number,
    s.department,
    s.year,
    s.section
FROM predictions p
JOIN students s ON s.id = p.student_id
"""


def count_predictions() -> int:
    row = query_one("SELECT COUNT(*) AS total FROM predictions")
    return int(row["total"]) if row else 0


def get_prediction(prediction_id: int) -> dict | None:
    return query_one(f"{PREDICTION_SELECT} WHERE p.id = ?", (prediction_id,))


def latest_predictions(student_id: int | None = None, limit: int | None = None) -> list[dict]:
    sql = f"""
        {PREDICTION_SELECT}
        WHERE p.id IN (SELECT MAX(id) FROM predictions GROUP BY student_id)
    """
    params: list = []
    if student_id:
        sql += " AND p.student_id = ?"
        params.append(student_id)
    sql += " ORDER BY p.created_at DESC, p.id DESC"
    if limit:
        sql += " LIMIT ?"
        params.append(int(limit))
    return query_all(sql, tuple(params))


def list_predictions(
    student_id: int | None = None,
    search: str = "",
    page: int = 1,
    per_page: int = 10,
) -> dict:
    clauses = []
    params: list = []

    if student_id:
        clauses.append("p.student_id = ?")
        params.append(int(student_id))
    if search.strip():
        term = f"%{search.strip()}%"
        clauses.append("(s.name LIKE ? OR s.register_number LIKE ?)")
        params.extend([term, term])

    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    total_row = query_one(
        f"SELECT COUNT(*) AS total FROM predictions p JOIN students s ON s.id = p.student_id {where}",
        tuple(params),
    )
    total = int(total_row["total"]) if total_row else 0

    per_page = max(1, min(int(per_page), 100))
    page = max(1, int(page))
    pages = max(1, (total + per_page - 1) // per_page)
    page = min(page, pages)
    offset = (page - 1) * per_page

    items = query_all(
        f"{PREDICTION_SELECT} {where} ORDER BY p.id DESC LIMIT ? OFFSET ?",
        tuple(params) + (per_page, offset),
    )
    return {
        "items": items,
        "total": total,
        "page": page,
        "per_page": per_page,
        "pages": pages,
    }


def insert_prediction(
    student_id: int,
    features: dict,
    result: dict,
    created_at: str | None = None,
) -> int:
    import json

    return execute(
        """
        INSERT INTO predictions (
            student_id, previous_marks, internal_marks, attendance, assignment_score,
            study_hours, predicted_marks, estimate_low, estimate_high, grade, category,
            confidence, suggestions, model_version, algorithm, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            int(student_id),
            float(features["previous_marks"]),
            float(features["internal_marks"]),
            float(features["attendance"]),
            float(features["assignment_score"]),
            float(features["study_hours"]),
            float(result["predicted_marks"]),
            float(result["estimate_low"]),
            float(result["estimate_high"]),
            result["grade"],
            result["category"],
            float(result["confidence"]),
            json.dumps(result["suggestions"]),
            result["model_version"],
            result["algorithm"],
            created_at or now_iso(),
        ),
    )


def delete_prediction(prediction_id: int) -> bool:
    return execute("DELETE FROM predictions WHERE id = ?", (prediction_id,)) > 0


def all_predictions_for_export(student_id: int | None = None) -> list[dict]:
    sql = f"{PREDICTION_SELECT}"
    params: tuple = ()
    if student_id:
        sql += " WHERE p.student_id = ?"
        params = (int(student_id),)
    sql += " ORDER BY p.id DESC"
    return query_all(sql, params)


# ---------------------------------------------------------------------------
# Dashboard aggregates
# ---------------------------------------------------------------------------
def department_summary() -> list[dict]:
    return query_all(
        """
        WITH latest AS (
            SELECT p.*
            FROM predictions p
            JOIN (
                SELECT student_id, MAX(id) AS max_id
                FROM predictions GROUP BY student_id
            ) m ON m.max_id = p.id
        )
        SELECT
            s.department,
            COUNT(DISTINCT s.id)      AS students,
            COUNT(latest.id)          AS predicted_students,
            ROUND(AVG(latest.predicted_marks), 1) AS avg_marks,
            ROUND(AVG(latest.attendance), 1)      AS avg_attendance
        FROM students s
        LEFT JOIN latest ON latest.student_id = s.id
        GROUP BY s.department
        ORDER BY (avg_marks IS NULL), avg_marks DESC
        """
    )


def category_summary(student_id: int | None = None) -> list[dict]:
    sql = """
        WITH latest AS (
            SELECT p.*
            FROM predictions p
            JOIN (
                SELECT student_id, MAX(id) AS max_id
                FROM predictions GROUP BY student_id
            ) m ON m.max_id = p.id
        )
        SELECT category, COUNT(*) AS total
        FROM latest
    """
    params: tuple = ()
    if student_id:
        sql += " WHERE student_id = ?"
        params = (int(student_id),)
    sql += " GROUP BY category"
    return query_all(sql, params)


def daily_trend(days: int = 7, student_id: int | None = None) -> list[dict]:
    """Average predicted marks per day for the last `days` days (UTC)."""
    start = datetime.now(timezone.utc) - timedelta(days=days - 1)
    start_date = start.date()
    params: list = [start_date.isoformat()]
    sql = """
        SELECT substr(created_at, 1, 10) AS day,
               ROUND(AVG(predicted_marks), 1) AS avg_marks,
               COUNT(*) AS total
        FROM predictions
        WHERE substr(created_at, 1, 10) >= ?
    """
    if student_id:
        sql += " AND student_id = ?"
        params.append(int(student_id))
    sql += " GROUP BY day ORDER BY day"
    rows = {row["day"]: row for row in query_all(sql, tuple(params))}

    series = []
    for offset in range(days):
        day = (start_date + timedelta(days=offset)).isoformat()
        row = rows.get(day)
        series.append(
            {
                "day": day,
                "avg_marks": row["avg_marks"] if row else None,
                "total": row["total"] if row else 0,
            }
        )
    return series


# ---------------------------------------------------------------------------
# Seed data
# ---------------------------------------------------------------------------
def _seed_students_from_dataset(limit: int = 12) -> int:
    if count_students() > 0 or not DATASET_PATH.exists():
        return 0

    inserted = 0
    with DATASET_PATH.open("r", encoding="utf-8", newline="") as handle:
        for index, row in enumerate(csv.DictReader(handle)):
            if index >= limit:
                break
            name = (row.get("student_name") or "").strip()
            register_number = (row.get("register_number") or "").strip().upper()
            if not name or not register_number:
                continue
            email = f"{name.lower().replace(' ', '.')}@college.edu"
            try:
                create_student(
                    name=name,
                    register_number=register_number,
                    department=(row.get("department") or "CSE").strip(),
                    year=int(row.get("year") or 1),
                    section=(row.get("section") or "A").strip(),
                    email=email,
                )
                inserted += 1
            except sqlite3.IntegrityError:
                continue
    return inserted


def _seed_users() -> None:
    first_student = query_one("SELECT id, name FROM students ORDER BY id LIMIT 1")

    if not get_user_by_username("admin"):
        create_user(
            username="admin",
            password="admin123",
            role="admin",
            full_name="Dr. Ananya Rao",
        )

    if not get_user_by_username("student"):
        create_user(
            username="student",
            password="student123",
            role="student",
            full_name=first_student["name"] if first_student else "Demo Student",
            student_id=first_student["id"] if first_student else None,
        )
    elif first_student:
        # Keep the demo student account linked to a real record.
        user = get_user_by_username("student")
        if user and not user.get("student_id"):
            execute(
                "UPDATE users SET student_id = ? WHERE id = ?",
                (first_student["id"], user["id"]),
            )


def init_db() -> None:
    """Create tables (if needed) and seed demo accounts / sample students."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with get_connection() as connection:
        connection.executescript(SCHEMA)
        connection.commit()

    _seed_students_from_dataset(limit=12)
    _seed_users()


if __name__ == "__main__":
    init_db()
    print(f"Database ready at {DB_PATH}")
    print(f"Students: {count_students()} | Predictions: {count_predictions()}")
