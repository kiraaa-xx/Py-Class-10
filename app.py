"""
Class 10 Python Learning Platform — Flask Backend Server.

Provides:
- Static web UI serving
- Curriculum, question bank, and quiz APIs
- Interactive Python execution sandbox (live print(), input(), tracebacks, file/CSV/Pandas, Turtle/Chart SVGs)
- Persistent user progress and saved programs storage
- Secure backend AI code review adapter
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict

from flask import Flask, jsonify, request, send_from_directory

from ai_adapter import chat_with_tutor, get_ai_status, review_student_code

# Vercel/AWS Lambda functions have a read-only project directory and a writable /tmp.
IS_SERVERLESS = bool(
    os.environ.get("VERCEL")
    or os.environ.get("VERCEL_ENV")
    or os.environ.get("AWS_LAMBDA_FUNCTION_NAME")
)

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
STATIC_DIR = BASE_DIR / "public"
HARNESS_PATH = BASE_DIR / "runner_harness.py"

if IS_SERVERLESS:
    RUNTIME_DIR = Path(tempfile.gettempdir()) / "pyclass10"
    STATE_DIR = RUNTIME_DIR
    SANDBOX_DIR = RUNTIME_DIR / "sandbox"
else:
    STATE_DIR = DATA_DIR
    SANDBOX_DIR = BASE_DIR / "sandbox"

STATE_FILE = STATE_DIR / "user_state.json"
RUN_SYNC_TIMEOUT = float(os.environ.get("PYCLASS_RUN_TIMEOUT", "8"))


def _load_local_env() -> None:
    """Load optional .env file from class10_python_platform/.env into os.environ."""
    env_file = BASE_DIR / ".env"
    if not env_file.is_file():
        return
    for raw_line in env_file.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ and val:
            os.environ[key] = val


_load_local_env()


def _user_groq_api_key() -> str:
    """Read the current user's Groq key from the request header (never stored)."""
    key = (request.headers.get("X-Groq-Api-Key") or "").strip()
    if not key or len(key) > 256 or any(ch.isspace() for ch in key):
        return ""
    return key


if not IS_SERVERLESS:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
STATE_DIR.mkdir(parents=True, exist_ok=True)
SANDBOX_DIR.mkdir(parents=True, exist_ok=True)

app = Flask(__name__, static_folder=str(STATIC_DIR), static_url_path="")

_state_lock = threading.Lock()
_runs_lock = threading.Lock()
_runs: Dict[str, Dict[str, Any]] = {}

MARKER_RE = re.compile(r"\n?\x00__(INPUT_REQ|VISUAL_SVG)__:(.*?)\x00\n?", re.DOTALL)

SAMPLE_SANDBOX_FILES = {
    "Salary_Data.csv": (
        "Years,Experience,Salary\n"
        "0,1.1,39343.0\n"
        "1,1.3,46205.0\n"
        "2,1.5,37731.0\n"
        "3,2.0,43525.0\n"
        "4,2.2,39891.0\n"
        "5,2.9,56642.0\n"
    ),
    "Stu_data.csv": (
        "Name,Marks,Gender\n"
        "Sanskar,62,Male\n"
        "Sambriddhi,45,Female\n"
        "Aurora,85,Female\n"
    ),
    "employee.csv": (
        "Name,Address,Gender,Salary\n"
        "Aarav,Kathmandu,M,82000\n"
        "Sita,Pokhara,F,68000\n"
        "Rohan,Lalitpur,M,54000\n"
        "Mina,Bhaktapur,F,91000\n"
        "Kiran,Biratnagar,M,45000\n"
    ),
    "result.csv": (
        "Symbol No,Name,Gender,English,Nepali,Maths,Computer\n"
        "1001,Aarav,M,80,78,88,92\n"
        "1002,Sita,F,85,82,91,95\n"
        "1003,Rohan,M,72,70,79,84\n"
        "1004,Kiran,M,90,85,93,96\n"
        "1005,Nisha,F,76,81,84,89\n"
    ),
    "record.csv": (
        "Roll No,Name,Gender,English,Nepali,Maths,Computer\n"
        "1,Aurora,F,88,84,90,94\n"
        "2,Sambriddhi,F,75,79,82,88\n"
        "3,Sanskar,M,81,76,85,91\n"
        "4,Priya,F,92,88,94,97\n"
    ),
    "sample_data.csv": (
        "Name,Age,Grade\n"
        "Sanskar,15,A\n"
        "Sambriddhi,15,B\n"
        "Aurora,16,A\n"
        "Rohan,15,A\n"
        "Mina,16,B\n"
        "Kiran,15,C\n"
    ),
    "data.csv": (
        "Name,Marks\n"
        "Aman,78\n"
        "Riya,91\n"
        "Kabir,64\n"
    ),
    "Test.txt": "This is for example of read only\nSecond line of Test.txt\n",
    "nl.txt": "Hello Class 10 Python!\nFile handling lets us store data.\n",
}


def seed_sandbox_files(overwrite: bool = False) -> None:
    """Seed helpful textbook sample data files in sandbox/ without touching original folders."""
    for fname, content in SAMPLE_SANDBOX_FILES.items():
        fpath = SANDBOX_DIR / fname
        if overwrite or not fpath.exists():
            fpath.write_text(content, encoding="utf-8")


def _default_user_state() -> Dict[str, Any]:
    return {
        "completedTopics": [],
        "completedExercises": [],
        "quizScores": {},
        "savedPrograms": [],
        "recentActivity": [],
    }


def load_user_state() -> Dict[str, Any]:
    with _state_lock:
        if not STATE_FILE.exists():
            state = _default_user_state()
            STATE_FILE.write_text(json.dumps(state, indent=2), encoding="utf-8")
            return state
        try:
            data = json.loads(STATE_FILE.read_text(encoding="utf-8"))
            base = _default_user_state()
            base.update(data if isinstance(data, dict) else {})
            return base
        except Exception:
            return _default_user_state()


def save_user_state(state: Dict[str, Any]) -> None:
    with _state_lock:
        STATE_FILE.write_text(json.dumps(state, indent=2), encoding="utf-8")


def append_activity(state: Dict[str, Any], kind: str, title: str, detail: str = "") -> None:
    entry = {
        "id": uuid.uuid4().hex[:10],
        "kind": kind,
        "title": title,
        "detail": detail,
        "date": time.strftime("%Y-%m-%d"),
        "timestamp": time.strftime("%Y-%m-%d %H:%M"),
    }
    activity = state.get("recentActivity", [])
    activity.insert(0, entry)
    state["recentActivity"] = activity[:40]


def _read_json_data(filename: str) -> Any:
    path = DATA_DIR / filename
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def _compute_learning_track(state: Dict[str, Any] | None = None) -> Dict[str, Any]:
    """Compute the student's live lesson track and next recommended practice question."""
    if state is None:
        state = load_user_state()
    lessons = _read_json_data("lessons.json") or []
    questions = _read_json_data("questions.json") or []
    if not isinstance(lessons, list):
        lessons = []
    if not isinstance(questions, list):
        questions = []

    qmap = {
        str(q.get("id")): q
        for q in questions
        if isinstance(q, dict) and q.get("id")
    }
    completed_topics = {str(x) for x in (state.get("completedTopics") or [])}
    completed_exercises = {str(x) for x in (state.get("completedExercises") or [])}

    flat_topics = []
    for ch in lessons:
        for idx, topic in enumerate(ch.get("topics") or []):
            if not isinstance(topic, dict):
                continue
            flat_topics.append({
                "id": str(topic.get("id", "")),
                "title": str(topic.get("title", "")),
                "textbookRef": str(topic.get("textbookRef", "")),
                "stageId": str(ch.get("id", "")),
                "stageNumber": ch.get("number"),
                "stageTitle": str(ch.get("title", "")),
                "stageTextbookRef": str(ch.get("textbookRef", "")),
                "practiceQuestionIds": [str(x) for x in (topic.get("practiceQuestionIds") or [])],
            })

    topic_pos = {t["id"]: i for i, t in enumerate(flat_topics)}
    flat_by_id = {t["id"]: t for t in flat_topics}

    current_stage = None
    for ch in lessons:
        topics = [t for t in (ch.get("topics") or []) if isinstance(t, dict)]
        if any(str(t.get("id")) not in completed_topics for t in topics):
            current_stage = ch
            break
    all_topics_complete = current_stage is None
    if current_stage is None and lessons:
        current_stage = lessons[-1]

    current_topic = None
    if current_stage:
        for t in current_stage.get("topics") or []:
            if isinstance(t, dict) and str(t.get("id")) not in completed_topics:
                current_topic = flat_by_id.get(str(t.get("id")))
                break
    if current_topic is None:
        for t in flat_topics:
            if t["id"] not in completed_topics:
                current_topic = t
                break
    if current_topic is None and flat_topics:
        current_topic = flat_topics[-1]

    # Order topics starting from the current topic, moving forward, then wrapping around.
    if current_topic and current_topic["id"] in topic_pos:
        pos = topic_pos[current_topic["id"]]
        ordered_topic_ids = [t["id"] for t in flat_topics[pos:]] + [t["id"] for t in flat_topics[:pos]]
    else:
        ordered_topic_ids = [t["id"] for t in flat_topics]

    ordered_entries = []
    seen_q = set()
    for tid in ordered_topic_ids:
        ft = flat_by_id.get(tid)
        if not ft:
            continue
        for qid in ft["practiceQuestionIds"]:
            q = qmap.get(qid)
            if not q or qid in seen_q:
                continue
            seen_q.add(qid)
            ordered_entries.append((q, ft))
    # Include any questions not linked to a topic (future-proofing).
    for q in questions:
        if not isinstance(q, dict):
            continue
        qid = str(q.get("id", ""))
        if qid and qid not in seen_q:
            seen_q.add(qid)
            ordered_entries.append((q, None))

    incomplete_entries = [
        (q, ft) for q, ft in ordered_entries
        if str(q.get("id")) not in completed_exercises
    ]

    def _decorate(q, ft):
        if not q:
            return None
        item = dict(q)
        if ft:
            item["trackTopicId"] = ft["id"]
            item["trackTopicTitle"] = ft["title"]
            item["trackStageNumber"] = ft["stageNumber"]
            item["trackStageTitle"] = ft["stageTitle"]
        return item

    recommended_q, recommended_ft = (incomplete_entries[0] if incomplete_entries else (None, None))
    next_q, next_ft = (incomplete_entries[1] if len(incomplete_entries) > 1 else (None, None))

    stage_obj = None
    if current_stage:
        ch_topics = [t for t in (current_stage.get("topics") or []) if isinstance(t, dict)]
        stage_obj = {
            "id": current_stage.get("id"),
            "number": current_stage.get("number"),
            "title": current_stage.get("title", ""),
            "textbookRef": current_stage.get("textbookRef", ""),
            "totalTopics": len(ch_topics),
            "completedTopics": sum(1 for t in ch_topics if str(t.get("id")) in completed_topics),
        }

    topic_obj = None
    if current_topic:
        topic_obj = {
            "id": current_topic["id"],
            "title": current_topic["title"],
            "textbookRef": current_topic["textbookRef"],
            "stageId": current_topic["stageId"],
            "stageNumber": current_topic["stageNumber"],
            "stageTitle": current_topic["stageTitle"],
            "completed": current_topic["id"] in completed_topics,
        }

    total_q = sum(1 for q in questions if isinstance(q, dict) and q.get("id"))
    done_q = sum(1 for q in questions if isinstance(q, dict) and str(q.get("id")) in completed_exercises)

    if recommended_q:
        if recommended_ft and current_topic and recommended_ft["id"] == current_topic["id"]:
            reason = f"Recommended practice for your current topic: {current_topic['title']}"
        elif recommended_ft:
            reason = f"Next practice on your learning track (Stage {recommended_ft['stageNumber']} · {recommended_ft['title']})"
        else:
            reason = "Recommended Class 10 practice question"
    else:
        reason = "All practice questions completed!"

    return {
        "currentStage": stage_obj,
        "currentTopic": topic_obj,
        "currentTopicCompleted": bool(topic_obj and topic_obj["completed"]),
        "allTopicsComplete": all_topics_complete,
        "allQuestionsComplete": recommended_q is None,
        "counts": {
            "totalTopics": len(flat_topics),
            "completedTopics": sum(1 for t in flat_topics if t["id"] in completed_topics),
            "totalQuestions": total_q,
            "completedQuestions": done_q,
        },
        "completedTopicIds": sorted(completed_topics),
        "completedExerciseIds": sorted(completed_exercises),
        "recommendedQuestion": _decorate(recommended_q, recommended_ft),
        "nextQuestion": _decorate(next_q, next_ft),
        "recommendationReason": reason,
    }


def _track_context_text(track: Dict[str, Any], state: Dict[str, Any]) -> str:
    """Human-readable learning track snapshot injected into AI prompts."""
    lines = []
    cs = track.get("currentStage")
    ct = track.get("currentTopic")
    if cs:
        lines.append(
            f"- Current stage: Stage {cs.get('number')} - {cs.get('title')} "
            f"({cs.get('textbookRef', '')}) [{cs.get('completedTopics', 0)}/{cs.get('totalTopics', 0)} topics done]"
        )
    if ct:
        status = "completed" if track.get("currentTopicCompleted") else "in progress / next to study"
        lines.append(f"- Current lesson topic: {ct.get('title')} (status: {status})")

    completed_topics = {str(x) for x in (state.get("completedTopics") or [])}
    lessons = _read_json_data("lessons.json") or []
    done_titles = []
    remaining_in_stage = []
    stage_id = cs.get("id") if cs else None
    for ch in lessons if isinstance(lessons, list) else []:
        for t in ch.get("topics") or []:
            if not isinstance(t, dict):
                continue
            tid = str(t.get("id", ""))
            if tid in completed_topics:
                done_titles.append(str(t.get("title", "")))
            elif ch.get("id") == stage_id:
                remaining_in_stage.append(str(t.get("title", "")))
    if done_titles:
        lines.append("- Completed lesson topics: " + "; ".join(done_titles))
    if remaining_in_stage:
        lines.append("- Remaining topics in current stage: " + "; ".join(remaining_in_stage))

    counts = track.get("counts") or {}
    lines.append(
        f"- Practice progress: {counts.get('completedQuestions', 0)} of "
        f"{counts.get('totalQuestions', 0)} practice questions completed"
    )

    scores = state.get("quizScores") or {}
    if isinstance(scores, dict) and scores:
        quiz_parts = []
        for key, rec in list(scores.items())[:6]:
            if isinstance(rec, dict):
                quiz_parts.append(f"{rec.get('title', key)}: best {rec.get('bestPercent', 0)}%")
        if quiz_parts:
            lines.append("- Quiz results: " + "; ".join(quiz_parts))

    rec = track.get("recommendedQuestion")
    if rec:
        lines.append(
            f"- RECOMMENDED PRACTICE QUESTION RIGHT NOW: {rec.get('id')} - {rec.get('title')} "
            f"({rec.get('topic', '')}, {rec.get('difficulty', '')})"
        )
        if rec.get("prompt"):
            lines.append(f"  Prompt: {rec.get('prompt')}")
        if rec.get("trackTopicTitle"):
            lines.append(f"  Linked lesson topic: {rec.get('trackTopicTitle')}")
        if rec.get("concepts"):
            lines.append("  Expected concepts: " + ", ".join(str(c) for c in rec.get("concepts") or []))
        lines.append(f"  Reason: {track.get('recommendationReason', '')}")
    else:
        lines.append("- Recommended practice question: none (all practice questions are completed)")

    nxt = track.get("nextQuestion")
    if nxt:
        lines.append(f"- Next question after the recommended one: {nxt.get('id')} - {nxt.get('title')}")
    return "\n".join(lines)


@app.route("/api/track", methods=["GET"])
def api_track():
    state = load_user_state()
    track = _compute_learning_track(state)
    track["summary"] = _track_context_text(track, state)
    return jsonify({"ok": True, "track": track})


def _list_sandbox_files() -> list:
    files = []
    if not SANDBOX_DIR.exists():
        return files
    for p in sorted(SANDBOX_DIR.iterdir()):
        if p.is_file() and not p.name.startswith("."):
            files.append({"name": p.name, "size": p.stat().st_size})
    return files


@app.route("/")
def index():
    return send_from_directory(str(STATIC_DIR), "index.html")


@app.route("/api/curriculum", methods=["GET"])
def api_curriculum():
    return jsonify({
        "lessons": _read_json_data("lessons.json"),
        "questions": _read_json_data("questions.json"),
        "quizzes": _read_json_data("quizzes.json"),
    })


@app.route("/api/state", methods=["GET"])
def api_get_state():
    return jsonify(load_user_state())


@app.route("/api/state/topic", methods=["POST"])
def api_toggle_topic():
    payload = request.get_json(silent=True) or {}
    topic_id = str(payload.get("topicId", "")).strip()
    title = str(payload.get("title", topic_id)).strip()
    completed = bool(payload.get("completed", True))
    if not topic_id:
        return jsonify({"ok": False, "error": "topicId is required"}), 400

    state = load_user_state()
    topics = list(state.get("completedTopics", []))
    if completed and topic_id not in topics:
        topics.append(topic_id)
        append_activity(state, "lesson", f"Completed lesson: {title}")
    elif not completed and topic_id in topics:
        topics.remove(topic_id)
    state["completedTopics"] = topics
    save_user_state(state)
    return jsonify({"ok": True, "state": state})


@app.route("/api/state/exercise", methods=["POST"])
def api_mark_exercise():
    payload = request.get_json(silent=True) or {}
    ex_id = str(payload.get("exerciseId", "")).strip()
    title = str(payload.get("title", ex_id)).strip()
    completed = bool(payload.get("completed", True))
    if not ex_id:
        return jsonify({"ok": False, "error": "exerciseId is required"}), 400

    state = load_user_state()
    exs = list(state.get("completedExercises", []))
    if completed and ex_id not in exs:
        exs.append(ex_id)
        append_activity(state, "practice", f"Completed exercise: {title}")
    elif not completed and ex_id in exs:
        exs.remove(ex_id)
    state["completedExercises"] = exs
    save_user_state(state)
    return jsonify({"ok": True, "state": state})


@app.route("/api/state/quiz", methods=["POST"])
def api_save_quiz():
    payload = request.get_json(silent=True) or {}
    quiz_id = str(payload.get("quizId", "")).strip()
    title = str(payload.get("title", quiz_id)).strip()
    score = int(payload.get("score", 0))
    total = int(payload.get("total", 0))
    if not quiz_id or total <= 0:
        return jsonify({"ok": False, "error": "Valid quizId and total are required"}), 400

    pct = round((score / total) * 100)
    state = load_user_state()
    scores = dict(state.get("quizScores", {}))
    prev = scores.get(quiz_id, {})
    best_pct = max(int(prev.get("bestPercent", 0)), pct)
    scores[quiz_id] = {
        "title": title,
        "lastScore": score,
        "total": total,
        "lastPercent": pct,
        "bestPercent": best_pct,
        "attempts": int(prev.get("attempts", 0)) + 1,
        "updatedAt": time.strftime("%Y-%m-%d %H:%M"),
    }
    state["quizScores"] = scores
    append_activity(state, "quiz", f"Scored {score}/{total} ({pct}%) on {title}")
    save_user_state(state)
    return jsonify({"ok": True, "state": state})


@app.route("/api/programs", methods=["GET"])
def api_list_programs():
    state = load_user_state()
    return jsonify({"programs": state.get("savedPrograms", [])})


@app.route("/api/programs", methods=["POST"])
def api_save_program():
    payload = request.get_json(silent=True) or {}
    prog_id = str(payload.get("id", "")).strip()
    name = str(payload.get("name", "")).strip()
    topic = str(payload.get("topic", "General")).strip() or "General"
    code = str(payload.get("code", ""))
    question_id = str(payload.get("questionId", "")).strip()

    if not name:
        return jsonify({"ok": False, "error": "Program name is required"}), 400

    state = load_user_state()
    programs = list(state.get("savedPrograms", []))
    now = time.strftime("%Y-%m-%d %H:%M")

    updated = False
    if prog_id:
        for p in programs:
            if p.get("id") == prog_id:
                p["name"] = name
                p["topic"] = topic
                p["code"] = code
                p["questionId"] = question_id
                p["updatedAt"] = now
                updated = True
                saved_item = p
                break

    if not updated:
        saved_item = {
            "id": uuid.uuid4().hex[:12],
            "name": name,
            "topic": topic,
            "code": code,
            "questionId": question_id,
            "createdAt": now,
            "updatedAt": now,
        }
        programs.insert(0, saved_item)

    state["savedPrograms"] = programs
    append_activity(state, "program", f"Saved program: {name}", f"Topic: {topic}")
    save_user_state(state)
    return jsonify({"ok": True, "program": saved_item, "state": state})


@app.route("/api/programs/<prog_id>", methods=["DELETE"])
def api_delete_program(prog_id: str):
    state = load_user_state()
    programs = [p for p in state.get("savedPrograms", []) if p.get("id") != prog_id]
    state["savedPrograms"] = programs
    save_user_state(state)
    return jsonify({"ok": True, "state": state})


def _stream_stdout(run_obj: Dict[str, Any], proc: subprocess.Popen) -> None:
    buf = ""
    fd = proc.stdout.fileno()
    try:
        while True:
            chunk = os.read(fd, 4096)
            if not chunk:
                break
            text = chunk.decode("utf-8", errors="replace").replace("\r\n", "\n")
            buf += text
            while True:
                m = MARKER_RE.search(buf)
                if not m:
                    # Keep potential incomplete marker prefix if '\x00' is present near end
                    null_idx = buf.rfind("\x00")
                    if null_idx != -1:
                        before = buf[:null_idx]
                        if before:
                            with run_obj["lock"]:
                                run_obj["stdout_chunks"].append(before)
                        buf = buf[null_idx:]
                    else:
                        if buf:
                            with run_obj["lock"]:
                                run_obj["stdout_chunks"].append(buf)
                        buf = ""
                    break

                before = buf[: m.start()]
                if before:
                    with run_obj["lock"]:
                        run_obj["stdout_chunks"].append(before)

                kind, raw_json = m.group(1), m.group(2)
                try:
                    payload = json.loads(raw_json)
                    with run_obj["lock"]:
                        if kind == "INPUT_REQ":
                            run_obj["waiting_for_input"] = True
                            run_obj["input_prompt"] = payload.get("prompt", "")
                        elif kind == "VISUAL_SVG":
                            run_obj["visuals"].append(payload)
                except Exception:
                    pass
                buf = buf[m.end() :]
        if buf:
            with run_obj["lock"]:
                run_obj["stdout_chunks"].append(buf)
    except Exception:
        pass


def _stream_stderr(run_obj: Dict[str, Any], proc: subprocess.Popen) -> None:
    fd = proc.stderr.fileno()
    try:
        while True:
            chunk = os.read(fd, 4096)
            if not chunk:
                break
            text = chunk.decode("utf-8", errors="replace").replace("\r\n", "\n")
            with run_obj["lock"]:
                run_obj["stderr_chunks"].append(text)
    except Exception:
        pass


def _wait_process(run_obj: Dict[str, Any], proc: subprocess.Popen, script_path: Path) -> None:
    rc = proc.wait()
    with run_obj["lock"]:
        run_obj["done"] = True
        run_obj["returncode"] = rc
        # In replay mode the process exits immediately after signalling that the
        # next input is needed; keep that flag so the response can ask for it.
        if not run_obj.get("replay_mode"):
            run_obj["waiting_for_input"] = False
    try:
        if script_path.exists():
            script_path.unlink()
    except Exception:
        pass


@app.route("/api/run/start", methods=["POST"])
def api_run_start():
    payload = request.get_json(silent=True) or {}
    code = str(payload.get("code", ""))
    if not code.strip():
        return jsonify({"ok": False, "error": "Please enter some Python code to run."}), 400

    seed_sandbox_files(overwrite=False)
    run_id = uuid.uuid4().hex[:12]
    script_path = SANDBOX_DIR / f"._run_{run_id}.py"
    script_path.write_text(code, encoding="utf-8")

    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUNBUFFERED"] = "1"
    if IS_SERVERLESS:
        raw_inputs = payload.get("inputs") or []
        inputs = [str(x)[:2000] for x in raw_inputs[:100]] if isinstance(raw_inputs, list) else []
        env["PYCLASS_INPUTS"] = json.dumps(inputs)

    proc = subprocess.Popen(
        [sys.executable, "-u", str(HARNESS_PATH), str(script_path)],
        cwd=str(SANDBOX_DIR),
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        env=env,
    )

    run_obj = {
        "id": run_id,
        "proc": proc,
        "script_path": script_path,
        "lock": threading.Lock(),
        "stdout_chunks": [],
        "stderr_chunks": [],
        "visuals": [],
        "waiting_for_input": False,
        "input_prompt": "",
        "done": False,
        "returncode": None,
        "started_at": time.time(),
        "replay_mode": IS_SERVERLESS,
    }

    with _runs_lock:
        # Clean up finished runs older than 10 minutes
        stale = [k for k, v in _runs.items() if v["done"] and time.time() - v["started_at"] > 600]
        for k in stale:
            _runs.pop(k, None)
        _runs[run_id] = run_obj

    run_obj["stdout_thread"] = threading.Thread(target=_stream_stdout, args=(run_obj, proc), daemon=True)
    run_obj["stderr_thread"] = threading.Thread(target=_stream_stderr, args=(run_obj, proc), daemon=True)
    run_obj["wait_thread"] = threading.Thread(target=_wait_process, args=(run_obj, proc, script_path), daemon=True)
    run_obj["stdout_thread"].start()
    run_obj["stderr_thread"].start()
    run_obj["wait_thread"].start()

    # Serverless platforms may freeze the instance after the response is sent, so
    # wait for quick programs to finish before replying. Interactive programs
    # return as soon as input() is requested and keep the session for polling.
    if IS_SERVERLESS:
        deadline = time.time() + RUN_SYNC_TIMEOUT
        timed_out = False
        while time.time() < deadline:
            with run_obj["lock"]:
                if run_obj["done"] or run_obj["waiting_for_input"]:
                    break
            time.sleep(0.05)
        with run_obj["lock"]:
            still_running = not run_obj["done"] and not run_obj["waiting_for_input"]
        if still_running:
            timed_out = True
            try:
                proc.kill()
            except Exception:
                pass
            with run_obj["lock"]:
                run_obj["waiting_for_input"] = False
                run_obj["stderr_chunks"].append(
                    f"\n[Program stopped after {RUN_SYNC_TIMEOUT:g}s time limit]\n"
                )
            wait_until = time.time() + 1.0
            while time.time() < wait_until:
                with run_obj["lock"]:
                    if run_obj["done"]:
                        break
                time.sleep(0.02)
            with run_obj["lock"]:
                if not run_obj["done"]:
                    run_obj["done"] = True
                    run_obj["returncode"] = -9
        # Let reader threads flush any final bytes/markers before collecting.
        for key in ("stdout_thread", "stderr_thread", "wait_thread"):
            try:
                run_obj[key].join(timeout=0.5)
            except Exception:
                pass
        result = _collect_run_output(run_obj, run_id)
        result["ok"] = True
        result["timedOut"] = timed_out
        result["snapshot"] = True
        result["replay"] = True
        if result["waitingForInput"]:
            # Process exited on the unanswered input(); the client will replay
            # the program with the answer appended.
            result["done"] = False
            result["returncode"] = None
            result["sandboxFiles"] = None
        with _runs_lock:
            _runs.pop(run_id, None)
        return jsonify(result)

    return jsonify({"ok": True, "runId": run_id})


def _collect_run_output(run_obj: Dict[str, Any], run_id: str) -> Dict[str, Any]:
    with run_obj["lock"]:
        stdout = "".join(run_obj["stdout_chunks"])
        stderr = "".join(run_obj["stderr_chunks"])
        run_obj["stdout_chunks"].clear()
        run_obj["stderr_chunks"].clear()
        visuals = list(run_obj["visuals"])
        run_obj["visuals"].clear()
        waiting = run_obj["waiting_for_input"]
        prompt = run_obj["input_prompt"]
        done = run_obj["done"]
        rc = run_obj["returncode"]

    return {
        "runId": run_id,
        "stdout": stdout,
        "stderr": stderr,
        "visuals": visuals,
        "waitingForInput": waiting,
        "inputPrompt": prompt,
        "done": done,
        "returncode": rc,
        "sandboxFiles": _list_sandbox_files() if done else None,
    }


@app.route("/api/run/poll/<run_id>", methods=["GET"])
def api_run_poll(run_id: str):
    with _runs_lock:
        run_obj = _runs.get(run_id)
    if not run_obj:
        return jsonify({"ok": False, "error": "Execution session not found."}), 404

    result = _collect_run_output(run_obj, run_id)
    result["ok"] = True
    if result["done"]:
        with _runs_lock:
            _runs.pop(run_id, None)
    return jsonify(result)


@app.route("/api/run/input/<run_id>", methods=["POST"])
def api_run_input(run_id: str):
    with _runs_lock:
        run_obj = _runs.get(run_id)
    if not run_obj:
        return jsonify({"ok": False, "error": "Execution session not found."}), 404

    payload = request.get_json(silent=True) or {}
    text = str(payload.get("value", ""))

    proc = run_obj["proc"]
    if proc.poll() is not None:
        return jsonify({"ok": False, "error": "Program has already finished."}), 400

    try:
        with run_obj["lock"]:
            run_obj["waiting_for_input"] = False
            run_obj["input_prompt"] = ""
        proc.stdin.write((text + "\n").encode("utf-8"))
        proc.stdin.flush()
        return jsonify({"ok": True})
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@app.route("/api/run/stop/<run_id>", methods=["POST"])
def api_run_stop(run_id: str):
    with _runs_lock:
        run_obj = _runs.get(run_id)
    if not run_obj:
        return jsonify({"ok": False, "error": "Execution session not found."}), 404

    proc = run_obj["proc"]
    if proc.poll() is None:
        proc.kill()
    with run_obj["lock"]:
        run_obj["waiting_for_input"] = False
        run_obj["stderr_chunks"].append("\n[Program stopped by user]\n")
    return jsonify({"ok": True})


@app.route("/api/sandbox/files", methods=["GET"])
def api_sandbox_files():
    seed_sandbox_files(overwrite=False)
    return jsonify({"files": _list_sandbox_files()})


@app.route("/api/sandbox/file", methods=["GET"])
def api_sandbox_file():
    name = request.args.get("name", "")
    safe_name = os.path.basename(name)
    fpath = (SANDBOX_DIR / safe_name).resolve()
    if not safe_name or fpath.parent != SANDBOX_DIR.resolve() or not fpath.is_file():
        return jsonify({"ok": False, "error": "File not found in workspace."}), 404
    content = fpath.read_text(encoding="utf-8", errors="replace")
    return jsonify({"ok": True, "name": safe_name, "content": content[:20000]})


@app.route("/api/sandbox/file", methods=["POST"])
def api_sandbox_write_file():
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name", "")).strip()
    content = str(payload.get("content", ""))
    safe_name = os.path.basename(name)
    if not safe_name or safe_name.startswith(".") or "/" in name or "\\" in name:
        return jsonify({"ok": False, "error": "Provide a simple filename like data.csv or notes.txt"}), 400
    fpath = (SANDBOX_DIR / safe_name).resolve()
    if fpath.parent != SANDBOX_DIR.resolve():
        return jsonify({"ok": False, "error": "Invalid path."}), 400
    fpath.write_text(content, encoding="utf-8")
    return jsonify({"ok": True, "name": safe_name, "files": _list_sandbox_files()})


@app.route("/api/sandbox/file", methods=["DELETE"])
def api_sandbox_delete_file():
    name = request.args.get("name", "")
    safe_name = os.path.basename(name)
    fpath = (SANDBOX_DIR / safe_name).resolve()
    if not safe_name or fpath.parent != SANDBOX_DIR.resolve() or not fpath.is_file():
        return jsonify({"ok": False, "error": "File not found."}), 404
    fpath.unlink()
    return jsonify({"ok": True, "files": _list_sandbox_files()})


@app.route("/api/sandbox/reset", methods=["POST"])
def api_sandbox_reset():
    if SANDBOX_DIR.exists():
        for item in SANDBOX_DIR.iterdir():
            if item.is_file():
                item.unlink()
            elif item.is_dir():
                shutil.rmtree(item)
    seed_sandbox_files(overwrite=True)
    return jsonify({"ok": True, "files": _list_sandbox_files()})


@app.route("/api/ai/status", methods=["GET"])
def api_ai_status():
    return jsonify(get_ai_status(_user_groq_api_key()))


@app.route("/api/ai/review", methods=["POST"])
def api_ai_review():
    payload = request.get_json(silent=True) or {}
    state = load_user_state()
    track = _compute_learning_track(state)
    result = review_student_code(
        code=str(payload.get("code", "")),
        question_title=str(payload.get("questionTitle", "")),
        question_prompt=str(payload.get("questionPrompt", "")),
        stdout=str(payload.get("stdout", "")),
        stderr=str(payload.get("stderr", "")),
        expected_concepts=payload.get("expectedConcepts") or [],
        track_context=_track_context_text(track, state),
        groq_api_key=_user_groq_api_key(),
    )
    if result.get("ok"):
        q_title = str(payload.get("questionTitle", "")).strip() or "Playground Code"
        append_activity(state, "ai_review", f"AI review ({result.get('verdict')}): {q_title}")
        save_user_state(state)
    return jsonify(result)


@app.route("/api/ai/chat", methods=["POST"])
def api_ai_chat():
    payload = request.get_json(silent=True) or {}
    message = str(payload.get("message", "")).strip()
    if not message:
        return jsonify({"ok": False, "error": "Type a question for your AI tutor first."}), 400

    state = load_user_state()
    track = _compute_learning_track(state)
    track_context = _track_context_text(track, state)

    context_lines = []
    task = payload.get("task") if isinstance(payload.get("task"), dict) else None
    mode = str(payload.get("mode", "") or "")
    code = str(payload.get("code", "") or "")
    if task and task.get("id"):
        if mode == "lesson":
            context_lines.append(
                f"- Student is currently studying this lesson topic: {task.get('title', '')} "
                f"(topic id: {task.get('id')})"
            )
        else:
            context_lines.append(
                f"- Currently open in editor: {task.get('id')} - {task.get('title', '')} "
                f"(mode: {mode or 'question'})"
            )
        if task.get("prompt"):
            context_lines.append(f"- Study/task details: {task.get('prompt')}")
        if task.get("concepts"):
            context_lines.append(
                "- Related concepts: " + ", ".join(str(c) for c in (task.get("concepts") or []))
            )
        rec = track.get("recommendedQuestion") or {}
        if rec and rec.get("id") == task.get("id"):
            context_lines.append("- The open task IS the student's recommended practice question.")
        elif rec:
            context_lines.append(
                f"- Note: the student's recommended question is {rec.get('id')} - {rec.get('title')}."
            )
    elif mode:
        context_lines.append(f"- Editor/study mode: {mode}")
    if code.strip():
        context_lines.append("- Student's current editor code:\n```python\n" + code.strip()[:5000] + "\n```")

    messages = []
    history = payload.get("history")
    if isinstance(history, list):
        for item in history[-16:]:
            if isinstance(item, dict):
                role = item.get("role")
                content = str(item.get("content", "")).strip()
                if role in ("user", "assistant") and content:
                    messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": message[:4000]})

    result = chat_with_tutor(
        messages,
        track_context=track_context,
        student_context="\n".join(context_lines),
        groq_api_key=_user_groq_api_key(),
    )
    return jsonify(result)


if __name__ == "__main__":
    seed_sandbox_files(overwrite=False)
    port = int(os.environ.get("PORT", "5050"))
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
