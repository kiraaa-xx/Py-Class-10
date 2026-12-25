/* Code Playground: CodeMirror Editor, Question Panel, Output Panel, AI Response, F5 Run & Lesson Sequencing */

window.PyPlayground = (function () {
  const DEFAULT_CODE = '# Write your Class 10 Python code here\nprint("Hello, Class 10 Python!")\n';

  let editor = null;
  let activeRunId = null;
  let pollTimer = null;
  let replayMode = false;
  let replayCode = '';
  let replayInputs = [];
  let serverStdoutLen = 0;
  let serverStderrLen = 0;
  let serverVisualCount = 0;

  let curriculum = { lessons: [], questions: [] };
  let selectedLessonId = 'track'; // 'track' = My Track, or a lesson topic id

  let currentContext = {
    mode: 'free', // 'free' | 'question' | 'example' | 'saved'
    question: null,
    savedProgram: null,
    starterCode: DEFAULT_CODE,
    topic: 'General',
    recommended: false,
    lessonId: null
  };

  let lastStdout = '';
  let lastStderr = '';
  let visualItems = [];
  let selectedSandboxFile = null;
  let currentTrack = null;

  let onAfterStateChange = () => {};
  let onSwitchTaskRequest = () => {};

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function difficultyPill(diff) {
    if (!diff) return '';
    const d = String(diff).toLowerCase();
    const cls = d === 'basic' ? 'pill-green' : d === 'intermediate' ? 'pill-yellow' : d === 'challenging' ? 'pill-red' : '';
    return `<span class="pill ${cls}">${escapeHtml(diff)}</span>`;
  }

  function isMobileLayout() {
    return window.matchMedia('(max-width: 1100px)').matches;
  }

  function setMobilePane(pane) {
    const name = ['task', 'code', 'output'].includes(pane) ? pane : 'code';
    const grid = document.getElementById('playgroundGrid');
    if (grid) grid.dataset.mobilePane = name;
    document.querySelectorAll('.pg-mobile-tab[data-mobile-pane]').forEach(btn => {
      const active = btn.dataset.mobilePane === name;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function refreshEditor() {
    if (editor && typeof editor.requestMeasure === 'function') {
      editor.requestMeasure();
    }
  }

  function completedExerciseSet(extraId) {
    const list = (window.PyAppState && window.PyAppState.completedExercises) || [];
    const set = new Set(list);
    if (extraId) set.add(extraId);
    return set;
  }

  // ---------- Lesson helpers ----------
  function getQuestionById(id) {
    return (curriculum.questions || []).find(q => q.id === id) || null;
  }

  function getLessonList() {
    const list = [];
    (curriculum.lessons || []).forEach(stage => {
      (stage.topics || []).forEach(topic => {
        const questions = (topic.practiceQuestionIds || [])
          .map(getQuestionById)
          .filter(Boolean);
        list.push({
          id: topic.id,
          title: topic.title,
          textbookRef: topic.textbookRef || '',
          stage: { id: stage.id, number: stage.number, title: stage.title },
          questions
        });
      });
    });
    return list;
  }

  function getLessonById(id) {
    return getLessonList().find(l => l.id === id) || null;
  }

  function findLessonForQuestion(qid) {
    return getLessonList().find(l => l.questions.some(q => q.id === qid)) || null;
  }

  function getNextLesson(afterId) {
    const usable = getLessonList().filter(l => l.questions.length > 0);
    const idx = usable.findIndex(l => l.id === afterId);
    if (idx === -1) return usable[0] || null;
    return usable[idx + 1] || null;
  }

  function renderLessonSelect() {
    const sel = document.getElementById('pgLessonSelect');
    if (!sel) return;
    const lessons = getLessonList();
    let html = '<option value="track">My Track (Recommended)</option>';
    (curriculum.lessons || []).forEach(stage => {
      const stageLessons = lessons.filter(l => l.stage.id === stage.id);
      if (!stageLessons.length) return;
      html += `<optgroup label="${escapeHtml(`Stage ${stage.number} · ${stage.title}`)}">`;
      stageLessons.forEach(l => {
        const count = l.questions.length;
        html += `<option value="${escapeHtml(l.id)}" ${count === 0 ? 'disabled' : ''}>${escapeHtml(l.title)} (${count})</option>`;
      });
      html += '</optgroup>';
    });
    sel.innerHTML = html;
    sel.value = selectedLessonId;
    if (sel.value !== selectedLessonId) {
      selectedLessonId = 'track';
      sel.value = 'track';
    }
  }

  function setCurriculum(curr) {
    curriculum = {
      lessons: (curr && Array.isArray(curr.lessons)) ? curr.lessons : [],
      questions: (curr && Array.isArray(curr.questions)) ? curr.questions : []
    };
    renderLessonSelect();
    if (currentContext.mode === 'question') renderTaskPanel();
  }

  function handleLessonChange(e) {
    selectedLessonId = e.target.value || 'track';
    if (selectedLessonId === 'track') {
      openRecommendedQuestion();
      return;
    }
    const lesson = getLessonById(selectedLessonId);
    if (!lesson || !lesson.questions.length) {
      window.PyAssistant.announce('No practice questions for this lesson yet.');
      renderTaskPanel();
      return;
    }
    const done = completedExerciseSet();
    const next = lesson.questions.find(q => !done.has(q.id)) || lesson.questions[0];
    loadQuestion(next, { fromLesson: true });
    window.PyAssistant.announce(`${lesson.title}: ${next.id} — ${next.title}`);
  }

  // ---------- Init ----------
  function init(callbacks = {}) {
    onAfterStateChange = callbacks.onAfterStateChange || (() => {});
    onSwitchTaskRequest = callbacks.onSwitchTaskRequest || (() => {});

    const host = document.getElementById('editorHost');
    if (host && window.CM6 && window.CM6.createPythonEditor) {
      editor = window.CM6.createPythonEditor(host, currentContext.starterCode, () => {
        const ind = document.getElementById('pgSavedIndicator');
        if (ind) ind.textContent = currentContext.savedProgram ? 'Unsaved edits' : 'Modified';
      });
    }

    document.getElementById('btnRunCode').addEventListener('click', runCode);
    document.getElementById('btnStopCode').addEventListener('click', stopCode);
    document.getElementById('btnClearOutput').addEventListener('click', clearOutput);
    document.getElementById('btnResetStarter').addEventListener('click', () => {
      if (editor) editor.setValue(currentContext.starterCode || '');
      const ind = document.getElementById('pgSavedIndicator');
      if (ind) ind.textContent = currentContext.mode === 'question' ? (currentContext.question.topic || 'Question') : 'Scratchpad';
      if (window.PyToast) window.PyToast.info('Starter code restored');
    });
    const aiReviewBtn = document.getElementById('btnAiReviewNow');
    if (aiReviewBtn) aiReviewBtn.addEventListener('click', triggerAiReview);
    document.getElementById('btnChooseQuestion').addEventListener('click', () => onSwitchTaskRequest());

    // Mobile / tablet pane tabs (Task | Code | Output)
    document.querySelectorAll('.pg-mobile-tab[data-mobile-pane]').forEach(btn => {
      btn.addEventListener('click', () => {
        setMobilePane(btn.dataset.mobilePane);
        refreshEditor();
      });
    });
    document.getElementById('btnSaveProgram').addEventListener('click', openSaveModal);
    document.getElementById('btnResetSandbox').addEventListener('click', resetSandboxFiles);
    document.getElementById('btnNewSandboxFile').addEventListener('click', () => openFileModal('', ''));

    const lessonSel = document.getElementById('pgLessonSelect');
    if (lessonSel) lessonSel.addEventListener('change', handleLessonChange);

    // Save program modal
    document.getElementById('closeSaveModal').addEventListener('click', closeSaveModal);
    document.getElementById('cancelSaveModal').addEventListener('click', closeSaveModal);
    document.getElementById('saveProgramForm').addEventListener('submit', handleSaveProgramSubmit);

    // Sandbox file modal
    document.getElementById('closeFileModal').addEventListener('click', closeFileModal);
    document.getElementById('cancelFileModal').addEventListener('click', closeFileModal);
    document.getElementById('sandboxFileForm').addEventListener('submit', handleSandboxFileSubmit);

    // Console input()
    document.getElementById('consoleInputForm').addEventListener('submit', handleConsoleInputSubmit);

    // Output tabs
    document.querySelectorAll('.tab-btn[data-pgtab]').forEach(btn => {
      btn.addEventListener('click', () => switchBottomTab(btn.dataset.pgtab));
    });

    // F5 runs the code automatically while the Playground is open
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'F5') return;
      const pgView = document.getElementById('view-playground');
      if (!pgView || !pgView.classList.contains('active')) return;
      e.preventDefault();
      e.stopPropagation();
      runCode();
    }, true);

    renderLessonSelect();
    renderTaskPanel();
    refreshSandboxFiles();
  }

  function switchBottomTab(tabName) {
    document.querySelectorAll('.tab-btn[data-pgtab]').forEach(b => {
      b.classList.toggle('active', b.dataset.pgtab === tabName);
    });
    document.querySelectorAll('.tab-pane').forEach(p => {
      p.classList.toggle('active', p.id === `pgtab-${tabName}`);
    });
  }

  function getCode() {
    return editor ? editor.getValue() : '';
  }

  function setCode(code) {
    if (editor) editor.setValue(code || '');
  }

  // ---------- Loading contexts ----------
  function loadFree(code) {
    selectedLessonId = 'track';
    renderLessonSelect();
    currentContext = {
      mode: 'free',
      question: null,
      savedProgram: null,
      starterCode: code || DEFAULT_CODE,
      topic: 'General',
      recommended: false,
      lessonId: null
    };
    setCode(currentContext.starterCode);
    renderTaskPanel();
    clearOutput();
    if (isMobileLayout()) setMobilePane('code');
    refreshEditor();
    window.PyAssistant.setState('idle');
    if (window.PyAssistant.setPlaceholder) window.PyAssistant.setPlaceholder('Ask a short Python question...');
    window.PyAssistant.renderNeutralPrompt('Write code and press F5 to run.');
  }

  function loadQuestion(q, options = {}) {
    if (!q) return;
    const opts = options || {};
    const rec = currentTrack && currentTrack.recommendedQuestion;

    if (opts.fromLesson && selectedLessonId !== 'track') {
      // Keep the selected lesson.
    } else if (opts.keepLesson) {
      // Keep the current selector value.
    } else {
      const lesson = findLessonForQuestion(q.id);
      selectedLessonId = lesson ? lesson.id : 'track';
    }
    renderLessonSelect();

    const activeLesson = selectedLessonId !== 'track' ? getLessonById(selectedLessonId) : null;
    const inLesson = Boolean(activeLesson && activeLesson.questions.some(x => x.id === q.id));
    if (!inLesson) selectedLessonId = 'track';
    renderLessonSelect();

    currentContext = {
      mode: 'question',
      question: q,
      savedProgram: null,
      starterCode: q.starterCode || `# ${q.id}: ${q.title}\n`,
      topic: q.topic || 'General',
      recommended: Boolean(selectedLessonId === 'track' && rec && rec.id === q.id),
      lessonId: selectedLessonId !== 'track' ? selectedLessonId : null,
      autoAdvancedFrom: opts.autoAdvancedFrom || null
    };
    setCode(currentContext.starterCode);
    renderTaskPanel();
    clearOutput();
    if (isMobileLayout() && !opts.initial) setMobilePane('task');
    refreshEditor();
    window.PyAssistant.setState('idle');
    if (window.PyAssistant.setPlaceholder) {
      window.PyAssistant.setPlaceholder(`Ask about ${q.id} or any Python question...`);
    }
    if (!opts.autoAdvancedFrom) {
      if (opts.initial) window.PyAssistant.renderNeutralPrompt(`Loaded ${q.id} — ${q.title}. Press F5 to run.`);
      else if (selectedLessonId !== 'track') window.PyAssistant.renderNeutralPrompt('Lesson selected. Press F5 to run, or ask for a hint.');
      else window.PyAssistant.renderNeutralPrompt(`Ready for ${q.id}. Press F5 to run.`);
    }
  }

  function loadExample(ex, topicTitle, chapterTopic) {
    selectedLessonId = 'track';
    renderLessonSelect();
    currentContext = {
      mode: 'example',
      question: {
        id: 'EXAMPLE',
        title: ex.title,
        prompt: `Textbook example from ${topicTitle}.\nExpected output:\n${ex.expectedOutput}`,
        concepts: ['Textbook Example'],
        difficulty: 'Example',
        topic: chapterTopic || 'General'
      },
      savedProgram: null,
      starterCode: ex.code,
      topic: chapterTopic || 'General',
      recommended: false,
      lessonId: null
    };
    setCode(currentContext.starterCode);
    renderTaskPanel();
    clearOutput();
    if (isMobileLayout()) setMobilePane('task');
    refreshEditor();
    window.PyAssistant.setState('idle');
    if (window.PyAssistant.setPlaceholder) window.PyAssistant.setPlaceholder('Ask about this example...');
    window.PyAssistant.renderNeutralPrompt('Press F5 to run this example.');
  }

  function loadSavedProgram(prog) {
    selectedLessonId = 'track';
    renderLessonSelect();
    currentContext = {
      mode: 'saved',
      question: null,
      savedProgram: prog,
      starterCode: prog.code || '',
      topic: prog.topic || 'General',
      recommended: false,
      lessonId: null
    };
    setCode(prog.code || '');
    renderTaskPanel();
    clearOutput();
    if (isMobileLayout()) setMobilePane('code');
    refreshEditor();
    window.PyAssistant.setState('idle');
    if (window.PyAssistant.setPlaceholder) window.PyAssistant.setPlaceholder('Ask about your saved program...');
    window.PyAssistant.renderNeutralPrompt(`Loaded "${prog.name}". Edit and press F5 to run.`);
  }

  function setTrack(track) {
    currentTrack = track || null;
    if (currentContext.mode === 'question' && currentContext.question) {
      const rec = currentTrack && currentTrack.recommendedQuestion;
      currentContext.recommended = Boolean(selectedLessonId === 'track' && rec && rec.id === currentContext.question.id);
    }
    renderTaskPanel();
  }

  function openRecommendedQuestion() {
    const rec = currentTrack && currentTrack.recommendedQuestion;
    if (!rec) {
      window.PyAssistant.announce('All practice questions are complete!');
      renderTaskPanel();
      return;
    }
    const q = getQuestionById(rec.id) || rec;
    loadQuestion(q, { recommended: true, keepLesson: true });
  }

  // ---------- Task panel (left side: about question) ----------
  function trackRecommendationHtml() {
    if (!currentTrack) return '';
    const rec = currentTrack.recommendedQuestion;
    if (!rec) {
      return `
        <div class="recommend-banner done">
          <div class="recommend-label"><i class="fa-solid fa-circle-check"></i> Track complete</div>
          <div class="muted-xs">All practice questions are done.</div>
        </div>
      `;
    }
    const bits = [];
    if (currentTrack.currentStage) bits.push(`Stage ${currentTrack.currentStage.number}`);
    if (currentTrack.currentTopic) bits.push(currentTrack.currentTopic.title);
    return `
      <div class="recommend-banner">
        <div class="recommend-label"><i class="fa-solid fa-star"></i> Recommended next</div>
        <div class="recommend-title">${escapeHtml(rec.id)} — ${escapeHtml(rec.title)}</div>
        <div class="muted-xs">${escapeHtml(bits.join(' · '))}</div>
        <button type="button" class="btn btn-xs btn-primary" id="btnOpenRecommended"><i class="fa-solid fa-arrow-right"></i> Open</button>
      </div>
    `;
  }

  function bindOpenRecommended() {
    const openRecBtn = document.getElementById('btnOpenRecommended');
    if (openRecBtn) openRecBtn.addEventListener('click', openRecommendedQuestion);
  }

  function lessonBannerHtml(lesson) {
    const done = completedExerciseSet();
    const total = lesson.questions.length;
    const doneCount = lesson.questions.filter(q => done.has(q.id)).length;
    const pct = total ? Math.round((doneCount / total) * 100) : 0;
    const allDone = total > 0 && doneCount === total;
    return `
      <div class="lesson-banner">
        <div class="banner-label"><i class="fa-solid fa-book-open"></i> Lesson</div>
        <div class="banner-title">${escapeHtml(lesson.title)}</div>
        <div class="banner-progress">
          <div class="banner-progress-row">
            <span>${doneCount}/${total} questions done</span>
            <span>${pct}%</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>
        ${allDone ? '<div class="lesson-done"><i class="fa-solid fa-circle-check"></i> Lesson complete!</div>' : ''}
      </div>
    `;
  }

  function renderQuestionPanel(q) {
    const body = document.getElementById('pgTaskBody');
    const done = completedExerciseSet();
    const isDone = done.has(q.id);
    const rec = currentTrack && currentTrack.recommendedQuestion;

    if (selectedLessonId !== 'track') {
      const lesson = getLessonById(selectedLessonId);
      if (lesson && lesson.questions.length) {
        const idx = lesson.questions.findIndex(x => x.id === q.id);
        const prevQ = idx > 0 ? lesson.questions[idx - 1] : null;
        const nextQ = idx >= 0 && idx < lesson.questions.length - 1 ? lesson.questions[idx + 1] : null;
        const allDone = lesson.questions.every(x => done.has(x.id));
        const nextLesson = allDone ? getNextLesson(lesson.id) : null;

        body.innerHTML = `
          ${lessonBannerHtml(lesson)}
          <div class="task-top concept-chips">
            <span class="pill pill-blue"><i class="fa-solid fa-hashtag"></i> ${escapeHtml(q.id)}</span>
            ${difficultyPill(q.difficulty || 'Practice')}
            <span class="pill">${escapeHtml(q.topic || 'General')}</span>
          </div>
          <h3 class="task-title">${escapeHtml(q.title)}</h3>
          <p class="task-prompt">${escapeHtml(q.prompt)}</p>
          ${q.expectedOutcome ? `<div class="output-preview"><strong>Expected Output:</strong>\n${escapeHtml(q.expectedOutcome)}</div>` : ''}
          ${(q.concepts || []).length ? `<div class="concept-chips task-concepts">${(q.concepts || []).map(c => `<span class="pill">${escapeHtml(c)}</span>`).join('')}</div>` : ''}
          <p class="muted-xs task-source">${escapeHtml(q.source || 'Class 10 Textbook')}</p>
          <div class="task-actions">
            <button class="btn btn-sm ${isDone ? 'btn-secondary' : 'btn-success'} w-full" id="btnMarkQuestionSolved">
              <i class="fa-solid ${isDone ? 'fa-rotate-left' : 'fa-check'}"></i> ${isDone ? 'Completed (Undo)' : 'Mark Completed'}
            </button>
            <div class="task-nav">
              <button class="btn btn-sm btn-secondary" id="btnPrevQuestion" ${prevQ ? '' : 'disabled'}><i class="fa-solid fa-arrow-left"></i> Prev</button>
              <span class="muted-xs">${idx + 1} / ${lesson.questions.length}</span>
              <button class="btn btn-sm btn-secondary" id="btnNextQuestion" ${nextQ ? '' : 'disabled'}>Next <i class="fa-solid fa-arrow-right"></i></button>
            </div>
            ${allDone && nextLesson ? `<button class="btn btn-sm btn-primary w-full" id="btnNextLesson">Next Lesson: ${escapeHtml(nextLesson.title)} <i class="fa-solid fa-arrow-right"></i></button>` : ''}
          </div>
        `;

        document.getElementById('btnMarkQuestionSolved').addEventListener('click', () => handleMarkComplete(q, isDone, false));
        document.getElementById('btnPrevQuestion').addEventListener('click', () => {
          if (prevQ) loadQuestion(prevQ, { fromLesson: true });
        });
        document.getElementById('btnNextQuestion').addEventListener('click', () => {
          if (nextQ) loadQuestion(nextQ, { fromLesson: true });
        });
        const nextLessonBtn = document.getElementById('btnNextLesson');
        if (nextLessonBtn) {
          nextLessonBtn.addEventListener('click', () => {
            selectedLessonId = nextLesson.id;
            renderLessonSelect();
            const first = nextLesson.questions.find(x => !done.has(x.id)) || nextLesson.questions[0];
            loadQuestion(first, { fromLesson: true });
            window.PyAssistant.announce(`Next lesson: ${nextLesson.title}`);
          });
        }
        return;
      }
    }

    // Track mode (or question without lesson)
    let banner = '';
    if (rec && rec.id === q.id) {
      const bits = [];
      if (currentTrack.currentStage) bits.push(`Stage ${currentTrack.currentStage.number}`);
      if (currentTrack.currentTopic) bits.push(currentTrack.currentTopic.title);
      const nextRec = currentTrack.nextQuestion;
      banner = `
        <div class="recommend-banner">
          <div class="recommend-label"><i class="fa-solid fa-star"></i> Recommended for your track</div>
          <div class="muted-xs">${escapeHtml(bits.join(' · '))}</div>
          ${nextRec ? `<div class="muted-xs" style="margin-top:3px;">Next: <strong>${escapeHtml(nextRec.id)} — ${escapeHtml(nextRec.title)}</strong></div>` : ''}
        </div>
      `;
    } else if (rec) {
      banner = trackRecommendationHtml();
    } else {
      banner = `
        <div class="recommend-banner done">
          <div class="recommend-label"><i class="fa-solid fa-circle-check"></i> Track complete</div>
          <div class="muted-xs">All practice questions are done.</div>
        </div>
      `;
    }

    body.innerHTML = `
      ${banner}
      <div class="task-top concept-chips">
        <span class="pill pill-blue"><i class="fa-solid fa-hashtag"></i> ${escapeHtml(q.id)}</span>
        ${difficultyPill(q.difficulty || 'Practice')}
        <span class="pill">${escapeHtml(q.topic || 'General')}</span>
      </div>
      <h3 class="task-title">${escapeHtml(q.title)}</h3>
      <p class="task-prompt">${escapeHtml(q.prompt)}</p>
      ${q.expectedOutcome ? `<div class="output-preview"><strong>Expected Output:</strong>\n${escapeHtml(q.expectedOutcome)}</div>` : ''}
      ${(q.concepts || []).length ? `<div class="concept-chips task-concepts">${(q.concepts || []).map(c => `<span class="pill">${escapeHtml(c)}</span>`).join('')}</div>` : ''}
      <p class="muted-xs task-source">${escapeHtml(q.source || 'Class 10 Textbook')}</p>
      <div class="task-actions">
        <button class="btn btn-sm ${isDone ? 'btn-secondary' : 'btn-success'} w-full" id="btnMarkQuestionSolved">
          <i class="fa-solid ${isDone ? 'fa-rotate-left' : 'fa-check'}"></i> ${isDone ? 'Completed (Undo)' : 'Mark Completed'}
        </button>
      </div>
    `;
    bindOpenRecommended();
    document.getElementById('btnMarkQuestionSolved').addEventListener('click', () => handleMarkComplete(q, isDone, Boolean(rec && rec.id === q.id)));
  }

  async function handleMarkComplete(q, wasDone, wasRecommendedTrack) {
    const res = await fetch('/api/state/exercise', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        exerciseId: q.id,
        title: `${q.id}: ${q.title}`,
        completed: !wasDone
      })
    });
    const data = await res.json();
    if (!data.ok) return;
    onAfterStateChange(data.state);
    if (window.PyToast) {
      window.PyToast.success(wasDone ? 'Exercise moved back to practice' : 'Exercise marked completed');
    }

    // Lesson mode: go to the next question of this lesson, one after another.
    if (selectedLessonId !== 'track') {
      const lesson = getLessonById(selectedLessonId);
      if (!wasDone && lesson) {
        const doneSet = completedExerciseSet(q.id);
        const idx = lesson.questions.findIndex(x => x.id === q.id);
        let nextQ = null;
        for (let i = idx + 1; i < lesson.questions.length; i++) {
          if (!doneSet.has(lesson.questions[i].id)) { nextQ = lesson.questions[i]; break; }
        }
        if (!nextQ) {
          for (let i = 0; i < idx; i++) {
            if (!doneSet.has(lesson.questions[i].id)) { nextQ = lesson.questions[i]; break; }
          }
        }
        if (nextQ) {
          loadQuestion(nextQ, { fromLesson: true, autoAdvancedFrom: q });
          window.PyAssistant.announce(`Next: ${nextQ.id} — ${nextQ.title}`);
          return;
        }
        renderTaskPanel();
        window.PyAssistant.announce('Lesson complete!');
        return;
      }
      renderTaskPanel();
      return;
    }

    // Track mode: follow the recommended question order across lessons.
    const newTrack = (window.PyApp && typeof window.PyApp.refreshTrack === 'function')
      ? await window.PyApp.refreshTrack()
      : currentTrack;
    if (!wasDone && wasRecommendedTrack) {
      const nextRec = newTrack && newTrack.recommendedQuestion;
      if (nextRec && nextRec.id !== q.id) {
        const nextQ = getQuestionById(nextRec.id) || nextRec;
        loadQuestion(nextQ, { recommended: true, keepLesson: true, autoAdvancedFrom: q });
        window.PyAssistant.announce(`Next: ${nextRec.id} — ${nextRec.title}`);
        return;
      }
      renderTaskPanel();
      window.PyAssistant.announce('All practice questions complete!');
      return;
    }
    renderTaskPanel();
  }

  function renderTaskPanel() {
    const modeBadge = document.getElementById('pgModeBadge');
    const titleEl = document.getElementById('pgTitle');
    const fileLbl = document.getElementById('pgFileLabel');
    const savedInd = document.getElementById('pgSavedIndicator');
    const body = document.getElementById('pgTaskBody');
    if (!modeBadge || !titleEl || !fileLbl || !savedInd || !body) return;

    if (currentContext.mode === 'question' && currentContext.question) {
      const q = currentContext.question;
      const inLesson = selectedLessonId !== 'track';
      modeBadge.textContent = inLesson ? 'Lesson Practice' : (currentContext.recommended ? 'Recommended' : 'Practice');
      titleEl.textContent = q.title;
      fileLbl.textContent = `${q.id}.py`;
      savedInd.textContent = q.topic || 'Question';
      if (inLesson) modeBadge.textContent = `Lesson Practice · ${q.id}`;
      else if (currentContext.recommended) modeBadge.textContent = `Recommended · ${q.id}`;
      renderQuestionPanel(q);
    } else if (currentContext.mode === 'example' && currentContext.question) {
      const q = currentContext.question;
      modeBadge.textContent = 'Textbook Example';
      titleEl.textContent = q.title;
      fileLbl.textContent = 'example.py';
      savedInd.textContent = 'Example';
      body.innerHTML = `
        ${trackRecommendationHtml()}
        <p class="task-prompt" style="white-space:pre-wrap;">${escapeHtml(q.prompt)}</p>
        <p class="muted-xs">Tip: Change the values and press F5 to run again.</p>
      `;
      bindOpenRecommended();
    } else if (currentContext.mode === 'saved' && currentContext.savedProgram) {
      const p = currentContext.savedProgram;
      modeBadge.textContent = `Saved · ${p.topic || 'General'}`;
      titleEl.textContent = p.name;
      fileLbl.textContent = `${p.name.replace(/\s+/g, '_')}.py`;
      savedInd.textContent = `Saved ${p.updatedAt || ''}`;
      body.innerHTML = `
        ${trackRecommendationHtml()}
        <p class="task-prompt">Editing <strong>${escapeHtml(p.name)}</strong> (${escapeHtml(p.topic || 'General')}).</p>
        <p class="muted-xs">Press F5 to run. Click Save to update it.</p>
      `;
      bindOpenRecommended();
    } else {
      modeBadge.textContent = 'Free Practice';
      titleEl.textContent = 'Python Playground';
      fileLbl.textContent = 'main.py';
      savedInd.textContent = 'Scratchpad';
      body.innerHTML = `
        ${trackRecommendationHtml()}
        <p class="task-prompt">Write any Class 10 Python program here.</p>
        <ul class="task-tips">
          <li><i class="fa-solid fa-terminal"></i> <span><code>print()</code> and <code>input()</code></span></li>
          <li><i class="fa-solid fa-folder-open"></i> <span>Files, CSV, Pandas, Turtle</span></li>
          <li><i class="fa-solid fa-play"></i> <span>Press <kbd>F5</kbd> to run</span></li>
        </ul>
      `;
      bindOpenRecommended();
    }
  }

  // ---------- Output & execution ----------
  function clearOutput() {
    lastStdout = '';
    lastStderr = '';
    visualItems = [];
    replayMode = false;
    replayInputs = [];
    serverStdoutLen = 0;
    serverStderrLen = 0;
    serverVisualCount = 0;
    const out = document.getElementById('consoleOutput');
    if (out) out.textContent = '';
    const inputForm = document.getElementById('consoleInputForm');
    if (inputForm) inputForm.classList.add('hidden');
    const stage = document.getElementById('visualStage');
    if (stage) {
      stage.innerHTML = `
        <div class="empty-state compact">
          <div class="empty-icon"><i class="fa-solid fa-chart-column" aria-hidden="true"></i></div>
          <p>Run a Turtle or chart program to see it here.</p>
        </div>
      `;
    }
    const badge = document.getElementById('visualCountBadge');
    if (badge) {
      badge.textContent = '0';
      badge.classList.add('hidden');
    }
    setRunStatus('Ready', 'ready');
  }

  function setRunStatus(text, status) {
    const el = document.getElementById('pgRunStatus');
    if (!el) return;
    el.textContent = text;
    if (status) el.dataset.status = status;
  }

  function appendConsole(text, isError = false) {
    if (!text) return;
    const out = document.getElementById('consoleOutput');
    if (!out) return;
    if (isError) {
      const span = document.createElement('span');
      span.className = 'err-text';
      span.textContent = text;
      out.appendChild(span);
    } else {
      out.appendChild(document.createTextNode(text));
    }
    out.scrollTop = out.scrollHeight;
  }

  async function runCode() {
    if (activeRunId) return;
    const code = getCode();
    if (!code.trim()) {
      clearOutput();
      appendConsole('Write some Python code first.\n', true);
      return;
    }

    clearOutput();
    replayCode = code;
    switchBottomTab('console');
    if (isMobileLayout()) {
      setMobilePane('output');
      refreshEditor();
    }
    setRunStatus('Running...', 'running');
    document.getElementById('btnRunCode').classList.add('hidden');
    document.getElementById('btnStopCode').classList.remove('hidden');
    window.PyAssistant.setState('thinking', 'Running...');

    try {
      const res = await fetch('/api/run/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      });
      const data = await res.json();
      if (!data.ok) {
        appendConsole((data.error || 'Could not start execution') + '\n', true);
        finishRunUI(1);
        return;
      }
      // Serverless deployments return the finished program (or first input wait)
      // directly in the /api/run/start response and replay for later inputs.
      if (data.replay) {
        replayMode = true;
        activeRunId = data.runId || 'replay';
        await applyRunData(data);
        return;
      }
      activeRunId = data.runId;
      pollTimer = setInterval(pollRun, 120);
    } catch (err) {
      appendConsole('Network error: ' + err.message + '\n', true);
      finishRunUI(1);
    }
  }

  async function applyRunData(data) {
    let outText = data.stdout || '';
    let errText = data.stderr || '';
    let visuals = data.visuals || [];
    if (data.snapshot) {
      outText = outText.slice(serverStdoutLen);
      serverStdoutLen += outText.length;
      errText = errText.slice(serverStderrLen);
      serverStderrLen += errText.length;
      visuals = visuals.slice(serverVisualCount);
      serverVisualCount += visuals.length;
    }
    if (outText) {
      lastStdout += outText;
      appendConsole(outText, false);
    }
    if (errText) {
      lastStderr += errText;
      appendConsole(errText, true);
    }

    if (visuals.length) {
      const stage = document.getElementById('visualStage');
      if (visualItems.length === 0) stage.innerHTML = '';
      visuals.forEach(v => {
        visualItems.push(v);
        const wrap = document.createElement('div');
        wrap.innerHTML = `<div class="muted-xs" style="margin-bottom:4px;text-align:center;">${escapeHtml(v.title || 'Visual Output')}</div>${v.svg}`;
        stage.appendChild(wrap);
      });
      const badge = document.getElementById('visualCountBadge');
      badge.textContent = String(visualItems.length);
      badge.classList.remove('hidden');
      switchBottomTab('visual');
    }

    const inputBar = document.getElementById('consoleInputForm');
    if (data.waitingForInput) {
      setRunStatus('Waiting for input', 'input');
      document.getElementById('consoleInputPrompt').textContent = data.inputPrompt || 'Input:';
      if (inputBar.classList.contains('hidden')) {
        inputBar.classList.remove('hidden');
        const fld = document.getElementById('consoleInputField');
        fld.value = '';
        fld.focus();
      }
    } else {
      inputBar.classList.add('hidden');
      if (!data.done) setRunStatus('Running...', 'running');
    }

    if (data.done) {
      if (data.sandboxFiles) renderSandboxFiles(data.sandboxFiles);
      else refreshSandboxFiles();
      finishRunUI(data.returncode);

      const autoCheck = document.getElementById('chkAutoAiReview');
      if (autoCheck && autoCheck.checked && window.PyAssistant.isConfigured()) {
        await triggerAiReview();
      } else if (data.returncode !== 0 || lastStderr.trim()) {
        window.PyAssistant.setState('error', 'Needs a fix');
      } else {
        window.PyAssistant.setState('success', 'Looks good!');
      }
    }
  }

  async function pollRun() {
    if (!activeRunId) return;
    const runId = activeRunId;
    try {
      const res = await fetch(`/api/run/poll/${runId}`);
      const data = await res.json();
      if (!data.ok) {
        appendConsole((data.error || 'Execution session not found. Please run again.') + '\n', true);
        finishRunUI(1);
        return;
      }
      await applyRunData(data);
    } catch (err) {
      finishRunUI(1);
    }
  }

  function finishRunUI(rc) {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    activeRunId = null;
    document.getElementById('btnRunCode').classList.remove('hidden');
    document.getElementById('btnStopCode').classList.add('hidden');
    document.getElementById('consoleInputForm').classList.add('hidden');
    if (rc === 0) {
      setRunStatus('Done', 'done');
    } else {
      setRunStatus(lastStderr.trim() ? `Error (${rc})` : 'Stopped', 'error');
    }
    if (rc === 0 && !lastStdout.trim() && !lastStderr.trim() && visualItems.length === 0) {
      appendConsole('(Program finished with no output)\n', false);
    }
  }

  async function handleConsoleInputSubmit(e) {
    e.preventDefault();
    if (!activeRunId) return;
    const fld = document.getElementById('consoleInputField');
    const val = fld.value;
    appendConsole(val + '\n', false);
    lastStdout += val + '\n';
    fld.value = '';
    document.getElementById('consoleInputForm').classList.add('hidden');
    if (replayMode) {
      replayInputs.push(val);
      setRunStatus('Running...', 'running');
      try {
        const res = await fetch('/api/run/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: replayCode, inputs: replayInputs })
        });
        const data = await res.json();
        if (!data.ok) {
          appendConsole((data.error || 'Could not continue execution') + '\n', true);
          finishRunUI(1);
          return;
        }
        activeRunId = data.runId || 'replay';
        await applyRunData(data);
      } catch (err) {
        appendConsole('Network error: ' + err.message + '\n', true);
        finishRunUI(1);
      }
      return;
    }
    await fetch(`/api/run/input/${activeRunId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: val })
    });
  }

  async function stopCode() {
    if (!activeRunId) return;
    if (replayMode) {
      finishRunUI(1);
      return;
    }
    await fetch(`/api/run/stop/${activeRunId}`, { method: 'POST' });
  }

  async function triggerAiReview() {
    const q = currentContext.question;
    const result = await window.PyAssistant.reviewCode({
      code: getCode(),
      questionTitle: q ? `${q.id}: ${q.title}` : (currentContext.savedProgram ? currentContext.savedProgram.name : 'Free Practice'),
      questionPrompt: q ? q.prompt : 'Free Class 10 Python practice',
      expectedConcepts: q ? (q.concepts || []) : [],
      stdout: lastStdout,
      stderr: lastStderr
    });
    if (result && result.ok) {
      const res = await fetch('/api/state');
      const st = await res.json();
      onAfterStateChange(st);
    }
  }

  // ---------- Sandbox files (right side) ----------
  async function refreshSandboxFiles() {
    try {
      const res = await fetch('/api/sandbox/files');
      const data = await res.json();
      renderSandboxFiles(data.files || []);
    } catch (err) {}
  }

  function renderSandboxFiles(files) {
    const list = document.getElementById('sandboxFileList');
    const badge = document.getElementById('filesCountBadge');
    if (badge) badge.textContent = String(files.length);
    if (!list) return;
    if (!files.length) {
      list.innerHTML = '<p class="muted-xs">No files yet.</p>';
      return;
    }
    list.innerHTML = '';
    files.forEach(f => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sandbox-file-item' + (selectedSandboxFile === f.name ? ' active' : '');
      btn.dataset.name = f.name;
      btn.innerHTML = `<i class="fa-solid fa-file-lines"></i><span>${escapeHtml(f.name)}</span><span class="muted-xs">${f.size}B</span>`;
      btn.addEventListener('click', () => previewSandboxFile(f.name));
      list.appendChild(btn);
    });
  }

  async function previewSandboxFile(name) {
    selectedSandboxFile = name;
    document.querySelectorAll('.sandbox-file-item').forEach(el => {
      el.classList.toggle('active', el.dataset.name === name);
    });
    const preview = document.getElementById('sandboxFilePreview');
    if (!preview) return;
    try {
      const res = await fetch(`/api/sandbox/file?name=${encodeURIComponent(name)}`);
      const data = await res.json();
      if (!data.ok) {
        preview.textContent = data.error || 'Could not load file.';
        return;
      }
      preview.innerHTML = `
        <div class="file-preview-head">
          <strong><i class="fa-solid fa-file-lines"></i> ${escapeHtml(data.name)}</strong>
          <div class="file-preview-actions">
            <button class="btn btn-xs btn-secondary" id="btnEditThisFile"><i class="fa-solid fa-pen"></i> Edit</button>
            <button class="btn btn-xs btn-danger" id="btnDelThisFile"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
        <div class="file-preview-body">${escapeHtml(data.content)}</div>
      `;
      document.getElementById('btnEditThisFile').addEventListener('click', () => openFileModal(data.name, data.content));
      document.getElementById('btnDelThisFile').addEventListener('click', async () => {
        if (!confirm(`Delete sandbox file "${data.name}"?`)) return;
        await fetch(`/api/sandbox/file?name=${encodeURIComponent(data.name)}`, { method: 'DELETE' });
        selectedSandboxFile = null;
        preview.innerHTML = '<p class="muted">File deleted.</p>';
        refreshSandboxFiles();
        if (window.PyToast) window.PyToast.success('File deleted');
      });
    } catch (err) {
      preview.textContent = 'Error reading file.';
    }
  }

  async function resetSandboxFiles() {
    const res = await fetch('/api/sandbox/reset', { method: 'POST' });
    const data = await res.json();
    selectedSandboxFile = null;
    document.getElementById('sandboxFilePreview').innerHTML = '<p class="muted">Sample data files restored.</p>';
    renderSandboxFiles(data.files || []);
    if (window.PyToast) window.PyToast.success('Sample data files restored');
  }

  function openFileModal(name, content) {
    document.getElementById('fileModalTitle').textContent = name ? `Edit ${name}` : 'Create data file';
    document.getElementById('sandboxFileName').value = name || '';
    document.getElementById('sandboxFileContent').value = content || '';
    document.getElementById('fileModal').classList.remove('hidden');
  }

  function closeFileModal() {
    document.getElementById('fileModal').classList.add('hidden');
  }

  async function handleSandboxFileSubmit(e) {
    e.preventDefault();
    const name = document.getElementById('sandboxFileName').value.trim();
    const content = document.getElementById('sandboxFileContent').value;
    const res = await fetch('/api/sandbox/file', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, content })
    });
    const data = await res.json();
    if (!data.ok) {
      if (window.PyToast) window.PyToast.error(data.error || 'Could not save file');
      return;
    }
    closeFileModal();
    renderSandboxFiles(data.files || []);
    previewSandboxFile(data.name);
    if (window.PyToast) window.PyToast.success(`Saved ${data.name}`);
  }

  // ---------- Save program modal ----------
  function openSaveModal() {
    const nameInput = document.getElementById('saveProgName');
    const topicSel = document.getElementById('saveProgTopic');
    if (currentContext.savedProgram) {
      nameInput.value = currentContext.savedProgram.name;
      topicSel.value = currentContext.savedProgram.topic || 'General';
    } else if (currentContext.question) {
      nameInput.value = `${currentContext.question.id} - ${currentContext.question.title}`;
      topicSel.value = currentContext.question.topic || 'General';
    } else {
      nameInput.value = '';
      topicSel.value = currentContext.topic || 'General';
    }
    document.getElementById('saveModal').classList.remove('hidden');
    nameInput.focus();
  }

  function closeSaveModal() {
    document.getElementById('saveModal').classList.add('hidden');
  }

  async function handleSaveProgramSubmit(e) {
    e.preventDefault();
    const name = document.getElementById('saveProgName').value.trim();
    const topic = document.getElementById('saveProgTopic').value;
    if (!name) return;

    const payload = {
      id: currentContext.savedProgram ? currentContext.savedProgram.id : '',
      name,
      topic,
      code: getCode(),
      questionId: currentContext.question ? currentContext.question.id : ''
    };
    const res = await fetch('/api/programs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.ok) {
      currentContext.mode = 'saved';
      currentContext.savedProgram = data.program;
      renderTaskPanel();
      onAfterStateChange(data.state);
      closeSaveModal();
      if (window.PyToast) window.PyToast.success(`Saved "${name}"`);
    } else if (window.PyToast) {
      window.PyToast.error(data.error || 'Could not save this program');
    }
  }

  function getTaskContext() {
    const q = currentContext.question;
    return {
      code: getCode(),
      mode: currentContext.mode,
      topic: currentContext.topic || 'General',
      task: q ? {
        id: q.id,
        title: q.title,
        prompt: q.prompt,
        concepts: q.concepts || [],
        difficulty: q.difficulty || ''
      } : null
    };
  }

  return {
    init,
    setCurriculum,
    loadFree,
    loadQuestion,
    loadExample,
    loadSavedProgram,
    refreshSandboxFiles,
    setTrack,
    getTaskContext,
    triggerAiReview,
    setMobilePane,
    refreshEditor
  };
})();
