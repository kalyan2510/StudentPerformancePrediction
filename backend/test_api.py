"""
test_api.py
===========
A dependency-free smoke test suite for the FastAPI backend.

It creates a temporary SQLite database (so your real data is untouched),
starts the app, exercises every important endpoint and prints a summary.

Run it from the backend folder:
    python test_api.py
"""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
TEST_DB = Path(tempfile.gettempdir()) / f"spp_api_test_{os.getpid()}.db"

# These environment variables must be set BEFORE importing the app, because
# database.py reads the database path at import time.
os.environ["SPP_DB_PATH"] = str(TEST_DB)
os.environ["SPP_SECRET_KEY"] = "local-test-secret-key-do-not-use-in-production"
sys.path.insert(0, str(BASE_DIR))

from fastapi.testclient import TestClient  # noqa: E402

from main import app  # noqa: E402

passed = 0
failed = 0


def check(name: str, condition: bool, detail: str = "") -> None:
    global passed, failed
    if condition:
        passed += 1
        print(f"PASS  {name}")
    else:
        failed += 1
        print(f"FAIL  {name}" + (f"  -> {detail}" if detail else ""))


def _remove_test_database() -> None:
    for suffix in ("", "-wal", "-shm", "-journal"):
        try:
            Path(str(TEST_DB) + suffix).unlink(missing_ok=True)
        except OSError:
            # Windows may keep the file handle briefly after the test client
            # shuts down; the temp file is harmless and cleaned by the OS.
            pass


def main() -> int:
    _remove_test_database()

    with TestClient(app) as client:
        # ---------------------------------------------------------------
        # Health, auth and roles
        # ---------------------------------------------------------------
        health = client.get("/api/health")
        check("health endpoint", health.status_code == 200 and health.json()["model_ready"], health.text[:200])

        check("protected route requires auth", client.get("/api/students").status_code == 401)
        check(
            "wrong password rejected",
            client.post("/api/auth/login", json={"username": "admin", "password": "nope"}).status_code == 401,
        )
        check(
            "role mismatch rejected",
            client.post(
                "/api/auth/login",
                json={"username": "admin", "password": "admin123", "role": "student"},
            ).status_code == 403,
        )

        admin_login = client.post("/api/auth/login", json={"username": "admin", "password": "admin123"})
        check("admin login", admin_login.status_code == 200 and "access_token" in admin_login.json(), admin_login.text[:200])
        token = admin_login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        me = client.get("/api/auth/me", headers=headers)
        check("current user endpoint", me.status_code == 200 and me.json()["user"]["role"] == "admin", me.text[:200])

        basic = client.get("/api/auth/me", auth=("admin", "admin123"))
        check("http basic authentication", basic.status_code == 200, basic.text[:200])

        # ---------------------------------------------------------------
        # Seeded data and dashboard
        # ---------------------------------------------------------------
        students = client.get("/api/students?per_page=100", headers=headers)
        student_body = students.json() if students.status_code == 200 else {}
        check("sample students seeded", students.status_code == 200 and student_body.get("total", 0) >= 12, students.text[:200])

        stats = client.get("/api/dashboard/stats", headers=headers)
        stats_body = stats.json() if stats.status_code == 200 else {}
        check(
            "dashboard statistics",
            stats.status_code == 200
            and stats_body["stats"]["total_students"] >= 12
            and stats_body["stats"]["average_marks"] is not None
            and len(stats_body["departments"]) >= 1
            and len(stats_body["trend"]) == 7,
            stats.text[:300],
        )

        search = client.get("/api/students?search=REG2023", headers=headers)
        check("student search", search.status_code == 200 and search.json()["total"] >= 1, search.text[:200])

        # ---------------------------------------------------------------
        # Student CRUD + validation
        # ---------------------------------------------------------------
        payload = {
            "name": "API Test Student",
            "register_number": "APITEST001",
            "department": "CSE",
            "year": 3,
            "section": "B",
            "email": "api.test@college.edu",
        }
        created = client.post("/api/students", headers=headers, json=payload)
        check("create student", created.status_code == 201, created.text[:300])
        student_id = created.json()["student"]["id"] if created.status_code == 201 else 0

        duplicate = client.post("/api/students", headers=headers, json=payload)
        check("duplicate register rejected", duplicate.status_code == 409, duplicate.text[:200])

        invalid = client.post(
            "/api/students",
            headers=headers,
            json={"name": "X", "register_number": "bad register", "department": "CSE", "year": 9, "section": "Z"},
        )
        check("invalid student rejected", invalid.status_code == 422, invalid.text[:200])

        updated = client.put(
            f"/api/students/{student_id}",
            headers=headers,
            json={**payload, "name": "API Test Student Updated", "department": "IT", "year": 4},
        )
        check(
            "update student",
            updated.status_code == 200 and updated.json()["student"]["department"] == "IT",
            updated.text[:200],
        )

        # ---------------------------------------------------------------
        # Prediction + history + CSV
        # ---------------------------------------------------------------
        prediction_payload = {
            "student_id": student_id,
            "previous_marks": 78,
            "internal_marks": 82,
            "attendance": 88,
            "assignment_score": 90,
            "study_hours": 5,
        }
        prediction = client.post("/api/predict", headers=headers, json=prediction_payload)
        prediction_body = prediction.json() if prediction.status_code == 201 else {}
        record = prediction_body.get("prediction", {})
        check(
            "prediction generated by model",
            prediction.status_code == 201
            and 0 <= record.get("predicted_marks", -1) <= 100
            and record.get("grade")
            and len(record.get("suggestions", [])) >= 2
            and record.get("algorithm"),
            prediction.text[:300],
        )

        out_of_range = client.post(
            "/api/predict", headers=headers, json={**prediction_payload, "attendance": 150}
        )
        check("prediction range validation", out_of_range.status_code == 422, out_of_range.text[:200])

        history = client.get(f"/api/predictions?student_id={student_id}", headers=headers)
        check("prediction history", history.status_code == 200 and history.json()["total"] >= 1, history.text[:200])

        csv_report = client.get("/api/reports/predictions.csv", headers=headers)
        check(
            "csv report download",
            csv_report.status_code == 200
            and "text/csv" in csv_report.headers.get("content-type", "")
            and "Predicted Marks" in csv_report.text
            and "API Test Student Updated" in csv_report.text,
            csv_report.text[:200],
        )

        model_info = client.get("/api/model/info")
        check(
            "model metadata",
            model_info.status_code == 200 and model_info.json()["ready"] and "metrics" in model_info.json(),
            model_info.text[:200],
        )

        # ---------------------------------------------------------------
        # Student role scoping
        # ---------------------------------------------------------------
        student_login = client.post("/api/auth/login", json={"username": "student", "password": "student123"})
        check("student login", student_login.status_code == 200, student_login.text[:200])
        student_headers = {"Authorization": f"Bearer {student_login.json()['access_token']}"}

        check("student blocked from student list", client.get("/api/students", headers=student_headers).status_code == 403)

        scoped_stats = client.get("/api/dashboard/stats", headers=student_headers)
        check(
            "student dashboard is scoped",
            scoped_stats.status_code == 200 and scoped_stats.json()["scope"] == "student",
            scoped_stats.text[:200],
        )

        options = client.get("/api/students/options", headers=student_headers)
        own_items = options.json().get("items", []) if options.status_code == 200 else []
        check("student sees only own record", len(own_items) == 1, options.text[:200])
        own_id = own_items[0]["id"] if own_items else 0

        other_prediction = client.post(
            "/api/predict", headers=student_headers, json={**prediction_payload, "student_id": student_id}
        )
        check("student cannot predict for another student", other_prediction.status_code == 403, other_prediction.text[:200])

        own_prediction = client.post(
            "/api/predict",
            headers=student_headers,
            json={**prediction_payload, "student_id": own_id, "attendance": 80},
        )
        check("student can predict for self", own_prediction.status_code == 201, own_prediction.text[:200])

        student_csv = client.get("/api/reports/predictions.csv", headers=student_headers)
        check(
            "student csv is scoped",
            student_csv.status_code == 200 and "API Test Student Updated" not in student_csv.text,
            "another student's data leaked",
        )

        # ---------------------------------------------------------------
        # Delete cascade + static frontend
        # ---------------------------------------------------------------
        prediction_id = record.get("id")
        if prediction_id:
            check(
                "delete prediction",
                client.delete(f"/api/predictions/{prediction_id}", headers=headers).status_code == 200,
            )

        check("delete student", client.delete(f"/api/students/{student_id}", headers=headers).status_code == 200)
        check("deleted student returns 404", client.get(f"/api/students/{student_id}", headers=headers).status_code == 404)

        for path in (
            "/",
            "/login.html",
            "/dashboard.html",
            "/student.html",
            "/prediction.html",
            "/style.css",
            "/config.js",
            "/script.js",
            "/login.js",
            "/assets/vendor/chart.umd.min.js",
        ):
            response = client.get(path)
            check(f"serves {path}", response.status_code == 200, str(response.status_code))

    for suffix in ("", "-wal", "-shm", "-journal"):
        try:
            Path(str(TEST_DB) + suffix).unlink(missing_ok=True)
        except OSError:
            pass

    print(f"\n{passed} passed, {failed} failed")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
