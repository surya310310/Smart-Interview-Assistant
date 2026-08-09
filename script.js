/* =========================================================
   Smart Interview Preparation Assistant — Frontend Logic
   Vanilla JS. Talks to the Python backend via fetch().
   ========================================================= */

const API = {
  questions: "/api/questions",
  results: "/api/results",
  bookmarks: "/api/bookmarks",
};

const ROLE_LABELS = {
  python: "Python Developer",
  java: "Java Developer",
  frontend: "Frontend Developer",
};

const TOPIC_LABELS = {
  basics: "Basics", data_types: "Data Types", operators: "Operators",
  conditional_statements: "Conditional Statements", loops: "Loops", functions: "Functions",
  lists: "Lists", tuples: "Tuples", sets: "Sets", dictionaries: "Dictionaries",
  oop: "OOP", exception_handling: "Exception Handling", file_handling: "File Handling",
  numpy: "NumPy", arrays: "Arrays", strings: "Strings", collections: "Collections",
  html: "HTML", css: "CSS", javascript: "JavaScript", dom: "DOM", events: "Events",
  array_methods: "Array Methods", fetch_api: "Fetch API",
};

const QUIZ_TIME_PER_QUESTION = 30; // seconds

// ---------------------------------------------------------------------
// App state
// ---------------------------------------------------------------------

const state = {
  summary: null,          // {role: {topic: count}}
  totalQuestions: 0,
  results: [],
  bookmarks: [],

  practice: { role: null, topic: null, questions: [], index: 0, selected: null, answered: false, attempted: 0, correct: 0 },
  quiz: { role: null, topic: null, questions: [], index: 0, selected: null, score: 0, timer: null, timeLeft: QUIZ_TIME_PER_QUESTION },
  bookmarkSession: { questions: [], index: 0, selected: null, answered: false },
};

// ---------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------

function $(id) { return document.getElementById(id); }

function showToast(message, type = "") {
  const toast = $("toast");
  toast.textContent = message;
  toast.className = "toast visible" + (type ? ` toast-${type}` : "");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { toast.className = "toast"; }, 2600);
}

async function apiGet(url) {
  try {
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok || data.success === false) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  } catch (err) {
    showToast(err.message || "Network error. Please try again.", "error");
    throw err;
  }
}

async function apiPost(url, body) {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok || data.success === false) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  } catch (err) {
    showToast(err.message || "Network error. Please try again.", "error");
    throw err;
  }
}

async function apiDelete(url) {
  try {
    const res = await fetch(url, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok || data.success === false) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  } catch (err) {
    showToast(err.message || "Network error. Please try again.", "error");
    throw err;
  }
}

function shuffleCopy(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function topicLabel(t) { return TOPIC_LABELS[t] || t; }
function roleLabel(r) { return ROLE_LABELS[r] || r; }

// ---------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------

const TOP_LEVEL_ROUTES = ["dashboard", "practice", "quiz", "bookmarks", "progress"];

function showView(routeId) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  const target = $(`view-${routeId}`);
  if (target) target.classList.add("active");

  // Update sidebar active tab (map sub-routes to their top-level tab)
  let topLevel = routeId;
  if (routeId.startsWith("practice")) topLevel = "practice";
  if (routeId.startsWith("quiz")) topLevel = "quiz";
  if (routeId.startsWith("bookmark")) topLevel = "bookmarks";
  document.querySelectorAll(".nav-tab").forEach(tab => {
    tab.classList.toggle("active", tab.dataset.route === topLevel);
  });

  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  closeMobileSidebar();
}

function navigateTo(route) {
  switch (route) {
    case "dashboard": loadDashboard(); showView("dashboard"); break;
    case "practice": loadRoleCards("practice"); showView("practice"); break;
    case "quiz": loadRoleCards("quiz"); showView("quiz"); break;
    case "bookmarks": loadBookmarks(); showView("bookmarks"); break;
    case "progress": loadProgress(); showView("progress"); break;
    default: showView("dashboard");
  }
}

// ---------------------------------------------------------------------
// Sidebar / mobile nav
// ---------------------------------------------------------------------

function openMobileSidebar() {
  $("sidebar").classList.add("open");
  $("sidebarOverlay").classList.add("visible");
}
function closeMobileSidebar() {
  $("sidebar").classList.remove("open");
  $("sidebarOverlay").classList.remove("visible");
}

// ---------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------

async function loadDashboard() {
  try {
    const [qData, rData] = await Promise.all([
      apiGet(API.questions),
      apiGet(API.results),
    ]);
    state.summary = qData.summary;
    state.totalQuestions = qData.total_questions;
    state.results = rData.results;

    const attempted = state.results.reduce((sum, r) => sum + r.total, 0);
    const correct = state.results.reduce((sum, r) => sum + r.correct, 0);
    const avg = state.results.length
      ? Math.round(state.results.reduce((s, r) => s + r.percentage, 0) / state.results.length)
      : 0;

    $("statTotal").textContent = state.totalQuestions;
    $("statAttempted").textContent = attempted;
    $("statCorrect").textContent = correct;
    $("statAverage").textContent = state.results.length ? `${avg}%` : "—";

    updateGauge(avg);
  } catch (e) { /* toast already shown */ }
}

function updateGauge(percent) {
  const circumference = 251; // matches path length approximation for the arc
  const offset = circumference - (circumference * Math.min(percent, 100)) / 100;
  $("gaugeFill").style.strokeDashoffset = offset;
  $("gaugeValue").textContent = `${percent}%`;
}

// ---------------------------------------------------------------------
// Role / Topic card rendering (shared by Practice + Quiz)
// ---------------------------------------------------------------------

async function loadRoleCards(mode) {
  const gridId = mode === "practice" ? "roleGridPractice" : "roleGridQuiz";
  const grid = $(gridId);
  grid.innerHTML = `<div class="loading-state">Loading roles…</div>`;

  try {
    if (!state.summary) {
      const qData = await apiGet(API.questions);
      state.summary = qData.summary;
      state.totalQuestions = qData.total_questions;
    }
    grid.innerHTML = "";
    Object.keys(state.summary).forEach(role => {
      const count = Object.values(state.summary[role]).reduce((a, b) => a + b, 0);
      const card = document.createElement("div");
      card.className = "pick-card";
      card.innerHTML = `
        <h3>${roleLabel(role)}</h3>
        <span class="pick-count">${count} questions available</span>
        <button class="btn btn-primary">Start</button>
      `;
      card.querySelector("button").addEventListener("click", () => {
        if (mode === "practice") loadTopicCards("practice", role);
        else loadTopicCards("quiz", role);
      });
      grid.appendChild(card);
    });
  } catch (e) {
    grid.innerHTML = `<div class="empty-state"><p>Couldn't load roles right now.</p></div>`;
  }
}

async function loadTopicCards(mode, role) {
  const isPractice = mode === "practice";
  const gridId = isPractice ? "topicGridPractice" : "topicGridQuiz";
  const labelId = isPractice ? "practiceRoleLabel" : "quizRoleLabel";
  const viewId = isPractice ? "practice-topics" : "quiz-topics";

  $(labelId).textContent = roleLabel(role);
  const grid = $(gridId);
  grid.innerHTML = `<div class="loading-state">Loading topics…</div>`;
  showView(viewId);

  try {
    const topics = state.summary[role];
    grid.innerHTML = "";
    Object.entries(topics).forEach(([topic, count]) => {
      const card = document.createElement("div");
      card.className = "pick-card";
      card.innerHTML = `
        <h3>${topicLabel(topic)}</h3>
        <span class="pick-count">${count} questions</span>
        <button class="btn btn-primary">${isPractice ? "Start Practice" : "Start Quiz"}</button>
      `;
      card.querySelector("button").addEventListener("click", () => {
        if (isPractice) startPractice(role, topic);
        else startQuiz(role, topic);
      });
      grid.appendChild(card);
    });
    if (Object.keys(topics).length === 0) {
      grid.innerHTML = `<div class="empty-state"><p>No topics found for this role.</p></div>`;
    }
  } catch (e) {
    grid.innerHTML = `<div class="empty-state"><p>Couldn't load topics right now.</p></div>`;
  }
}

// ---------------------------------------------------------------------
// PRACTICE MODE
// ---------------------------------------------------------------------

async function startPractice(role, topic) {
  showView("practice-session");
  $("practiceCard").hidden = false;
  $("practiceEmptyState").hidden = true;
  $("practiceQuestionText").textContent = "Loading question…";

  try {
    const data = await apiGet(`${API.questions}?role=${role}&topic=${topic}`);
    const questions = shuffleCopy(data.questions || []);
    state.practice = { role, topic, questions, index: 0, selected: null, answered: false, attempted: 0, correct: 0 };

    if (questions.length === 0) {
      $("practiceCard").hidden = true;
      $("practiceEmptyState").hidden = false;
      return;
    }
    renderPracticeQuestion();
  } catch (e) {
    $("practiceCard").hidden = true;
    $("practiceEmptyState").hidden = false;
  }
}

function renderPracticeQuestion() {
  const p = state.practice;
  const q = p.questions[p.index];
  p.selected = null;
  p.answered = false;

  $("practiceProgressTag").textContent = `Q ${p.index + 1} / ${p.questions.length}`;
  $("practiceMeta").textContent = `${roleLabel(p.role)} · ${topicLabel(p.topic)}`;
  $("practiceQuestionText").textContent = q.question;

  const optionsWrap = $("practiceOptions");
  optionsWrap.innerHTML = "";
  q.options.forEach(opt => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    btn.textContent = opt;
    btn.addEventListener("click", () => selectPracticeOption(btn, opt));
    optionsWrap.appendChild(btn);
  });

  $("practiceFeedback").className = "feedback";
  $("practiceFeedback").innerHTML = "";
  $("practiceSubmitBtn").hidden = false;
  $("practiceSubmitBtn").disabled = true;
  $("practiceNextBtn").hidden = true;
  updatePracticeBookmarkLabel();
}

function selectPracticeOption(btn, opt) {
  if (state.practice.answered) return;
  document.querySelectorAll("#practiceOptions .option-btn").forEach(b => b.classList.remove("selected"));
  btn.classList.add("selected");
  state.practice.selected = opt;
  $("practiceSubmitBtn").disabled = false;
}

function submitPracticeAnswer() {
  const p = state.practice;
  if (p.selected === null || p.answered) return;
  const q = p.questions[p.index];
  p.answered = true;
  p.attempted++;
  const isCorrect = p.selected === q.answer;
  if (isCorrect) p.correct++;

  document.querySelectorAll("#practiceOptions .option-btn").forEach(b => {
    b.disabled = true;
    if (b.textContent === q.answer) b.classList.add("correct");
    else if (b.textContent === p.selected) b.classList.add("incorrect");
  });

  const fb = $("practiceFeedback");
  fb.className = `feedback visible ${isCorrect ? "is-correct" : "is-incorrect"}`;
  fb.innerHTML = `<strong>${isCorrect ? "Correct!" : `Incorrect — the right answer is "${q.answer}".`}</strong>
    <div class="fb-explain">${q.explanation || ""}</div>`;

  $("practiceSubmitBtn").hidden = true;
  $("practiceNextBtn").hidden = false;
}

function nextPracticeQuestion() {
  const p = state.practice;
  if (p.index < p.questions.length - 1) {
    p.index++;
    renderPracticeQuestion();
  } else {
    showToast("You've completed all questions in this topic.", "success");
    navigateTo("practice");
  }
}

function updatePracticeBookmarkLabel() {
  const p = state.practice;
  const q = p.questions[p.index];
  const isBookmarked = state.bookmarks.some(b => b.role === p.role && b.topic === p.topic && b.question_id === q.id);
  $("practiceBookmarkBtn").textContent = isBookmarked ? "★ Bookmarked" : "☆ Bookmark this question";
}

async function togglePracticeBookmark() {
  const p = state.practice;
  const q = p.questions[p.index];
  const existing = state.bookmarks.find(b => b.role === p.role && b.topic === p.topic && b.question_id === q.id);

  if (existing) {
    await apiDelete(`${API.bookmarks}?id=${existing.id}`);
    state.bookmarks = state.bookmarks.filter(b => b.id !== existing.id);
    showToast("Bookmark removed.");
  } else {
    const res = await apiPost(API.bookmarks, {
      role: p.role, topic: p.topic, question_id: q.id,
      question: q.question, options: q.options, answer: q.answer, explanation: q.explanation,
    });
    state.bookmarks.push(res.bookmark);
    showToast("Question bookmarked.", "success");
  }
  updatePracticeBookmarkLabel();
}

// ---------------------------------------------------------------------
// QUIZ MODE
// ---------------------------------------------------------------------

async function startQuiz(role, topic) {
  showView("quiz-session");
  $("quizQuestionText").textContent = "Loading question…";

  try {
    const data = await apiGet(`${API.questions}?role=${role}&topic=${topic}&quiz=true`);
    const questions = data.questions || [];
    if (questions.length === 0) {
      showToast("No questions available for this topic.", "error");
      navigateTo("quiz");
      return;
    }
    state.quiz = { role, topic, questions, index: 0, selected: null, score: 0, timer: null, timeLeft: QUIZ_TIME_PER_QUESTION };
    renderQuizQuestion();
  } catch (e) {
    navigateTo("quiz");
  }
}

function renderQuizQuestion() {
  const qz = state.quiz;
  const q = qz.questions[qz.index];
  qz.selected = null;

  $("quizProgressTag").textContent = `Q ${qz.index + 1} / ${qz.questions.length}`;
  $("quizMeta").textContent = `${roleLabel(qz.role)} · ${topicLabel(qz.topic)}`;
  $("quizQuestionText").textContent = q.question;

  const optionsWrap = $("quizOptions");
  optionsWrap.innerHTML = "";
  q.options.forEach(opt => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    btn.textContent = opt;
    btn.addEventListener("click", () => {
      if (qz.locked) return;
      document.querySelectorAll("#quizOptions .option-btn").forEach(b => b.classList.remove("selected"));
      btn.classList.add("selected");
      qz.selected = opt;
      $("quizSubmitBtn").disabled = false;
    });
    optionsWrap.appendChild(btn);
  });

  qz.locked = false;
  $("quizSubmitBtn").disabled = true;
  $("quizSubmitBtn").textContent = "Submit Answer";
  startQuizTimer();
}

function startQuizTimer() {
  clearInterval(state.quiz.timer);
  state.quiz.timeLeft = QUIZ_TIME_PER_QUESTION;
  updateTimerDisplay();

  state.quiz.timer = setInterval(() => {
    state.quiz.timeLeft--;
    updateTimerDisplay();
    if (state.quiz.timeLeft <= 0) {
      clearInterval(state.quiz.timer);
      lockQuizQuestion(true);
    }
  }, 1000);
}

function updateTimerDisplay() {
  const t = state.quiz.timeLeft;
  const mm = String(Math.floor(Math.max(t, 0) / 60)).padStart(2, "0");
  const ss = String(Math.max(t, 0) % 60).padStart(2, "0");
  const el = $("quizTimer");
  el.textContent = `${mm}:${ss}`;
  el.classList.toggle("timer-warning", t <= 10);
}

function lockQuizQuestion(timedOut) {
  const qz = state.quiz;
  if (qz.locked) return;
  qz.locked = true;
  clearInterval(qz.timer);

  const q = qz.questions[qz.index];
  const isCorrect = qz.selected === q.answer;
  if (isCorrect) qz.score++;

  document.querySelectorAll("#quizOptions .option-btn").forEach(b => {
    b.disabled = true;
    if (b.textContent === q.answer) b.classList.add("correct");
    else if (b.textContent === qz.selected) b.classList.add("incorrect");
  });

  $("quizSubmitBtn").textContent = qz.index < qz.questions.length - 1 ? "Next Question" : "Finish Quiz";
  $("quizSubmitBtn").disabled = false;

  if (timedOut) showToast("Time's up for that question.", "error");
}

function handleQuizSubmit() {
  const qz = state.quiz;
  if (!qz.locked) {
    lockQuizQuestion(false);
    return;
  }
  if (qz.index < qz.questions.length - 1) {
    qz.index++;
    renderQuizQuestion();
  } else {
    finishQuiz();
  }
}

async function finishQuiz() {
  clearInterval(state.quiz.timer);
  const qz = state.quiz;
  const total = qz.questions.length;
  const score = qz.score;
  const percentage = Math.round((score / total) * 100);

  try {
    await apiPost(API.results, { role: qz.role, topic: qz.topic, mode: "quiz", score, total });
    const rData = await apiGet(API.results);
    state.results = rData.results;
  } catch (e) { /* toast already shown, still show result screen */ }

  $("resultScore").textContent = `${score}/${total}`;
  $("resultPercentage").textContent = `${percentage}%`;
  $("resultCorrect").textContent = score;
  $("resultWrong").textContent = total - score;
  $("resultTotal").textContent = total;

  let message = "Keep practicing — you'll get there!";
  if (percentage >= 90) message = "Outstanding! You're interview-ready.";
  else if (percentage >= 70) message = "Excellent! Keep it up!";
  else if (percentage >= 50) message = "Good effort — a bit more practice will help.";
  $("resultMessage").textContent = message;

  showView("quiz-result");
}

// ---------------------------------------------------------------------
// BOOKMARKS
// ---------------------------------------------------------------------

async function loadBookmarks() {
  const list = $("bookmarkList");
  list.innerHTML = `<div class="loading-state">Loading bookmarks…</div>`;
  $("bookmarkEmptyState").hidden = true;
  $("bookmarkActions").hidden = true;

  try {
    const data = await apiGet(API.bookmarks);
    state.bookmarks = data.bookmarks;
    list.innerHTML = "";

    if (state.bookmarks.length === 0) {
      $("bookmarkEmptyState").hidden = false;
      return;
    }

    $("bookmarkActions").hidden = false;
    state.bookmarks.forEach(b => {
      const item = document.createElement("div");
      item.className = "bookmark-item";
      item.innerHTML = `
        <div class="bm-info">
          <div class="bm-meta">${roleLabel(b.role)} · ${topicLabel(b.topic)}</div>
          <p>${b.question}</p>
        </div>
        <button class="bm-remove">✕ Remove</button>
      `;
      item.querySelector(".bm-remove").addEventListener("click", async () => {
        await apiDelete(`${API.bookmarks}?id=${b.id}`);
        showToast("Bookmark removed.");
        loadBookmarks();
      });
      list.appendChild(item);
    });
  } catch (e) {
    list.innerHTML = "";
    $("bookmarkEmptyState").hidden = false;
  }
}

function startBookmarkPractice() {
  if (state.bookmarks.length === 0) {
    showToast("No bookmarks to practice yet.", "error");
    return;
  }
  state.bookmarkSession = { questions: shuffleCopy(state.bookmarks), index: 0, selected: null, answered: false };
  showView("bookmark-session");
  renderBookmarkQuestion();
}

function renderBookmarkQuestion() {
  const s = state.bookmarkSession;
  const b = s.questions[s.index];
  s.selected = null;
  s.answered = false;

  $("bookmarkProgressTag").textContent = `Q ${s.index + 1} / ${s.questions.length}`;
  $("bookmarkMeta").textContent = `${roleLabel(b.role)} · ${topicLabel(b.topic)}`;
  $("bookmarkQuestionText").textContent = b.question;

  const optionsWrap = $("bookmarkOptions");
  optionsWrap.innerHTML = "";
  (b.options || []).forEach(opt => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    btn.textContent = opt;
    btn.addEventListener("click", () => {
      if (s.answered) return;
      document.querySelectorAll("#bookmarkOptions .option-btn").forEach(x => x.classList.remove("selected"));
      btn.classList.add("selected");
      s.selected = opt;
      $("bookmarkSubmitBtn").disabled = false;
    });
    optionsWrap.appendChild(btn);
  });

  $("bookmarkFeedback").className = "feedback";
  $("bookmarkFeedback").innerHTML = "";
  $("bookmarkSubmitBtn").hidden = false;
  $("bookmarkSubmitBtn").disabled = true;
  $("bookmarkNextBtn").hidden = true;
}

function submitBookmarkAnswer() {
  const s = state.bookmarkSession;
  if (s.selected === null || s.answered) return;
  const b = s.questions[s.index];
  s.answered = true;
  const isCorrect = s.selected === b.answer;

  document.querySelectorAll("#bookmarkOptions .option-btn").forEach(btn => {
    btn.disabled = true;
    if (btn.textContent === b.answer) btn.classList.add("correct");
    else if (btn.textContent === s.selected) btn.classList.add("incorrect");
  });

  const fb = $("bookmarkFeedback");
  fb.className = `feedback visible ${isCorrect ? "is-correct" : "is-incorrect"}`;
  fb.innerHTML = `<strong>${isCorrect ? "Correct!" : `Incorrect — the right answer is "${b.answer}".`}</strong>
    <div class="fb-explain">${b.explanation || ""}</div>`;

  $("bookmarkSubmitBtn").hidden = true;
  $("bookmarkNextBtn").hidden = false;
}

function nextBookmarkQuestion() {
  const s = state.bookmarkSession;
  if (s.index < s.questions.length - 1) {
    s.index++;
    renderBookmarkQuestion();
  } else {
    showToast("You've reviewed all bookmarked questions.", "success");
    navigateTo("bookmarks");
  }
}

async function removeCurrentBookmark() {
  const s = state.bookmarkSession;
  const b = s.questions[s.index];
  await apiDelete(`${API.bookmarks}?id=${b.id}`);
  showToast("Bookmark removed.");
  s.questions.splice(s.index, 1);
  if (s.questions.length === 0) {
    navigateTo("bookmarks");
    return;
  }
  if (s.index >= s.questions.length) s.index = s.questions.length - 1;
  renderBookmarkQuestion();
}

// ---------------------------------------------------------------------
// PROGRESS
// ---------------------------------------------------------------------

async function loadProgress() {
  try {
    const data = await apiGet(API.results);
    state.results = data.results;

    const totalQuizzes = state.results.length;
    const avg = totalQuizzes ? Math.round(state.results.reduce((s, r) => s + r.percentage, 0) / totalQuizzes) : 0;
    const best = totalQuizzes ? Math.max(...state.results.map(r => r.percentage)) : 0;
    const attempted = state.results.reduce((s, r) => s + r.total, 0);
    const correct = state.results.reduce((s, r) => s + r.correct, 0);
    const accuracy = attempted ? Math.round((correct / attempted) * 100) : 0;

    $("progTotalQuizzes").textContent = totalQuizzes;
    $("progAverage").textContent = totalQuizzes ? `${avg}%` : "—";
    $("progBest").textContent = totalQuizzes ? `${best}%` : "—";
    $("progAccuracy").textContent = totalQuizzes ? `${accuracy}%` : "—";

    const tbody = $("historyTableBody");
    tbody.innerHTML = "";
    if (state.results.length === 0) {
      $("historyEmptyState").hidden = false;
      $("historyTable").hidden = true;
      return;
    }
    $("historyEmptyState").hidden = true;
    $("historyTable").hidden = false;

    [...state.results].reverse().forEach(r => {
      const tr = document.createElement("tr");
      const date = new Date(r.timestamp);
      const dateStr = isNaN(date) ? r.timestamp : date.toLocaleString();
      tr.innerHTML = `
        <td>${dateStr}</td>
        <td>${roleLabel(r.role)}</td>
        <td>${topicLabel(r.topic)}</td>
        <td>${r.mode}</td>
        <td class="mono">${r.score}/${r.total}</td>
        <td class="mono">${r.percentage}%</td>
      `;
      tbody.appendChild(tr);
    });
  } catch (e) { /* toast already shown */ }
}

// ---------------------------------------------------------------------
// SEARCH
// ---------------------------------------------------------------------

let searchDebounce = null;

function handleSearchInput(e) {
  const term = e.target.value.trim();
  clearTimeout(searchDebounce);
  if (term.length < 2) {
    $("searchResults").classList.remove("visible");
    return;
  }
  searchDebounce = setTimeout(() => runSearch(term), 250);
}

async function runSearch(term) {
  try {
    const data = await apiGet(`${API.questions}?search=${encodeURIComponent(term)}`);
    const box = $("searchResults");
    box.innerHTML = "";
    const results = data.results.slice(0, 8);
    if (results.length === 0) {
      box.innerHTML = `<div class="search-empty">No matching questions found.</div>`;
    } else {
      results.forEach(r => {
        const item = document.createElement("div");
        item.className = "search-result-item";
        item.innerHTML = `<div class="sr-q">${r.question}</div><div class="sr-meta">${roleLabel(r.role)} · ${topicLabel(r.topic)}</div>`;
        item.addEventListener("click", () => {
          box.classList.remove("visible");
          $("globalSearch").value = "";
          startPractice(r.role, r.topic);
        });
        box.appendChild(item);
      });
    }
    box.classList.add("visible");
  } catch (e) { /* toast already shown */ }
}

// ---------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------

document.addEventListener("DOMContentLoaded", () => {
  // Sidebar nav
  document.querySelectorAll(".nav-tab").forEach(tab => {
    tab.addEventListener("click", () => navigateTo(tab.dataset.route));
  });

  // Dashboard CTA buttons (also carry data-route)
  document.querySelectorAll("[data-route]").forEach(el => {
    if (!el.classList.contains("nav-tab")) {
      el.addEventListener("click", () => navigateTo(el.dataset.route));
    }
  });

  // Back links
  document.querySelectorAll("[data-back]").forEach(el => {
    el.addEventListener("click", () => {
      const target = el.dataset.back;
      if (target === "practice-topics") { clearInterval(state.quiz.timer); showView("practice-topics"); }
      else if (target === "quiz-topics") { clearInterval(state.quiz.timer); showView("quiz-topics"); }
      else navigateTo(target);
    });
  });

  // Mobile menu
  $("menuToggle").addEventListener("click", openMobileSidebar);
  $("sidebarOverlay").addEventListener("click", closeMobileSidebar);

  // Search
  $("globalSearch").addEventListener("input", handleSearchInput);
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".sidebar__search")) $("searchResults").classList.remove("visible");
  });

  // Practice mode buttons
  $("practiceSubmitBtn").addEventListener("click", submitPracticeAnswer);
  $("practiceNextBtn").addEventListener("click", nextPracticeQuestion);
  $("practiceBookmarkBtn").addEventListener("click", togglePracticeBookmark);

  // Quiz mode buttons
  $("quizSubmitBtn").addEventListener("click", handleQuizSubmit);

  // Result page buttons
  $("retryQuizBtn").addEventListener("click", () => startQuiz(state.quiz.role, state.quiz.topic));
  $("practiceAgainBtn").addEventListener("click", () => startPractice(state.quiz.role, state.quiz.topic));

  // Bookmarks
  $("practiceBookmarksBtn").addEventListener("click", startBookmarkPractice);
  $("bookmarkSubmitBtn").addEventListener("click", submitBookmarkAnswer);
  $("bookmarkNextBtn").addEventListener("click", nextBookmarkQuestion);
  $("bookmarkRemoveBtn").addEventListener("click", removeCurrentBookmark);

  // Preload bookmarks for accurate star states, then show dashboard
  apiGet(API.bookmarks).then(data => { state.bookmarks = data.bookmarks; }).catch(() => {});
  navigateTo("dashboard");
});
