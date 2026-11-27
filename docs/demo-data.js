/* ==========================================================================
   demo-data.js - frontend-only DEMO MODE data layer
   ==========================================================================

   This file makes the whole website work on GitHub Pages with no Python
   backend and no external service.

   IMPORTANT - WHAT THIS IS
   ------------------------
   The "prediction" below is a TRANSPARENT DEMO CALCULATION, not machine
   learning. It multiplies the five inputs by fixed weights and adds a fixed
   offset. The weights were copied from the sample linear-regression model in
   backend/models/ so the demo numbers look realistic, but no model is loaded,
   trained or queried at runtime.

   All student records and prediction history live in the browser's
   localStorage under the key below. Clearing site data resets the demo.

   The public object window.SPP_DEMO.request(path, options) mimics the JSON
   API of the original FastAPI backend, so the existing pages (dashboard.js,
   students.js, prediction.js, login.js) work without being rewritten.
   ========================================================================== */

(function () {
  "use strict";

  const STORE_KEY = "spp_demo_store_v1";
  const TOKEN_KEY = "spp_token";
  const USER_KEY = "spp_user";

  /* ------------------------------------------------------------------------
     Demo accounts (frontend only - these are NOT secure credentials)
     ------------------------------------------------------------------------ */
  const DEMO_USERS = {
    admin: {
      id: 1,
      username: "admin",
      password: "admin123",
      role: "admin",
      full_name: "Dr. Meera Nair",
      student_id: null,
    },
    student: {
      id: 2,
      username: "student",
      password: "student123",
      role: "student",
      full_name: "Rahul Agarwal",
      student_id: 1,
    },
  };

  const DEPARTMENTS = ["CSE", "IT", "ECE", "EEE", "Mechanical", "Civil", "AI & DS"];
  const SECTIONS = ["A", "B", "C", "D"];
  const YEARS = [1, 2, 3, 4];

  /* ------------------------------------------------------------------------
     Transparent demo calculation
     ------------------------------------------------------------------------
     marks = intercept
           + 0.3305 * previous_marks
           + 0.3109 * internal_marks
           + 0.1835 * attendance
           + 0.1550 * assignment_score
           + 1.8531 * study_hours
     then clamped to 0-100. The estimate range is +/- 8.2 marks and the
     "confidence" is an illustrative demo value, not a probability.
     ------------------------------------------------------------------------ */
  const DEMO_MODEL = {
    algorithm: "Demo weighted formula",
    version: "demo-1.0.0",
    trained_at: "2026-11-27T08:37:24+00:00",
    dataset_rows: 600,
    weights: {
      previous_marks: 0.3305344791376761,
      internal_marks: 0.31087057614200303,
      attendance: 0.18349707609385463,
      assignment_score: 0.1550416630819477,
      study_hours: 1.8530626284503302,
    },
    intercept: -7.982879047513741,
    range_margin: 8.2,
    metrics: { mae: 3.36, rmse: 4.19, r2: 0.92, cv_r2: 0.92 },
    note:
      "Demo mode: marks are calculated in your browser from fixed weights. " +
      "This is not a machine-learning model and the result is not an official examination mark.",
  };

  const GRADE_SCALE = [
    [90, "A+", "Outstanding"],
    [80, "A", "Excellent"],
    [70, "B", "Very good"],
    [60, "C", "Good"],
    [50, "D", "Average"],
    [40, "E", "Below average"],
    [0, "F", "Needs serious improvement"],
  ];

  const CATEGORY_RULES = [
    [85, "Excellent"],
    [70, "Good"],
    [55, "Average"],
    [0, "Needs Improvement"],
  ];

  /* ------------------------------------------------------------------------
     Seed data (a small slice of the synthetic dataset in backend/data/)
     ------------------------------------------------------------------------ */
  const SEED_STUDENTS = [
    ["Rahul Agarwal", "REG20230001", "CSE", 4, "B", 74.4, 51.5, 68.4, 61.3, 4.4],
    ["Shreya Verma", "REG20240002", "Civil", 2, "B", 83.6, 79.3, 88.0, 71.1, 4.3],
    ["Ira Verma", "REG20250003", "CSE", 3, "C", 58.2, 57.6, 65.0, 65.0, 4.4],
    ["Priya Chopra", "REG20230004", "CSE", 3, "C", 82.5, 96.2, 94.9, 100.0, 5.1],
    ["Nikhil Iyer", "REG20240005", "CSE", 4, "A", 73.8, 74.6, 84.7, 79.4, 3.3],
    ["Atharv Patel", "REG20250006", "EEE", 3, "B", 62.9, 64.1, 79.9, 67.1, 1.9],
    ["Saanvi Kulkarni", "REG20230007", "CSE", 2, "B", 45.4, 47.5, 49.5, 60.3, 1.5],
    ["Rohan Agarwal", "REG20240008", "EEE", 2, "B", 49.9, 47.7, 48.8, 63.5, 0.7],
    ["Manav Malhotra", "REG20250009", "CSE", 2, "C", 64.5, 59.7, 72.8, 79.0, 3.3],
    ["Saanvi Kaur", "REG20230010", "AI & DS", 2, "C", 69.9, 58.8, 79.3, 63.6, 3.5],
    ["Myra Saxena", "REG20240011", "ECE", 3, "A", 63.7, 52.1, 76.6, 64.4, 2.4],
    ["Aadhya Desai", "REG20250012", "EEE", 1, "B", 54.6, 70.1, 78.9, 69.6, 3.0],
    ["Ishaan Rao", "REG20230013", "CSE", 2, "C", 60.9, 57.3, 61.0, 63.0, 2.3],
    ["Aditya Patel", "REG20240014", "ECE", 3, "B", 54.9, 46.2, 57.7, 57.0, 3.5],
    ["Diya Sharma", "REG20250015", "Civil", 1, "C", 69.8, 62.1, 70.0, 70.4, 1.2],
    ["Aadhya Patel", "REG20230016", "AI & DS", 4, "A", 55.6, 60.7, 62.8, 84.3, 1.1],
    ["Nikhil Singh", "REG20240017", "ECE", 4, "A", 42.1, 57.6, 55.3, 52.2, 4.5],
    ["Neha Saxena", "REG20250018", "Civil", 1, "B", 42.5, 45.3, 67.3, 65.0, 1.9],
    ["Aarav Bhat", "REG20230019", "IT", 1, "A", 88.9, 84.2, 89.2, 96.9, 4.2],
    ["Aadhya Kaur", "REG20240020", "ECE", 2, "A", 97.6, 77.1, 91.4, 79.2, 4.7],
    ["Yash Rao", "REG20250021", "CSE", 4, "C", 72.2, 52.5, 85.9, 72.9, 3.7],
    ["Aadhya Bhat", "REG20230022", "IT", 4, "C", 69.5, 72.3, 73.7, 88.2, 4.3],
    ["Krishna Rao", "REG20240023", "AI & DS", 3, "C", 49.3, 61.7, 71.0, 69.8, 3.1],
    ["Saanvi Kapoor", "REG20250024", "EEE", 4, "C", 53.8, 38.6, 50.3, 49.5, 1.9],
    ["Ananya Nair", "REG20230025", "Mechanical", 4, "C", 89.9, 78.1, 94.8, 78.9, 4.7],
  ];

  /* ------------------------------------------------------------------------
     Small helpers
     ------------------------------------------------------------------------ */
  function round(value, digits) {
    const factor = Math.pow(10, digits === undefined ? 1 : digits);
    return Math.round(Number(value) * factor) / factor;
  }

  function clamp(value, low, high) {
    return Math.min(high, Math.max(low, value));
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function daysAgoIso(days, hours) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - (days || 0));
    date.setUTCHours(date.getUTCHours() - (hours || 0));
    return date.toISOString();
  }

  function httpError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
  }

  function average(values) {
    if (!values.length) return null;
    return round(values.reduce((sum, value) => sum + value, 0) / values.length, 1);
  }

  function escapeCsv(value) {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function gradeFor(marks) {
    for (let index = 0; index < GRADE_SCALE.length; index += 1) {
      if (marks >= GRADE_SCALE[index][0]) {
        return { grade: GRADE_SCALE[index][1], description: GRADE_SCALE[index][2] };
      }
    }
    return { grade: "F", description: "Needs serious improvement" };
  }

  function categoryFor(marks) {
    for (let index = 0; index < CATEGORY_RULES.length; index += 1) {
      if (marks >= CATEGORY_RULES[index][0]) return CATEGORY_RULES[index][1];
    }
    return "Needs Improvement";
  }

  /* ------------------------------------------------------------------------
     Transparent demo prediction
     ------------------------------------------------------------------------ */
  function buildSuggestions(features, predicted) {
    const tips = [];
    const add = (type, title, text) => {
      if (!tips.some((item) => item.title === title)) tips.push({ type, title, text });
    };

    const attendance = features.attendance;
    if (attendance < 70) {
      add(
        "warning",
        "Improve attendance",
        "Attendance is " + attendance.toFixed(0) + "%, below the 75% requirement. " +
          "Attend every class and clear doubts with faculty - attendance is the " +
          "strongest early warning signal in the sample data."
      );
    } else if (attendance < 85) {
      add(
        "tip",
        "Push attendance above 85%",
        "At " + attendance.toFixed(0) + "% attendance you are safe, but students above 85% " +
          "consistently score higher. Aim for at least two extra classes each week."
      );
    } else {
      add(
        "success",
        "Excellent attendance",
        "Attendance of " + attendance.toFixed(0) + "% is a real strength. Keep the same routine."
      );
    }

    const internal = features.internal_marks;
    if (internal < 55) {
      add(
        "warning",
        "Strengthen internal assessments",
        "Internal marks of " + internal.toFixed(0) + "/100 pull the estimate down. Revisit " +
          "class notes weekly and attempt previous internal question papers."
      );
    } else if (internal < 70) {
      add(
        "tip",
        "Lift internal marks",
        "Internal marks of " + internal.toFixed(0) + "/100 are average. Target 75+ by submitting " +
          "every assignment and revising before each internal test."
      );
    }

    const previous = features.previous_marks;
    if (previous < 55) {
      add(
        "warning",
        "Rebuild core concepts",
        "Previous exam marks of " + previous.toFixed(0) + "/100 suggest gaps in fundamentals. " +
          "Create a topic-wise revision plan and practise two past papers per week."
      );
    } else if (previous < 70) {
      add(
        "tip",
        "Revise past exam topics",
        "The previous score was " + previous.toFixed(0) + "/100. Revisit the chapters where marks " +
          "were lost and solve similar problems until they feel easy."
      );
    }

    const assignment = features.assignment_score;
    if (assignment < 60) {
      add(
        "warning",
        "Submit assignments on time",
        "An assignment score of " + assignment.toFixed(0) + "/100 costs easy marks. Complete " +
          "assignments at least two days before the deadline and review feedback."
      );
    } else if (assignment < 80) {
      add(
        "tip",
        "Polish assignment quality",
        "Assignment score is " + assignment.toFixed(0) + "/100. Add references, diagrams and " +
          "clean formatting to move into the top band."
      );
    }

    const studyHours = features.study_hours;
    if (studyHours < 2) {
      add(
        "warning",
        "Build a daily study habit",
        "Only " + studyHours.toFixed(1) + " study hours per day limits progress. Start with " +
          "two focused 45-minute sessions using the Pomodoro technique."
      );
    } else if (studyHours < 4) {
      add(
        "tip",
        "Increase focused study time",
        studyHours.toFixed(1) + " hours a day is a good start. Add one more focused hour, " +
          "preferably on the weakest subject, without distractions."
      );
    } else {
      add(
        "success",
        "Strong study routine",
        studyHours.toFixed(1) + " focused hours a day is excellent. Keep quality high and " +
          "avoid late-night cramming before exams."
      );
    }

    if (predicted >= 85) {
      add(
        "success",
        "Distinction trajectory",
        "The demo calculation places this student in the top band. Maintain consistency and " +
          "attempt advanced problems to secure an A+ grade."
      );
    } else if (predicted >= 70) {
      add(
        "success",
        "On track for a strong result",
        "This is a good position. Fix the weakest input above and the estimate can move into " +
          "the distinction band."
      );
    } else if (predicted < 55) {
      add(
        "warning",
        "At-risk estimate",
        "The demo calculation predicts a below-average result. Speak to a mentor, attend " +
          "remedial classes and follow the suggestions above for the next 4-6 weeks."
      );
    }

    return tips.slice(0, 5);
  }

  function predictDemo(features) {
    const weights = DEMO_MODEL.weights;
    const raw =
      DEMO_MODEL.intercept +
      weights.previous_marks * Number(features.previous_marks) +
      weights.internal_marks * Number(features.internal_marks) +
      weights.attendance * Number(features.attendance) +
      weights.assignment_score * Number(features.assignment_score) +
      weights.study_hours * Number(features.study_hours);

    const predicted = round(clamp(raw, 0, 100), 1);
    const margin = DEMO_MODEL.range_margin;
    const grade = gradeFor(predicted);

    // Illustrative demo confidence: high when the inputs agree with each other.
    const spread =
      Math.abs(features.previous_marks - features.internal_marks) * 0.18 +
      Math.max(0, 75 - features.attendance) * 0.22 +
      Math.abs(features.assignment_score - features.internal_marks) * 0.1;
    const confidence = round(clamp(92 - spread, 60, 95), 1);

    return {
      predicted_marks: predicted,
      estimate_low: round(clamp(predicted - margin, 0, 100), 1),
      estimate_high: round(clamp(predicted + margin, 0, 100), 1),
      grade: grade.grade,
      grade_description: grade.description,
      category: categoryFor(predicted),
      confidence: confidence,
      suggestions: buildSuggestions(features, predicted),
      model_version: DEMO_MODEL.version,
      algorithm: DEMO_MODEL.algorithm,
      metrics: DEMO_MODEL.metrics,
    };
  }

  /* ------------------------------------------------------------------------
     localStorage store
     ------------------------------------------------------------------------ */
  function buildSeedStore() {
    const store = {
      version: 1,
      students: [],
      predictions: [],
      nextStudentId: 1,
      nextPredictionId: 1,
    };

    SEED_STUDENTS.forEach((row, index) => {
      const id = store.nextStudentId;
      store.nextStudentId += 1;
      const email = row[0].toLowerCase().replace(/\s+/g, ".") + "@college.edu";
      store.students.push({
        id: id,
        name: row[0],
        register_number: row[1],
        department: row[2],
        year: row[3],
        section: row[4],
        email: index % 4 === 0 ? email : null,
        created_at: daysAgoIso(30 - index, 0),
        updated_at: daysAgoIso(30 - index, 0),
      });

      const features = {
        previous_marks: row[5],
        internal_marks: row[6],
        attendance: row[7],
        assignment_score: row[8],
        study_hours: row[9],
      };
      const result = predictDemo(features);
      const predictionId = store.nextPredictionId;
      store.nextPredictionId += 1;
      store.predictions.push(
        Object.assign(
          {
            id: predictionId,
            student_id: id,
            previous_marks: features.previous_marks,
            internal_marks: features.internal_marks,
            attendance: features.attendance,
            assignment_score: features.assignment_score,
            study_hours: features.study_hours,
            created_at: daysAgoIso(index % 6, index % 5),
          },
          result
        )
      );
    });

    return store;
  }

  function loadStore() {
    let store = null;
    try {
      const raw = window.localStorage.getItem(STORE_KEY);
      if (raw) store = JSON.parse(raw);
    } catch (error) {
      store = null;
    }

    if (!store || !Array.isArray(store.students) || !Array.isArray(store.predictions)) {
      store = buildSeedStore();
      saveStore(store);
    }
    if (!store.nextStudentId) {
      store.nextStudentId = store.students.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    }
    if (!store.nextPredictionId) {
      store.nextPredictionId =
        store.predictions.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    }
    return store;
  }

  function saveStore(store) {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch (error) {
      /* storage may be disabled - the demo still works for this page view */
    }
  }

  function resetStore() {
    try {
      window.localStorage.removeItem(STORE_KEY);
    } catch (error) {
      /* ignore */
    }
    return loadStore();
  }

  /* ------------------------------------------------------------------------
     Auth helpers
     ------------------------------------------------------------------------ */
  function currentToken() {
    try {
      return (
        window.localStorage.getItem(TOKEN_KEY) ||
        window.sessionStorage.getItem(TOKEN_KEY) ||
        null
      );
    } catch (error) {
      return null;
    }
  }

  function requireAuth() {
    if (!currentToken()) {
      throw httpError(401, "Your session is missing or has expired. Please sign in again.");
    }
  }

  function publicUser(user) {
    return {
      id: user.id,
      username: user.username,
      role: user.role,
      full_name: user.full_name,
      student_id: user.student_id,
    };
  }

  /* ------------------------------------------------------------------------
     Student / prediction views
     ------------------------------------------------------------------------ */
  function latestPredictions(store, studentId) {
    const latestByStudent = new Map();
    store.predictions.forEach((prediction) => {
      const current = latestByStudent.get(prediction.student_id);
      if (!current || prediction.id > current.id) latestByStudent.set(prediction.student_id, prediction);
    });

    let rows = Array.from(latestByStudent.values());
    if (studentId) rows = rows.filter((prediction) => prediction.student_id === studentId);
    rows.sort((a, b) => {
      const left = String(a.created_at) + "|" + a.id;
      const right = String(b.created_at) + "|" + b.id;
      return left < right ? 1 : left > right ? -1 : 0;
    });
    return rows;
  }

  function enrichStudent(store, student) {
    const predictions = store.predictions.filter((item) => item.student_id === student.id);
    const latest = predictions.reduce(
      (current, item) => (!current || item.id > current.id ? item : current),
      null
    );
    return Object.assign({}, student, {
      prediction_count: predictions.length,
      latest_predicted_marks: latest ? latest.predicted_marks : null,
      latest_grade: latest ? latest.grade : null,
      latest_prediction_at: latest ? latest.created_at : null,
    });
  }

  function serializePrediction(prediction) {
    const copy = Object.assign({}, prediction);
    copy.suggestions = Array.isArray(copy.suggestions) ? copy.suggestions : [];
    return copy;
  }

  function predictionWithStudent(store, prediction) {
    const student = store.students.find((item) => item.id === prediction.student_id);
    const serialized = serializePrediction(prediction);
    if (student) {
      serialized.student_name = student.name;
      serialized.register_number = student.register_number;
      serialized.department = student.department;
      serialized.year = student.year;
      serialized.section = student.section;
    } else {
      serialized.student_name = "Deleted student";
      serialized.register_number = "—";
      serialized.department = "—";
      serialized.year = "—";
      serialized.section = "—";
    }
    return serialized;
  }

  function listStudents(store, params) {
    const search = String(params.get("search") || "").trim().toLowerCase();
    const department = String(params.get("department") || "").trim();
    const year = Number(params.get("year") || 0);
    const section = String(params.get("section") || "").trim().toUpperCase();
    const perPage = clamp(Number(params.get("per_page") || 10), 1, 100);
    let page = Math.max(1, Number(params.get("page") || 1));

    let rows = store.students.slice();
    if (search) {
      rows = rows.filter((student) => {
        return (
          student.name.toLowerCase().includes(search) ||
          student.register_number.toLowerCase().includes(search) ||
          String(student.email || "").toLowerCase().includes(search)
        );
      });
    }
    if (department) rows = rows.filter((student) => student.department === department);
    if (year) rows = rows.filter((student) => student.year === year);
    if (section) rows = rows.filter((student) => student.section === section);

    rows.sort((a, b) => b.id - a.id);
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / perPage));
    page = Math.min(page, pages);
    const start = (page - 1) * perPage;
    const items = rows.slice(start, start + perPage).map((student) => enrichStudent(store, student));

    return { items: items, total: total, page: page, per_page: perPage, pages: pages };
  }

  function listPredictions(store, params, scopeStudentId) {
    const search = String(params.get("search") || "").trim().toLowerCase();
    const studentId = scopeStudentId || Number(params.get("student_id") || 0);
    const perPage = clamp(Number(params.get("per_page") || 10), 1, 100);
    let page = Math.max(1, Number(params.get("page") || 1));

    let rows = store.predictions.slice();
    if (studentId) rows = rows.filter((item) => item.student_id === studentId);
    if (search) {
      rows = rows.filter((item) => {
        const student = store.students.find((entry) => entry.id === item.student_id);
        if (!student) return false;
        return (
          student.name.toLowerCase().includes(search) ||
          student.register_number.toLowerCase().includes(search)
        );
      });
    }

    rows.sort((a, b) => b.id - a.id);
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / perPage));
    page = Math.min(page, pages);
    const start = (page - 1) * perPage;
    const items = rows
      .slice(start, start + perPage)
      .map((prediction) => predictionWithStudent(store, prediction));

    return { items: items, total: total, page: page, per_page: perPage, pages: pages };
  }

  function scopedStudentId() {
    try {
      const raw = window.localStorage.getItem(USER_KEY) || window.sessionStorage.getItem(USER_KEY);
      if (!raw) return null;
      const user = JSON.parse(raw);
      return user && user.role === "student" && user.student_id ? Number(user.student_id) : null;
    } catch (error) {
      return null;
    }
  }

  /* ------------------------------------------------------------------------
     Dashboard aggregates
     ------------------------------------------------------------------------ */
  function buildDashboard(store) {
    const scope = scopedStudentId();
    const latest = latestPredictions(store, scope);
    const marks = latest.map((row) => Number(row.predicted_marks));
    const attendance = latest.map((row) => Number(row.attendance));
    const studyHours = latest.map((row) => Number(row.study_hours));
    const atRisk = marks.filter((value) => value < 55).length;
    const passed = marks.filter((value) => value >= 40).length;

    const categoryOrder = ["Excellent", "Good", "Average", "Needs Improvement"];
    const categoryMap = {};
    latest.forEach((row) => {
      categoryMap[row.category] = (categoryMap[row.category] || 0) + 1;
    });
    const categories = categoryOrder.map((name) => ({
      category: name,
      total: categoryMap[name] || 0,
    }));

    const gradeOrder = ["A+", "A", "B", "C", "D", "E", "F"];
    const grades = gradeOrder.map((name) => ({
      grade: name,
      total: latest.filter((row) => row.grade === name).length,
    }));

    const today = new Date();
    const trend = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = new Date(today);
      day.setUTCDate(day.getUTCDate() - offset);
      const key = day.toISOString().slice(0, 10);
      const dayRows = store.predictions.filter(
        (row) => String(row.created_at).slice(0, 10) === key && (!scope || row.student_id === scope)
      );
      trend.push({
        day: key,
        avg_marks: average(dayRows.map((row) => Number(row.predicted_marks))),
        total: dayRows.length,
      });
    }

    let departments = [];
    if (!scope) {
      departments = DEPARTMENTS.map((name) => {
        const departmentStudents = store.students.filter((student) => student.department === name);
        const departmentLatest = latest.filter((row) => {
          const student = store.students.find((entry) => entry.id === row.student_id);
          return student && student.department === name;
        });
        return {
          department: name,
          students: departmentStudents.length,
          predicted_students: departmentLatest.length,
          avg_marks: average(departmentLatest.map((row) => Number(row.predicted_marks))),
          avg_attendance: average(departmentLatest.map((row) => Number(row.attendance))),
        };
      })
        .filter((row) => row.students > 0)
        .sort((a, b) => {
          if (a.avg_marks === null && b.avg_marks !== null) return 1;
          if (b.avg_marks === null && a.avg_marks !== null) return -1;
          return (b.avg_marks || 0) - (a.avg_marks || 0);
        });
    }

    const recent = latest
      .slice()
      .sort((a, b) => {
        const left = String(a.created_at) + "|" + a.id;
        const right = String(b.created_at) + "|" + b.id;
        return left < right ? 1 : left > right ? -1 : 0;
      })
      .slice(0, 6)
      .map((prediction) => predictionWithStudent(store, prediction));

    const ordered = latest.slice().sort((a, b) => b.predicted_marks - a.predicted_marks);
    const topPerformers = scope
      ? []
      : ordered.slice(0, 5).map((row) => {
          const student = store.students.find((entry) => entry.id === row.student_id) || {};
          return {
            student_id: row.student_id,
            name: student.name || "Deleted student",
            register_number: student.register_number || "—",
            department: student.department || "—",
            predicted_marks: row.predicted_marks,
            grade: row.grade,
            category: row.category,
          };
        });

    const totalPredictions = scope
      ? store.predictions.filter((row) => row.student_id === scope).length
      : store.predictions.length;

    return {
      scope: scope ? "student" : "admin",
      generated_at: nowIso(),
      stats: {
        total_students: store.students.length,
        total_predictions: totalPredictions,
        predicted_students: latest.length,
        average_marks: average(marks),
        average_attendance: average(attendance),
        average_study_hours: average(studyHours),
        pass_rate: marks.length ? round((passed / marks.length) * 100, 1) : null,
        at_risk: atRisk,
        highest_marks: marks.length ? Math.max.apply(null, marks) : null,
        latest_marks: marks.length ? marks[0] : null,
        latest_study_hours: studyHours.length ? studyHours[0] : null,
      },
      departments: departments,
      categories: categories,
      grades: grades,
      trend: trend,
      scatter: latest.slice(0, 80).map((row) => {
        const student = store.students.find((entry) => entry.id === row.student_id) || {};
        return {
          name: student.name || "Deleted student",
          register_number: student.register_number || "—",
          attendance: row.attendance,
          predicted_marks: row.predicted_marks,
          grade: row.grade,
        };
      }),
      recent: recent,
      top_performers: topPerformers,
      model: modelInfo(),
    };
  }

  function modelInfo() {
    return {
      ready: true,
      demo: true,
      algorithm: DEMO_MODEL.algorithm,
      version: DEMO_MODEL.version,
      trained_at: DEMO_MODEL.trained_at,
      dataset_rows: DEMO_MODEL.dataset_rows,
      metrics: DEMO_MODEL.metrics,
      features: [
        "previous_marks",
        "internal_marks",
        "attendance",
        "assignment_score",
        "study_hours",
      ],
      feature_labels: {
        previous_marks: "Previous exam marks",
        internal_marks: "Internal assessment marks",
        attendance: "Attendance percentage",
        assignment_score: "Assignment score",
        study_hours: "Daily study hours",
      },
      feature_ranges: {
        previous_marks: { min: 20, max: 100, mean: 60.92 },
        internal_marks: { min: 25, max: 100, mean: 63.1 },
        attendance: { min: 45, max: 100, mean: 70.96 },
        assignment_score: { min: 30, max: 100, mean: 69.59 },
        study_hours: { min: 0.5, max: 10, mean: 3.18 },
      },
      grade_scale: GRADE_SCALE.map((row) => ({ grade: row[1], min: row[0] })),
      note: DEMO_MODEL.note,
    };
  }

  /* ------------------------------------------------------------------------
     Student payload validation (mirrors the backend rules)
     ------------------------------------------------------------------------ */
  function validateStudent(payload) {
    const name = String(payload.name || "").trim();
    const register = String(payload.register_number || "").trim().toUpperCase();
    const department = String(payload.department || "").trim();
    const year = Number(payload.year);
    const section = String(payload.section || "").trim().toUpperCase();
    const email = String(payload.email || "").trim().toLowerCase();

    if (name.length < 2) throw httpError(422, "name: Please enter the student's full name.");
    if (name.length > 80) throw httpError(422, "name: Name cannot be longer than 80 characters.");
    if (!/^[A-Za-z0-9\-/]{3,30}$/.test(register)) {
      throw httpError(422, "register_number: Use 3-30 letters, numbers, hyphens or slashes.");
    }
    if (DEPARTMENTS.indexOf(department) === -1) {
      throw httpError(422, "department: Please select a valid department.");
    }
    if (YEARS.indexOf(year) === -1) throw httpError(422, "year: Please select a valid year.");
    if (SECTIONS.indexOf(section) === -1) throw httpError(422, "section: Please select a valid section.");
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      throw httpError(422, "email: Please enter a valid email address.");
    }

    return {
      name: name,
      register_number: register,
      department: department,
      year: year,
      section: section,
      email: email || null,
    };
  }

  /* ------------------------------------------------------------------------
     CSV export
     ------------------------------------------------------------------------ */
  function buildCsv(store) {
    const scope = scopedStudentId();
    let rows = store.predictions.slice();
    if (scope) rows = rows.filter((row) => row.student_id === scope);
    rows.sort((a, b) => b.id - a.id);

    const header = [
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
    ];

    const lines = [header.map(escapeCsv).join(",")];
    rows.forEach((prediction) => {
      const student = store.students.find((entry) => entry.id === prediction.student_id) || {};
      lines.push(
        [
          student.register_number || "",
          student.name || "",
          student.department || "",
          student.year || "",
          student.section || "",
          prediction.previous_marks,
          prediction.internal_marks,
          prediction.attendance,
          prediction.assignment_score,
          prediction.study_hours,
          prediction.predicted_marks,
          prediction.grade,
          prediction.category,
          prediction.estimate_low,
          prediction.estimate_high,
          prediction.confidence,
          prediction.model_version,
          prediction.algorithm,
          prediction.created_at,
        ]
          .map(escapeCsv)
          .join(",")
      );
    });

    if (!rows.length) lines.push("No prediction records found.");
    return lines.join("\n");
  }

  function downloadCsv() {
    const store = loadStore();
    const csv = buildCsv(store);
    const filename =
      "prediction_report_" +
      new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "") +
      ".csv";
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return filename;
  }

  /* ------------------------------------------------------------------------
     API router - mimics the FastAPI endpoints used by the pages
     ------------------------------------------------------------------------ */
  async function request(path, options) {
    const settings = options || {};
    const method = String(settings.method || "GET").toUpperCase();
    const body = settings.body || {};
    const raw = String(path || "");
    const split = raw.split("?");
    const pathname = split[0];
    const params = new URLSearchParams(split[1] || "");
    const store = loadStore();

    /* Public routes ------------------------------------------------------ */
    if (pathname === "/api/health") {
      return { status: "ok", demo: true, model_ready: true, time: nowIso() };
    }
    if (pathname === "/api/model/info") {
      return modelInfo();
    }
    if (pathname === "/api/auth/login" && method === "POST") {
      const username = String(body.username || "").trim().toLowerCase();
      const password = String(body.password || "");
      const user = DEMO_USERS[username];
      if (!user || user.password !== password) {
        throw httpError(401, "Incorrect username or password.");
      }
      if (body.role && body.role !== user.role) {
        const label = user.role === "admin" ? "Administrator" : "Student";
        throw httpError(
          403,
          "This account is registered as " + label + ". Select the " + label + " tab and try again."
        );
      }
      return {
        access_token: "demo-token-" + user.role,
        token_type: "bearer",
        expires_in: 86400,
        user: publicUser(user),
      };
    }
    if (pathname === "/api/auth/logout") {
      return { message: "Signed out successfully." };
    }

    /* Everything below needs a demo session ------------------------------ */
    requireAuth();

    if (pathname === "/api/auth/me") {
      const rawUser =
        window.localStorage.getItem(USER_KEY) || window.sessionStorage.getItem(USER_KEY);
      return { user: rawUser ? JSON.parse(rawUser) : null };
    }
    if (pathname === "/api/meta") {
      return {
        departments: DEPARTMENTS.slice(),
        sections: SECTIONS.slice(),
        years: YEARS.slice(),
        model: modelInfo(),
        demo: true,
      };
    }
    if (pathname === "/api/dashboard/stats") {
      return buildDashboard(store);
    }
    if (pathname === "/api/students/options") {
      const scope = scopedStudentId();
      let items = store.students.slice();
      if (scope) items = items.filter((student) => student.id === scope);
      items.sort((a, b) => a.name.localeCompare(b.name));
      return {
        items: items.map((student) => ({
          id: student.id,
          name: student.name,
          register_number: student.register_number,
          department: student.department,
          year: student.year,
          section: student.section,
        })),
      };
    }
    if (pathname === "/api/students" && method === "GET") {
      return listStudents(store, params);
    }
    if (pathname === "/api/students" && method === "POST") {
      const payload = validateStudent(body);
      if (
        store.students.some(
          (student) => student.register_number.toUpperCase() === payload.register_number
        )
      ) {
        throw httpError(
          409,
          "A student with register number " + payload.register_number + " already exists."
        );
      }
      const student = Object.assign(
        { id: store.nextStudentId, created_at: nowIso(), updated_at: nowIso() },
        payload
      );
      store.nextStudentId += 1;
      store.students.push(student);
      saveStore(store);
      return {
        message: "Student registered successfully.",
        student: enrichStudent(store, student),
      };
    }

    const studentMatch = pathname.match(/^\/api\/students\/(\d+)$/);
    if (studentMatch) {
      const studentId = Number(studentMatch[1]);
      const student = store.students.find((entry) => entry.id === studentId);
      if (!student) throw httpError(404, "Student not found.");

      if (method === "GET") {
        return { student: enrichStudent(store, student) };
      }
      if (method === "PUT") {
        const payload = validateStudent(body);
        const duplicate = store.students.find(
          (entry) =>
            entry.id !== studentId &&
            entry.register_number.toUpperCase() === payload.register_number
        );
        if (duplicate) {
          throw httpError(
            409,
            "Register number " + payload.register_number + " belongs to another student."
          );
        }
        Object.assign(student, payload, { updated_at: nowIso() });
        saveStore(store);
        return {
          message: "Student updated successfully.",
          student: enrichStudent(store, student),
        };
      }
      if (method === "DELETE") {
        store.students = store.students.filter((entry) => entry.id !== studentId);
        store.predictions = store.predictions.filter((entry) => entry.student_id !== studentId);
        saveStore(store);
        return { message: "Student and related predictions deleted." };
      }
    }

    if (pathname === "/api/predict" && method === "POST") {
      const studentId = Number(body.student_id);
      const student = store.students.find((entry) => entry.id === studentId);
      if (!student) throw httpError(404, "Student not found. Please select a valid student.");

      const features = {
        previous_marks: round(clamp(Number(body.previous_marks), 0, 100), 1),
        internal_marks: round(clamp(Number(body.internal_marks), 0, 100), 1),
        attendance: round(clamp(Number(body.attendance), 0, 100), 1),
        assignment_score: round(clamp(Number(body.assignment_score), 0, 100), 1),
        study_hours: round(clamp(Number(body.study_hours), 0, 16), 1),
      };
      const result = predictDemo(features);
      const prediction = Object.assign(
        {
          id: store.nextPredictionId,
          student_id: studentId,
          created_at: nowIso(),
        },
        features,
        result
      );
      store.nextPredictionId += 1;
      store.predictions.push(prediction);
      saveStore(store);

      return {
        message:
          "Demo prediction generated in your browser. This is a demonstration calculation, not machine learning.",
        prediction: predictionWithStudent(store, prediction),
        model: modelInfo(),
      };
    }

    if (pathname === "/api/predictions" && method === "GET") {
      return listPredictions(store, params, scopedStudentId());
    }

    const predictionMatch = pathname.match(/^\/api\/predictions\/(\d+)$/);
    if (predictionMatch) {
      const predictionId = Number(predictionMatch[1]);
      const prediction = store.predictions.find((entry) => entry.id === predictionId);
      if (!prediction) throw httpError(404, "Prediction not found.");

      if (method === "GET") {
        return { prediction: predictionWithStudent(store, prediction) };
      }
      if (method === "DELETE") {
        store.predictions = store.predictions.filter((entry) => entry.id !== predictionId);
        saveStore(store);
        return { message: "Prediction deleted." };
      }
    }

    throw httpError(404, "This demo endpoint does not exist: " + pathname);
  }

  /* ------------------------------------------------------------------------
     Public API
     ------------------------------------------------------------------------ */
  window.SPP_DEMO = {
    demo: true,
    storeKey: STORE_KEY,
    model: DEMO_MODEL,
    modelInfo: modelInfo,
    predict: predictDemo,
    request: request,
    downloadCsv: downloadCsv,
    buildCsv: buildCsv,
    reset: resetStore,
    _loadStore: loadStore,
  };
})();
