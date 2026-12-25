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

## How to Add Your Own Groq API Key (AI Tutor)

Every user adds their **own free Groq API key** inside the app:

1. Open **Guide & About** in the sidebar (or **Guide** in the mobile bottom bar).
2. Open **https://console.groq.com/keys** (or the Groq website at **https://groq.com**) and sign in or create a free account.
3. Click **Create API Key**, copy the key (it starts with `gsk_`), paste it into **Your Groq API key**, and tap **Save key**.

The key is saved only in that user's browser (`localStorage` on their device) and sent to the local backend with each AI request as the `X-Groq-Api-Key` header. It is **never written to `data/user_state.json`**, prompts, logs, or returned back by the API. Each user on a different browser/device has their own separate key. Removing the key in **Guide & About** turns the AI Tutor off for that browser.

The backend shares the student's live learning track with the AI and exposes it at `/api/track`. Responses and code reviews are kept very short and simple for Class 10 students. If no personal key is added, the platform honestly reports `AI not configured` instead of faking responses.

> Server-wide env keys (`GROQ_API_KEY`, etc.) are ignored by default so one key is not shared by every user. For a single-user local setup, set `ALLOW_SERVER_AI_KEY=1` in `.env` to use server env keys as a fallback.

---

## How to Use the Platform

The app has six main sections: **Home**, **Learn**, **Code**, **Practice**, **Saved**, and **Guide & About**. On laptops they appear in the left sidebar. On phones and small tablets, they appear in a fixed bottom navigation bar.

1. **Home (Dashboard):** View overall syllabus progress, your **8-stage step-by-step learning path**, a dynamic **Up next** card from your track, and recent activity. Use **Continue lesson** to jump back into the course, or **Open playground** to start coding.
2. **Learn:** Read simple Class 10 explanations, definitions, syntax, common mistakes, and textbook examples. Use **Course contents** to browse stages and topics (sticky sidebar on desktop, expandable panel on mobile). Click **Run** on an example to open it in the Playground, and **Mark completed** as you finish each topic.
3. **Code Playground:**
   - **Layout:** On wide screens, the workspace has three columns: **Task** (left), **Code** (middle), and **Output** (right). On tablets and phones, use the **Task / Code / Output** tabs; pressing **Run** switches to Output automatically.
   - **Top actions:** **Run** (or press **F5**), **Save**, and **AI Tutor**. **Reset** sits in the editor toolbar and **Clear** sits in the Output toolbar. Pressing **F5** runs your code right away without reloading the page.
   - **Lesson Selector:** Use the dropdown in the top bar to pick a lesson. The Playground loads that lesson's first incomplete question. **Mark Completed** then moves to the next question in the same lesson, one after another. **Prev** and **Next** move between the lesson's questions. Pick **My Track (Recommended)** to follow your overall track instead.
   - **Task panel:** Active question text, expected output, concepts, lesson progress banner, **Mark Completed**, and Prev / Next buttons.
   - **Editor:** CodeMirror 6 Python editor with syntax highlighting, line numbers, and Tab indentation.
   - **Output:** Tabs for:
     - **Console:** Live `print()`, interactive `input()` prompt bar, and error tracebacks.
     - **Visual:** Renders **Turtle Graphics** (§4.4) and **Matplotlib / Seaborn / Plotly** charts (§4.7).
     - **Files:** Inspect, create, edit, delete, or reset `.csv` and `.txt` files (such as `employee.csv`, `Stu_data.csv`, `result.csv`, `Test.txt`) right alongside your Pandas / CSV / File Handling code.
   - **AI Tutor (Groq):** Opens in a slide-over drawer (right side on desktop, bottom sheet on mobile) from the **AI Tutor** button, the floating **AI Tutor** button on other pages, or the chat form. It is a track-aware tutor that gives **very short and simple** answers (about 2 short sentences). Use the input box or quick chips (**What next?**, **Explain**, **Hint**, **Check code**). Keep **Auto-check** enabled to get a short code review after every run: a verdict, one short feedback line, and up to 2 short hints. When the drawer is closed, the review result appears as a short toast. The animated assistant shows `idle`, `thinking`, `success`, `error`, and `explaining` states.
4. **Practice:** Two tabs:
   - **Exercises:** Filter 61 audited exercises by topic, difficulty (`Basic`, `Intermediate`, `Challenging`), or completion status, and open any exercise directly in the Playground.
   - **Quizzes:** Take 5 official textbook-grounded MCQ quizzes (47 questions total) with instant grading, answer explanations, and best-score tracking.
5. **Saved Programs:** Save your programs with custom names and topics (`data/user_state.json`), reopen and edit them anytime, or delete old scratch programs. Filter saved programs by topic.
6. **Guide & About:** Read a quick guide to using the app, add or remove your own Groq API key (with links to `console.groq.com/keys` and `groq.com`), and see the About us section. On phones, a floating circular **AI bubble** appears after a key is added and replaces the desktop pill button; it stays hidden when no key is saved.

### About Us
PyClass 10 is made by **Krish Chand** and other AI tools.

---

## UI Notes
- The interface uses a minimalist design with **blue and yellow** as the main colors in both **light** and **dark** themes. **Green** means Run / success, and **red** means error / delete / danger.
- Switch themes with the **Dark mode / Light mode** toggle in the desktop sidebar footer or the sun/moon button in the mobile top bar. The choice is saved in the browser (`localStorage`) and applied before first paint, so there is no light flash on reload.
- It is responsive and mobile-first: desktop shows a sidebar and three-column workspace; phones show a compact top bar, bottom navigation, and tabbed Playground panes.
- Code editor and output console use a dark navy background for code contrast.
- All icons use **Font Awesome 6 (Free)**. The files are stored locally in `public/vendor/fontawesome/`, so the icons work offline.
- The CodeMirror editor bundle is built from `editor_entry.js` with `npm run build` into `public/vendor/codemirror.bundle.js`.

---

## Deploy to Vercel

The project is ready to deploy as a **Flask** app on Vercel:

- `app.py` defines the Flask `app` entrypoint at the project root.
- `requirements.txt` lists Python dependencies (`Flask`, `pandas`).
- `vercel.json` sets the Flask framework preset, `maxDuration: 30`, and bundles `public/**`, `data/**`, and `runner_harness.py` with the function.
- `public/` (HTML, CSS, JS, Font Awesome, CodeMirror) is served from Vercel's CDN.
- On Vercel, the app automatically writes runtime state and sandbox files to `/tmp/pyclass10` because the project folder is read-only.

### Deploy steps
1. Push this folder to GitHub/GitLab/Bitbucket (or use the Vercel CLI).
2. In Vercel, **Add New → Project**, import the repository, and keep **Framework Preset: Flask** with no build command.
3. Deploy. No environment variables are required for AI — every user saves their own Groq API key in the browser via **Guide & About**.
4. Optionally set `PYCLASS_RUN_TIMEOUT` (seconds, default `8`) to change the serverless code-run limit, or `ALLOW_SERVER_AI_KEY=1` to allow server env keys as a shared fallback.

### Serverless notes
- **State persistence:** Vercel functions have an ephemeral `/tmp`. Saved progress, programs, and sandbox files persist on a warm instance but can reset on a cold start or another instance. Use a database/external storage if you need durable cross-instance user state.
- **Code execution:** On Vercel, quick programs run synchronously and return output right away; programs that need `input()` work while the same warm instance handles the follow-up poll/input requests. Locally, interactive execution stays fully asynchronous.
- Local `.env` files are ignored by git and `.vercelignore`; configure any optional variables in the Vercel dashboard instead.

---

## Documentation
See `../docs/` for complete project documentation:
- `../docs/SYLLABUS.md` — Official Unit 4 textbook checklist
- `../docs/CONTENT_AUDIT.md` — Audit of all 4 supplied AI practice folders
- `../docs/TOPIC_MAPPING.md` — Textbook-to-platform curriculum mapping
- `../docs/CONTENT_RULES.md` — Strict Class 10 syllabus guardrails
- `../docs/PROJECT_STATUS.md` — Verified status and environment notes
