# Smart Interview Preparation Assistant

A full-stack interview prep platform for Python, Java, and Frontend Developer roles — practice by topic, take timed quizzes, bookmark tough questions, and track your progress.

Built entirely with **Python's standard library** and **vanilla HTML/CSS/JS**. No frameworks. No database. No external APIs.

---

## Features

- 📊 **Dashboard** — total questions, attempted, correct answers, average score
- 🎯 **Practice Mode** — untimed, instant feedback with explanations
- ⏱ **Quiz Mode** — 10 random questions, 30-second timer per question, auto-scored
- 🔖 **Bookmarks** — save tricky questions and revisit them anytime
- 📈 **Progress Tracking** — full history of every quiz attempt
- 🔍 **Live Search** — find any question by keyword, topic, or role
- 📱 **Responsive UI** — works on desktop, tablet, and mobile

---

## Tech Stack

| Layer    | Technology |
|----------|------------|
| Backend  | Python (`http.server`, `BaseHTTPRequestHandler`) |
| Storage  | JSON files (`questions.json`, `results.json`, `bookmarks.json`) |
| Frontend | HTML5, CSS3, Vanilla JavaScript |

---

## Content

**270 interview questions** across 27 topics:

- **Python** — Basics, Data Types, Operators, Conditionals, Loops, Functions, Lists, Tuples, Sets, Dictionaries, OOP, Exception Handling, File Handling, NumPy
- **Java** — Basics, OOP, Arrays, Strings, Exception Handling, Collections
- **Frontend** — HTML, CSS, JavaScript, DOM, Events, Array Methods, Fetch API

---

## Run It

```bash
python server.py
```

Open **http://localhost:8000** — that's it. No installs, no build step.

---

## Project Structure

```
smart-interview-assistant/
├── server.py         # Backend API + static file server
├── questions.json     # 270 questions
├── results.json       # Quiz history
├── bookmarks.json     # Saved questions
├── index.html          # App shell
├── style.css           # Styling
├── script.js            # App logic
└── README.md
```

---

## API Routes

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/questions` | All roles/topics + counts |
| GET | `/api/questions?role=python&topic=loops` | Questions in a topic |
| GET | `/api/questions?role=python&topic=loops&quiz=true` | 10 random quiz questions |
| GET | `/api/questions?search=closures` | Search questions |
| GET / POST | `/api/results` | View / save quiz results |
| GET / POST / DELETE | `/api/bookmarks` | View / save / remove bookmarks |
