(() => {
  const config = window.DOReenTechConfig || {};
  const baseUrl = (config.supabaseUrl || "").replace(/\/$/, "");
  const anonKey = config.supabaseAnonKey || "";
  const sessionKey = "doreen-tech-session-v1";
  const state = { session: null, profile: null, courses: [], progress: new Set(), view: "browse", courseId: null, lessonId: null, authMode: "signin", search: "" };
  const main = document.querySelector("#main-view");
  const notice = document.querySelector("#notice");
  const dialog = document.querySelector("#auth-dialog");
  let noticeTimer;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }
  function button(text, action, className = "button button-soft", dataset = {}) {
    const node = el("button", className, text);
    node.type = "button";
    node.dataset.action = action;
    Object.entries(dataset).forEach(([key, value]) => { node.dataset[key] = value; });
    return node;
  }
  function setNotice(message, isError = false) {
    clearTimeout(noticeTimer);
    notice.textContent = message;
    notice.classList.toggle("error", isError);
    notice.hidden = false;
    noticeTimer = setTimeout(() => { notice.hidden = true; }, 5500);
  }
  function requireConfig() {
    if (!baseUrl || !anonKey) throw new Error("Add your Supabase project URL and anon key to config.js to connect the app.");
  }
  function authHeaders() {
    return { apikey: anonKey, Authorization: `Bearer ${state.session?.access_token || anonKey}` };
  }
  async function rest(path, method = "GET", body = null, prefer = "") {
    requireConfig();
    const headers = { ...authHeaders(), Accept: "application/json" };
    if (body !== null) headers["Content-Type"] = "application/json";
    if (prefer) headers.Prefer = prefer;
    const response = await fetch(`${baseUrl}/rest/v1/${path}`, { method, headers, body: body === null ? undefined : JSON.stringify(body) });
    const raw = await response.text();
    if (!response.ok) throw new Error(parseError(raw, "Database request failed."));
    return raw ? JSON.parse(raw) : null;
  }
  async function authRequest(path, body) {
    requireConfig();
    const response = await fetch(`${baseUrl}/auth/v1/${path}`, { method: "POST", headers: { apikey: anonKey, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const raw = await response.text();
    if (!response.ok) throw new Error(parseError(raw, "Authentication failed."));
    return raw ? JSON.parse(raw) : {};
  }
  function parseError(raw, fallback) {
    try { const data = JSON.parse(raw); return data.msg || data.message || data.error_description || data.error || fallback; }
    catch { return fallback; }
  }
  function saveSession(session) {
    state.session = session;
    if (session) localStorage.setItem(sessionKey, JSON.stringify(session));
    else localStorage.removeItem(sessionKey);
  }
  async function restoreSession() {
    const raw = localStorage.getItem(sessionKey);
    if (!raw) return;
    let saved;
    try { saved = JSON.parse(raw); } catch { localStorage.removeItem(sessionKey); return; }
    if (!saved?.access_token) return;
    if (saved.expires_at && saved.expires_at * 1000 < Date.now() + 30000 && saved.refresh_token) {
      try {
        const refreshed = await authRequest("token?grant_type=refresh_token", { refresh_token: saved.refresh_token });
        saveSession({ ...refreshed, expires_at: Math.floor(Date.now() / 1000) + (refreshed.expires_in || 3600) });
        return;
      } catch { saveSession(null); return; }
    }
    state.session = saved;
  }
  async function loadData() {
    const nested = await rest("courses?select=id,title,slug,description,category,level,duration_minutes,is_published,created_at,lessons(id,title,content,position)&order=created_at.desc");
    state.courses = (nested || []).map(course => ({ ...course, lessons: (course.lessons || []).sort((a, b) => a.position - b.position) }));
    if (state.session) {
      const profiles = await rest(`profiles?select=id,display_name,role&id=eq.${encodeURIComponent(state.session.user.id)}&limit=1`);
      state.profile = profiles?.[0] || null;
      const completed = await rest("progress?select=lesson_id");
      state.progress = new Set((completed || []).map(item => item.lesson_id));
    } else {
      state.profile = null;
      state.progress = new Set();
    }
    updateHeader();
    render();
  }
  function updateHeader() {
    const actions = document.querySelector("#account-actions");
    actions.replaceChildren();
    if (state.session) {
      const identity = el("span", "signed-in-name", state.profile?.display_name || state.session.user.email);
      identity.style.cssText = "font-size:12px;color:#6d788a;max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
      actions.append(identity, button("Sign out", "signout", "button button-quiet"));
      document.querySelector("#learning-nav").hidden = false;
      document.querySelector("#manage-nav").hidden = state.profile?.role !== "manager";
    } else {
      actions.append(button("Sign in", "open-auth", "button button-quiet"), button("Create account", "open-auth", "button button-primary"));
      document.querySelector("#learning-nav").hidden = true;
      document.querySelector("#manage-nav").hidden = true;
    }
    document.querySelectorAll(".nav-link").forEach(link => link.classList.toggle("active", link.dataset.action === state.view || (state.view === "course" || state.view === "lesson") && link.dataset.action === "browse"));
  }
  function render() {
    updateHeader();
    main.replaceChildren();
    if (!baseUrl || !anonKey) { renderSetup(); return; }
    if (state.view === "course") return renderCourse();
    if (state.view === "lesson") return renderLesson();
    if (state.view === "learning") return renderLearning();
    if (state.view === "manage") return renderManager();
    renderBrowse();
  }
  function renderSetup() {
    const box = el("section", "setup-state");
    box.append(el("span", "eyebrow", "ONE QUICK SETUP"), el("h2", "Connect your course platform"), el("p", "Add your Supabase project URL and browser-safe anon key to config.js, then reload. Setup steps and the database schema are in the README."));
    main.append(box);
  }
  function renderBrowse() {
    const hero = el("section", "hero");
    const content = el("div", "hero-content");
    content.append(el("span", "eyebrow", "LEARN SOMETHING THAT MOVES YOU FORWARD"), el("h1", "Build skills.
Open doors."), el("p", "Free, practical courses to help you get started with coding and technology — one clear lesson at a time."));
    content.append(button(state.session ? "Continue learning" : "Explore courses", state.session ? "learning" : "catalog", "button button-primary"));
    const meta = el("div", "hero-meta");
    [["100%", "Free to learn"], ["Learn", "at your own pace"], ["Progress", "saved to your account"]].forEach(([strong, label]) => { const item = el("span"); item.append(el("strong", "", strong), document.createTextNode(label)); meta.append(item); });
    content.append(meta); hero.append(content); main.append(hero);
    const heading = el("div", "section-heading");
    const title = el("div"); title.append(el("h2", "", "Start with a course"), el("p", "", "Small steps, useful skills, and no cost to get started."));
    const search = document.createElement("input"); search.type = "search"; search.className = "search-box"; search.placeholder = "Search courses"; search.value = state.search; search.setAttribute("aria-label", "Search courses"); search.addEventListener("input", () => { state.search = search.value; drawCourseGrid(grid); });
    heading.append(title, search); main.append(heading);
    const grid = el("div", "course-grid"); main.append(grid); drawCourseGrid(grid);
  }
  function courseTone(index) { return ["", "green", "orange", "pink"][index % 4]; }
  function drawCourseGrid(grid) {
    grid.replaceChildren();
    const term = state.search.trim().toLowerCase();
    const filtered = state.courses.filter(c => !term || `${c.title} ${c.description} ${c.category}`.toLowerCase().includes(term));
    if (!filtered.length) { const empty = el("div", "empty-state"); empty.append(el("h2", "", term ? "No matching courses" : "Courses are on their way"), el("p", "", term ? "Try a different search term." : "New free courses will appear here soon.")); grid.append(empty); return; }
    filtered.forEach((course, index) => {
      const card = el("article", "course-card"); card.tabIndex = 0; card.setAttribute("role", "button"); card.setAttribute("aria-label", `Open ${course.title}`);
      const art = el("div", `course-art ${courseTone(index)}`); art.append(el("span", "", course.category?.toUpperCase().slice(0, 3) || "DEV"), el("span", "", "DOREEN TECH"));
      const tags = el("div", "tag-row"); tags.append(el("span", "tag", course.level || "Beginner"), el("span", "tag", `${course.lessons.length} lessons`));
      card.append(art, tags, el("h3", "", course.title), el("p", "", course.description || "A practical introduction with clear, beginner-friendly lessons."));
      const foot = el("div", "card-meta"); foot.append(el("span", "", course.category || "Technology"), el("span", "", `${course.duration_minutes || course.lessons.length * 10} min`)); card.append(foot);
      card.addEventListener("click", () => openCourse(course.id)); card.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openCourse(course.id); } }); grid.append(card);
    });
  }
  function progressFor(course) {
    const total = course.lessons.length;
    const completed = course.lessons.filter(lesson => state.progress.has(lesson.id)).length;
    return { total, completed, percent: total ? Math.round(completed / total * 100) : 0 };
  }
  function openCourse(id) { state.courseId = id; state.view = "course"; render(); window.scrollTo(0, 0); }
  function renderCourse() {
    const course = state.courses.find(item => item.id === state.courseId);
    if (!course) { state.view = "browse"; renderBrowse(); return; }
    main.append(button("← All courses", "browse", "back-link"));
    const layout = el("div", "course-detail");
    const detail = el("section", "detail-panel");
    const tags = el("div", "tag-row"); tags.append(el("span", "tag", course.category || "Technology"), el("span", "tag", course.level || "Beginner"));
    detail.append(tags, el("h1", "", course.title), el("p", "", course.description || "Learn through practical lessons and examples."));
    detail.append(el("p", "", `${course.lessons.length} lessons · ${course.duration_minutes || course.lessons.length * 10} minutes · Free`));
    if (state.session) { const p = progressFor(course); detail.append(el("div", "progress-label", `${p.completed} of ${p.total} lessons completed`)); const track = el("div", "progress-track"); const fill = el("div", "progress-fill"); fill.style.width = `${p.percent}%`; track.append(fill); detail.append(track); }
    const lessonsBox = el("section", "lesson-panel"); lessonsBox.append(el("h2", "", "Course lessons"));
    if (!course.lessons.length) lessonsBox.append(el("p", "", "Lessons will be added soon."));
    course.lessons.forEach((lesson, index) => {
      const row = el("div", `lesson-row${state.progress.has(lesson.id) ? " done" : ""}`);
      row.append(el("span", "lesson-number", state.progress.has(lesson.id) ? "✓" : String(index + 1)), el("span", "lesson-title", lesson.title), button("Open", "lesson", "lesson-open", { lessonId: lesson.id })); lessonsBox.append(row);
    });
    layout.append(detail, lessonsBox); main.append(layout);
  }
  function renderLesson() {
    const course = state.courses.find(item => item.id === state.courseId);
    const lesson = course?.lessons.find(item => item.id === state.lessonId);
    if (!course || !lesson) { state.view = "browse"; renderBrowse(); return; }
    main.append(button(`← ${course.title}`, "course", "back-link"));
    const layout = el("div", "lesson-layout");
    const article = el("article", "lesson-content");
    article.append(el("span", "eyebrow", `${course.title} · LESSON ${course.lessons.indexOf(lesson) + 1}`), el("h1", "", lesson.title), el("div", "lesson-body", lesson.content || "Your lesson content will appear here."));
    const completed = state.progress.has(lesson.id);
    const mark = button(completed ? "Lesson complete ✓" : "Mark lesson complete", "complete", completed ? "button button-soft" : "button button-primary");
    if (!state.session) { mark.textContent = "Sign in to save progress"; mark.dataset.action = "open-auth"; }
    mark.style.marginTop = "28px"; article.append(mark);
    const aside = el("aside", "lesson-outline"); aside.append(el("h2", "", "In this course"));
    course.lessons.forEach((item, index) => { const row = el("div", `lesson-row${state.progress.has(item.id) ? " done" : ""}`); row.append(el("span", "lesson-number", state.progress.has(item.id) ? "✓" : String(index + 1)), el("span", "lesson-title", item.title), button(item.id === lesson.id ? "Here" : "Open", "lesson", "lesson-open", { lessonId: item.id })); aside.append(row); });
    layout.append(article, aside); main.append(layout);
  }
  function renderLearning() {
    main.append(el("h1", "page-title", "My learning"), el("p", "page-intro", "Your courses and saved lesson progress, ready whenever you are."));
    if (!state.session) { const empty = el("section", "empty-state"); empty.append(el("h2", "", "Sign in to see your learning"), el("p", "", "Create a free account to keep your progress across devices."), button("Sign in or create account", "open-auth", "button button-primary")); main.append(empty); return; }
    const active = state.courses.filter(course => course.lessons.some(lesson => state.progress.has(lesson.id)));
    if (!active.length) { const empty = el("section", "empty-state"); empty.append(el("h2", "", "Your learning journey starts here"), el("p", "", "Choose a course and complete a lesson. Your progress will show up here."), button("Explore courses", "browse", "button button-primary")); main.append(empty); return; }
    const grid = el("div", "course-grid");
    active.forEach(course => {
      const p = progressFor(course); const card = el("article", "course-card"); card.append(el("div", "course-art green", course.category?.toUpperCase().slice(0, 3) || "DEV"), el("h3", "", course.title), el("p", "", course.description || "Continue where you left off."));
      const label = el("div", "progress-label"); label.append(el("span", "", `${p.completed} of ${p.total} lessons`), el("span", "", `${p.percent}%`));
      const track = el("div", "progress-track"); const fill = el("div", "progress-fill"); fill.style.width = `${p.percent}%`; track.append(fill); card.append(label, track, button(p.percent === 100 ? "Review course" : "Continue course", "open-course", "button button-soft", { courseId: course.id })); card.addEventListener("click", event => { if (!event.target.closest("button")) openCourse(course.id); }); grid.append(card);
    }); main.append(grid);
  }
  function field(labelText, name, value = "", type = "text", placeholder = "") {
    const label = el("label", "", labelText); const input = document.createElement("input"); input.name = name; input.type = type; input.value = value || ""; input.placeholder = placeholder; input.required = name === "title" || name === "category"; label.append(input); return label;
  }
  function textareaField(labelText, name, value = "", placeholder = "") {
    const label = el("label", "", labelText); const area = document.createElement("textarea"); area.name = name; area.value = value || ""; area.placeholder = placeholder; area.required = name === "content"; label.append(area); return label;
  }
  function renderManager() {
    if (state.profile?.role !== "manager") { state.view = "browse"; renderBrowse(); setNotice("Course management is limited to authorized team members.", true); return; }
    const toolbar = el("div", "manager-toolbar"); const heading = el("div"); heading.append(el("h1", "page-title", "Course manager"), el("p", "page-intro", "Create courses and lessons for DOREEN TECH learners.")); toolbar.append(heading, button("New course", "new-course", "button button-primary")); main.append(toolbar);
    const grid = el("div", "manager-grid");
    const editor = el("section", "editor-panel"); editor.id = "course-editor"; editor.append(el("h2", "", "Course details"));
    const courseForm = document.createElement("form"); courseForm.id = "course-form"; courseForm.append(field("Course title", "title", "", "text", "e.g. JavaScript foundations"), field("Category", "category", "", "text", "e.g. Coding"));
    const levelLabel = el("label", "", "Level"); const level = document.createElement("select"); level.name = "level"; ["Beginner", "Intermediate", "Advanced", "All levels"].forEach(value => { const option = document.createElement("option"); option.value = value; option.textContent = value; level.append(option); }); levelLabel.append(level); courseForm.append(levelLabel);
    courseForm.append(field("Estimated duration (minutes)", "duration_minutes", "30", "number"), textareaField("Description", "description", "", "What will learners learn?"));
    const check = el("label", "check-row"); const published = document.createElement("input"); published.type = "checkbox"; published.name = "is_published"; published.checked = true; check.append(published, document.createTextNode("Published and visible to learners")); courseForm.append(check);
    const hidden = document.createElement("input"); hidden.type = "hidden"; hidden.name = "id"; courseForm.append(hidden);
    const actions = el("div", "form-actions"); const save = document.createElement("button"); save.type = "submit"; save.className = "button button-primary"; save.textContent = "Save course"; actions.append(save, button("Clear", "new-course", "button button-quiet")); courseForm.append(actions, el("div", "inline-status", "")); editor.append(courseForm);
    const lessonEditor = el("section", "editor-panel"); lessonEditor.style.marginTop = "18px"; lessonEditor.append(el("h2", "", "Add or edit a lesson"));
    const lessonForm = document.createElement("form"); lessonForm.id = "lesson-form";
    const courseLabel = el("label", "", "Course"); const courseSelect = document.createElement("select"); courseSelect.name = "course_id"; courseSelect.required = true;
    state.courses.forEach(course => { const option = document.createElement("option"); option.value = course.id; option.textContent = course.title; courseSelect.append(option); }); courseLabel.append(courseSelect);
    lessonForm.append(courseLabel, field("Lesson title", "title", "", "text", "e.g. Your first program"), textareaField("Lesson content", "content", "", "Write the lesson content here. Line breaks are preserved."));
    const lessonId = document.createElement("input"); lessonId.type = "hidden"; lessonId.name = "id"; lessonForm.append(lessonId);
    const lessonActions = el("div", "form-actions"); const addLesson = document.createElement("button"); addLesson.type = "submit"; addLesson.className = "button button-primary"; addLesson.textContent = "Save lesson"; lessonActions.append(addLesson, button("Clear", "clear-lesson", "button button-quiet")); lessonForm.append(lessonActions, el("div", "inline-status", "")); lessonEditor.append(lessonForm);
    const side = el("section", "manager-list"); side.append(el("h2", "", "Your courses"));
    if (!state.courses.length) side.append(el("p", "", "No courses yet. Add your first course using the form."));
    state.courses.forEach(course => {
      const item = el("div", "manager-course"); const head = el("div", "manager-course-head"); const title = el("div"); title.append(el("h3", "", course.title), el("p", "", `${course.is_published ? "Published" : "Draft"} · ${course.lessons.length} lessons`));
      const controls = el("div", "manager-actions"); controls.append(button("Edit", "edit-course", "button button-soft", { courseId: course.id }), button("Delete", "delete-course", "button button-danger", { courseId: course.id })); head.append(title, controls); item.append(head);
      course.lessons.forEach(lesson => { const row = el("div", "lesson-manager-row"); row.append(el("span", "", lesson.title), button("Edit", "edit-lesson", "", { courseId: course.id, lessonId: lesson.id }), button("Delete", "delete-lesson", "", { lessonId: lesson.id })); item.append(row); }); side.append(item);
    });
    grid.append(editor, side); main.append(grid);
    courseForm.addEventListener("submit", saveCourse); lessonForm.addEventListener("submit", saveLesson);
    courseSelect.addEventListener("change", () => { lessonId.value = ""; lessonForm.elements.title.value = ""; lessonForm.elements.content.value = ""; });
  }
  function formValues(form) { return Object.fromEntries(new FormData(form).entries()); }
  async function saveCourse(event) {
    event.preventDefault(); const form = event.currentTarget; const values = formValues(form); const id = values.id;
    const payload = { title: values.title.trim(), slug: slugify(values.title), category: values.category.trim(), level: values.level, duration_minutes: Math.max(1, Number(values.duration_minutes) || 30), description: values.description.trim(), is_published: form.elements.is_published.checked, updated_at: new Date().toISOString() };
    try {
      if (id) await rest(`courses?id=eq.${encodeURIComponent(id)}`, "PATCH", payload, "return=minimal");
      else await rest("courses", "POST", { ...payload, created_by: state.session.user.id }, "return=minimal");
      setNotice(id ? "Course updated." : "Course created."); await loadData(); state.view = "manage"; render();
    } catch (error) { form.querySelector(".inline-status").textContent = error.message; }
  }
  async function saveLesson(event) {
    event.preventDefault(); const form = event.currentTarget; const values = formValues(form); const course = state.courses.find(item => item.id === values.course_id); const existing = course?.lessons.find(item => item.id === values.id);
    const payload = { course_id: values.course_id, title: values.title.trim(), content: values.content.trim(), position: existing?.position ?? (course?.lessons.length || 0) + 1 };
    try {
      if (values.id) await rest(`lessons?id=eq.${encodeURIComponent(values.id)}`, "PATCH", payload, "return=minimal");
      else await rest("lessons", "POST", payload, "return=minimal");
      setNotice(values.id ? "Lesson updated." : "Lesson added."); await loadData(); state.view = "manage"; render();
    } catch (error) { form.querySelector(".inline-status").textContent = error.message; }
  }
  function slugify(text) { return text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `course-${Date.now()}`; }
  function newCourse() {
    const form = document.querySelector("#course-form"); if (!form) return;
    form.reset(); form.elements.id.value = ""; form.elements.duration_minutes.value = "30"; form.elements.is_published.checked = true; form.querySelector("button[type=submit]").textContent = "Save course";
  }
  function editCourse(id) {
    const course = state.courses.find(item => item.id === id); const form = document.querySelector("#course-form"); if (!course || !form) return;
    form.elements.title.value = course.title; form.elements.category.value = course.category || ""; form.elements.level.value = course.level || "Beginner"; form.elements.duration_minutes.value = course.duration_minutes || 30; form.elements.description.value = course.description || ""; form.elements.is_published.checked = course.is_published; form.elements.id.value = course.id; form.querySelector("button[type=submit]").textContent = "Update course"; form.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function editLesson(courseId, lessonId) {
    const course = state.courses.find(item => item.id === courseId); const lesson = course?.lessons.find(item => item.id === lessonId); const form = document.querySelector("#lesson-form");
    if (!lesson || !form) return; form.elements.course_id.value = courseId; form.elements.title.value = lesson.title; form.elements.content.value = lesson.content || ""; form.elements.id.value = lesson.id; form.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  async function removeRecord(table, id, label) {
    if (!window.confirm(`Delete this ${label}? This cannot be undone.`)) return;
    try { await rest(`${table}?id=eq.${encodeURIComponent(id)}`, "DELETE"); setNotice(`${label[0].toUpperCase()}${label.slice(1)} deleted.`); await loadData(); state.view = "manage"; render(); }
    catch (error) { setNotice(error.message, true); }
  }
  async function completeLesson() {
    if (!state.session) { openAuth(); return; }
    try {
      await rest("progress?on_conflict=user_id,lesson_id", "POST", { user_id: state.session.user.id, lesson_id: state.lessonId }, "resolution=merge-duplicates,return=minimal");
      state.progress.add(state.lessonId); setNotice("Progress saved — nice work!"); render();
    } catch (error) { setNotice(error.message, true); }
  }
  function openAuth(mode = "signin") {
    state.authMode = mode; updateAuthDialog(); if (!dialog.open) dialog.showModal();
  }
  function updateAuthDialog() {
    const signup = state.authMode === "signup";
    document.querySelector("#auth-title").textContent = signup ? "Create your account" : "Welcome back";
    document.querySelector("#auth-description").textContent = signup ? "Save your progress and learn at your own pace." : "Sign in to pick up where you left off.";
    document.querySelector("#name-field").hidden = !signup;
    document.querySelector("#name-field input").required = signup;
    document.querySelector("#auth-form [name=password]").autocomplete = signup ? "new-password" : "current-password";
    document.querySelector("#auth-submit").textContent = signup ? "Create free account" : "Sign in";
    document.querySelectorAll(".auth-tab").forEach(tab => tab.classList.toggle("selected", tab.dataset.mode === state.authMode));
  }
  async function submitAuth(event) {
    event.preventDefault(); const form = event.currentTarget; const values = formValues(form); const signup = state.authMode === "signup"; const submit = document.querySelector("#auth-submit"); submit.disabled = true;
    try {
      const data = signup
        ? await authRequest("signup", { email: values.email.trim(), password: values.password, data: { display_name: values.display_name.trim() } })
        : await authRequest("token?grant_type=password", { email: values.email.trim(), password: values.password });
      if (data.access_token) {
        saveSession({ ...data, expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600) });
        dialog.close(); await loadData(); setNotice(signup ? "Account created. Welcome to DOREEN TECH!" : "You are signed in.");
      } else if (signup) {
        dialog.close(); setNotice("Check your email to confirm your account, then sign in.");
      } else {
        throw new Error("Sign-in succeeded without a session. Check your Supabase Auth configuration.");
      }
    } catch (error) { setNotice(error.message, true); }
    finally { submit.disabled = false; }
  }
  async function signOut() { saveSession(null); state.profile = null; state.progress.clear(); state.view = "browse"; await loadData(); setNotice("You are signed out."); }
  document.body.addEventListener("click", async event => {
    const target = event.target.closest("[data-action]"); if (!target) return;
    const action = target.dataset.action;
    if (action === "browse" || action === "catalog") { state.view = "browse"; render(); window.scrollTo(0, 0); }
    else if (action === "learning") { state.view = "learning"; render(); }
    else if (action === "manage") { state.view = "manage"; render(); }
    else if (action === "open-auth") openAuth();
    else if (action === "close-auth") dialog.close();
    else if (action === "auth-mode") { state.authMode = target.dataset.mode; updateAuthDialog(); }
    else if (action === "signout") await signOut();
    else if (action === "course") { state.view = "course"; render(); }
    else if (action === "lesson") { state.lessonId = target.dataset.lessonId; state.view = "lesson"; render(); window.scrollTo(0, 0); }
    else if (action === "complete") await completeLesson();
    else if (action === "open-course") openCourse(target.dataset.courseId);
    else if (action === "new-course") newCourse();
    else if (action === "clear-lesson") { const form = document.querySelector("#lesson-form"); if (form) { form.reset(); form.elements.id.value = ""; } }
    else if (action === "edit-course") editCourse(target.dataset.courseId);
    else if (action === "edit-lesson") editLesson(target.dataset.courseId, target.dataset.lessonId);
    else if (action === "delete-course") await removeRecord("courses", target.dataset.courseId, "course");
    else if (action === "delete-lesson") await removeRecord("lessons", target.dataset.lessonId, "lesson");
  });
  document.querySelector("#auth-form").addEventListener("submit", submitAuth);
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });

  (async () => {
    if (!baseUrl || !anonKey) { render(); return; }
    try { await restoreSession(); await loadData(); }
    catch (error) { renderSetup(); setNotice(error.message, true); }
  })();
})();
