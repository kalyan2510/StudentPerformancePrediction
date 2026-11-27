/* ==========================================================================
   students.js - student registration, search, edit and delete
   ========================================================================== */

(function () {
  "use strict";

  const SPP = window.SPP;
  const user = SPP.initLayout("student");
  if (!user) return;

  if (user.role !== "admin") {
    window.location.replace("dashboard.html");
    return;
  }

  const FALLBACK_DEPARTMENTS = ["CSE", "IT", "ECE", "EEE", "Mechanical", "Civil", "AI & DS"];

  const state = {
    page: 1,
    per_page: 8,
    search: "",
    department: "",
    year: "",
    section: "",
    total: 0,
    pages: 1,
  };

  const studentsById = new Map();

  const body = document.getElementById("studentsBody");
  const searchInput = document.getElementById("studentSearch");
  const filterDepartment = document.getElementById("filterDepartment");
  const filterYear = document.getElementById("filterYear");
  const filterSection = document.getElementById("filterSection");
  const clearFilters = document.getElementById("clearFilters");
  const rangeText = document.getElementById("rangeText");
  const pagination = document.getElementById("pagination");

  const modal = document.getElementById("studentModal");
  const form = document.getElementById("studentForm");
  const modalTitle = document.getElementById("studentModalTitle");
  const saveButton = document.getElementById("studentSaveBtn");
  const formAlert = document.getElementById("studentFormAlert");
  const studentIdInput = document.getElementById("studentId");
  const nameInput = document.getElementById("studentName");
  const registerInput = document.getElementById("studentRegister");
  const emailInput = document.getElementById("studentEmail");
  const departmentInput = document.getElementById("studentDepartment");
  const yearInput = document.getElementById("studentYear");
  const sectionInput = document.getElementById("studentSection");

  const errorNodes = Array.from(form.querySelectorAll(".field-error"));
  errorNodes.forEach((node) => {
    node.dataset.defaultText = node.textContent;
  });

  /* ------------------------------------------------------------------------
     Dropdowns
     ------------------------------------------------------------------------ */
  function fillDepartments(departments) {
    const filterValue = filterDepartment.value;
    const formValue = departmentInput.value;

    filterDepartment.innerHTML =
      '<option value="">All departments</option>' +
      departments.map((name) => '<option value="' + SPP.escapeHtml(name) + '">' + SPP.escapeHtml(name) + "</option>").join("");
    departmentInput.innerHTML =
      '<option value="">Select department</option>' +
      departments.map((name) => '<option value="' + SPP.escapeHtml(name) + '">' + SPP.escapeHtml(name) + "</option>").join("");

    filterDepartment.value = filterValue;
    departmentInput.value = formValue;
  }

  fillDepartments(FALLBACK_DEPARTMENTS);

  SPP.api("/api/meta")
    .then((meta) => {
      if (meta && Array.isArray(meta.departments)) fillDepartments(meta.departments);
    })
    .catch(() => {
      /* fallback list is already in place */
    });

  /* ------------------------------------------------------------------------
     Table rendering
     ------------------------------------------------------------------------ */
  function latestCell(student) {
    const marks = student.latest_predicted_marks;
    if (marks === null || marks === undefined) {
      return '<span class="badge badge-slate">Not predicted</span>';
    }
    return (
      '<div class="score-cell"><strong>' +
      Number(marks).toFixed(1) +
      '</strong><span class="badge ' +
      SPP.gradeClass(student.latest_grade) +
      '">' +
      SPP.escapeHtml(student.latest_grade || "—") +
      "</span></div>"
    );
  }

  function renderStudents(items) {
    if (!items.length) {
      body.innerHTML =
        '<tr><td colspan="6">' +
        SPP.emptyState(
          "No students found",
          state.search || state.department || state.year || state.section
            ? "Try clearing the filters or searching for a different name."
            : "Add your first student to start generating predictions.",
          "users"
        ) +
        "</td></tr>";
      return;
    }

    body.innerHTML = items
      .map((student) => {
        const emailLine = student.email
          ? SPP.escapeHtml(student.email)
          : "No email on record";
        return (
          '<tr data-row="' +
          student.id +
          '">' +
          '<td><div class="cell-user"><div class="avatar sm">' +
          SPP.escapeHtml(SPP.initials(student.name)) +
          '</div><div class="cell-user-text"><strong>' +
          SPP.escapeHtml(student.name) +
          "</strong><span>" +
          emailLine +
          "</span></div></div></td>" +
          '<td><span class="mono" style="font-size:12px;">' +
          SPP.escapeHtml(student.register_number) +
          "</span></td>" +
          '<td class="hide-sm"><span class="badge badge-slate">' +
          SPP.escapeHtml(student.department) +
          "</span></td>" +
          "<td>Year " +
          student.year +
          " &middot; " +
          SPP.escapeHtml(student.section) +
          "</td>" +
          "<td>" +
          latestCell(student) +
          "</td>" +
          '<td><div class="cell-actions">' +
          '<a class="icon-btn" href="prediction.html?student=' +
          student.id +
          '" title="Generate prediction" aria-label="Generate prediction">' +
          SPP.icon("sparkles", 17) +
          "</a>" +
          '<button class="icon-btn" type="button" data-edit="' +
          student.id +
          '" title="Edit student" aria-label="Edit student">' +
          SPP.icon("edit", 17) +
          "</button>" +
          '<button class="icon-btn danger" type="button" data-delete="' +
          student.id +
          '" title="Delete student" aria-label="Delete student">' +
          SPP.icon("trash", 17) +
          "</button>" +
          "</div></td></tr>"
        );
      })
      .join("");
  }

  async function loadStudents() {
    if (!body) return;

    body.innerHTML =
      '<tr><td colspan="6" style="padding:0;">' + SPP.skeletonRows(5, 4) + "</td></tr>";

    const params = new URLSearchParams({
      page: String(state.page),
      per_page: String(state.per_page),
    });
    if (state.search) params.set("search", state.search);
    if (state.department) params.set("department", state.department);
    if (state.year) params.set("year", state.year);
    if (state.section) params.set("section", state.section);

    try {
      const data = await SPP.api("/api/students?" + params.toString());
      state.page = data.page;
      state.pages = data.pages;
      state.total = data.total;

      studentsById.clear();
      data.items.forEach((student) => studentsById.set(student.id, student));
      renderStudents(data.items);

      const from = data.total ? (data.page - 1) * data.per_page + 1 : 0;
      const to = Math.min(data.page * data.per_page, data.total);
      rangeText.textContent =
        "Showing " + from + "–" + to + " of " + data.total + " student" + (data.total === 1 ? "" : "s");
      pagination.innerHTML = SPP.paginationHtml(data.page, data.pages);
    } catch (error) {
      SPP.toast(error.message, "error", "Could not load students");
      body.innerHTML =
        '<tr><td colspan="6">' +
        SPP.emptyState("Unable to load students", error.message, "alert") +
        "</td></tr>";
      rangeText.textContent = "—";
      pagination.innerHTML = "";
    }
  }

  /* ------------------------------------------------------------------------
     Modal + form
     ------------------------------------------------------------------------ */
  function clearErrors() {
    form.querySelectorAll(".field").forEach((field) => field.classList.remove("invalid"));
    errorNodes.forEach((node) => {
      node.textContent = node.dataset.defaultText;
    });
  }

  function setError(name, message) {
    const node = form.querySelector('[data-error-for="' + name + '"]');
    if (!node) return;
    node.textContent = message;
    const field = node.closest(".field");
    if (field) field.classList.add("invalid");
  }

  function showFormAlert(message) {
    if (!formAlert) return;
    formAlert.className = "alert alert-error";
    formAlert.innerHTML = SPP.icon("alert", 17) + "<span>" + SPP.escapeHtml(message) + "</span>";
    formAlert.classList.remove("hidden");
  }

  function hideFormAlert() {
    if (formAlert) formAlert.classList.add("hidden");
  }

  function openModal(student) {
    clearErrors();
    hideFormAlert();
    form.reset();
    studentIdInput.value = "";
    modalTitle.textContent = student ? "Edit student" : "Add student";
    saveButton.innerHTML =
      SPP.icon(student ? "check" : "plus", 16) + (student ? " Update student" : " Save student");

    if (student) {
      studentIdInput.value = student.id;
      nameInput.value = student.name || "";
      registerInput.value = student.register_number || "";
      emailInput.value = student.email || "";
      departmentInput.value = student.department || "";
      yearInput.value = String(student.year || "");
      sectionInput.value = student.section || "";
    }

    modal.classList.add("open");
    window.setTimeout(() => nameInput.focus(), 80);
  }

  function closeModal() {
    modal.classList.remove("open");
    clearErrors();
    hideFormAlert();
  }

  function collectPayload() {
    return {
      name: nameInput.value.trim(),
      register_number: registerInput.value.trim().toUpperCase(),
      email: emailInput.value.trim(),
      department: departmentInput.value,
      year: Number(yearInput.value),
      section: sectionInput.value,
    };
  }

  function validate(payload) {
    const errors = {};
    if (payload.name.length < 2) errors.name = "Please enter the student's full name (at least 2 characters).";
    if (payload.name.length > 80) errors.name = "Name cannot be longer than 80 characters.";
    if (!/^[A-Za-z0-9\-/]{3,30}$/.test(payload.register_number)) {
      errors.register_number = "Use 3-30 letters, numbers, hyphens or slashes.";
    }
    if (!payload.department) errors.department = "Please select a department.";
    if (![1, 2, 3, 4].includes(payload.year)) errors.year = "Please select a year.";
    if (!["A", "B", "C", "D"].includes(payload.section)) errors.section = "Please select a section.";
    if (payload.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payload.email)) {
      errors.email = "Please enter a valid email address.";
    }
    return errors;
  }

  /* ------------------------------------------------------------------------
     Events
     ------------------------------------------------------------------------ */
  document.getElementById("addStudentBtn").addEventListener("click", () => openModal(null));
  document.getElementById("studentModalClose").addEventListener("click", closeModal);
  document.getElementById("studentCancelBtn").addEventListener("click", closeModal);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal.classList.contains("open")) closeModal();
  });

  registerInput.addEventListener("input", () => {
    registerInput.value = registerInput.value.toUpperCase();
  });

  form.querySelectorAll(".input, .select").forEach((input) => {
    input.addEventListener("input", () => {
      const field = input.closest(".field");
      if (field) field.classList.remove("invalid");
      hideFormAlert();
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors();
    hideFormAlert();

    const payload = collectPayload();
    const errors = validate(payload);
    const errorKeys = Object.keys(errors);
    if (errorKeys.length) {
      errorKeys.forEach((key) => setError(key, errors[key]));
      const firstInvalid = form.querySelector(".field.invalid .input, .field.invalid .select");
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    const editingId = studentIdInput.value;
    SPP.setLoading(saveButton, true, editingId ? "Updating..." : "Saving...");
    try {
      const response = await SPP.api(editingId ? "/api/students/" + editingId : "/api/students", {
        method: editingId ? "PUT" : "POST",
        body: payload,
      });
      SPP.toast(
        response.message,
        "success",
        editingId ? "Student updated" : "Student registered"
      );
      closeModal();
      if (!editingId) state.page = 1;
      loadStudents();
    } catch (error) {
      showFormAlert(error.message);
    } finally {
      SPP.setLoading(saveButton, false);
    }
  });

  body.addEventListener("click", async (event) => {
    const editButton = event.target.closest("[data-edit]");
    if (editButton) {
      const student = studentsById.get(Number(editButton.dataset.edit));
      if (student) openModal(student);
      return;
    }

    const deleteButton = event.target.closest("[data-delete]");
    if (deleteButton) {
      const student = studentsById.get(Number(deleteButton.dataset.delete));
      if (!student) return;
      const confirmed = await SPP.confirmDialog({
        title: "Delete student?",
        message:
          "This will permanently delete " +
          student.name +
          " (" +
          student.register_number +
          ") and all of their saved predictions.",
        confirmText: "Delete student",
      });
      if (!confirmed) return;

      try {
        await SPP.api("/api/students/" + student.id, { method: "DELETE" });
        SPP.toast("Student and related predictions deleted.", "success", "Student deleted");
        loadStudents();
      } catch (error) {
        SPP.toast(error.message, "error", "Delete failed");
      }
    }
  });

  searchInput.addEventListener(
    "input",
    SPP.debounce(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      loadStudents();
    }, 320)
  );

  [filterDepartment, filterYear, filterSection].forEach((select) => {
    select.addEventListener("change", () => {
      state.department = filterDepartment.value;
      state.year = filterYear.value;
      state.section = filterSection.value;
      state.page = 1;
      loadStudents();
    });
  });

  clearFilters.addEventListener("click", () => {
    searchInput.value = "";
    filterDepartment.value = "";
    filterYear.value = "";
    filterSection.value = "";
    state.search = "";
    state.department = "";
    state.year = "";
    state.section = "";
    state.page = 1;
    loadStudents();
  });

  SPP.bindPagination(pagination, (page) => {
    state.page = page;
    loadStudents();
  });

  loadStudents();
})();
