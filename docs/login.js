/* ==========================================================================
   login.js - login page behaviour (roles, demo accounts, form submit)
   Loaded only by login.html, after config.js and script.js.
   ========================================================================== */

(function () {
  "use strict";

  const SPP = window.SPP;
  if (!SPP) return;

  const { Auth, api, icon, escapeHtml, setLoading, API_BASE, API_CONFIGURED } = SPP;

  // Already signed in? Go straight to the dashboard.
  if (Auth.token() && Auth.user()) {
    window.location.replace("dashboard.html");
    return;
  }

  const form = document.getElementById("loginForm");
  if (!form) return;

  const roleInput = document.getElementById("loginRole");
  const alertBox = document.getElementById("loginAlert");
  const submitButton = document.getElementById("loginBtn");
  const usernameInput = document.getElementById("username");
  const passwordInput = document.getElementById("password");
  const rememberInput = document.getElementById("remember");

  const showAlert = (message, type) => {
    if (!alertBox) return;
    alertBox.className = "alert alert-" + (type || "error");
    alertBox.innerHTML =
      icon(type === "info" ? "info" : "alert", 17) + "<span>" + escapeHtml(message) + "</span>";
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

  const expired = new URLSearchParams(window.location.search).get("expired");
  if (expired) {
    showAlert("Your session has expired. Please sign in again.", "info");
  } else if (!API_CONFIGURED) {
    showAlert(
      "Static preview: the Python API is not connected yet. GitHub Pages cannot run Python - " +
        "set API_BASE_URL in docs/config.js to your deployed backend URL.",
      "info"
    );
  } else {
    // Friendly message if the backend is offline, instead of failing silently.
    fetch(API_BASE + "/api/health")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("offline"))))
      .catch(() => {
        showAlert(
          "The backend API is not reachable right now. Start the FastAPI server locally " +
            "or check API_BASE_URL in docs/config.js.",
          "info"
        );
      });
  }

  // Show real model metrics on the marketing panel.
  if (API_CONFIGURED) {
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
})();
