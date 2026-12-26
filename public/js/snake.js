/* Py the Python Snake — an interactive, evolving canvas companion.
 * Crawls around the page, chases the cursor, watches you code, celebrates
 * finished questions by circling the cursor and then parking away from the
 * editor, grows a new form with every completed lesson (8 total) and — now
 * and then, after plenty of play time — shows off a rare new skin shade. */
(function () {
  'use strict';

  // ---------- Constants ----------
  const STORAGE_KEY = 'pyclass10_snake_on';
  const GREET_KEY = 'pyclass10_snake_greeted';
  const GROWTH_CACHE_KEY = 'pyclass10_snake_growth';
  const PLAY_MS_KEY = 'pyclass10_snake_play_ms';
  const SHADE_SESSION_KEY = 'pyclass10_snake_shade';
  const TAU = Math.PI * 2;
  const MAX_DPR = 2.5;
  const BASE_SEG_LEN = 8.6;
  const BASE_SEGS = 18;
  const SEGS_PER_LEVEL = 2;
  const MAX_GROWTH = 8;
  const OUTLINE = 2.7;
  const EVOLVE_MS = 2500;
  const AVOID_MS = 30000;
  const PLAY_BEFORE_SHADE_MS = 90000;
  const SHADE_CHANCE = 0.22;
  const TAIL_START = 0.66;

  const FORMS = [
    { min: 0, name: 'Hatchling', short: 'Hatchling' },
    { min: 1, name: 'Young Python', short: 'Young' },
    { min: 3, name: 'Explorer', short: 'Explorer' },
    { min: 5, name: 'Champion', short: 'Champion' },
    { min: 7, name: 'Legend', short: 'Legend' },
    { min: 8, name: 'Mythic', short: 'Mythic' }
  ];

  function getForm(level) {
    let f = FORMS[0];
    for (const x of FORMS) if (level >= x.min) f = x;
    return f;
  }

  const EVOLVE_LINES = {
    1: "Level 1! I'm a Young Python now.",
    2: 'Level 2! My scales got sssharper.',
    3: 'Level 3! Explorer form — nice crest, huh?',
    4: 'Level 4! Bigger, sssleeker, smarter — check my diamonds.',
    5: 'Level 5! Champion form — look at my tail plume!',
    6: 'Level 6! Sparkle scales! Looking ssshiny.',
    7: 'Level 7! Legendary halo — feeling fancy.',
    8: "Level 8! Mythic Python! You're the best!"
  };

  // ---------- Skins ----------
  // "Sunshine" is the classic yellow + blue Py. The rare shades unlock after
  // plenty of play time and only show up now and then.
  const SKINS = {
    sunshine: {
      name: 'Sunshine', rare: false,
      bodyLight: '#fef08a', bodyMid: '#facc15', bodyDeep: '#eab308',
      tailLight: '#93c5fd', tailMid: '#3b82f6', tailDeep: '#1d4ed8',
      markLight: '#93c5fd', markMid: '#3b82f6', markDeep: '#1e40af',
      outline: '#0a1b3d',
      iris: '#3b82f6', blush: '#fb7185',
      tongue: '#fb7185', mouthInner: '#4c1436',
      glow: '#fde047', sparkA: '#fde047', sparkB: '#60a5fa', ring: '#facc15',
      haloLight: '#fef9c3', haloMid: '#facc15', haloDeep: '#eab308',
      crestLight: '#93c5fd', crestMid: '#3b82f6', crestDeep: '#1d4ed8'
    },
    frost: {
      name: 'Frost', rare: true,
      bodyLight: '#f0f9ff', bodyMid: '#7dd3fc', bodyDeep: '#38bdf8',
      tailLight: '#e0e7ff', tailMid: '#818cf8', tailDeep: '#4f46e5',
      markLight: '#bfdbfe', markMid: '#3b82f6', markDeep: '#1e3a8a',
      outline: '#0b1f44',
      iris: '#4f46e5', blush: '#f9a8d4',
      tongue: '#fb7185', mouthInner: '#3b1036',
      glow: '#bae6fd', sparkA: '#e0f2fe', sparkB: '#818cf8', ring: '#7dd3fc',
      haloLight: '#f0f9ff', haloMid: '#bae6fd', haloDeep: '#38bdf8',
      crestLight: '#e0e7ff', crestMid: '#818cf8', crestDeep: '#4338ca'
    },
    orchid: {
      name: 'Orchid', rare: true,
      bodyLight: '#fce7f3', bodyMid: '#f472b6', bodyDeep: '#db2777',
      tailLight: '#ede9fe', tailMid: '#a78bfa', tailDeep: '#7c3aed',
      markLight: '#ddd6fe', markMid: '#8b5cf6', markDeep: '#5b21b6',
      outline: '#2e1065',
      iris: '#8b5cf6', blush: '#fb7185',
      tongue: '#fb7185', mouthInner: '#4a1233',
      glow: '#f9a8d4', sparkA: '#fbcfe8', sparkB: '#a78bfa', ring: '#f472b6',
      haloLight: '#fdf2f8', haloMid: '#f9a8d4', haloDeep: '#ec4899',
      crestLight: '#ddd6fe', crestMid: '#a78bfa', crestDeep: '#6d28d9'
    },
    ember: {
      name: 'Ember', rare: true,
      bodyLight: '#fef3c7', bodyMid: '#fb923c', bodyDeep: '#ea580c',
      tailLight: '#fecaca', tailMid: '#f87171', tailDeep: '#dc2626',
      markLight: '#fecdd3', markMid: '#fb7185', markDeep: '#be123c',
      outline: '#3b0d0d',
      iris: '#ea580c', blush: '#fde047',
      tongue: '#fb7185', mouthInner: '#4c1436',
      glow: '#fdba74', sparkA: '#fde047', sparkB: '#fb7185', ring: '#fb923c',
      haloLight: '#fff7ed', haloMid: '#fdba74', haloDeep: '#f97316',
      crestLight: '#fecaca', crestMid: '#f87171', crestDeep: '#b91c1c'
    },
    emerald: {
      name: 'Emerald', rare: true,
      bodyLight: '#ecfccb', bodyMid: '#86efac', bodyDeep: '#22c55e',
      tailLight: '#a5f3fc', tailMid: '#2dd4bf', tailDeep: '#0d9488',
      markLight: '#99f6e4', markMid: '#14b8a6', markDeep: '#0f766e',
      outline: '#052e2b',
      iris: '#0d9488', blush: '#fda4af',
      tongue: '#fb7185', mouthInner: '#3b1036',
      glow: '#86efac', sparkA: '#d9f99d', sparkB: '#5eead4', ring: '#4ade80',
      haloLight: '#ecfdf5', haloMid: '#6ee7b7', haloDeep: '#10b981',
      crestLight: '#a5f3fc', crestMid: '#2dd4bf', crestDeep: '#0f766e'
    }
  };
  const RARE_SKINS = ['frost', 'orchid', 'ember', 'emerald'];
  const COLOR_KEYS = Object.keys(SKINS.sunshine).filter(k => typeof SKINS.sunshine[k] === 'string' && SKINS.sunshine[k].charAt(0) === '#');

  const TIPS = [
    'Try print() — it is my favorite word!',
    'Indentation matters. Even snakes like neat rows.',
    'Sssyntax error? Read the last line first.',
    'Loops are just slithering in circles.',
    'Psst — click my head to boop me!',
    'Click anywhere and I will pounce on it!',
    'Finish lessons and I grow bigger and cooler!',
    'Press F5 in the playground to run your code.',
    'Lists keep things in order, like my scales.',
    'Functions wrap code so you can reuse it. Sssimple!',
    "A for loop is a snake's best friend.",
    'Ask the AI Tutor when you feel stuck.',
    'Turtle graphics? I prefer snake graphics.',
    'Move your cursor and watch me chase it!'
  ];

  const VIEW_LINES = {
    dashboard: ['Home sweet home! Click anywhere to play.', 'Welcome back! Ready to slither through Python?'],
    lessons: ['Read a little, then press Run on an example!', 'Stuck? The AI Tutor can give a hint.'],
    playground: ['I will watch your code. Press F5 to run it!', 'Type away — I will keep an eye on your code.'],
    practice: ['Let us solve one exercise together!', 'Quizzes are slithery fast. Give one a try!'],
    programs: ['Your saved programs live here.', 'Save your best code so we can visit it again.'],
    about: ['Psst — add your own Groq key for AI Tutor magic!', 'Hi! I am Py, your Python snake buddy.']
  };

  const PARK_LINES = [
    "All yours! I'll watch from here.",
    "I'll stay out of your way — code away!",
    'Code away! I am cheering from here.'
  ];

  const reduceMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  // ---------- State ----------
  let initialized = false;
  let enabled = true;
  let reduced = false;
  let canvas = null;
  let ctx = null;
  let bubbleEl = null;
  let W = 1;
  let H = 1;
  let DPR = 1;
  let uiScale = 1;
  let scale = 1;

  // Growth: 0..8 lessons complete
  let growth = 0;
  let displayGrowth = 0;
  let lessonsData = null;
  let progressResolved = false;
  let evolution = null;
  let pendingEvolution = null;

  // Skins & play time
  let skinKey = 'sunshine';
  let pal = SKINS.sunshine;
  let skinFx = null;
  let playMs = 0;
  let lastPlaySave = 0;
  let shadeChecked = false;
  let shadeAt = 0;
  let shadePlanKey = '';
  let shadeTriggered = false;

  // Motion
  let points = [];
  let head = { x: 0, y: 0, angle: Math.PI, speed: 0 };
  let target = { x: 0, y: 0 };
  let mode = 'wander';
  let expression = 'normal';
  let reaction = null;
  let particles = [];
  let wander = { target: null, lingerUntil: 0 };
  let celebrate = null;
  let avoid = { until: 0, spot: null };
  let lastBoopAt = -1e9;

  const pointer = { x: -1, y: -1, inside: false, hasPos: false, lastMove: -1e9, orbitAngle: 0 };
  let lastClick = null;
  let lastActivity = 0;
  let typingUntil = 0;
  let caretPoint = null;
  let runState = 'ready';
  let lastViewId = '';
  let tipBag = [];

  const bubble = { text: '', until: 0, width: 0, height: 0 };
  let lastBubbleAt = -1e9;
  let lastAmbientTipAt = 0;

  let tongue = { next: 0, start: -1, duration: 320 };
  let blink = { next: 0, until: -1, duration: 140 };
  let sleepZAt = 0;

  let running = false;
  let rafId = 0;
  let lastTs = 0;
  let resizeTimer = 0;
  let progressTimer = 0;

  // ---------- Small helpers ----------
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function normAngle(a) {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  }

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function hexToRgb(hex) {
    let h = String(hex || '#000000').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, g, b) {
    const to = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    return '#' + to(r) + to(g) + to(b);
  }

  function mixHex(a, b, t) {
    if (a === b || t <= 0) return a;
    if (t >= 1) return b;
    const A = hexToRgb(a);
    const B = hexToRgb(b);
    return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
  }

  function withAlpha(hex, a) {
    const c = hexToRgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + clamp(a, 0, 1) + ')';
  }

  function blendSkin(a, b, t) {
    const out = { name: b.name, rare: b.rare };
    for (const k of COLOR_KEYS) out[k] = mixHex(a[k], b[k], t);
    return out;
  }

  function smoothstep(a, b, x) {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function loadEnabled() {
    try { return localStorage.getItem(STORAGE_KEY) !== '0'; } catch (e) { return true; }
  }

  function saveEnabled(value) {
    try { localStorage.setItem(STORAGE_KEY, value ? '1' : '0'); } catch (e) {}
  }

  function loadNum(key, fallback) {
    try {
      const v = parseFloat(localStorage.getItem(key));
      return isFinite(v) ? v : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveNum(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (e) {}
  }

  function getActiveViewId() {
    const view = document.querySelector('.view.active');
    return view ? view.id.replace(/^view-/, '') : '';
  }

  function isPlaygroundActive() {
    const view = document.getElementById('view-playground');
    return !!(view && view.classList.contains('active'));
  }

  function isBottomNavVisible() {
    const el = document.querySelector('.bottom-nav');
    return !!(el && window.getComputedStyle(el).display !== 'none');
  }

  function isMobileHeaderVisible() {
    const el = document.querySelector('.mobile-header');
    return !!(el && window.getComputedStyle(el).display !== 'none');
  }

  // ---------- Growth & scale ----------
  function getSegCount() {
    return BASE_SEGS + SEGS_PER_LEVEL * growth;
  }

  function updateScale() {
    const g = Math.max(0, displayGrowth);
    scale = uiScale * (0.72 + 0.0625 * g);
  }

  function getSegLen() {
    return BASE_SEG_LEN * scale;
  }

  function radiusAt(t) {
    return (15.6 - 13.0 * Math.pow(t, 1.75)) * scale;
  }

  // ---------- Toggle UI ----------
  function updateToggleButtons() {
    const form = getForm(growth);
    document.querySelectorAll('[data-snake-toggle]').forEach(btn => {
      btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      btn.setAttribute('aria-label', (enabled ? 'Python snake companion: on' : 'Python snake companion: off') + ' — ' + form.name + ', level ' + growth + ' of ' + MAX_GROWTH);
      btn.title = (enabled ? 'Turn Py off' : 'Turn Py on') + ' · ' + form.name + ' · Lv ' + growth;
      const text = btn.querySelector('.snake-toggle-text');
      if (text) text.textContent = 'Py · ' + form.short;
      const badge = btn.querySelector('[data-snake-level]');
      if (badge) {
        const floating = btn.classList.contains('snake-icon-btn');
        badge.textContent = floating ? String(growth) : ('Lv ' + growth);
        badge.hidden = growth <= 0;
      }
    });
  }

  // ---------- Editor geometry ----------
  function getEditorRect() {
    if (!isPlaygroundActive()) return null;
    const el = document.querySelector('#view-playground .pg-editor-panel');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 80 || r.height < 80) return null;
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }

  function pointInRect(x, y, r, pad) {
    if (!r) return false;
    const p = pad || 0;
    return x > r.left - p && x < r.right + p && y > r.top - p && y < r.bottom + p;
  }

  // ---------- Bounds & targets ----------
  function getBounds() {
    const bottomReserve = isBottomNavVisible() ? 80 : 14;
    return {
      minX: 16,
      maxX: Math.max(20, W - 16),
      minY: 14,
      maxY: Math.max(20, H - bottomReserve)
    };
  }

  function getTargetBounds() {
    const b = getBounds();
    const header = isMobileHeaderVisible() ? 66 : 0;
    return {
      minX: 24,
      maxX: Math.max(30, W - 24),
      minY: Math.max(26, header + 10),
      maxY: Math.max(40, b.maxY - 14)
    };
  }

  function pickWanderTarget() {
    const b = getTargetBounds();
    const activeView = document.querySelector('.view.active');
    const ed = getEditorRect();
    const candidates = [];
    const head0 = points.length ? points[0] : head;

    const pushPoint = (x, y, weight) => {
      if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) return;
      if (ed && pointInRect(x, y, ed, 16 * scale)) return;
      const d = Math.hypot(x - head0.x, y - head0.y);
      if (d < 90 * scale) return;
      candidates.push({ x, y, weight: weight * (d > 430 * scale ? 0.55 : 1) });
    };

    const addRect = (rect, weight) => {
      if (!rect || rect.width < 34 || rect.height < 16) return;
      if (rect.bottom < 44 || rect.top > H - 12 || rect.right < 8 || rect.left > W - 8) return;
      const topY = rect.top + 5;
      if (topY >= b.minY && topY <= b.maxY) {
        const l = Math.max(rect.left + 18, b.minX);
        const r = Math.min(rect.right - 18, b.maxX);
        if (r > l) pushPoint(l + Math.random() * (r - l), topY, weight);
      }
      const botY = rect.bottom - 5;
      if (botY >= b.minY && botY <= b.maxY) {
        const l = Math.max(rect.left + 18, b.minX);
        const r = Math.min(rect.right - 18, b.maxX);
        if (r > l) pushPoint(l + Math.random() * (r - l), botY, weight * 0.7);
      }
      const rightX = rect.right - 6;
      if (rightX >= b.minX && rightX <= b.maxX) {
        const t = Math.max(rect.top + 14, b.minY);
        const bt = Math.min(rect.bottom - 14, b.maxY);
        if (bt > t) pushPoint(rightX, t + Math.random() * (bt - t), weight * 0.7);
      }
    };

    if (activeView) {
      activeView.querySelectorAll('.hero-card, .panel, .q-card, .prog-card, .mcq-card, .lesson-section, .stage-card, .stat-card')
        .forEach(el => addRect(el.getBoundingClientRect(), 1.8));
      activeView.querySelectorAll('h1, h2, .view-header')
        .forEach(el => addRect(el.getBoundingClientRect(), 1.1));
      activeView.querySelectorAll('.btn, .toc-stage-btn, .toc-topic-btn, .seg-tab')
        .forEach(el => addRect(el.getBoundingClientRect(), 0.65));
    }
    const brand = document.querySelector('.sidebar .brand-mark, .mobile-header .brand-mark');
    if (brand) addRect(brand.getBoundingClientRect(), 0.75);
    const activeNav = document.querySelector('.sidebar .nav-btn.active, .bottom-nav-btn.active');
    if (activeNav) addRect(activeNav.getBoundingClientRect(), 0.65);

    if (!candidates.length) {
      for (let tries = 0; tries < 14; tries++) {
        const x = b.minX + Math.random() * Math.max(1, b.maxX - b.minX);
        const y = b.minY + Math.random() * Math.max(1, b.maxY - b.minY);
        if (!(ed && pointInRect(x, y, ed, 20 * scale))) return { x, y };
      }
      return {
        x: clamp(b.minX + 40 * scale, b.minX, b.maxX),
        y: clamp(b.maxY - 30 * scale, b.minY, b.maxY)
      };
    }

    let total = 0;
    for (const c of candidates) total += c.weight;
    let roll = Math.random() * total;
    for (const c of candidates) {
      roll -= c.weight;
      if (roll <= 0) return { x: c.x, y: c.y };
    }
    const last = candidates[candidates.length - 1];
    return { x: last.x, y: last.y };
  }

  // A quiet spot outside the code editor where Py can wait while the user codes.
  function computeParkSpot(ed) {
    const b = getBounds();
    const gap = 42 * scale + 6;
    const raw = [
      { x: ed.left - gap, y: ed.bottom - 46 * scale },
      { x: ed.right + gap, y: ed.bottom - 40 * scale },
      { x: ed.right + gap, y: ed.top + 74 * scale },
      { x: ed.left - gap, y: ed.top + 58 * scale }
    ];
    const padded = { left: ed.left - 18 * scale, right: ed.right + 18 * scale, top: ed.top - 18 * scale, bottom: ed.bottom + 18 * scale };
    const valid = [];
    for (const c of raw) {
      const x = clamp(c.x, b.minX + 6 * scale, b.maxX - 6 * scale);
      const y = clamp(c.y, b.minY + 8 * scale, b.maxY - 8 * scale);
      if (!pointInRect(x, y, padded, 0)) valid.push({ x, y });
    }
    // No gap beside the editor (narrow phones): tuck Py into the outer gutter
    // at the bottom edge, hugging the screen side so the code area stays clear.
    const pool = valid.length ? valid : [{ x: clamp(b.minX + 6 * scale, b.minX, b.maxX), y: clamp(b.maxY - 20 * scale, b.minY, b.maxY) }];
    let best = pool[0];
    let bestD = Infinity;
    const midY = (ed.top + ed.bottom) / 2;
    for (const c of pool) {
      // Prefer the quiet lower corners; top spots sit over headings and buttons.
      const d = Math.hypot(c.x - head.x, c.y - head.y) + (c.y < midY ? 260 * scale : 0);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  function approachPoint(point, bounds) {
    const ox = 80 * scale;
    const oy = 40 * scale;
    let x = point.x + ox;
    if (x > bounds.maxX - 14) x = point.x - ox;
    let y = point.y + oy;
    if (y > bounds.maxY - 14) y = point.y - oy;
    return {
      x: clamp(x, bounds.minX + 10, bounds.maxX - 10),
      y: clamp(y, bounds.minY + 10, bounds.maxY - 10)
    };
  }

  function nextTip() {
    if (!tipBag.length) {
      tipBag = TIPS.slice();
      for (let i = tipBag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = tipBag[i];
        tipBag[i] = tipBag[j];
        tipBag[j] = tmp;
      }
    }
    return tipBag.pop();
  }

  // ---------- Watch targets (user's work) ----------
  function updateCaretPoint() {
    const now = performance.now();
    const active = document.activeElement;
    if (active && active.closest && active.closest('.cm-editor')) {
      const cursor = document.querySelector('.cm-editor .cm-cursor-primary') || document.querySelector('.cm-editor .cm-cursor');
      if (cursor) {
        const r = cursor.getBoundingClientRect();
        if (r.width !== 0 || r.height !== 0 || r.left !== 0 || r.top !== 0) {
          caretPoint = { x: r.left + 2, y: r.top + Math.min(10, Math.max(4, r.height / 2)), until: now + 5000 };
          return;
        }
      }
      const panel = document.querySelector('.pg-editor-panel');
      if (panel) {
        const r = panel.getBoundingClientRect();
        if (r.width > 80) {
          caretPoint = { x: r.left + r.width * 0.55, y: r.top + r.height * 0.4, until: now + 5000 };
          return;
        }
      }
    }
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) {
      const r = active.getBoundingClientRect();
      if (r.width > 20 && r.height > 8) {
        caretPoint = { x: r.left + Math.min(r.width * 0.5, 220), y: r.top + r.height * 0.5, until: now + 3000 };
        return;
      }
    }
    caretPoint = null;
  }

  function getWatchReference(now) {
    const active = document.activeElement;
    if (active && active.closest && active.closest('.cm-editor')) {
      if (caretPoint && caretPoint.until > now) return caretPoint;
      const panel = document.querySelector('.pg-editor-panel');
      if (panel) {
        const r = panel.getBoundingClientRect();
        if (r.width > 80) return { x: r.left + r.width * 0.55, y: r.top + r.height * 0.4 };
      }
      return null;
    }
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) {
      const r = active.getBoundingClientRect();
      if (r.width > 20 && r.height > 8) {
        return { x: r.left + Math.min(r.width * 0.55, 260), y: r.top + r.height * 0.5 };
      }
    }
    if (typingUntil > now) {
      if (caretPoint && caretPoint.until > now) return caretPoint;
      const activeView = document.querySelector('.view.active');
      if (activeView) {
        const panel = activeView.querySelector('.pg-editor-panel, .lesson-detail, .key-form') || activeView.querySelector('.panel');
        if (panel) {
          const r = panel.getBoundingClientRect();
          if (r.width > 80) return { x: r.left + r.width * 0.55, y: Math.max(r.top + 60, H * 0.35) };
        }
      }
    }
    return null;
  }

  function getRunWatchPoint() {
    if (runState === 'input') {
      const field = document.getElementById('consoleInputField');
      if (field) {
        const r = field.getBoundingClientRect();
        if (r.width > 20) return { x: r.left + r.width * 0.6, y: r.top + r.height * 0.5 };
      }
    }
    const consoleEl = document.getElementById('consoleOutput') || document.querySelector('#view-playground .pg-output-panel');
    if (consoleEl) {
      const r = consoleEl.getBoundingClientRect();
      if (r.width > 40 && r.height > 20) {
        return { x: r.left + r.width * 0.5, y: r.top + Math.min(r.height * 0.4, 180) };
      }
    }
    return { x: W * 0.6, y: H * 0.45 };
  }

  function getGazePoint(now) {
    if (celebrate && celebrate.phase === 'circle') return { x: celebrate.cx, y: celebrate.cy };
    if (typingUntil > now && caretPoint && caretPoint.until > now) return caretPoint;
    if (mode === 'watch') {
      const ref = getWatchReference(now);
      if (ref) return ref;
    }
    if (mode === 'work' && (runState === 'running' || runState === 'input')) return getRunWatchPoint();
    if (reaction && reaction.kind === 'pounce' && now < reaction.until) return { x: reaction.anchorX, y: reaction.anchorY };
    if (pointer.inside && pointer.hasPos) return { x: pointer.x, y: pointer.y };
    if (mode === 'wander' && wander.target) return wander.target;
    if (mode === 'park') {
      const ed = getEditorRect();
      if (ed) return { x: ed.left + ed.width * 0.5 + Math.sin(now * 0.0007) * 20, y: ed.top + ed.height * 0.35 };
    }
    return null;
  }

  // ---------- Speech bubble ----------
  function measureBubble() {
    if (!bubbleEl) return;
    bubble.width = bubbleEl.offsetWidth;
    bubble.height = bubbleEl.offsetHeight;
  }

  function updateBubblePosition() {
    if (!bubbleEl || !bubble.width || !bubble.height) return;
    const now = performance.now();
    const pad = 8;
    let p = points.length ? points[0] : head;
    if (celebrate && celebrate.phase === 'circle') p = { x: celebrate.cx, y: celebrate.cy };
    else if (celebrate && celebrate.phase === 'park' && celebrate.spot) p = celebrate.gate || celebrate.spot;
    else if (reaction && reaction.kind === 'happy' && now < reaction.until && reaction.anchorX != null) {
      p = { x: reaction.anchorX, y: reaction.anchorY };
    }
    let left = p.x - bubble.width / 2;
    left = clamp(left, pad, Math.max(pad, W - bubble.width - pad));
    let top = p.y - bubble.height - 32 * scale;
    let below = false;
    if (top < pad) {
      below = true;
      top = p.y + 34 * scale;
    }
    const maxTop = Math.max(pad, H - bubble.height - pad - (isBottomNavVisible() ? 68 : 0));
    top = clamp(top, pad, maxTop);
    bubbleEl.style.left = Math.round(left) + 'px';
    bubbleEl.style.top = Math.round(top) + 'px';
    const arrowX = clamp(p.x - left, 18, Math.max(18, bubble.width - 18));
    bubbleEl.style.setProperty('--snake-arrow-x', Math.round(arrowX) + 'px');
    bubbleEl.classList.toggle('below', below);
  }

  function say(text, opts) {
    if (!enabled || !bubbleEl || !text) return false;
    opts = opts || {};
    const now = performance.now();
    if (now - lastBubbleAt < (opts.force ? 380 : 1100)) return false;
    bubble.text = String(text);
    bubble.until = now + (opts.duration || 3200);
    lastBubbleAt = now;
    bubbleEl.textContent = bubble.text;
    bubbleEl.classList.add('is-visible');
    measureBubble();
    updateBubblePosition();
    return true;
  }

  function hideBubble() {
    bubble.until = 0;
    if (bubbleEl) bubbleEl.classList.remove('is-visible');
  }

  function maybeAmbientTip(now) {
    if (!enabled || now - lastAmbientTipAt < 24000 || bubble.until > now) return;
    lastAmbientTipAt = now;
    say(nextTip(), { duration: 3600 });
  }

  // ---------- Particles ----------
  function pushParticle(p) {
    particles.push(p);
    if (particles.length > 160) particles.splice(0, particles.length - 160);
  }

  function spawnSpark(x, y, color) {
    const life = 0.55 + Math.random() * 0.45;
    pushParticle({
      kind: 'spark',
      x,
      y,
      vx: (Math.random() - 0.5) * 140,
      vy: -30 - Math.random() * 110,
      gravity: 210,
      life,
      maxLife: life,
      size: (2.6 + Math.random() * 3.6) * scale,
      color: color || pal.sparkA,
      rot: Math.random() * TAU,
      vr: (Math.random() - 0.5) * 12
    });
  }

  function spawnHeart(x, y) {
    const life = 0.95 + Math.random() * 0.5;
    pushParticle({
      kind: 'heart',
      x: x + (Math.random() - 0.5) * 22 * scale,
      y: y - 10 * scale,
      vx: (Math.random() - 0.5) * 42,
      vy: -36 - Math.random() * 44,
      gravity: 12,
      life,
      maxLife: life,
      size: (8 + Math.random() * 4) * scale,
      color: Math.random() < 0.6 ? pal.blush : pal.sparkA,
      seed: Math.random() * 10,
      rot: 0,
      vr: 0
    });
  }

  function spawnZ() {
    const p = points.length ? points[0] : head;
    const life = 1.7;
    pushParticle({
      kind: 'z',
      x: p.x + 10 * scale + (Math.random() - 0.5) * 14 * scale,
      y: p.y - 22 * scale,
      vx: 7 + Math.random() * 5,
      vy: -20,
      gravity: 0,
      life,
      maxLife: life,
      size: (10 + Math.random() * 4) * scale,
      color: pal.sparkB,
      rot: 0,
      vr: 0
    });
  }

  function spawnRing(x, y, color, size, grow) {
    pushParticle({
      kind: 'ring',
      x,
      y,
      vx: 0,
      vy: 0,
      gravity: 0,
      life: 0.62,
      maxLife: 0.62,
      size: size || 6 * scale,
      grow: grow == null ? 26 * scale : grow,
      color: color || pal.ring,
      rot: 0,
      vr: 0
    });
  }

  function spawnConfetti(x, y) {
    const life = 0.9 + Math.random() * 0.6;
    pushParticle({
      kind: 'confetti',
      x: x + (Math.random() - 0.5) * 14 * scale,
      y: y + (Math.random() - 0.5) * 10 * scale,
      vx: (Math.random() - 0.5) * 260,
      vy: -110 - Math.random() * 200,
      gravity: 470,
      life,
      maxLife: life,
      size: (3.6 + Math.random() * 2.6) * scale,
      color: pick([pal.sparkA, pal.sparkB, pal.ring, pal.markLight, '#ffffff']),
      seed: Math.random() * 10,
      rot: Math.random() * TAU,
      vr: (Math.random() - 0.5) * 17
    });
  }

  function updateParticles(dt) {
    const drag = Math.max(0, 1 - 2.0 * dt);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ring') continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= drag;
      p.vy = p.vy * drag + (p.gravity || 0) * dt;
      if (p.kind === 'heart') p.vx += Math.sin((p.life + p.seed) * 6) * 14 * dt;
      p.rot += (p.vr || 0) * dt;
    }
  }

  // ---------- App references captured at load ----------
  const initialAppStateRef = window.PyAppState || null;

  // ---------- Skins & rare shades ----------
  function setSkin(key, opts) {
    opts = opts || {};
    if (!SKINS[key]) return false;
    const now = performance.now();
    const prev = pal;
    skinKey = key;
    if (opts.shimmer === false) {
      skinFx = null;
      pal = SKINS[key];
    } else {
      skinFx = { from: prev, started: now, dur: opts.dur || 900 };
    }
    try {
      if (key === 'sunshine') sessionStorage.removeItem(SHADE_SESSION_KEY);
      else if (SKINS[key].rare) sessionStorage.setItem(SHADE_SESSION_KEY, key);
    } catch (e) {}
    if (opts.announce !== false && enabled) {
      if (key === 'sunshine') {
        say('Back to my classic Sunshine scales!', { force: !!opts.force, duration: 2800 });
      } else {
        say('New scales! I am in ' + SKINS[key].name + ' shade now.', { force: !!opts.force, duration: 3400 });
      }
    }
    return true;
  }

  function updateSkin(now) {
    if (!skinFx) return;
    const t = clamp((now - skinFx.started) / skinFx.dur, 0, 1);
    pal = blendSkin(skinFx.from, SKINS[skinKey] || SKINS.sunshine, easeInOutCubic(t));
    if (t >= 1) {
      pal = SKINS[skinKey] || SKINS.sunshine;
      skinFx = null;
    }
  }

  function triggerRareShade(key, now) {
    if (!SKINS[key] || !SKINS[key].rare) return;
    shadeTriggered = true;
    shadeAt = 0;
    setSkin(key, { shimmer: true, announce: true, force: true, dur: 1100 });
    if (reduced) return;
    for (let i = 0; i < 12; i++) {
      spawnSpark(head.x + (Math.random() - 0.5) * 42 * scale, head.y + (Math.random() - 0.5) * 38 * scale, i % 2 ? pal.sparkA : pal.sparkB);
    }
    spawnRing(head.x, head.y, SKINS[key].ring, 8 * scale, 46 * scale);
  }

  function updatePlaytime(dt, now) {
    playMs += dt * 1000;
    if (now - lastPlaySave > 4000) {
      lastPlaySave = now;
      saveNum(PLAY_MS_KEY, Math.round(playMs));
    }
    if (!shadeChecked && playMs >= PLAY_BEFORE_SHADE_MS) {
      shadeChecked = true;
      if (Math.random() < SHADE_CHANCE) {
        const options = RARE_SKINS.filter(k => k !== skinKey);
        shadePlanKey = pick(options);
        shadeAt = now + 14000 + Math.random() * 42000;
      }
    }
    if (shadeAt && !shadeTriggered && now >= shadeAt) {
      if (!evolution && !celebrate && !reaction && !document.hidden) {
        triggerRareShade(shadePlanKey, now);
      } else {
        shadeAt = now + 3500;
      }
    }
  }

  function initShade() {
    let saved = null;
    try { saved = sessionStorage.getItem(SHADE_SESSION_KEY); } catch (e) {}
    if (saved && SKINS[saved] && SKINS[saved].rare) {
      skinKey = saved;
      pal = SKINS[saved];
      skinFx = null;
      shadeTriggered = true;
      shadeChecked = true;
      shadeAt = 0;
    } else {
      skinKey = 'sunshine';
      pal = SKINS.sunshine;
      skinFx = null;
      shadeTriggered = false;
      shadeChecked = false;
      shadeAt = 0;
    }
  }

  // ---------- Lesson progress & evolution ----------
  function computeLessonsDone() {
    if (!lessonsData || !lessonsData.length) return null;
    const st = window.PyAppState || {};
    const done = st.completedTopics || [];
    let count = 0;
    for (const ch of lessonsData) {
      const topics = ch.topics || [];
      if (topics.length && topics.every(t => done.indexOf(t.id) !== -1)) count++;
    }
    return clamp(count, 0, MAX_GROWTH);
  }

  function fetchLessons() {
    const started = performance.now();
    const tryStart = () => {
      let cur = null;
      try {
        cur = window.PyApp && window.PyApp.getCurriculum ? window.PyApp.getCurriculum() : null;
      } catch (e) {}
      const hasCur = !!(cur && Array.isArray(cur.lessons) && cur.lessons.length);
      const stateReady = !initialAppStateRef || (window.PyAppState && window.PyAppState !== initialAppStateRef);
      if (hasCur && stateReady) {
        lessonsData = cur.lessons;
        evaluateProgress(false);
        return;
      }
      if (performance.now() - started > 3200) {
        if (hasCur) {
          lessonsData = cur.lessons;
          evaluateProgress(false);
          return;
        }
        fetch('/api/curriculum')
          .then(r => (r.ok ? r.json() : Promise.reject(new Error('bad status'))))
          .then(data => {
            lessonsData = Array.isArray(data) ? data : (data && data.lessons) || [];
            evaluateProgress(false);
          })
          .catch(() => {});
        return;
      }
      window.setTimeout(tryStart, 90);
    };
    tryStart();
  }

  function applyGrowth(count) {
    growth = clamp(count, 0, MAX_GROWTH);
    const want = getSegCount();
    if (points.length) {
      const b = getBounds();
      const segLen = getSegLen();
      while (points.length < want) {
        const last = points[points.length - 1];
        const before = points[points.length - 2] || {
          x: last.x - Math.cos(head.angle) * segLen,
          y: last.y - Math.sin(head.angle) * segLen
        };
        let dx = last.x - before.x;
        let dy = last.y - before.y;
        const l = Math.hypot(dx, dy) || 1;
        dx /= l;
        dy /= l;
        points.push({
          x: clamp(last.x + dx * segLen, b.minX, b.maxX),
          y: clamp(last.y + dy * segLen, b.minY, b.maxY)
        });
      }
      if (points.length > want) points.length = want;
    }
    saveNum(GROWTH_CACHE_KEY, growth);
    updateToggleButtons();
  }

  function evaluateProgress(animate) {
    const count = computeLessonsDone();
    if (count === null) return;
    if (!progressResolved) {
      progressResolved = true;
      applyGrowth(count);
      displayGrowth = count;
      updateScale();
      return;
    }
    if (count > growth) {
      const prev = growth;
      applyGrowth(count);
      if (animate !== false && !reduced) {
        if (evolution) {
          evolution.to = count;
        } else if (celebrate && celebrate.phase === 'circle') {
          pendingEvolution = { from: prev, to: count };
        } else {
          startEvolution(prev, count);
        }
      } else {
        displayGrowth = count;
        pendingEvolution = null;
        updateScale();
      }
    } else if (count < growth) {
      applyGrowth(count);
      displayGrowth = count;
      evolution = null;
      pendingEvolution = null;
      updateScale();
    }
  }

  function scheduleProgressCheck() {
    if (progressTimer) window.clearTimeout(progressTimer);
    progressTimer = window.setTimeout(() => {
      progressTimer = 0;
      evaluateProgress(true);
    }, 130);
  }

  function startEvolution(from, to) {
    const now = performance.now();
    const fromF = Math.max(0, from);
    const toF = Math.max(0, to);
    evolution = {
      started: now,
      until: now + EVOLVE_MS,
      from: fromF,
      to: toF,
      rings: 0,
      lastEmit: 0
    };
    displayGrowth = fromF;
    updateScale();
    reaction = null;
    if (!reduced) {
      for (let i = 0; i < 14; i++) {
        spawnSpark(head.x + (Math.random() - 0.5) * 40 * scale, head.y + (Math.random() - 0.5) * 36 * scale, i % 2 ? pal.sparkA : pal.sparkB);
      }
      for (let i = 0; i < 10; i++) spawnConfetti(head.x, head.y - 6 * scale);
    }
    const line = toF - fromF > 1
      ? 'Level ' + toF + '! ' + getForm(toF).name + ' unlocked — look at me!'
      : (EVOLVE_LINES[toF] || ('Level ' + toF + '! I grew bigger!'));
    say(line, { force: true, duration: 4200 });
  }

  function updateEvolution(now) {
    if (!evolution) return;
    const ev = evolution;
    const t = clamp((now - ev.started) / EVOLVE_MS, 0, 1);
    const eased = easeOutBack(t);
    displayGrowth = ev.from + (ev.to - ev.from) * eased;
    updateScale();
    const ringTimes = [0, 520, 1080];
    while (ev.rings < ringTimes.length && now - ev.started >= ringTimes[ev.rings]) {
      const idx = ev.rings++;
      const p = points.length ? points[0] : head;
      spawnRing(p.x, p.y, idx % 2 ? pal.sparkB : pal.ring, (7 + idx * 2) * scale, (58 + idx * 20) * scale);
      spawnRing(p.x, p.y, pal.sparkA, 4 * scale, (36 + idx * 14) * scale);
    }
    if (now - ev.lastEmit > 65 && t < 0.86) {
      ev.lastEmit = now;
      const p = points.length ? points[0] : head;
      for (let k = 0; k < 3; k++) {
        spawnSpark(p.x + (Math.random() - 0.5) * 64 * scale, p.y + (Math.random() - 0.5) * 56 * scale, Math.random() < 0.5 ? pal.sparkA : pal.sparkB);
      }
      if (Math.random() < 0.75) spawnConfetti(p.x, p.y - 8 * scale);
      if (Math.random() < 0.22) spawnHeart(p.x, p.y);
    }
    if (t >= 1) finishEvolution(now);
  }

  function finishEvolution(now) {
    evolution = null;
    displayGrowth = growth;
    updateScale();
    const count = computeLessonsDone();
    if (count !== null && count > growth) {
      evaluateProgress(true);
      return;
    }
    if (celebrate && celebrate.phase === 'wait') startPark(now);
  }

  // ---------- Celebrate: circle the cursor, then park outside the editor ----------
  function startCelebrate(kind, text) {
    if (!enabled) return;
    if (reduced) {
      if (text) say(text, { force: true });
      return;
    }
    const now = performance.now();
    const usePointer = pointer.inside && pointer.hasPos;
    const cx = usePointer ? pointer.x : (lastClick ? lastClick.x : head.x);
    const cy = usePointer ? pointer.y : (lastClick ? lastClick.y : head.y);
    reaction = null;
    celebrate = {
      kind: kind,
      phase: 'circle',
      started: now,
      phaseStart: now,
      cx: cx,
      cy: cy,
      angle: Math.random() * TAU,
      dir: Math.random() < 0.5 ? 1 : -1,
      loops: 0,
      arrived: false,
      prevAngle: 0,
      loopsTarget: kind === 'exercise' ? 2 : 1.5,
      spot: null
    };
    if (text) say(text, { force: true, duration: 3200 });
  }

  function endCircle(now) {
    if (!celebrate) return;
    if (pendingEvolution) {
      const pe = pendingEvolution;
      pendingEvolution = null;
      celebrate.phase = 'wait';
      celebrate.phaseStart = now;
      startEvolution(pe.from, pe.to);
      return;
    }
    startPark(now);
  }

  function startPark(now) {
    if (!celebrate) return;
    const ed = reduced ? null : getEditorRect();
    if (!ed) {
      celebrate = null;
      return;
    }
    const spot = computeParkSpot(ed);
    // If any part of Py is over the editor, first exit sideways to a gate and
    // glide along the outside edge so the trailing body ends up clear of it.
    const bodyLen = Math.max(0, points.length - 1) * getSegLen();
    const headPad = radiusAt(0) + 16 * scale;
    const bodyOverEditor =
      pointInRect(head.x, head.y, ed, headPad) ||
      points.some(pt => pointInRect(pt.x, pt.y, ed, 4));
    let gate = null;
    if (bodyOverEditor) {
      const b = getBounds();
      const leg = bodyLen + 26 * scale;
      const nearTop = spot.y < (ed.top + ed.bottom) / 2;
      const gy = clamp(nearTop ? spot.y + leg : spot.y - leg, b.minY + 10 * scale, b.maxY - 10 * scale);
      if (Math.abs(gy - spot.y) > 30 * scale) gate = { x: spot.x, y: gy };
    }
    celebrate.phase = 'park';
    celebrate.phaseStart = now;
    celebrate.spot = spot;
    celebrate.gate = gate;
    avoid.spot = spot;
    avoid.until = now + AVOID_MS;
  }

  function clearAvoid() {
    avoid.until = 0;
    avoid.spot = null;
  }

  // ---------- Reactions ----------
  function react(kind, text, opts) {
    if (!enabled) return;
    opts = opts || {};
    const now = performance.now();
    lastActivity = now;
    if (kind === 'happy') {
      reaction = {
        kind: 'happy',
        started: now,
        until: now + 1050,
        anchorX: head.x,
        anchorY: head.y,
        spin: Math.random() * TAU,
        dir: Math.random() < 0.5 ? 1 : -1
      };
      if (!reduced) {
        for (let i = 0; i < 7; i++) {
          spawnSpark(
            head.x + (Math.random() - 0.5) * 26 * scale,
            head.y + (Math.random() - 0.5) * 22 * scale,
            i % 2 ? pal.sparkA : pal.sparkB
          );
        }
        spawnHeart(head.x, head.y);
        spawnHeart(head.x, head.y);
      }
    } else if (kind === 'worry') {
      reaction = { kind: 'worry', started: now, until: now + 1400 };
      blink.next = now + 1500;
    } else if (kind === 'pounce') {
      reaction = {
        kind: 'pounce',
        started: now,
        until: now + 560,
        anchorX: opts.x,
        anchorY: opts.y
      };
    }
    if (text) say(text, { force: !!opts.force, duration: opts.bubbleDuration || 3600 });
  }

  function pounceAt(x, y) {
    if (!enabled || evolution) return;
    if (celebrate) celebrate = null;
    const now = performance.now();
    if (!reduced) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + Math.random() * 0.5;
        const sp = (55 + Math.random() * 120) * scale;
        const life = 0.5 + Math.random() * 0.35;
        pushParticle({
          kind: 'spark',
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 26,
          gravity: 190,
          life,
          maxLife: life,
          size: (2.6 + Math.random() * 3) * scale,
          color: i % 2 ? pal.sparkA : pal.sparkB,
          rot: Math.random() * TAU,
          vr: (Math.random() - 0.5) * 11
        });
      }
      pushParticle({ kind: 'ring', x, y, vx: 0, vy: 0, gravity: 0, life: 0.42, maxLife: 0.42, size: 6 * scale, grow: 24 * scale, color: pal.ring, rot: 0, vr: 0 });
    }
    if (reduced) return;
    reaction = { kind: 'pounce', started: now, until: now + 560, anchorX: x, anchorY: y };
    lastActivity = now;
  }

  // ---------- App hooks: toasts, runs, views ----------
  function handleToast(text, type) {
    if (!enabled || !text) return;
    const msg = String(text).trim();
    const low = msg.toLowerCase();
    const errorLike = type === 'error' || low.includes('could not') || low.includes('failed') || low.includes('network error');
    if (errorLike) {
      react('worry', 'Hmm, that did not work. Give it another try!', { force: true });
      return;
    }
    if (low.includes('exercise marked completed')) {
      startCelebrate('exercise', pick(['Boom! Next challenge unlocked.', 'Exercise solved! Sssmart.', 'That code bit the dust!']));
      scheduleProgressCheck();
    } else if (low.startsWith('quiz saved')) {
      startCelebrate('quiz', pick(['Quiz done! Sssmart work.', 'Quiz crushed! Nice one.']));
    } else if (low.includes('topic marked completed')) {
      startCelebrate('topic', pick(['Topic complete! Ssspectacular.', 'Yesss! One topic down.', 'You are on a roll — keep slithering!']));
      scheduleProgressCheck();
    } else if (low.includes('topic moved back')) {
      react('happy', 'No rush. We can revisit it!', { force: true });
      scheduleProgressCheck();
    } else if (low.includes('exercise moved back')) {
      react('happy', 'Back to practice. You got this!', { force: true });
    } else if (low.startsWith('saved')) {
      react('happy', 'Sssaved! Nice work.', { force: true });
    } else if (low.includes('restored')) {
      react('happy', 'Restored and ready to go!', { force: true });
    } else if (low.includes('deleted')) {
      react('happy', 'Poof! All tidy.', { force: true });
    }
  }

  function hookToasts() {
    const toast = window.PyToast;
    if (!toast || toast.__pySnakeHooked) return;
    ['show', 'success', 'error', 'info'].forEach(name => {
      const original = toast[name];
      if (typeof original !== 'function') return;
      toast[name] = function () {
        try {
          const args = Array.prototype.slice.call(arguments);
          const type = name === 'show' ? (args[1] || 'info') : name;
          handleToast(String(args[0] == null ? '' : args[0]), type);
        } catch (e) {}
        return original.apply(toast, arguments);
      };
    });
    try { toast.__pySnakeHooked = true; } catch (e) {}
  }

  function handleRunState(status, prev) {
    if (!enabled || status === prev) return;
    const now = performance.now();
    if (status === 'running') {
      lastActivity = now;
      clearAvoid();
      if (celebrate && celebrate.phase === 'park') celebrate = null;
    } else if (status === 'done') {
      react('happy', pick(['Sssuccess! It ran clean.', 'Woohoo! Look at that output.', 'No errors! Sssuperb.']), { force: true });
    } else if (status === 'error') {
      react('worry', 'Red text? Read the last line first.', { force: true });
    } else if (status === 'input') {
      lastActivity = now;
      say('Type your input below. I am watching!', { duration: 2400 });
    }
  }

  function bindRunObserver() {
    const el = document.getElementById('pgRunStatus');
    if (!el) return;
    runState = el.dataset.status || 'ready';
    if (!window.MutationObserver) return;
    const mo = new MutationObserver(() => {
      const next = el.dataset.status || '';
      if (next === runState) return;
      const prev = runState;
      runState = next;
      handleRunState(next, prev);
    });
    mo.observe(el, { attributes: true, attributeFilter: ['data-status'], childList: true, characterData: true, subtree: true });
  }

  function handleViewChange(viewId) {
    const now = performance.now();
    lastActivity = now;
    typingUntil = 0;
    caretPoint = null;
    reaction = null;
    const queuedEvolution = pendingEvolution;
    celebrate = null;
    pendingEvolution = null;
    if (queuedEvolution) {
      // Settle a queued growth spurt right away; the view line takes priority.
      displayGrowth = growth;
      updateScale();
    }
    wander.target = null;
    wander.lingerUntil = 0;
    clearAvoid();
    if (!enabled) return;
    const lines = VIEW_LINES[viewId];
    if (lines && lines.length) say(pick(lines), { duration: 3300 });
    scheduleProgressCheck();
  }

  function bindViewObserver() {
    const views = document.querySelectorAll('.view');
    const active = document.querySelector('.view.active');
    lastViewId = active ? active.id : '';
    if (!window.MutationObserver) return;
    views.forEach(v => {
      const mo = new MutationObserver(() => {
        if (!v.classList.contains('active')) return;
        if (lastViewId === v.id) return;
        lastViewId = v.id;
        handleViewChange(v.id.replace(/^view-/, ''));
      });
      mo.observe(v, { attributes: true, attributeFilter: ['class'] });
    });
  }

  // ---------- Events ----------
  function isBlockedTarget(target) {
    if (!target || !target.closest) return false;
    return !!target.closest('.modal-backdrop, .drawer-backdrop, .ai-drawer, .ai-fab, [data-snake-toggle]');
  }

  function onPointerMove(e) {
    if (!enabled) return;
    const now = performance.now();
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.inside = true;
    pointer.hasPos = true;
    pointer.lastMove = now;
    lastActivity = now;
  }

  function onPointerDown(e) {
    if (!enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isBlockedTarget(e.target)) return;
    const now = performance.now();
    const x = e.clientX;
    const y = e.clientY;
    pointer.x = x;
    pointer.y = y;
    pointer.inside = true;
    pointer.hasPos = true;
    pointer.lastMove = now;
    lastActivity = now;
    lastClick = { x: x, y: y, at: now };

    const ed = getEditorRect();
    const avoiding = !!(ed && now < avoid.until);
    // While Py is giving the editor space, clicks inside the code do not pull it back in.
    if (avoiding && pointInRect(x, y, ed, 2)) return;

    // Boop! A click on Py's head tickles it.
    if (!evolution && Math.hypot(head.x - x, head.y - y) < 32 * scale) {
      if (now - lastBoopAt > 1500) {
        lastBoopAt = now;
        react('happy', pick(['Boop! Hehe.', 'Eep! That tickles.', 'Boop back at you!', 'Hehe, hi there!']), { force: true, bubbleDuration: 2200 });
        if (!reduced) {
          for (let i = 0; i < 5; i++) spawnHeart(head.x, head.y - 8 * scale);
        }
      }
      return;
    }

    pounceAt(x, y);
  }

  function noteTyping(target) {
    if (!enabled || !target) return;
    const editable =
      (target.closest && target.closest('.cm-editor')) ||
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable;
    if (!editable) return;
    const now = performance.now();
    lastActivity = now;
    typingUntil = now + 2600;
    updateCaretPoint();
    tongue.next = Math.min(tongue.next, now + 120);
  }

  function onKeyDown(e) {
    const k = e.key;
    const textKey = k && (k.length === 1 || k === 'Backspace' || k === 'Delete' || k === 'Enter');
    if (!textKey || e.ctrlKey || e.metaKey || e.altKey) return;
    noteTyping(e.target);
  }

  function onInput(e) {
    noteTyping(e.target);
  }

  function onScroll() {
    if (!enabled) return;
    lastActivity = performance.now();
    if (mode === 'wander') {
      wander.target = null;
      wander.lingerUntil = 0;
    }
  }

  function onResize() {
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resizeTimer = 0;
      resize();
    }, 80);
  }

  function onVisibilityChange() {
    if (document.hidden) {
      saveNum(PLAY_MS_KEY, Math.round(playMs));
      stopLoop();
    } else if (enabled) {
      lastTs = 0;
      startLoop();
    }
  }

  function onPageHide() {
    saveNum(PLAY_MS_KEY, Math.round(playMs));
  }

  function onReduceMotionChange(e) {
    reduced = !!e.matches;
    if (reduced) {
      particles.length = 0;
      if (evolution) {
        evolution = null;
        displayGrowth = growth;
        updateScale();
      }
      if (celebrate) {
        celebrate = null;
        pendingEvolution = null;
        displayGrowth = growth;
        updateScale();
      }
    }
  }

  function bindEvents() {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('input', onInput, true);
    window.addEventListener('keyup', () => {
      if (typingUntil > performance.now()) updateCaretPoint();
    }, true);
    document.addEventListener('selectionchange', () => {
      if (typingUntil > performance.now()) updateCaretPoint();
    });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    if (document.documentElement.addEventListener) {
      document.documentElement.addEventListener('pointerleave', () => { pointer.inside = false; }, { passive: true });
    }
    window.addEventListener('blur', () => { pointer.inside = false; });
    if (reduceMotionQuery) {
      if (reduceMotionQuery.addEventListener) reduceMotionQuery.addEventListener('change', onReduceMotionChange);
      else if (reduceMotionQuery.addListener) reduceMotionQuery.addListener(onReduceMotionChange);
    }
    document.querySelectorAll('[data-snake-toggle]').forEach(btn => {
      btn.addEventListener('click', () => setEnabled(!enabled));
    });
  }

  // ---------- Intent: what should the snake do right now? ----------
  function updateIntent(now, dt) {
    const bounds = getBounds();

    // 1. Evolution: hold still and glow.
    if (evolution) {
      mode = 'evolve';
      expression = 'happy';
      target.x = head.x;
      target.y = head.y;
      return;
    }

    // 2. Celebration: circle the cursor, then park outside the editor.
    if (celebrate) {
      if (celebrate.phase === 'circle') {
        if (pointer.inside && pointer.hasPos) {
          celebrate.cx = lerp(celebrate.cx, pointer.x, Math.min(1, dt * 14));
          celebrate.cy = lerp(celebrate.cy, pointer.y, Math.min(1, dt * 14));
        }
        const delta = celebrate.dir * 7.2 * dt;
        celebrate.angle += delta;
        const rx = 44 * scale;
        const ry = 33 * scale;
        target.x = clamp(celebrate.cx + Math.cos(celebrate.angle) * rx, bounds.minX + 6, bounds.maxX - 6);
        target.y = clamp(celebrate.cy + Math.sin(celebrate.angle) * ry, bounds.minY + 6, bounds.maxY - 6);
        mode = 'celebrate';
        expression = 'happy';

        // Only count loops once Py has actually reached the cursor's orbit.
        const hdx = head.x - celebrate.cx;
        const hdy = head.y - celebrate.cy;
        const hd = Math.hypot(hdx, hdy);
        if (!celebrate.arrived) {
          if (hd < 94 * scale) {
            celebrate.arrived = true;
            celebrate.prevAngle = Math.atan2(hdy, hdx);
          }
        } else if (hd < 160 * scale) {
          const ang = Math.atan2(hdy, hdx);
          celebrate.loops += Math.abs(normAngle(ang - celebrate.prevAngle)) / TAU;
          celebrate.prevAngle = ang;
        }
        if (!reduced) {
          if (Math.random() < dt * 20) {
            spawnSpark(
              celebrate.cx + (Math.random() - 0.5) * 62 * scale,
              celebrate.cy + (Math.random() - 0.5) * 48 * scale,
              Math.random() < 0.5 ? pal.sparkA : pal.sparkB
            );
          }
          if (Math.random() < dt * 4.5) spawnHeart(celebrate.cx, celebrate.cy);
        }
        if ((celebrate.arrived && celebrate.loops >= celebrate.loopsTarget) || now - celebrate.phaseStart > 5600) endCircle(now);
        return;
      }
      if (celebrate.phase === 'park' && celebrate.spot) {
        mode = 'park';
        expression = 'normal';
        if (celebrate.gate) {
          target.x = celebrate.gate.x;
          target.y = celebrate.gate.y;
          const dg = Math.hypot(celebrate.gate.x - head.x, celebrate.gate.y - head.y);
          if (dg < 22 * scale) celebrate.gate = null;
          return;
        }
        const spot = celebrate.spot;
        target.x = spot.x;
        target.y = spot.y;
        const d = Math.hypot(spot.x - head.x, spot.y - head.y);
        if ((d < 16 * scale && head.speed < 220 * scale) || now - celebrate.phaseStart > 6500) {
          avoid.spot = { x: spot.x, y: spot.y };
          avoid.until = now + AVOID_MS;
          celebrate = null;
          say(pick(PARK_LINES), { force: true, duration: 3400 });
        }
        return;
      }
      // Waiting for the evolution animation to finish.
      if (!evolution) {
        if (pendingEvolution) {
          const pe = pendingEvolution;
          pendingEvolution = null;
          startEvolution(pe.from, pe.to);
        } else {
          startPark(now);
          return;
        }
      }
      target.x = head.x;
      target.y = head.y;
      return;
    }

    // 3. Active reaction takes priority.
    if (reaction) {
      if (now >= reaction.until) {
        reaction = null;
      } else if (reaction.kind === 'happy') {
        const elapsed = (now - reaction.started) / 1000;
        const spin = reaction.spin + elapsed * 9.2 * (reaction.dir || 1);
        target.x = clamp(reaction.anchorX + Math.cos(spin) * 23 * scale, bounds.minX + 8, bounds.maxX - 8);
        target.y = clamp(reaction.anchorY + Math.sin(spin) * 17 * scale, bounds.minY + 8, bounds.maxY - 8);
        mode = 'react';
        expression = 'happy';
        if (!reduced) {
          if (Math.random() < dt * 15) {
            spawnSpark(
              reaction.anchorX + (Math.random() - 0.5) * 46 * scale,
              reaction.anchorY + (Math.random() - 0.5) * 34 * scale,
              Math.random() < 0.5 ? pal.sparkA : pal.sparkB
            );
          }
          if (Math.random() < dt * 3.2) spawnHeart(reaction.anchorX, reaction.anchorY);
        }
        return;
      } else if (reaction.kind === 'pounce') {
        target.x = clamp(reaction.anchorX, bounds.minX + 8, bounds.maxX - 8);
        target.y = clamp(reaction.anchorY, bounds.minY + 8, bounds.maxY - 8);
        mode = 'react';
        expression = 'happy';
        return;
      } else {
        target.x = head.x;
        target.y = head.y;
        mode = 'react';
        expression = 'worry';
        return;
      }
    }

    // 4. Modal or AI drawer open: rest quietly behind the overlay.
    const overlayOpen = !!document.querySelector('.modal-backdrop:not(.hidden), .drawer-backdrop:not(.hidden), .ai-drawer:not(.hidden)');
    if (overlayOpen) {
      mode = 'rest';
      expression = now - lastActivity > 45000 ? 'sleepy' : 'normal';
      target.x = head.x;
      target.y = head.y;
      hideBubble();
      return;
    }

    // 5. Stay out of the editor after finishing a question.
    const ed = getEditorRect();
    const avoiding = !!(ed && now < avoid.until);
    if (ed) {
      if (avoiding && !avoid.spot) avoid.spot = computeParkSpot(ed);
      if (!avoiding) avoid.spot = null;
    } else {
      avoid.spot = null;
    }
    if (avoiding && avoid.spot) {
      target.x = avoid.spot.x;
      target.y = avoid.spot.y;
      mode = 'park';
      const tired = now - lastActivity > 45000;
      expression = tired ? 'sleepy' : 'normal';
      if (tired && now > sleepZAt) {
        spawnZ();
        sleepZAt = now + 1500;
      }
      return;
    }

    // 6. Typing in the editor / a field: perch beside the caret and watch.
    const watchRef = getWatchReference(now);
    if (typingUntil > now && watchRef) {
      mode = 'watch';
      expression = 'focus';
      target = approachPoint(watchRef, bounds);
      return;
    }

    // 7. Code is running: hover near the Output console.
    if ((runState === 'running' || runState === 'input') && isPlaygroundActive()) {
      mode = 'work';
      expression = 'focus';
      target = approachPoint(getRunWatchPoint(), bounds);
      return;
    }

    // 8. Idle for a long while: nap with little floating Zs.
    if (now - lastActivity > 50000) {
      mode = 'sleep';
      expression = 'sleepy';
      target.x = clamp(head.x, bounds.minX + 10, bounds.maxX - 10);
      target.y = clamp(head.y, bounds.minY + 10, bounds.maxY - 10);
      if (now > sleepZAt) {
        spawnZ();
        sleepZAt = now + 1500;
      }
      return;
    }

    // 9. Cursor moved recently: chase it playfully around a small orbit.
    if (pointer.inside && pointer.hasPos && now - pointer.lastMove < 1600) {
      if (mode !== 'chase') {
        pointer.orbitAngle = Math.atan2(head.y - pointer.y, head.x - pointer.x);
      }
      mode = 'chase';
      expression = 'normal';
      const orbitR = (60 + Math.sin(now * 0.0013) * 5) * scale;
      pointer.orbitAngle += dt * 0.85;
      target.x = clamp(pointer.x + Math.cos(pointer.orbitAngle) * orbitR, bounds.minX + 8, bounds.maxX - 8);
      target.y = clamp(pointer.y + Math.sin(pointer.orbitAngle) * orbitR, bounds.minY + 8, bounds.maxY - 8);
      return;
    }

    // 10. Default: wander around visible parts of the page.
    mode = 'wander';
    expression = 'normal';
    if (!wander.target) {
      wander.target = pickWanderTarget();
      wander.lingerUntil = 0;
    }
    const wt = wander.target;
    if (wander.lingerUntil > 0) {
      target.x = head.x;
      target.y = head.y;
      if (now >= wander.lingerUntil) {
        wander.lingerUntil = 0;
        wander.target = pickWanderTarget();
        maybeAmbientTip(now);
      }
      return;
    }
    const d = Math.hypot(wt.x - head.x, wt.y - head.y);
    if (d < 22 * scale) {
      wander.lingerUntil = now + 650 + Math.random() * 1500;
      target.x = head.x;
      target.y = head.y;
      if (Math.random() < 0.55) maybeAmbientTip(now);
    } else {
      target.x = wt.x;
      target.y = wt.y;
    }
  }

  // ---------- Face state ----------
  function updateFace(now) {
    if (now > blink.next) {
      blink.until = now + blink.duration;
      blink.next = now + 2300 + Math.random() * 3600;
    }
    if (expression === 'sleepy') return;
    if (tongue.start < 0 && now > tongue.next) {
      tongue.start = now;
      tongue.duration = 290 + Math.random() * 80;
      const busy = mode === 'chase' || mode === 'watch' || mode === 'work' || mode === 'react' || mode === 'celebrate';
      tongue.next = now + (busy ? 1100 : 2500) + Math.random() * 1500;
    }
    if (tongue.start >= 0 && now > tongue.start + tongue.duration) {
      tongue.start = -1;
    }
  }

  function getTongueAmount(now) {
    if (tongue.start < 0) return 0;
    const t = (now - tongue.start) / tongue.duration;
    if (t < 0 || t > 1) return 0;
    return Math.sin(t * Math.PI);
  }

  // ---------- Movement & body chain ----------
  function moveHead(now, dt) {
    if (!points.length) return;
    const bounds = getBounds();
    const dx = target.x - head.x;
    const dy = target.y - head.y;
    const dist = Math.hypot(dx, dy);
    const desired = dist > 0.6 ? Math.atan2(dy, dx) : head.angle;

    let maxSpeed = 0;
    let turnRate = 1.9;
    let weaveAmp = 0.28;
    let slowDist = 70 * scale;

    if (mode === 'chase') {
      maxSpeed = 255 * scale;
      turnRate = 3.4;
      weaveAmp = 0.34;
      slowDist = 46 * scale;
    } else if (mode === 'watch' || mode === 'work') {
      maxSpeed = 225 * scale;
      turnRate = 2.9;
      weaveAmp = 0.24;
    } else if (mode === 'wander') {
      maxSpeed = 128 * scale;
      turnRate = 1.85;
      weaveAmp = 0.3;
    } else if (mode === 'celebrate') {
      maxSpeed = 430 * scale;
      turnRate = 6.8;
      weaveAmp = 0.05;
      slowDist = 26 * scale;
    } else if (mode === 'park') {
      maxSpeed = 250 * scale;
      turnRate = 5.2;
      weaveAmp = 0.16;
      slowDist = 150 * scale;
    } else if (mode === 'rest' || mode === 'evolve') {
      maxSpeed = 0;
    } else if (mode === 'react') {
      if (reaction && reaction.kind === 'pounce') {
        maxSpeed = 540 * scale;
        turnRate = 6.6;
        weaveAmp = 0.08;
        slowDist = 36 * scale;
      } else if (reaction && reaction.kind === 'happy') {
        maxSpeed = 190 * scale;
        turnRate = 6.4;
        weaveAmp = 0.05;
        slowDist = 40 * scale;
      } else {
        maxSpeed = 0;
      }
    }
    if (reduced) maxSpeed = 0;

    let desiredSpeed = maxSpeed;
    if (maxSpeed > 0) {
      if (dist < 3 * scale) {
        desiredSpeed = 0;
      } else if (dist < slowDist) {
        const floor = mode === 'react' || mode === 'celebrate' ? 0.42 : mode === 'park' ? 0.06 : 0.16;
        desiredSpeed = maxSpeed * Math.max(floor, dist / slowDist);
      }
      if (mode === 'chase' && dist > 200 * scale) {
        desiredSpeed = Math.min(maxSpeed * 1.55, 400 * scale);
      }
      if (mode === 'celebrate' && celebrate) {
        // Dash to the cursor when far away, then settle into a tight orbit.
        const dc = Math.hypot(head.x - celebrate.cx, head.y - celebrate.cy);
        if (dc > 190 * scale) desiredSpeed = Math.max(desiredSpeed, Math.min(780 * scale, maxSpeed * 1.85));
      }
    }

    // Steering
    if (desiredSpeed > 0 && !reduced) {
      const da = normAngle(desired - head.angle);
      const maxTurn = turnRate * dt;
      head.angle = normAngle(head.angle + clamp(da, -maxTurn, maxTurn));
    } else if (!reduced && expression !== 'sleepy' && mode !== 'react' && mode !== 'chase' && mode !== 'evolve' && mode !== 'celebrate') {
      const look = getGazePoint(now);
      if (look) {
        const la = Math.atan2(look.y - head.y, look.x - head.x);
        const ld = normAngle(la - head.angle);
        const maxTurn = 2.4 * dt;
        head.angle = normAngle(head.angle + clamp(ld, -maxTurn, maxTurn));
      }
    }

    // Speed easing
    head.speed += (desiredSpeed - head.speed) * Math.min(1, dt * 9);
    if (desiredSpeed === 0 && head.speed < 3) head.speed = 0;

    if (head.speed > 0) {
      const weaveScale = mode === 'celebrate' ? 0.35 : 1;
      const weave = Math.sin(now * 0.0078) * weaveAmp * weaveScale * Math.min(1, head.speed / (90 * scale));
      const moveAngle = head.angle + weave;
      head.x = clamp(head.x + Math.cos(moveAngle) * head.speed * dt, bounds.minX, bounds.maxX);
      head.y = clamp(head.y + Math.sin(moveAngle) * head.speed * dt, bounds.minY, bounds.maxY);
    }

    // Chain follow: every point trails the previous one at a fixed spacing.
    const segLen = getSegLen();
    if (points.length) {
      points[0].x = head.x;
      points[0].y = head.y;
      for (let i = 1; i < points.length; i++) {
        const prev = points[i - 1];
        const cur = points[i];
        const sdx = cur.x - prev.x;
        const sdy = cur.y - prev.y;
        const d = Math.hypot(sdx, sdy);
        if (d < 0.0001) {
          cur.x = prev.x - Math.cos(head.angle) * segLen;
          cur.y = prev.y - Math.sin(head.angle) * segLen;
        } else {
          cur.x = prev.x + (sdx / d) * segLen;
          cur.y = prev.y + (sdy / d) * segLen;
        }
      }
    }
  }

  function localGaze(now) {
    const g = getGazePoint(now);
    if (!g || !points.length) return { x: 0.4, y: 0 };
    const dx = g.x - points[0].x;
    const dy = g.y - points[0].y;
    const d = Math.hypot(dx, dy);
    if (d < 0.001) return { x: 0.4, y: 0 };
    const cosA = Math.cos(-head.angle);
    const sinA = Math.sin(-head.angle);
    const lx = dx * cosA - dy * sinA;
    const ly = dx * sinA + dy * cosA;
    const amt = clamp(d / 170, 0.35, 1);
    return { x: (lx / d) * amt, y: (ly / d) * amt };
  }

  // ---------- Drawing: shared shapes & particles ----------
  function drawStar4(r, color) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.36;
      const a = (i / 8) * TAU - Math.PI / 2;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawHeartShape(color) {
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.bezierCurveTo(-7, -3, -4, -9, 0, -4);
    ctx.bezierCurveTo(4, -9, 7, -3, 0, 3);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawParticles() {
    for (const p of particles) {
      const k = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      if (p.kind === 'spark') {
        ctx.globalAlpha = Math.min(1, k * 1.7);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        drawStar4(p.size * (0.55 + 0.45 * k), p.color);
      } else if (p.kind === 'heart') {
        ctx.globalAlpha = Math.min(1, k * 1.8);
        ctx.translate(p.x, p.y);
        ctx.scale(p.size / 10, p.size / 10);
        drawHeartShape(p.color);
      } else if (p.kind === 'confetti') {
        ctx.globalAlpha = Math.min(1, k * 2.2);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        const h = p.size * (0.32 + 0.68 * Math.abs(Math.sin(p.rot * 1.15 + (p.seed || 0))));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -h / 2, p.size, h);
      } else if (p.kind === 'z') {
        ctx.globalAlpha = Math.min(1, k * 1.5);
        ctx.font = '800 ' + p.size + 'px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = p.color;
        ctx.fillText('z', p.x, p.y);
      } else if (p.kind === 'ring') {
        const e = 1 - k;
        const grow = p.grow == null ? 26 * scale : p.grow;
        const rad = p.size + grow * (1 - Math.pow(1 - e, 2));
        ctx.globalAlpha = Math.min(1, k * 1.15) * 0.85;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, TAU);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.1, 2.8 * scale * k);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawSweatDrop(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.bezierCurveTo(4, -1, 5, 2, 0, 5);
    ctx.bezierCurveTo(-5, 2, -4, -1, 0, -6);
    ctx.fillStyle = 'rgba(96, 165, 250, 0.92)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-1.4, 1.2, 1.1, 1.7, -0.4, 0, TAU);
    ctx.fillStyle = 'rgba(219, 234, 254, 0.8)';
    ctx.fill();
    ctx.restore();
  }

  function traceHead(extra) {
    const e = extra || 0;
    ctx.beginPath();
    ctx.moveTo(19.4 + e, 0);
    ctx.bezierCurveTo(19.4 + e, -4.7 - e, 14.8 + e, -8.4 - e, 9.6 + e, -11.8 - e);
    ctx.bezierCurveTo(3.2 + e, -15.6 - e, -7.8 - e, -15.4 - e, -13.2 - e, -10.2 - e);
    ctx.bezierCurveTo(-16.8 - e, -6.6, -16.8 - e, 6.6, -13.2 - e, 10.2 + e);
    ctx.bezierCurveTo(-7.8 - e, 15.4 + e, 3.2 + e, 15.6 + e, 9.6 + e, 11.8 + e);
    ctx.bezierCurveTo(14.8 + e, 8.4 + e, 19.4 + e, 4.7 + e, 19.4 + e, 0);
    ctx.closePath();
  }

  function tubeColorsAt(t) {
    const k = smoothstep(TAIL_START - 0.06, TAIL_START + 0.05, t);
    return {
      light: mixHex(pal.bodyLight, pal.tailLight, k),
      mid: mixHex(pal.bodyMid, pal.tailMid, k),
      deep: mixHex(pal.bodyDeep, pal.tailDeep, k)
    };
  }

  // ---------- Drawing: body ----------
  function drawBody(now) {
    const n = points.length;
    const S = scale;

    // Normals pointing toward the visual top side of the screen.
    const normals = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(n - 1, i + 1)];
      let tx = a.x - b.x;
      let ty = a.y - b.y;
      const len = Math.hypot(tx, ty);
      if (len < 0.0001) {
        normals[i] = { x: 0, y: -1 };
        continue;
      }
      tx /= len;
      ty /= len;
      let nx = -ty;
      let ny = tx;
      if (ny > 0) {
        nx = -nx;
        ny = -ny;
      }
      normals[i] = { x: nx, y: ny };
    }

    const tubes = new Array(n);
    for (let i = 0; i < n; i++) tubes[i] = tubeColorsAt(i / (n - 1));

    // 1. Soft ground shadow (single union fill so overlaps stay even).
    ctx.save();
    ctx.beginPath();
    for (let i = n - 1; i >= 0; i--) {
      const t = i / (n - 1);
      const r = radiusAt(t) + 0.8 * S;
      const p = points[i];
      ctx.moveTo(p.x + r, p.y + 5.2 * S);
      ctx.arc(p.x, p.y + 5.2 * S, r, 0, TAU);
    }
    ctx.fillStyle = 'rgba(10, 27, 61, 0.14)';
    ctx.fill();
    ctx.restore();

    // 2. Outer outline (union of slightly larger circles).
    ctx.save();
    ctx.beginPath();
    for (let i = n - 1; i >= 0; i--) {
      const t = i / (n - 1);
      const r = radiusAt(t) + OUTLINE * S;
      const p = points[i];
      ctx.moveTo(p.x + r, p.y);
      ctx.arc(p.x, p.y, r, 0, TAU);
    }
    ctx.fillStyle = pal.outline;
    if (evolution) {
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.014);
      ctx.shadowColor = withAlpha(pal.glow, 0.9);
      ctx.shadowBlur = (16 + 8 * pulse) * S;
    }
    ctx.fill();
    ctx.restore();

    // 3. Shaded tube fills, tail to head.
    for (let i = n - 1; i >= 0; i--) {
      const t = i / (n - 1);
      const r = radiusAt(t);
      const p = points[i];
      const nm = normals[i];
      const col = tubes[i];
      const g = ctx.createLinearGradient(p.x + nm.x * r, p.y + nm.y * r, p.x - nm.x * r, p.y - nm.y * r);
      g.addColorStop(0, col.light);
      g.addColorStop(0.5, col.mid);
      g.addColorStop(1, col.deep);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fillStyle = g;
      ctx.fill();
    }

    // 4. Tail spots.
    for (let i = n - 3; i >= 0; i -= 3) {
      const t = i / (n - 1);
      if (t < TAIL_START + 0.04) break;
      const p = points[i];
      const nm = normals[i];
      const r = radiusAt(t);
      if (r < 2.6 * S) continue;
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(n - 1, i + 1)];
      const ang = Math.atan2(a.y - b.y, a.x - b.x);
      ctx.save();
      ctx.translate(p.x + nm.x * r * 0.1, p.y + nm.y * r * 0.1);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.4, r * 0.26, 0, 0, TAU);
      ctx.fillStyle = withAlpha(pal.tailLight, 0.55);
      ctx.fill();
      ctx.restore();
    }

    // 5. Python markings along the back (unlocked at level 1).
    if (growth >= 1) {
      const diamond = growth >= 4;
      for (let i = 3; i < n; i += 4) {
        const t = i / (n - 1);
        if (t > TAIL_START - 0.015) break;
        const p = points[i];
        const nm = normals[i];
        const r = radiusAt(t);
        if (r < 3.2 * S) continue;
        const a = points[Math.max(0, i - 1)];
        const b = points[Math.min(n - 1, i + 1)];
        const ang = Math.atan2(a.y - b.y, a.x - b.x);
        const cx = p.x + nm.x * r * 0.12;
        const cy = p.y + nm.y * r * 0.12;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.scale(r * (diamond ? 0.66 : 0.56), r * (diamond ? 0.5 : 0.42));
        const gr = ctx.createRadialGradient(-0.22, -0.28, 0.04, 0, 0, 1.08);
        gr.addColorStop(0, pal.markLight);
        gr.addColorStop(0.52, pal.markMid);
        gr.addColorStop(1, pal.markDeep);
        ctx.fillStyle = gr;
        ctx.beginPath();
        if (diamond) {
          ctx.moveTo(0, -1);
          ctx.quadraticCurveTo(0.74, -0.7, 1, 0);
          ctx.quadraticCurveTo(0.74, 0.7, 0, 1);
          ctx.quadraticCurveTo(-0.74, 0.7, -1, 0);
          ctx.quadraticCurveTo(-0.74, -0.7, 0, -1);
          ctx.closePath();
        } else {
          ctx.arc(0, 0, 1, 0, TAU);
        }
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-0.26, -0.3, 0.24, 0.13, -0.5, 0, TAU);
        ctx.fillStyle = 'rgba(255,255,255,0.38)';
        ctx.fill();
        ctx.restore();
      }
    }

    // 6. Belly scale ticks (level 2+).
    if (growth >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1.15 * S;
      for (let i = 4; i < n - 3; i += 2) {
        const t = i / (n - 1);
        if (t > 0.86) break;
        const p = points[i];
        const nm = normals[i];
        const r = radiusAt(t);
        if (r < 4 * S) continue;
        ctx.beginPath();
        ctx.moveTo(p.x - nm.x * r * 0.8, p.y - nm.y * r * 0.8);
        ctx.lineTo(p.x - nm.x * r * 0.38, p.y - nm.y * r * 0.38);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Dorsal fins (level 3+, more with each form).
    if (growth >= 3) {
      const idx = [1, 4, 7];
      if (growth >= 5) idx.push(10, 13);
      if (growth >= 7) idx.push(16, 19);
      ctx.save();
      ctx.lineJoin = 'round';
      idx.forEach((i, k) => {
        if (i >= n - 1) return;
        const t = i / (n - 1);
        if (t > 0.62) return;
        const p = points[i];
        const nm = normals[i];
        const r = radiusAt(t);
        const txx = nm.y;
        const tyy = -nm.x; // tangent pointing tailward (matches normals[] construction)
        const height = (8.6 - k * 0.45) * S;
        const halfW = r * 0.5;
        const bx = p.x + nm.x * r * 0.84;
        const by = p.y + nm.y * r * 0.84;
        const g = ctx.createLinearGradient(bx, by, bx + nm.x * height, by + nm.y * height);
        g.addColorStop(0, pal.crestDeep);
        g.addColorStop(0.55, pal.crestMid);
        g.addColorStop(1, pal.crestLight);
        ctx.beginPath();
        ctx.moveTo(bx - txx * halfW, by - tyy * halfW);
        ctx.quadraticCurveTo(
          bx + nm.x * height * 0.62 - txx * halfW * 0.5,
          by + nm.y * height * 0.62 - tyy * halfW * 0.5,
          bx + nm.x * height + txx * r * 0.2,
          by + nm.y * height + tyy * r * 0.2
        );
        ctx.quadraticCurveTo(
          bx + nm.x * height * 0.5 + txx * halfW * 0.55,
          by + nm.y * height * 0.5 + tyy * halfW * 0.55,
          bx + txx * halfW,
          by + tyy * halfW
        );
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
        ctx.lineWidth = 1.9 * S;
        ctx.strokeStyle = pal.outline;
        ctx.stroke();
      });
      ctx.restore();
    }

    // 8. Glossy ridge highlight + soft underside shade.
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const buildRidge = (offset, from, to, width, color) => {
      ctx.beginPath();
      for (let i = from; i <= to; i++) {
        const t = i / (n - 1);
        const p = points[i];
        const nm = normals[i];
        const r = radiusAt(t);
        const hx = p.x + nm.x * r * offset;
        const hy = p.y + nm.y * r * offset;
        if (i === from) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.lineWidth = width * S;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    if (n > 8) {
      buildRidge(0.42, 0, n - 3, 3.8, 'rgba(255,253,240,0.36)');
      if (growth >= 1) buildRidge(0.6, 2, n - 6, 1.25, 'rgba(255,255,255,0.24)');
      buildRidge(-0.58, 2, n - 4, 3.2, 'rgba(10,27,61,0.11)');
    }
    ctx.restore();

    // 9. Sparkle freckles along the back (level 6+).
    if (growth >= 6) {
      for (let i = 5; i < n; i += 4) {
        const t = i / (n - 1);
        if (t > TAIL_START - 0.06) break;
        const p = points[i];
        const nm = normals[i];
        const r = radiusAt(t);
        const tw = 0.55 + 0.45 * Math.sin(now * 0.0042 + i * 1.37);
        ctx.save();
        ctx.globalAlpha = 0.45 + 0.5 * tw;
        ctx.translate(p.x + nm.x * r * 0.5, p.y + nm.y * r * 0.5);
        ctx.rotate(now * 0.0007 + i);
        drawStar4((2.7 + 0.7 * tw) * S, i % 8 === 1 ? pal.sparkB : '#ffffff');
        ctx.restore();
      }
    }

    // 10. Tail plume (level 5+).
    if (growth >= 5 && n > 5) {
      const last = points[n - 1];
      const prev = points[n - 3];
      const baseAng = Math.atan2(last.y - prev.y, last.x - prev.x);
      const wag = Math.sin(now * 0.0042 + n) * 0.13;
      const leaves = [
        { off: -0.56, len: 9.2, w: 2.7, c0: pal.crestDeep, c1: pal.crestMid, c2: pal.crestLight },
        { off: 0.56, len: 9.2, w: 2.7, c0: pal.crestDeep, c1: pal.crestMid, c2: pal.crestLight },
        { off: 0, len: 13.6, w: 3.3, c0: pal.crestMid, c1: pal.crestLight, c2: '#ffffff' }
      ];
      ctx.save();
      ctx.translate(last.x, last.y);
      leaves.forEach(lf => {
        ctx.save();
        ctx.rotate(baseAng + lf.off + wag * (lf.off === 0 ? 1 : 1.4));
        const len = lf.len * S;
        const w = lf.w * S;
        const g = ctx.createLinearGradient(0, 0, len, 0);
        g.addColorStop(0, lf.c0);
        g.addColorStop(0.55, lf.c1);
        g.addColorStop(1, lf.c2);
        ctx.beginPath();
        ctx.moveTo(-1.5 * S, 0);
        ctx.bezierCurveTo(len * 0.25, -w, len * 0.78, -w, len, 0);
        ctx.bezierCurveTo(len * 0.78, w, len * 0.25, w, -1.5 * S, 0);
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
        ctx.lineWidth = 1.75 * S;
        ctx.strokeStyle = pal.outline;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      });
      ctx.restore();
    }
  }

  // ---------- Drawing: head ----------
  function drawHeadCrest() {
    const five = growth >= 6;
    const offsets = five ? [-1.1, -0.55, 0, 0.55, 1.1] : [-0.72, 0, 0.72];
    ctx.save();
    ctx.lineJoin = 'round';
    for (const off of offsets) {
      const a = Math.PI + off;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const bx = ca * 13.2;
      const by = sa * 12.2;
      const len = (off === 0 ? 12.6 : off === -0.55 || off === 0.55 ? 9.6 : 8.4) * (1 - Math.abs(off) * 0.16);
      const tipX = bx + ca * len;
      const tipY = by + sa * len;
      const tx = -sa;
      const ty = ca;
      const halfW = off === 0 ? 5.1 : 4.1;
      const g = ctx.createLinearGradient(bx, by, tipX, tipY);
      g.addColorStop(0, pal.crestDeep);
      g.addColorStop(0.55, pal.crestMid);
      g.addColorStop(1, pal.crestLight);
      ctx.beginPath();
      ctx.moveTo(bx + tx * halfW, by + ty * halfW);
      ctx.quadraticCurveTo(
        bx + ca * len * 0.55 + tx * halfW * 0.55,
        by + sa * len * 0.55 + ty * halfW * 0.55,
        tipX,
        tipY
      );
      ctx.quadraticCurveTo(
        bx + ca * len * 0.55 - tx * halfW * 0.55,
        by + sa * len * 0.55 - ty * halfW * 0.55,
        bx - tx * halfW,
        by - ty * halfW
      );
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2.15;
      ctx.strokeStyle = pal.outline;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHead(now) {
    const p = points[0];
    const S = scale;
    let shakeX = 0;
    let shakeY = 0;
    if (reaction && reaction.kind === 'worry' && now < reaction.until) {
      shakeX = Math.sin(now * 0.055) * 1.9 * S;
      shakeY = Math.cos(now * 0.043) * 0.8 * S;
    }
    const expr = expression;
    const gaze = localGaze(now);
    const blinking = now < blink.until;
    const tongueAmt = getTongueAmount(now);

    // A soft mythic aura (level 8).
    if (growth >= 8 && !evolution) {
      const R = (40 + Math.sin(now * 0.004) * 4) * S;
      const aura = ctx.createRadialGradient(p.x, p.y, 2 * S, p.x, p.y, R);
      aura.addColorStop(0, withAlpha(pal.glow, 0.28));
      aura.addColorStop(0.6, withAlpha(pal.sparkB, 0.12));
      aura.addColorStop(1, withAlpha(pal.glow, 0));
      ctx.save();
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(p.x, p.y, R, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x + shakeX, p.y + shakeY);
    ctx.rotate(head.angle);
    ctx.scale(S, S);

    // Frill crest behind the head (level 3+).
    if (growth >= 3) drawHeadCrest();

    // Local direction of the visual "up" so the lighting stays consistent.
    const upx = -Math.sin(head.angle);
    const upy = -Math.cos(head.angle);

    // Head base with a tapered, wedge-like snout.
    traceHead(0);
    const hg = ctx.createLinearGradient(upx * 16, upy * 16, -upx * 16, -upy * 16);
    hg.addColorStop(0, pal.bodyLight);
    hg.addColorStop(0.48, pal.bodyMid);
    hg.addColorStop(1, pal.bodyDeep);
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.lineWidth = OUTLINE;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = pal.outline;
    ctx.stroke();

    // Blue crown patch on the back of the head, clipped to the head shape.
    ctx.save();
    traceHead(-0.3);
    ctx.clip();
    const patch = ctx.createLinearGradient(-16, -10, -5, 10);
    patch.addColorStop(0, pal.tailLight);
    patch.addColorStop(0.48, pal.tailMid);
    patch.addColorStop(1, pal.tailDeep);
    ctx.beginPath();
    ctx.ellipse(-9.4, 0, 7.8, 12.8, 0, 0, TAU);
    ctx.fillStyle = patch;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-11.2, -3.0, 1.8, 3.5, 0.25, 0, TAU);
    ctx.fillStyle = withAlpha(pal.tailLight, 0.55);
    ctx.fill();
    ctx.restore();

    // Forehead gem (level 4+).
    if (growth >= 4) {
      ctx.save();
      ctx.translate(1.0, 0);
      ctx.rotate(Math.PI / 4);
      const gg = ctx.createLinearGradient(-3.2, -3.2, 3.2, 3.2);
      gg.addColorStop(0, pal.tailLight);
      gg.addColorStop(0.55, pal.tailMid);
      gg.addColorStop(1, pal.tailDeep);
      ctx.beginPath();
      const gs = 2.9;
      ctx.moveTo(-gs, -gs + 1.1);
      ctx.quadraticCurveTo(-gs, -gs, -gs + 1.1, -gs);
      ctx.lineTo(gs - 1.1, -gs);
      ctx.quadraticCurveTo(gs, -gs, gs, -gs + 1.1);
      ctx.lineTo(gs, gs - 1.1);
      ctx.quadraticCurveTo(gs, gs, gs - 1.1, gs);
      ctx.lineTo(-gs + 1.1, gs);
      ctx.quadraticCurveTo(-gs, gs, -gs, gs - 1.1);
      ctx.closePath();
      ctx.fillStyle = gg;
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = pal.outline;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-0.9, -0.9, 0.75, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fill();
      ctx.restore();
    }

    // Soft gloss near the top of the head.
    ctx.save();
    ctx.translate(upx * 9.6, upy * 9.6);
    ctx.rotate(Math.atan2(upx, -upy));
    ctx.beginPath();
    ctx.ellipse(0, 0, 8.8, 2.5, 0, 0, TAU);
    ctx.fillStyle = 'rgba(255,253,240,0.4)';
    ctx.fill();
    ctx.restore();

    // Blush cheeks (permanent at level 2+, stronger when happy).
    if (growth >= 2 || expr === 'happy') {
      const ba = expr === 'happy' ? 0.55 : 0.34;
      ctx.fillStyle = withAlpha(pal.blush, ba);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(10.5, side * 10.4, 2.8, 1.75, side * 0.16, 0, TAU);
        ctx.fill();
      }
    }

    // Eyes
    const eyeX = 6.2;
    const eyeY = 8.1;
    for (const side of [-1, 1]) {
      const ex = eyeX;
      const ey = side * eyeY;
      if (expr === 'happy') {
        ctx.beginPath();
        ctx.moveTo(ex - 4.5, ey + side * 0.4);
        ctx.quadraticCurveTo(ex, ey + side * 4.9, ex + 4.5, ey + side * 0.4);
        ctx.strokeStyle = pal.outline;
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.stroke();
        continue;
      }
      if (expr === 'sleepy' || blinking) {
        ctx.beginPath();
        ctx.moveTo(ex - 4.3, ey);
        ctx.quadraticCurveTo(ex, ey + side * 2.5, ex + 4.3, ey);
        ctx.strokeStyle = pal.outline;
        ctx.lineWidth = 2.3;
        ctx.lineCap = 'round';
        ctx.stroke();
        continue;
      }

      // Eye white
      ctx.beginPath();
      ctx.ellipse(ex, ey, 5.2, 6.0, 0, 0, TAU);
      const whiteG = ctx.createLinearGradient(ex, ey - side * 6, ex, ey + side * 6);
      whiteG.addColorStop(0, '#ffffff');
      whiteG.addColorStop(1, '#eef4ff');
      ctx.fillStyle = whiteG;
      ctx.fill();
      ctx.lineWidth = 1.75;
      ctx.strokeStyle = pal.outline;
      ctx.stroke();

      // Iris + pupil + highlights
      const jitterX = expr === 'worry' ? Math.sin(now * 0.04) * 0.35 : 0;
      const px = ex + gaze.x * 1.85 + jitterX;
      const py = ey + gaze.y * 2.1;
      const irisR = expr === 'worry' ? 2.5 : 3.15;
      ctx.beginPath();
      ctx.arc(px, py, irisR, 0, TAU);
      const ig = ctx.createRadialGradient(px - 0.9, py - 1.0, 0.3, px, py, irisR * 1.05);
      ig.addColorStop(0, pal.tailLight);
      ig.addColorStop(0.55, pal.iris);
      ig.addColorStop(1, pal.iris);
      ctx.fillStyle = ig;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px + 0.25, py + 0.3, expr === 'worry' ? 1.45 : 1.95, 0, TAU);
      ctx.fillStyle = '#0b1830';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px - 1.05, py - 1.15, 1.1, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px + 1.0, py + 1.0, 0.5, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fill();

      if (expr === 'focus') {
        // Focused little eyelid
        ctx.beginPath();
        ctx.moveTo(ex - 5.1, ey + side * 0.2);
        ctx.quadraticCurveTo(ex, ey + side * 1.1, ex + 5.1, ey + side * 0.9);
        ctx.strokeStyle = pal.outline;
        ctx.lineWidth = 2.3;
        ctx.lineCap = 'round';
        ctx.stroke();
      } else if (expr === 'worry') {
        // Worried brow
        ctx.beginPath();
        ctx.moveTo(ex - 2.9, ey + side * 7.5);
        ctx.lineTo(ex + 3.0, ey + side * 6.5);
        ctx.strokeStyle = pal.outline;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }

    // Nostrils
    ctx.fillStyle = withAlpha(pal.outline, 0.88);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(15.4, side * 2.35, 0.95, 0.72, side * 0.35, 0, TAU);
      ctx.fill();
    }

    // Mouth
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (expr === 'worry') {
      ctx.beginPath();
      ctx.ellipse(14.6, 0, 1.35, 1.9, 0, 0, TAU);
      ctx.fillStyle = pal.mouthInner;
      ctx.fill();
      ctx.lineWidth = 1.35;
      ctx.strokeStyle = pal.outline;
      ctx.stroke();
    } else if (expr === 'happy') {
      ctx.beginPath();
      ctx.moveTo(17.0, 0);
      ctx.quadraticCurveTo(14.9, -4.3, 10.7, -3.5);
      ctx.quadraticCurveTo(12.7, 0, 10.7, 3.5);
      ctx.quadraticCurveTo(14.9, 4.3, 17.0, 0);
      ctx.closePath();
      ctx.fillStyle = pal.mouthInner;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = pal.outline;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(13.5, 0, 2.35, 1.45, 0, 0, TAU);
      ctx.fillStyle = pal.tongue;
      ctx.fill();
    } else {
      const spread = expr === 'focus' ? 0.68 : 0.76;
      const rad = expr === 'focus' ? 4.2 : 4.7;
      ctx.beginPath();
      ctx.arc(17.3, 0, rad, Math.PI - spread, Math.PI + spread);
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 1.9;
      ctx.stroke();
    }

    // Tiny fangs (level 2+)
    if (growth >= 2 && (expr === 'happy' || expr === 'normal' || expr === 'focus')) {
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(13.3, side * 3.5);
        ctx.lineTo(15.7, side * 4.6);
        ctx.lineTo(13.8, side * 2.3);
        ctx.closePath();
        ctx.fillStyle = '#fffdf5';
        ctx.fill();
        ctx.lineWidth = 1.05;
        ctx.strokeStyle = pal.outline;
        ctx.stroke();
      }
    }

    // Forked tongue
    if (tongueAmt > 0.01 && expr !== 'sleepy') {
      const len = 13.5 * tongueAmt;
      const wag = Math.sin(now * 0.05) * 1.4 * tongueAmt;
      const startX = 15.4;
      const tipX = startX + len * 0.66;
      const tipY = wag * 0.35;
      ctx.strokeStyle = pal.tongue;
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(startX, 0);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(startX + len, tipY - 3.1 * tongueAmt + wag);
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(startX + len, tipY + 3.1 * tongueAmt + wag);
      ctx.stroke();
    }

    ctx.restore();

    // Floating halo (level 7+), anchored to the visual top of the head.
    if (growth >= 7) {
      const bob = Math.sin(now * 0.0032) * 1.7 * S;
      const hx = p.x + shakeX;
      const hy = Math.max(8, p.y - 23.5 * S + bob + shakeY);
      const tilt = Math.sin(now * 0.0016) * 0.09;
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(tilt);
      ctx.shadowColor = withAlpha(pal.haloMid, 0.9);
      ctx.shadowBlur = 13 * S;
      const hg2 = ctx.createLinearGradient(-12 * S, 0, 12 * S, 0);
      hg2.addColorStop(0, pal.haloDeep);
      hg2.addColorStop(0.3, pal.haloMid);
      hg2.addColorStop(0.55, pal.haloLight);
      hg2.addColorStop(0.8, pal.haloMid);
      hg2.addColorStop(1, pal.haloDeep);
      ctx.strokeStyle = hg2;
      ctx.lineWidth = 2.7 * S;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12 * S, 3.8 * S, 0, 0, TAU);
      ctx.stroke();
      if (growth >= 8) {
        // A tiny crown perched on the halo.
        ctx.shadowBlur = 8 * S;
        ctx.fillStyle = hg2;
        ctx.beginPath();
        const cw = 4.4 * S;
        const ch = 4.8 * S;
        ctx.moveTo(-cw, -0.4 * S);
        ctx.lineTo(-cw, -ch);
        ctx.lineTo(-cw * 0.42, -ch * 0.45);
        ctx.lineTo(0, -ch * 1.32);
        ctx.lineTo(cw * 0.42, -ch * 0.45);
        ctx.lineTo(cw, -ch);
        ctx.lineTo(cw, -0.4 * S);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = 1.2 * S;
        ctx.strokeStyle = pal.outline;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Orbiting mini stars (level 8).
    if (growth >= 8) {
      ctx.save();
      ctx.shadowColor = pal.sparkA;
      ctx.shadowBlur = 8 * S;
      for (let k = 0; k < 3; k++) {
        const a = now * 0.0019 + (k * TAU) / 3;
        const rr = (27 + 3.5 * Math.sin(now * 0.003 + k * 2.1)) * S;
        const sx = p.x + Math.cos(a) * rr;
        const sy = p.y - 3 * S + Math.sin(a) * rr * 0.72;
        const tw = 0.8 + 0.2 * Math.sin(now * 0.006 + k * 1.7);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(now * 0.0011 + k);
        ctx.globalAlpha = 0.9;
        drawStar4((3.9 + k * 0.4) * S * tw, k % 2 ? pal.sparkA : pal.sparkB);
        ctx.restore();
      }
      ctx.restore();
    }

    if (expr === 'worry') {
      drawSweatDrop(p.x + 12 * S, p.y - 18 * S + Math.sin(now * 0.012) * 1.6 * S, S * 0.92);
    }
  }

  function draw(now) {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    if (!points.length) return;

    // Evolution aura behind the body.
    if (evolution) {
      const et = clamp((now - evolution.started) / EVOLVE_MS, 0, 1);
      const pulse = Math.sin(Math.PI * Math.min(1, et * 1.08));
      const R = (82 + 24 * Math.sin(now * 0.012)) * scale;
      const g = ctx.createRadialGradient(head.x, head.y, 3 * scale, head.x, head.y, R);
      g.addColorStop(0, withAlpha(pal.glow, 0.44 * pulse));
      g.addColorStop(0.55, withAlpha(pal.sparkB, 0.2 * pulse));
      g.addColorStop(1, withAlpha(pal.glow, 0));
      ctx.save();
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(head.x, head.y, R, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    drawBody(now);
    drawHead(now);
    drawParticles();
  }

  // ---------- Setup, loop & lifecycle ----------
  function initSnake() {
    const count = getSegCount();
    const segLen = getSegLen();
    const bounds = getBounds();
    const bottomReserve = isBottomNavVisible() ? 96 : 46;
    const length = (count - 1) * segLen;
    const startX = clamp(W - 26 - length, 70 * scale, Math.max(80 * scale, W - 30));
    const startY = clamp(H - bottomReserve - 64 * scale, 100 * scale, Math.max(110 * scale, H - bottomReserve - 10));

    head.x = startX;
    head.y = startY;
    head.angle = Math.PI;
    head.speed = 0;
    points = [];
    for (let i = 0; i < count; i++) {
      points.push({
        x: clamp(head.x + segLen * i, bounds.minX, bounds.maxX),
        y: clamp(head.y, bounds.minY, bounds.maxY)
      });
    }
    points[0].x = head.x;
    points[0].y = head.y;

    target.x = head.x;
    target.y = head.y;
    mode = 'wander';
    expression = 'normal';
    reaction = null;
    celebrate = null;
    evolution = null;
    pendingEvolution = null;
    avoid.until = 0;
    avoid.spot = null;
    wander.target = null;
    wander.lingerUntil = 0;

    const now = performance.now();
    lastActivity = now;
    lastAmbientTipAt = 0;
    tongue.start = -1;
    tongue.next = now + 900 + Math.random() * 1400;
    blink.until = -1;
    blink.next = now + 1200 + Math.random() * 2400;
    sleepZAt = now + 1200;
    lastTs = 0;
  }

  function resize() {
    W = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
    H = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
    DPR = Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.sqrt(4200000 / Math.max(1, W * H)));
    uiScale = W < 680 ? 0.82 : 1;
    updateScale();

    if (canvas) {
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
    }
    if (ctx) ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    if (!points.length) {
      initSnake();
    } else {
      const b = getBounds();
      head.x = clamp(head.x, b.minX, b.maxX);
      head.y = clamp(head.y, b.minY, b.maxY);
      points.forEach(p => {
        p.x = clamp(p.x, b.minX, b.maxX);
        p.y = clamp(p.y, b.minY, b.maxY);
      });
      target.x = clamp(target.x, b.minX, b.maxX);
      target.y = clamp(target.y, b.minY, b.maxY);
      wander.target = null;
      wander.lingerUntil = 0;
      if (avoid.until) avoid.spot = null;
      if (celebrate && celebrate.phase === 'park') {
        const ed = getEditorRect();
        if (ed) {
          celebrate.spot = computeParkSpot(ed);
          avoid.spot = celebrate.spot;
          celebrate.phaseStart = performance.now();
        } else {
          celebrate = null;
        }
      }
    }
    if (bubble.width) {
      measureBubble();
      updateBubblePosition();
    }
    if (ctx && !running) draw(performance.now());
  }

  function frame(ts) {
    if (!running) return;
    rafId = requestAnimationFrame(frame);
    if (!enabled) return;
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt <= 0 || dt > 0.08) dt = 0.016;
    const now = performance.now();

    updatePlaytime(dt, now);
    updateSkin(now);
    if (evolution) updateEvolution(now);
    updateIntent(now, dt);
    updateFace(now);
    if (!reduced) updateParticles(dt);
    else if (particles.length) particles.length = 0;
    moveHead(now, dt);
    draw(now);

    if (bubble.until > 0) {
      if (now >= bubble.until) hideBubble();
      else updateBubblePosition();
    }
  }

  function startLoop() {
    if (running || !enabled) return;
    running = true;
    lastTs = 0;
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function setEnabled(next, opts) {
    opts = opts || {};
    next = !!next;
    if (enabled === next) {
      updateToggleButtons();
      return;
    }
    enabled = next;
    saveEnabled(enabled);
    document.body.classList.toggle('snake-off', !enabled);
    updateToggleButtons();
    if (!enabled) {
      stopLoop();
      hideBubble();
      if (bubbleEl) bubbleEl.classList.remove('is-visible');
      particles.length = 0;
      reaction = null;
      celebrate = null;
      pendingEvolution = null;
      if (evolution) {
        evolution = null;
        displayGrowth = growth;
        updateScale();
      }
      return;
    }
    const now = performance.now();
    lastActivity = now;
    lastTs = 0;
    pointer.lastMove = -1e9;
    wander.target = null;
    wander.lingerUntil = 0;
    if (!points.length) resize();
    if (opts.announce !== false) {
      window.setTimeout(() => {
        if (enabled) {
          say(pick(["I'm back! Click anywhere to play.", 'Missed you! Let us slither around.', 'Ready to play! Click anywhere.']), {
            force: true,
            duration: 3000
          });
        }
      }, 300);
    }
    if (!document.hidden) startLoop();
  }

  function scheduleGreeting() {
    let greeted = false;
    try {
      greeted = sessionStorage.getItem(GREET_KEY) === '1';
    } catch (e) {
      greeted = false;
    }
    if (greeted) return;
    window.setTimeout(() => {
      if (!enabled) return;
      if (document.querySelector('.modal-backdrop:not(.hidden), .drawer-backdrop:not(.hidden), .ai-drawer:not(.hidden)')) return;
      try {
        sessionStorage.setItem(GREET_KEY, '1');
      } catch (e) {}
      if (growth <= 0) {
        say("Hi, I'm Py — a baby hatchling! Click anywhere and I'll play.", { force: true, duration: 4600 });
      } else {
        const form = getForm(growth);
        say("Hi, I'm Py — your Level " + growth + ' ' + form.name + '! Click anywhere to play.', { force: true, duration: 4600 });
      }
    }, 1600);
  }

  function init() {
    if (initialized) return;
    canvas = document.getElementById('snakeCanvas');
    bubbleEl = document.getElementById('snakeBubble');
    if (!canvas || !bubbleEl) return;
    ctx = canvas.getContext('2d');
    if (!ctx) return;
    initialized = true;
    enabled = loadEnabled();
    reduced = !!(reduceMotionQuery && reduceMotionQuery.matches);
    document.body.classList.toggle('snake-off', !enabled);

    // Start from the cached growth to avoid a visible size jump while state loads.
    const cached = clamp(loadNum(GROWTH_CACHE_KEY, 0), 0, MAX_GROWTH);
    growth = cached;
    displayGrowth = cached;
    initShade();
    playMs = Math.max(0, loadNum(PLAY_MS_KEY, 0));
    lastPlaySave = performance.now();

    updateToggleButtons();
    bindEvents();
    resize();
    hookToasts();
    bindRunObserver();
    bindViewObserver();
    fetchLessons();
    if (enabled) {
      lastActivity = performance.now();
      startLoop();
      scheduleGreeting();
    }
  }

  window.PySnake = {
    init,
    setEnabled: value => setEnabled(value, { announce: false }),
    isEnabled: () => enabled,
    say: (text, opts) => say(text, opts || { force: true }),
    react: (kind, text, opts) => react(kind, text, opts || { force: true }),
    pounceAt: (x, y) => pounceAt(x, y),
    setSkin: (key, opts) => setSkin(key, opts || {}),
    getSkins: () => Object.keys(SKINS),
    getSnapshot: () => {
      const form = getForm(growth);
      const now = performance.now();
      return {
        enabled,
        reduced,
        mode,
        expression,
        growth,
        displayGrowth: Number(displayGrowth.toFixed(2)),
        form: form.name,
        level: growth,
        skin: skinKey,
        skinName: (SKINS[skinKey] || SKINS.sunshine).name,
        rareSkin: !!(SKINS[skinKey] && SKINS[skinKey].rare),
        playMs: Math.round(playMs),
        head: { x: Math.round(head.x), y: Math.round(head.y), angle: Number(head.angle.toFixed(2)) },
        target: { x: Math.round(target.x), y: Math.round(target.y) },
        segments: points.length,
        scale: Number(scale.toFixed(3)),
        activeView: getActiveViewId(),
        bubble: bubble.until > now ? bubble.text : '',
        celebrating: celebrate ? celebrate.phase : '',
        evolution: !!evolution,
        avoidingEditor: avoid.until > now,
        avoidSpot: avoid.spot ? { x: Math.round(avoid.spot.x), y: Math.round(avoid.spot.y) } : null,
        hovering: !!pointer.inside,
        pointer: { x: Math.round(pointer.x), y: Math.round(pointer.y), inside: !!pointer.inside },
        celebrateLoops: celebrate ? Number(celebrate.loops.toFixed(2)) : 0,
        celebrateArrived: celebrate ? !!celebrate.arrived : false
      };
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
