(function () {
  const $ = (id) => document.getElementById(id);
  const grid = $("grid");
  const gridStatus = $("gridStatus");
  const homeView = $("homeView");
  const viewerView = $("viewerView");
  const viewerFrame = $("viewerFrame");
  const viewerTitle = $("viewerTitle");
  const backBtn = $("backBtn");
  const siteFooter = $("siteFooter");
  const adminBar = $("adminBar");
  const addBtn = $("addBtn");
  const signOutBtn = $("signOutBtn");
  const loginDialog = $("loginDialog");
  const loginForm = $("loginForm");
  const loginError = $("loginError");
  const loginSubmit = $("loginSubmit");
  const editDialog = $("editDialog");
  const editForm = $("editForm");
  const editTitle = $("editTitle");
  const editError = $("editError");
  const editSave = $("editSave");
  const editDelete = $("editDelete");

  const ADMIN_ROUTE = "#admin";
  const TABLE = "portal_dashboards";
  const cfg = window.PORTAL_CONFIG || {};
  const SUPABASE_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js";
  const CACHE_KEY = "sl-dashboards-cache";
  const projectRef = (String(cfg.supabaseUrl).match(/https:\/\/([^.]+)\./) || [])[1];
  const AUTH_KEY = "sb-" + projectRef + "-auth-token";
  // The Supabase library is only needed for the admin. Visitors get the list with one
  // plain request, so the page doesn't wait for a large script to download first.
  let db = null;
  let dbLoading = null;

  function ensureDb() {
    if (db) return Promise.resolve(db);
    if (!dbLoading) {
      dbLoading = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = SUPABASE_JS;
        s.async = true;
        s.onload = () => {
          db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
          resolve(db);
        };
        s.onerror = () => {
          dbLoading = null;
          reject(new Error("load"));
        };
        document.head.appendChild(s);
      });
    }
    return dbLoading;
  }

  function storageGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function storageSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }

  let dashboards = [];
  let isAdmin = false;
  let editingId = null;

  // ---------- helpers ----------
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);
  }

  function setStatus(text) {
    gridStatus.textContent = text || "";
    gridStatus.classList.toggle("hidden", !text);
  }

  function sessionIsAdmin(session) {
    const meta = session && session.user && session.user.app_metadata;
    return !!meta && meta.portal_role === "admin";
  }

  // ---------- data ----------
  async function fetchPublic() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(
        cfg.supabaseUrl + "/rest/v1/" + TABLE +
          "?select=id,name,link,is_public,sort_order&order=sort_order.asc,id.asc",
        { headers: { apikey: cfg.supabaseKey }, signal: ctrl.signal }
      );
      if (!res.ok) throw new Error("http " + res.status);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function loadDashboards() {
    try {
      let data;
      if (isAdmin) {
        const r = await db
          .from(TABLE)
          .select("id, name, link, is_public, sort_order")
          .order("sort_order", { ascending: true })
          .order("id", { ascending: true });
        if (r.error) throw r.error;
        data = r.data;
      } else {
        data = await fetchPublic();
        storageSet(CACHE_KEY, JSON.stringify(data));
      }
      dashboards = data || [];
      renderGrid();
    } catch (e) {
      if (!dashboards.length) setStatus("Dashboards couldn't load. Refresh to try again.");
    }
  }

  // ---------- views ----------
  function renderGrid() {
    const shown = isAdmin ? dashboards : dashboards.filter((d) => d.link);
    setStatus(shown.length ? "" : "No dashboards yet.");
    grid.innerHTML = shown
      .map((d, i) => {
        const tags = isAdmin
          ? `<div class="card-tags">
              <span class="tag ${d.is_public ? "tag-public" : ""}">${d.is_public ? "Everyone" : "Admin only"}</span>
              ${d.link ? "" : '<span class="tag">No link yet</span>'}
            </div>`
          : "";
        const edit = isAdmin
          ? `<button type="button" class="btn btn-secondary" data-edit="${d.id}">Edit</button>`
          : "";
        const open = d.link
          ? `<button type="button" class="btn" data-id="${d.id}">Open dashboard</button>`
          : "";
        return `
      <article class="card" style="animation-delay:${i * 0.04}s">
        <h2>${escapeHtml(d.name)}</h2>
        ${tags}
        <div class="card-actions">${open}${edit}</div>
      </article>`;
      })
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

  // ---------- admin session ----------
  async function applySession(session) {
    isAdmin = sessionIsAdmin(session);
    adminBar.classList.toggle("hidden", !isAdmin);
    await loadDashboards();
  }

  // ---------- hidden admin sign-in (reachable only at #admin) ----------
  function clearAdminRoute() {
    if (location.hash === ADMIN_ROUTE) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function openDialog(el, focusEl) {
    el.classList.remove("hidden");
    if (focusEl) focusEl.focus();
  }

  function closeLogin() {
    loginDialog.classList.add("hidden");
    clearAdminRoute();
  }

  function checkRoute() {
    if (location.hash !== ADMIN_ROUTE) return;
    if (isAdmin) {
      clearAdminRoute();
      return;
    }
    loginError.textContent = "";
    loginForm.reset();
    openDialog(loginDialog, loginForm.elements.email);
    ensureDb().catch(() => {});
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.textContent = "";
    loginSubmit.disabled = true;
    loginSubmit.textContent = "Signing in…";
    try {
      await ensureDb();
    } catch (err) {
      loginSubmit.disabled = false;
      loginSubmit.textContent = "Sign in";
      loginError.textContent = "Can't reach the server. Check your connection.";
      return;
    }
    const { data, error } = await db.auth.signInWithPassword({
      email: loginForm.elements.email.value.trim(),
      password: loginForm.elements.password.value
    });
    loginSubmit.disabled = false;
    loginSubmit.textContent = "Sign in";
    if (error || !sessionIsAdmin(data && data.session)) {
      if (data && data.session) await db.auth.signOut();
      loginError.textContent = "Wrong email or password.";
      return;
    }
    closeLogin();
    await applySession(data.session);
  });

  $("loginCancel").addEventListener("click", closeLogin);

  signOutBtn.addEventListener("click", async () => {
    if (db) await db.auth.signOut();
    showHome();
    await applySession(null);
  });

  // ---------- add / edit / remove ----------
  function openEditor(dashboard) {
    editingId = dashboard ? dashboard.id : null;
    editTitle.textContent = dashboard ? "Edit dashboard" : "Add dashboard";
    editForm.reset();
    editForm.elements.name.value = dashboard ? dashboard.name : "";
    editForm.elements.link.value = dashboard && dashboard.link ? dashboard.link : "";
    editForm.elements.is_public.checked = dashboard ? dashboard.is_public : true;
    editDelete.classList.toggle("hidden", !dashboard);
    editError.textContent = "";
    openDialog(editDialog, editForm.elements.name);
  }

  function closeEditor() {
    editDialog.classList.add("hidden");
    editingId = null;
  }

  editForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = editForm.elements.name.value.trim();
    const link = editForm.elements.link.value.trim();
    if (!name) {
      editError.textContent = "Give the dashboard a name.";
      return;
    }
    if (link && !/^https:\/\//i.test(link)) {
      editError.textContent = "The link must start with https://";
      return;
    }
    const row = { name, link: link || null, is_public: editForm.elements.is_public.checked };
    editSave.disabled = true;
    editSave.textContent = "Saving…";
    let result;
    if (editingId == null) {
      const last = dashboards.reduce((m, d) => Math.max(m, d.sort_order || 0), 0);
      row.sort_order = last + 10;
      result = await db.from(TABLE).insert(row).select();
    } else {
      result = await db.from(TABLE).update(row).eq("id", editingId).select();
    }
    editSave.disabled = false;
    editSave.textContent = "Save";
    if (result.error || !result.data || !result.data.length) {
      editError.textContent = "Couldn't save. Sign in again at #admin and retry.";
      return;
    }
    closeEditor();
    await loadDashboards();
  });

  editDelete.addEventListener("click", async () => {
    if (editingId == null) return;
    if (editDelete.dataset.confirm !== "1") {
      editDelete.dataset.confirm = "1";
      editDelete.textContent = "Click again to remove";
      return;
    }
    editDelete.disabled = true;
    const { error } = await db.from(TABLE).delete().eq("id", editingId);
    editDelete.disabled = false;
    if (error) {
      editError.textContent = "Couldn't remove it. Try again.";
      return;
    }
    closeEditor();
    await loadDashboards();
  });

  $("editCancel").addEventListener("click", closeEditor);
  addBtn.addEventListener("click", () => openEditor(null));

  // Reset the two-step remove button whenever the editor opens.
  new MutationObserver(() => {
    if (!editDialog.classList.contains("hidden")) {
      editDelete.dataset.confirm = "";
      editDelete.textContent = "Remove";
    }
  }).observe(editDialog, { attributes: true, attributeFilter: ["class"] });

  // ---------- global events ----------
  [loginDialog, editDialog].forEach((el) =>
    el.addEventListener("click", (e) => {
      if (e.target !== el) return;
      el === loginDialog ? closeLogin() : closeEditor();
    })
  );

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!loginDialog.classList.contains("hidden")) closeLogin();
    if (!editDialog.classList.contains("hidden")) closeEditor();
  });

  grid.addEventListener("click", (e) => {
    const editBtn = e.target.closest("[data-edit]");
    if (editBtn) {
      const d = dashboards.find((x) => String(x.id) === editBtn.dataset.edit);
      if (d) openEditor(d);
      return;
    }
    const btn = e.target.closest("[data-id]");
    if (!btn) return;
    const dashboard = dashboards.find((d) => String(d.id) === btn.dataset.id);
    if (dashboard && dashboard.link) openDashboard(dashboard);
  });

  backBtn.addEventListener("click", showHome);
  window.addEventListener("hashchange", checkRoute);

  // ---------- start ----------
  (async function init() {
    // Show the last list this browser saw straight away, then refresh it.
    try {
      const cached = JSON.parse(storageGet(CACHE_KEY) || "null");
      if (Array.isArray(cached) && cached.length) {
        dashboards = cached;
        renderGrid();
      }
    } catch (e) {}

    let session = null;
    if (storageGet(AUTH_KEY)) {
      // This browser has signed in as admin before: restore that session.
      try {
        await ensureDb();
        const res = await db.auth.getSession();
        session = res.data && res.data.session;
        db.auth.onAuthStateChange((_event, s) => {
          if (sessionIsAdmin(s) !== isAdmin) applySession(s);
        });
      } catch (e) {}
    }
    await applySession(session);
    checkRoute();
  })();
})();
