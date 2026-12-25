/* Track-aware AI Tutor Chat (short responses) */

window.PyAssistant = (function () {
  const STATE_LABELS = {
    idle: 'Ready',
    thinking: 'Thinking...',
    success: 'Looks good!',
    error: 'Needs a fix',
    explaining: 'Feedback ready'
  };

  const DEFAULT_HINT = 'Ask a short question about your lesson or code.';
  const DEFAULT_PLACEHOLDER = 'Ask a short Python question...';

  let aiStatus = { configured: false, provider: null, model: null, message: '' };
  let currentTrack = null;
  let messages = []; // { role: 'user'|'assistant', content, review?, error? }
  let busy = false;
  let initialized = false;
  let emptyHint = DEFAULT_HINT;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function setState(stateName, customLabel) {
    const box = document.getElementById('mascotBox');
    const lbl = document.getElementById('mascotStateLabel');
    if (!box || !lbl) return;
    box.setAttribute('data-state', stateName);
    lbl.textContent = customLabel || STATE_LABELS[stateName] || STATE_LABELS.idle;
  }

  function formatMessageContent(text) {
    const src = String(text || '');
    const parts = [];
    const fenceRe = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
    let last = 0;
    let m;
    while ((m = fenceRe.exec(src))) {
      if (m.index > last) parts.push({ type: 'text', value: src.slice(last, m.index) });
      parts.push({ type: 'code', value: m[2].replace(/\n$/, '') });
      last = m.index + m[0].length;
    }
    if (last < src.length) parts.push({ type: 'text', value: src.slice(last) });

    return parts.map(p => {
      if (p.type === 'code') {
        return `<pre class="chat-code"><code>${escapeHtml(p.value)}</code></pre>`;
      }
      const inline = escapeHtml(p.value)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/`([^`\n]+)`/g, '<code>$1</code>');
      const lines = inline.split('\n');
      let html = '';
      let inList = false;
      lines.forEach(rawLine => {
        const trimmed = rawLine.trim();
        const bullet = trimmed.match(/^[-*•]\s+(.*)$/);
        const numbered = trimmed.match(/^\d+\.\s+(.*)$/);
        if (bullet || numbered) {
          if (!inList) {
            html += '<ul class="chat-list">';
            inList = true;
          }
          html += `<li>${bullet ? bullet[1] : numbered[1]}</li>`;
        } else {
          if (inList) {
            html += '</ul>';
            inList = false;
          }
          if (trimmed !== '') html += `<p>${rawLine}</p>`;
        }
      });
      if (inList) html += '</ul>';
      return html;
    }).join('');
  }

  function emptyStateHtml() {
    const t = currentTrack;
    let trackLine = '';
    if (t && t.currentStage && t.currentTopic) {
      const recPart = t.recommendedQuestion ? ` · Next: ${escapeHtml(t.recommendedQuestion.id)}` : '';
      trackLine = `<p class="muted-xs chat-empty-track"><i class="fa-solid fa-location-dot"></i> Stage ${escapeHtml(t.currentStage.number)} · ${escapeHtml(t.currentTopic.title)}${recPart}</p>`;
    }
    return `
      <div class="chat-empty">
        <div class="chat-empty-title"><i class="fa-solid fa-robot"></i> Ask a short question.</div>
        <p class="muted-xs" style="margin:2px 0;">${escapeHtml(emptyHint)}</p>
        ${trackLine}
      </div>
    `;
  }

  function reviewToText(data) {
    const lines = [data.summary || 'Review done.'];
    if (data.feedback) lines.push(data.feedback);
    if (Array.isArray(data.hints)) {
      data.hints.slice(0, 2).forEach(h => lines.push(`- ${h}`));
    }
    return lines.join('\n');
  }

  function renderReviewBubble(data) {
    const hints = Array.isArray(data.hints) ? data.hints.slice(0, 2) : [];
    const hintsHtml = hints.length
      ? `<ul class="ai-hints-list">${hints.map(h => `<li>${escapeHtml(h)}</li>`).join('')}</ul>`
      : '';
    const verdictBadge =
      data.verdict === 'pass'
        ? '<span class="pill pill-success"><i class="fa-solid fa-check"></i> Passed</span>'
        : data.verdict === 'error'
          ? '<span class="pill pill-warn"><i class="fa-solid fa-triangle-exclamation"></i> Fix error</span>'
          : '<span class="pill pill-accent"><i class="fa-solid fa-lightbulb"></i> Tip</span>';
    return `
      <div class="review-card">
        <div class="review-top">
          <strong>${escapeHtml(data.summary || 'Review done')}</strong>
          ${verdictBadge}
        </div>
        ${data.feedback ? `<p class="review-feedback">${escapeHtml(data.feedback)}</p>` : ''}
        ${hintsHtml}
      </div>
    `;
  }

  function renderMessage(m) {
    if (m.role === 'user') {
      return `<div class="chat-msg user"><div class="chat-bubble">${escapeHtml(m.content).replace(/\n/g, '<br>')}</div></div>`;
    }
    if (m.review) {
      return `
        <div class="chat-msg assistant">
          <div class="chat-avatar" aria-hidden="true"><i class="fa-solid fa-robot"></i></div>
          <div class="chat-bubble review-bubble">${renderReviewBubble(m.review)}</div>
        </div>
      `;
    }
    if (m.error) {
      return `
        <div class="chat-msg assistant error">
          <div class="chat-avatar" aria-hidden="true"><i class="fa-solid fa-triangle-exclamation"></i></div>
          <div class="chat-bubble">${formatMessageContent(m.content)}</div>
        </div>
      `;
    }
    return `
      <div class="chat-msg assistant">
        <div class="chat-avatar" aria-hidden="true"><i class="fa-solid fa-robot"></i></div>
        <div class="chat-bubble">${formatMessageContent(m.content)}</div>
      </div>
    `;
  }

  function renderMessages() {
    const boxes = ['aiChatMessages', 'aiDrawerMessages']
      .map(id => document.getElementById(id))
      .filter(Boolean);
    if (!boxes.length) return;

    let html;
    if (!messages.length && !busy) {
      html = emptyStateHtml();
    } else {
      html = messages.map(renderMessage).join('');
      if (busy) {
        html += `
          <div class="chat-msg assistant typing">
            <div class="chat-avatar" aria-hidden="true"><i class="fa-solid fa-robot"></i></div>
            <div class="chat-bubble"><span class="typing-dots"><span></span><span></span><span></span></span></div>
          </div>
        `;
      }
    }
    boxes.forEach(box => {
      box.innerHTML = html;
      box.scrollTop = box.scrollHeight;
    });
  }

  function setTrack(track) {
    currentTrack = track || null;
    const textEl = document.getElementById('aiTrackContextText');
    const drawerTextEl = document.getElementById('aiDrawerTrackText');
    let trackText = 'Loading your track...';
    const t = currentTrack;
    if (t) {
      if (t.allTopicsComplete) {
        trackText = 'All stages done';
      } else if (t.currentStage && t.currentTopic) {
        trackText = `Stage ${t.currentStage.number} · ${t.currentTopic.title}`;
        if (t.recommendedQuestion) trackText += ` · Next: ${t.recommendedQuestion.id}`;
      } else {
        trackText = 'Track ready';
      }
    }
    if (textEl) textEl.textContent = trackText;
    if (drawerTextEl) drawerTextEl.textContent = trackText;

    if (!messages.length) renderMessages();
  }

  function setPlaceholder(text) {
    ['aiChatInput', 'aiDrawerInput'].forEach(id => {
      const input = document.getElementById(id);
      if (input) input.placeholder = text || DEFAULT_PLACEHOLDER;
    });
  }

  function renderNeutralPrompt(message) {
    emptyHint = message || DEFAULT_HINT;
    if (!messages.length) renderMessages();
  }

  function announce(text) {
    if (!text) return;
    messages.push({ role: 'assistant', content: String(text), local: true });
    renderMessages();
  }

  function clearChat() {
    if (busy) return;
    messages = [];
    emptyHint = DEFAULT_HINT;
    setState('idle');
    renderMessages();
  }

  async function refreshStatus() {
    const line = document.getElementById('aiProviderLine');
    const mini = document.getElementById('sidebarAiStatus');
    const title = document.getElementById('aiPanelTitle');
    try {
      const res = await fetch('/api/ai/status');
      aiStatus = await res.json();
      if (aiStatus.configured) {
        const providerName = { groq: 'Groq', openai: 'OpenAI', gemini: 'Gemini' }[String(aiStatus.provider || '').toLowerCase()]
          || String(aiStatus.provider || 'AI');
        if (line) line.textContent = `${providerName} · ${aiStatus.model}`;
        if (title) title.innerHTML = `<i class="fa-solid fa-robot"></i> AI Tutor / ${escapeHtml(providerName)}`;
        if (mini) {
          mini.classList.add('connected');
          mini.innerHTML = `<span class="dot"></span><span>AI: ${escapeHtml(providerName)} ready</span>`;
        }
      } else {
        if (line) line.textContent = 'AI not configured';
        if (title) title.innerHTML = '<i class="fa-solid fa-robot"></i> AI Tutor';
        if (mini) {
          mini.classList.remove('connected');
          mini.innerHTML = '<span class="dot"></span><span>AI: Not configured</span>';
        }
      }
    } catch (err) {
      if (line) line.textContent = 'AI unreachable';
    }
    return aiStatus;
  }

  function isConfigured() {
    return Boolean(aiStatus && aiStatus.configured);
  }

  function getPlaygroundSnapshot() {
    if (window.PyPlayground && typeof window.PyPlayground.getTaskContext === 'function') {
      return window.PyPlayground.getTaskContext();
    }
    if (window.PyApp && typeof window.PyApp.getStudyContext === 'function') {
      return window.PyApp.getStudyContext();
    }
    return { code: '', mode: 'free', task: null };
  }

  function openDrawer(options = {}) {
    const drawer = document.getElementById('aiDrawer');
    if (!drawer) return;
    drawer.classList.remove('hidden');
    if (options.prefill) {
      const input = document.getElementById('aiDrawerInput');
      if (input) input.value = options.prefill;
    }
    if (options.focus !== false) {
      const input = document.getElementById('aiDrawerInput');
      if (input) input.focus();
    }
    renderMessages();
  }

  function closeDrawer() {
    const drawer = document.getElementById('aiDrawer');
    if (drawer) drawer.classList.add('hidden');
  }

  function askAboutCurrentTask(prompt) {
    openDrawer({ focus: true });
    sendMessage(prompt || 'Explain my current task in 2 short sentences with one hint.');
  }

  async function sendMessage(rawText) {
    const text = String(rawText || '').trim();
    if (!text || busy) return;

    if (!aiStatus.configured) {
      await refreshStatus();
    }
    if (!aiStatus.configured) {
      setState('error', 'AI not configured');
      messages.push({
        role: 'assistant',
        error: true,
        content: 'AI is not configured. Add GROQ_API_KEY and restart the server.'
      });
      renderMessages();
      return;
    }

    const history = messages
      .filter(m => !m.error && m.role && m.content)
      .slice(-12)
      .map(m => ({ role: m.role, content: m.content }));

    messages.push({ role: 'user', content: text });
    busy = true;
    setState('thinking');
    renderMessages();

    try {
      const snapshot = getPlaygroundSnapshot();
      const task = snapshot.task || null;
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history,
          code: snapshot.code || '',
          mode: snapshot.mode || 'free',
          task: task ? {
            id: task.id,
            title: task.title,
            prompt: task.prompt,
            concepts: task.concepts || [],
            difficulty: task.difficulty || ''
          } : null
        })
      });
      const data = await res.json();
      busy = false;
      if (!data.ok) {
        setState('error', 'AI unavailable');
        messages.push({
          role: 'assistant',
          error: true,
          content: data.error || 'Could not get a reply. Try again.'
        });
        renderMessages();
        return;
      }
      setState('explaining', 'Answer ready');
      messages.push({ role: 'assistant', content: data.reply || '' });
      renderMessages();
      window.setTimeout(() => {
        if (!busy) setState('idle');
      }, 1500);
    } catch (err) {
      busy = false;
      setState('error', 'Connection error');
      messages.push({
        role: 'assistant',
        error: true,
        content: 'Could not reach the AI tutor.'
      });
      renderMessages();
    }
  }

  async function reviewCode({ code, questionTitle, questionPrompt, expectedConcepts, stdout, stderr }) {
    if (!aiStatus.configured) {
      await refreshStatus();
    }

    if (!aiStatus.configured) {
      setState('error', 'AI not configured');
      messages.push({
        role: 'assistant',
        error: true,
        content: 'AI is not configured. Add GROQ_API_KEY and restart the server.'
      });
      renderMessages();
      return null;
    }

    if (busy) return null;
    busy = true;
    setState('thinking', 'Checking code...');
    renderMessages();

    try {
      const res = await fetch('/api/ai/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          questionTitle: questionTitle || '',
          questionPrompt: questionPrompt || '',
          expectedConcepts: expectedConcepts || [],
          stdout: stdout || '',
          stderr: stderr || ''
        })
      });
      const data = await res.json();
      busy = false;

      if (!data.ok) {
        setState('error', 'Review unavailable');
        messages.push({
          role: 'assistant',
          error: true,
          content: data.error || 'Could not review the code. Try again.'
        });
        renderMessages();
        return data;
      }

      setState(data.state || 'explaining');
      messages.push({
        role: 'assistant',
        content: reviewToText(data),
        review: data
      });
      renderMessages();
      return data;
    } catch (err) {
      busy = false;
      setState('error', 'Connection error');
      messages.push({
        role: 'assistant',
        error: true,
        content: 'Could not reach the AI tutor.'
      });
      renderMessages();
      return null;
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;

    const bindForm = (formId, inputId) => {
      const form = document.getElementById(formId);
      if (!form) return;
      form.addEventListener('submit', e => {
        e.preventDefault();
        const input = document.getElementById(inputId);
        const val = input ? input.value.trim() : '';
        if (!val || busy) return;
        if (input) input.value = '';
        sendMessage(val);
      });
    };
    bindForm('aiChatForm', 'aiChatInput');
    bindForm('aiDrawerForm', 'aiDrawerInput');

    document.querySelectorAll('.quick-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.action === 'review') {
          if (window.PyPlayground && typeof window.PyPlayground.triggerAiReview === 'function') {
            window.PyPlayground.triggerAiReview();
          }
          return;
        }
        const prompt = btn.dataset.prompt || btn.textContent.trim();
        if (busy) return;
        const pgView = document.getElementById('view-playground');
        const inPlaygroundChips = btn.closest('#quickPrompts') && pgView && pgView.classList.contains('active');
        if (!inPlaygroundChips) openDrawer({ focus: false });
        sendMessage(prompt);
      });
    });

    const clearBtn = document.getElementById('btnClearChat');
    if (clearBtn) clearBtn.addEventListener('click', clearChat);

    const fab = document.getElementById('aiFab');
    if (fab) fab.addEventListener('click', () => {
      const drawer = document.getElementById('aiDrawer');
      if (drawer && drawer.classList.contains('hidden')) openDrawer({ focus: true });
      else closeDrawer();
    });

    const closeBtn = document.getElementById('closeAiDrawer');
    if (closeBtn) closeBtn.addEventListener('click', closeDrawer);

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeDrawer();
    });

    renderMessages();
  }

  return {
    init,
    refreshStatus,
    setState,
    setTrack,
    setPlaceholder,
    renderNeutralPrompt,
    announce,
    clearChat,
    sendMessage,
    openDrawer,
    closeDrawer,
    askAboutCurrentTask,
    reviewCode,
    isConfigured
  };
})();
