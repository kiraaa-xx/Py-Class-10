/* Main Application Controller: Home, Learn, Practice (Exercises + Quizzes), Saved Programs, Toasts */

window.PyAppState = {
  completedTopics: [],
  completedExercises: [],
  quizScores: {},
  savedPrograms: [],
  recentActivity: []
};

window.PyToast = (function () {
  const ICONS = {
    success: 'fa-circle-check',
    error: 'fa-circle-exclamation',
    info: 'fa-circle-info'
  };

  function show(message, type = 'info') {
    const host = document.getElementById('toastHost');
    if (!host) return;
    const kind = ICONS[type] ? type : 'info';
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    const icon = document.createElement('i');
    icon.className = `fa-solid ${ICONS[kind]}`;
    icon.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.textContent = String(message || '');
    el.appendChild(icon);
    el.appendChild(text);
    host.appendChild(el);
    while (host.children.length > 3) host.removeChild(host.firstElementChild);
    window.setTimeout(() => {
      el.classList.add('leaving');
      window.setTimeout(() => el.remove(), 220);
    }, 2600);
  }

  return {
    show,
    success: (m) => show(m, 'success'),
    error: (m) => show(m, 'error'),
    info: (m) => show(m, 'info')
  };
})();

(function () {
  let curriculum = { lessons: [], questions: [], quizzes: [] };
  let activeTopicId = null;
  let activeQuizId = null;
  let quizSelections = {};
  let quizSubmitted = {};
  let currentTrack = null;
  let trackFetchPromise = null;
  let currentView = 'dashboard';
  let practiceTab = 'exercises';
  let tocInitialized = false;
  const openTocStages = new Set();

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

  function difficultyPill(diff) {
    if (!diff) return '';
    const d = String(diff).toLowerCase();
    const cls = d === 'basic' ? 'pill-green' : d === 'intermediate' ? 'pill-yellow' : d === 'challenging' ? 'pill-red' : '';
    return `<span class="pill ${cls}">${escapeHtml(diff)}</span>`;
  }

  function allTopicsFlat() {
    const list = [];
    (curriculum.lessons || []).forEach(ch => {
      (ch.topics || []).forEach(t => list.push({ ...t, chapter: ch }));
    });
    return list;
  }

  // ---------- Navigation ----------
  function setPracticeTab(tab) {
    const name = tab === 'quizzes' ? 'quizzes' : 'exercises';
    practiceTab = name;
    document.querySelectorAll('.seg-tab[data-practice-tab]').forEach(btn => {
      const active = btn.dataset.practiceTab === name;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const exPane = document.getElementById('practicePaneExercises');
    const qzPane = document.getElementById('practicePaneQuizzes');
    if (exPane) exPane.classList.toggle('hidden', name !== 'exercises');
    if (qzPane) qzPane.classList.toggle('hidden', name !== 'quizzes');
    if (name === 'quizzes') renderQuizzes();
  }

  function switchView(viewName) {
    let target = viewName;
    if (viewName === 'quizzes') {
      setPracticeTab('quizzes');
      target = 'practice';
    } else if (viewName === 'exercises') {
      setPracticeTab('exercises');
      target = 'practice';
    }
    if (!document.getElementById(`view-${target}`)) target = 'dashboard';

    document.querySelectorAll('.nav-btn[data-view], .bottom-nav-btn[data-view]').forEach(btn => {
      const active = btn.dataset.view === target;
      btn.classList.toggle('active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    document.querySelectorAll('.view').forEach(v => {
      v.classList.toggle('active', v.id === `view-${target}`);
    });
    document.body.classList.toggle('in-playground', target === 'playground');

    if (currentView !== target) {
      window.scrollTo(0, 0);
      currentView = target;
    }

    if (target === 'playground' && window.PyPlayground && typeof window.PyPlayground.refreshEditor === 'function') {
      window.requestAnimationFrame(() => window.PyPlayground.refreshEditor());
    }
  }

  function updateSidebarProgress() {
    const topics = allTopicsFlat();
    const total = topics.length || 1;
    const done = topics.filter(t => window.PyAppState.completedTopics.includes(t.id)).length;
    const pct = Math.round((done / total) * 100);
    const pctEl = document.getElementById('sidebarProgressPct');
    const barEl = document.getElementById('sidebarProgressBar');
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (barEl) barEl.style.width = `${pct}%`;
  }

  // ---------- Home: track-driven panels ----------
  function renderTrackPanels() {
    const sub = document.getElementById('heroSubtitle');
    if (sub) {
      const t = currentTrack;
      let html = 'Loading your learning track…';
      if (t) {
        if (t.allTopicsComplete) {
          html = 'You have completed every stage. Keep practicing with exercises and quizzes to stay sharp.';
        } else if (t.currentStage && t.currentTopic) {
          html = `You're on <strong>Stage ${t.currentStage.number}: ${escapeHtml(t.currentStage.title)}</strong>. Next up is <strong>${escapeHtml(t.currentTopic.title)}</strong>.`;
        } else {
          html = 'Pick a lesson or open the playground to start writing Python.';
        }
      }
      sub.innerHTML = html;
    }

    const box = document.getElementById('dashUpNext');
    if (!box) return;
    const t = currentTrack;
    if (!t) {
      box.classList.remove('complete');
      box.innerHTML = `
        <div class="upnext-eyebrow"><i class="fa-solid fa-star" aria-hidden="true"></i> Up next</div>
        <h2 class="upnext-title">Finding your next step…</h2>
        <p class="upnext-prompt">Your next exercise is loading.</p>
      `;
      return;
    }

    const rec = t.recommendedQuestion;
    if (!rec) {
      box.classList.add('complete');
      box.innerHTML = `
        <div class="upnext-eyebrow"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> All caught up</div>
        <h2 class="upnext-title">You've finished every exercise!</h2>
        <p class="upnext-prompt">Keep your skills sharp with a quick quiz or revisit a lesson.</p>
        <div class="upnext-actions">
          <button type="button" class="btn btn-primary btn-sm" data-upnext-quiz><i class="fa-solid fa-circle-question" aria-hidden="true"></i> Take a quiz</button>
          <button type="button" class="btn btn-secondary btn-sm" data-upnext-playground><i class="fa-solid fa-code" aria-hidden="true"></i> Open playground</button>
        </div>
      `;
      const quizBtn = box.querySelector('[data-upnext-quiz]');
      if (quizBtn) quizBtn.addEventListener('click', () => switchView('quizzes'));
      const pgBtn = box.querySelector('[data-upnext-playground]');
      if (pgBtn) pgBtn.addEventListener('click', () => switchView('playground'));
      return;
    }

    const q = (curriculum.questions || []).find(item => item.id === rec.id) || rec;
    const meta = [];
    if (t.currentStage) meta.push(`<span class="pill pill-blue">Stage ${t.currentStage.number}</span>`);
    if (t.currentTopic) meta.push(`<span class="pill">${escapeHtml(t.currentTopic.title)}</span>`);
    if (q.difficulty) meta.push(difficultyPill(q.difficulty));

    box.classList.remove('complete');
    box.innerHTML = `
      <div class="upnext-eyebrow"><i class="fa-solid fa-star" aria-hidden="true"></i> Up next</div>
      <h2 class="upnext-title">${escapeHtml(rec.id)} — ${escapeHtml(rec.title)}</h2>
      <div class="upnext-meta">${meta.join('')}</div>
      <p class="upnext-prompt">${escapeHtml(q.prompt || '')}</p>
      <div class="upnext-actions">
        <button type="button" class="btn btn-primary btn-sm" data-upnext-open><i class="fa-solid fa-play" aria-hidden="true"></i> Open in Playground</button>
        ${t.recommendationReason ? `<span class="upnext-note">${escapeHtml(t.recommendationReason)}</span>` : ''}
      </div>
    `;
    const openBtn = box.querySelector('[data-upnext-open]');
    if (openBtn) openBtn.addEventListener('click', openRecommendedQuestion);
  }

  // ---------- Home: dashboard ----------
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

    const totalMilestones = topics.length + totalQ;
    const doneMilestones = doneTopics + doneQ;
    const overallPct = Math.round((doneMilestones / Math.max(totalMilestones, 1)) * 100);

    const ring = document.getElementById('heroProgressRing');
    if (ring) {
      ring.style.background = `conic-gradient(var(--yellow-400) ${overallPct * 3.6}deg, rgba(255, 255, 255, 0.16) 0deg)`;
      ring.setAttribute('aria-label', `Overall course progress: ${overallPct}%`);
    }
    const heroPct = document.getElementById('heroProgressPct');
    if (heroPct) heroPct.textContent = `${overallPct}%`;
    const heroCap = document.getElementById('heroProgressCaption');
    if (heroCap) heroCap.textContent = `${doneMilestones} of ${totalMilestones} milestones`;

    const statsEl = document.getElementById('dashStatsGrid');
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="stat-card">
          <div class="stat-icon blue"><i class="fa-solid fa-chart-line" aria-hidden="true"></i></div>
          <div class="stat-body">
            <div class="stat-label">Overall progress</div>
            <div class="stat-value">${overallPct}%</div>
            <div class="stat-sub">${doneMilestones} of ${totalMilestones} milestones</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon yellow"><i class="fa-solid fa-book-open" aria-hidden="true"></i></div>
          <div class="stat-body">
            <div class="stat-label">Topics done</div>
            <div class="stat-value">${doneTopics} / ${topics.length}</div>
            <div class="stat-sub">${remainingTopics} ${remainingTopics === 1 ? 'topic' : 'topics'} remaining</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon green"><i class="fa-solid fa-code" aria-hidden="true"></i></div>
          <div class="stat-body">
            <div class="stat-label">Practice solved</div>
            <div class="stat-value">${doneQ} / ${totalQ}</div>
            <div class="stat-sub">${totalQ - doneQ} exercises left</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon slate"><i class="fa-solid fa-circle-question" aria-hidden="true"></i></div>
          <div class="stat-body">
            <div class="stat-label">Quiz mastery</div>
            <div class="stat-value">${quizEntries.length ? avgQuiz + '%' : '—'}</div>
            <div class="stat-sub">${quizEntries.length} of ${(curriculum.quizzes || []).length} quizzes taken</div>
          </div>
        </div>
      `;
    }

    // Learning path stages
    const stagesEl = document.getElementById('dashStagesList');
    let firstIncompleteStage = null;
    let completedStages = 0;

    if (stagesEl) {
      const stagesHtml = (curriculum.lessons || []).map(ch => {
        const chTopics = ch.topics || [];
        const chDone = chTopics.filter(t => window.PyAppState.completedTopics.includes(t.id)).length;
        const isDone = chTopics.length > 0 && chDone === chTopics.length;
        if (isDone) completedStages += 1;
        if (!isDone && firstIncompleteStage === null) firstIncompleteStage = ch.number;
        const isCurrent = !isDone && firstIncompleteStage === ch.number;
        const cls = isDone ? 'done' : (isCurrent ? 'current' : '');
        const statusBadge = isDone
          ? '<span class="pill pill-green">Completed</span>'
          : isCurrent
            ? '<span class="pill pill-yellow">Current stage</span>'
            : `<span class="pill">${chDone}/${chTopics.length} done</span>`;

        return `
          <button type="button" class="stage-card ${cls}" data-stage-topic="${escapeHtml(chTopics[0] ? chTopics[0].id : '')}">
            <span class="stage-num">${isDone ? '<i class="fa-solid fa-check" aria-hidden="true"></i>' : ch.number}</span>
            <span class="stage-info">
              <span class="stage-title">Stage ${ch.number}: ${escapeHtml(ch.title)}</span>
              <span class="stage-meta">${escapeHtml(ch.textbookRef)} · ${chDone}/${chTopics.length} topics</span>
            </span>
            ${statusBadge}
            <i class="fa-solid fa-chevron-right stage-chevron" aria-hidden="true"></i>
          </button>
        `;
      }).join('');
      stagesEl.innerHTML = stagesHtml;
      stagesEl.querySelectorAll('.stage-card[data-stage-topic]').forEach(card => {
        card.addEventListener('click', () => {
          const tid = card.dataset.stageTopic;
          if (tid) selectTopic(tid, { scroll: false });
          switchView('lessons');
        });
      });
    }

    const stageSum = document.getElementById('dashStageSummary');
    if (stageSum) {
      stageSum.textContent = completedStages === (curriculum.lessons || []).length && (curriculum.lessons || []).length
        ? 'All 8 stages complete'
        : `Stage ${firstIncompleteStage || 1} of ${(curriculum.lessons || []).length}`;
    }

    // Recent activity (Today vs Earlier)
    const today = todayIso();
    const activity = window.PyAppState.recentActivity || [];
    const todayItems = activity.filter(a => (a.date || (a.timestamp || '').slice(0, 10)) === today);
    const earlierItems = activity.filter(a => (a.date || (a.timestamp || '').slice(0, 10)) !== today);

    const todayCount = document.getElementById('dashTodayCount');
    if (todayCount) todayCount.textContent = `${todayItems.length} today`;

    const histEl = document.getElementById('dashHistoryList');
    if (histEl) {
      if (!activity.length) {
        histEl.innerHTML = `
          <div class="empty-state compact">
            <div class="empty-icon"><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i></div>
            <p>No activity yet. Complete a lesson, solve an exercise, or take a quiz to get started.</p>
          </div>
        `;
      } else {
        const ICONS = {
          lesson: 'fa-book-open',
          practice: 'fa-code',
          quiz: 'fa-circle-question',
          program: 'fa-floppy-disk',
          ai_review: 'fa-robot'
        };
        const renderGroup = (label, items, limit) => {
          if (!items.length) return '';
          return `
            <div>
              <div class="history-group-title">${escapeHtml(label)}</div>
              ${items.slice(0, limit).map(it => `
                <div class="history-item">
                  <span class="activity-icon ${escapeHtml(it.kind || '')}"><i class="fa-solid ${ICONS[it.kind] || 'fa-circle-dot'}" aria-hidden="true"></i></span>
                  <div class="history-body">
                    <div class="history-title">${escapeHtml(it.title)}</div>
                    ${it.detail ? `<div class="history-detail">${escapeHtml(it.detail)}</div>` : ''}
                  </div>
                  <span class="history-time">${escapeHtml(it.timestamp || '')}</span>
                </div>
              `).join('')}
            </div>
          `;
        };
        histEl.innerHTML =
          (todayItems.length ? renderGroup('Today', todayItems, 6) : '<div class="muted-xs">Nothing completed today yet.</div>') +
          renderGroup('Earlier', earlierItems, 6);
      }
    }

    renderTrackPanels();
  }

  // ---------- Learn: lessons & accordion TOC ----------
  function selectTopic(topicId, options = {}) {
    const topics = allTopicsFlat();
    const topic = topics.find(t => t.id === topicId);
    if (!topic) return;
    activeTopicId = topicId;
    openTocStages.add(topic.chapter.id);
    renderLessons();

    const layout = document.getElementById('lessonsLayout');
    const toggle = document.getElementById('lessonsTocToggle');
    if (options.closeToc !== false && layout && layout.classList.contains('toc-open')) {
      layout.classList.remove('toc-open');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    }
    if (options.scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderLessons() {
    const toc = document.getElementById('lessonsToc');
    const detail = document.getElementById('lessonDetail');
    const topics = allTopicsFlat();
    if (!toc || !detail || !topics.length) return;
    if (!activeTopicId || !topics.some(t => t.id === activeTopicId)) {
      activeTopicId = topics[0].id;
    }

    const current = topics.find(t => t.id === activeTopicId) || topics[0];
    const isDone = window.PyAppState.completedTopics.includes(current.id);
    if (!tocInitialized) {
      openTocStages.add(current.chapter.id);
      tocInitialized = true;
    }
    const doneCount = topics.filter(t => window.PyAppState.completedTopics.includes(t.id)).length;
    const donePill = document.getElementById('lessonsDonePill');
    if (donePill) donePill.textContent = `${doneCount}/${topics.length} done`;

    toc.innerHTML = (curriculum.lessons || []).map(ch => {
      const chTopics = ch.topics || [];
      const chDone = chTopics.filter(t => window.PyAppState.completedTopics.includes(t.id)).length;
      const isStageDone = chTopics.length > 0 && chDone === chTopics.length;
      const containsActive = chTopics.some(t => t.id === activeTopicId);
      const isOpen = openTocStages.has(ch.id);
      const stageCls = ['toc-stage', isOpen ? 'open' : '', isStageDone ? 'done' : (containsActive ? 'active' : '')].filter(Boolean).join(' ');
      return `
        <div class="${stageCls}" data-stage-id="${escapeHtml(ch.id)}">
          <button type="button" class="toc-stage-btn" data-toc-stage="${escapeHtml(ch.id)}" aria-expanded="${isOpen ? 'true' : 'false'}">
            <span class="toc-stage-num">${isStageDone ? '<i class="fa-solid fa-check" aria-hidden="true"></i>' : ch.number}</span>
            <span class="toc-stage-meta">
              <span class="toc-stage-name">${escapeHtml(ch.title)}</span>
              <span class="toc-stage-count">${chDone}/${chTopics.length} topics${isStageDone ? ' · complete' : ''}</span>
            </span>
            <i class="fa-solid fa-chevron-down toc-stage-caret" aria-hidden="true"></i>
          </button>
          <div class="toc-topics">
            ${chTopics.map(t => {
              const tDone = window.PyAppState.completedTopics.includes(t.id);
              const active = t.id === activeTopicId;
              return `
                <button type="button" class="toc-topic-btn ${active ? 'active' : ''}" data-topic-id="${escapeHtml(t.id)}" ${active ? 'aria-current="true"' : ''}>
                  <span>${escapeHtml(t.title)}</span>
                  ${tDone ? '<i class="fa-solid fa-check toc-check" aria-hidden="true"></i>' : ''}
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    toc.querySelectorAll('.toc-stage-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.tocStage;
        const stageEl = btn.closest('.toc-stage');
        if (!stageEl) return;
        const willOpen = !stageEl.classList.contains('open');
        stageEl.classList.toggle('open', willOpen);
        btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        if (willOpen) openTocStages.add(sid);
        else openTocStages.delete(sid);
      });
    });

    toc.querySelectorAll('[data-topic-id]').forEach(btn => {
      btn.addEventListener('click', () => selectTopic(btn.dataset.topicId, { scroll: true }));
    });

    const linkedQuestions = (current.practiceQuestionIds || [])
      .map(id => (curriculum.questions || []).find(q => q.id === id))
      .filter(Boolean);

    const flatIdx = topics.findIndex(t => t.id === current.id);
    const prevTopic = flatIdx > 0 ? topics[flatIdx - 1] : null;
    const nextTopic = flatIdx >= 0 && flatIdx < topics.length - 1 ? topics[flatIdx + 1] : null;

    const sections = [];
    if ((current.definitions || []).length) {
      sections.push({
        title: 'Key definitions',
        html: `
          <div class="def-grid">
            ${current.definitions.map(d => `
              <div class="def-card">
                <strong>${escapeHtml(d.term)}</strong>
                <span>${escapeHtml(d.meaning)}</span>
              </div>
            `).join('')}
          </div>
        `
      });
    }
    if (current.syntax) {
      sections.push({
        title: 'Syntax',
        html: `<pre class="code-block">${escapeHtml(current.syntax)}</pre>`
      });
    }
    if ((current.examples || []).length) {
      sections.push({
        title: 'Examples & expected output',
        html: (current.examples || []).map((ex, idx) => `
          <div class="example-card">
            <div class="example-head">
              <strong>${escapeHtml(ex.title)}</strong>
              <button type="button" class="btn btn-xs btn-success" data-try-ex="${idx}"><i class="fa-solid fa-play" aria-hidden="true"></i> Run</button>
            </div>
            <pre class="code-block">${escapeHtml(ex.code)}</pre>
            <div class="output-preview"><div class="preview-label"><i class="fa-solid fa-arrow-down" aria-hidden="true"></i> Expected output</div>${escapeHtml(ex.expectedOutput)}</div>
          </div>
        `).join('')
      });
    }
    if ((current.commonMistakes || []).length) {
      sections.push({
        title: 'Common mistakes to avoid',
        html: `
          <div class="mistakes-box">
            <ul class="mistake-list">
              ${current.commonMistakes.map(m => `<li>${escapeHtml(m)}</li>`).join('')}
            </ul>
          </div>
        `
      });
    }
    sections.push({
      title: 'Practice for this topic',
      html: linkedQuestions.length ? `
        <div class="lesson-q-grid">
          ${linkedQuestions.map(q => `
            <div class="lesson-q-card">
              <div class="q-card-top">
                <span class="pill pill-blue">${escapeHtml(q.id)}</span>
                ${difficultyPill(q.difficulty)}
              </div>
              <h4>${escapeHtml(q.title)}</h4>
              <p>${escapeHtml(q.prompt)}</p>
              <button type="button" class="btn btn-sm btn-primary" data-open-q="${escapeHtml(q.id)}">Open in Playground <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
            </div>
          `).join('')}
        </div>
      ` : '<p class="muted">Explore all exercises in Practice.</p>'
    });

    detail.innerHTML = `
      <div class="lesson-header">
        <div class="lesson-meta-row">
          <span class="pill pill-yellow">Stage ${current.chapter.number} · ${escapeHtml(current.textbookRef)}</span>
          ${isDone ? '<span class="pill pill-green"><i class="fa-solid fa-check" aria-hidden="true"></i> Completed</span>' : ''}
        </div>
        <h2 class="lesson-title">${escapeHtml(current.title)}</h2>
        <p class="lesson-lead">${escapeHtml(current.explanation)}</p>
        <div class="lesson-actions">
          <button type="button" class="btn btn-sm ${isDone ? 'btn-secondary' : 'btn-primary'}" id="btnToggleTopicDone">
            <i class="fa-solid ${isDone ? 'fa-rotate-left' : 'fa-check'}" aria-hidden="true"></i> ${isDone ? 'Completed · Undo' : 'Mark completed'}
          </button>
          <button type="button" class="btn btn-sm btn-secondary" id="btnAskAiLesson">
            <i class="fa-solid fa-robot" aria-hidden="true"></i> Ask AI Tutor
          </button>
        </div>
      </div>

      <div class="lesson-body">
        ${sections.map((sec, idx) => `
          <section class="lesson-section">
            <h3 class="lesson-section-title"><span class="section-step">${idx + 1}</span> ${sec.title}</h3>
            ${sec.html}
          </section>
        `).join('')}
      </div>

      ${(prevTopic || nextTopic) ? `
        <nav class="topic-nav" aria-label="Topic navigation">
          ${prevTopic ? `
            <button type="button" class="topic-nav-link prev" data-topic-nav="${escapeHtml(prevTopic.id)}">
              <span class="topic-nav-dir"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Previous topic</span>
              <span class="topic-nav-title">${escapeHtml(prevTopic.title)}</span>
            </button>
          ` : ''}
          ${nextTopic ? `
            <button type="button" class="topic-nav-link next" data-topic-nav="${escapeHtml(nextTopic.id)}">
              <span class="topic-nav-dir">Next topic <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span>
              <span class="topic-nav-title">${escapeHtml(nextTopic.title)}</span>
            </button>
          ` : ''}
        </nav>
      ` : ''}
    `;

    document.getElementById('btnToggleTopicDone').addEventListener('click', async () => {
      const res = await fetch('/api/state/topic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topicId: current.id, title: current.title, completed: !isDone })
      });
      const data = await res.json();
      if (data.ok) {
        applyState(data.state);
        window.PyToast.success(isDone ? 'Topic moved back to in progress' : 'Topic marked completed');
      } else {
        window.PyToast.error('Could not update this topic. Try again.');
      }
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

    detail.querySelectorAll('[data-topic-nav]').forEach(btn => {
      btn.addEventListener('click', () => selectTopic(btn.dataset.topicNav, { scroll: true }));
    });
  }

  // ---------- Practice: exercises ----------
  function populateTopicFilter() {
    const sel = document.getElementById('filterTopic');
    const savedSel = document.getElementById('filterSavedTopic');
    const topics = Array.from(new Set((curriculum.questions || []).map(q => q.topic)));
    if (sel) {
      sel.innerHTML = '<option value="ALL">All topics</option>' +
        topics.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
    }
    if (savedSel) {
      savedSel.innerHTML = '<option value="ALL">All topics</option>' +
        [...topics, 'General'].map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
    }
  }

  function renderPracticeBank() {
    const topicEl = document.getElementById('filterTopic');
    const diffEl = document.getElementById('filterDifficulty');
    const statusEl = document.getElementById('filterStatus');
    const grid = document.getElementById('questionsGrid');
    if (!topicEl || !diffEl || !statusEl || !grid) return;

    const topicVal = topicEl.value;
    const diffVal = diffEl.value;
    const statusVal = statusEl.value;
    const allQuestions = curriculum.questions || [];
    const countPill = document.getElementById('exerciseCountPill');
    if (countPill) countPill.textContent = String(allQuestions.length);

    const filtered = allQuestions.filter(q => {
      if (topicVal !== 'ALL' && q.topic !== topicVal) return false;
      if (diffVal !== 'ALL' && q.difficulty !== diffVal) return false;
      const done = window.PyAppState.completedExercises.includes(q.id);
      if (statusVal === 'DONE' && !done) return false;
      if (statusVal === 'TODO' && done) return false;
      return true;
    });

    const countEl = document.getElementById('practiceResultCount');
    if (countEl) {
      countEl.textContent = `Showing ${filtered.length} of ${allQuestions.length} exercises`;
    }

    if (!filtered.length) {
      grid.innerHTML = `
        <div class="empty-state empty-card">
          <div class="empty-icon"><i class="fa-solid fa-filter" aria-hidden="true"></i></div>
          <h3>No exercises match</h3>
          <p>Try changing or clearing one of the filters.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered.map(q => {
      const done = window.PyAppState.completedExercises.includes(q.id);
      return `
        <article class="q-card">
          <div class="q-card-top">
            <div class="concept-chips">
              <span class="pill pill-blue">${escapeHtml(q.id)}</span>
              ${difficultyPill(q.difficulty)}
            </div>
            ${done ? '<span class="pill pill-green"><i class="fa-solid fa-check" aria-hidden="true"></i> Done</span>' : ''}
          </div>
          <h3>${escapeHtml(q.title)}</h3>
          <p class="q-card-prompt">${escapeHtml(q.prompt)}</p>
          ${(q.concepts || []).length ? `<div class="concept-chips">${q.concepts.map(c => `<span class="pill">${escapeHtml(c)}</span>`).join('')}</div>` : ''}
          <div class="q-card-actions">
            <button type="button" class="btn btn-sm btn-primary" data-solve-q="${escapeHtml(q.id)}">Open in Playground <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
          </div>
        </article>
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

  // ---------- Practice: quizzes ----------
  function renderQuizzes() {
    const listEl = document.getElementById('quizList');
    const runnerEl = document.getElementById('quizRunner');
    const quizzes = curriculum.quizzes || [];
    const countPill = document.getElementById('quizCountPill');
    if (countPill) countPill.textContent = String(quizzes.length);
    if (!listEl || !runnerEl || !quizzes.length) return;
    if (!activeQuizId || !quizzes.some(q => q.id === activeQuizId)) {
      activeQuizId = quizzes[0].id;
    }

    listEl.innerHTML = quizzes.map(qz => {
      const record = (window.PyAppState.quizScores || {})[qz.id];
      const active = qz.id === activeQuizId;
      return `
        <button type="button" class="quiz-item-card ${active ? 'active' : ''}" data-quiz-id="${escapeHtml(qz.id)}" aria-pressed="${active ? 'true' : 'false'}">
          <span class="quiz-item-title">${escapeHtml(qz.title)}</span>
          <span class="quiz-item-desc">${escapeHtml(qz.description)}</span>
          <span class="concept-chips">
            ${record
              ? `<span class="pill pill-green">Best ${record.bestPercent}%</span><span class="pill">Last ${record.lastScore}/${record.total}</span>`
              : `<span class="pill">${qz.questions.length} questions</span><span class="pill pill-yellow">Not taken</span>`}
          </span>
        </button>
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
    const total = qz.questions.length;

    let correctCount = 0;
    if (isSub) {
      qz.questions.forEach(item => {
        if (selMap[item.id] === item.answerIndex) correctCount += 1;
      });
    }
    const pct = total ? Math.round((correctCount / total) * 100) : 0;
    const resultCls = pct >= 80 ? 'good' : pct >= 50 ? 'mid' : 'low';
    const resultIcon = pct >= 80 ? 'fa-trophy' : pct >= 50 ? 'fa-lightbulb' : 'fa-book-open-reader';
    const answeredCount = qz.questions.filter(item => selMap[item.id] !== undefined).length;

    runnerEl.innerHTML = `
      <div class="quiz-runner-head">
        <div>
          <h2>${escapeHtml(qz.title)}</h2>
          <p>${escapeHtml(qz.description)}</p>
        </div>
        ${isSub ? `<span class="quiz-result ${resultCls}"><i class="fa-solid ${resultIcon}" aria-hidden="true"></i> ${correctCount}/${total} · ${pct}%</span>` : ''}
      </div>

      ${qz.questions.map((item, idx) => {
        const picked = selMap[item.id];
        return `
          <div class="mcq-card">
            <div class="mcq-question">${idx + 1}. ${escapeHtml(item.prompt)}</div>
            <div class="mcq-options">
              ${item.options.map((opt, oIdx) => {
                let cls = 'mcq-opt-btn';
                let mark = '';
                if (!isSub && picked === oIdx) cls += ' selected';
                if (isSub) {
                  if (oIdx === item.answerIndex) {
                    cls += ' correct';
                    mark = '<span class="mcq-opt-mark"><i class="fa-solid fa-check" aria-hidden="true"></i></span>';
                  } else if (picked === oIdx && picked !== item.answerIndex) {
                    cls += ' wrong';
                    mark = '<span class="mcq-opt-mark"><i class="fa-solid fa-xmark" aria-hidden="true"></i></span>';
                  }
                }
                return `
                  <button type="button" class="${cls}" data-qid="${escapeHtml(item.id)}" data-oidx="${oIdx}">
                    <span class="mcq-letter">${String.fromCharCode(97 + oIdx)}</span>
                    <span class="mcq-opt-label">${escapeHtml(opt)}</span>
                    ${mark}
                  </button>
                `;
              }).join('')}
            </div>
            ${isSub ? `<div class="mcq-explanation"><strong>Explanation:</strong> ${escapeHtml(item.explanation)}</div>` : ''}
          </div>
        `;
      }).join('')}

      <div class="quiz-footer">
        <span class="quiz-footer-note">${isSub ? 'Check the explanations, then retake when ready.' : `${answeredCount} of ${total} answered`}</span>
        <div class="quiz-footer-actions">
          ${isSub
            ? '<button type="button" class="btn btn-secondary" id="btnRetakeQuiz"><i class="fa-solid fa-rotate-right" aria-hidden="true"></i> Retake quiz</button>'
            : '<button type="button" class="btn btn-primary" id="btnSubmitQuiz"><i class="fa-solid fa-check" aria-hidden="true"></i> Submit quiz</button>'}
        </div>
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
        if (Object.keys(picked).length < total) {
          if (!confirm(`You answered ${Object.keys(picked).length} of ${total} questions. Submit anyway?`)) {
            return;
          }
        }
        let score = 0;
        qz.questions.forEach(item => {
          if (picked[item.id] === item.answerIndex) score += 1;
        });
        quizSubmitted[qz.id] = true;
        try {
          const res = await fetch('/api/state/quiz', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              quizId: qz.id,
              title: qz.title,
              score,
              total
            })
          });
          const data = await res.json();
          if (data.ok) {
            applyState(data.state);
            window.PyToast.success(`Quiz saved — ${score}/${total} (${Math.round((score / total) * 100)}%)`);
          } else {
            quizSubmitted[qz.id] = false;
            renderQuizzes();
            window.PyToast.error(data.error || 'Could not save this quiz.');
          }
        } catch (err) {
          quizSubmitted[qz.id] = false;
          renderQuizzes();
          window.PyToast.error('Could not save this quiz. Check your connection.');
        }
      });
    } else {
      document.getElementById('btnRetakeQuiz').addEventListener('click', () => {
        quizSubmitted[qz.id] = false;
        quizSelections[qz.id] = {};
        renderQuizzes();
      });
    }
  }

  // ---------- Saved programs ----------
  function renderSavedPrograms() {
    const filterEl = document.getElementById('filterSavedTopic');
    const grid = document.getElementById('savedProgramsGrid');
    if (!filterEl || !grid) return;
    const filterVal = filterEl.value;
    const progs = (window.PyAppState.savedPrograms || []).filter(p => filterVal === 'ALL' || p.topic === filterVal);

    if (!progs.length) {
      const filtered = filterVal !== 'ALL';
      grid.innerHTML = `
        <div class="empty-state empty-card">
          <div class="empty-icon"><i class="fa-solid fa-bookmark" aria-hidden="true"></i></div>
          <h3>${filtered ? `No programs in ${escapeHtml(filterVal)}` : 'No saved programs yet'}</h3>
          <p>${filtered ? 'Choose another topic or open the playground to save a new program.' : 'Write code in the playground and press Save to keep your work here.'}</p>
          <button type="button" class="btn btn-sm btn-primary" data-empty-open-pg><i class="fa-solid fa-code" aria-hidden="true"></i> Open playground</button>
        </div>
      `;
      const openPg = grid.querySelector('[data-empty-open-pg]');
      if (openPg) openPg.addEventListener('click', () => switchView('playground'));
      return;
    }

    grid.innerHTML = progs.map(p => `
      <article class="prog-card">
        <div class="q-card-top">
          <span class="pill pill-blue">${escapeHtml(p.topic || 'General')}</span>
          <span class="muted-xs">${escapeHtml(p.updatedAt || '')}</span>
        </div>
        <h3>${escapeHtml(p.name)}</h3>
        <pre class="prog-preview">${escapeHtml((p.code || '').slice(0, 240))}</pre>
        <div class="prog-card-actions">
          <button type="button" class="btn btn-sm btn-primary" data-reopen-prog="${escapeHtml(p.id)}"><i class="fa-solid fa-pen-to-square" aria-hidden="true"></i> Open</button>
          <button type="button" class="btn btn-sm btn-ghost-danger" data-del-prog="${escapeHtml(p.id)}"><i class="fa-solid fa-trash" aria-hidden="true"></i> Delete</button>
        </div>
      </article>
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
        try {
          const res = await fetch(`/api/programs/${encodeURIComponent(btn.dataset.delProg)}`, { method: 'DELETE' });
          const data = await res.json();
          if (data.ok) {
            applyState(data.state);
            window.PyToast.success('Program deleted');
          } else {
            window.PyToast.error(data.error || 'Could not delete this program.');
          }
        } catch (err) {
          window.PyToast.error('Could not delete this program. Check your connection.');
        }
      });
    });
  }

  // ---------- State & track ----------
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
          renderTrackPanels();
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

  // ---------- Theme (light / dark) ----------
  const THEME_KEY = 'pyclass10_theme';

  function getStoredTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved === 'dark' || saved === 'light' ? saved : null;
    } catch (e) {
      return null;
    }
  }

  function applyTheme(theme, persist) {
    const next = theme === 'dark' ? 'dark' : 'light';
    const root = document.documentElement;
    if (next === 'dark') {
      root.dataset.theme = 'dark';
    } else {
      root.dataset.theme = 'light';
    }

    if (persist) {
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    }

    const isDark = next === 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      btn.setAttribute('aria-label', 'Dark mode');
      btn.title = isDark ? 'Switch to light mode' : 'Switch to dark mode';
    });

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDark ? '#0a1222' : '#1d4ed8');

    document.dispatchEvent(new CustomEvent('pyclass:themechange', { detail: { theme: next } }));
    return next;
  }

  function initTheme() {
    const initial = getStoredTheme() || (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
    applyTheme(initial, false);
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
        applyTheme(current === 'dark' ? 'light' : 'dark', true);
      });
    });
  }

  window.PyApp = {
    refreshTrack,
    getTrack: () => currentTrack,
    getCurriculum: () => curriculum,
    getStudyContext,
    openRecommendedQuestion,
    switchView,
    openPracticeTab: setPracticeTab,
    getPracticeTab: () => practiceTab,
    getTheme: () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'),
    setTheme: (theme) => applyTheme(theme, true)
  };

  // ---------- Bootstrap ----------
  async function bootstrap() {
    initTheme();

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
      onSwitchTaskRequest: () => {
        setPracticeTab('exercises');
        switchView('practice');
      }
    });
    if (typeof window.PyPlayground.setCurriculum === 'function') {
      window.PyPlayground.setCurriculum(curriculum);
    }

    if (window.PyAssistant && typeof window.PyAssistant.refreshStatus === 'function') {
      await window.PyAssistant.refreshStatus();
    }
    await refreshTrack();

    // Preload the recommended question into the playground without leaving Home.
    if (currentTrack && currentTrack.recommendedQuestion) {
      const rec = currentTrack.recommendedQuestion;
      const fromCurriculum = (curriculum.questions || []).find(q => q.id === rec.id);
      window.PyPlayground.loadQuestion(fromCurriculum || rec, { recommended: true, initial: true, keepLesson: true });
    }

    // Primary navigation (desktop sidebar + mobile bottom bar)
    document.querySelectorAll('.nav-btn[data-view], .bottom-nav-btn[data-view]').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.querySelectorAll('[data-jump]').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.jump));
    });

    // Practice tabs
    document.querySelectorAll('.seg-tab[data-practice-tab]').forEach(btn => {
      btn.addEventListener('click', () => setPracticeTab(btn.dataset.practiceTab));
    });

    // Lessons: mobile course contents toggle
    const tocToggle = document.getElementById('lessonsTocToggle');
    const lessonsLayout = document.getElementById('lessonsLayout');
    if (tocToggle && lessonsLayout) {
      tocToggle.addEventListener('click', () => {
        const open = lessonsLayout.classList.toggle('toc-open');
        tocToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) {
          const panel = document.getElementById('lessonsTocPanel');
          if (panel && window.matchMedia('(max-width: 960px)').matches) {
            window.setTimeout(() => panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30);
          }
        }
      });
    }

    document.getElementById('dashContinueLessonBtn').addEventListener('click', () => {
      const topics = allTopicsFlat();
      const next = topics.find(t => !window.PyAppState.completedTopics.includes(t.id)) || topics[0];
      if (next) selectTopic(next.id, { scroll: false });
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
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', renderPracticeBank);
    });
    const savedFilter = document.getElementById('filterSavedTopic');
    if (savedFilter) savedFilter.addEventListener('change', renderSavedPrograms);

    // Modals: backdrop click and Escape
    document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
      backdrop.addEventListener('click', e => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach(m => m.classList.add('hidden'));
    });

    applyState(window.PyAppState);
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
