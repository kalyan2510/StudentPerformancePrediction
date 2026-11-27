/* ==========================================================================
   config.js - frontend configuration
   ==========================================================================

   DEMO MODE (default)
   -------------------
   The website in docs/ is plain HTML, CSS and JavaScript. GitHub Pages can
   only host these static files - it cannot run Python, FastAPI or
   Scikit-learn. This project therefore runs entirely in the browser:

     - Login, student management and prediction history use localStorage.
     - Predictions use a transparent JavaScript demo calculation.
     - Charts use the Chart.js file bundled in docs/assets/vendor/.
     - No network requests are made to localhost or any Python service.

   Everything is powered by docs/demo-data.js. The original Python backend is
   kept in backend/ for future use, but the GitHub Pages site never calls it.

   API_BASE_URL
   ------------
   Leave this empty. It is only kept so an optional future deployment could
   point at a real API. With DEMO_MODE: true the value is ignored and no
   fetch() requests are made.
   ========================================================================== */

window.SPP_CONFIG = {
  DEMO_MODE: true,
  API_BASE_URL: "",
};
