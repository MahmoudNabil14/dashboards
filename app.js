(function () {
  const grid = document.getElementById("grid");
  const homeView = document.getElementById("homeView");
  const viewerView = document.getElementById("viewerView");
  const viewerFrame = document.getElementById("viewerFrame");
  const viewerTitle = document.getElementById("viewerTitle");
  const backBtn = document.getElementById("backBtn");
  const siteFooter = document.getElementById("siteFooter");
  const adminBar = document.getElementById("adminBar");
  const signOutBtn = document.getElementById("signOutBtn");
  const loginDialog = document.getElementById("loginDialog");
  const loginForm = document.getElementById("loginForm");
  const loginError = document.getElementById("loginError");
  const loginSubmit = document.getElementById("loginSubmit");
  const loginCancel = document.getElementById("loginCancel");

  const ADMIN_ROUTE = "#admin";
  const SESSION_KEY = "sl-admin-dashboards";
  const publicDashboards = (window.DASHBOARDS || []).filter((d) => d.link);
  let dashboards = publicDashboards;

  // ---------- storage (best effort: private windows may block it) ----------
  function readSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }
  function writeSession(value) {
    try {
      if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  // ---------- admin vault ----------
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function unlockVault(email, password) {
    const vault = window.ADMIN_VAULT;
    if (!vault || !window.crypto || !crypto.subtle) throw new Error("unsupported");
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey(
      "raw",
      enc.encode(email.trim().toLowerCase() + ":" + password),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    const key = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: b64(vault.salt), iterations: vault.iter, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
    // Wrong email or password makes AES-GCM decryption throw.
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64(vault.iv) },
      key,
      b64(vault.data)
    );
    return JSON.parse(new TextDecoder().decode(plain));
  }

  function setAdmin(extra) {
    const isAdmin = Array.isArray(extra);
    dashboards = isAdmin
      ? publicDashboards.concat(extra.filter((d) => d.link))
      : publicDashboards;
    adminBar.classList.toggle("hidden", !isAdmin);
    renderGrid();
  }

  // ---------- views ----------
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);
  }

  function renderGrid() {
    grid.innerHTML = dashboards
      .map(
        (d, i) => `
      <article class="card" style="animation-delay:${i * 0.04}s">
        <h2>${escapeHtml(d.name)}</h2>
        <button type="button" class="btn" data-id="${d.id}">
          Open dashboard
        </button>
      </article>
    `
      )
      .join("");
  }

  function showHome() {
    homeView.classList.remove("hidden");
    viewerView.classList.add("hidden");
    backBtn.classList.add("hidden");
    siteFooter.classList.remove("hidden");
    document.body.classList.remove("viewer-open");
    viewerFrame.src = "about:blank";
    document.title = "silk links — Dashboards";
  }

  function openDashboard(dashboard) {
    viewerTitle.textContent = dashboard.name;
    viewerFrame.src = dashboard.link;
    homeView.classList.add("hidden");
    viewerView.classList.remove("hidden");
    backBtn.classList.remove("hidden");
    siteFooter.classList.add("hidden");
    document.body.classList.add("viewer-open");
    document.title = dashboard.name + " — silk links";
    window.scrollTo(0, 0);
  }

  // ---------- hidden admin sign-in (reachable only at #admin) ----------
  function clearAdminRoute() {
    if (location.hash === ADMIN_ROUTE) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function openLogin() {
    if (Array.isArray(readSession())) {
      clearAdminRoute();
      return;
    }
    loginError.textContent = "";
    loginForm.reset();
    loginDialog.classList.remove("hidden");
    loginForm.elements.email.focus();
  }

  function closeLogin() {
    loginDialog.classList.add("hidden");
    clearAdminRoute();
  }

  function checkRoute() {
    if (location.hash === ADMIN_ROUTE) openLogin();
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = loginForm.elements.email.value;
    const password = loginForm.elements.password.value;
    loginError.textContent = "";
    loginSubmit.disabled = true;
    loginSubmit.textContent = "Signing in…";
    try {
      const extra = await unlockVault(email, password);
      writeSession(extra);
      setAdmin(extra);
      closeLogin();
    } catch (err) {
      loginError.textContent =
        err && err.message === "unsupported"
          ? "This browser can't sign in here. Try a current browser over https."
          : "Wrong email or password.";
    } finally {
      loginSubmit.disabled = false;
      loginSubmit.textContent = "Sign in";
    }
  });

  loginCancel.addEventListener("click", closeLogin);
  loginDialog.addEventListener("click", (e) => {
    if (e.target === loginDialog) closeLogin();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !loginDialog.classList.contains("hidden")) closeLogin();
  });

  signOutBtn.addEventListener("click", () => {
    writeSession(null);
    setAdmin(null);
    showHome();
  });

  grid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-id]");
    if (!btn) return;
    const dashboard = dashboards.find((d) => String(d.id) === btn.dataset.id);
    if (dashboard) openDashboard(dashboard);
  });

  backBtn.addEventListener("click", showHome);
  window.addEventListener("hashchange", checkRoute);

  setAdmin(readSession());
  checkRoute();
})();
