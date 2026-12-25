/* Main Application Controller: Dashboard, Step-by-Step Stages, History, Lessons, Practice, Quizzes, Saved Programs */

window.PyAppState = {
  completedTopics: [],
  completedExercises: [],
  quizScores: {},
  savedPrograms: [],
  recentActivity: []
};

(function () {
  let curriculum = { lessons: [], questions: [], quizzes: [] };
  let activeTopicId = null;
  let activeQuizId = null;
  let quizSelections = {};
  let quizSubmitted = {};
  let currentTrack = null;
  let trackFetchPromise = null;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function syncLocalBackup(state) {
    try {
      localStorage.setItem('pyclass10_state_backup', JSON.stringify(state));
    } catch (e) {}
  }

  function switchView(viewName) {
    document.querySelectorAll('.nav-btn[data-view]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    document.querySelectorAll('.view').forEach(v => {
      v.classList.toggle('active', v.id === `view-${viewName}`);
    });
    document.body.classList.toggle('in-playground', viewName === 'playground');
    const sidebar = document.getElementById('sidebar');
    if (sidebar) sidebar.classList.remove('open');
  }

  function allTopicsFlat() {
    const list = [];
    (curriculum.lessons || []).forEach(ch => {
      (ch.topics || []).forEach(t => list.push({ ...t, chapter: ch }));
    });
    return list;
  }

  function updateSidebarProgress() {
    const topics = allTopicsFlat();
    const total = topics.length || 1;
    const done = topics.filter(t => window.PyAppState.completedTopics.includes(t.id)).length;
    const pct = Math.round((done / total) * 100);
    document.getElementById('sidebarProgressPct').textContent = `${pct}%`;
    document.getElementById('sidebarProgressBar').style.width = `${pct}%`;
  }

  function renderDashboard() {
    const topics = allTopicsFlat();
    const doneTopics = topics.filter(t => window.PyAppState.completedTopics.includes(t.id)).length;
    const remainingTopics = topics.length - doneTopics;

    const totalQ = (curriculum.questions || []).length;
    const doneQ = (curriculum.questions || []).filter(q => window.PyAppState.completedExercises.includes(q.id)).length;

    const quizEntries = Object.values(window.PyAppState.quizScores || {});
    const avgQuiz = quizEntries.length
      ? Math.round(quizEntries.reduce((acc, q) => acc + (q.bestPercent || 0), 0) / quizEntries.length)
      : 0;

    const overallPct = Math.round(((doneTopics + doneQ) / Math.max(topics.length + totalQ, 1)) * 100);

    document.getElementById('dashStatsGrid').innerHTML = `
      <div class="stat-card">
        <div class="stat-label"><i class="fa-solid fa-chart-line"></i> Overall Progress</div>
        <div class="stat-value">${overallPct}%</div>
        <div class="stat-sub">${doneTopics + doneQ} of ${topics.length + totalQ} milestones</div>
      </div>
      <div class="stat-card">
        <div class="stat-label"><i class="fa-solid fa-book-open"></i> Topics Done</div>
        <div class="stat-value">${doneTopics} / ${topics.length}</div>
        <div class="stat-sub">${remainingTopics} topics remaining</div>
      </div>
      <div class="stat-card">
        <div class="stat-label"><i class="fa-solid fa-code"></i> Practice Solved</div>
        <div class="stat-value">${doneQ} / ${totalQ}</div>
        <div class="stat-sub">${totalQ - doneQ} exercises left</div>
      </div>
      <div class="stat-card">
        <div class="stat-label"><i class="fa-solid fa-circle-question"></i> Quiz Mastery</div>
        <div class="stat-value">${quizEntries.length ? avgQuiz + '%' : '—'}</div>
        <div class="stat-sub">${quizEntries.length} of ${(curriculum.quizzes || []).length} quizzes taken</div>
      </div>
    `;

    // Step-by-step learning stages (Chapters 1..8)
    const stagesEl = document.getElementById('dashStagesList');
    let firstIncompleteStage = null;
    let completedStages = 0;

    const stagesHtml = (curriculum.lessons || []).map(ch => {
      const chTopics = ch.topics || [];
      const chDone = chTopics.filter(t => window.PyAppState.completedTopics.includes(t.id)).length;
      const isDone = chTopics.length > 0 && chDone === chTopics.length;
      if (isDone) completedStages += 1;
      if (!isDone && firstIncompleteStage === null) firstIncompleteStage = ch.number;
      const isCurrent = !isDone && firstIncompleteStage === ch.number;
      const cls = isDone ? 'done' : (isCurrent ? 'current' : '');
      const statusBadge = isDone
        ? '<span class="pill pill-success">Completed</span>'
        : isCurrent
          ? '<span class="pill pill-accent">Current Stage</span>'
          : `<span class="pill">${chDone}/${chTopics.length} done</span>`;

      return `
        <div class="stage-card ${cls}" data-stage-topic="${escapeHtml(chTopics[0] ? chTopics[0].id : '')}">
          <div class="stage-num">${isDone ? '<i class="fa-solid fa-check" aria-hidden="true"></i>' : ch.number}</div>
          <div class="stage-info">
            <div class="stage-title">Stage ${ch.number}: ${escapeHtml(ch.title)}</div>
            <div class="stage-meta">${escapeHtml(ch.textbookRef)} · ${chDone}/${chTopics.length} topics</div>
          </div>
          ${statusBadge}
        </div>
      `;
    }).join('');

    stagesEl.innerHTML = stagesHtml;
    stagesEl.querySelectorAll('.stage-card[data-stage-topic]').forEach(card => {
      card.addEventListener('click', () => {
        const tid = card.dataset.stageTopic;
        if (tid) activeTopicId = tid;
        renderLessons();
        switchView('lessons');
      });
    });

    const stageSum = document.getElementById('dashStageSummary');
    if (stageSum) {
      stageSum.textContent = completedStages === (curriculum.lessons || []).length
        ? 'All 8 Stages Complete!'
        : `Stage ${firstIncompleteStage || 1} of ${(curriculum.lessons || []).length}`;
    }

    // Activity History (Today vs Earlier)
    const today = todayIso();
    const activity = window.PyAppState.recentActivity || [];
    const todayItems = activity.filter(a => (a.date || (a.timestamp || '').slice(0, 10)) === today);
    const earlierItems = activity.filter(a => (a.date || (a.timestamp || '').slice(0, 10)) !== today);

    document.getElementById('dashTodayCount').textContent = `${todayItems.length} today`;
    const histEl = document.getElementById('dashHistoryList');
    if (!activity.length) {
      histEl.innerHTML = '<p class="muted">No activity recorded yet. Complete a lesson topic, solve an exercise, save a program, or take a quiz to build your history!</p>';
    } else {
      const renderGroup = (label, items) => {
        if (!items.length) return '';
        return `
          <div>
            <div class="history-group-title">${escapeHtml(label)}</div>
            ${items.slice(0, 8).map(it => `
              <div class="history-item">
                <div>
                  <div>${escapeHtml(it.title)}</div>
                  ${it.detail ? `<div class="muted-xs">${escapeHtml(it.detail)}</div>` : ''}
                </div>
                <span class="history-time">${escapeHtml(it.timestamp || '')}</span>
              </div>
            `).join('')}
          </div>
        `;
      };
      histEl.innerHTML =
        (todayItems.length ? renderGroup('Completed Today', todayItems) : '<div class="muted-xs">No activities completed today yet.</div>') +
        renderGroup('Previous History', earlierItems);
    }

    // Recent saved programs
    const recentProgs = (window.PyAppState.savedPrograms || []).slice(0, 4);
    const progEl = document.getElementById('dashRecentPrograms');
    if (!recentProgs.length) {
      progEl.innerHTML = '<p class="muted">No saved programs yet. Write code in the Playground and click <strong>Save Program</strong>.</p>';
    } else {
      progEl.innerHTML = recentProgs.map(p => `
        <div class="history-item" style="cursor:pointer;" data-open-prog="${escapeHtml(p.id)}">
          <div>
            <strong>${escapeHtml(p.name)}</strong>
            <div class="muted-xs">${escapeHtml(p.topic)}</div>
          </div>
          <span class="history-time">${escapeHtml(p.updatedAt || '')}</span>
        </div>
      `).join('');
      progEl.querySelectorAll('[data-open-prog]').forEach(el => {
        el.addEventListener('click', () => {
          const p = (window.PyAppState.savedPrograms || []).find(x => x.id === el.dataset.openProg);
          if (p) {
            window.PyPlayground.loadSavedProgram(p);
            switchView('playground');
          }
        });
      });
    }
  }

  function renderLessons() {
    const toc = document.getElementById('lessonsToc');
    const detail = document.getElementById('lessonDetail');
    const topics = allTopicsFlat();
    if (!topics.length) return;
    if (!activeTopicId || !topics.some(t => t.id === activeTopicId)) {
      activeTopicId = topics[0].id;
    }

    toc.innerHTML = (curriculum.lessons || []).map(ch => `
      <div class="toc-chapter">
        <div class="toc-chapter-title">Stage ${ch.number}: ${escapeHtml(ch.title)}</div>
        ${(ch.topics || []).map(t => {
          const isDone = window.PyAppState.completedTopics.includes(t.id);
          const isActive = t.id === activeTopicId;
          return `
            <button class="toc-topic-btn ${isActive ? 'active' : ''}" data-topic-id="${escapeHtml(t.id)}">
              <span>${escapeHtml(t.title)}</span>
              <span>${isDone ? '<i class="fa-solid fa-check" aria-hidden="true"></i>' : ''}</span>
            </button>
          `;
        }).join('')}
      </div>
    `).join('');

    toc.querySelectorAll('[data-topic-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTopicId = btn.dataset.topicId;
        renderLessons();
      });
    });

    const current = topics.find(t => t.id === activeTopicId) || topics[0];
    const isDone = window.PyAppState.completedTopics.includes(current.id);
    const linkedQuestions = (current.practiceQuestionIds || [])
      .map(id => (curriculum.questions || []).find(q => q.id === id))
      .filter(Boolean);

    detail.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
        <div>
          <span class="pill pill-accent">Stage ${current.chapter.number} · ${escapeHtml(current.textbookRef)}</span>
          <h2 style="margin:8px 0 4px;font-size:20px;">${escapeHtml(current.title)}</h2>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-secondary" id="btnAskAiLesson"><i class="fa-solid fa-comment-dots" aria-hidden="true"></i> Ask AI</button>
          <button class="btn ${isDone ? 'btn-secondary' : 'btn-success'}" id="btnToggleTopicDone">
            <i class="fa-solid fa-check" aria-hidden="true"></i> ${isDone ? 'Completed (Undo)' : 'Mark Topic Completed'}
          </button>
        </div>
      </div>

      <div class="lesson-section" style="border-top:none;padding-top:8px;">
        <h3>1. Simple Explanation</h3>
        <p>${escapeHtml(current.explanation)}</p>
      </div>

      <div class="lesson-section">
        <h3>2. Important Definitions</h3>
        <div class="def-grid">
          ${(current.definitions || []).map(d => `
            <div class="def-card">
              <strong>${escapeHtml(d.term)}</strong>
              <span class="muted-xs" style="font-size:13px;color:var(--text);">${escapeHtml(d.meaning)}</span>
            </div>
          `).join('')}
        </div>
      </div>

      ${current.syntax ? `
        <div class="lesson-section">
          <h3>3. Syntax</h3>
          <pre class="code-block">${escapeHtml(current.syntax)}</pre>
        </div>
      ` : ''}

      <div class="lesson-section">
        <h3>4. Practical Examples &amp; Expected Output</h3>
        ${(current.examples || []).map((ex, idx) => `
          <div class="example-card">
            <div class="example-head">
              <strong>${escapeHtml(ex.title)}</strong>
              <button class="btn btn-xs btn-primary" data-try-ex="${idx}"><i class="fa-solid fa-play" aria-hidden="true"></i> Run</button>
            </div>
            <pre class="code-block">${escapeHtml(ex.code)}</pre>
            <div class="output-preview"><strong>Expected Output:</strong>\n${escapeHtml(ex.expectedOutput)}</div>
          </div>
        `).join('')}
      </div>

      <div class="lesson-section">
        <h3>5. Common Mistakes to Avoid</h3>
        <ul class="mistake-list">
          ${(current.commonMistakes || []).map(m => `<li>${escapeHtml(m)}</li>`).join('')}
        </ul>
      </div>

      <div class="lesson-section">
        <h3>6. Practice Questions for This Topic</h3>
        ${linkedQuestions.length ? `
          <div class="questions-grid">
            ${linkedQuestions.map(q => `
              <div class="q-card">
                <div class="q-card-top">
                  <span class="pill pill-accent">${escapeHtml(q.id)}</span>
                  <span class="pill">${escapeHtml(q.difficulty)}</span>
                </div>
                <h3>${escapeHtml(q.title)}</h3>
                <p class="muted-xs" style="font-size:13px;color:var(--text);margin:0;">${escapeHtml(q.prompt)}</p>
                <div class="q-card-actions">
                  <button class="btn btn-sm btn-primary" data-open-q="${escapeHtml(q.id)}">Open in Playground <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : '<p class="muted">Explore all exercises in the Practice Bank.</p>'}
      </div>
    `;

    document.getElementById('btnToggleTopicDone').addEventListener('click', async () => {
      const res = await fetch('/api/state/topic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topicId: current.id, title: current.title, completed: !isDone })
      });
      const data = await res.json();
      if (data.ok) applyState(data.state);
    });

    const askAiLessonBtn = document.getElementById('btnAskAiLesson');
    if (askAiLessonBtn) {
      askAiLessonBtn.addEventListener('click', () => {
        if (window.PyAssistant && typeof window.PyAssistant.askAboutCurrentTask === 'function') {
          window.PyAssistant.askAboutCurrentTask(
            `Explain "${current.title}" in 2 short sentences with one tiny example.`
          );
        }
      });
    }

    detail.querySelectorAll('[data-try-ex]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ex = current.examples[Number(btn.dataset.tryEx)];
        if (ex) {
          window.PyPlayground.loadExample(ex, current.title, current.chapter.title);
          switchView('playground');
        }
      });
    });

    detail.querySelectorAll('[data-open-q]').forEach(btn => {
      btn.addEventListener('click', () => {
        const q = (curriculum.questions || []).find(item => item.id === btn.dataset.openQ);
        if (q) {
          window.PyPlayground.loadQuestion(q);
          switchView('playground');
        }
      });
    });
  }

  function populateTopicFilter() {
    const sel = document.getElementById('filterTopic');
    const savedSel = document.getElementById('filterSavedTopic');
    const topics = Array.from(new Set((curriculum.questions || []).map(q => q.topic)));
    if (sel) {
      sel.innerHTML = '<option value="ALL">All Topics</option>' +
        topics.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
    }
    if (savedSel) {
      savedSel.innerHTML = '<option value="ALL">All Topics</option>' +
        [...topics, 'General'].map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
    }
  }

  function renderPracticeBank() {
    const topicVal = document.getElementById('filterTopic').value;
    const diffVal = document.getElementById('filterDifficulty').value;
    const statusVal = document.getElementById('filterStatus').value;
    const grid = document.getElementById('questionsGrid');

    const filtered = (curriculum.questions || []).filter(q => {
      if (topicVal !== 'ALL' && q.topic !== topicVal) return false;
      if (diffVal !== 'ALL' && q.difficulty !== diffVal) return false;
      const done = window.PyAppState.completedExercises.includes(q.id);
      if (statusVal === 'DONE' && !done) return false;
      if (statusVal === 'TODO' && done) return false;
      return true;
    });

    if (!filtered.length) {
      grid.innerHTML = '<div class="panel"><p class="muted">No exercises match those filters.</p></div>';
      return;
    }

    grid.innerHTML = filtered.map(q => {
      const done = window.PyAppState.completedExercises.includes(q.id);
      return `
        <div class="q-card">
          <div class="q-card-top">
            <span class="pill pill-accent">${escapeHtml(q.id)} · ${escapeHtml(q.topic)}</span>
            <span class="pill ${done ? 'pill-success' : ''}">${done ? '<i class="fa-solid fa-check" aria-hidden="true"></i> Done' : escapeHtml(q.difficulty)}</span>
          </div>
          <h3>${escapeHtml(q.title)}</h3>
          <p style="margin:0;font-size:13px;color:var(--muted);">${escapeHtml(q.prompt)}</p>
          <div class="concept-chips">
            ${(q.concepts || []).map(c => `<span class="pill">${escapeHtml(c)}</span>`).join('')}
          </div>
          <div class="q-card-actions">
            <button class="btn btn-sm btn-primary" data-solve-q="${escapeHtml(q.id)}">Open in Playground <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
          </div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('[data-solve-q]').forEach(btn => {
      btn.addEventListener('click', () => {
        const q = (curriculum.questions || []).find(item => item.id === btn.dataset.solveQ);
        if (q) {
          window.PyPlayground.loadQuestion(q);
          switchView('playground');
        }
      });
    });
  }

  function renderQuizzes() {
    const listEl = document.getElementById('quizList');
    const runnerEl = document.getElementById('quizRunner');
    const quizzes = curriculum.quizzes || [];
    if (!quizzes.length) return;
    if (!activeQuizId || !quizzes.some(q => q.id === activeQuizId)) {
      activeQuizId = quizzes[0].id;
    }

    listEl.innerHTML = quizzes.map(qz => {
      const record = (window.PyAppState.quizScores || {})[qz.id];
      const active = qz.id === activeQuizId;
      return `
        <div class="quiz-item-card ${active ? 'active' : ''}" data-quiz-id="${escapeHtml(qz.id)}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
            <strong>${escapeHtml(qz.title)}</strong>
          </div>
          <div class="muted-xs" style="margin-bottom:6px;">${escapeHtml(qz.description)}</div>
          <div>
            ${record
              ? `<span class="pill pill-success">Best: ${record.bestPercent}% (${record.lastScore}/${record.total})</span>`
              : `<span class="pill">${qz.questions.length} MCQs · Not taken</span>`}
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-quiz-id]').forEach(card => {
      card.addEventListener('click', () => {
        activeQuizId = card.dataset.quizId;
        renderQuizzes();
      });
    });

    const qz = quizzes.find(x => x.id === activeQuizId) || quizzes[0];
    const selMap = quizSelections[qz.id] || {};
    const isSub = Boolean(quizSubmitted[qz.id]);

    let correctCount = 0;
    if (isSub) {
      qz.questions.forEach(item => {
        if (selMap[item.id] === item.answerIndex) correctCount += 1;
      });
    }

    runnerEl.innerHTML = `
      <div class="panel-header">
        <div>
          <h2 style="font-size:18px;">${escapeHtml(qz.title)}</h2>
          <p class="muted-xs" style="margin:3px 0 0;">${escapeHtml(qz.description)}</p>
        </div>
        ${isSub ? `<span class="pill pill-success" style="font-size:13px;">Score: ${correctCount}/${qz.questions.length} (${Math.round((correctCount / qz.questions.length) * 100)}%)</span>` : ''}
      </div>

      ${qz.questions.map((item, idx) => {
        const picked = selMap[item.id];
        return `
          <div class="mcq-card">
            <div><strong>${idx + 1}. ${escapeHtml(item.prompt)}</strong></div>
            <div class="mcq-options">
              ${item.options.map((opt, oIdx) => {
                let cls = 'mcq-opt-btn';
                if (!isSub && picked === oIdx) cls += ' selected';
                if (isSub) {
                  if (oIdx === item.answerIndex) cls += ' correct';
                  else if (picked === oIdx && picked !== item.answerIndex) cls += ' wrong';
                }
                return `<button type="button" class="${cls}" data-qid="${escapeHtml(item.id)}" data-oidx="${oIdx}">${String.fromCharCode(97 + oIdx)}) ${escapeHtml(opt)}</button>`;
              }).join('')}
            </div>
            ${isSub ? `<div class="muted-xs" style="margin-top:8px;color:#7dd3fc;"><strong>Explanation:</strong> ${escapeHtml(item.explanation)}</div>` : ''}
          </div>
        `;
      }).join('')}

      <div style="display:flex;gap:10px;justify-content:flex-end;">
        ${isSub
          ? `<button class="btn btn-secondary" id="btnRetakeQuiz"><i class="fa-solid fa-rotate-right"></i> Retake Quiz</button>`
          : `<button class="btn btn-primary" id="btnSubmitQuiz"><i class="fa-solid fa-check"></i> Submit Quiz</button>`}
      </div>
    `;

    if (!isSub) {
      runnerEl.querySelectorAll('.mcq-opt-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const qid = btn.dataset.qid;
          const oIdx = Number(btn.dataset.oidx);
          quizSelections[qz.id] = quizSelections[qz.id] || {};
          quizSelections[qz.id][qid] = oIdx;
          renderQuizzes();
        });
      });

      document.getElementById('btnSubmitQuiz').addEventListener('click', async () => {
        const picked = quizSelections[qz.id] || {};
        if (Object.keys(picked).length < qz.questions.length) {
          if (!confirm(`You answered ${Object.keys(picked).length} of ${qz.questions.length} questions. Submit anyway?`)) {
            return;
          }
        }
        quizSubmitted[qz.id] = true;
        let score = 0;
        qz.questions.forEach(item => {
          if (picked[item.id] === item.answerIndex) score += 1;
        });
        const res = await fetch('/api/state/quiz', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            quizId: qz.id,
            title: qz.title,
            score,
            total: qz.questions.length
          })
        });
        const data = await res.json();
        if (data.ok) applyState(data.state);
      });
    } else {
      document.getElementById('btnRetakeQuiz').addEventListener('click', () => {
        quizSubmitted[qz.id] = false;
        quizSelections[qz.id] = {};
        renderQuizzes();
      });
    }
  }

  function renderSavedPrograms() {
    const filterVal = document.getElementById('filterSavedTopic').value;
    const grid = document.getElementById('savedProgramsGrid');
    const progs = (window.PyAppState.savedPrograms || []).filter(p => filterVal === 'ALL' || p.topic === filterVal);

    if (!progs.length) {
      grid.innerHTML = '<div class="panel"><p class="muted">No saved programs yet. Open the Code Playground and click <strong>Save Program</strong> to keep your work.</p></div>';
      return;
    }

    grid.innerHTML = progs.map(p => `
      <div class="prog-card">
        <div class="q-card-top">
          <span class="pill pill-accent">${escapeHtml(p.topic || 'General')}</span>
          <span class="muted-xs">${escapeHtml(p.updatedAt || '')}</span>
        </div>
        <h3>${escapeHtml(p.name)}</h3>
        <pre class="code-block" style="max-height:110px;overflow:hidden;font-size:12px;">${escapeHtml((p.code || '').slice(0, 220))}</pre>
        <div class="prog-card-actions">
          <button class="btn btn-sm btn-primary" data-reopen-prog="${escapeHtml(p.id)}"><i class="fa-solid fa-pen"></i> Edit</button>
          <button class="btn btn-sm btn-danger" data-del-prog="${escapeHtml(p.id)}"><i class="fa-solid fa-trash"></i> Delete</button>
        </div>
      </div>
    `).join('');

    grid.querySelectorAll('[data-reopen-prog]').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = (window.PyAppState.savedPrograms || []).find(x => x.id === btn.dataset.reopenProg);
        if (p) {
          window.PyPlayground.loadSavedProgram(p);
          switchView('playground');
        }
      });
    });

    grid.querySelectorAll('[data-del-prog]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this saved program?')) return;
        const res = await fetch(`/api/programs/${encodeURIComponent(btn.dataset.delProg)}`, { method: 'DELETE' });
        const data = await res.json();
        if (data.ok) applyState(data.state);
      });
    });
  }

  function applyState(newState) {
    window.PyAppState = newState;
    syncLocalBackup(newState);
    updateSidebarProgress();
    renderDashboard();
    renderLessons();
    renderPracticeBank();
    renderQuizzes();
    renderSavedPrograms();
    refreshTrack();
  }

  function refreshTrack() {
    if (trackFetchPromise) return trackFetchPromise;
    trackFetchPromise = (async () => {
      try {
        const res = await fetch('/api/track');
        const data = await res.json();
        if (data && data.ok && data.track) {
          currentTrack = data.track;
          window.PyTrack = currentTrack;
          if (window.PyAssistant && typeof window.PyAssistant.setTrack === 'function') {
            window.PyAssistant.setTrack(currentTrack);
          }
          if (window.PyPlayground && typeof window.PyPlayground.setTrack === 'function') {
            window.PyPlayground.setTrack(currentTrack);
          }
        }
      } catch (err) {
        console.warn('Could not refresh learning track', err);
      } finally {
        trackFetchPromise = null;
      }
      return currentTrack;
    })();
    return trackFetchPromise;
  }

  function openRecommendedQuestion() {
    if (!currentTrack || !currentTrack.recommendedQuestion) return false;
    const rec = currentTrack.recommendedQuestion;
    const fromCurriculum = (curriculum.questions || []).find(q => q.id === rec.id);
    window.PyPlayground.loadQuestion(fromCurriculum || rec, { recommended: true });
    switchView('playground');
    return true;
  }

  function getStudyContext() {
    const activeView = document.querySelector('.view.active');
    const viewName = activeView ? activeView.id.replace(/^view-/, '') : 'dashboard';
    if (viewName === 'lessons') {
      const topics = allTopicsFlat();
      const topic = topics.find(t => t.id === activeTopicId);
      if (topic) {
        const defs = (topic.definitions || [])
          .map(d => `${d.term}: ${d.meaning}`)
          .join('\n');
        const promptParts = [
          topic.explanation || '',
          topic.textbookRef ? `Textbook reference: ${topic.textbookRef}` : '',
          defs ? `Definitions:\n${defs}` : ''
        ].filter(Boolean);
        return {
          code: '',
          mode: 'lesson',
          topic: topic.title,
          task: {
            id: topic.id,
            title: topic.title,
            prompt: promptParts.join('\n\n'),
            concepts: (topic.definitions || []).map(d => d.term)
          }
        };
      }
    }
    if (window.PyPlayground && typeof window.PyPlayground.getTaskContext === 'function') {
      return window.PyPlayground.getTaskContext();
    }
    return { code: '', mode: viewName, task: null };
  }

  window.PyApp = {
    refreshTrack,
    getTrack: () => currentTrack,
    getCurriculum: () => curriculum,
    getStudyContext,
    openRecommendedQuestion,
    switchView
  };

  async function bootstrap() {
    const [currRes, stateRes] = await Promise.all([
      fetch('/api/curriculum'),
      fetch('/api/state')
    ]);
    curriculum = await currRes.json();
    const stateData = await stateRes.json();
    window.PyAppState = stateData;
    syncLocalBackup(stateData);

    populateTopicFilter();

    if (window.PyAssistant && typeof window.PyAssistant.init === 'function') {
      window.PyAssistant.init();
    }

    window.PyPlayground.init({
      onAfterStateChange: (st) => applyState(st),
      onSwitchTaskRequest: () => switchView('practice')
    });
    if (typeof window.PyPlayground.setCurriculum === 'function') {
      window.PyPlayground.setCurriculum(curriculum);
    }

    if (window.PyAssistant && typeof window.PyAssistant.refreshStatus === 'function') {
      await window.PyAssistant.refreshStatus();
    }
    await refreshTrack();

    // Start in the playground with the recommended question on the current track.
    if (currentTrack && currentTrack.recommendedQuestion) {
      const rec = currentTrack.recommendedQuestion;
      const fromCurriculum = (curriculum.questions || []).find(q => q.id === rec.id);
      window.PyPlayground.loadQuestion(fromCurriculum || rec, { recommended: true, initial: true, keepLesson: true });
    }

    // Wire navigation
    document.querySelectorAll('.nav-btn[data-view]').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.querySelectorAll('[data-jump]').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.jump));
    });

    document.getElementById('mobileMenuBtn').addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('open');
    });

    document.getElementById('dashContinueLessonBtn').addEventListener('click', () => {
      const topics = allTopicsFlat();
      const next = topics.find(t => !window.PyAppState.completedTopics.includes(t.id)) || topics[0];
      if (next) activeTopicId = next.id;
      renderLessons();
      switchView('lessons');
    });

    document.getElementById('dashOpenPlaygroundBtn').addEventListener('click', () => {
      switchView('playground');
    });

    document.getElementById('btnNewProgram').addEventListener('click', () => {
      window.PyPlayground.loadFree();
      switchView('playground');
    });

    ['filterTopic', 'filterDifficulty', 'filterStatus'].forEach(id => {
      document.getElementById(id).addEventListener('change', renderPracticeBank);
    });
    document.getElementById('filterSavedTopic').addEventListener('change', renderSavedPrograms);

    applyState(window.PyAppState);
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
