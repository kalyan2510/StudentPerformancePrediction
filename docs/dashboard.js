/* ==========================================================================
   dashboard.js - loads dashboard statistics and draws the Chart.js charts
   ========================================================================== */

(function () {
  "use strict";

  const SPP = window.SPP;
  const user = SPP.initLayout("dashboard");
  if (!user) return;

  const isAdmin = user.role === "admin";
  if (!isAdmin) {
    document.querySelectorAll("[data-admin-only]").forEach((element) => element.remove());
  }

  const welcomeTitle = document.getElementById("welcomeTitle");
  const welcomeSubtitle = document.getElementById("welcomeSubtitle");
  if (welcomeTitle) {
    welcomeTitle.textContent = "Welcome back, " + (user.full_name || user.username);
  }
  if (welcomeSubtitle) {
    welcomeSubtitle.textContent = isAdmin
      ? "Here is how student performance is looking today."
      : "Your personal performance snapshot, powered by the demo calculation.";
  }

  const charts = {};

  /* ------------------------------------------------------------------------
     Formatting helpers
     ------------------------------------------------------------------------ */
  function number(value, digits) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
    const decimals = digits === undefined ? 1 : digits;
    return Number(value).toLocaleString("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function integer(value) {
    if (value === null || value === undefined) return "—";
    return Number(value).toLocaleString("en-IN");
  }

  function setStat(index, options) {
    const value = document.getElementById("statValue" + index);
    const label = document.getElementById("statLabel" + index);
    const unit = document.getElementById("statUnit" + index);
    const meta = document.getElementById("statMeta" + index);
    if (label) label.textContent = options.label;
    if (value) value.textContent = options.value;
    if (unit) unit.textContent = options.unit || "";
    if (meta) meta.textContent = options.meta || "";
  }

  function miniBarClass(marks) {
    if (marks >= 70) return "good";
    if (marks >= 55) return "";
    if (marks >= 40) return "warn";
    return "bad";
  }

  function chartUnavailable(canvasId, message) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const box = canvas.parentElement;
    if (box) {
      box.innerHTML = SPP.emptyState("No chart data yet", message || "Generate a few predictions to see this chart.", "chart");
    }
  }

  /* ------------------------------------------------------------------------
     Charts
     ------------------------------------------------------------------------ */
  function setupChartDefaults() {
    if (!window.Chart) return;
    Chart.defaults.font.family = "'Inter', 'Segoe UI', system-ui, sans-serif";
    Chart.defaults.font.size = 11.5;
    Chart.defaults.color = "#64748b";
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
    Chart.defaults.plugins.legend.labels.boxWidth = 8;
    Chart.defaults.plugins.legend.labels.boxHeight = 8;
    Chart.defaults.plugins.legend.labels.padding = 16;
    Chart.defaults.plugins.tooltip.backgroundColor = "#0f172a";
    Chart.defaults.plugins.tooltip.padding = 11;
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
    Chart.defaults.plugins.tooltip.titleFont = { weight: "600", size: 12 };
    Chart.defaults.plugins.tooltip.bodyFont = { size: 12 };
  }

  function renderDepartmentChart(departments) {
    const canvas = document.getElementById("deptChart");
    if (!canvas) return;
    if (!window.Chart) {
      chartUnavailable("deptChart", "Chart.js could not be loaded.");
      return;
    }

    const hasData = departments.some((row) => row.avg_marks !== null && row.avg_marks !== undefined);
    if (!hasData) {
      chartUnavailable("deptChart", "No department estimates yet. Generate predictions to populate this chart.");
      return;
    }

    charts.department = new Chart(canvas, {
      type: "bar",
      data: {
        labels: departments.map((row) => row.department),
        datasets: [
          {
            label: "Avg predicted marks",
            data: departments.map((row) => row.avg_marks),
            backgroundColor: "rgba(37, 99, 235, 0.85)",
            hoverBackgroundColor: "#1d4ed8",
            borderRadius: 7,
            maxBarThickness: 30,
            borderSkipped: false,
          },
          {
            label: "Avg attendance",
            data: departments.map((row) => row.avg_attendance),
            backgroundColor: "rgba(147, 197, 253, 0.75)",
            hoverBackgroundColor: "#93c5fd",
            borderRadius: 7,
            maxBarThickness: 30,
            borderSkipped: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { position: "top", align: "end" },
          tooltip: {
            callbacks: {
              label(context) {
                const value = context.parsed.y;
                return " " + context.dataset.label + ": " + (value === null ? "No data" : number(value, 1));
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            max: 100,
            grid: { color: "#eef2f9" },
            border: { display: false },
            ticks: { stepSize: 25, callback: (value) => value + "%" },
          },
        },
      },
    });
  }

  function renderCategoryChart(categories) {
    const canvas = document.getElementById("categoryChart");
    if (!canvas) return;
    if (!window.Chart) {
      chartUnavailable("categoryChart", "Chart.js could not be loaded.");
      return;
    }

    const total = categories.reduce((sum, row) => sum + row.total, 0);
    if (!total) {
      chartUnavailable("categoryChart", "No estimates yet. Run a prediction to see the performance mix.");
      return;
    }

    const colors = {
      Excellent: "#10b981",
      Good: "#2563eb",
      Average: "#f59e0b",
      "Needs Improvement": "#ef4444",
    };

    charts.category = new Chart(canvas, {
      type: "doughnut",
      data: {
        labels: categories.map((row) => row.category),
        datasets: [
          {
            data: categories.map((row) => row.total),
            backgroundColor: categories.map((row) => colors[row.category] || "#94a3b8"),
            borderColor: "#ffffff",
            borderWidth: 3,
            hoverOffset: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "66%",
        plugins: {
          legend: { position: "bottom", labels: { padding: 14 } },
          tooltip: {
            callbacks: {
              label(context) {
                const value = context.parsed;
                const percentage = total ? Math.round((value / total) * 100) : 0;
                return " " + context.label + ": " + value + " (" + percentage + "%)";
              },
            },
          },
        },
      },
    });
  }

  function renderScatterChart(points) {
    const canvas = document.getElementById("scatterChart");
    if (!canvas) return;
    if (!window.Chart) {
      chartUnavailable("scatterChart", "Chart.js could not be loaded.");
      return;
    }
    if (!points.length) {
      chartUnavailable("scatterChart", "No estimates yet. Generate predictions to compare attendance and marks.");
      return;
    }

    charts.scatter = new Chart(canvas, {
      type: "scatter",
      data: {
        datasets: [
          {
            label: "Students",
            data: points.map((row) => ({
              x: row.attendance,
              y: row.predicted_marks,
              name: row.name,
              register: row.register_number,
              grade: row.grade,
            })),
            backgroundColor: "rgba(37, 99, 235, 0.55)",
            borderColor: "#1d4ed8",
            borderWidth: 1,
            pointRadius: 5.5,
            pointHoverRadius: 8,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label(context) {
                const point = context.raw;
                return [
                  point.name + " (" + point.register + ")",
                  "Attendance: " + point.x + "%",
                  "Predicted: " + point.y + " marks",
                ];
              },
            },
          },
        },
        scales: {
          x: {
            min: 0,
            max: 100,
            title: { display: true, text: "Attendance (%)", font: { size: 11 } },
            grid: { color: "#eef2f9" },
            border: { display: false },
          },
          y: {
            min: 0,
            max: 100,
            title: { display: true, text: "Predicted marks", font: { size: 11 } },
            grid: { color: "#eef2f9" },
            border: { display: false },
          },
        },
      },
    });
  }

  function renderTrendChart(trend) {
    const canvas = document.getElementById("trendChart");
    if (!canvas) return;
    if (!window.Chart) {
      chartUnavailable("trendChart", "Chart.js could not be loaded.");
      return;
    }
    if (!trend.some((row) => row.avg_marks !== null)) {
      chartUnavailable("trendChart", "No estimates in the last 7 days yet.");
      return;
    }

    const context = canvas.getContext("2d");
    const gradient = context.createLinearGradient(0, 0, 0, 280);
    gradient.addColorStop(0, "rgba(37, 99, 235, 0.22)");
    gradient.addColorStop(1, "rgba(37, 99, 235, 0)");

    charts.trend = new Chart(canvas, {
      type: "line",
      data: {
        labels: trend.map((row) => SPP.formatShortDate(row.day)),
        datasets: [
          {
            label: "Average predicted marks",
            data: trend.map((row) => row.avg_marks),
            borderColor: "#2563eb",
            backgroundColor: gradient,
            borderWidth: 2.5,
            fill: true,
            tension: 0.38,
            spanGaps: true,
            pointBackgroundColor: "#ffffff",
            pointBorderColor: "#2563eb",
            pointBorderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label(context) {
                const value = context.parsed.y;
                return value === null ? " No predictions" : " Avg: " + number(value, 1) + " marks";
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
          },
          y: {
            suggestedMin: 40,
            suggestedMax: 100,
            grid: { color: "#eef2f9" },
            border: { display: false },
            ticks: { stepSize: 15 },
          },
        },
      },
    });
  }

  /* ------------------------------------------------------------------------
     Tables and lists
     ------------------------------------------------------------------------ */
  function renderRecent(rows) {
    const body = document.getElementById("recentTableBody");
    if (!body) return;

    if (!rows.length) {
      body.innerHTML =
        '<tr><td colspan="5">' +
        SPP.emptyState("No predictions yet", "Generate the first estimate to see it here.", "sparkles") +
        "</td></tr>";
      return;
    }

    body.innerHTML = rows
      .map((row) => {
        const marks = Number(row.predicted_marks);
        return (
          '<tr data-student="' +
          row.student_id +
          '" style="cursor:pointer">' +
          '<td><div class="cell-user"><div class="avatar sm">' +
          SPP.escapeHtml(SPP.initials(row.student_name)) +
          '</div><div class="cell-user-text"><strong>' +
          SPP.escapeHtml(row.student_name) +
          "</strong><span>" +
          SPP.escapeHtml(row.register_number) +
          "</span></div></div></td>" +
          '<td class="hide-sm"><span class="badge badge-slate">' +
          SPP.escapeHtml(row.department) +
          "</span></td>" +
          '<td><div class="score-cell"><strong>' +
          marks.toFixed(1) +
          '</strong><div class="mini-bar"><span class="' +
          miniBarClass(marks) +
          '" style="width:' +
          Math.max(4, Math.min(100, marks)) +
          '%"></span></div></div></td>' +
          '<td><span class="badge ' +
          SPP.gradeClass(row.grade) +
          '">' +
          SPP.escapeHtml(row.grade) +
          "</span></td>" +
          '<td class="hide-sm mono">' +
          SPP.formatShortDate(row.created_at) +
          "</td></tr>"
        );
      })
      .join("");

    body.querySelectorAll("tr[data-student]").forEach((row) => {
      row.addEventListener("click", () => {
        window.location.href = "prediction.html?student=" + row.dataset.student;
      });
    });
  }

  function renderTopPerformers(rows) {
    const container = document.getElementById("topPerformers");
    if (!container) return;

    if (!rows.length) {
      container.innerHTML = SPP.emptyState("No top performers yet", "Predictions will rank students here.", "award");
      return;
    }

    container.innerHTML =
      '<div class="top-list">' +
      rows
        .map(
          (row, index) =>
            '<div class="top-item"><div class="rank r' +
            (index + 1) +
            '">' +
            (index + 1) +
            '</div><div class="top-item-body"><strong>' +
            SPP.escapeHtml(row.name) +
            "</strong><span>" +
            SPP.escapeHtml(row.department) +
            " &middot; " +
            SPP.escapeHtml(row.register_number) +
            '</span></div><div class="top-score"><strong>' +
            Number(row.predicted_marks).toFixed(1) +
            "</strong><span>" +
            SPP.escapeHtml(row.grade) +
            " grade</span></div></div>"
        )
        .join("") +
      "</div>";
  }

  /* ------------------------------------------------------------------------
     Load
     ------------------------------------------------------------------------ */
  async function load() {
    setupChartDefaults();

    let data;
    try {
      data = await SPP.api("/api/dashboard/stats");
    } catch (error) {
      SPP.toast(error.message, "error", "Could not load dashboard");
      document.querySelectorAll(".loading-overlay").forEach((element) => element.remove());
      renderRecent([]);
      renderTopPerformers([]);
      return;
    }

    const stats = data.stats;

    if (isAdmin) {
      setStat(1, {
        label: "Total students",
        value: integer(stats.total_students),
        meta: stats.predicted_students + " with predictions",
      });
      setStat(2, {
        label: "Average marks",
        value: stats.average_marks === null ? "—" : number(stats.average_marks, 1),
        unit: stats.average_marks === null ? "" : "/100",
        meta: "Based on latest estimates",
      });
      setStat(3, {
        label: "Average attendance",
        value: stats.average_attendance === null ? "—" : number(stats.average_attendance, 0),
        unit: stats.average_attendance === null ? "" : "%",
        meta: "From latest predictions",
      });
      setStat(4, {
        label: "Predictions made",
        value: integer(stats.total_predictions),
        meta:
          stats.pass_rate === null
            ? "No estimates yet"
            : stats.pass_rate + "% predicted pass rate",
      });
    } else {
      setStat(1, {
        label: "Predictions made",
        value: integer(stats.total_predictions),
        meta: "Your saved prediction history",
      });
      setStat(2, {
        label: "Latest estimate",
        value: stats.latest_marks === null ? "—" : number(stats.latest_marks, 1),
        unit: stats.latest_marks === null ? "" : "/100",
        meta: "From your most recent prediction",
      });
      setStat(3, {
        label: "Average attendance",
        value: stats.average_attendance === null ? "—" : number(stats.average_attendance, 0),
        unit: stats.average_attendance === null ? "" : "%",
        meta: "Across your predictions",
      });
      setStat(4, {
        label: "Study hours / day",
        value: stats.average_study_hours === null ? "—" : number(stats.average_study_hours, 1),
        unit: stats.average_study_hours === null ? "" : "h",
        meta: "Across your predictions",
      });

      const trendSubtitle = document.getElementById("trendSubtitle");
      if (trendSubtitle) trendSubtitle.textContent = "Your average estimate over the last 7 days";
    }

    renderDepartmentChart(data.departments || []);
    renderCategoryChart(data.categories || []);
    renderScatterChart(data.scatter || []);
    renderTrendChart(data.trend || []);
    renderRecent(data.recent || []);
    renderTopPerformers(data.top_performers || []);
  }

  load();
})();
