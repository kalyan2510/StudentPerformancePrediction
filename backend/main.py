"""
main.py
-------
FastAPI backend for the Student Performance Prediction System.

It serves both the JSON API (under /api) and the static website in docs/.
Start it from the backend folder with:

    python -m uvicorn main:app --reload

Then open http://127.0.0.1:8000
Interactive API docs: http://127.0.0.1:8000/docs
"""

from __future__ import annotations

import base64
import csv
import io
import json
import re
import sqlite3
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

import database
import model
from security import create_access_token, decode_access_token, verify_password

BASE_DIR = Path(__file__).resolve().parent
# The static website lives in docs/ so the same folder can be published with
# GitHub Pages (Settings -> Pages -> branch main, folder /docs).
FRONTEND_DIR = BASE_DIR.parent / "docs"
DATASET_PATH = BASE_DIR / "data" / "students.csv"

ALLOWED_DEPARTMENTS = ["CSE", "IT", "ECE", "EEE", "Mechanical", "Civil", "AI & DS"]
SECTIONS = ["A", "B", "C", "D"]

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
REGISTER_PATTERN = re.compile(r"^[A-Za-z0-9\-/]+$")


# ---------------------------------------------------------------------------
# Startup
# ---------------------------------------------------------------------------
def _ensure_model() -> None:
    if model.model_exists():
        return
    print("[startup] No trained model found - training one now (this takes a few seconds)...")
    try:
        from train_model import train

        train()
    except Exception as error:  # pragma: no cover - defensive
        print(f"[startup] Could not train the model automatically: {error}")


def _seed_demo_predictions() -> None:
    """Give the dashboard some realistic history on the very first run."""
    if database.count_predictions() > 0 or not model.model_exists() or not DATASET_PATH.exists():
        return

    students = {row["register_number"]: row for row in database.list_student_options()}
    if not students:
        return

    created = 0
    with DATASET_PATH.open("r", encoding="utf-8", newline="") as handle:
        for index, row in enumerate(csv.DictReader(handle)):
            if created >= 12:
                break
            register = (row.get("register_number") or "").strip().upper()
            student = students.get(register)
            if not student:
                continue

            features = {
                "previous_marks": float(row["previous_exam_marks"]),
                "internal_marks": float(row["internal_marks"]),
                "attendance": float(row["attendance_percentage"]),
                "assignment_score": float(row["assignment_score"]),
                "study_hours": float(row["daily_study_hours"]),
            }
            try:
                result = model.predict(features)
                created_at = (
                    datetime.now(timezone.utc) - timedelta(days=index % 6, hours=index % 5)
                ).isoformat(timespec="seconds")
                database.insert_prediction(student["id"], features, result, created_at)
                created += 1
            except Exception as error:  # pragma: no cover - defensive
                print(f"[startup] Could not seed prediction for {register}: {error}")
    if created:
        print(f"[startup] Seeded {created} demo predictions.")


@asynccontextmanager
async def lifespan(_: FastAPI):
    database.init_db()
    _ensure_model()
    _seed_demo_predictions()
    print("[startup] Student Performance Prediction API is ready.")
    yield


app = FastAPI(
    title="Student Performance Prediction API",
    description="Machine learning powered final exam mark prediction for students.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    # Lets the browser read the CSV filename when the frontend is hosted on a
    # different origin (for example GitHub Pages + Render).
    expose_headers=["Content-Disposition"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError):
    """Turn Pydantic errors into one readable message for the frontend."""
    messages = []
    for error in exc.errors():
        location = ".".join(
            str(part) for part in error.get("loc", ()) if part not in ("body", "query", "path")
        )
        message = str(error.get("msg", "Invalid value")).replace("Value error, ", "")
        messages.append(f"{location}: {message}" if location else message)
    return JSONResponse(status_code=422, content={"detail": "; ".join(messages) or "Invalid request."})


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------
class LoginPayload(BaseModel):
    username: str = Field(min_length=2, max_length=50)
    password: str = Field(min_length=1, max_length=128)
    role: str | None = None

    @field_validator("username")
    @classmethod
    def clean_username(cls, value: str) -> str:
        return value.strip()


class StudentPayload(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    register_number: str = Field(min_length=3, max_length=30)
    department: str = Field(min_length=1, max_length=50)
    year: int = Field(ge=1, le=4)
    section: str = Field(min_length=1, max_length=5)
    email: str | None = Field(default=None, max_length=120)

    @field_validator("name", "department", "section")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("register_number")
    @classmethod
    def validate_register(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if not REGISTER_PATTERN.match(cleaned):
            raise ValueError("register number may only contain letters, numbers, - and /")
        return cleaned

    @field_validator("section")
    @classmethod
    def validate_section(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if cleaned not in SECTIONS:
            raise ValueError(f"section must be one of {', '.join(SECTIONS)}")
        return cleaned

    @field_validator("department")
    @classmethod
    def validate_department(cls, value: str) -> str:
        cleaned = value.strip()
        if cleaned not in ALLOWED_DEPARTMENTS:
            raise ValueError(f"department must be one of {', '.join(ALLOWED_DEPARTMENTS)}")
        return cleaned

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        cleaned = value.strip().lower()
        if not EMAIL_PATTERN.match(cleaned):
            raise ValueError("please enter a valid email address")
        return cleaned


class PredictionPayload(BaseModel):
    student_id: int = Field(gt=0)
    previous_marks: float = Field(ge=0, le=100)
    internal_marks: float = Field(ge=0, le=100)
    attendance: float = Field(ge=0, le=100)
    assignment_score: float = Field(ge=0, le=100)
    study_hours: float = Field(ge=0, le=16)

    @field_validator(
        "previous_marks", "internal_marks", "attendance", "assignment_score", "study_hours"
    )
    @classmethod
    def round_values(cls, value: float) -> float:
        return round(float(value), 1)


# ---------------------------------------------------------------------------
# Authentication helpers
# ---------------------------------------------------------------------------
def _public_user(user: dict) -> dict:
    return {
        "id": user["id"],
        "username": user["username"],
        "role": user["role"],
        "full_name": user["full_name"],
        "student_id": user.get("student_id"),
    }


def _authenticate_basic(header_value: str) -> dict | None:
    try:
        decoded = base64.b64decode(header_value.strip(), validate=True).decode("utf-8")
        username, password = decoded.split(":", 1)
    except (ValueError, UnicodeDecodeError):
        return None

    user = database.get_user_by_username(username)
    if user and verify_password(password, user["password_hash"]):
        return user
    return None


def get_current_user(request: Request) -> dict:
    """Accept either a Bearer token or HTTP Basic credentials."""
    header = request.headers.get("authorization", "")
    scheme, _, credentials = header.partition(" ")
    user: dict | None = None

    if scheme.lower() == "bearer" and credentials:
        payload = decode_access_token(credentials.strip())
        if payload:
            user = database.get_user_by_id(int(payload["sub"]))
    elif scheme.lower() == "basic" and credentials:
        user = _authenticate_basic(credentials)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session is missing or has expired. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user["role"] != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access is required for this action.",
        )
    return user


def _scoped_student_id(user: dict) -> int | None:
    """Students may only access their own records."""
    if user["role"] == "admin":
        return None
    if not user.get("student_id"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This student account is not linked to a student record. Contact the administrator.",
        )
    return int(user["student_id"])


def _serialize_prediction(row: dict) -> dict:
    record = dict(row)
    try:
        record["suggestions"] = json.loads(record.get("suggestions") or "[]")
    except (TypeError, json.JSONDecodeError):
        record["suggestions"] = []
    return record


# ---------------------------------------------------------------------------
# Auth routes
# ---------------------------------------------------------------------------
@app.post("/api/auth/login")
def login(payload: LoginPayload):
    user = database.get_user_by_username(payload.username)
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password.",
        )

    if payload.role and payload.role != user["role"]:
        label = "Administrator" if user["role"] == "admin" else "Student"
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This account is registered as {label}. Select the {label} tab and try again.",
        )

    token, expires_in = create_access_token(user["id"], user["username"], user["role"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": expires_in,
        "user": _public_user(user),
    }


@app.get("/api/auth/me")
def me(user: dict = Depends(get_current_user)):
    profile = _public_user(user)
    if user.get("student_id"):
        student = database.get_student(int(user["student_id"]))
        profile["student"] = student
    return {"user": profile}


@app.post("/api/auth/logout")
def logout(_: dict = Depends(get_current_user)):
    # Tokens are stateless; the client removes it. This endpoint exists so the
    # frontend has a clean sign-out call.
    return {"message": "Signed out successfully."}


# ---------------------------------------------------------------------------
# Metadata + model info
# ---------------------------------------------------------------------------
@app.get("/api/meta")
def meta(_: dict = Depends(get_current_user)):
    return {
        "departments": ALLOWED_DEPARTMENTS,
        "sections": SECTIONS,
        "years": [1, 2, 3, 4],
        "model": model.model_info(),
    }


@app.get("/api/model/info")
def model_info():
    return model.model_info()


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "database": database.DB_PATH.exists(),
        "model_ready": model.model_exists(),
        "time": database.now_iso(),
    }


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------
def _average(values: list[float]) -> float | None:
    return round(sum(values) / len(values), 1) if values else None


@app.get("/api/dashboard/stats")
def dashboard_stats(user: dict = Depends(get_current_user)):
    scope = _scoped_student_id(user)
    latest = database.latest_predictions(student_id=scope)
    total_predictions = (
        database.count_predictions()
        if scope is None
        else database.list_predictions(student_id=scope, per_page=1)["total"]
    )

    marks = [row["predicted_marks"] for row in latest]
    attendance = [row["attendance"] for row in latest]
    study_hours = [row["study_hours"] for row in latest]
    at_risk = sum(1 for value in marks if value < 55)
    passed = sum(1 for value in marks if value >= 40)

    ordered = sorted(latest, key=lambda row: row["predicted_marks"], reverse=True)
    recent = sorted(latest, key=lambda row: (row["created_at"], row["id"]), reverse=True)[:6]

    categories = database.category_summary(scope)
    category_order = ["Excellent", "Good", "Average", "Needs Improvement"]
    category_map = {row["category"]: row["total"] for row in categories}
    categories = [
        {"category": name, "total": category_map.get(name, 0)} for name in category_order
    ]

    grades = []
    for grade_name in ["A+", "A", "B", "C", "D", "E", "F"]:
        grades.append({"grade": grade_name, "total": sum(1 for row in latest if row["grade"] == grade_name)})

    top_performers = []
    if scope is None:
        top_performers = [
            {
                "student_id": row["student_id"],
                "name": row["student_name"],
                "register_number": row["register_number"],
                "department": row["department"],
                "predicted_marks": row["predicted_marks"],
                "grade": row["grade"],
                "category": row["category"],
            }
            for row in ordered[:5]
        ]

    return {
        "scope": "admin" if scope is None else "student",
        "generated_at": database.now_iso(),
        "stats": {
            "total_students": database.count_students(),
            "total_predictions": total_predictions,
            "predicted_students": len(latest),
            "average_marks": _average(marks),
            "average_attendance": _average(attendance),
            "average_study_hours": _average(study_hours),
            "pass_rate": round(passed / len(marks) * 100, 1) if marks else None,
            "at_risk": at_risk,
            "highest_marks": max(marks) if marks else None,
            "latest_marks": marks[0] if marks else None,
            "latest_study_hours": study_hours[0] if study_hours else None,
        },
        "departments": database.department_summary() if scope is None else [],
        "categories": categories,
        "grades": grades,
        "trend": database.daily_trend(days=7, student_id=scope),
        "scatter": [
            {
                "name": row["student_name"],
                "register_number": row["register_number"],
                "attendance": row["attendance"],
                "predicted_marks": row["predicted_marks"],
                "grade": row["grade"],
            }
            for row in latest[:80]
        ],
        "recent": [_serialize_prediction(row) for row in recent],
        "top_performers": top_performers,
        "model": model.model_info(),
    }


# ---------------------------------------------------------------------------
# Students
# ---------------------------------------------------------------------------
@app.get("/api/students/options")
def student_options(user: dict = Depends(get_current_user)):
    if user["role"] == "admin":
        return {"items": database.list_student_options()}
    student_id = _scoped_student_id(user)
    student = database.get_student(student_id)
    if not student:
        return {"items": []}
    return {
        "items": [
            {
                "id": student["id"],
                "name": student["name"],
                "register_number": student["register_number"],
                "department": student["department"],
                "year": student["year"],
                "section": student["section"],
            }
        ]
    }


@app.get("/api/students")
def get_students(
    search: str = Query("", max_length=80),
    department: str = Query("", max_length=50),
    year: int | None = Query(None, ge=1, le=4),
    section: str = Query("", max_length=5),
    page: int = Query(1, ge=1),
    per_page: int = Query(10, ge=1, le=100),
    _: dict = Depends(require_admin),
):
    return database.list_students(
        search=search,
        department=department,
        year=year,
        section=section,
        page=page,
        per_page=per_page,
    )


@app.post("/api/students", status_code=status.HTTP_201_CREATED)
def add_student(payload: StudentPayload, _: dict = Depends(require_admin)):
    if database.get_student_by_register(payload.register_number):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A student with register number {payload.register_number} already exists.",
        )
    try:
        student_id = database.create_student(
            name=payload.name,
            register_number=payload.register_number,
            department=payload.department,
            year=payload.year,
            section=payload.section,
            email=payload.email,
        )
    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That register number is already in use.",
        )
    return {
        "message": "Student registered successfully.",
        "student": database.get_student(student_id),
    }


@app.get("/api/students/{student_id}")
def get_single_student(student_id: int, user: dict = Depends(get_current_user)):
    if user["role"] == "student" and user.get("student_id") != student_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only view your own student record.",
        )
    student = database.get_student(student_id)
    if not student:
        raise HTTPException(status_code=404, detail="Student not found.")
    return {"student": student}


@app.put("/api/students/{student_id}")
def edit_student(student_id: int, payload: StudentPayload, _: dict = Depends(require_admin)):
    existing = database.get_student(student_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Student not found.")

    duplicate = database.get_student_by_register(payload.register_number)
    if duplicate and duplicate["id"] != student_id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Register number {payload.register_number} belongs to another student.",
        )

    try:
        database.update_student(
            student_id=student_id,
            name=payload.name,
            register_number=payload.register_number,
            department=payload.department,
            year=payload.year,
            section=payload.section,
            email=payload.email,
        )
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail="That register number is already in use.")

    return {
        "message": "Student updated successfully.",
        "student": database.get_student(student_id),
    }


@app.delete("/api/students/{student_id}")
def remove_student(student_id: int, _: dict = Depends(require_admin)):
    if not database.get_student(student_id):
        raise HTTPException(status_code=404, detail="Student not found.")
    database.delete_student(student_id)
    return {"message": "Student and related predictions deleted."}


# ---------------------------------------------------------------------------
# Predictions
# ---------------------------------------------------------------------------
@app.post("/api/predict", status_code=status.HTTP_201_CREATED)
def predict_marks(payload: PredictionPayload, user: dict = Depends(get_current_user)):
    if user["role"] == "student":
        own_id = _scoped_student_id(user)
        if payload.student_id != own_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Students can only generate predictions for their own record.",
            )

    student = database.get_student(payload.student_id)
    if not student:
        raise HTTPException(status_code=404, detail="Student not found. Please select a valid student.")

    features = {
        "previous_marks": payload.previous_marks,
        "internal_marks": payload.internal_marks,
        "attendance": payload.attendance,
        "assignment_score": payload.assignment_score,
        "study_hours": payload.study_hours,
    }

    try:
        result = model.predict(features)
    except model.ModelNotReadyError as error:
        raise HTTPException(status_code=503, detail=str(error))

    prediction_id = database.insert_prediction(student["id"], features, result)
    saved = database.get_prediction(prediction_id)
    return {
        "message": "Prediction generated by the trained machine learning model.",
        "prediction": _serialize_prediction(saved),
        "model": model.model_info(),
    }


@app.get("/api/predictions")
def get_predictions(
    student_id: int | None = Query(None, ge=1),
    search: str = Query("", max_length=80),
    page: int = Query(1, ge=1),
    per_page: int = Query(10, ge=1, le=100),
    user: dict = Depends(get_current_user),
):
    scope = _scoped_student_id(user)
    if scope is not None:
        student_id = scope
    elif student_id:
        if not database.get_student(student_id):
            raise HTTPException(status_code=404, detail="Student not found.")

    result = database.list_predictions(
        student_id=student_id, search=search, page=page, per_page=per_page
    )
    result["items"] = [_serialize_prediction(row) for row in result["items"]]
    return result


@app.get("/api/predictions/{prediction_id}")
def get_single_prediction(prediction_id: int, user: dict = Depends(get_current_user)):
    record = database.get_prediction(prediction_id)
    if not record:
        raise HTTPException(status_code=404, detail="Prediction not found.")
    if user["role"] == "student" and record["student_id"] != user.get("student_id"):
        raise HTTPException(status_code=403, detail="You can only view your own predictions.")
    return {"prediction": _serialize_prediction(record)}


@app.delete("/api/predictions/{prediction_id}")
def remove_prediction(prediction_id: int, _: dict = Depends(require_admin)):
    if not database.get_prediction(prediction_id):
        raise HTTPException(status_code=404, detail="Prediction not found.")
    database.delete_prediction(prediction_id)
    return {"message": "Prediction deleted."}


# ---------------------------------------------------------------------------
# CSV report
# ---------------------------------------------------------------------------
@app.get("/api/reports/predictions.csv")
def download_report(student_id: int | None = Query(None, ge=1), user: dict = Depends(get_current_user)):
    scope = _scoped_student_id(user)
    if scope is not None:
        student_id = scope

    rows = database.all_predictions_for_export(student_id=student_id)
    buffer = io.StringIO()
    buffer.write("\ufeff")  # BOM so Excel opens UTF-8 correctly
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "Register Number",
            "Student Name",
            "Department",
            "Year",
            "Section",
            "Previous Exam Marks",
            "Internal Marks",
            "Attendance %",
            "Assignment Score",
            "Daily Study Hours",
            "Predicted Marks",
            "Grade",
            "Performance Category",
            "Estimate Low",
            "Estimate High",
            "Confidence %",
            "Model",
            "Algorithm",
            "Predicted On (UTC)",
        ]
    )
    for row in rows:
        writer.writerow(
            [
                row["register_number"],
                row["student_name"],
                row["department"],
                row["year"],
                row["section"],
                row["previous_marks"],
                row["internal_marks"],
                row["attendance"],
                row["assignment_score"],
                row["study_hours"],
                row["predicted_marks"],
                row["grade"],
                row["category"],
                row["estimate_low"],
                row["estimate_high"],
                row["confidence"],
                row["model_version"],
                row["algorithm"],
                row["created_at"],
            ]
        )

    if not rows:
        writer.writerow(["No prediction records found."])

    filename = f"prediction_report_{datetime.now().strftime('%Y%m%d_%H%M')}.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------------------------------------------------------------------------
# Frontend routes (must stay below the API routes)
# ---------------------------------------------------------------------------
@app.get("/", include_in_schema=False)
def index_page():
    return FileResponse(FRONTEND_DIR / "index.html")


@app.get("/login", include_in_schema=False)
def login_page():
    return FileResponse(FRONTEND_DIR / "login.html")


@app.get("/dashboard", include_in_schema=False)
def dashboard_page():
    return FileResponse(FRONTEND_DIR / "dashboard.html")


@app.get("/students", include_in_schema=False)
def students_page():
    return FileResponse(FRONTEND_DIR / "student.html")


@app.get("/prediction", include_in_schema=False)
def prediction_page():
    return FileResponse(FRONTEND_DIR / "prediction.html")


app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")


if __name__ == "__main__":  # pragma: no cover
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
