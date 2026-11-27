/* ==========================================================================
   prediction.js - ML prediction form, result panel and prediction history
   ========================================================================== */

(function () {
  "use strict";

  const SPP = window.SPP;
  const user = SPP.initLayout("prediction");
  if (!user) return;

  const isAdmin = user.role === "admin";

  const FEATURES = [
    { key: "previous_marks", range: "previousMarksRange", number: "previousMarksValue", min: 0, max: 100, label: "previous exam marks" },
    { key: "internal_marks", range: "internalMarksRange", number: "internalMarksValue", min: 0, max: 100, label: "internal marks" },
    { key: "attendance", range: "attendanceRange", number: "attendanceValue", min: 0, max: 100, label: "attendance percentage" },
    { key: "assignment_score", range: "assignmentRange", number: "assignmentValue", min: 0, max: 100, label: "assignment score" },
    { key: "study_hours", range: "studyHoursRange", number: "studyHoursValue", min: 0, max: 12, label: "daily study hours" },
  ];

  const DEFAULTS = {
    previous_marks: 72,
    internal_marks: 74,
    attendance: 85,
    assignment_score: 78,
    study_hours: 4.5,
  };

  const state = {
    students: [],
    lastPrediction: null,
    page: 1,
    per_page: 8,
    search: "",
    total: 0,
    pages: 1,
    model: null,
    requestToken: 0,
    predictions: new Map(),
  };

  const studentSelect = document.getElementById("studentSelect");
  const studentHint = document.getElementById("studentHint");
  const autofillBtn = document.getElementById("autofillBtn");
  const predictBtn = document.getElementById("predictBtn");
  const resetBtn = document.getElementById("resetBtn");
  const resultEmpty = document.getElementById("resultEmpty");
  const resultContent = document.getElementById("resultContent");
  const scoreRing = document.getElementById("scoreRing");
  const scoreValue = document.getElementById("resultScore");
  const resultStudentName = document.getElementById("resultStudentName");
  const resultStudentMeta = document.getElementById("resultStudentMeta");
  const resultGrade = document.getElementById("resultGrade");
  const resultCategory = document.getElementById("resultCategory");
  const resultRange = document.getElementById("resultRange");
  const resultConfidence = document.getElementById("resultConfidence");
  const resultGradeText = document.getElementById("resultGradeText");
  const confidenceBar = document.getElementById("confidenceBar");
  const suggestionList = document.getElementById("suggestionList");
  const resultModelLine = document.getElementById("resultModelLine");

  const historyBody = document.getElementById("historyBody");
  const historySearch = document.getElementById("historySearch");
  const historySearchWrap = document.getElementById("historySearchWrap");
  const historyCount = document.getElementById("historyCount");
  const historyRange = document.getElementById("historyRange");
  const historyPagination = document.getElementById("historyPagination");
  const downloadCsvBtn = document.getElementById("downloadCsvBtn");

  const detailModal = document.getElementById("detailModal");
  const detailBody = document.getElementById("detailBody");
  const detailModalTitle = document.getElementById("detailModalTitle");
  const detailModalSubtitle = document.getElementById("detailModalSubtitle");

  /* ------------------------------------------------------------------------
     Student role adjustments
     ------------------------------------------------------------------------ */
  if (!isAdmin) {
    document.querySelectorAll("[data-admin-col]").forEach((cell) => cell.remove());
    if (historySearchWrap) historySearchWrap.remove();
  }

  /* ------------------------------------------------------------------------
     Sliders
     ------------------------------------------------------------------------ */
  function syncRange(feature) {
    const range = document.getElementById(feature.range);
    const numberInput = document.getElementById(feature.number);
    if (range) SPP.rangeBackground(range);
    if (range && numberInput) numberInput.value = range.value;
  }

  function setFeatureValue(key, value) {
    const feature = FEATURES.find((item) => item.key === key);
    if (!feature) return;
    const clamped = Math.min(feature.max, Math.max(feature.min, Number(value)));
    const range = document.getElementById(feature.range);
    const numberInput = document.getElementById(feature.number);
    if (range) {
      range.value = String(clamped);
      SPP.rangeBackground(range);
    }
    if (numberInput) numberInput.value = String(clamped);
  }

  FEATURES.forEach((feature) => {
    const range = document.getElementById(feature.range);
    const numberInput = document.getElementById(feature.number);
    if (!range || !numberInput) return;

    SPP.rangeBackground(range);

    range.addEventListener("input", () => {
      numberInput.value = range.value;
      SPP.rangeBackground(range);
    });

    numberInput.addEventListener("input", () => {
      const value = Number(numberInput.value);
      if (numberInput.value === "" || Number.isNaN(value)) return;
      range.value = String(Math.min(feature.max, Math.max(feature.min, value)));
      SPP.rangeBackground(range);
    });

    numberInput.addEventListener("blur", () => {
      let value = Number(numberInput.value);
      if (numberInput.value === "" || Number.isNaN(value)) value = DEFAULTS[feature.key];
      value = Math.min(feature.max, Math.max(feature.min, value));
      numberInput.value = String(value);
      range.value = String(value);
      SPP.rangeBackground(range);
    });
  });

  function collectFeatures() {
    const values = {};
    for (const feature of FEATURES) {
      const numberInput = document.getElementById(feature.number);
      let value = Number(numberInput.value);
      if (numberInput.value === "" || Number.isNaN(value)) {
        SPP.toast("Please enter a valid value for " + feature.label + ".", "warning");
        numberInput.focus();
        return null;
      }
      value = Math.min(feature.max, Math.max(feature.min, value));
      value = Math.round(value * 10) / 10;
      values[feature.key] = value;
      setFeatureValue(feature.key, value);
    }
    return values;
  }

  /* ------------------------------------------------------------------------
     Student select
     ------------------------------------------------------------------------ */
  function populateStudents(items) {
    state.students = items || [];
    if (!state.students.length) {
      studentSelect.innerHTML = '<option value="">No student records available</option>';
      studentSelect.disabled = true;
      studentHint.textContent = "Ask an administrator to register a student first.";
      return;
    }

    studentSelect.innerHTML =
      '<option value="">Select a student</option>' +
      state.students
        .map(
          (student) =>
            '<option value="' +
            student.id +
            '">' +
            SPP.escapeHtml(student.name) +
            " · " +
            SPP.escapeHtml(student.register_number) +
            " · " +
            SPP.escapeHtml(student.department) +
            "</option>"
        )
        .join("");

    if (!isAdmin) {
      studentSelect.value = String(state.students[0].id);
      studentSelect.disabled = true;
      studentHint.textContent =
        "Your account is linked to " +
        state.students[0].name +
        " (" +
        state.students[0].register_number +
        ").";
      onStudentChange();
      return;
    }

    const preselect = new URLSearchParams(window.location.search).get("student");
    if (preselect && state.students.some((student) => String(student.id) === preselect)) {
      studentSelect.value = preselect;
      onStudentChange();
    }
  }

  async function onStudentChange() {
    const id = Number(studentSelect.value);
    state.lastPrediction = null;
    autofillBtn.classList.add("hidden");

    const field = studentSelect.closest(".field");
    if (field) field.classList.remove("invalid");

    if (!id) {
      studentHint.textContent = "Choose the student whose performance you want to estimate.";
      return;
    }

    const student = state.students.find((item) => item.id === id);
    if (!student) return;
    studentHint.textContent = "Checking previous predictions for " + student.name + "…";

    const token = ++state.requestToken;
    try {
      const data = await SPP.api("/api/predictions?student_id=" + id + "&per_page=1");
      if (token !== state.requestToken) return;
      const latest = data.items && data.items[0];
      if (latest) {
        state.lastPrediction = latest;
        autofillBtn.classList.remove("hidden");
        studentHint.textContent =
          "Last estimate: " +
          Number(latest.predicted_marks).toFixed(1) +
          " / 100 (" +
          latest.grade +
          ") on " +
          SPP.formatDate(latest.created_at, false) +
          ". Inputs can be reused below.";
      } else {
        studentHint.textContent = "No previous prediction for " + student.name + " yet. Enter fresh inputs.";
      }
    } catch (error) {
      if (token !== state.requestToken) return;
      studentHint.textContent = "Enter the academic inputs for " + student.name + ".";
    }
  }

  autofillBtn.addEventListener("click", () => {
    if (!state.lastPrediction) return;
    setFeatureValue("previous_marks", state.lastPrediction.previous_marks);
    setFeatureValue("internal_marks", state.lastPrediction.internal_marks);
    setFeatureValue("attendance", state.lastPrediction.attendance);
    setFeatureValue("assignment_score", state.lastPrediction.assignment_score);
    setFeatureValue("study_hours", state.lastPrediction.study_hours);
    SPP.toast("Loaded the inputs from the last prediction.", "info", "Inputs restored");
  });

  /* ------------------------------------------------------------------------
     Result rendering
     ------------------------------------------------------------------------ */
  function suggestionMarkup(suggestions) {
    return (suggestions || [])
      .map((item) => {
        const kind = item.type === "warning" ? "warning" : item.type === "success" ? "success" : "";
        const iconName =
          item.type === "warning" ? "alert" : item.type === "success" ? "checkCircle" : "lightbulb";
        return (
          '<div class="suggestion ' +
          kind +
          '">' +
          SPP.icon(iconName, 16) +
          "<div><strong>" +
          SPP.escapeHtml(item.title) +
          "</strong><p>" +
          SPP.escapeHtml(item.text) +
          "</p></div></div>"
        );
      })
      .join("");
  }

  function animateScore(target) {
    const start = performance.now();
    const duration = 750;
    function step(now) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = target * eased;
      scoreValue.textContent = value.toFixed(1);
      scoreRing.style.setProperty("--value", value.toFixed(2));
      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        scoreValue.textContent = target.toFixed(1);
        scoreRing.style.setProperty("--value", target.toFixed(2));
      }
    }
    requestAnimationFrame(step);
  }

  function renderResult(prediction, student) {
    resultEmpty.classList.add("hidden");
    resultContent.classList.remove("hidden");

    const marks = Number(prediction.predicted_marks);
    animateScore(marks);

    resultStudentName.textContent = student ? student.name : prediction.student_name;
    resultStudentMeta.textContent = student
      ? student.register_number +
        " · " +
        student.department +
        " · Year " +
        student.year +
        " Section " +
        student.section
      : prediction.register_number + " · " + prediction.department;

    resultGrade.textContent = prediction.grade;
    resultGrade.className = "badge " + SPP.gradeClass(prediction.grade);
    resultCategory.textContent = prediction.category;
    resultCategory.className = "badge " + SPP.categoryClass(prediction.category);

    resultRange.textContent =
      Number(prediction.estimate_low).toFixed(1) + " – " + Number(prediction.estimate_high).toFixed(1);
    resultConfidence.textContent = Number(prediction.confidence).toFixed(0) + "%";
    resultGradeText.textContent = prediction.grade + " · " + (prediction.grade_description || "Predicted band");
    confidenceBar.style.width = Math.max(4, Math.min(100, Number(prediction.confidence))) + "%";
    suggestionList.innerHTML = suggestionMarkup(prediction.suggestions);

    const metrics = (state.model && state.model.metrics) || {};
    const rmse = metrics.rmse ? Number(metrics.rmse) : null;
    resultModelLine.textContent =
      (prediction.algorithm || "Regression model") +
      " · v" +
      (prediction.model_version || "1.0.0") +
      (rmse ? " · typical error ±" + (1.96 * rmse).toFixed(1) + " marks" : "") +
      " · estimate only";
  }

  /* ------------------------------------------------------------------------
     Prediction request
     ------------------------------------------------------------------------ */
  async function predict() {
    const studentId = Number(studentSelect.value);
    if (!studentId) {
      const field = studentSelect.closest(".field");
      if (field) field.classList.add("invalid");
      SPP.toast("Please select a student before predicting.", "warning", "Student required");
      studentSelect.focus();
      return;
    }

    const features = collectFeatures();
    if (!features) return;

    SPP.setLoading(predictBtn, true, "Running model...");
    try {
      const response = await SPP.api("/api/predict", {
        method: "POST",
        body: Object.assign({ student_id: studentId }, features),
      });
      const prediction = response.prediction;
      const student = state.students.find((item) => item.id === studentId);
      renderResult(prediction, student);
      state.lastPrediction = prediction;
      autofillBtn.classList.remove("hidden");
      if (student) {
        studentHint.textContent =
          "Last estimate: " +
          Number(prediction.predicted_marks).toFixed(1) +
          " / 100 (" +
          prediction.grade +
          ") on " +
          SPP.formatDate(prediction.created_at, false) +
          ". Inputs can be reused below.";
      }
      SPP.toast(
        "Predicted " +
          Number(prediction.predicted_marks).toFixed(1) +
          " / 100 (" +
          prediction.grade +
          ") and saved to history.",
        "success",
        "Prediction ready"
      );
      state.page = 1;
      loadHistory();
      if (window.innerWidth < 1200) {
        document.querySelector(".result-card").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch (error) {
      SPP.toast(error.message, "error", "Prediction failed");
    } finally {
      SPP.setLoading(predictBtn, false);
    }
  }

  /* ------------------------------------------------------------------------
     History
     ------------------------------------------------------------------------ */
  function historyRow(prediction) {
    const marks = Number(prediction.predicted_marks);
    const studentCell = isAdmin
      ? '<td><div class="cell-user"><div class="avatar sm">' +
        SPP.escapeHtml(SPP.initials(prediction.student_name)) +
        '</div><div class="cell-user-text"><strong>' +
        SPP.escapeHtml(prediction.student_name) +
        "</strong><span>" +
        SPP.escapeHtml(prediction.register_number) +
        "</span></div></div></td>"
      : "";

    return (
      "<tr>" +
      studentCell +
      "<td>" +
      Number(prediction.attendance).toFixed(0) +
      "%</td>" +
      '<td class="hide-sm">' +
      Number(prediction.study_hours).toFixed(1) +
      " h</td>" +
      '<td><div class="score-cell"><strong>' +
      marks.toFixed(1) +
      '</strong><div class="mini-bar"><span class="' +
      (marks >= 70 ? "good" : marks >= 55 ? "" : marks >= 40 ? "warn" : "bad") +
      '" style="width:' +
      Math.max(4, Math.min(100, marks)) +
      '%"></span></div></div></td>' +
      '<td><span class="badge ' +
      SPP.gradeClass(prediction.grade) +
      '">' +
      SPP.escapeHtml(prediction.grade) +
      "</span></td>" +
      '<td class="hide-sm"><span class="badge ' +
      SPP.categoryClass(prediction.category) +
      '">' +
      SPP.escapeHtml(prediction.category) +
      "</span></td>" +
      '<td class="hide-sm mono">' +
      SPP.formatShortDate(prediction.created_at) +
      "</td>" +
      '<td><div class="cell-actions">' +
      '<button class="icon-btn" type="button" data-view="' +
      prediction.id +
      '" title="View details" aria-label="View prediction details">' +
      SPP.icon("eye", 17) +
      "</button>" +
      (isAdmin
        ? '<button class="icon-btn danger" type="button" data-delete-pred="' +
          prediction.id +
          '" title="Delete prediction" aria-label="Delete prediction">' +
          SPP.icon("trash", 17) +
          "</button>"
        : "") +
      "</div></td></tr>"
    );
  }

  async function loadHistory() {
    if (!historyBody) return;
    const columnCount = isAdmin ? 8 : 7;
    historyBody.innerHTML =
      '<tr><td colspan="' + columnCount + '" style="padding:0;">' + SPP.skeletonRows(6, 3) + "</td></tr>";

    const params = new URLSearchParams({
      page: String(state.page),
      per_page: String(state.per_page),
    });
    if (isAdmin && state.search) params.set("search", state.search);

    try {
      const data = await SPP.api("/api/predictions?" + params.toString());
      state.page = data.page;
      state.pages = data.pages;
      state.total = data.total;

      state.predictions.clear();
      data.items.forEach((item) => state.predictions.set(item.id, item));

      if (!data.items.length) {
        historyBody.innerHTML =
          '<tr><td colspan="' +
          columnCount +
          '">' +
          SPP.emptyState(
            "No predictions yet",
            state.search
              ? "No predictions match that search."
              : "Run your first prediction above and it will appear here.",
            "clipboard"
          ) +
          "</td></tr>";
      } else {
        historyBody.innerHTML = data.items.map(historyRow).join("");
      }

      const from = data.total ? (data.page - 1) * data.per_page + 1 : 0;
      const to = Math.min(data.page * data.per_page, data.total);
      historyRange.textContent = data.total
        ? "Showing " + from + "–" + to + " of " + data.total + " predictions"
        : "No prediction records";
      historyCount.textContent = data.total + (data.total === 1 ? " record" : " records");
      historyPagination.innerHTML = SPP.paginationHtml(data.page, data.pages);
    } catch (error) {
      SPP.toast(error.message, "error", "Could not load history");
      historyBody.innerHTML =
        '<tr><td colspan="' +
        columnCount +
        '">' +
        SPP.emptyState("Unable to load history", error.message, "alert") +
        "</td></tr>";
      historyRange.textContent = "—";
    }
  }

  /* ------------------------------------------------------------------------
     Details modal
     ------------------------------------------------------------------------ */
  function detailItem(label, value) {
    return (
      '<div class="detail-item"><span>' +
      SPP.escapeHtml(label) +
      "</span><strong>" +
      SPP.escapeHtml(value) +
      "</strong></div>"
    );
  }

  function openDetails(prediction) {
    detailModalTitle.textContent = "Prediction details";
    detailModalSubtitle.textContent =
      prediction.student_name +
      " · " +
      prediction.register_number +
      " · " +
      SPP.formatDate(prediction.created_at);

    detailBody.innerHTML =
      '<div class="detail-grid">' +
      detailItem("Previous exam marks", Number(prediction.previous_marks).toFixed(1) + " / 100") +
      detailItem("Internal marks", Number(prediction.internal_marks).toFixed(1) + " / 100") +
      detailItem("Attendance", Number(prediction.attendance).toFixed(0) + "%") +
      detailItem("Assignment score", Number(prediction.assignment_score).toFixed(1) + " / 100") +
      detailItem("Daily study hours", Number(prediction.study_hours).toFixed(1) + " hours") +
      detailItem("Predicted marks", Number(prediction.predicted_marks).toFixed(1) + " / 100") +
      detailItem(
        "Estimate range",
        Number(prediction.estimate_low).toFixed(1) + " – " + Number(prediction.estimate_high).toFixed(1)
      ) +
      detailItem("Confidence", Number(prediction.confidence).toFixed(0) + "%") +
      detailItem("Grade", prediction.grade + " (" + prediction.grade_description + ")") +
      detailItem("Category", prediction.category) +
      detailItem("Model", prediction.algorithm + " v" + prediction.model_version) +
      detailItem("Student", prediction.department + " · Year " + prediction.year + " · " + prediction.section) +
      "</div>" +
      '<div class="suggestions-title">' +
      SPP.icon("lightbulb", 14) +
      " Improvement suggestions</div>" +
      '<div class="suggestion-list">' +
      suggestionMarkup(prediction.suggestions) +
      "</div>" +
      '<div class="result-disclaimer" style="margin-top:16px;">' +
      SPP.icon("info", 14) +
      "<span>Machine learning estimate only. Not an official examination result.</span></div>";

    detailModal.classList.add("open");
  }

  function closeDetails() {
    detailModal.classList.remove("open");
  }

  document.getElementById("detailModalClose").addEventListener("click", closeDetails);
  document.getElementById("detailCloseBtn").addEventListener("click", closeDetails);
  detailModal.addEventListener("click", (event) => {
    if (event.target === detailModal) closeDetails();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && detailModal.classList.contains("open")) closeDetails();
  });

  /* ------------------------------------------------------------------------
     Events
     ------------------------------------------------------------------------ */
  studentSelect.addEventListener("change", onStudentChange);

  predictBtn.addEventListener("click", predict);

  resetBtn.addEventListener("click", () => {
    Object.keys(DEFAULTS).forEach((key) => setFeatureValue(key, DEFAULTS[key]));
    const field = studentSelect.closest(".field");
    if (field) field.classList.remove("invalid");
    SPP.toast("Inputs reset to default values.", "info", "Form reset");
  });

  historyBody.addEventListener("click", async (event) => {
    const viewButton = event.target.closest("[data-view]");
    if (viewButton) {
      const prediction = state.predictions.get(Number(viewButton.dataset.view));
      if (prediction) openDetails(prediction);
      return;
    }

    const deleteButton = event.target.closest("[data-delete-pred]");
    if (deleteButton) {
      const prediction = state.predictions.get(Number(deleteButton.dataset.deletePred));
      if (!prediction) return;
      const confirmed = await SPP.confirmDialog({
        title: "Delete prediction?",
        message:
          "Remove the estimate of " +
          Number(prediction.predicted_marks).toFixed(1) +
          " marks for " +
          prediction.student_name +
          "? This cannot be undone.",
        confirmText: "Delete prediction",
      });
      if (!confirmed) return;
      try {
        await SPP.api("/api/predictions/" + prediction.id, { method: "DELETE" });
        SPP.toast("Prediction removed from history.", "success", "Prediction deleted");
        loadHistory();
      } catch (error) {
        SPP.toast(error.message, "error", "Delete failed");
      }
    }
  });

  if (isAdmin && historySearch) {
    historySearch.addEventListener(
      "input",
      SPP.debounce(() => {
        state.search = historySearch.value.trim();
        state.page = 1;
        loadHistory();
      }, 320)
    );
  }

  SPP.bindPagination(historyPagination, (page) => {
    state.page = page;
    loadHistory();
  });

  downloadCsvBtn.addEventListener("click", async () => {
    SPP.setLoading(downloadCsvBtn, true, "Preparing...");
    try {
      await SPP.downloadFile("/api/reports/predictions.csv", "prediction_report.csv");
      SPP.toast("The CSV report has been downloaded.", "success", "Report ready");
    } catch (error) {
      SPP.toast(error.message, "error", "Download failed");
    } finally {
      SPP.setLoading(downloadCsvBtn, false);
    }
  });

  /* ------------------------------------------------------------------------
     Model info
     ------------------------------------------------------------------------ */
  function renderModelInfo(info) {
    if (!info || !info.ready) return;
    state.model = info;
    const metrics = info.metrics || {};

    document.getElementById("modelAlgorithm").textContent = info.algorithm || "—";
    document.getElementById("modelR2").textContent =
      metrics.r2 !== undefined && metrics.r2 !== null ? Number(metrics.r2).toFixed(3) : "—";
    document.getElementById("modelMae").textContent =
      metrics.mae !== undefined && metrics.mae !== null ? Number(metrics.mae).toFixed(2) + " marks" : "—";
    document.getElementById("modelRows").textContent = info.dataset_rows
      ? Number(info.dataset_rows).toLocaleString("en-IN")
      : "—";

    const trainedLine = document.getElementById("modelTrained");
    if (trainedLine) {
      trainedLine.textContent =
        "Trained " +
        SPP.formatDate(info.trained_at) +
        " on " +
        Number(info.dataset_rows || 0).toLocaleString("en-IN") +
        " synthetic records. Test RMSE " +
        (metrics.rmse !== undefined ? Number(metrics.rmse).toFixed(2) + " marks" : "—") +
        ". The model uses five academic inputs.";
    }

    const banner = document.getElementById("modelBannerText");
    if (banner) {
      banner.textContent =
        "Predictions come from a trained " +
        (info.algorithm || "Scikit-learn") +
        " model (test R² " +
        (metrics.r2 !== undefined ? Number(metrics.r2).toFixed(2) : "—") +
        ", MAE " +
        (metrics.mae !== undefined ? Number(metrics.mae).toFixed(2) : "—") +
        " marks) and are estimates, not official results.";
    }
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  async function init() {
    try {
      const [meta, options] = await Promise.all([
        SPP.api("/api/meta"),
        SPP.api("/api/students/options"),
      ]);
      renderModelInfo(meta.model);
      populateStudents(options.items || []);
    } catch (error) {
      SPP.toast(error.message, "error", "Could not load students");
      studentSelect.innerHTML = '<option value="">Unable to load students</option>';
      studentSelect.disabled = true;
    }

    await loadHistory();
  }

  init();
})();
