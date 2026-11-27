/* ==========================================================================
   config.js - frontend configuration
   ==========================================================================

   This is the ONLY file you normally need to edit to connect the static
   frontend to the Python backend.

   HOW IT WORKS
   ------------
   The website in docs/ is plain HTML, CSS and JavaScript. GitHub Pages can
   only host these static files - it CANNOT run Python, FastAPI or
   Scikit-learn. The backend must be deployed somewhere else (Render,
   Railway, Fly.io, PythonAnywhere, a college server, etc.) and this file
   tells the browser where that backend lives.

   LOCAL DEVELOPMENT (leave the value empty)
   -----------------------------------------
   When you run the FastAPI server locally, it serves this docs/ folder at
   http://127.0.0.1:8000 . Because the page and the API share the same
   address, an empty string is correct:

       API_BASE_URL: ""

   GITHUB PAGES / PRODUCTION
   -------------------------
   After you deploy the backend, put its public URL here, with NO trailing
   slash. For example:

       API_BASE_URL: "https://student-performance-api.onrender.com"

   Then commit and push this file. Reload the GitHub Pages site and the
   login, dashboard, student management and prediction pages will talk to
   your deployed backend.

   IMPORTANT
   ---------
   - Never put a secret key, password or API token in this file. Everything
     in docs/ is public.
   - If the URL is empty and the site is opened from GitHub Pages, the
     frontend shows a friendly "backend not connected" message instead of
     crashing.
   - Opening the HTML files directly from disk (file://) automatically uses
     http://127.0.0.1:8000 for local testing.
   ========================================================================== */

window.SPP_CONFIG = {
  /* Example: "https://your-backend-name.onrender.com" */
  API_BASE_URL: "",
};
