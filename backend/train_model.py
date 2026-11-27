"""
train_model.py
==============
Generates a realistic synthetic student dataset and trains the regression
model used by the Student Performance Prediction System.

The trained model is saved to  backend/models/model.joblib
along with a human-readable metadata file  backend/models/metadata.json.

Run it with:
    python train_model.py
    python train_model.py --rows 800 --regenerate
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from joblib import dump
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import cross_val_score, train_test_split

# ---------------------------------------------------------------------------
# Paths and constants
# ---------------------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
MODEL_DIR = BASE_DIR / "models"
DATASET_PATH = DATA_DIR / "students.csv"
MODEL_PATH = MODEL_DIR / "model.joblib"
METADATA_PATH = MODEL_DIR / "metadata.json"

# The exact order matters: the API builds feature vectors in this order.
FEATURES = [
    "previous_marks",
    "internal_marks",
    "attendance",
    "assignment_score",
    "study_hours",
]

DATASET_COLUMNS = [
    "student_name",
    "register_number",
    "department",
    "year",
    "section",
    "previous_exam_marks",
    "internal_marks",
    "attendance_percentage",
    "assignment_score",
    "daily_study_hours",
    "final_exam_marks",
]

DEPARTMENTS = ["CSE", "IT", "ECE", "EEE", "Mechanical", "Civil", "AI & DS"]
DEPARTMENT_WEIGHTS = [0.24, 0.16, 0.16, 0.12, 0.12, 0.10, 0.10]
SECTIONS = ["A", "B", "C"]

FIRST_NAMES = [
    "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Reyansh", "Krishna",
    "Ishaan", "Shaurya", "Atharv", "Ananya", "Diya", "Aadhya", "Saanvi",
    "Pari", "Anika", "Navya", "Myra", "Sara", "Ira", "Rohan", "Karan",
    "Meera", "Riya", "Kavya", "Nikhil", "Sneha", "Priya", "Rahul", "Tanvi",
    "Yash", "Pooja", "Aryan", "Neha", "Dev", "Shreya", "Manav", "Nisha",
    "Kabir", "Isha",
]

LAST_NAMES = [
    "Sharma", "Verma", "Patel", "Iyer", "Reddy", "Nair", "Gupta", "Singh",
    "Mehta", "Joshi", "Kulkarni", "Chopra", "Malhotra", "Kapoor", "Rao",
    "Desai", "Bose", "Menon", "Pillai", "Agarwal", "Mishra", "Chauhan",
    "Saxena", "Bhat", "Kaur",
]


def _clip(value: float, low: float, high: float) -> float:
    return float(min(max(value, low), high))


def generate_dataset(rows: int = 600, seed: int = 42) -> pd.DataFrame:
    """Create synthetic but statistically realistic student records.

    A hidden "ability" factor drives all the inputs together, which produces
    the kind of correlations a real academic dataset would have.  The final
    marks are generated from the features plus random noise, so the model has
    something genuinely learnable (and not perfectly predictable) to fit.
    """
    rng = np.random.default_rng(seed)
    records: list[dict] = []
    used_names: set[str] = set()

    for i in range(rows):
        ability = float(rng.normal(0, 1))

        attendance = _clip(72 + 12 * ability + rng.normal(0, 7), 45, 100)
        study_hours = _clip(3.2 + 1.15 * ability + rng.normal(0, 1.15), 0.5, 10)
        previous = _clip(62 + 13 * ability + rng.normal(0, 9), 20, 100)
        internal = _clip(
            64 + 12 * ability + rng.normal(0, 8) + 0.08 * (attendance - 75),
            25,
            100,
        )
        assignment = _clip(70 + 10 * ability + rng.normal(0, 9), 30, 100)

        # Weighted academic formula + noise + a couple of realistic penalties.
        final = (
            0.32 * previous
            + 0.28 * internal
            + 0.12 * assignment
            + 0.10 * attendance
            + 2.4 * study_hours
            + 2.0
            + rng.normal(0, 4.2)
        )
        if attendance < 70:
            final -= (70 - attendance) * 0.18
        if study_hours > 6:
            final -= (study_hours - 6) * 0.9  # diminishing returns
        final = round(_clip(final, 0, 100), 1)

        # Build a unique, believable student identity.
        for _ in range(30):
            name = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)}"
            if name not in used_names:
                break
        used_names.add(name)

        register_number = f"REG{2023 + (i % 3)}{i + 1:04d}"

        records.append(
            {
                "student_name": name,
                "register_number": register_number,
                "department": str(rng.choice(DEPARTMENTS, p=DEPARTMENT_WEIGHTS)),
                "year": int(rng.integers(1, 5)),
                "section": str(rng.choice(SECTIONS)),
                "previous_exam_marks": round(previous, 1),
                "internal_marks": round(internal, 1),
                "attendance_percentage": round(attendance, 1),
                "assignment_score": round(assignment, 1),
                "daily_study_hours": round(study_hours, 1),
                "final_exam_marks": final,
            }
        )

    return pd.DataFrame(records, columns=DATASET_COLUMNS)


def save_dataset(frame: pd.DataFrame) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    frame.to_csv(DATASET_PATH, index=False)


def load_or_create_dataset(rows: int = 600, seed: int = 42, regenerate: bool = False) -> pd.DataFrame:
    if regenerate or not DATASET_PATH.exists():
        frame = generate_dataset(rows=rows, seed=seed)
        save_dataset(frame)
        print(f"[data] Generated {len(frame)} synthetic student records -> {DATASET_PATH}")
        return frame

    frame = pd.read_csv(DATASET_PATH)
    missing = [col for col in DATASET_COLUMNS if col not in frame.columns]
    if missing:
        raise ValueError(f"Dataset is missing required columns: {missing}")
    print(f"[data] Loaded existing dataset with {len(frame)} rows from {DATASET_PATH}")
    return frame


def _evaluate(name, model, x_train, x_test, y_train, y_test) -> dict:
    model.fit(x_train, y_train)
    predictions = model.predict(x_test)
    mae = float(mean_absolute_error(y_test, predictions))
    rmse = float(np.sqrt(mean_squared_error(y_test, predictions)))
    r2 = float(r2_score(y_test, predictions))
    print(f"  {name:<24} MAE {mae:5.2f} | RMSE {rmse:5.2f} | R2 {r2:6.3f}")
    return {
        "name": name,
        "model": model,
        "mae": round(mae, 3),
        "rmse": round(rmse, 3),
        "r2": round(r2, 4),
    }


def train(rows: int = 600, seed: int = 42, regenerate: bool = False) -> dict:
    """Train and persist the best regression model. Returns metadata."""
    print("\n=== Student Performance Prediction - Model Training ===\n")
    frame = load_or_create_dataset(rows=rows, seed=seed, regenerate=regenerate)

    # Map the CSV column names to the compact feature names used by the API.
    rename = {
        "previous_exam_marks": "previous_marks",
        "attendance_percentage": "attendance",
        "daily_study_hours": "study_hours",
    }
    frame = frame.rename(columns=rename)

    x = frame[FEATURES].astype(float)
    y = frame["final_exam_marks"].astype(float)

    x_train, x_test, y_train, y_test = train_test_split(
        x, y, test_size=0.2, random_state=seed
    )

    print(f"[train] Train rows: {len(x_train)} | Test rows: {len(x_test)}")
    print("[train] Comparing candidate algorithms:\n")

    candidates = [
        ("Linear Regression", LinearRegression()),
        ("Ridge Regression", Ridge(alpha=1.0)),
        (
            "Random Forest",
            RandomForestRegressor(
                n_estimators=300,
                max_depth=None,
                min_samples_leaf=2,
                random_state=seed,
                n_jobs=-1,
            ),
        ),
        (
            "Gradient Boosting",
            GradientBoostingRegressor(
                n_estimators=250,
                learning_rate=0.06,
                max_depth=3,
                random_state=seed,
            ),
        ),
    ]

    results = [
        _evaluate(name, model, x_train, x_test, y_train, y_test)
        for name, model in candidates
    ]
    best = max(results, key=lambda item: item["r2"])

    print(f"\n[train] Best model: {best['name']} (R2 = {best['r2']:.3f})")

    cv_scores = cross_val_score(
        best["model"], x, y, cv=5, scoring="r2", n_jobs=-1
    )
    cv_r2 = float(np.mean(cv_scores))
    print(f"[train] 5-fold cross-validation R2: {cv_r2:.3f} (+/- {cv_scores.std():.3f})")

    # Refit on every row so the saved model uses all available data. NumPy
    # input keeps the saved estimator free of feature-name warnings at
    # inference time (the API validates and orders features itself).
    best["model"].fit(x.values, y.values)

    trained_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    bundle = {
        "model": best["model"],
        "algorithm": best["name"],
        "features": FEATURES,
        "target": "final_exam_marks",
        "version": "1.0.0",
        "trained_at": trained_at,
        "dataset_rows": int(len(frame)),
        "metrics": {
            "mae": best["mae"],
            "rmse": best["rmse"],
            "r2": best["r2"],
            "cv_r2": round(cv_r2, 4),
        },
        "feature_ranges": {
            feature: {
                "min": float(frame[feature].min()),
                "max": float(frame[feature].max()),
                "mean": round(float(frame[feature].mean()), 2),
            }
            for feature in FEATURES
        },
        "grade_scale": [
            {"grade": "A+", "min": 90},
            {"grade": "A", "min": 80},
            {"grade": "B", "min": 70},
            {"grade": "C", "min": 60},
            {"grade": "D", "min": 50},
            {"grade": "E", "min": 40},
            {"grade": "F", "min": 0},
        ],
        "all_candidates": [
            {"algorithm": item["name"], "mae": item["mae"], "rmse": item["rmse"], "r2": item["r2"]}
            for item in results
        ],
    }

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    dump(bundle, MODEL_PATH)

    metadata = {key: value for key, value in bundle.items() if key != "model"}
    with METADATA_PATH.open("w", encoding="utf-8") as handle:
        json.dump(metadata, handle, indent=2)

    print(f"[save] Model saved to   {MODEL_PATH}")
    print(f"[save] Metadata saved to {METADATA_PATH}")

    # Show a few sanity-check predictions so the training output is meaningful.
    sample = x_test.head(3)
    sample_pred = best["model"].predict(sample.values)
    print("\n[sample] Model checks on unseen test rows:")
    for index, (_, row) in enumerate(sample.iterrows()):
        print(
            f"  features={row.round(1).to_dict()} -> predicted {sample_pred[index]:.1f}"
        )

    print("\nTraining complete. Start the server with:  python -m uvicorn main:app --reload\n")
    return metadata


def main() -> None:
    parser = argparse.ArgumentParser(description="Train the student performance model.")
    parser.add_argument("--rows", type=int, default=600, help="rows to generate when creating the dataset")
    parser.add_argument("--seed", type=int, default=42, help="random seed")
    parser.add_argument(
        "--regenerate",
        action="store_true",
        help="regenerate backend/data/students.csv before training",
    )
    args = parser.parse_args()
    train(rows=args.rows, seed=args.seed, regenerate=args.regenerate)


if __name__ == "__main__":
    main()
