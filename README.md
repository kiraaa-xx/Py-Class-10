# PyClass 10 — Class 10 Python Learning Platform

An interactive web-based Python learning platform built strictly around **Unit 4: Programming in Python** of `Python Class 10 Computer.pdf` (pp. 141–228) and audited Class 10 practice resources.

---

## Quick Start

### Option 1: Double-click launcher (Windows)
Open `class10_python_platform/START_PLATFORM.bat` — it opens **http://127.0.0.1:5050** in your browser and starts the local Python server.

### Option 2: Run from Terminal
```powershell
cd "C:\Users\Asus\Downloads\Workspace of py\class10_python_platform"
python app.py
```
Then open **http://127.0.0.1:5050** in your browser.

---

## How to Configure Your Groq API Key (AI Tutor)

The AI Tutor panel in the Playground uses a **secure backend adapter** (`ai_adapter.py`) so your API key is never exposed in frontend JavaScript. The backend shares your live learning track with the AI and exposes it at `/api/track`. Responses and code reviews are kept very short and simple for Class 10 students.

### Option A: Windows Environment Variable (Recommended)
In PowerShell (current session):
```powershell
$env:GROQ_API_KEY="gsk_your_groq_api_key_here"
python app.py
```
Or permanently in Windows Command Prompt:
```cmd
setx GROQ_API_KEY "gsk_your_groq_api_key_here"
```
*(Reopen your terminal after `setx` so the new environment variable is loaded.)*

### Option B: Local `.env` File
Create a file named `.env` inside `class10_python_platform/` with:
```env
GROQ_API_KEY=gsk_your_groq_api_key_here
# Optional: override the auto-selected model
# GROQ_MODEL=openai/gpt-oss-20b
```
*(If `GROQ_MODEL` is not set, `ai_adapter.py` automatically queries Groq's `/models` endpoint and selects an available chat model for your key.)*

### Alternative Providers
`ai_adapter.py` also supports `OPENAI_API_KEY` and `GEMINI_API_KEY` if `GROQ_API_KEY` is not set. If no key is configured, the platform honestly reports `AI: Not Configured` instead of faking responses.

---

## How to Use the Platform

1. **Dashboard:** View overall syllabus progress, your **8-stage step-by-step learning path**, **Today's Completed Items & Previous Activity History**, quiz scores, and recent saved programs.
2. **Lessons:** Read simple Class 10 explanations, definitions, syntax, common mistakes, and click **Run** on any textbook example. Mark topics completed as you progress.
3. **Code Playground:**
   - **Layout:** Question on the left, code editor in the middle, output on the right, and the AI Tutor panel below.
   - **Lesson Selector:** Use the dropdown in the top bar to pick a lesson. The Playground loads that lesson's first incomplete question. **Mark Completed** then moves to the next question in the same lesson, one after another. **Prev** and **Next** move between the lesson's questions. Pick **My Track (Recommended)** to follow your overall track instead.
   - **Run with F5:** Press **F5** in the Playground to run your code right away. The page does not reload.
   - **Left (Question):** Active question text, expected output, concepts, lesson progress banner, **Mark Completed**, and Prev / Next buttons.
   - **Middle (Editor):** CodeMirror 6 Python editor with syntax highlighting, line numbers, and Tab indentation.
   - **Right (Output):** Tabs for:
     - **Console:** Live `print()`, interactive `input()` prompt bar, and error tracebacks.
     - **Visual:** Renders **Turtle Graphics** (§4.4) and **Matplotlib / Seaborn / Plotly** charts (§4.7).
     - **Files:** Inspect, create, edit, delete, or reset `.csv` and `.txt` files (such as `employee.csv`, `Stu_data.csv`, `result.csv`, `Test.txt`) right alongside your Pandas / CSV / File Handling code.
   - **Below (AI Tutor / Groq):** A track-aware chat tutor that gives **very short and simple** answers (about 2 short sentences). Use the input box or quick chips (**What next?**, **Explain**, **Hint**, **Check code**). Keep **Auto-check** enabled to get a short code review after every run: a verdict, one short feedback line, and up to 2 short hints. The animated assistant shows `idle`, `thinking`, `success`, `error`, and `explaining` states.
4. **Practice Bank:** Filter 61 audited exercises by topic, difficulty (`Basic`, `Intermediate`, `Challenging`), or completion status, and open any exercise directly in the Playground.
5. **Quizzes & Tests:** Take 5 official textbook-grounded MCQ quizzes (47 questions total) with instant grading, answer explanations, and best-score tracking.
6. **Saved Programs:** Save your programs with custom names and topics (`data/user_state.json`), reopen and edit them anytime, or delete old scratch programs.

---

## UI Notes
- All icons use **Font Awesome 6 (Free)**. The files are stored locally in `static/vendor/fontawesome/`, so the icons work offline.
- The interface uses a simple dark theme defined in `static/css/styles.css`.

---

## Documentation
See `../docs/` for complete project documentation:
- `../docs/SYLLABUS.md` — Official Unit 4 textbook checklist
- `../docs/CONTENT_AUDIT.md` — Audit of all 4 supplied AI practice folders
- `../docs/TOPIC_MAPPING.md` — Textbook-to-platform curriculum mapping
- `../docs/CONTENT_RULES.md` — Strict Class 10 syllabus guardrails
- `../docs/PROJECT_STATUS.md` — Verified status and environment notes
