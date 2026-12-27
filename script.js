(() => {
  "use strict";

  const STORAGE_KEY = "devpulse.data.v1";
  const VERSION = 1;
  const CATEGORIES = [
    "Programming Languages", "Web Development", "Data Structures & Algorithms",
    "Database", "Cloud & DevOps", "AI & Machine Learning", "Cybersecurity"
  ];
  const STATUSES = ["Planning", "In Progress", "Completed", "On Hold"];
  const PRIORITIES = ["Low", "Medium", "High"];
  const DEFAULT_STATE = {
    version: VERSION,
    preferences: { username: "", displayName: "", theme: "dark" },
    projects: [],
    skills: [],
    sessions: [],
    github: { profile: null, repos: [], fetchedAt: null, error: null }
  };
  let state;
  let activePage = "overview";
  let repoFilters = { query: "", language: "", sort: "updated" };
  let projectFilters = { query: "", status: "All", priority: "All" };
  let skillQuery = "";
  let productivityFilters = { from: "", to: "" };
  let contributionView = "year";
  let charts = [];

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const id = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const isoDate = date => {
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const todayString = () => isoDate(new Date());
  const formatDate = (date, options = { month: "short", day: "numeric", year: "numeric" }) =>
    date && !Number.isNaN(new Date(`${date}T12:00:00`).getTime())
      ? new Intl.DateTimeFormat(undefined, options).format(new Date(`${date}T12:00:00`)) : "—";
  const number = value => new Intl.NumberFormat().format(Number(value) || 0);
  const safeHttpsUrl = value => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  };
  const validDate = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00`);
    return !Number.isNaN(parsed.getTime()) && isoDate(parsed) === value;
  };

  function normalizeProject(project) {
    if (!project || typeof project.name !== "string" || !project.name.trim() || !STATUSES.includes(project.status)) return null;
    const progress = Number(project.progress);
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) return null;
    const startDate = validDate(project.startDate) ? project.startDate : "";
    let targetDate = validDate(project.targetDate) ? project.targetDate : "";
    if (startDate && targetDate && targetDate < startDate) targetDate = "";
    return {
      ...project, id: typeof project.id === "string" ? project.id : id(),
      name: project.name.trim().slice(0, 100),
      description: typeof project.description === "string" ? project.description.slice(0, 500) : "",
      technologies: typeof project.technologies === "string" ? project.technologies.slice(0, 200) : "",
      startDate, targetDate, priority: PRIORITIES.includes(project.priority) ? project.priority : "Medium",
      progress, createdAt: typeof project.createdAt === "string" ? project.createdAt : "",
      updatedAt: typeof project.updatedAt === "string" ? project.updatedAt : ""
    };
  }

  function normalizeSkill(skill) {
    if (!skill || typeof skill.name !== "string" || !skill.name.trim() || !CATEGORIES.includes(skill.category)) return null;
    const progress = Number(skill.progress);
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) return null;
    const completed = Boolean(skill.completed) || progress === 100;
    return {
      ...skill, id: typeof skill.id === "string" ? skill.id : id(),
      name: skill.name.trim().slice(0, 80),
      category: skill.category,
      goal: typeof skill.goal === "string" ? skill.goal.slice(0, 300) : "",
      progress: completed ? 100 : progress,
      completed,
      createdAt: typeof skill.createdAt === "string" ? skill.createdAt : "",
      updatedAt: typeof skill.updatedAt === "string" ? skill.updatedAt : ""
    };
  }

  function normalizeSession(session) {
    const duration = Number(session?.duration);
    if (!session || !validDate(session.date) || session.date > todayString() ||
      !Number.isInteger(duration) || duration < 1 || duration > 1440) return null;
    return {
      ...session, id: typeof session.id === "string" ? session.id : id(),
      date: session.date, duration,
      technology: typeof session.technology === "string" ? session.technology.slice(0, 80) : "",
      notes: typeof session.notes === "string" ? session.notes.slice(0, 400) : "",
      createdAt: typeof session.createdAt === "string" ? session.createdAt : ""
    };
  }

  function normalizeGithub(github) {
    const profile = github?.profile && typeof github.profile.login === "string" ? {
      ...github.profile,
      login: github.profile.login,
      name: typeof github.profile.name === "string" ? github.profile.name : "",
      bio: typeof github.profile.bio === "string" ? github.profile.bio : "",
      avatar_url: typeof github.profile.avatar_url === "string" ? github.profile.avatar_url : "",
      html_url: typeof github.profile.html_url === "string" ? github.profile.html_url : "",
      public_repos: Math.max(0, Number(github.profile.public_repos) || 0),
      followers: Math.max(0, Number(github.profile.followers) || 0),
      following: Math.max(0, Number(github.profile.following) || 0)
    } : null;
    const repos = Array.isArray(github?.repos) ? github.repos.filter(repo => repo && typeof repo.name === "string").map(repo => ({
      ...repo,
      name: repo.name.slice(0, 100),
      description: typeof repo.description === "string" ? repo.description : "",
      language: typeof repo.language === "string" ? repo.language : null,
      html_url: typeof repo.html_url === "string" ? repo.html_url : "",
      stargazers_count: Math.max(0, Number(repo.stargazers_count) || 0),
      forks_count: Math.max(0, Number(repo.forks_count) || 0),
      created_at: typeof repo.created_at === "string" ? repo.created_at : "",
      updated_at: typeof repo.updated_at === "string" ? repo.updated_at : ""
    })) : [];
    return {
      profile, repos,
      fetchedAt: typeof github?.fetchedAt === "string" ? github.fetchedAt : null,
      error: typeof github?.error === "string" ? github.error : null
    };
  }

  state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object") throw new Error("Saved data was not an object.");
      const projects = Array.isArray(saved.projects) ? saved.projects.map(normalizeProject).filter(Boolean) : [];
      const skills = Array.isArray(saved.skills) ? saved.skills.map(normalizeSkill).filter(Boolean) : [];
      const sessions = Array.isArray(saved.sessions) ? saved.sessions.map(normalizeSession).filter(Boolean) : [];
      if (projects.length !== (saved.projects || []).length || skills.length !== (saved.skills || []).length || sessions.length !== (saved.sessions || []).length) {
        console.warn("DevPulse ignored invalid saved records.");
        setTimeout(() => notify("Some invalid saved records were ignored; other workspace data was preserved.", "error"), 0);
      }
      return {
        ...structuredClone(DEFAULT_STATE),
        ...saved,
        version: VERSION,
        preferences: {
          ...DEFAULT_STATE.preferences,
          ...(saved.preferences || {}),
          username: typeof saved.preferences?.username === "string" ? saved.preferences.username.slice(0, 39) : "",
          displayName: typeof saved.preferences?.displayName === "string" ? saved.preferences.displayName.slice(0, 60) : "",
          theme: saved.preferences?.theme === "light" ? "light" : "dark"
        },
        projects, skills, sessions,
        github: normalizeGithub(saved.github)
      };
    } catch (error) {
      console.error("DevPulse could not read saved data:", error);
      setTimeout(() => notify("Saved data could not be read. A clean workspace has been opened; your stored value was not changed.", "error"), 0);
      return structuredClone(DEFAULT_STATE);
    }
  }

  function renderKeepingSearch(fieldId) {
    const oldInput = document.getElementById(fieldId);
    const selection = oldInput ? oldInput.selectionStart : null;
    render();
    const nextInput = document.getElementById(fieldId);
    if (nextInput) {
      nextInput.focus({ preventScroll: true });
      if (selection !== null) nextInput.setSelectionRange(selection, selection);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      updateChrome();
      return true;
    } catch (error) {
      console.error("DevPulse could not save data:", error);
      notify("Could not save data to this browser. Check available storage.", "error");
      return false;
    }
  }

  function notify(message, type = "success") {
    const region = $("#toast-region");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    region.append(toast);
    setTimeout(() => toast.remove(), 4200);
  }

  function updateChrome() {
    $("#project-count").textContent = state.projects.length;
    const profile = state.github.profile;
    const avatar = $("#top-avatar");
    const avatarUrl = safeHttpsUrl(profile?.avatar_url);
    if (avatarUrl) {
      avatar.src = avatarUrl;
      avatar.hidden = false;
      $("#top-initials").hidden = true;
    } else {
      avatar.hidden = true;
      $("#top-initials").hidden = false;
      $("#top-initials").textContent = (state.preferences.displayName || "DP").slice(0, 2).toUpperCase();
    }
    document.body.classList.toggle("light-theme", state.preferences.theme === "light");
    $$(".nav-link[data-page]").forEach(link => link.classList.toggle("active", link.dataset.page === activePage));
  }

  const pageLabels = {
    overview: "Overview", github: "GitHub analytics", contributions: "Contributions",
    projects: "My projects", skills: "Skill tracker", productivity: "Productivity",
    achievements: "Achievements", analytics: "Analytics", settings: "Settings"
  };

  function navigate(page) {
    if (!pageLabels[page]) return;
    activePage = page;
    $("#current-page-label").textContent = pageLabels[page];
    $("#sidebar").classList.remove("mobile-open");
    updateChrome();
    render();
    $("#app-content").focus({ preventScroll: true });
    if (location.hash !== `#${page}`) history.pushState(null, "", `#${page}`);
  }

  function panel(title, content, options = {}) {
    const { subtitle = "", action = "", className = "" } = options;
    return `<section class="panel ${className}">
      <div class="panel-header"><div><h2>${title}</h2>${subtitle ? `<p class="panel-subtitle">${subtitle}</p>` : ""}</div>${action}</div>
      ${content}
    </section>`;
  }

  function heading(title, description, actions = "") {
    return `<div class="page-heading"><div><p class="eyebrow">Developer workspace</p><h1>${title}</h1><p class="page-description">${description}</p></div>${actions ? `<div class="heading-actions">${actions}</div>` : ""}</div>`;
  }

  function statCard(title, value, foot, icon, accent = "var(--purple)") {
    return `<article class="stat-card" style="--accent:${accent};--glow:color-mix(in srgb,${accent} 18%,transparent)">
      <div class="stat-top"><span>${title}</span><span class="stat-icon">${icon}</span></div>
      <div class="stat-value">${value}</div><div class="stat-foot">${foot}</div>
    </article>`;
  }

  function emptyState(title, description, button = "") {
    return `<div class="empty-state"><div class="empty-illustration">✳</div><strong>${title}</strong><p>${description}</p>${button}</div>`;
  }

  function statCountSessions(sessions = state.sessions) {
    return sessions.reduce((total, session) => total + (Number(session.duration) || 0), 0);
  }

  function weeklyMinutes() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - 6);
    return statCountSessions(state.sessions.filter(session => validDate(session.date) && new Date(`${session.date}T00:00:00`) >= start));
  }

  function getAchievements() {
    const completedProjects = state.projects.filter(project => project.status === "Completed").length;
    const completedSkills = state.skills.filter(skill => skill.completed || Number(skill.progress) >= 100).length;
    const dates = new Set(state.sessions.map(session => session.date).filter(validDate));
    let streak = 0;
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    if (!dates.has(isoDate(cursor))) cursor.setDate(cursor.getDate() - 1);
    while (dates.has(isoDate(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    const badges = [
      { key: "first-project", name: "First Project", description: "Add your first project to the workspace.", icon: "◈", unlocked: state.projects.length >= 1 },
      { key: "ten-sessions", name: "Session Starter", description: "Log 10 coding sessions.", icon: "◷", unlocked: state.sessions.length >= 10 },
      { key: "five-completed", name: "Ship It", description: "Complete 5 projects.", icon: "✦", unlocked: completedProjects >= 5 },
      { key: "five-skills", name: "Skill Collector", description: "Complete 5 tracked skills.", icon: "✳", unlocked: completedSkills >= 5 },
      { key: "week-streak", name: "Week of Focus", description: "Record a coding session on 7 consecutive days.", icon: "▦", unlocked: streak >= 7 },
      { key: "first-session", name: "First Session", description: "Record your first coding session.", icon: "⌁", unlocked: state.sessions.length >= 1 }
    ];
    const xp = state.projects.length * 20 + completedProjects * 80 + state.sessions.length * 10 + completedSkills * 50;
    return { badges, streak, xp, level: Math.floor(xp / 250) + 1, intoLevel: xp % 250 };
  }

  function contributionHeatmap(year = new Date().getFullYear()) {
    const counts = new Map();
    const weekStart = new Date();
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - 6);
    for (const session of state.sessions) {
      if (!validDate(session.date) || (contributionView !== "week" && new Date(`${session.date}T00:00:00`).getFullYear() !== year)) continue;
      if (contributionView === "week" && (session.date < isoDate(weekStart) || session.date > todayString())) continue;
      counts.set(session.date, (counts.get(session.date) || 0) + Number(session.duration || 0));
    }
    let start, days;
    if (contributionView === "week") {
      start = new Date();
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - 6);
      days = 7;
    } else {
      start = new Date(year, 0, 1);
      start.setDate(start.getDate() - start.getDay());
      days = Math.ceil((new Date(year, 11, 31) - start) / 86400000) + 1;
    }
    const offset = start.getDay();
    const cells = [];
    const weekCells = [];
    for (let i = 0; i < (contributionView === "week" ? days : days); i++) {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      if (contributionView !== "week" && i < offset) {
        cells.push(`<span class="heat-cell" aria-hidden="true"></span>`);
        continue;
      }
      if (d.getFullYear() !== year && contributionView !== "week") continue;
      const key = isoDate(d);
      const minutes = counts.get(key) || 0;
      const level = minutes === 0 ? 0 : minutes < 30 ? 1 : minutes < 60 ? 2 : minutes < 120 ? 3 : 4;
      const cell = `<span class="heat-cell level-${level}" title="${esc(formatDate(key))}: ${minutes ? `${minutes} min of user-logged coding` : "No user-logged coding"}"></span>`;
      if (contributionView === "week") {
        weekCells.push(`<div class="week-heat-item"><span>${new Intl.DateTimeFormat(undefined,{weekday:"short"}).format(d)}</span>${cell}</div>`);
      } else {
        cells.push(cell);
      }
    }
    const monthLabels = contributionView === "week" ? "" : `<div class="heatmap-months">${Array.from({ length: 13 }, (_, i) => {
      const month = new Date(year, Math.min(i, 11), 1);
      return i < 12 ? `<span>${new Intl.DateTimeFormat(undefined, { month: "short" }).format(month)}</span>` : "<span></span>";
    }).join("")}</div>`;
    const dailyMinutes = [...counts.values()];
    const total = dailyMinutes.reduce((a, b) => a + b, 0);
    return `<div class="activity-summary"><div><strong>${number(total)}</strong><span>minutes logged this ${contributionView === "week" ? "week" : "year"}</span></div><div><strong>${number(counts.size)}</strong><span>days with sessions</span></div></div>
      <div class="heatmap-scroll">${contributionView === "week" ? `<div class="week-heat-grid">${weekCells.join("")}</div>` : `${monthLabels}<div class="heatmap-body"><div class="heatmap-days">${["Sun", "", "Tue", "", "Thu", "", "Sat"].map(day => `<span>${day}</span>`).join("")}</div><div class="heatmap-grid">${cells.join("")}</div></div>`}</div>
      <div class="heatmap-footer"><span>Each square represents user-recorded coding time, not GitHub contributions.</span><span class="heat-legend">Less <i class="heat-cell"></i><i class="heat-cell level-1"></i><i class="heat-cell level-2"></i><i class="heat-cell level-3"></i><i class="heat-cell level-4"></i> More</span></div>`;
  }

  function createChart(canvasId, type, labels, datasets, options = {}) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    if (!window.Chart) {
      canvas.parentElement.innerHTML = `<div class="notice" role="status"><span>ⓘ</span><div><strong>Chart library unavailable</strong><p>Your data is still saved. Check your connection and reload to load Chart.js.</p></div></div>`;
      return;
    }
    const chart = new Chart(canvas, {
      type, data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { backgroundColor: "#20283a", titleColor: "#fff", bodyColor: "#c4ccda", borderColor: "rgba(154,170,204,.15)", borderWidth: 1, padding: 10 } },
        scales: type === "doughnut" ? {} : {
          x: { grid: { display: false }, ticks: { color: "#788398", font: { size: 9 } }, border: { display: false } },
          y: { beginAtZero: true, grid: { color: "rgba(154,170,204,.08)" }, ticks: { color: "#788398", font: { size: 9 }, precision: 0 }, border: { display: false } }
        },
        ...options
      }
    });
    charts.push(chart);
  }

  function clearCharts() {
    charts.forEach(chart => chart.destroy());
    charts = [];
  }

  function activityChart(canvasId, sessions = state.sessions, days = 7) {
    const labels = [];
    const values = [];
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (days - 1));
    for (let i = 0; i < days; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = isoDate(d);
      labels.push(new Intl.DateTimeFormat(undefined, { weekday: days <= 7 ? "short" : undefined, month: days > 7 ? "short" : undefined, day: "numeric" }).format(d));
      values.push(sessions.filter(s => s.date === key).reduce((sum, s) => sum + Number(s.duration || 0), 0) / 60);
    }
    createChart(canvasId, "bar", labels, [{ data: values, backgroundColor: values.map((_, i) => i === values.length - 1 ? "#a985ff" : "rgba(139,92,246,.58)"), borderRadius: 5, maxBarThickness: 25 }], { scales: { x: { grid: { display: false }, ticks: { color: "#788398", font: { size: 9 } }, border: { display: false } }, y: { beginAtZero: true, grid: { color: "rgba(154,170,204,.08)" }, ticks: { color: "#788398", font: { size: 9 }, callback: value => `${value}h` }, border: { display: false } } } });
  }

  function overviewPage() {
    const profile = state.github.profile;
    const totalStars = state.github.repos.reduce((sum, repo) => sum + Number(repo.stargazers_count || 0), 0);
    const projectsDone = state.projects.filter(project => project.status === "Completed").length;
    const activeProjects = state.projects.filter(project => project.status === "In Progress").length;
    const skillsCount = state.skills.length;
    const weekHours = (weeklyMinutes() / 60).toFixed(1);
    const avatarUrl = safeHttpsUrl(profile?.avatar_url);
    const profileUrl = safeHttpsUrl(profile?.html_url);
    const avatar = avatarUrl
      ? `<img class="welcome-avatar" src="${esc(avatarUrl)}" alt="${esc(profile.login)} avatar">`
      : `<div class="welcome-avatar" aria-hidden="true"></div>`;
    const repoLabel = profile ? `@${esc(profile.login)}` : "Connect a GitHub profile in settings";
    const recentProjects = [...state.projects].sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || "")).slice(0, 4);
    const recentRepos = [...state.github.repos].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, 4);
    return `<section class="feature-banner"><div class="welcome-copy"><p class="eyebrow">YOUR DEVELOPER JOURNEY</p><h1>Welcome back, ${esc(state.preferences.displayName || profile?.name || profile?.login || "developer")} <span aria-hidden="true">✦</span></h1><p>A clear view of what you're building, learning, and shipping. Your workspace data is private to this browser.</p><div class="profile-metadata"><span>⌘ ${repoLabel}</span>${profileUrl ? `<span><a href="${esc(profileUrl)}" target="_blank" rel="noopener noreferrer">View profile ↗</a></span>` : ""}<span>◷ ${state.sessions.length} sessions logged</span></div></div>${avatar}</section>
      <div class="stats-grid">
        ${statCard("Public repositories", profile ? number(profile.public_repos) : "—", profile ? "From public GitHub profile" : "Connect GitHub in Settings", "⌘", "var(--purple)")}
        ${statCard("Public stars", profile ? number(totalStars) : "—", profile ? `Across ${number(state.github.repos.length)} loaded repositories` : "No GitHub data loaded yet", "★", "var(--orange)")}
        ${statCard("Followers", profile ? number(profile.followers) : "—", profile ? `${number(profile.following)} following` : "Fetched from GitHub public API", "♧", "var(--blue)")}
        ${statCard("Projects completed", number(projectsDone), `${number(activeProjects)} in progress`, "◈", "var(--green)")}
      </div>
      <div class="dashboard-grid">
        ${panel("Coding activity", `<div class="chart-legend"><span><i class="legend-dot"></i>Hours logged</span></div><div class="chart-wrap compact"><canvas id="overview-activity" aria-label="Coding hours logged by day over the last week"></canvas></div>`, { subtitle: `${weekHours} hours recorded in the last 7 days`, action: `<a class="text-link" href="#productivity" data-page="productivity">View productivity →</a>` })}
        ${panel("Your progress", `<div class="mini-list">
          <div><div class="progress-row"><span>Projects completed</span><strong>${projectsDone}/${state.projects.length}</strong></div><div class="progress-track"><div class="progress-fill" style="width:${state.projects.length ? Math.round(projectsDone / state.projects.length * 100) : 0}%"></div></div></div>
          <div><div class="progress-row"><span>Skills tracked</span><strong>${number(skillsCount)}</strong></div><div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, skillsCount * 10)}%"></div></div></div>
          <div><div class="progress-row"><span>Weekly coding hours</span><strong>${weekHours}h</strong></div><div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, Math.round(Number(weekHours) / 20 * 100))}%"></div></div></div>
          <div><div class="progress-row"><span>Contribution totals</span><strong>Unavailable</strong></div><p class="panel-subtitle">GitHub REST API does not expose the contribution calendar. Your heatmap uses sessions you record here.</p></div>
        </div>`, { subtitle: "Built from your saved activity" })}
      </div>
      <div class="dashboard-grid equal">
        ${panel("Contribution rhythm", contributionHeatmap(), { subtitle: "User-recorded sessions · this year", action: `<a class="text-link" href="#contributions" data-page="contributions">Explore activity →</a>` })}
        ${panel("Recent projects", recentProjects.length ? `<div class="mini-list">${recentProjects.map(project => `<div class="mini-row"><div class="mini-avatar">${esc(project.name.slice(0, 1).toUpperCase())}</div><div class="mini-info"><strong>${esc(project.name)}</strong><span>${esc(project.technologies || "No technologies")} · ${esc(project.status)}</span></div><div class="mini-meta">${Number(project.progress) || 0}%</div></div>`).join("")}</div>` : emptyState("A clean slate", "Add a project to keep your plans and progress in one place.", `<button class="button small primary" data-action="add-project">＋ Add project</button>`), { subtitle: "Latest workspace projects", action: `<a class="text-link" href="#projects" data-page="projects">All projects →</a>` })}
      </div>
      ${recentRepos.length ? panel("Recently updated on GitHub", `<div class="mini-list">${recentRepos.map(repo => `<div class="mini-row"><div class="mini-avatar">⌘</div><div class="mini-info"><strong>${esc(repo.name)}</strong><span>${esc(repo.description || "No description")} · ${repo.language ? esc(repo.language) : "Language not detected"}</span></div><div class="mini-meta">★ ${number(repo.stargazers_count)}</div></div>`).join("")}</div>`, { subtitle: "Based on the public repositories fetched from GitHub", action: `<a class="text-link" href="#github" data-page="github">GitHub analytics →</a>` }) : ""}
      <div class="dashboard-grid equal">
        ${panel("Skills in motion", state.skills.length ? `<div class="mini-list">${state.skills.slice(0, 4).map(skill => `<div><div class="progress-row"><span>${esc(skill.name)}</span><strong>${Number(skill.progress) || 0}%</strong></div><div class="progress-track"><div class="progress-fill" style="width:${Number(skill.progress) || 0}%"></div></div></div>`).join("")}</div>` : emptyState("Make learning visible", "Track a skill and set a goal to see your progress take shape.", `<button class="button small primary" data-action="add-skill">＋ Add skill</button>`), { subtitle: "Learning goals you've set", action: `<a class="text-link" href="#skills" data-page="skills">Skill tracker →</a>` })}
        ${panel("Latest achievements", (() => {
          const badges = getAchievements().badges.filter(b => b.unlocked);
          return badges.length ? `<div class="mini-list">${badges.slice(-4).map(b => `<div class="mini-row"><div class="mini-avatar">${b.icon}</div><div class="mini-info"><strong>${esc(b.name)}</strong><span>${esc(b.description)}</span></div><span class="badge green">Unlocked</span></div>`).join("")}</div>` : emptyState("Your first badge is close", "Achievements unlock automatically as you work on projects and log sessions.");
        })(), { subtitle: "Earned through activity you record", action: `<a class="text-link" href="#achievements" data-page="achievements">All achievements →</a>` })}
      </div>`;
  }

  function repoRows() {
    const q = repoFilters.query.trim().toLowerCase();
    return state.github.repos.filter(repo => {
      const textMatch = !q || `${repo.name} ${repo.description || ""} ${repo.language || ""}`.toLowerCase().includes(q);
      return textMatch && (!repoFilters.language || repo.language === repoFilters.language);
    }).sort((a, b) => {
      if (repoFilters.sort === "stars") return b.stargazers_count - a.stargazers_count;
      if (repoFilters.sort === "name") return a.name.localeCompare(b.name);
      return new Date(b.updated_at) - new Date(a.updated_at);
    });
  }

  function githubPage() {
    const profile = state.github.profile;
    const languages = [...new Set(state.github.repos.map(repo => repo.language).filter(Boolean))].sort();
    const repos = repoRows();
    const rows = repos.map(repo => {
      const repoUrl = safeHttpsUrl(repo.html_url);
      return `<tr><td><div class="repo-name">${esc(repo.name)}</div><div class="repo-desc">${esc(repo.description || "No description provided.")}</div></td><td>${repo.language ? `<span class="badge purple">${esc(repo.language)}</span>` : "—"}</td><td>★ ${number(repo.stargazers_count)}</td><td>⑂ ${number(repo.forks_count)}</td><td>${formatDate(isoDate(repo.created_at))}</td><td>${formatDate(isoDate(repo.updated_at))}</td><td>${repoUrl ? `<a class="icon-action" href="${esc(repoUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(repo.name)} on GitHub">↗</a>` : "—"}</td></tr>`;
    }).join("");
    return `${heading("GitHub analytics", "Public profile and repository data fetched directly from the GitHub REST API.", `<button class="button" data-action="refresh-github" ${profile ? "" : "disabled"}>↻ Refresh</button><button class="button primary" data-action="connect-github">⌘ ${profile ? "Change account" : "Connect GitHub"}</button>`)}
      ${profile ? `<section class="feature-banner"><div class="welcome-copy"><div class="profile-inline">${safeHttpsUrl(profile.avatar_url) ? `<img src="${esc(safeHttpsUrl(profile.avatar_url))}" alt="${esc(profile.login)} avatar">` : ""}<div><h1>${esc(profile.name || profile.login)}</h1><p>@${esc(profile.login)}${profile.bio ? ` · ${esc(profile.bio)}` : ""}</p></div></div><div class="profile-metadata"><span>♧ ${number(profile.followers)} followers</span><span>Following ${number(profile.following)}</span><span>${number(profile.public_repos)} public repositories</span><span>Joined ${formatDate(isoDate(profile.created_at))}</span>${safeHttpsUrl(profile.html_url) ? `<span><a href="${esc(safeHttpsUrl(profile.html_url))}" target="_blank" rel="noopener noreferrer">View GitHub profile ↗</a></span>` : ""}</div></div>${safeHttpsUrl(profile.avatar_url) ? `<img class="welcome-avatar" src="${esc(safeHttpsUrl(profile.avatar_url))}" alt="">` : ""}</section>
      <div class="stats-grid">${statCard("Public repositories",number(profile.public_repos),"Reported by GitHub profile","⌘")}${statCard("Stars loaded",number(state.github.repos.reduce((n,r)=>n+r.stargazers_count,0)),`Across ${state.github.repos.length} fetched repos`,"★","var(--orange)")}${statCard("Followers",number(profile.followers),"Public profile count","♧","var(--blue)")}${statCard("Following",number(profile.following),"Public profile count","↗","var(--cyan)")}</div>
      <div class="notice" style="margin-bottom:15px"><span>ⓘ</span><div><strong>Contribution calendar limitation</strong><p>The unauthenticated REST API does not provide contribution totals or the full contribution calendar. DevPulse does not estimate them; use the Contributions page for your manually logged coding sessions.</p></div></div>
      ${panel(`Repositories <span class="badge">${state.github.repos.length} fetched</span>`, `<div class="table-tools" style="margin-bottom:14px"><input class="field-control" type="search" id="repo-search" value="${esc(repoFilters.query)}" placeholder="Search repositories..." aria-label="Search repositories"><select class="field-control" id="repo-language" aria-label="Filter by language"><option value="">All languages</option>${languages.map(language => `<option ${repoFilters.language === language ? "selected" : ""}>${esc(language)}</option>`).join("")}</select><select class="field-control" id="repo-sort" aria-label="Sort repositories"><option value="updated" ${repoFilters.sort === "updated" ? "selected" : ""}>Recently updated</option><option value="stars" ${repoFilters.sort === "stars" ? "selected" : ""}>Most stars</option><option value="name" ${repoFilters.sort === "name" ? "selected" : ""}>Name</option></select></div>
      ${repos.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Repository</th><th>Language</th><th>Stars</th><th>Forks</th><th>Created</th><th>Updated</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : emptyState("No matching repositories", state.github.repos.length ? "Try a different search or language filter." : "Connect a GitHub account to load public repository data.", state.github.repos.length ? "" : `<button class="button small primary" data-action="connect-github">Connect GitHub</button>`)}`, { subtitle: profile ? `${number(profile.public_repos)} public repositories reported by profile · ${state.github.repos.length} loaded` : "Connect your account to view your public repositories" })}
      ${state.github.fetchedAt ? `<p class="panel-subtitle" style="text-align:right;margin-top:10px">Last refreshed ${new Date(state.github.fetchedAt).toLocaleString()}</p>` : ""}`
      : `${panel("Connect a public GitHub profile", `<div class="notice"><span>ⓘ</span><div><strong>Public data only. No token needed.</strong><p>DevPulse requests public profile and repository information from api.github.com. Private repositories are not accessed. Requests may be rate-limited by GitHub.</p></div></div><div class="field-grid" style="margin-top:16px"><div class="form-field"><label for="github-username">GitHub username</label><input id="github-username" placeholder="e.g. octocat" autocomplete="username" maxlength="39"></div><div class="form-field" style="align-self:end"><button class="button primary" data-action="fetch-github">Fetch public profile</button></div></div>${state.github.error ? `<p class="form-hint" style="color:#ff9ba4;margin-top:12px">${esc(state.github.error)}</p>` : ""}`, { subtitle: "Connect to see public repositories, profile details, stars, and followers" })}`}`;
  }

  function contributionsPage() {
    const totalMinutes = statCountSessions();
    const dayCount = new Set(state.sessions.map(s => s.date)).size;
    return `${heading("Contributions & activity", "A GitHub-inspired view of coding time you have explicitly logged in DevPulse.", `<div class="segmented"><button data-action="contribution-view" data-view="week" class="${contributionView === "week" ? "active" : ""}">Week</button><button data-action="contribution-view" data-view="year" class="${contributionView === "year" ? "active" : ""}">Year</button></div>`)}
      <div class="notice" style="margin-bottom:15px"><span>ⓘ</span><div><strong>This is your session activity, not GitHub contributions.</strong><p>The public GitHub REST API cannot reliably return the contribution calendar. Each cell below is calculated from coding sessions you manually record in DevPulse.</p></div></div>
      ${panel("Your activity map", contributionHeatmap(), { subtitle: `${number(totalMinutes)} minutes logged · ${number(dayCount)} active days` })}
      <div class="dashboard-grid equal" style="margin-top:15px">
        ${panel("Activity breakdown", `<div class="chart-wrap compact"><canvas id="contrib-week-chart" aria-label="Logged coding hours across recent days"></canvas></div>`, { subtitle: "User-recorded hours over the past 7 days" })}
        ${panel("Make activity count", state.sessions.length ? `<div class="mini-list">${[...state.sessions].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5).map(s=>`<div class="mini-row"><div class="mini-avatar">◷</div><div class="mini-info"><strong>${esc(s.technology || "Coding session")}</strong><span>${formatDate(s.date)}${s.notes ? ` · ${esc(s.notes)}` : ""}</span></div><div class="mini-meta">${Number(s.duration)} min</div></div>`).join("")}</div>` : emptyState("No sessions recorded yet", "Log your coding time to start building a personal activity history.", `<button class="button small primary" data-action="add-session">＋ Log session</button>`), { subtitle: "Recent sessions" })}</div>`;
  }

  function projectBadge(status) {
    const cls = status === "Completed" ? "green" : status === "In Progress" ? "purple" : status === "On Hold" ? "orange" : "";
    return `<span class="badge ${cls}">${esc(status)}</span>`;
  }

  function projectRows() {
    const q = projectFilters.query.toLowerCase().trim();
    return state.projects.filter(p => (!q || `${p.name} ${p.description} ${p.technologies}`.toLowerCase().includes(q)) &&
      (projectFilters.status === "All" || p.status === projectFilters.status) &&
      (projectFilters.priority === "All" || p.priority === projectFilters.priority));
  }

  function projectsPage() {
    const projects = projectRows();
    const completed = state.projects.filter(p => p.status === "Completed").length;
    const active = state.projects.filter(p => p.status === "In Progress").length;
    const average = state.projects.length ? Math.round(state.projects.reduce((n, p) => n + Number(p.progress || 0), 0) / state.projects.length) : 0;
    return `${heading("My projects", "Plan projects, track progress, and keep your priorities visible.", `<button class="button primary" data-action="add-project">＋ New project</button>`)}
      <div class="stats-grid">${statCard("Total projects",number(state.projects.length),"In your local workspace","◈")}${statCard("In progress",number(active),"Actively being built","↗","var(--blue)")}${statCard("Completed",number(completed),"Marked complete","✓","var(--green)")}${statCard("Average progress",`${average}%`,"Across all projects","◷","var(--orange)")}</div>
      ${panel("Project workspace", `<div class="table-tools" style="margin-bottom:14px"><input class="field-control" type="search" id="project-search" value="${esc(projectFilters.query)}" placeholder="Search projects..." aria-label="Search projects"><select id="project-status-filter" class="field-control" aria-label="Filter by status"><option>All</option>${STATUSES.map(s=>`<option ${projectFilters.status===s?"selected":""}>${s}</option>`).join("")}</select><select id="project-priority-filter" class="field-control" aria-label="Filter by priority"><option>All</option>${PRIORITIES.map(p=>`<option ${projectFilters.priority===p?"selected":""}>${p}</option>`).join("")}</select></div>
      ${projects.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Project</th><th>Status</th><th>Priority</th><th>Progress</th><th>Target date</th><th>Actions</th></tr></thead><tbody>${projects.map(p=>`<tr><td><div class="repo-name">${esc(p.name)}</div><div class="repo-desc">${esc(p.description || p.technologies || "No description")}</div></td><td>${projectBadge(p.status)}</td><td><span class="badge ${p.priority==="High"?"red":p.priority==="Medium"?"orange":""}">${esc(p.priority)}</span></td><td style="min-width:100px"><div class="progress-row" style="margin:0 0 5px"><span>${Number(p.progress)}%</span></div><div class="progress-track"><div class="progress-fill" style="width:${Number(p.progress)}%"></div></div></td><td>${formatDate(p.targetDate)}</td><td><div class="row-actions"><button class="icon-action" data-action="edit-project" data-id="${esc(p.id)}" aria-label="Edit ${esc(p.name)}">✎</button><button class="icon-action delete" data-action="delete-project" data-id="${esc(p.id)}" aria-label="Delete ${esc(p.name)}">⌫</button></div></td></tr>`).join("")}</tbody></table></div>` : emptyState(state.projects.length ? "No projects match" : "Start with one small project", state.projects.length ? "Adjust your search or filters to find a project." : "Add a project to track its technology, timeline, priority, and progress.", state.projects.length ? "" : `<button class="button small primary" data-action="add-project">＋ Create project</button>`)}`, { subtitle: "Your projects and their current status" })}`;
  }

  function skillsPage() {
    const filteredSkills = state.skills.filter(skill => !skillQuery || `${skill.name} ${skill.category} ${skill.goal}`.toLowerCase().includes(skillQuery.toLowerCase()));
    const categories = [...new Set(filteredSkills.map(skill => skill.category))];
    const average = state.skills.length ? Math.round(state.skills.reduce((n,s)=>n+Number(s.progress||0),0)/state.skills.length) : 0;
    return `${heading("Skill tracker", "Make your learning goals concrete and celebrate the progress you control.", `<button class="button primary" data-action="add-skill">＋ Add skill</button>`)}
      <div class="stats-grid">${statCard("Skills tracked",number(state.skills.length),"Across your learning plan","✳")}${statCard("Average progress",`${average}%`,"Across tracked skills","◷","var(--blue)")}${statCard("Completed",number(state.skills.filter(s=>s.completed||Number(s.progress)>=100).length),"Skills at 100%","✓","var(--green)")}${statCard("Categories",number(categories.length),"Represented in your tracker","▦","var(--orange)")}</div>
      ${state.skills.length ? `<div class="table-tools" style="margin-bottom:14px"><input class="field-control" type="search" id="skill-search" value="${esc(skillQuery)}" placeholder="Search skills..." aria-label="Search skills"></div>${filteredSkills.length?`<div class="dashboard-grid equal">${CATEGORIES.filter(category=>filteredSkills.some(skill=>skill.category===category)).map(category=>panel(esc(category), `<div class="mini-list">${filteredSkills.filter(s=>s.category===category).map(s=>`<div class="skill-row"><div class="progress-row" style="margin-top:0"><div><strong>${esc(s.name)}</strong><div class="panel-subtitle">${esc(s.goal || "No learning goal set")}</div></div><div class="row-actions"><span class="badge ${s.completed||s.progress>=100?"green":"purple"}">${s.completed||s.progress>=100?"Complete":`${Number(s.progress)}%`}</span><button class="icon-action" data-action="edit-skill" data-id="${esc(s.id)}" aria-label="Edit ${esc(s.name)}">✎</button><button class="icon-action delete" data-action="delete-skill" data-id="${esc(s.id)}" aria-label="Delete ${esc(s.name)}">⌫</button></div></div><div class="progress-track"><div class="progress-fill" style="width:${Number(s.progress)}%"></div></div></div>`).join("")}</div>`, { subtitle: `${filteredSkills.filter(s=>s.category===category).length} skill${filteredSkills.filter(s=>s.category===category).length===1?"":"s"}` })).join("")}</div>`:emptyState("No matching skills","Try a different search term.")}` : panel("Your learning plan",emptyState("Choose a skill to grow", "Track a technology, set your current level, and define a goal. Progress is yours to update.", `<button class="button small primary" data-action="add-skill">＋ Add your first skill</button>`),{subtitle:"Skills are stored only in this browser"})}`;
  }

  function productivityPage() {
    const last7 = [...state.sessions].filter(s=>s.date>=isoDate(new Date(Date.now()-6*86400000))&&s.date<=todayString());
    const minutes7 = statCountSessions(last7);
    const avgDaily = (minutes7 / 7 / 60).toFixed(1);
    const filteredSessions = [...state.sessions].filter(s=>(!productivityFilters.from||s.date>=productivityFilters.from)&&(!productivityFilters.to||s.date<=productivityFilters.to));
    const days = Array.from({length:7},(_,i)=>{
      const d=new Date(); d.setDate(d.getDate()-6+i); const key=isoDate(d);
      const minutes=state.sessions.filter(s=>s.date===key).reduce((sum,s)=>sum+Number(s.duration),0);
      return `<div class="calendar-day ${key===todayString()?"today":""}"><span>${new Intl.DateTimeFormat(undefined,{weekday:"short"}).format(d)}</span><strong>${d.getDate()}</strong><i>${minutes?`${(minutes/60).toFixed(1)}h`:"—"}</i></div>`;
    }).join("");
    const rows = filteredSessions.sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt)).slice(0,20);
    return `${heading("Productivity", "Your manually recorded coding time, organized into a clear weekly rhythm.", `<button class="button primary" data-action="add-session">＋ Log session</button>`)}
      <div class="stats-grid">${statCard("All-time coding time",`${(statCountSessions()/60).toFixed(1)}h`,`${number(state.sessions.length)} sessions recorded`,"◷")}${statCard("This week",`${(minutes7/60).toFixed(1)}h`,"Last 7 calendar days","▦","var(--blue)")}${statCard("Daily average",`${avgDaily}h`,"This week, including no-session days","↗","var(--green)")}${statCard("Current streak",`${getAchievements().streak} days`,"Consecutive days with a session","✦","var(--orange)")}</div>
      <div class="dashboard-grid">
        ${panel("Weekly calendar",`<div class="calendar-strip">${days}</div><div class="list-divider"></div><div class="chart-wrap compact"><canvas id="productivity-week-chart" aria-label="Logged coding time by day this week"></canvas></div>`,{subtitle:"Hours shown are based on sessions you entered"})}
        ${panel("Add to your log",`<div class="notice"><span>◷</span><div><strong>Only track what you record.</strong><p>DevPulse does not monitor your computer or infer activity. Add a session when you want it included in your personal analytics.</p></div></div><button class="button primary" style="width:100%;margin-top:14px" data-action="add-session">＋ Record a coding session</button><p class="panel-subtitle" style="margin-top:10px">Record a date, duration, technology, and optional note.</p>`,{subtitle:"Manual time tracking"})}
      </div>
      ${panel("Session history",`<div class="table-tools" style="margin-bottom:14px"><label class="form-hint" for="session-from">From</label><input class="field-control" type="date" id="session-from" value="${esc(productivityFilters.from)}"><label class="form-hint" for="session-to">To</label><input class="field-control" type="date" id="session-to" value="${esc(productivityFilters.to)}"><button class="button small" data-action="clear-session-dates">Clear dates</button></div>${rows.length?`<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Technology</th><th>Duration</th><th>Notes</th><th></th></tr></thead><tbody>${rows.map(s=>`<tr><td>${formatDate(s.date)}</td><td>${esc(s.technology||"—")}</td><td>${Number(s.duration)} min</td><td>${esc(s.notes||"—")}</td><td><button class="icon-action delete" data-action="delete-session" data-id="${esc(s.id)}" aria-label="Delete coding session from ${formatDate(s.date)}">⌫</button></td></tr>`).join("")}</tbody></table></div>`:emptyState(state.sessions.length?"No sessions in this date range":"No coding sessions yet","Record your time as you go or adjust the date filter.",state.sessions.length?"":`<button class="button small primary" data-action="add-session">＋ Log a session</button>`)}`,{subtitle:`${rows.length} session${rows.length===1?"":"s"} shown${filteredSessions.length>20?" · showing most recent 20":""}`})}`;
  }

  function achievementsPage() {
    const { badges, streak, xp, level, intoLevel } = getAchievements();
    const unlocked = badges.filter(b=>b.unlocked).length;
    return `${heading("Achievements", "Badges unlock from the projects, learning goals, and sessions you save here.", "")}
      <section class="level-card"><div class="level-number">${level}</div><div class="level-details"><strong>Developer level ${level}</strong><p>${number(xp)} total XP · XP comes only from your saved activity.</p><div class="progress-track"><div class="progress-fill" style="width:${intoLevel/250*100}%"></div></div><div class="level-meta"><span>${intoLevel}/250 XP to next level</span><span>${number(unlocked)} of ${badges.length} badges</span></div></div></section>
      <div class="notice" style="margin-bottom:16px"><span>ⓘ</span><div><strong>Transparent scoring</strong><p>XP: +20 per project added, +80 per completed project, +10 per logged coding session, and +50 per completed skill. Level = floor(total XP ÷ 250) + 1. A seven-day streak uses consecutive dates with recorded sessions.</p></div></div>
      <div class="achievement-grid">${badges.map(b=>`<article class="achievement-card ${b.unlocked?"":"locked"}"><span class="achievement-icon">${b.icon}</span>${b.unlocked?`<span class="achievement-check">✓ Unlocked</span>`:""}<h3>${esc(b.name)}</h3><p>${esc(b.description)}</p></article>`).join("")}</div>
      <div class="dashboard-grid equal" style="margin-top:15px">${panel("Your current streak",`<div class="activity-summary"><div><strong>${streak}</strong><span>consecutive days with a session</span></div><div><strong>${state.sessions.length}</strong><span>sessions recorded</span></div></div><p class="panel-subtitle">Streaks count calendar days with at least one saved coding session. A new streak begins when you log sessions on consecutive days.</p>`,{subtitle:"Based on your session history"})}${panel("What counts",`<div class="mini-list"><div class="mini-row"><div class="mini-avatar">◈</div><div class="mini-info"><strong>Projects</strong><span>Added projects and completed projects award XP.</span></div><span class="mini-meta">20 / 80 XP</span></div><div class="mini-row"><div class="mini-avatar">◷</div><div class="mini-info"><strong>Coding sessions</strong><span>Each user-recorded session awards XP.</span></div><span class="mini-meta">10 XP</span></div><div class="mini-row"><div class="mini-avatar">✳</div><div class="mini-info"><strong>Completed skills</strong><span>Skills marked complete or set to 100% award XP.</span></div><span class="mini-meta">50 XP</span></div></div>`,{subtitle:"No GitHub stats or unrecorded activity affects XP"})}</div>`;
  }

  function analyticsPage() {
    const langTotals = new Map();
    state.github.repos.forEach(repo => { if (repo.language) langTotals.set(repo.language,(langTotals.get(repo.language)||0)+1); });
    const languageLabels = [...langTotals.keys()];
    const colors = ["#9b75ff","#4c8dff","#42d6d0","#f3aa62","#42d39b","#ff6b78","#d18aff","#6e8df5"];
    const projectsDone=state.projects.filter(p=>p.status==="Completed").length;
    const projectStatusLabels=STATUSES.filter(s=>state.projects.some(p=>p.status===s));
    const skillLabels=state.skills.map(s=>s.name);
    const monthLabels=[];
    const monthValues=[];
    for(let i=5;i>=0;i--){
      const d=new Date(); d.setDate(1); d.setMonth(d.getMonth()-i);
      monthLabels.push(new Intl.DateTimeFormat(undefined,{month:"short"}).format(d));
      const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
      monthValues.push(state.sessions.filter(s=>s.date?.startsWith(key)).reduce((sum,s)=>sum+Number(s.duration),0)/60);
    }
    return `${heading("Analytics", "Every visualization is calculated from your saved records and fetched public repository data.", "")}
      <div class="dashboard-grid equal">
        ${panel("Weekly coding activity",`<div class="chart-wrap"><canvas id="analytics-week" aria-label="Weekly coding hours"></canvas></div>`,{subtitle:"User-recorded hours · last 7 days"})}
        ${panel("Monthly coding hours",`<div class="chart-wrap"><canvas id="analytics-month" aria-label="Monthly coding hours for the last six months"></canvas></div>`,{subtitle:"User-recorded hours · last 6 months"})}
        ${panel("Language distribution",languageLabels.length?`<div class="chart-wrap"><canvas id="analytics-languages" aria-label="Public repository count by language"></canvas></div>`:emptyState("No language data available","Connect GitHub and load public repositories with detected programming languages."),{subtitle:state.github.repos.length?"Public repos fetched by DevPulse":"No GitHub repository data"})}
        ${panel("Project status",state.projects.length?`<div class="chart-wrap"><canvas id="analytics-projects" aria-label="Projects grouped by status"></canvas></div>`:emptyState("No project data yet","Add projects to see your portfolio status breakdown."),{subtitle:`${state.projects.length} project${state.projects.length===1?"":"s"} · ${projectsDone} completed`})}
        ${panel("Skills progress",skillLabels.length?`<div class="chart-wrap"><canvas id="analytics-skills" aria-label="Progress for tracked skills"></canvas></div>`:emptyState("No skills tracked","Add learning goals to see your skill progress."),{subtitle:"Self-reported progress percentage"})}
        ${panel("Weekly totals",`<div class="activity-summary"><div><strong>${(weeklyMinutes()/60).toFixed(1)}h</strong><span>coding time in 7 days</span></div><div><strong>${number(state.sessions.length)}</strong><span>sessions all time</span></div><div><strong>${number(state.projects.length)}</strong><span>projects tracked</span></div></div><div class="notice"><span>ⓘ</span><div><strong>Data boundaries</strong><p>GitHub charts use fetched public repository metadata. Activity and skills are user-entered. Contribution counts and computer usage are not measured.</p></div></div>`,{subtitle:"Quick view of what your data represents"})}
      </div>`;
  }

  function settingsPage() {
    const profile=state.github.profile;
    return `${heading("Settings", "Manage your profile, preferences, and data stored in this browser.", "")}
      ${panel("Developer profile",`<form id="settings-form"><div class="field-grid"><div class="form-field"><label for="display-name">Display name</label><input id="display-name" name="displayName" value="${esc(state.preferences.displayName)}" maxlength="60" placeholder="What should DevPulse call you?"></div><div class="form-field"><label for="settings-username">GitHub username</label><input id="settings-username" name="username" value="${esc(state.preferences.username || profile?.login || "")}" maxlength="39" pattern="[A-Za-z0-9-]{1,39}" placeholder="GitHub username" autocomplete="username"><span class="form-hint">Public API only. No token is stored or required.</span></div><div class="form-field full"><button class="button primary" type="submit">Save profile</button></div></div></form>`,{subtitle:"Personalize your DevPulse workspace"})}
      ${panel("Appearance",`<div class="setting-row"><div><strong>Color theme</strong><p>Choose a comfortable workspace appearance.</p></div><select class="field-control" id="theme-select" aria-label="Color theme"><option value="dark" ${state.preferences.theme==="dark"?"selected":""}>Dark</option><option value="light" ${state.preferences.theme==="light"?"selected":""}>Light</option></select></div>`,{subtitle:"Your preference is saved locally",className:"settings-card"})}
      ${panel("Data portability",`<div class="setting-row"><div><strong>Export your data</strong><p>Download projects, skills, sessions, preferences, and cached public GitHub metadata as JSON.</p></div><button class="button" data-action="export-data">↓ Export JSON</button></div><div class="setting-row"><div><strong>Import data</strong><p>Import a DevPulse JSON backup. Existing data is never overwritten without confirmation.</p></div><button class="button" data-action="import-data">↑ Choose file</button></div>`,{subtitle:"Your workspace data stays in localStorage"})}
      ${panel("GitHub connection",profile?`<div class="setting-row"><div><strong>@${esc(profile.login)}</strong><p>Public profile fetched ${state.github.fetchedAt?new Date(state.github.fetchedAt).toLocaleString():""}. ${number(profile.public_repos)} public repositories reported; ${number(state.github.repos.length)} loaded.</p></div><div class="row-actions"><button class="button small" data-action="refresh-github">↻ Refresh</button><button class="button small" data-action="connect-github">Change account</button></div></div>`:`<div class="setting-row"><div><strong>No GitHub profile connected</strong><p>Connect a public account to fetch profile details and public repositories.</p></div><button class="button" data-action="connect-github">Connect GitHub</button></div>`,{subtitle:"Only public GitHub API endpoints are used"})}
      ${panel("Reset workspace",`<div class="setting-row"><div><strong>Delete all DevPulse data from this browser</strong><p>This removes local projects, skills, sessions, preferences, and cached profile data. This action cannot be undone.</p></div><button class="button danger" data-action="reset-data">Reset all data</button></div>`,{subtitle:"Destructive actions require confirmation"})}`;
  }

  function render() {
    clearCharts();
    const content=$("#app-content");
    const pages={overview:overviewPage,github:githubPage,contributions:contributionsPage,projects:projectsPage,skills:skillsPage,productivity:productivityPage,achievements:achievementsPage,analytics:analyticsPage,settings:settingsPage};
    content.innerHTML=pages[activePage]();
    if(activePage==="overview") activityChart("overview-activity",state.sessions,7);
    if(activePage==="contributions") activityChart("contrib-week-chart",state.sessions,7);
    if(activePage==="productivity") activityChart("productivity-week-chart",state.sessions,7);
    if(activePage==="analytics"){
      activityChart("analytics-week",state.sessions,7);
      createChart("analytics-month","bar",lastMonths().labels,[{data:lastMonths().values,backgroundColor:"rgba(76,141,255,.63)",borderRadius:5,maxBarThickness:30}]);
      const langMap=new Map();
      state.github.repos.forEach(repo=>{if(repo.language)langMap.set(repo.language,(langMap.get(repo.language)||0)+1);});
      const langs=[...langMap.entries()];
      if(langs.length)createChart("analytics-languages","doughnut",langs.map(([name])=>name),[{data:langs.map(([,count])=>count),backgroundColor:["#9b75ff","#4c8dff","#42d6d0","#f3aa62","#42d39b","#ff6b78","#d18aff","#6e8df5"],borderWidth:0}],{cutout:"70%",plugins:{legend:{display:true,position:"bottom",labels:{color:"#929db1",boxWidth:8,padding:12,font:{size:9}}}}});
      const projects=STATUSES.map(status=>state.projects.filter(p=>p.status===status).length);
      if(state.projects.length)createChart("analytics-projects","doughnut",STATUSES,[{data:projects,backgroundColor:["#4c8dff","#9b75ff","#42d39b","#f3aa62"],borderWidth:0}],{cutout:"70%",plugins:{legend:{display:true,position:"bottom",labels:{color:"#929db1",boxWidth:8,padding:12,font:{size:9}}}}});
      if(state.skills.length)createChart("analytics-skills","bar",state.skills.map(s=>s.name),[{data:state.skills.map(s=>Number(s.progress)||0),backgroundColor:"rgba(66,214,208,.56)",borderRadius:5,maxBarThickness:24}],{indexAxis:"y",scales:{x:{beginAtZero:true,max:100,grid:{color:"rgba(154,170,204,.08)"},ticks:{color:"#788398",font:{size:9},callback:v=>`${v}%`},border:{display:false}},y:{grid:{display:false},ticks:{color:"#788398",font:{size:9}},border:{display:false}}}});
    }
  }

  function lastMonths() {
    const labels=[],values=[];
    for(let i=5;i>=0;i--){
      const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);
      const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
      labels.push(new Intl.DateTimeFormat(undefined,{month:"short"}).format(d));
      values.push(state.sessions.filter(s=>s.date?.startsWith(key)).reduce((sum,s)=>sum+Number(s.duration),0)/60);
    }
    return {labels,values};
  }

  function showModal(title, intro, form, submitLabel = "Save") {
    $("#modal-content").innerHTML=`<h2 id="modal-title">${title}</h2><p class="modal-intro">${intro}</p>${form}`;
    $("#modal-backdrop").hidden=false;
    $("#modal").querySelector("input,select,textarea,button:not([data-action])")?.focus();
    const close=event=>{if(event.key==="Escape")closeModal();};
    document.addEventListener("keydown",close,{once:true});
  }

  function closeModal() {
    $("#modal-backdrop").hidden=true;
    $("#modal-content").innerHTML="";
  }

  function projectForm(project = {}) {
    const isEdit=Boolean(project.id);
    showModal(isEdit?"Edit project":"Create a project", "Keep project details up to date. Changes are saved in this browser.", `<form id="project-form" data-id="${esc(project.id||"")}">
      <div class="field-grid">
      <div class="form-field full"><label for="project-name">Project name *</label><input required maxlength="100" id="project-name" name="name" value="${esc(project.name||"")}" placeholder="e.g. Personal portfolio"></div>
      <div class="form-field full"><label for="project-description">Description</label><textarea maxlength="500" id="project-description" name="description" placeholder="What are you building?">${esc(project.description||"")}</textarea></div>
      <div class="form-field full"><label for="project-tech">Technologies</label><input maxlength="200" id="project-tech" name="technologies" value="${esc(project.technologies||"")}" placeholder="JavaScript, CSS, ..."><span class="form-hint">Separate technologies with commas.</span></div>
      <div class="form-field"><label for="project-start">Start date</label><input type="date" id="project-start" name="startDate" value="${esc(project.startDate||todayString())}"></div>
      <div class="form-field"><label for="project-target">Target date</label><input type="date" id="project-target" name="targetDate" value="${esc(project.targetDate||"")}"></div>
      <div class="form-field"><label for="project-status">Status</label><select id="project-status" name="status">${STATUSES.map(s=>`<option ${project.status===s||( !project.status&&s==="Planning")?"selected":""}>${s}</option>`).join("")}</select></div>
      <div class="form-field"><label for="project-priority">Priority</label><select id="project-priority" name="priority">${PRIORITIES.map(s=>`<option ${project.priority===s||(!project.priority&&s==="Medium")?"selected":""}>${s}</option>`).join("")}</select></div>
      <div class="form-field full"><label for="project-progress">Progress: <output id="progress-output">${Number(project.progress)||0}%</output></label><input type="range" id="project-progress" name="progress" min="0" max="100" value="${Number(project.progress)||0}"></div>
      </div><div class="modal-footer"><button type="button" class="button" data-action="close-modal">Cancel</button><button class="button primary" type="submit">${isEdit?"Save changes":"Create project"}</button></div></form>`);
  }

  function skillForm(skill = {}) {
    const edit=Boolean(skill.id);
    showModal(edit?"Edit skill":"Track a skill","Set a category, self-assessed proficiency, and learning goal.",`<form id="skill-form" data-id="${esc(skill.id||"")}"><div class="field-grid">
      <div class="form-field full"><label for="skill-name">Skill name *</label><input required maxlength="80" id="skill-name" name="name" value="${esc(skill.name||"")}" placeholder="e.g. TypeScript"></div>
      <div class="form-field full"><label for="skill-category">Category</label><select id="skill-category" name="category">${CATEGORIES.map(c=>`<option ${skill.category===c||(!skill.category&&c===CATEGORIES[0])?"selected":""}>${esc(c)}</option>`).join("")}</select></div>
      <div class="form-field full"><label for="skill-goal">Learning goal</label><textarea id="skill-goal" name="goal" maxlength="300" placeholder="What do you want to be able to do?">${esc(skill.goal||"")}</textarea></div>
      <div class="form-field full"><label for="skill-progress">Current progress: <output id="skill-progress-output">${Number(skill.progress)||0}%</output></label><input type="range" id="skill-progress" name="progress" min="0" max="100" value="${Number(skill.progress)||0}"></div>
      <div class="form-field full"><label><input type="checkbox" name="completed" ${skill.completed?"checked":""}> Mark this skill as completed</label></div>
      </div><div class="modal-footer"><button type="button" class="button" data-action="close-modal">Cancel</button><button class="button primary" type="submit">${edit?"Save changes":"Add skill"}</button></div></form>`);
  }

  function sessionForm() {
    showModal("Log a coding session","Record time you want included in your personal activity and productivity.",`<form id="session-form"><div class="field-grid">
      <div class="form-field"><label for="session-date">Date *</label><input type="date" id="session-date" name="date" max="${todayString()}" value="${todayString()}" required></div>
      <div class="form-field"><label for="session-duration">Duration (minutes) *</label><input type="number" min="1" max="1440" id="session-duration" name="duration" required placeholder="45"></div>
      <div class="form-field full"><label for="session-tech">Technology</label><input id="session-tech" name="technology" maxlength="80" placeholder="e.g. JavaScript, Rust"></div>
      <div class="form-field full"><label for="session-notes">Notes</label><textarea id="session-notes" name="notes" maxlength="400" placeholder="What did you work on?"></textarea></div>
      </div><div class="modal-footer"><button type="button" class="button" data-action="close-modal">Cancel</button><button class="button primary" type="submit">Save session</button></div></form>`);
  }

  function confirmDialog(title, body, confirmText, onConfirm, danger = true) {
    showModal(title,body,`<div class="modal-footer"><button type="button" class="button" data-action="close-modal">Cancel</button><button type="button" class="button ${danger?"danger":"primary"}" id="confirm-action">${confirmText}</button></div>`);
    $("#confirm-action").addEventListener("click",()=>{closeModal();onConfirm();},{once:true});
  }

  function validFormDatePair(start, target) {
    return !start || !target || target >= start;
  }

  async function fetchGithub(username) {
    const clean=username.trim();
    if(!/^[A-Za-z0-9-]{1,39}$/.test(clean)||clean.startsWith("-")||clean.endsWith("-")||clean.includes("--")){
      notify("Enter a valid GitHub username.", "error");
      return;
    }
    const button=$('[data-action="fetch-github"]')||$('[data-action="refresh-github"]');
    if(button){button.disabled=true;button.textContent="Loading…";}
    const githubPanel=$("#app-content");
    if(githubPanel&&!state.github.profile) {
      const slot=$(".panel",githubPanel);
      if(slot)slot.insertAdjacentHTML("beforeend",`<div class="loading-skeleton" style="margin-top:15px" aria-label="Loading GitHub data"></div>`);
    }
    try{
      const profileResponse=await fetch(`https://api.github.com/users/${encodeURIComponent(clean)}`,{headers:{Accept:"application/vnd.github+json"}});
      if(profileResponse.status===404)throw new Error("GitHub username not found. Check the spelling and try again.");
      if(profileResponse.status===403||profileResponse.status===429)throw new Error("GitHub API rate limit reached. Wait a little and try again.");
      if(!profileResponse.ok)throw new Error(`GitHub profile request failed (${profileResponse.status}).`);
      const profile=await profileResponse.json();
      const repos=[];
      for(let page=1;;page++){
        const reposResponse=await fetch(`https://api.github.com/users/${encodeURIComponent(clean)}/repos?per_page=100&page=${page}&sort=updated&type=owner`,{headers:{Accept:"application/vnd.github+json"}});
        if(reposResponse.status===403||reposResponse.status===429)throw new Error("GitHub rate limit reached while loading repositories. Your profile was not updated; try again later.");
        if(!reposResponse.ok)throw new Error(`GitHub repositories request failed (${reposResponse.status}).`);
        const batch=await reposResponse.json();
        if(!Array.isArray(batch))throw new Error("GitHub returned an unexpected repository response.");
        repos.push(...batch);
        if(batch.length<100)break;
      }
      state.github={profile,repos,fetchedAt:new Date().toISOString(),error:null};
      state.preferences.username=profile.login;
      saveState();
      notify(`Loaded public GitHub data for @${profile.login}.`);
      if(activePage==="github"&&$("#github-username"))render();
      else if(activePage==="github")render();
      else navigate("github");
    }catch(error){
      console.error("GitHub API request failed:",error);
      state.github.error=error.message||"Could not connect to GitHub.";
      notify(state.github.error,"error");
      render();
    }finally{
      const current=$('[data-action="fetch-github"]')||$('[data-action="refresh-github"]');
      if(current){current.disabled=false;current.textContent=state.github.profile?"↻ Refresh":"Fetch public profile";}
    }
  }

  function exportData() {
    const blob=new Blob([JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob);
    const anchor=document.createElement("a");
    anchor.href=url;
    anchor.download=`devpulse-backup-${todayString()}.json`;
    anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    notify("Your DevPulse data was exported.");
  }

  function validImportedData(data) {
    return data && typeof data==="object" && Array.isArray(data.projects) && Array.isArray(data.skills) && Array.isArray(data.sessions) &&
      data.preferences && typeof data.preferences==="object" &&
      data.projects.every(project=>Boolean(normalizeProject(project))) &&
      data.skills.every(skill=>Boolean(normalizeSkill(skill))) &&
      data.sessions.every(session=>Boolean(normalizeSession(session)));
  }

  function importData(file) {
    if(!file)return;
    if(file.size>5_000_000){notify("Import file is too large (maximum 5 MB).","error");return;}
    const reader=new FileReader();
    reader.onload=()=>{
      try{
        const imported=JSON.parse(reader.result);
        if(!validImportedData(imported))throw new Error("This file is not a valid DevPulse backup.");
        confirmDialog("Import DevPulse data",`This replaces ${state.projects.length} projects, ${state.skills.length} skills, and ${state.sessions.length} sessions currently in this browser with the imported backup. This cannot be undone.`, "Import and replace",()=>{
          state={...structuredClone(DEFAULT_STATE),...imported,version:VERSION,preferences:{...DEFAULT_STATE.preferences,...imported.preferences},github:{...DEFAULT_STATE.github,...(imported.github||{})}};
          saveState();navigate(activePage);notify("DevPulse backup imported.");
        });
      }catch(error){notify(error.message||"Could not read this JSON backup.","error");}
    };
    reader.onerror=()=>notify("Could not read the selected file.","error");
    reader.readAsText(file);
  }

  function searchAll(query) {
    const q=query.trim();
    if(!q)return;
    const lower=q.toLowerCase();
    if(state.projects.some(p=>`${p.name} ${p.description} ${p.technologies}`.toLowerCase().includes(lower))){projectFilters.query=q;navigate("projects");return;}
    if(state.skills.some(s=>`${s.name} ${s.category} ${s.goal}`.toLowerCase().includes(lower))){skillQuery=q;navigate("skills");notify(`Showing skills related to “${q}”.`,"info");return;}
    if(state.github.repos.some(r=>`${r.name} ${r.description} ${r.language}`.toLowerCase().includes(lower))){repoFilters.query=q;navigate("github");return;}
    notify(`No project, skill, or loaded repository matched “${q}”.`,"info");
  }

  document.addEventListener("click",event=>{
    const pageLink=event.target.closest("[data-page]");
    if(pageLink){event.preventDefault();navigate(pageLink.dataset.page);return;}
    const action=event.target.closest("[data-action]");
    if(!action)return;
    const name=action.dataset.action;
    if(name==="close-modal"){closeModal();return;}
    if(name==="add-project"){projectForm();return;}
    if(name==="edit-project"){const project=state.projects.find(p=>p.id===action.dataset.id);if(project)projectForm(project);return;}
    if(name==="delete-project"){
      const p=state.projects.find(x=>x.id===action.dataset.id);if(!p)return;
      confirmDialog("Delete project?",`“${p.name}” will be permanently removed from this browser.`, "Delete project",()=>{state.projects=state.projects.filter(x=>x.id!==p.id);saveState();render();notify("Project deleted.");});return;
    }
    if(name==="add-skill"){skillForm();return;}
    if(name==="edit-skill"){const skill=state.skills.find(s=>s.id===action.dataset.id);if(skill)skillForm(skill);return;}
    if(name==="delete-skill"){
      const s=state.skills.find(x=>x.id===action.dataset.id);if(!s)return;
      confirmDialog("Delete tracked skill?",`“${s.name}” will be removed from your skill tracker.`, "Delete skill",()=>{state.skills=state.skills.filter(x=>x.id!==s.id);saveState();render();notify("Skill removed.");});return;
    }
    if(name==="add-session"){sessionForm();return;}
    if(name==="delete-session"){
      confirmDialog("Delete coding session?","This session will be removed from productivity totals, charts, and streaks.", "Delete session",()=>{state.sessions=state.sessions.filter(s=>s.id!==action.dataset.id);saveState();render();notify("Session deleted.");});return;
    }
    if(name==="clear-session-dates"){productivityFilters={from:"",to:""};render();return;}
    if(name==="fetch-github"){const input=$("#github-username");fetchGithub(input?.value||state.preferences.username);return;}
    if(name==="connect-github"){
      if(state.github.profile){
        showModal("Connect a GitHub account","Fetch public profile and repository data with no personal access token.",`<form id="github-change-form"><div class="form-field"><label for="github-new-username">GitHub username</label><input required id="github-new-username" name="username" maxlength="39" pattern="[A-Za-z0-9-]{1,39}" value="${esc(state.preferences.username)}" placeholder="GitHub username" autocomplete="username"></div><div class="modal-footer"><button type="button" class="button" data-action="close-modal">Cancel</button><button class="button primary" type="submit">Fetch public data</button></div></form>`);
      }else{
        if(activePage!=="github")navigate("github");
        setTimeout(()=>$("#github-username")?.focus(),0);
      }
      return;
    }
    if(name==="refresh-github"){fetchGithub(state.preferences.username||state.github.profile?.login||"");return;}
    if(name==="contribution-view"){contributionView=action.dataset.view;render();return;}
    if(name==="export-data"){exportData();return;}
    if(name==="import-data"){$("#import-file").click();return;}
    if(name==="reset-data"){
      confirmDialog("Reset DevPulse?", "This permanently deletes all projects, skills, coding sessions, preferences, and cached GitHub data in this browser.", "Delete all local data",()=>{localStorage.removeItem(STORAGE_KEY);state=structuredClone(DEFAULT_STATE);navigate("overview");notify("Workspace data reset.");});return;
    }
  });

  document.addEventListener("submit",event=>{
    const form=event.target;
    if(!(form instanceof HTMLFormElement))return;
    if(form.id==="project-form"){
      event.preventDefault();
      const data=new FormData(form);
      const startDate=String(data.get("startDate")||"");
      const targetDate=String(data.get("targetDate")||"");
      if(startDate&&!validDate(startDate)||targetDate&&!validDate(targetDate)){notify("Enter valid project dates.","error");return;}
      if(!validFormDatePair(startDate,targetDate)){notify("Target date must be on or after the start date.","error");return;}
      const project={id:form.dataset.id||id(),name:String(data.get("name")).trim(),description:String(data.get("description")).trim(),technologies:String(data.get("technologies")).trim(),startDate,targetDate,status:String(data.get("status")),priority:String(data.get("priority")),progress:Number(data.get("progress")),createdAt:state.projects.find(p=>p.id===form.dataset.id)?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
      if(!project.name){notify("Project name is required.","error");return;}
      const index=state.projects.findIndex(p=>p.id===project.id);
      if(index>=0)state.projects[index]=project;else state.projects.push(project);
      saveState();closeModal();render();notify(index>=0?"Project updated.":"Project created.");return;
    }
    if(form.id==="skill-form"){
      event.preventDefault();
      const data=new FormData(form),progress=Math.max(0,Math.min(100,Number(data.get("progress"))));
      const completed=data.get("completed")==="on"||progress===100;
      const skill={id:form.dataset.id||id(),name:String(data.get("name")).trim(),category:String(data.get("category")),goal:String(data.get("goal")).trim(),progress:completed?100:progress,completed,createdAt:state.skills.find(s=>s.id===form.dataset.id)?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
      if(!skill.name){notify("Skill name is required.","error");return;}
      const index=state.skills.findIndex(s=>s.id===skill.id);
      if(index>=0)state.skills[index]=skill;else state.skills.push(skill);
      saveState();closeModal();render();notify(index>=0?"Skill updated.":"Skill added.");return;
    }
    if(form.id==="session-form"){
      event.preventDefault();
      const data=new FormData(form),date=String(data.get("date")),duration=Number(data.get("duration"));
      if(!validDate(date)||date>todayString()){notify("Select a valid date up to today.","error");return;}
      if(!Number.isInteger(duration)||duration<1||duration>1440){notify("Duration must be from 1 to 1,440 minutes.","error");return;}
      state.sessions.push({id:id(),date,duration,technology:String(data.get("technology")).trim(),notes:String(data.get("notes")).trim(),createdAt:new Date().toISOString()});
      saveState();closeModal();render();notify("Coding session saved.");return;
    }
    if(form.id==="settings-form"){
      event.preventDefault();
      const data=new FormData(form);
      const username=String(data.get("username")||"").trim();
      if(username&&!/^[A-Za-z0-9-]{1,39}$/.test(username)){notify("Enter a valid GitHub username.","error");return;}
      state.preferences.displayName=String(data.get("displayName")||"").trim();
      state.preferences.username=username;
      saveState();render();notify("Profile preferences saved.");return;
    }
    if(form.id==="github-change-form"){
      event.preventDefault();
      const username=String(new FormData(form).get("username")||"").trim();
      if(!/^[A-Za-z0-9-]{1,39}$/.test(username)){notify("Enter a valid GitHub username.","error");return;}
      closeModal();
      fetchGithub(username);
    }
  });

  document.addEventListener("input",event=>{
    const target=event.target;
    if(target.id==="project-progress")$("#progress-output").textContent=`${target.value}%`;
    if(target.id==="skill-progress")$("#skill-progress-output").textContent=`${target.value}%`;
    if(target.id==="repo-search"){repoFilters.query=target.value;renderKeepingSearch("repo-search");}
    if(target.id==="project-search"){projectFilters.query=target.value;renderKeepingSearch("project-search");}
    if(target.id==="skill-search"){skillQuery=target.value;renderKeepingSearch("skill-search");}
    if(target.id==="global-search"&&target.value.length===0)target.removeAttribute("data-query");
  });

  document.addEventListener("change",event=>{
    const target=event.target;
    if(target.id==="repo-language"){repoFilters.language=target.value;render();}
    if(target.id==="repo-sort"){repoFilters.sort=target.value;render();}
    if(target.id==="project-status-filter"){projectFilters.status=target.value;render();}
    if(target.id==="project-priority-filter"){projectFilters.priority=target.value;render();}
    if(target.id==="theme-select"){state.preferences.theme=target.value;saveState();render();}
    if(target.id==="session-from"||target.id==="session-to"){
      const nextFilters={from:$("#session-from")?.value||"",to:$("#session-to")?.value||""};
      if(nextFilters.from&&nextFilters.to&&nextFilters.from>nextFilters.to){
        notify("Start date must be on or before the end date.","error");
        render();
        return;
      }
      productivityFilters=nextFilters;
      render();
    }
    if(target.id==="import-file"){importData(target.files?.[0]);target.value="";}
  });

  $("#collapse-sidebar").addEventListener("click",()=>$("#sidebar").classList.toggle("collapsed"));
  $("#mobile-menu").addEventListener("click",()=>$("#sidebar").classList.toggle("mobile-open"));
  $("#profile-shortcut").addEventListener("click",()=>navigate("settings"));
  $("#notifications-button").addEventListener("click",()=>notify(state.github.error||`${state.sessions.length} sessions · ${state.projects.length} projects · ${getAchievements().badges.filter(b=>b.unlocked).length} achievements unlocked.`,"info"));
  $("#modal-backdrop").addEventListener("click",event=>{if(event.target.id==="modal-backdrop")closeModal();});
  $("#global-search").addEventListener("keydown",event=>{
    if(event.key==="Enter"){event.preventDefault();searchAll(event.currentTarget.value);}
    if(event.key==="Escape"){event.currentTarget.value="";event.currentTarget.blur();}
  });
  document.addEventListener("keydown",event=>{
    if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==="k"){event.preventDefault();$("#global-search").focus();}
  });
  const syncPageFromLocation=()=>{
    const page=location.hash.slice(1);
    if(pageLabels[page]&&page!==activePage)navigate(page);
  };
  window.addEventListener("popstate",syncPageFromLocation);
  window.addEventListener("hashchange",syncPageFromLocation);

  $("#modal").addEventListener("input",event=>{
    if(event.target.id==="project-progress")$("#progress-output").textContent=`${event.target.value}%`;
    if(event.target.id==="skill-progress")$("#skill-progress-output").textContent=`${event.target.value}%`;
  });

  if(location.hash&&pageLabels[location.hash.slice(1)])activePage=location.hash.slice(1);
  updateChrome();
  render();
  if(state.preferences.username&&!state.github.profile){
    fetchGithub(state.preferences.username);
  }
})();
