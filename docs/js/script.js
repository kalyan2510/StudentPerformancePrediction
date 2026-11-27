/* ==========================================================================
   Student Performance Prediction System
   script.js - shared utilities, API client, auth, layout and login
   ========================================================================== */

(function () {
  "use strict";

  const API_BASE = window.location.protocol === "file:" ? "http://127.0.0.1:8000" : "";
  const TOKEN_KEY = "spp_token";
  const USER_KEY = "spp_user";

  /* ------------------------------------------------------------------------
     Icons (inline SVG, no external icon library needed)
     ------------------------------------------------------------------------ */
  const ICONS = {
    dashboard:
      '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
    users:
      '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user:
      '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    userPlus:
      '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
    sparkles:
      '<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/>',
    logout:
      '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    edit:
      '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash:
      '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
    download:
      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
    alert:
      '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-5"/><path d="M12 8h.01"/>',
    lightbulb:
      '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V18h6v-1.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2Z"/>',
    book:
      '<path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2Z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7Z"/>',
    target:
      '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    trending:
      '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    calendar:
      '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    shield:
      '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
    eye:
      '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff:
      '<path d="M9.9 4.24A9.1 9.1 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"/><path d="M6.61 6.61A18.6 18.6 0 0 0 2 11s3.5 7 10 7a9.6 9.6 0 0 0 5.39-1.61"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M2 2l20 20"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    refresh:
      '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    graduation:
      '<path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c0 1.6 2.7 3 6 3s6-1.4 6-3v-5"/><path d="M22 10v6"/>',
    cpu:
      '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
    mail:
      '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2.5 6 9.5 7 9.5-7"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8Z"/>',
    award:
      '<circle cx="12" cy="9" r="6"/><path d="M8.2 14.5 7 22l5-3 5 3-1.2-7.5"/>',
    lock:
      '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    chart:
      '<path d="M3 3v18h18"/><path d="M7 16v-5M12 16V7M17 16v-8"/>',
    activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    percent: '<path d="m19 5-14 14"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
    clipboard:
      '<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 4V2h6v2"/><path d="M9 10h6M9 14h6M9 18h4"/>',
  };

  function icon(name, size) {
    const body = ICONS[name] || ICONS.info;
    const dimension = size || 20;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${dimension}" height="${dimension}" ` +
      `viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ` +
      `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
    );
  }

  function hydrateIcons(root) {
    (root || document).querySelectorAll("[data-icon]").forEach((element) => {
      if (element.dataset.iconDone === "1") return;
      element.innerHTML = icon(element.dataset.icon, element.dataset.iconSize || 20);
      element.dataset.iconDone = "1";
    });
  }

  /* ------------------------------------------------------------------------
     Auth storage
     ------------------------------------------------------------------------ */
  const Auth = {
    token() {
      return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
    },
    user() {
      const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
      if (!raw) return null;
      try {
        return JSON.parse(raw);
      } catch (error) {
        return null;
      }
    },
    isAdmin() {
      const user = this.user();
      return !!user && user.role === "admin";
    },
    save(token, user, remember) {
      this.clear();
      const store = remember ? localStorage : sessionStorage;
      store.setItem(TOKEN_KEY, token);
      store.setItem(USER_KEY, JSON.stringify(user));
    },
    updateUser(user) {
      const store = localStorage.getItem(USER_KEY) ? localStorage : sessionStorage;
      if (store.getItem(TOKEN_KEY)) {
        store.setItem(USER_KEY, JSON.stringify(user));
      }
    },
    clear() {
      [localStorage, sessionStorage].forEach((store) => {
        store.removeItem(TOKEN_KEY);
        store.removeItem(USER_KEY);
      });
    },
  };

  /* ------------------------------------------------------------------------
     API client
     ------------------------------------------------------------------------ */
  async function api(path, options) {
    const settings = options || {};
    const headers = Object.assign({}, settings.headers || {});
    const request = {
      method: settings.method || "GET",
      headers: headers,
    };

    if (settings.body !== undefined) {
      headers["Content-Type"] = "application/json";
      request.body = JSON.stringify(settings.body);
    }
    if (Auth.token()) {
      headers.Authorization = "Bearer " + Auth.token();
    }

    let response;
    try {
      response = await fetch(API_BASE + path, request);
    } catch (networkError) {
      throw new Error(
        "Cannot reach the server. Make sure the FastAPI backend is running at http://127.0.0.1:8000."
      );
    }

    if (response.status === 401) {
      Auth.clear();
      const onLoginPage = /login\.html$/.test(window.location.pathname) || window.location.pathname === "/login";
      if (!onLoginPage) {
        window.location.replace("login.html?expired=1");
      }
      throw new Error("Your session has expired. Please sign in again.");
    }

    const contentType = response.headers.get("content-type") || "";
    let data;
    if (contentType.includes("application/json")) {
      data = await response.json();
    } else {
      data = await response.text();
    }

    if (!response.ok) {
      let message = "Something went wrong. Please try again.";
      if (data && typeof data === "object" && data.detail) {
        message = typeof data.detail === "string" ? data.detail : "Please check the form values.";
      } else if (typeof data === "string" && data.trim()) {
        message = data;
      }
      const error = new Error(message);
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  async function downloadFile(path, fallbackName) {
    let response;
    try {
      response = await fetch(API_BASE + path, {
        headers: Auth.token() ? { Authorization: "Bearer " + Auth.token() } : {},
      });
    } catch (error) {
      throw new Error("Cannot reach the server to download the report.");
    }

    if (response.status === 401) {
      Auth.clear();
      window.location.replace("login.html?expired=1");
      throw new Error("Session expired.");
    }
    if (!response.ok) {
      throw new Error("The report could not be generated. Please try again.");
    }

    const blob = await response.blob();
    const disposition = response.headers.get("content-disposition") || "";
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename = match ? match[1] : fallbackName || "report.csv";
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ------------------------------------------------------------------------
     Small helpers
     ------------------------------------------------------------------------ */
  function escapeHtml(value) {
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return String(value === null || value === undefined ? "" : value).replace(
      /[&<>"']/g,
      (character) => map[character]
    );
  }

  function initials(name) {
    if (!name) return "?";
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function formatDate(iso, withTime) {
    if (!iso) return "—";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return String(iso);
    const day = date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    if (withTime === false) return day;
    const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    return day + ", " + time;
  }

  function formatShortDate(iso) {
    if (!iso) return "—";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return String(iso);
    return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
  }

  function gradeClass(grade) {
    if (grade === "A+" || grade === "A") return "grade-a";
    if (grade === "B") return "grade-b";
    if (grade === "C") return "grade-c";
    if (grade === "D" || grade === "E") return "grade-de";
    return "grade-f";
  }

  function categoryClass(category) {
    if (category === "Excellent") return "cat-excellent";
    if (category === "Good") return "cat-good";
    if (category === "Average") return "cat-average";
    return "cat-risk";
  }

  function debounce(fn, wait) {
    let timer;
    return function debounced(...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  function setLoading(button, loading, text) {
    if (!button) return;
    if (loading) {
      button.dataset.originalHtml = button.innerHTML;
      button.disabled = true;
      button.innerHTML =
        '<span class="spinner"></span><span>' + escapeHtml(text || "Please wait...") + "</span>";
    } else {
      button.disabled = false;
      if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
      }
    }
  }

  function emptyState(title, text, iconName) {
    return (
      '<div class="empty-state"><div class="empty-icon">' +
      icon(iconName || "info", 24) +
      "</div><h3>" +
      escapeHtml(title) +
      "</h3><p>" +
      escapeHtml(text || "") +
      "</p></div>"
    );
  }

  function skeletonRows(columns, rows) {
    let html = "";
    for (let index = 0; index < (rows || 3); index += 1) {
      html += '<div class="skeleton-row">';
      for (let column = 0; column < (columns || 4); column += 1) {
        const width = 18 + Math.round(Math.random() * 14);
        html += '<span class="skeleton" style="width:' + width + '%"></span>';
      }
      html += "</div>";
    }
    return html;
  }

  function paginationHtml(current, pages) {
    if (!pages || pages <= 1) return "";
    const parts = [];
    parts.push(
      '<button class="page-btn" type="button" data-page="' +
        (current - 1) +
        '" ' +
        (current <= 1 ? "disabled" : "") +
        ' aria-label="Previous page">' +
        icon("chevronLeft", 14) +
        "</button>"
    );

    let start = Math.max(1, current - 2);
    let end = Math.min(pages, start + 4);
    start = Math.max(1, end - 4);

    if (start > 1) {
      parts.push('<button class="page-btn" type="button" data-page="1">1</button>');
      if (start > 2) {
        parts.push('<span class="muted small" style="padding:0 3px;">&hellip;</span>');
      }
    }
    for (let page = start; page <= end; page += 1) {
      parts.push(
        '<button class="page-btn ' +
          (page === current ? "active" : "") +
          '" type="button" data-page="' +
          page +
          '">' +
          page +
          "</button>"
      );
    }
    if (end < pages) {
      if (end < pages - 1) {
        parts.push('<span class="muted small" style="padding:0 3px;">&hellip;</span>');
      }
      parts.push('<button class="page-btn" type="button" data-page="' + pages + '">' + pages + "</button>");
    }

    parts.push(
      '<button class="page-btn" type="button" data-page="' +
        (current + 1) +
        '" ' +
        (current >= pages ? "disabled" : "") +
        ' aria-label="Next page">' +
        icon("chevronRight", 14) +
        "</button>"
    );
    return parts.join("");
  }

  function bindPagination(container, handler) {
    if (!container || container.dataset.bound === "1") return;
    container.dataset.bound = "1";
    container.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-page]");
      if (!button || button.disabled) return;
      const page = Number(button.dataset.page);
      if (page > 0) handler(page);
    });
  }

  function rangeBackground(input) {
    if (!input) return;
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const value = Number(input.value || 0);
    const percent = max === min ? 0 : ((value - min) / (max - min)) * 100;
    input.style.background =
      "linear-gradient(90deg, var(--blue-500) " + percent + "%, #e2e8f0 " + percent + "%)";
  }

  /* ------------------------------------------------------------------------
     Toasts + confirm dialog
     ------------------------------------------------------------------------ */
  function toast(message, type, title) {
    let stack = document.querySelector(".toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.className = "toast-stack";
      document.body.appendChild(stack);
    }
    const kind = type || "info";
    const iconName =
      kind === "success" ? "checkCircle" : kind === "error" ? "alert" : kind === "warning" ? "alert" : "info";
    const element = document.createElement("div");
    element.className = "toast " + kind;
    element.innerHTML =
      icon(iconName, 18) +
      "<div><strong>" +
      escapeHtml(title || (kind === "error" ? "Something went wrong" : kind === "success" ? "Done" : "Notice")) +
      "</strong><span>" +
      escapeHtml(message) +
      "</span></div>";
    stack.appendChild(element);
    setTimeout(() => {
      element.classList.add("leaving");
      setTimeout(() => element.remove(), 220);
    }, 4200);
  }

  function confirmDialog(options) {
    const settings = options || {};
    return new Promise((resolve) => {
      const backdrop = document.createElement("div");
      backdrop.className = "modal-backdrop open";
      backdrop.innerHTML =
        '<div class="modal modal-sm" role="dialog" aria-modal="true">' +
        '<div class="modal-body"><div class="confirm-icon">' +
        icon("alert", 22) +
        '</div><div class="confirm-body"><h2 style="font-size:17px;font-weight:800;color:var(--ink);margin-bottom:6px;">' +
        escapeHtml(settings.title || "Are you sure?") +
        "</h2><p>" +
        escapeHtml(settings.message || "This action cannot be undone.") +
        '</p></div></div><div class="modal-foot"><button class="btn btn-ghost" data-cancel>Cancel</button>' +
        '<button class="btn ' +
        (settings.danger === false ? "btn-primary" : "btn-danger") +
        '" data-confirm>' +
        escapeHtml(settings.confirmText || "Delete") +
        "</button></div></div>";
      document.body.appendChild(backdrop);

      const close = (result) => {
        backdrop.remove();
        document.removeEventListener("keydown", onKey);
        resolve(result);
      };
      const onKey = (event) => {
        if (event.key === "Escape") close(false);
      };
      document.addEventListener("keydown", onKey);
      backdrop.querySelector("[data-cancel]").addEventListener("click", () => close(false));
      backdrop.querySelector("[data-confirm]").addEventListener("click", () => close(true));
      backdrop.addEventListener("click", (event) => {
        if (event.target === backdrop) close(false);
      });
    });
  }

  /* ------------------------------------------------------------------------
     App layout (sidebar + topbar)
     ------------------------------------------------------------------------ */
  const NAV_ITEMS = [
    { id: "dashboard", label: "Dashboard", href: "dashboard.html", icon: "dashboard" },
    { id: "student", label: "Students", href: "student.html", icon: "users", adminOnly: true },
    { id: "prediction", label: "Predictions", href: "prediction.html", icon: "sparkles" },
  ];

  const PAGE_META = {
    dashboard: { title: "Dashboard", subtitle: "Performance overview and insights" },
    student: { title: "Student records", subtitle: "Register, search and manage student profiles" },
    prediction: { title: "Performance prediction", subtitle: "Estimate final exam marks with machine learning" },
  };

  function roleLabel(role) {
    return role === "admin" ? "Administrator" : "Student account";
  }

  function renderSidebar(user, active) {
    const links = NAV_ITEMS.filter((item) => !item.adminOnly || user.role === "admin")
      .map(
        (item) =>
          '<li><a class="nav-link ' +
          (item.id === active ? "active" : "") +
          '" href="' +
          item.href +
          '">' +
          icon(item.icon, 18) +
          "<span>" +
          item.label +
          "</span>" +
          (item.id === active ? '<span class="nav-dot"></span>' : "") +
          "</a></li>"
      )
      .join("");

    return (
      '<div class="brand"><div class="brand-mark">' +
      icon("graduation", 24) +
      '</div><div class="brand-text"><strong>Student Performance</strong><span>Prediction system</span></div></div>' +
      '<p class="nav-label">Main menu</p><ul class="nav-list">' +
      links +
      "</ul><div class=\"sidebar-spacer\"></div>" +
      '<div class="sidebar-card"><div class="mini-label">' +
      icon("cpu", 13) +
      ' Model status</div><strong>Prediction engine ready</strong><p>Scikit-learn &middot; trained locally</p></div>' +
      '<div class="sidebar-user"><div class="avatar">' +
      escapeHtml(initials(user.full_name || user.username)) +
      '</div><div class="sidebar-user-text"><strong>' +
      escapeHtml(user.full_name || user.username) +
      "</strong><span>" +
      escapeHtml(roleLabel(user.role)) +
      '</span></div><button class="sidebar-logout" data-logout type="button" title="Sign out" aria-label="Sign out">' +
      icon("logout", 16) +
      "</button></div>"
    );
  }

  function renderTopbar(user) {
    const meta = PAGE_META[document.body.dataset.page] || { title: "Dashboard", subtitle: "" };
    const today = new Date().toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });

    return (
      '<button class="hamburger" id="sidebarToggle" type="button" aria-label="Open navigation">' +
      icon("menu", 19) +
      '</button><div class="topbar-title"><h1>' +
      escapeHtml(meta.title) +
      "</h1><p>" +
      escapeHtml(meta.subtitle) +
      '</p></div><div class="topbar-actions"><span class="date-chip">' +
      icon("calendar", 15) +
      " " +
      escapeHtml(today) +
      '</span><a class="btn btn-ghost btn-sm" href="prediction.html">' +
      icon("sparkles", 15) +
      " New prediction</a>" +
      '<div class="user-chip"><div class="avatar">' +
      escapeHtml(initials(user.full_name || user.username)) +
      '</div><div class="user-chip-text"><strong>' +
      escapeHtml(user.full_name || user.username) +
      "</strong><span>" +
      escapeHtml(roleLabel(user.role)) +
      '</span></div></div><button class="icon-btn" data-logout type="button" title="Sign out" aria-label="Sign out">' +
      icon("logout", 17) +
      "</button></div>"
    );
  }

  function initLayout(active) {
    const user = Auth.user();
    if (!Auth.token() || !user) {
      window.location.replace("login.html");
      return null;
    }

    document.body.classList.toggle("is-student", user.role !== "admin");

    const sidebar = document.getElementById("sidebar");
    const topbar = document.getElementById("topbar");
    if (!sidebar || !topbar) return user;

    sidebar.innerHTML = renderSidebar(user, active);
    topbar.innerHTML = renderTopbar(user);
    hydrateIcons(document);

    let overlay = document.getElementById("sidebarOverlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "sidebarOverlay";
      overlay.className = "sidebar-overlay";
      document.body.appendChild(overlay);
    }

    const toggle = document.getElementById("sidebarToggle");
    const closeSidebar = () => {
      sidebar.classList.remove("open");
      overlay.classList.remove("open");
    };
    if (toggle) {
      toggle.addEventListener("click", () => {
        sidebar.classList.toggle("open");
        overlay.classList.toggle("open", sidebar.classList.contains("open"));
      });
    }
    overlay.addEventListener("click", closeSidebar);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeSidebar();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 992) closeSidebar();
    });

    document.querySelectorAll("[data-logout]").forEach((button) => {
      button.addEventListener("click", async () => {
        try {
          await api("/api/auth/logout", { method: "POST" });
        } catch (error) {
          /* the token is discarded locally either way */
        }
        Auth.clear();
        window.location.replace("login.html");
      });
    });

    return user;
  }

  /* ------------------------------------------------------------------------
     Login page
     ------------------------------------------------------------------------ */
  function initLoginPage() {
    if (Auth.token() && Auth.user()) {
      window.location.replace("dashboard.html");
      return;
    }

    const form = document.getElementById("loginForm");
    const roleInput = document.getElementById("loginRole");
    const alertBox = document.getElementById("loginAlert");
    const submitButton = document.getElementById("loginBtn");
    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");
    const rememberInput = document.getElementById("remember");

    const showAlert = (message, type) => {
      if (!alertBox) return;
      alertBox.className = "alert alert-" + (type || "error");
      alertBox.innerHTML = icon(type === "info" ? "info" : "alert", 17) + "<span>" + escapeHtml(message) + "</span>";
      alertBox.classList.remove("hidden");
    };
    const hideAlert = () => {
      if (alertBox) alertBox.classList.add("hidden");
    };

    document.querySelectorAll(".role-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".role-tab").forEach((item) => item.classList.remove("active"));
        tab.classList.add("active");
        if (roleInput) roleInput.value = tab.dataset.role;
        hideAlert();
        if (usernameInput) usernameInput.focus();
      });
    });

    document.querySelectorAll(".demo-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        if (usernameInput) usernameInput.value = chip.dataset.user;
        if (passwordInput) passwordInput.value = chip.dataset.pass;
        const role = chip.dataset.role;
        if (roleInput) roleInput.value = role;
        document.querySelectorAll(".role-tab").forEach((tab) => {
          tab.classList.toggle("active", tab.dataset.role === role);
        });
        hideAlert();
        if (passwordInput) passwordInput.focus();
      });
    });

    const toggle = document.getElementById("togglePassword");
    if (toggle) {
      toggle.addEventListener("click", () => {
        const showing = passwordInput.type === "text";
        passwordInput.type = showing ? "password" : "text";
        toggle.innerHTML = icon(showing ? "eye" : "eyeOff", 17);
      });
    }

    [usernameInput, passwordInput].forEach((input) => {
      if (!input) return;
      input.addEventListener("input", () => {
        input.closest(".field").classList.remove("invalid");
        hideAlert();
      });
    });

    if (form) {
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideAlert();

        const username = usernameInput.value.trim();
        const password = passwordInput.value;
        if (!username || !password) {
          usernameInput.closest(".field").classList.toggle("invalid", !username);
          passwordInput.closest(".field").classList.toggle("invalid", !password);
          showAlert("Please enter both your username and password.");
          if (!username) usernameInput.focus();
          else passwordInput.focus();
          return;
        }
        usernameInput.closest(".field").classList.remove("invalid");
        passwordInput.closest(".field").classList.remove("invalid");

        setLoading(submitButton, true, "Signing in...");
        try {
          const response = await api("/api/auth/login", {
            method: "POST",
            body: {
              username: username,
              password: password,
              role: roleInput ? roleInput.value : undefined,
            },
          });
          Auth.save(response.access_token, response.user, !!(rememberInput && rememberInput.checked));
          setLoading(submitButton, false);
          window.location.replace("dashboard.html");
        } catch (error) {
          setLoading(submitButton, false);
          showAlert(error.message);
        }
      });
    }

    const expired = new URLSearchParams(window.location.search).get("expired");
    if (expired) {
      showAlert("Your session has expired. Please sign in again.", "info");
    }

    // Show real model metrics on the marketing panel.
    fetch(API_BASE + "/api/model/info")
      .then((response) => (response.ok ? response.json() : null))
      .then((info) => {
        if (!info || !info.ready) return;
        const r2 = document.getElementById("brandR2");
        const rows = document.getElementById("brandRows");
        if (r2 && info.metrics && info.metrics.r2 !== undefined) {
          r2.textContent = Number(info.metrics.r2).toFixed(2);
        }
        if (rows && info.dataset_rows) {
          rows.textContent = Number(info.dataset_rows).toLocaleString("en-IN");
        }
      })
      .catch(() => {
        /* metrics are decorative; ignore network errors */
      });
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  hydrateIcons(document);
  if (document.getElementById("loginForm")) {
    initLoginPage();
  }

  window.SPP = {
    API_BASE,
    api,
    Auth,
    icon,
    hydrateIcons,
    initLayout,
    toast,
    confirmDialog,
    downloadFile,
    escapeHtml,
    initials,
    formatDate,
    formatShortDate,
    gradeClass,
    categoryClass,
    debounce,
    setLoading,
    emptyState,
    skeletonRows,
    paginationHtml,
    bindPagination,
    rangeBackground,
  };
})();
