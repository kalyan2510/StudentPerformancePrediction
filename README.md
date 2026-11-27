# Student Performance Prediction System

A complete Final Year College Project that predicts a student's **final exam marks** using
a real Scikit-learn regression model, and presents the result in a modern, responsive
admin dashboard.

Built with **HTML5 + CSS3 + vanilla JavaScript** on the frontend and **Python + FastAPI +
Scikit-learn + Pandas + NumPy + SQLite** on the backend. No Django, Flask, React, Angular,
PHP or Node.js is used.

![Login page](docs/login.png)

---

## Table of contents

1. [What this project does](#1-what-this-project-does)
2. [Screenshots](#2-screenshots)
3. [Technology stack](#3-technology-stack)
4. [Project structure](#4-project-structure)
5. [How the machine learning works](#5-how-the-machine-learning-works)
6. [Setup on Windows (VS Code)](#6-setup-on-windows-vs-code)
7. [Demo accounts](#7-demo-accounts)
8. [Using the application](#8-using-the-application)
9. [API reference](#9-api-reference)
10. [Database design](#10-database-design)
11. [Security notes](#11-security-notes)
12. [Testing](#12-testing)
13. [Configuration](#13-configuration)
14. [Troubleshooting](#14-troubleshooting)
15. [Retraining and resetting data](#15-retraining-and-resetting-data)
16. [Limitations and disclaimer](#16-limitations-and-disclaimer)
17. [How to explain this project in a viva](#17-how-to-explain-this-project-in-a-viva)

---

## 1. What this project does

The system has two login roles:

**Administrator**
- Sees totals for students, average predicted marks, average attendance and prediction count.
- Views charts for department performance, performance categories, attendance vs marks and
  a 7-day prediction trend.
- Registers, searches, edits and deletes students.
- Generates predictions for any student.
- Reviews and deletes prediction history.
- Downloads the full prediction history as a CSV report.

**Student**
- Sees a personal dashboard with their own estimates, attendance and study-hour averages.
- Can only generate predictions for their own linked student record.
- Can only view and download their own prediction history.
- Cannot access student management at all.

Every prediction returns:

| Output | Meaning |
|---|---|
| Predicted final marks | Regression output, 0–100, rounded to 1 decimal |
| Estimated range | 95% range derived from the model's test RMSE |
| Grade | A+, A, B, C, D, E or F |
| Performance category | Excellent, Good, Average or Needs Improvement |
| Confidence | Derived from the model's test R² and RMSE |
| Improvement suggestions | Rule-based advice generated from the submitted inputs |
| Model metadata | Algorithm, version and typical error |

> Predictions are clearly labelled as **machine learning estimates**, not official results.
> All predictions are produced by the Python model. The JavaScript never calculates a
> predicted mark on its own.

---

## 2. Screenshots

### Admin dashboard
![Admin dashboard](docs/dashboard.png)

### Student management
![Student management](docs/students.png)

### Prediction page (student view)
![Prediction page](docs/prediction.png)

---

## 3. Technology stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, vanilla JavaScript (ES6) |
| Charts | Chart.js 4 (bundled locally in `frontend/js/vendor/`) |
| Icons | Inline SVG icon set (no external icon CDN needed) |
| Fonts | Inter (Google Fonts, with system font fallback) |
| Backend API | Python 3.10+ with FastAPI |
| ASGI server | Uvicorn |
| Machine learning | Scikit-learn, Pandas, NumPy, Joblib |
| Database | SQLite (built into Python) |
| Authentication | PBKDF2 password hashing + HMAC-signed bearer tokens (HTTP Basic also accepted) |
| Frontend hosting | FastAPI serves the `frontend/` folder and the JSON API from the same origin |

---

## 4. Project structure

```
StudentPerformancePrediction/
├── backend/
│   ├── main.py                  # FastAPI app: auth, students, predictions, dashboard, CSV, static files
│   ├── model.py                 # Loads the trained model and creates predictions + suggestions
│   ├── train_model.py           # Generates the dataset and trains/compares regression models
│   ├── database.py              # SQLite schema, queries and demo data seeding
│   ├── security.py              # PBKDF2 password hashing and signed tokens
│   ├── test_api.py              # Automated API smoke tests (temporary database)
│   ├── requirements.txt         # Python dependencies
│   ├── data/
│   │   └── students.csv         # 600 synthetic student records used for training and demo data
│   └── models/                  # Created by training
│       ├── model.joblib         # Saved Scikit-learn model bundle
│       └── metadata.json        # Metrics and training information
├── frontend/
│   ├── index.html               # Splash / smart redirect
│   ├── login.html               # Login page with Admin and Student roles
│   ├── dashboard.html           # Stats cards + Chart.js charts
│   ├── student.html             # Student table with search, add, edit, delete
│   ├── prediction.html          # Prediction form, result panel and history
│   ├── css/
│   │   └── style.css            # Full blue-and-white responsive theme
│   └── js/
│       ├── script.js            # Shared API client, auth, layout, toasts, login
│       ├── dashboard.js         # Dashboard data + charts
│       ├── students.js          # Student CRUD and filters
│       ├── prediction.js        # Prediction form, result and history
│       └── vendor/
│           └── chart.umd.min.js # Chart.js (local copy, works offline)
├── docs/                        # README screenshots
├── README.md
└── .gitignore
```

The SQLite database (`backend/student_prediction.db`) and the secret key
(`backend/.secret_key`) are created automatically on the first run.

---

## 5. How the machine learning works

### 5.1 Dataset

`backend/data/students.csv` contains **600 synthetic but realistic** student records.
It is generated by `train_model.py` with a fixed random seed so results are reproducible.

| Column | Range | Role |
|---|---|---|
| `student_name` | — | Identity (for demo seeding) |
| `register_number` | — | Unique identity |
| `department` | 7 departments | Identity |
| `year` | 1–4 | Identity |
| `section` | A–C | Identity |
| `previous_exam_marks` | 20–100 | **Feature** |
| `internal_marks` | 25–100 | **Feature** |
| `attendance_percentage` | 45–100 | **Feature** |
| `assignment_score` | 30–100 | **Feature** |
| `daily_study_hours` | 0.5–10 | **Feature** |
| `final_exam_marks` | 0–100 | **Target** |

A hidden "ability" factor drives all inputs together, so the features are correlated the
way real academic data would be. The target is produced from a weighted formula plus
random noise, low-attendance penalties and diminishing returns for very long study hours.
This means the model has a genuine pattern to learn, but cannot be perfectly accurate.

### 5.2 Training

`train_model.py`:

1. Loads (or generates) the 600-row CSV.
2. Splits the data 80% train / 20% test with `random_state=42`.
3. Trains and compares four Scikit-learn regressors:
   Linear Regression, Ridge Regression, Random Forest and Gradient Boosting.
4. Picks the model with the highest test R².
5. Runs 5-fold cross-validation.
6. Refits the winner on all 600 rows and saves it with Joblib.

Actual result on this dataset:

| Algorithm | MAE | RMSE | R² |
|---|---|---|---|
| **Linear Regression (selected)** | **3.36** | **4.19** | **0.924** |
| Ridge Regression | 3.36 | 4.19 | 0.924 |
| Random Forest | 3.83 | 4.62 | 0.908 |
| Gradient Boosting | 3.66 | 4.58 | 0.909 |

5-fold cross-validation R²: **0.915 ± 0.007**

Linear Regression wins because the synthetic relationship is mostly linear. The project
still performs honest model selection instead of hard-coding the winner. On real college
data, the same pipeline can be retrained and another algorithm may win.

### 5.3 Inference

`model.py` builds the feature vector in the exact training order, calls
`model.predict()`, clamps the result to 0–100 and derives:

- **Grade:** A+ ≥ 90, A ≥ 80, B ≥ 70, C ≥ 60, D ≥ 50, E ≥ 40, F below 40.
- **Category:** Excellent ≥ 85, Good ≥ 70, Average ≥ 55, Needs Improvement below 55.
- **Estimate range:** predicted marks ± 1.96 × test RMSE.
- **Confidence:** `clamp(100 × R² − 0.8 × RMSE, 60, 99)`, so it is based on measured model
  performance rather than a made-up number.
- **Suggestions:** rules that compare each input with academic thresholds and add advice
  about attendance, internals, previous marks, assignments, study hours and risk level.

### 5.4 Why this is real machine learning

- The model is trained offline and saved to `backend/models/model.joblib`.
- The API loads that file and calls `predict()` for every request.
- The frontend sends the five inputs and displays whatever the backend returns.
- Nothing in the JavaScript contains a marks formula.

---

## 6. Setup on Windows (VS Code)

### Prerequisites

- **Python 3.10 or newer** (tested on Python 3.13).
  Check with `python --version`. When installing Python, tick **"Add python.exe to PATH"**.
- **VS Code** with the Python extension (recommended).
- A modern browser (Edge, Chrome or Firefox).
- Internet access only for the first `pip install` (Chart.js and icons are bundled locally).

### Step-by-step commands

Open the project folder in VS Code, then open the integrated terminal with
**Ctrl + `** and run these commands one by one:

```powershell
# 1. Go to the project folder
cd D:\projects\StudentPerformancePrediction

# 2. Create a virtual environment (keeps this project's packages separate)
python -m venv .venv

# 3. Allow PowerShell to run the activation script for this terminal only
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

# 4. Activate the virtual environment
.\.venv\Scripts\Activate.ps1

# 5. Upgrade pip (optional but recommended)
python -m pip install --upgrade pip

# 6. Install the Python dependencies
python -m pip install -r backend\requirements.txt

# 7. Train the machine learning model (creates the dataset if needed)
python backend\train_model.py

# 8. Start the FastAPI server
cd backend
python -m uvicorn main:app --reload
```

Now open **http://127.0.0.1:8000** in your browser.

- Login page: <http://127.0.0.1:8000/login.html>
- Interactive API docs (Swagger UI): <http://127.0.0.1:8000/docs>

Stop the server with **Ctrl + C**.

### Running it again later

```powershell
cd D:\projects\StudentPerformancePrediction
.\.venv\Scripts\Activate.ps1
cd backend
python -m uvicorn main:app --reload
```

You only install dependencies and train the model once.

### If you use Command Prompt (cmd) instead of PowerShell

```cmd
cd /d D:\projects\StudentPerformancePrediction
python -m venv .venv
.venv\Scripts\activate.bat
python -m pip install -r backend\requirements.txt
python backend\train_model.py
cd backend
python -m uvicorn main:app --reload
```

### What happens on the first run

1. FastAPI creates `backend/student_prediction.db`.
2. Tables for users, students and predictions are created.
3. 12 sample students are imported from `students.csv`.
4. Demo admin and student accounts are created with hashed passwords.
5. If the model file is missing, the server trains it automatically.
6. A few demo predictions are generated so the dashboard and charts are not empty.

---

## 7. Demo accounts

| Role | Username | Password |
|---|---|---|
| Administrator | `admin` | `admin123` |
| Student | `student` | `student123` |

The login page has **click-to-fill demo chips** for both accounts. The student account is
linked to the first seeded student (Rahul Agarwal, `REG20230001`).

> These passwords are for local demonstration only. Change them before deploying the
> project anywhere public.

---

## 8. Using the application

### Administrator workflow

1. Sign in on the **Administrator** tab.
2. Review the dashboard cards and the four charts.
3. Open **Students** to search, filter and manage records.
4. Click **Add student** and fill in name, register number, department, year and section.
5. Click the sparkles icon on a row (or **New prediction**) to open the prediction page.
6. Adjust the five sliders and press **Predict final marks**.
7. Review the predicted marks, grade, category, estimate range and suggestions.
8. Use **Download CSV** to export the prediction history.
9. Use the eye icon to inspect any old prediction and the trash icon to delete it.

### Student workflow

1. Sign in on the **Student** tab.
2. The dashboard shows only personal statistics.
3. Open **Predictions**; the student selector is locked to the linked record.
4. Generate a prediction and review the suggestions.
5. Download a CSV containing only personal predictions.

### Form validation

- Student names need at least 2 characters.
- Register numbers accept letters, numbers, `-` and `/`, and are stored in uppercase.
- Department, year and section are required and validated on the server too.
- Email is optional but must be valid if provided.
- Duplicate register numbers return a clear error.
- All five prediction inputs are constrained to sensible ranges, on the client and the server.
- Buttons show spinners while requests run, and errors appear as alerts/toasts.

---

## 9. API reference

All endpoints are under `/api`. Protected endpoints accept either:

```
Authorization: Bearer <token>
```

or HTTP Basic credentials (handy for curl and for testing):

```
Authorization: Basic base64(username:password)
```

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/health` | Public | Server, database and model status |
| POST | `/api/auth/login` | Public | Sign in, returns a signed token |
| GET | `/api/auth/me` | Any user | Current profile (and linked student) |
| POST | `/api/auth/logout` | Any user | Client discards the token |
| GET | `/api/meta` | Any user | Departments, sections, years, model info |
| GET | `/api/model/info` | Public | Algorithm, metrics, training date, ranges |
| GET | `/api/dashboard/stats` | Any user | Role-scoped dashboard statistics |
| GET | `/api/students` | Admin | Paginated list with search and filters |
| GET | `/api/students/options` | Any user | Select options (students see only themselves) |
| POST | `/api/students` | Admin | Register a student |
| GET | `/api/students/{id}` | Admin or self | Single student |
| PUT | `/api/students/{id}` | Admin | Update a student |
| DELETE | `/api/students/{id}` | Admin | Delete a student and their predictions |
| POST | `/api/predict` | Any user | Run the ML model and save the prediction |
| GET | `/api/predictions` | Any user | Paginated history (role-scoped) |
| GET | `/api/predictions/{id}` | Admin or owner | Single prediction |
| DELETE | `/api/predictions/{id}` | Admin | Delete a prediction |
| GET | `/api/reports/predictions.csv` | Any user | CSV download (role-scoped) |

### Example: login and predict with PowerShell

```powershell
$login = Invoke-RestMethod -Method Post `
  -Uri "http://127.0.0.1:8000/api/auth/login" `
  -ContentType "application/json" `
  -Body '{"username":"admin","password":"admin123"}'

$headers = @{ Authorization = "Bearer $($login.access_token)" }

Invoke-RestMethod -Method Post `
  -Uri "http://127.0.0.1:8000/api/predict" `
  -Headers $headers `
  -ContentType "application/json" `
  -Body '{"student_id":1,"previous_marks":78,"internal_marks":82,"attendance":88,"assignment_score":90,"study_hours":5}'
```

### Example with curl (HTTP Basic auth)

```bash
curl -u admin:admin123 "http://127.0.0.1:8000/api/dashboard/stats"
```

---

## 10. Database design

SQLite file: `backend/student_prediction.db` (auto-created, foreign keys enabled).

### `users`

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER | Primary key |
| `username` | TEXT | Unique, case-insensitive |
| `password_hash` | TEXT | PBKDF2 hash, never plain text |
| `role` | TEXT | `admin` or `student` |
| `full_name` | TEXT | Display name |
| `student_id` | INTEGER | Optional link to a student row |
| `created_at` | TEXT | ISO-8601 UTC |

### `students`

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER | Primary key |
| `name` | TEXT | Student's full name |
| `register_number` | TEXT | Unique, case-insensitive |
| `department` | TEXT | CSE, IT, ECE, EEE, Mechanical, Civil, AI & DS |
| `year` | INTEGER | 1–4 |
| `section` | TEXT | A–D |
| `email` | TEXT | Optional |
| `created_at` / `updated_at` | TEXT | ISO-8601 UTC |

### `predictions`

Stores the full input snapshot plus the model output, so history stays reproducible even
after the student record is edited:

`student_id`, `previous_marks`, `internal_marks`, `attendance`, `assignment_score`,
`study_hours`, `predicted_marks`, `estimate_low`, `estimate_high`, `grade`, `category`,
`confidence`, `suggestions` (JSON), `model_version`, `algorithm`, `created_at`.

Deleting a student cascades to their predictions. Indexes exist on student, date and
department columns.

---

## 11. Security notes

- **Passwords:** PBKDF2-HMAC-SHA256 with 260,000 iterations and a unique 16-byte salt per
  user. Verification uses `hmac.compare_digest` (constant time). Plain passwords are never
  stored or logged.
- **Tokens:** compact HMAC-SHA256-signed tokens containing user id, role, issue time and
  expiry (12 hours). The secret is generated once into `backend/.secret_key` (or supplied
  via `SPP_SECRET_KEY`).
- **Roles:** admin-only endpoints are guarded by a dependency; student endpoints are
  scoped server-side, so changing a URL or request body cannot expose another student's data.
- **SQL:** every query uses parameter binding, which prevents SQL injection.
- **Validation:** Pydantic validates and normalises every request on the server; the
  frontend validation is only a convenience.
- **XSS:** user-provided values are HTML-escaped before being inserted into the DOM.
- **CORS:** enabled for local development; restrict it before deploying publicly.

This is a college project, not a hardened production system. For real deployment you would
add HTTPS, rate limiting, refresh tokens, CSRF strategy, audit logging and a production
database.

---

## 12. Testing

### Automated API tests (36 checks)

The project includes a self-contained suite that uses a temporary SQLite database, so your
real data is never modified:

```powershell
cd D:\projects\StudentPerformancePrediction\backend
python test_api.py
```

It verifies authentication, role restrictions, student CRUD, duplicate handling, validation,
real model predictions, history, CSV export, student scoping and static file serving.

### Manual browser checklist

1. Open <http://127.0.0.1:8000> and confirm it redirects to the login page.
2. Sign in as admin with `admin` / `admin123`.
3. Confirm the four stat cards and all charts are populated.
4. Add a student, search for them, edit them, then delete them.
5. Generate a prediction and confirm the marks, grade, category, range and suggestions.
6. Download the CSV and open it in Excel.
7. Sign out, sign in as `student` / `student123`, and confirm the student-management page
   is inaccessible.
8. Resize the browser to phone width and check the sidebar drawer and card layout.
9. Open <http://127.0.0.1:8000/docs> to try endpoints interactively.

### Swagger UI

FastAPI generates interactive documentation at `/docs`. Use the **Authorize** button with
HTTP Basic (`admin` / `admin123`) or paste a bearer token to test protected routes.

---

## 13. Configuration

Optional environment variables (set them before starting the server):

| Variable | Default | Purpose |
|---|---|---|
| `SPP_SECRET_KEY` | generated file | Override the token-signing secret |
| `SPP_DB_PATH` | `backend/student_prediction.db` | Use a different SQLite file |

Run on a different port if 8000 is busy:

```powershell
cd backend
python -m uvicorn main:app --reload --port 8001
```

Then open <http://127.0.0.1:8001>. The frontend calls the API on the same origin, so no
frontend changes are needed.

Token lifetime is set by `TOKEN_TTL_SECONDS` in `backend/security.py`.

---

## 14. Troubleshooting

**`python` is not recognized**
Install Python from python.org and enable "Add python.exe to PATH". Alternatively use the
Windows launcher: `py -3 -m venv .venv`.

**`Activate.ps1 cannot be loaded because running scripts is disabled`**
Run this once in the same terminal, then activate again:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

**`ModuleNotFoundError: No module named 'main'`**
Start Uvicorn from inside the `backend` folder (`cd backend`) so Python can import
`main.py`, `database.py`, `model.py` and `security.py`.

**Port 8000 is already in use**

```powershell
netstat -ano | findstr :8000
taskkill /PID <PID_FROM_THE_OUTPUT> /F
```

Or start on another port with `--port 8001`.

**"Model not ready" or a 503 error**
Run `python backend\train_model.py`, then restart the server.

**"Incorrect username or password"**
Use the demo credentials above, or reset the database (see section 15). Make sure you
selected the role tab that matches the account.

**The dashboard is empty**
The database may have been deleted or all predictions removed. The dashboard fills up as
predictions are generated. Deleting the DB and restarting recreates the demo data.

**Charts do not appear**
Chart.js is bundled locally, so no internet is required. Check the browser console and make
sure `frontend/js/vendor/chart.umd.min.js` exists.

**Database is locked**
Close any other Python processes or DB browser tools using the same SQLite file, then retry.

**Sample data looks outdated after regenerating the CSV**
Existing rows stay in SQLite. Delete `backend/student_prediction.db` and restart the server
to reseed from the new CSV.

---

## 15. Retraining and resetting data

Retrain on the existing dataset:

```powershell
cd D:\projects\StudentPerformancePrediction
.\.venv\Scripts\Activate.ps1
python backend\train_model.py
```

Generate a fresh synthetic dataset with a different seed, then retrain:

```powershell
python backend\train_model.py --rows 800 --seed 7 --regenerate
```

Reset the application database (removes all students and predictions, then reseeds demo
data on the next start):

```powershell
Remove-Item backend\student_prediction.db -Force
```

Start the server again; tables and demo data are recreated automatically.

If you change the password hashing or token logic, also delete `backend/.secret_key` so a
new signing secret is generated.

---

## 16. Limitations and disclaimer

- The dataset is **synthetic**. It is designed to behave realistically, but it is not real
  institutional data.
- The model predicts marks from five numeric inputs. Real academic outcomes also depend on
  health, teaching quality, exam difficulty and personal circumstances.
- Predictions are **estimates**, not official results, and must not be used to make
  disciplinary or admission decisions.
- The sample size (600 rows) is small by machine learning standards; more real data would
  improve generalisation.
- SQLite is ideal for a single-user local demo, not for concurrent campus-wide usage.
- The demo accounts use simple passwords for convenience and must be changed before any
  public deployment.

---

## 17. How to explain this project in a viva

**Problem statement**
Students often discover too late that their attendance, internals or study habits are
leading to a poor final result. This project estimates final marks early and explains which
input to improve.

**Why machine learning?**
The relationship between attendance, internals, assignments, study hours and final marks is
noisy and multi-factor. A regression model learns that relationship from data instead of
using a fixed formula written by hand.

**What data was used?**
600 synthetic records with five numeric features and one target. The data generator embeds
correlations, penalties and noise so the problem is realistic.

**Which model and why?**
Four regressors were compared on a held-out test set. Linear Regression achieved the best
test R² (0.924) with MAE 3.36 and RMSE 4.19, so it was selected. The pipeline can be
retrained when real data is available.

**How is overfitting handled?**
An 80/20 train-test split, 5-fold cross-validation and a comparison across models. The
reported metrics come from data the model did not train on.

**How does the frontend get predictions?**
The browser sends the five inputs to `POST /api/predict`. FastAPI loads the trained
Scikit-learn model, predicts, derives grade/category/suggestions, stores the result in
SQLite and returns JSON. The browser only renders that response.

**How is security handled?**
PBKDF2 password hashing with salts, signed expiring tokens, role-based dependencies,
server-side ownership checks for student data, parameterised SQL and input validation.

**What are the future improvements?**
Train on real institutional data, add more features (backlogs, subject-wise marks,
socio-economic factors), compare XGBoost, add per-prediction explanations (SHAP), and
deploy with HTTPS and a production database.

---

Built as a Final Year College Project · Department of Computer Science · 2026–27
