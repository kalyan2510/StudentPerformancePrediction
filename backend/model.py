"""
model.py
========
Loads the trained scikit-learn model and turns raw student inputs into a
prediction with a grade, performance category and personalised suggestions.

The heavy lifting (training) happens in train_model.py. This module only
performs inference, so it stays fast inside the FastAPI server.
"""

from __future__ import annotations

import json
import threading
from pathlib import Path

import joblib
import numpy as np

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "models" / "model.joblib"
METADATA_PATH = BASE_DIR / "models" / "metadata.json"

FEATURES = [
    "previous_marks",
    "internal_marks",
    "attendance",
    "assignment_score",
    "study_hours",
]

FEATURE_LABELS = {
    "previous_marks": "Previous exam marks",
    "internal_marks": "Internal assessment marks",
    "attendance": "Attendance percentage",
    "assignment_score": "Assignment score",
    "study_hours": "Daily study hours",
}

GRADE_SCALE = [
    (90, "A+", "Outstanding"),
    (80, "A", "Excellent"),
    (70, "B", "Very good"),
    (60, "C", "Good"),
    (50, "D", "Average"),
    (40, "E", "Below average"),
    (0, "F", "Needs serious improvement"),
]

CATEGORY_RULES = [
    (85, "Excellent"),
    (70, "Good"),
    (55, "Average"),
    (0, "Needs Improvement"),
]

_lock = threading.Lock()
_bundle: dict | None = None


class ModelNotReadyError(RuntimeError):
    """Raised when the model file has not been trained yet."""


# ---------------------------------------------------------------------------
# Loading
# ---------------------------------------------------------------------------
def model_exists() -> bool:
    return MODEL_PATH.exists()


def load_bundle(force: bool = False) -> dict:
    global _bundle
    if _bundle is not None and not force:
        return _bundle

    with _lock:
        if _bundle is not None and not force:
            return _bundle
        if not MODEL_PATH.exists():
            raise ModelNotReadyError(
                "The prediction model is not trained yet. "
                "Run 'python train_model.py' inside the backend folder."
            )
        bundle = joblib.load(MODEL_PATH)
        if "model" not in bundle or "features" not in bundle:
            raise ModelNotReadyError("The saved model file is invalid. Retrain the model.")
        _bundle = bundle
        return _bundle


def model_info() -> dict:
    """Metadata safe to expose to the frontend (no model object)."""
    if not MODEL_PATH.exists():
        return {"ready": False, "message": "Model not trained yet."}

    try:
        bundle = load_bundle()
    except Exception as error:  # pragma: no cover - defensive
        return {"ready": False, "message": str(error)}

    metadata: dict = {}
    if METADATA_PATH.exists():
        try:
            metadata = json.loads(METADATA_PATH.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            metadata = {}

    return {
        "ready": True,
        "algorithm": bundle.get("algorithm", "Unknown"),
        "version": bundle.get("version", "1.0.0"),
        "trained_at": bundle.get("trained_at"),
        "dataset_rows": bundle.get("dataset_rows"),
        "metrics": bundle.get("metrics", {}),
        "features": bundle.get("features", FEATURES),
        "feature_labels": FEATURE_LABELS,
        "feature_ranges": bundle.get("feature_ranges", {}),
        "grade_scale": metadata.get("grade_scale", []),
        "candidates": metadata.get("all_candidates", []),
    }


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def grade_for(marks: float) -> tuple[str, str]:
    for minimum, grade, description in GRADE_SCALE:
        if marks >= minimum:
            return grade, description
    return "F", "Needs serious improvement"


def category_for(marks: float) -> str:
    for minimum, category in CATEGORY_RULES:
        if marks >= minimum:
            return category
    return "Needs Improvement"


def build_suggestions(features: dict, predicted: float) -> list[dict]:
    """Rule-based study advice derived from the submitted inputs."""
    tips: list[dict] = []

    def add(kind: str, title: str, text: str) -> None:
        if all(item["title"] != title for item in tips):
            tips.append({"type": kind, "title": title, "text": text})

    attendance = features["attendance"]
    if attendance < 70:
        add(
            "warning",
            "Improve attendance",
            f"Your attendance is {attendance:.0f}%, which is below the 75% requirement. "
            "Attend every class and clear doubts with faculty - attendance is the "
            "strongest early warning signal in the dataset.",
        )
    elif attendance < 85:
        add(
            "tip",
            "Push attendance above 85%",
            f"At {attendance:.0f}% attendance you are safe, but students above 85% "
            "consistently score higher. Aim for at least two extra classes each week.",
        )
    else:
        add(
            "success",
            "Excellent attendance",
            f"Your {attendance:.0f}% attendance is a real strength. Keep the same routine.",
        )

    internal = features["internal_marks"]
    if internal < 55:
        add(
            "warning",
            "Strengthen internal assessments",
            f"Internal marks of {internal:.0f}/100 pull your estimate down. Revisit "
            "class notes weekly and attempt previous internal question papers.",
        )
    elif internal < 70:
        add(
            "tip",
            "Lift internal marks",
            f"Internal marks of {internal:.0f}/100 are average. Target 75+ by submitting "
            "every assignment and revising before each internal test.",
        )

    previous = features["previous_marks"]
    if previous < 55:
        add(
            "warning",
            "Rebuild core concepts",
            f"Previous exam marks of {previous:.0f}/100 suggest gaps in fundamentals. "
            "Create a topic-wise revision plan and practice two past papers per week.",
        )
    elif previous < 70:
        add(
            "tip",
            "Revise past exam topics",
            f"Your previous score was {previous:.0f}/100. Revisit the chapters where you "
            "lost marks and solve similar problems until they feel easy.",
        )

    assignment = features["assignment_score"]
    if assignment < 60:
        add(
            "warning",
            "Submit assignments on time",
            f"An assignment score of {assignment:.0f}/100 costs easy marks. Complete "
            "assignments at least two days before the deadline and review feedback.",
        )
    elif assignment < 80:
        add(
            "tip",
            "Polish assignment quality",
            f"Assignment score is {assignment:.0f}/100. Add references, diagrams and "
            "clean formatting to move into the top band.",
        )

    study_hours = features["study_hours"]
    if study_hours < 2:
        add(
            "warning",
            "Build a daily study habit",
            f"Only {study_hours:.1f} study hours per day limits your progress. Start with "
            "two focused 45-minute sessions using the Pomodoro technique.",
        )
    elif study_hours < 4:
        add(
            "tip",
            "Increase focused study time",
            f"{study_hours:.1f} hours a day is a good start. Add one more focused hour, "
            "preferably on your weakest subject, without distractions.",
        )
    else:
        add(
            "success",
            "Strong study routine",
            f"{study_hours:.1f} focused hours a day is excellent. Keep quality high and "
            "avoid late-night cramming before exams.",
        )

    if predicted >= 85:
        add(
            "success",
            "Distinction trajectory",
            "The model places you in the top band. Maintain consistency and attempt "
            "advanced problems to secure an A+ grade.",
        )
    elif predicted >= 70:
        add(
            "success",
            "On track for a strong result",
            "You are in a good position. Fix your weakest input above and you can move "
            "into the distinction band.",
        )
    elif predicted < 55:
        add(
            "warning",
            "At-risk estimate",
            "The model predicts a below-average result. Speak to your mentor, attend "
            "remedial classes and follow the suggestions above for the next 4-6 weeks.",
        )

    return tips[:5]


# ---------------------------------------------------------------------------
# Prediction
# ---------------------------------------------------------------------------
def predict(features: dict) -> dict:
    """Run the trained model and return a full prediction result."""
    bundle = load_bundle()
    model = bundle["model"]
    metrics = bundle.get("metrics", {})
    rmse = float(metrics.get("rmse", 5.0))
    r2 = float(metrics.get("r2", 0.8))

    ordered = [float(features[name]) for name in FEATURES]
    matrix = np.array([ordered], dtype=float)

    raw = float(model.predict(matrix)[0])
    predicted = round(min(max(raw, 0.0), 100.0), 1)

    # 95% estimate range based on the model's test RMSE.
    margin = round(1.96 * rmse, 1)
    low = round(max(0.0, predicted - margin), 1)
    high = round(min(100.0, predicted + margin), 1)

    # Confidence is derived from test R2 and RMSE - not a fabricated number.
    confidence = round(min(99.0, max(60.0, (r2 * 100) - (rmse * 0.8))), 1)

    grade, grade_description = grade_for(predicted)
    category = category_for(predicted)
    suggestions = build_suggestions(features, predicted)

    return {
        "predicted_marks": predicted,
        "estimate_low": low,
        "estimate_high": high,
        "grade": grade,
        "grade_description": grade_description,
        "category": category,
        "confidence": confidence,
        "suggestions": suggestions,
        "model_version": str(bundle.get("version", "1.0.0")),
        "algorithm": str(bundle.get("algorithm", "Regression model")),
        "metrics": {"mae": metrics.get("mae"), "rmse": metrics.get("rmse"), "r2": metrics.get("r2")},
    }
