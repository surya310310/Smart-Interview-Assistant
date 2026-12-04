"""
Smart Interview Preparation Assistant - Backend Server
========================================================
Pure Python standard library backend built on http.server.BaseHTTPRequestHandler.
No Flask, Django, FastAPI, or any external database is used.
All persistent data is stored in JSON files: questions.json, results.json, bookmarks.json.

Run with:  python server.py
Then open: http://localhost:8000
"""

import json
import os
import random
import uuid
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
QUESTIONS_FILE = os.path.join(BASE_DIR, "questions.json")
RESULTS_FILE = os.path.join(BASE_DIR, "results.json")
BOOKMARKS_FILE = os.path.join(BASE_DIR, "bookmarks.json")

HOST = "0.0.0.0"
PORT = int(os.environ.get("PORT", 8000))

STATIC_FILES = {
    "/": "index.html",
    "/index.html": "index.html",
    "/style.css": "style.css",
    "/script.js": "script.js",
}

MIME_TYPES = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "application/javascript",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
}


# ---------------------------------------------------------------------------
# JSON file helpers
# ---------------------------------------------------------------------------

def read_json_file(path, default):
    """Safely read a JSON file, returning `default` if it is missing or invalid."""
    try:
        if not os.path.exists(path):
            return default
        with open(path, "r", encoding="utf-8") as f:
            content = f.read().strip()
            if not content:
                return default
            return json.loads(content)
    except (json.JSONDecodeError, OSError):
        # Corrupted or unreadable file -> fall back to a safe default
        return default


def write_json_file(path, data):
    """Safely write data to a JSON file."""
    try:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        return True
    except OSError:
        return False


# ---------------------------------------------------------------------------
# Request Handler
# ---------------------------------------------------------------------------

class InterviewAssistantHandler(BaseHTTPRequestHandler):

    server_version = "SmartInterviewAssistant/1.0"

    # --- Utility response helpers -----------------------------------------

    def _send_json(self, status_code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def _send_error_json(self, status_code, message):
        self._send_json(status_code, {"success": False, "error": message})

    def _send_file(self, filename):
        file_path = os.path.join(BASE_DIR, filename)
        if not os.path.exists(file_path):
            self._send_error_json(404, f"File not found: {filename}")
            return
        ext = os.path.splitext(filename)[1]
        content_type = MIME_TYPES.get(ext, "application/octet-stream")
        try:
            with open(file_path, "rb") as f:
                body = f.read()
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except OSError:
            self._send_error_json(500, "Unable to read requested file.")

    def _read_request_body(self):
        """Read and parse a JSON request body. Returns (data, error_message)."""
        try:
            length = int(self.headers.get("Content-Length", 0))
        except (TypeError, ValueError):
            return None, "Invalid Content-Length header."
        if length == 0:
            return {}, None
        try:
            raw = self.rfile.read(length)
            return json.loads(raw.decode("utf-8")), None
        except json.JSONDecodeError:
            return None, "Request body is not valid JSON."
        except OSError:
            return None, "Failed to read request body."

    def log_message(self, format, *args):
        # Keep console output clean but informative
        print(f"[{self.log_date_time_string()}] {self.address_string()} - {format % args}")

    # --- Routing -------------------------------------------------------

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        try:
            if path in STATIC_FILES:
                self._send_file(STATIC_FILES[path])
            elif path == "/api/questions":
                self._handle_get_questions(query)
            elif path == "/api/results":
                self._handle_get_results()
            elif path == "/api/bookmarks":
                self._handle_get_bookmarks()
            elif path.startswith("/"):
                # Attempt to serve any other static asset within the project folder
                candidate = path.lstrip("/")
                safe_path = os.path.normpath(os.path.join(BASE_DIR, candidate))
                if safe_path.startswith(BASE_DIR) and os.path.isfile(safe_path):
                    self._send_file(candidate)
                else:
                    self._send_error_json(404, "Route not found.")
            else:
                self._send_error_json(404, "Route not found.")
        except Exception as exc:  # Catch-all for unexpected server errors
            self._send_error_json(500, f"Internal server error: {exc}")

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path

        try:
            if path == "/api/results":
                self._handle_post_result()
            elif path == "/api/bookmarks":
                self._handle_post_bookmark()
            else:
                self._send_error_json(404, "Route not found.")
        except Exception as exc:
            self._send_error_json(500, f"Internal server error: {exc}")

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        try:
            if path == "/api/bookmarks":
                self._handle_delete_bookmark(query)
            else:
                self._send_error_json(404, "Route not found.")
        except Exception as exc:
            self._send_error_json(500, f"Internal server error: {exc}")

    def do_OPTIONS(self):
        # Allow simple CORS preflight if ever needed (same-origin normally)
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    # --- API: Questions --------------------------------------------------

    def _handle_get_questions(self, query):
        questions_data = read_json_file(QUESTIONS_FILE, {})

        role = query.get("role", [None])[0]
        topic = query.get("topic", [None])[0]
        search = query.get("search", [None])[0]
        quiz = query.get("quiz", ["false"])[0].lower() == "true"

        # Full catalog metadata (counts per role/topic) - always useful for the dashboard
        if not role and not search:
            summary = {}
            for r, topics in questions_data.items():
                summary[r] = {t: len(qs) for t, qs in topics.items()}
            total_questions = sum(len(qs) for topics in questions_data.values() for qs in topics.values())
            self._send_json(200, {
                "success": True,
                "total_questions": total_questions,
                "summary": summary,
            })
            return

        # Search across all questions
        if search:
            term = search.strip().lower()
            results = []
            for r, topics in questions_data.items():
                for t, qs in topics.items():
                    for question in qs:
                        haystack = f"{question.get('question', '')} {t} {r}".lower()
                        if term in haystack:
                            enriched = dict(question)
                            enriched["role"] = r
                            enriched["topic"] = t
                            results.append(enriched)
            self._send_json(200, {"success": True, "results": results, "count": len(results)})
            return

        if role not in questions_data:
            self._send_error_json(400, f"Invalid role: '{role}'. Valid roles are: {list(questions_data.keys())}")
            return

        if topic is None:
            # Return topic list + counts for a role
            topics = questions_data[role]
            topic_summary = {t: len(qs) for t, qs in topics.items()}
            self._send_json(200, {"success": True, "role": role, "topics": topic_summary})
            return

        if topic not in questions_data[role]:
            self._send_error_json(400, f"Invalid topic: '{topic}' for role '{role}'.")
            return

        topic_questions = questions_data[role][topic]
        if not topic_questions:
            self._send_json(200, {"success": True, "role": role, "topic": topic, "questions": []})
            return

        if quiz:
            # Randomly select up to 10 questions for a quiz session
            pool = topic_questions.copy()
            random.shuffle(pool)
            selected = pool[:10]
            self._send_json(200, {"success": True, "role": role, "topic": topic, "questions": selected})
            return

        self._send_json(200, {"success": True, "role": role, "topic": topic, "questions": topic_questions})

    # --- API: Results ------------------------------------------------------

    def _handle_get_results(self):
        results = read_json_file(RESULTS_FILE, [])
        self._send_json(200, {"success": True, "results": results, "count": len(results)})

    def _handle_post_result(self):
        data, err = self._read_request_body()
        if err:
            self._send_error_json(400, err)
            return

        required_fields = ["role", "topic", "mode", "score", "total"]
        missing = [f for f in required_fields if f not in data]
        if missing:
            self._send_error_json(400, f"Missing required field(s): {', '.join(missing)}")
            return

        try:
            score = int(data["score"])
            total = int(data["total"])
        except (TypeError, ValueError):
            self._send_error_json(400, "'score' and 'total' must be numbers.")
            return

        if total <= 0:
            self._send_error_json(400, "'total' must be greater than zero.")
            return

        percentage = round((score / total) * 100, 2)

        record = {
            "id": str(uuid.uuid4()),
            "role": data["role"],
            "topic": data["topic"],
            "mode": data["mode"],
            "score": score,
            "total": total,
            "correct": score,
            "wrong": total - score,
            "percentage": percentage,
            "timestamp": datetime.now().isoformat(timespec="seconds"),
        }

        results = read_json_file(RESULTS_FILE, [])
        results.append(record)
        if not write_json_file(RESULTS_FILE, results):
            self._send_error_json(500, "Failed to save result.")
            return

        self._send_json(201, {"success": True, "result": record})

    # --- API: Bookmarks ------------------------------------------------------

    def _handle_get_bookmarks(self):
        bookmarks = read_json_file(BOOKMARKS_FILE, [])
        self._send_json(200, {"success": True, "bookmarks": bookmarks, "count": len(bookmarks)})

    def _handle_post_bookmark(self):
        data, err = self._read_request_body()
        if err:
            self._send_error_json(400, err)
            return

        required_fields = ["role", "topic", "question_id"]
        missing = [f for f in required_fields if f not in data]
        if missing:
            self._send_error_json(400, f"Missing required field(s): {', '.join(missing)}")
            return

        bookmarks = read_json_file(BOOKMARKS_FILE, [])

        # Prevent duplicate bookmarks of the same question
        for b in bookmarks:
            if (b.get("role") == data["role"] and b.get("topic") == data["topic"]
                    and b.get("question_id") == data["question_id"]):
                self._send_json(200, {"success": True, "message": "Already bookmarked.", "bookmark": b})
                return

        record = {
            "id": str(uuid.uuid4()),
            "role": data["role"],
            "topic": data["topic"],
            "question_id": data["question_id"],
            "question": data.get("question", ""),
            "options": data.get("options", []),
            "answer": data.get("answer", ""),
            "explanation": data.get("explanation", ""),
            "timestamp": datetime.now().isoformat(timespec="seconds"),
        }

        bookmarks.append(record)
        if not write_json_file(BOOKMARKS_FILE, bookmarks):
            self._send_error_json(500, "Failed to save bookmark.")
            return

        self._send_json(201, {"success": True, "bookmark": record})

    def _handle_delete_bookmark(self, query):
        bookmark_id = query.get("id", [None])[0]
        if not bookmark_id:
            self._send_error_json(400, "Missing 'id' query parameter for deletion.")
            return

        bookmarks = read_json_file(BOOKMARKS_FILE, [])
        new_bookmarks = [b for b in bookmarks if b.get("id") != bookmark_id]

        if len(new_bookmarks) == len(bookmarks):
            self._send_error_json(404, "Bookmark not found.")
            return

        if not write_json_file(BOOKMARKS_FILE, new_bookmarks):
            self._send_error_json(500, "Failed to delete bookmark.")
            return

        self._send_json(200, {"success": True, "message": "Bookmark removed."})


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def ensure_data_files_exist():
    """Make sure results.json and bookmarks.json exist so first-run doesn't error out."""
    if not os.path.exists(RESULTS_FILE):
        write_json_file(RESULTS_FILE, [])
    if not os.path.exists(BOOKMARKS_FILE):
        write_json_file(BOOKMARKS_FILE, [])
    if not os.path.exists(QUESTIONS_FILE):
        write_json_file(QUESTIONS_FILE, {})


def run():
    ensure_data_files_exist()
    server = ThreadingHTTPServer((HOST, PORT), InterviewAssistantHandler)
    print("=" * 60)
    print("  Smart Interview Preparation Assistant")
    print(f"  Server running at http://{HOST}:{PORT}")
    print("  Press Ctrl+C to stop the server")
    print("=" * 60)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        server.shutdown()


if __name__ == "__main__":
    run()
