// Brand config — single source of truth (inspired by hackernoon/brand-kit-template brand.config.js)
  function initLIAApp() {
  const BRAND = {
    name: 'LIA',
    tagline: 'Agent Orchestrator',
    mark: '🏠', // fallback emoji for contexts without SVG
    clearSpace: 28, // px, equals logo mark height
    minWordmarkWidth: 120, // px
    variants: ['default', 'horizontal', 'stacked', 'mark-only'],
    variantLabels: { default: 'Predefinito', horizontal: 'Orizzontale', stacked: 'Impilato', 'mark-only': 'Solo marchio' }
  };

  const page = document.documentElement;
  const STORAGE_KEY = 'lia-theme';
  const saved = localStorage.getItem(STORAGE_KEY);
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const osTheme = prefersDark ? 'dark' : 'light';
  const theme = saved === 'auto' ? 'auto' : (saved || osTheme);
  const effectiveTheme = theme === 'auto' ? osTheme : theme;
  page.setAttribute('data-theme', theme);
  page.style.colorScheme = effectiveTheme;
  const meta = document.getElementById('colorSchemeMeta');
  if (meta) meta.content = effectiveTheme;

  // Global focus highlight mode (inspired by AccessWidget highlightFocus) — restore preference
  try {
    const focusHighlight = localStorage.getItem('lia-highlight-focus') === 'true';
    if (focusHighlight) page.classList.add('lia-highlight-focus');
  } catch {}

  // Listen for system preference changes (only if user hasn't explicitly chosen or is in auto mode)
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
    const stored = localStorage.getItem(STORAGE_KEY);
    const currentTheme = page.getAttribute('data-theme');
    if (!stored || stored === 'auto' || currentTheme === 'auto') {
      const next = e.matches ? 'dark' : 'light';
      if (currentTheme === 'auto') {
        page.setAttribute('data-theme', 'auto');
        page.style.colorScheme = next;
        if (meta) meta.content = next;
      } else {
        page.setAttribute('data-theme', next);
        page.style.colorScheme = next;
        if (meta) meta.content = next;
      }
    }
  });

  // Cross-tab sync: when theme changes in another tab, apply it here
  window.addEventListener('storage', e => {
    if (e.key === STORAGE_KEY && e.newValue) {
      const next = e.newValue;
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const osTheme = prefersDark ? 'dark' : 'light';
      const effectiveTheme = next === 'auto' ? osTheme : next;
      page.setAttribute('data-theme', next);
      page.style.colorScheme = effectiveTheme;
      if (meta) meta.content = effectiveTheme;
    }
  });

  function addKeyboardRipple(btn) {
    if (!btn) return;
    btn.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        btn.classList.add('keyboard-ripple');
        requestAnimationFrame(() => btn.classList.remove('keyboard-ripple'));
      }
    });
  }

  // Error ID copy handler — StateKit/Primer pattern: copyable support ID
  (() => {
    const copyBtn = document.getElementById('errorIdCopy') || document.querySelector('.error-id-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const valueEl = document.getElementById('errorIdValue');
        if (valueEl && valueEl.textContent) {
          navigator.clipboard.writeText(valueEl.textContent).then(() => {
            const original = copyBtn.textContent;
            copyBtn.textContent = 'copiato';
            copyBtn.style.background = 'var(--color-success)';
            copyBtn.style.color = 'var(--color-fg-on-accent)';
            setTimeout(() => {
              copyBtn.textContent = original;
              copyBtn.style.background = '';
              copyBtn.style.color = '';
            }, 1500);
          });
        }
      });
    }

    // Skeleton timeout fallback — StateKit pattern: escalate to error with retry after 5s
    const skeletons = document.querySelectorAll('.msg-skeleton:not(.layout-matched)');
    skeletons.forEach(skel => {
      // StateKit-inspired: add ARIA for screen readers
      skel.setAttribute('role', 'status');
      skel.setAttribute('aria-busy', 'true');
      skel.setAttribute('aria-label', 'Caricamento contenuto in corso');
      const timeoutId = setTimeout(() => {
        if (skel.isConnected && !skel.classList.contains('timed-out')) {
          skel.classList.add('timed-out');
          skel.setAttribute('aria-busy', 'false');
          skel.setAttribute('aria-label', 'Caricamento lento, riprova');
          const badge = document.createElement('span');
          badge.className = 'skeleton-timeout-badge';
          badge.innerHTML = 'Caricamento lento <button type="button" class="retry-btn" data-retry-skel>Riprova</button>';
          skel.appendChild(badge);
          badge.querySelector('[data-retry-skel]').addEventListener('click', () => {
            skel.classList.remove('timed-out');
            skel.setAttribute('aria-busy', 'true');
            skel.setAttribute('aria-label', 'Caricamento contenuto in corso');
            badge.remove();
            const newTimeout = setTimeout(() => {
              if (skel.isConnected && !skel.classList.contains('timed-out')) {
                skel.classList.add('timed-out');
                skel.setAttribute('aria-busy', 'false');
                skel.setAttribute('aria-label', 'Caricamento lento, riprova');
                const newBadge = document.createElement('span');
                newBadge.className = 'skeleton-timeout-badge';
                newBadge.innerHTML = 'Caricamento lento <button type="button" class="retry-btn" data-retry-skel>Riprova</button>';
                skel.appendChild(newBadge);
                newBadge.querySelector('[data-retry-skel]').addEventListener('click', () => {
                  // Recursive retry handled by same logic
                });
              }
            }, 5000);
            skel.dataset.timeoutId = newTimeout;
          });
        }
      }, 5000);
      skel.dataset.timeoutId = timeoutId;
    });
  })();
  
;

  const HARNESSES = {
    aider:    { name:'Aider',        color:'#10b981' },
    opencode: { name:'OpenCode',     color:'#f97316' },
    hermes:   { name:'Hermes Agent', color:'#3b82f6' },
    deepseek: { name:'DeepSeek Harness', color:'#a855f7' },
    vscode:   { name:'VS Code',      color:'#0098ff' },
    claude:   { name:'Claude Code',  color:'#e07856' },
    codex:    { name:'Codex',        color:'#64748b' },
    copilot:  { name:'Copilot',      color:'#24292f' },
    antigravity: { name:'Antigravity', color:'#8b5cf6' },
    'nemotron-fallback': { name:'Nemotron', color:'#eab308' }
  };

  // Shortcuts data
  const SHORTCUTS = [
    { group: 'Globali', items: [
      { key: 'F1', desc: 'Apri scorciatoie' },
      { key: '⌘/', desc: 'Apri scorciatoie (Mac)' },
      { key: '⌘K', desc: 'Palette comandi' },
    ]},
    { group: 'Navigazione', items: [
      { key: '↑/↓', desc: 'Naviga lista/storico' },
      { key: 'Enter', desc: 'Seleziona/Invia task' },
      { key: 'Esc', desc: 'Chiudi modali/Annulla' },
    ]},
    { group: 'Tema', items: [
      { key: 'Click/Enter/Space', desc: 'Cicla tema: scuro → chiaro → auto', target: '#themeToggle' },
      { key: 'Ctrl+Shift+T', desc: 'Cicla tema (scuro → chiaro → auto)', target: '#themeToggle' },
    ]},
    { group: 'Input', items: [
      { key: '⌘Enter', desc: 'Invia task' },
      { key: 'Shift+Enter', desc: 'Nuova riga' },
    ]},
    { group: 'Pipeline (Metro)', items: [
      { key: 'Tab/↑/↓', desc: 'Naviga ambienti' },
      { key: 'Enter/Space', desc: 'Seleziona ambiente' },
    ]},
  ];

  const $ = id => document.getElementById(id);
  const taskInput = $('taskInput'), sendBtn = $('sendBtn');
  const messagesInner = $('messagesInner'), emptyState = $('emptyState');
  const historyList = $('historyList');
  const statTotal = $('statTotal'), statCtx = $('statCtx'), statLast = $('statLast');
  const ctxFill = $('ctxFill'), ctxBar = $('ctxBar'), ctxText = $('ctxText'), ctxNote = $('ctxNote'), ctxSegments = ctxBar?.querySelector('.ctx-segments');
  const harnessChart = $('harnessChart'), harnessChartBody = $('harnessChartBody');
  const stops = [...document.querySelectorAll('.stop')];
  const themeToggle = $('themeToggle');

  let busy = false, scanTimer = null;
  let sessionId = null;
  let pollTimer = null;
  let lastEventIndex = 0;
  const bubbles = new Map();
  let seenTaskIds = new Set();
  let pendingTaskId = null;
  let totalTasks = 0;
  const harnessTaskCounts = new Map(); // track tasks per harness for chart
  // Sparkline rendering (Charts.css-inspired: data-driven via custom properties)
  function renderSparklines() {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.querySelectorAll('.stat-spark').forEach(el => {
      const svg = el.querySelector('svg');
      const line = svg?.querySelector('.spark-line');
      const pointsGroup = svg?.querySelector('.spark-points');
      if (!line || !pointsGroup) return;

      // Read values from data attributes (fallback to CSS custom properties)
      const dataValues = el.getAttribute('data-spark-values') || '';
      const dataMax = parseFloat(el.getAttribute('data-spark-max') || '100');
      const values = dataValues.split(',').map(v => parseFloat(v.trim())).filter(v => !isNaN(v));
      if (values.length === 0) return;

      const n = values.length;
      const stepX = 100 / (n - 1);
      const h = 28; // SVG viewBox height

      // Build polyline points
      const pts = values.map((v, i) => {
        const x = i * stepX;
        const y = h - (v / dataMax) * h;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ');
      line.setAttribute('points', pts);

      // Build points circles
      pointsGroup.innerHTML = '';
      values.forEach((v, i) => {
        const x = i * stepX;
        const y = h - (v / dataMax) * h;
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('class', 'spark-point');
        circle.setAttribute('cx', x.toFixed(1));
        circle.setAttribute('cy', y.toFixed(1));
        circle.setAttribute('r', '2');
        circle.setAttribute('tabindex', '0');
        circle.setAttribute('aria-label', `Punto ${i}: ${v}%`);
        pointsGroup.appendChild(circle);
      });

      // Respect prefers-reduced-motion for animation
      if (prefersReduced) {
        line.style.transition = 'none';
      }
    });
  }
  // Initialize sparklines (DOM ready — initLIAApp runs after DOMContentLoaded)
  renderSparklines();


  // Theme toggle with three modes: dark, light, auto (inspired by erayendes/themeSwitcher + GoogleChromeLabs/dark-mode-toggle legend pattern)
  function updateThemeToggle(theme) {
    if (themeToggle) {
      themeToggle.setAttribute('aria-checked', theme === 'light');
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const osTheme = prefersDark ? 'dark' : 'light';
      const isOverride = theme !== 'auto' && theme !== osTheme;
      let base = '';
      let nextActionLabel = '';
      if (theme === 'auto') {
        base = 'Passa al tema scuro (auto → dark)';
        nextActionLabel = 'Passa al tema scuro';
      } else if (theme === 'light') {
        base = 'Passa al tema automatico';
        nextActionLabel = 'Passa al tema automatico';
      } else {
        base = 'Passa al tema chiaro';
        nextActionLabel = 'Passa al tema chiaro';
      }
      themeToggle.title = isOverride ? `${base} (override utente)` : `${base} (sistema: ${osTheme})`;
      themeToggle.setAttribute('aria-label', nextActionLabel);

      // Visible label for current mode (inspired by dark-mode-toggle legend + McCambley/dark-mode-demo)
      const labelEl = document.getElementById('themeToggleLabel');
      if (labelEl) {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        const osTheme = prefersDark ? 'scuro' : 'chiaro';
        const labels = { dark: 'Scuro', light: 'Chiaro', auto: `Auto (${osTheme})` };
        labelEl.textContent = labels[theme] || theme;
      }
    }
  }
  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    const modes = ['dark', 'light', 'auto'];
    const currentIndex = modes.indexOf(current);
    const next = modes[(currentIndex + 1) % modes.length];
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const osTheme = prefersDark ? 'dark' : 'light';
    const effectiveTheme = next === 'auto' ? osTheme : next;

    document.documentElement.setAttribute('data-theme', next);
    document.documentElement.style.colorScheme = effectiveTheme;
    const meta = document.getElementById('colorSchemeMeta');
    if (meta) meta.content = effectiveTheme;

    // ardov approach: only store override when it differs from OS preference and not auto
    if (next === 'auto' || next === osTheme) {
      localStorage.removeItem('lia-theme');
    } else {
      localStorage.setItem('lia-theme', next);
    }
    updateThemeToggle(next);

    // Announce theme change to screen readers via live region (inspired by web.dev theme switch + McCambley/dark-mode-demo)
    const announce = document.getElementById('themeAnnounce');
    if (announce) {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const osTheme = prefersDark ? 'scuro' : 'chiaro';
      const labels = { dark: 'Tema scuro attivato', light: 'Tema chiaro attivato', auto: `Tema automatico attivato (sistema: ${osTheme})` };
      announce.textContent = labels[next];
    }

    // Trigger subtle morph animation on theme change (inspired by Navbar's fluid morphing)
    if (themeToggle) {
      themeToggle.classList.add('morphing');
      setTimeout(() => themeToggle.classList.remove('morphing'), 150);
    }
  }
  if (themeToggle) {
    themeToggle.addEventListener('click', toggleTheme);
    themeToggle.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleTheme(); }
    });
  }
  // Initialize toggle accessibility (aria-checked, title) for current theme
  updateThemeToggle(document.documentElement.getAttribute('data-theme') || 'dark');

  // Logo variant cycler (inspired by hackernoon/brand-kit-template logo playground)
  const logoVariantToggle = $('logoVariantToggle');
  const logoEl = document.querySelector('.logo');
  const LOGO_VARIANT_KEY = 'lia-logo-variant';
  const savedVariant = localStorage.getItem(LOGO_VARIANT_KEY);
  let currentLogoVariant = savedVariant ? BRAND.variants.indexOf(savedVariant) : 0;
  if (currentLogoVariant === -1) currentLogoVariant = 0;
  function updateLogoVariantToggle() {
    if (logoVariantToggle && logoEl) {
      const variant = BRAND.variants[currentLogoVariant];
      logoVariantToggle.setAttribute('aria-label', `Cicla variante logo`);
      logoVariantToggle.title = `Variante logo: ${BRAND.variantLabels[variant]}`;
      // Remove all variant classes
      logoEl.classList.remove('logo--horizontal', 'logo--stacked', 'logo--mark-only');
      // Add current variant class (except 'default' which is base)
      if (variant !== 'default') {
        logoEl.classList.add(`logo--${variant}`);
      }
    }
  }
  function cycleLogoVariant() {
    currentLogoVariant = (currentLogoVariant + 1) % BRAND.variants.length;
    localStorage.setItem(LOGO_VARIANT_KEY, BRAND.variants[currentLogoVariant]);
    updateLogoVariantToggle();
    // Announce to screen readers
    const announce = document.getElementById('themeAnnounce');
    if (announce) {
      const variant = BRAND.variants[currentLogoVariant];
      announce.textContent = `Variante logo: ${BRAND.variantLabels[variant]}`;
    }
  }
  if (logoVariantToggle) {
    logoVariantToggle.addEventListener('click', cycleLogoVariant);
    logoVariantToggle.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cycleLogoVariant(); }
    });
  }
  // Initialize
  updateLogoVariantToggle();

  // CSS-only ripple via .ripple class (defined in stylesheet) — no DOM creation on interaction
  // Inspired by Saif0122/E-commerce-frontend-design lightweight CSS patterns (color-mix + prefers-reduced-motion)
  function enableCSSRipple(selector) {
    document.querySelectorAll(selector).forEach(btn => {
      if (btn && !btn.classList.contains('ripple')) btn.classList.add('ripple');
    });
  }
  // Apply to all interactive buttons
  enableCSSRipple('#newTaskBtn, #themeToggle, #emptyCtaBtn, #logoVariantToggle, #sendBtn, .stop, .cmd-palette-item, .shortcuts-close, #errorRetryBtn, #shortcutsCopyBtn, #cmdShortcutBtn');

  // Set command palette hint in topbar (Mac: ⌘K /, others: Ctrl+K /) — inspired by next-cmdk slashToOpen pattern
  const paletteHint = $('paletteHint');
  const cmdPaletteHintKey = $('cmdPaletteHintKey');
  const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
  const mod = isMac ? '⌘' : 'Ctrl';
  if (paletteHint) {
    paletteHint.textContent = `${mod}K /`;
    paletteHint.setAttribute('aria-label', 'Apri palette comandi');
    paletteHint.title = `${mod}K o / per aprire la palette comandi`;
  }
  if (cmdPaletteHintKey) {
    cmdPaletteHintKey.textContent = `${mod}K`;
  }

  // Sidebar command palette shortcut button (inspired by neatui-Vanilla nav Ctrl+K button)
  const cmdShortcutBtn = $('cmdShortcutBtn');
  const cmdShortcutKey = $('cmdShortcutKey');
  if (cmdShortcutBtn && cmdShortcutKey) {
    cmdShortcutKey.textContent = `${mod}K`;
    cmdShortcutBtn.addEventListener('click', () => {
      const overlay = $('cmdPaletteOverlay');
      if (overlay && !overlay.classList.contains('open')) {
        // Trigger the existing openPalette via the global keydown handler pattern
        const event = new KeyboardEvent('keydown', { key: isMac ? 'Meta' : 'Control', metaKey: isMac, ctrlKey: !isMac, key: 'k' });
        document.dispatchEvent(event);
      }
    });
  }

  // Shortcuts modal — focus trap + restoration
  const shortcutsOverlay = $('shortcutsOverlay');
  const shortcutsContent = $('shortcutsContent');
  const shortcutsClose = $('shortcutsClose');
  let shortcutsLastFocused = null;

  function trapShortcutsFocus(previouslyFocused) {
    if (!shortcutsOverlay) return;
    const focusables = shortcutsOverlay.querySelectorAll('button, [tabindex]:not([tabindex="-1"]), a[href]');
    const first = focusables[0], last = focusables[focusables.length-1];
    if (previouslyFocused) shortcutsLastFocused = previouslyFocused;
    function trap(e) {
      if (e.key !== 'Tab') return;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    shortcutsOverlay.addEventListener('keydown', trap);
    return () => shortcutsOverlay.removeEventListener('keydown', trap);
  }
  function restoreShortcutsFocus() { if (shortcutsLastFocused) shortcutsLastFocused.focus(); shortcutsLastFocused = null; }

  function renderShortcuts() {
    if (!shortcutsContent) return;
    shortcutsContent.innerHTML = SHORTCUTS.map(g => `
      <div class="shortcuts-group">
        <div class="shortcuts-group-label">${g.group}</div>
        ${g.items.map(item => `
          <div class="shortcuts-row">
            <kbd class="shortcuts-key">${item.key}</kbd>
            <span class="shortcuts-desc">${item.desc}</span>
          </div>
        `).join('')}
      </div>
    `).join('');
  }

  function openShortcuts() {
    if (!shortcutsOverlay) return;
    const previouslyFocused = document.activeElement;
    renderShortcuts();
    shortcutsOverlay.classList.add('open');
    shortcutsClose?.focus();
    document.body.style.overflow = 'hidden';
    trapShortcutsFocus(previouslyFocused);
  }

  function closeShortcuts() {
    if (!shortcutsOverlay) return;
    shortcutsOverlay.classList.remove('open');
    document.body.style.overflow = '';
    restoreShortcutsFocus();
  }

  // Keyboard: F1 or Cmd+/ (Mac) / Ctrl+/ (Win/Linux)
  document.addEventListener('keydown', e => {
    if (e.key === 'F1' || (e.metaKey && e.key === '/') || (e.ctrlKey && e.key === '/')) {
      e.preventDefault();
      if (shortcutsOverlay?.classList.contains('open')) closeShortcuts();
      else openShortcuts();
    }
    if (e.key === 'Escape' && shortcutsOverlay?.classList.contains('open')) {
      closeShortcuts();
    }
    // Ctrl+Shift+T — cycle theme (inspired by erayendes/themeSwitcher keyboard-first approach)
    if (e.ctrlKey && e.shiftKey && e.key === 'T') {
      e.preventDefault();
      if (themeToggle) { themeToggle.focus(); toggleTheme(); }
    }
    // Ctrl+Shift+F — toggle global focus highlight mode (inspired by AccessWidget highlightFocus)
    if (e.ctrlKey && e.shiftKey && e.key === 'F') {
      e.preventDefault();
      const htmlEl = document.documentElement;
      const enabled = htmlEl.classList.toggle('lia-highlight-focus');
      try { localStorage.setItem('lia-highlight-focus', enabled); } catch {}
      // Announce to screen readers
      const msg = enabled ? 'Evidenziazione focus attivata' : 'Evidenziazione focus disattivata';
      const live = document.createElement('div');
      live.setAttribute('role', 'status');
      live.setAttribute('aria-live', 'polite');
      live.className = 'sr-only';
      live.textContent = msg;
      document.body.appendChild(live);
      setTimeout(() => live.remove(), 1000);
    }
  });

  shortcutsClose?.addEventListener('click', closeShortcuts);
  shortcutsOverlay?.addEventListener('click', e => {
    if (e.target === shortcutsOverlay) closeShortcuts();
  });

  // Copy shortcuts as Markdown (inspired by DesignHub's keyboard-first productivity focus)
  const shortcutsCopyBtn = $('shortcutsCopyBtn');
  if (shortcutsCopyBtn) {
    shortcutsCopyBtn.addEventListener('click', () => {
      const rows = SHORTCUTS.flatMap(g =>
        g.items.map(item => `| ${item.key} | ${item.desc} |`)
      );
      const md = [
        '| Tasto | Azione |',
        '|-------|--------|',
        ...rows
      ].join('\n');
      navigator.clipboard.writeText(md).then(() => {
        const original = shortcutsCopyBtn.innerHTML;
        shortcutsCopyBtn.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>
          <span>Copiato!</span>
        `;
        setTimeout(() => { shortcutsCopyBtn.innerHTML = original; }, 1500);
      }).catch(() => {
        // Fallback: select text for manual copy
        const textarea = document.createElement('textarea');
        textarea.value = md;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        const original = shortcutsCopyBtn.innerHTML;
        shortcutsCopyBtn.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>
          <span>Copiato (fallback)</span>
        `;
        setTimeout(() => { shortcutsCopyBtn.innerHTML = original; }, 1500);
      });
    });
    addKeyboardRipple(shortcutsCopyBtn);
  }

  function initCtxSegments() {
    if (ctxSegments) {
      const segCount = parseInt(ctxBar.dataset.segments || '8', 10);
      ctxSegments.innerHTML = Array.from({length: segCount}, () => '<span></span>').join('');
    }
  }
  initCtxSegments();

  const newSessionId = () =>
    (crypto.randomUUID ? crypto.randomUUID() : 's_' + Date.now() + Math.random().toString(36).slice(2));

  // ---------------- METRO ----------------
  function metroReset() {
    clearInterval(scanTimer); scanTimer = null;
    stops.forEach(s => s.classList.remove('selected','scan'));
  }
  function metroScan() {
    metroReset();
    let i = 0;
    scanTimer = setInterval(() => {
      stops.forEach(s => s.classList.remove('scan'));
      stops[i % stops.length].classList.add('scan');
      i++;
    }, 130);
  }
  function metroLock(harness) {
    clearInterval(scanTimer); scanTimer = null;
    stops.forEach(s => s.classList.remove('scan'));
    const s = stops.find(x => x.dataset.harness === harness);
    if (s) s.classList.add('selected');
    statLast.textContent = (HARNESSES[harness]?.name || harness).split(' ')[0];
    updateHarnessChart(harness);
  }

  function updateHarnessChart(harness) {
    if (!harnessChart || !harnessChartBody) return;
    const count = (harnessTaskCounts.get(harness) || 0) + 1;
    harnessTaskCounts.set(harness, count);
    const total = Array.from(harnessTaskCounts.values()).reduce((a, b) => a + b, 0);
    const maxCount = Math.max(...harnessTaskCounts.values(), 1);

    const rows = Array.from(harnessTaskCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([h, c]) => {
        const info = HARNESSES[h] || { name: h, color: '#6b6b6b' };
        const pct = Math.round((c / maxCount) * 100);
        const fillClass = c === maxCount && total > 1 ? 'danger' : '';
        return `
          <tr>
            <td class="bar-label" style="color:${info.color}">${info.name}</td>
            <td class="bar-value">${c}</td>
            <td class="bar-cell">
              <div class="bar-track" role="img" aria-label="${info.name}: ${c} task">
                <div class="bar-fill ${fillClass}" style="width:${pct}%">
                  <span class="sr-only">${pct}%</span>
                </div>
              </div>
            </td>
          </tr>
        `;
      }).join('');

    harnessChartBody.innerHTML = rows;
    harnessChart.hidden = false;
  }

  // ---------------- STEP PANEL ----------------
  const envSlot = $('envSlot'), envChosen = $('envChosen'), skillList = $('skillList');
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let harnessApiList = [];
  let cycleTimer = null;
  let cycleNames = Object.values(HARNESSES).map(h => h.name);

  fetch('/api/harnesses').then(r => r.json()).then(d => {
    if (Array.isArray(d.harnesses) && d.harnesses.length) {
      harnessApiList = d.harnesses;
      cycleNames = d.harnesses.map(h => h.name || h.id);
    }
  }).catch(() => {});

  function harnessDisplayName(h) {
    const api = harnessApiList.find(x => x.id === h || x.name === h);
    if (api) return api.name;
    return HARNESSES[h] ? HARNESSES[h].name : h;
  }

  function stepReset() {
    clearTimeout(cycleTimer); cycleTimer = null;
    envSlot.textContent = reduceMotion ? '—' : (cycleNames[0] || '—');
    envChosen.textContent = '';
    skillList.innerHTML = '<li class="skill-empty">Nessuna skill caricata</li>';
  }

  function stepCycle() {
    clearTimeout(cycleTimer);
    if (reduceMotion || !cycleNames.length) return;
    let i = 0, delay = 60;
    const tick = () => {
      envSlot.textContent = cycleNames[i % cycleNames.length];
      i++;
      delay = Math.min(340, Math.round(delay * 1.18));
      cycleTimer = setTimeout(tick, delay);
    };
    tick();
  }

  function stepLock(data) {
    clearTimeout(cycleTimer); cycleTimer = null;
    const h = data && data.recommendedHarness;
    const name = h ? harnessDisplayName(h) : '—';
    envSlot.textContent = name;
    envChosen.textContent = h ? ('Ambiente scelto: ' + name) : '';
    const skills = (data && data.skills) || [];
    const names = skills.map(s => (s && typeof s === 'object') ? s.name : s).filter(Boolean);
    if (names.length) {
      skillList.innerHTML = '';
      names.forEach(n => {
        const li = document.createElement('li');
        li.textContent = n;
        skillList.appendChild(li);
      });
    } else {
      skillList.innerHTML = '<li class="skill-empty">Nessuna skill caricata</li>';
    }
  }

  stepReset();

  // ---------------- CHAT ----------------
  function esc(t){ const d=document.createElement('div'); d.textContent=t; return d.innerHTML; }

  function scrollMessagesBottom(smooth) {
    const box = $('messages');
    if (!box) return;
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (smooth && !reduce && typeof box.scrollTo === 'function') {
      box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    } else {
      box.scrollTop = box.scrollHeight;
    }
  }

  function ensureBubble(taskId, harness) {
    const existing = bubbles.get(taskId);
    if (existing) return existing;
    emptyState.style.display = 'none';
    const div = document.createElement('div');
    div.className = 'msg msg--ai msg--enter';
    const h = HARNESSES[harness] || HARNESSES['nemotron-fallback'];
    const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const skeletonDelay = 150; // ms - shimmerkit-inspired: avoid flash on fast loads
    const skeletonHtml = `
      <div class="msg-skeleton layout-matched" aria-hidden="true" aria-label="Caricamento risposta" role="status" aria-busy="true" data-delay="${skeletonDelay}" hidden>
        <div class="skeleton-avatar"></div>
        <div class="skeleton-lines">
          <div class="skeleton-line head"></div>
          <div class="skeleton-line body"></div>
          <div class="skeleton-line body short"></div>
        </div>
      </div>`;
    div.innerHTML = `
      <div class="msg-ai">
        <div class="msg-ai-head">
          <span class="tag" style="background:${h.color}1e;color:${h.color}">${h.name}</span>
          <span class="live-tag">streaming</span>
          <span class="status-line"></span>
        </div>
        <div class="tool-log"></div>
        <div class="msg-ai-body streaming">${reduceMotion ? '' : skeletonHtml}</div>
      </div>`;
    messagesInner.appendChild(div);
    scrollMessagesBottom(true);
    const bubble = {
      taskId, harness,
      tag: div.querySelector('.tag'),
      liveTag: div.querySelector('.live-tag'),
      statusEl: div.querySelector('.status-line'),
      toolsEl: div.querySelector('.tool-log'),
      body: div.querySelector('.msg-ai-body'),
      skeletonEl: div.querySelector('.msg-skeleton'),
      text: '',
      skeletonDelayId: null
    };
    if (bubble.skeletonEl && !reduceMotion) {
      const delay = parseInt(bubble.skeletonEl.dataset.delay || '150', 10);
      bubble.skeletonDelayId = setTimeout(() => {
        if (bubble.skeletonEl && bubble.skeletonEl.isConnected) {
          bubble.skeletonEl.hidden = false;
          bubble.skeletonEl.setAttribute('aria-busy', 'true');
          bubble.skeletonEl.setAttribute('aria-live', 'polite');
        }
      }, delay);
    } else if (bubble.skeletonEl) {
      bubble.skeletonEl.remove();
    }
    bubbles.set(taskId, bubble);
    return bubble;
  }

  function finishBubble(taskId, finalText, harness, fallback) {
    const s = bubbles.get(taskId);
    if (!s) return;
    if (s.skeletonDelayId) { clearTimeout(s.skeletonDelayId); s.skeletonDelayId = null; }
    if (s.skeletonEl && s.skeletonEl.isConnected) { s.skeletonEl.remove(); }
    if (finalText) s.body.textContent = finalText;
    s.body.classList.remove('streaming');
    s.body.classList.add('msg-content-in');
    const state = fallback ? 'fallback' : 'completato';
    s.liveTag.textContent = fallback ? 'fallback Nemotron' : 'completato';
    s.liveTag.dataset.state = state;
    if (harness && HARNESSES[harness]) {
      const h = HARNESSES[harness];
      s.tag.textContent = h.name;
      s.tag.style.background = h.color + '1e';
      s.tag.style.color = h.color;
    }
  }

  function handleEvent(eventName, d) {
    if (eventName === 'user') {
      if (seenTaskIds.has(d.taskId)) return;
      seenTaskIds.add(d.taskId);
      emptyState.style.display = 'none';
      const div = document.createElement('div');
      div.className = 'msg msg--user msg--enter';
      div.innerHTML = `<div class="msg-user"></div>`;
      div.firstChild.textContent = d.text;
      messagesInner.appendChild(div);
      scrollMessagesBottom(true);
      totalTasks++;
      statTotal.textContent = totalTasks;
    } else if (eventName === 'harness') {
      metroLock(d.harness);
      statCtx.textContent = d.contextLength || 0;
      const s = ensureBubble(d.taskId, d.harness);
      const h = HARNESSES[d.harness] || HARNESSES['nemotron-fallback'];
      s.tag.textContent = h.name;
      s.tag.style.background = h.color + '1e';
      s.tag.style.color = h.color;
      if (d.changed) {
        const c = document.createElement('span');
        c.className = 'changed-tag';
        c.textContent = 'ambiente cambiato · contesto ereditato';
        s.tag.after(c);
      }
      if (d.rationale) s.statusEl.textContent = d.rationale;
    } else if (eventName === 'skills') {
      const s = bubbles.get(d.taskId);
      if (s && d.skills && d.skills.length) {
        const skillLine = document.createElement('div');
        skillLine.style.fontSize = '11px';
        skillLine.style.color = 'var(--fg-mute)';
        skillLine.style.marginTop = '4px';
        skillLine.textContent = 'Skill: ' + d.skills.map(sk => sk.name).join(', ');
        s.statusEl.after(skillLine);
      }
    } else if (eventName === 'status') {
      const s = bubbles.get(d.taskId);
      if (s) s.statusEl.textContent = d.text;
    } else if (eventName === 'tool') {
      const s = bubbles.get(d.taskId);
      if (s) {
        const line = document.createElement('div');
        line.className = 'tool-line';
        const name = document.createElement('span');
        name.className = 'tool-name';
        name.textContent = d.tool;
        const ico = document.createElement('span');
        ico.className = 'tool-ico';
        ico.textContent = '\u2192';
        const title = document.createElement('span');
        title.className = 'tool-title';
        title.textContent = d.error ? ((d.title ? d.title + ' \u2014 ' : '') + d.error) : (d.title || '');
        line.appendChild(ico);
        line.appendChild(name);
        line.appendChild(title);
        s.toolsEl.appendChild(line);
        s.statusEl.textContent = 'agente al lavoro\u2026';
        $('messages').scrollTop = $('messages').scrollHeight;
      }
    } else if (eventName === 'meta') {
      const s = bubbles.get(d.taskId);
      if (s) s.statusEl.textContent = d.text;
    } else if (eventName === 'token') {
      const s = bubbles.get(d.taskId);
      if (s) {
        if (s.skeletonDelayId) { clearTimeout(s.skeletonDelayId); s.skeletonDelayId = null; }
        if (s.skeletonEl && s.skeletonEl.isConnected) { s.skeletonEl.remove(); }
        s.text += d.delta;
        s.body.textContent = s.text;
        $('messages').scrollTop = $('messages').scrollHeight;
      }
    } else if (eventName === 'summary') {
      const s = bubbles.get(d.taskId);
      if (s && d.summary) {
        const container = s.body.parentElement;
        if (container && !container.querySelector('.summary-box')) {
          const sum = d.summary;
          const box = document.createElement('div');
          box.className = 'summary-box';
          const title = document.createElement('div');
          title.className = 'summary-title';
          title.textContent = 'Riassunto';
          box.appendChild(title);
          if (sum.risultato) {
            const r = document.createElement('p');
            r.className = 'summary-risultato';
            r.textContent = sum.risultato;
            box.appendChild(r);
          }
          if (Array.isArray(sum.chiavi) && sum.chiavi.length) {
            const label = document.createElement('div');
            label.className = 'summary-label';
            label.textContent = 'Chiavi:';
            box.appendChild(label);
            const ul = document.createElement('ul');
            sum.chiavi.forEach(k => {
              const li = document.createElement('li');
              li.textContent = k;
              ul.appendChild(li);
            });
            box.appendChild(ul);
          }
          if (Array.isArray(sum.errori) && sum.errori.length) {
            const label = document.createElement('div');
            label.className = 'summary-label';
            label.textContent = 'Errori:';
            box.appendChild(label);
            const ul = document.createElement('ul');
            sum.errori.forEach(e => {
              const li = document.createElement('li');
              li.textContent = e;
              ul.appendChild(li);
            });
            box.appendChild(ul);
          }
          if (Array.isArray(sum.next_actions) && sum.next_actions.length) {
            const label = document.createElement('div');
            label.className = 'summary-label';
            label.textContent = 'Prossimi passi';
            box.appendChild(label);
            const ul = document.createElement('ul');
            sum.next_actions.forEach(a => {
              const li = document.createElement('li');
              li.textContent = a;
              ul.appendChild(li);
            });
            box.appendChild(ul);
          }
          s.body.after(box);
          $('messages').scrollTop = $('messages').scrollHeight;
        }
      }
    } else if (eventName === 'done') {
      finishBubble(d.taskId, d.text, d.harness, d.fallback);
      if (d.summary) handleEvent('summary', { taskId: d.taskId, summary: d.summary });
      if (d.taskId === pendingTaskId) { pendingTaskId = null; setBusy(false); taskInput.focus(); }
    } else if (eventName === 'error') {
      let msg = 'errore di connessione';
      try { msg = d.message; } catch {}
      const s = bubbles.get(d.taskId);
      if (s) {
        if (s.skeletonDelayId) { clearTimeout(s.skeletonDelayId); s.skeletonDelayId = null; }
        if (s.skeletonEl && s.skeletonEl.isConnected) { s.skeletonEl.remove(); }
        s.statusEl.textContent = 'errore: ' + msg;
        s.body.classList.remove('streaming');
        s.liveTag.textContent = 'errore';
        s.liveTag.dataset.state = 'errore';
      }
      if (d.taskId === pendingTaskId) { metroReset(); pendingTaskId = null; setBusy(false); taskInput.focus(); }
    } else if (eventName === 'context') {
      const t = d.tokens||0, lim = d.limit||200000, pct = d.pct!=null ? d.pct : Math.min(100, Math.round(t/lim*100));
      const warnThresh = parseInt(ctxBar.dataset.warningThreshold || '150000', 10);
      const dangerThresh = parseInt(ctxBar.dataset.dangerThreshold || '180000', 10);
      const warnPct = Math.min(100, Math.round(warnThresh / lim * 100));
      const dangerPct = Math.min(100, Math.round(dangerThresh / lim * 100));
      ctxBar.style.setProperty('--ctx-warn-pct', warnPct + '%');
      ctxBar.style.setProperty('--ctx-danger-pct', dangerPct + '%');
      ctxBar.style.setProperty('--ctx-pct', pct + '%');
      ctxFill.style.width = pct+'%'; ctxFill.className = 'ctx-fill' + (pct>90 ? ' danger' : pct>75 ? ' warn' : '');
      ctxBar.setAttribute('aria-valuenow', String(t)); ctxBar.setAttribute('aria-valuemax', String(lim));
      ctxText.textContent = t.toLocaleString('it-IT') + ' / ' + Math.round(lim/1000) + 'K token stimati · ' + pct + '%';
      if (ctxSegments) {
        const segCount = parseInt(ctxBar.dataset.segments || '8', 10);
        const filled = Math.round(segCount * pct / 100);
        ctxSegments.innerHTML = Array.from({length: segCount}, (_, i) =>
          `<span${i < filled ? ' class="filled"' : ''}></span>`
        ).join('');
      }
      if (d.compacted) { ctxNote.hidden = false; }
    }
  }

  // ---------------- POLLING ----------------
  function openStream(sid) {
    if (pollTimer) clearInterval(pollTimer);
    messagesInner.innerHTML = '';
    emptyState.style.display = '';
    seenTaskIds.clear();
    bubbles.clear();
    metroReset();
    lastEventIndex = 0;

    pollTimer = setInterval(() => pollEvents(sid), 400);
    pollEvents(sid);
  }

  async function pollEvents(sid) {
    try {
      const res = await fetch('/api/events?sessionId=' + encodeURIComponent(sid) + '&since=' + lastEventIndex);
      const data = await res.json();
      const events = data.events || [];
      for (const ev of events) {
        lastEventIndex++;
        handleEvent(ev.event, ev.data);
      }
    } catch (e) {
      // server offline
    }
  }

  // ---------------- HISTORY ----------------
  async function renderHistory() {
    try {
      const res = await fetch('/api/tasks');
      const data = await res.json();
      const tasks = data.tasks || [];
      const groups = new Map();
      tasks.forEach(t => {
        const sid = t.sessionId || 'default';
        if (!groups.has(sid)) groups.set(sid, { label: t.task, count: 0 });
        groups.get(sid).count++;
      });
      const list = [...groups.entries()].reverse();
      if (!list.length) {
        historyList.innerHTML = '<div style="padding:10px 12px;font-size:12px;color:var(--fg-mute)">Nessuna conversazione.</div>';
        return;
      }
      historyList.innerHTML = list.map(([sid, g]) => `
        <div class="history-item ${sid===sessionId?'active':''}" data-sid="${sid}" tabindex="0" role="listitem" aria-label="Apri conversazione: ${g.label || 'senza titolo'} (${g.count} task)">
          <div class="hi-task"></div>
          <div class="hi-meta">${g.count} task</div>
        </div>`).join('');
      historyList.querySelectorAll('.hi-task').forEach((el, i) => {
        el.textContent = list[i][1].label;
      });
    } catch (e) {
      historyList.innerHTML = '<div style="padding:10px 12px;font-size:12px;color:var(--fg-mute)">Server offline.</div>';
    }
  }

  historyList.addEventListener('click', e => {
    const item = e.target.closest('.history-item');
    if (!item) return;
    sessionId = item.dataset.sid;
    openStream(sessionId);
    renderHistory();
  });
  historyList.addEventListener('keydown', e => {
    const items = historyList.querySelectorAll('.history-item');
    const current = e.target.closest('.history-item');
    let index = current ? Array.from(items).indexOf(current) : -1;

    if (e.key === 'Enter' || e.key === ' ') {
      if (current) { e.preventDefault(); current.click(); }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = items[(index + 1) % items.length];
      if (next) next.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = items[(index - 1 + items.length) % items.length];
      if (prev) prev.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      if (items[0]) items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      if (items[items.length - 1]) items[items.length - 1].focus();
    }
  });

  // ---------------- INVIO ----------------
  function setBusy(b) {
    busy = b;
    sendBtn.disabled = b;
    sendBtn.innerHTML = b
      ? '<div class="spinner"></div>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline></svg>';
  }

  async function send() {

    const task = taskInput.value.trim();
    if (busy) return;
    if (!task) { taskInput.focus(); return; }
    stepReset();
    stepCycle();
    setBusy(true);
    taskInput.value = '';
    autoGrow();

    if (!sessionId) {
      sessionId = newSessionId();
      openStream(sessionId);
    }

    metroScan();

    try {
      const res = await fetch('/api/task', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ task, sessionId })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'errore');
      stepLock(data);
      pendingTaskId = data.taskId;
      renderHistory();
    } catch (err) {
      metroReset();
      stepReset();
      setBusy(false);
      taskInput.focus();
    }
  }

  window.send = send;
  sendBtn.addEventListener('click', function(e) { e.preventDefault(); send(); });
  // Also add mousedown as fallback
  sendBtn.addEventListener('mousedown', function(e) { e.preventDefault(); });
  taskInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  });
  taskInput.addEventListener('input', () => { if (!busy) sendBtn.disabled = false; });
  // Fallback: also enable on keyup and change
  taskInput.addEventListener('keyup', () => { if (!busy) sendBtn.disabled = false; });
  taskInput.addEventListener('change', () => { if (!busy) sendBtn.disabled = false; });
  function autoGrow(){ taskInput.style.height='auto'; taskInput.style.height=Math.min(taskInput.scrollHeight,160)+'px'; }
  taskInput.addEventListener('input', autoGrow);

  function startNewSession() {
    if (pollTimer) clearInterval(pollTimer);
    sessionId = newSessionId();
    openStream(sessionId);
    statCtx.textContent = '0';
    harnessTaskCounts.clear();
    if (harnessChart) harnessChart.hidden = true;
    if (harnessChartBody) harnessChartBody.innerHTML = '';
    taskInput.value = ''; autoGrow(); taskInput.focus();
    renderHistory();
  }
  function clearFilters() {
    emptyState.dataset.emptyType = 'first-run';
    emptyState.querySelector('.big').textContent = 'Ciao Pietro';
    emptyStateDesc.innerHTML = 'Premi <kbd>⌘K</kbd> o <kbd>F1</kbd> per la palette comandi,<br>poi descrivi il task: LIA sceglie l\'ambiente e streamma la risposta.<br>I follow-up ereditano il contesto.';
    emptyCtaBtn.textContent = 'Inizia un task';
    emptyCtaBtn.prepend(Object.assign(document.createElement('svg'), {width:16, height:16, viewBox:'0 0 24 24', fill:'none', stroke:'currentColor', strokeWidth:'2.5', strokeLinecap:'round', strokeLinejoin:'round', ariaHidden:'true', innerHTML:'<line x1="12" y1="5" x2="12" y2="19"></line><polyline points="19 12 12 5 5 12"></polyline>'}));
    emptyClearFiltersBtn.hidden = true;
    startNewSession();
  }
  $('newTaskBtn').addEventListener('click', startNewSession);
  $('emptyCtaBtn').addEventListener('click', startNewSession);
  $('emptyClearFiltersBtn').addEventListener('click', clearFilters);

  // Stop elements (metro) keyboard & click activation
  document.querySelector('.metro').addEventListener('click', e => {
    const stop = e.target.closest('.stop');
    if (!stop) return;
    const harness = stop.dataset.harness;
    if (harness) metroLock(harness);
  });
  document.querySelector('.metro').addEventListener('keydown', e => {
    const stop = e.target.closest('.stop');
    if (!stop) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const harness = stop.dataset.harness;
      if (harness) metroLock(harness);
    }
  });

  // ---------------- INIT ----------------
  (async () => {
    await renderHistory();
    try {
      const res = await fetch('/api/tasks');
      const data = await res.json();
      const tasks = data.tasks || [];
      if (tasks.length) {
        sessionId = tasks[0].sessionId || 'default';
        openStream(sessionId);
      } else {
        sessionId = newSessionId();
        openStream(sessionId);
      }
    } catch(e) {
      sessionId = newSessionId();
      openStream(sessionId);
    }
  })();

  taskInput.focus();


  // ---------------- COMMAND PALETTE ----------------
  (function() {
    const overlay = $('cmdPaletteOverlay');
    const input = $('cmdPaletteInput');
    const list = $('cmdPaletteList');
    const footer = $('cmdPaletteFooter');
    const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    let paletteLastFocused = null;

    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
    const MOD = isMac ? '⌘' : 'Ctrl';
    const SHIFT = isMac ? '⇧' : 'Shift';

    function fmt(key) {
      return key.replace(/⌘/g, MOD).replace(/⇧/g, SHIFT);
    }

    const COMMANDS = [
      { id: 'new-chat', label: 'Nuova conversazione', desc: 'Avvia una chat pulita', shortcut: fmt('⌘N'), icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><polyline points="19 12 12 5 5 12"></polyline></svg>', group: 'Sessione', keywords: ['nuova', 'chat', 'conversazione', 'reset'], action: () => $('newTaskBtn').click() },
      { id: 'focus-input', label: 'Focus input task', desc: 'Torna a scrivere il task', shortcut: fmt('⌘/'), icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><polyline points="4 7 4 4 20 4 20 20"></polyline><line x1="9" y1="15" x2="15" y2="15"></line></svg>', group: 'Input', keywords: ['focus', 'input', 'scrivi', 'task'], action: () => { closePalette(); taskInput.focus(); } },
      { id: 'open-history', label: 'Apri cronologia', desc: 'Scegli una conversazione passata', shortcut: fmt('⌘H'), icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>', group: 'Sessione', keywords: ['cronologia', 'storico', 'conversazioni', 'passate'], action: () => { closePalette(); historyList.scrollIntoView({behavior: reduceMotion?'auto':'smooth'}); } },
      { id: 'clear-context', label: 'Pulisci contesto', desc: 'Reset sessione e token', shortcut: fmt('⌘⇧X'), icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>', group: 'Sessione', keywords: ['pulisci', 'clear', 'contesto', 'token', 'reset', 'sessione'], action: () => { closePalette(); sessionId = newSessionId(); openStream(sessionId); statCtx.textContent='0'; renderHistory(); } },
      { id: 'toggle-motion', label: 'Riduci animazioni', desc: 'Attiva prefers-reduced-motion', shortcut: fmt('⌘⇧M'), icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>', group: 'Accessibilità', keywords: ['animazioni', 'motion', 'riduci', 'accessibilità'], action: () => { closePalette(); alert('Usa le impostazioni di sistema per prefers-reduced-motion.'); } },
      { id: 'show-shortcuts', label: 'Mostra scorciatoie', desc: 'Elenco tasti rapidi', shortcut: fmt('⌘?'), icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>', group: 'Aiuto', keywords: ['scorciatoie', 'shortcuts', 'tasti', 'aiuto', 'help', '?'], action: () => { closePalette(); showShortcutsHelp(); } },
      { id: 'placeholder-disabled', label: 'Comando disabilitato (esempio)', desc: 'Questo comando è disabilitato e non eseguibile', shortcut: '—', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>', group: 'Demo', keywords: ['disabilitato', 'disabled', 'esempio'], disabled: true, action: () => {} }
    ];

    const RECENT_KEY = 'lia-cmd-recent';
    const MAX_RECENT = 5;

    function loadRecent() {
      try {
        const raw = localStorage.getItem(RECENT_KEY);
        if (!raw) return [];
        const arr = JSON.parse(raw);
        if (!Array.isArray(arr)) return [];
        return arr.filter(id => typeof id === 'string').slice(0, MAX_RECENT);
      } catch { return []; }
    }

    function saveRecent(id) {
      try {
        const recent = loadRecent();
        const filtered = recent.filter(x => x !== id);
        filtered.unshift(id);
        localStorage.setItem(RECENT_KEY, JSON.stringify(filtered.slice(0, MAX_RECENT)));
      } catch {}
    }

    let selectedIndex = -1;
    let filtered = COMMANDS;
    let showRecent = true;

    function openPalette() {
      paletteLastFocused = document.activeElement;
      overlay.classList.add('open');
      input.value = '';
      showRecent = true;
      filtered = COMMANDS;
      selectedIndex = 0;
      renderList();
      updateFooter();
      input.focus();
      document.body.style.overflow = 'hidden';
    }

    function closePalette() {
      overlay.classList.remove('open');
      document.body.style.overflow = '';
      if (paletteLastFocused && typeof paletteLastFocused.focus === 'function') {
        paletteLastFocused.focus();
      }
      paletteLastFocused = null;
    }

    function renderList() {
      list.innerHTML = '';
      const recentIds = showRecent && input.value.trim() === '' ? loadRecent() : [];
      const recentCmds = recentIds.map(id => COMMANDS.find(c => c.id === id)).filter(Boolean);

      if (recentCmds.length) {
        const group = document.createElement('div');
        group.className = 'cmd-palette-group';
        group.innerHTML = '<div class="cmd-palette-group-label">Recenti</div>';
        recentCmds.forEach((cmd, i) => {
          const div = document.createElement('div');
          const isDisabled = !!cmd.disabled;
          const isSelected = i === selectedIndex;
          div.className = 'cmd-palette-item' + (isDisabled ? ' disabled' : '');
          if (isSelected) div.setAttribute('data-selected', 'true');
          div.setAttribute('role', 'option');
          div.setAttribute('aria-selected', isSelected ? 'true' : 'false');
          div.setAttribute('aria-disabled', isDisabled ? 'true' : 'false');
          div.innerHTML = `
            <span class="cmd-palette-item-icon" aria-hidden="true">${cmd.icon}</span>
            <div>
              <div class="cmd-palette-item-label">${esc(cmd.label)}</div>
              <div class="cmd-palette-item-desc">${esc(cmd.desc)}</div>
            </div>
            <kbd class="cmd-palette-item-shortcut">${esc(cmd.shortcut)}</kbd>
          `;
          if (!isDisabled) {
            div.addEventListener('mousedown', () => { selectedIndex = i; execute(cmd); });
            div.addEventListener('mouseenter', () => { selectedIndex = i; renderList(); });
          }
          group.appendChild(div);
        });
        list.appendChild(group);
      }

      const startIdx = recentCmds.length;
      if (!filtered.length && !recentCmds.length) {
        const q = input.value.trim();
        const hint = q
          ? 'Prova parole diverse o premi <kbd>Esc</kbd> per chiudere'
          : 'Nessun comando disponibile';
        list.innerHTML += `<div class="cmd-palette-empty" role="option">${hint}</div>`;
        return;
      }
      const q = input.value.trim().toLowerCase();

      // Group filtered commands by group property (inspired by next-cmdk & bw-command-palette)
      const groups = new Map();
      filtered.forEach(cmd => {
        const g = cmd.group || 'Generale';
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(cmd);
      });

      let idx = startIdx;
      groups.forEach((cmds, groupName) => {
        const groupEl = document.createElement('div');
        groupEl.className = 'cmd-palette-group';
        groupEl.innerHTML = `<div class="cmd-palette-group-label">${esc(groupName)} <span style="color:var(--fg-mute);font-weight:var(--font-weight-normal);font-size:10px;">(${cmds.length})</span></div>`;
        cmds.forEach(cmd => {
          const isDisabled = !!cmd.disabled;
          const isSelected = idx === selectedIndex;
          const div = document.createElement('div');
          div.className = 'cmd-palette-item' + (isDisabled ? ' disabled' : '');
          if (isSelected) div.setAttribute('data-selected', 'true');
          div.setAttribute('role', 'option');
          div.setAttribute('aria-selected', isSelected ? 'true' : 'false');
          div.setAttribute('aria-disabled', isDisabled ? 'true' : 'false');
          div.innerHTML = `
            <span class="cmd-palette-item-icon" aria-hidden="true">${cmd.icon}</span>
            <div>
              <div class="cmd-palette-item-label">${highlightMatch(cmd.label, q)}</div>
              <div class="cmd-palette-item-desc">${highlightMatch(cmd.desc, q)}</div>
            </div>
            <kbd class="cmd-palette-item-shortcut">${esc(cmd.shortcut)}</kbd>
          `;
          if (!isDisabled) {
            div.addEventListener('mousedown', () => { selectedIndex = idx; execute(cmd); });
            div.addEventListener('mouseenter', () => { selectedIndex = idx; renderList(); });
          }
          groupEl.appendChild(div);
          idx++;
        });
        list.appendChild(groupEl);
      });
    }

    function updateFooter() {
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const mod = isMac ? '⌘' : 'Ctrl';
      const recentCount = showRecent && input.value.trim() === '' ? loadRecent().length : 0;
      const total = recentCount + filtered.length;
      let shortcutHtml = '';
      if (total > 0 && selectedIndex >= 0) {
        const idx = selectedIndex;
        const cmd = idx < recentCount
          ? COMMANDS.find(c => c.id === loadRecent()[idx])
          : filtered[selectedIndex - recentCount];
        if (cmd && cmd.shortcut) {
          shortcutHtml = `<kbd>${esc(cmd.shortcut)}</kbd> ${esc(cmd.label)} &nbsp; · &nbsp;`;
        }
      }
      const hasQuery = input.value.trim() !== '';
      const countHtml = hasQuery && total > 0
        ? `<span style="color:var(--fg-mute);font-size:11px;">${total} comando${total !== 1 ? 'i' : ''}</span> &nbsp; · &nbsp;`
        : '';
      footer.innerHTML = `
        ${shortcutHtml}
        ${countHtml}
        <kbd>${mod}K</kbd> / <kbd>/</kbd> Apri &nbsp;
        <kbd>↑↓</kbd> Naviga &nbsp;
        <kbd>Home/End</kbd> Inizio/Fine &nbsp;
        <kbd>Enter</kbd> Esegui &nbsp;
        <kbd>Esc</kbd> Annulla
      `;
    }

    function execute(cmd) {
      if (cmd.disabled) return;
      closePalette();
      saveRecent(cmd.id);
      if (cmd.action) cmd.action();
    }

    let filterDebounceTimer = null;
    const FILTER_DEBOUNCE_MS = 50;

    // Filter action keys from query (inspired by react-command-palette filterSearchQuery prop & VS Code)
    // Strips > (command), ? (help), @ (symbol) prefixes before fuzzy search
    function filterActionKeys(query) {
      return query.replace(/^[>?@]\s*/, '');
    }

    function filterCommands(query) {
      const q = filterActionKeys(query).trim().toLowerCase();
      showRecent = !q;
      if (!q) { filtered = COMMANDS; }
      else {
        const tokens = q.split(/\s+/).filter(Boolean);
        filtered = COMMANDS.filter(c => {
          const keywords = (c.keywords || []).join(' ');
          const hay = (c.label + ' ' + c.desc + ' ' + c.shortcut + ' ' + keywords).toLowerCase();
          return tokens.every(tok => hay.includes(tok) || fuzzyMatch(hay, tok));
        }).sort((a, b) => {
          const scoreA = tokens.reduce((s, tok) => s + fuzzyScore(a, tok), 0);
          const scoreB = tokens.reduce((s, tok) => s + fuzzyScore(b, tok), 0);
          return scoreB - scoreA;
        });
      }
      selectedIndex = (showRecent && loadRecent().length) ? 0 : (filtered.length ? 0 : -1);
      renderList();
    }

    function debouncedFilter(query) {
      if (filterDebounceTimer) clearTimeout(filterDebounceTimer);
      filterDebounceTimer = setTimeout(() => filterCommands(query), FILTER_DEBOUNCE_MS);
    }

    function fuzzyMatch(haystack, needle) {
      let i = 0, j = 0;
      while (i < haystack.length && j < needle.length) {
        if (haystack[i] === needle[j]) j++;
        i++;
      }
      return j === needle.length;
    }

    function fuzzyScore(cmd, needle) {
      const keywords = (cmd.keywords || []).join(' ');
      const hay = (cmd.label + ' ' + cmd.desc + ' ' + cmd.shortcut + ' ' + keywords).toLowerCase();
      let score = 0, i = 0, j = 0, lastMatch = -2;
      while (i < hay.length && j < needle.length) {
        if (hay[i] === needle[j]) {
          score += (i === lastMatch + 1) ? 2 : 1;
          lastMatch = i;
          j++;
        }
        i++;
      }
      if (cmd.label.toLowerCase().startsWith(needle)) score += 10;
      return score;
    }

    function highlightMatch(text, needle) {
      if (!needle) return esc(text);
      const lowerText = text.toLowerCase();
      const lowerNeedle = needle.toLowerCase();
      let result = '', lastIdx = 0;
      let i = 0, j = 0;
      while (i < text.length && j < lowerNeedle.length) {
        if (lowerText[i] === lowerNeedle[j]) {
          result += esc(text.slice(lastIdx, i));
          result += '<mark>' + esc(text[i]) + '</mark>';
          lastIdx = i + 1;
          j++;
        }
        i++;
      }
      result += esc(text.slice(lastIdx));
      return result;
    }

    function navigate(delta) {
      const recentCount = showRecent && input.value.trim() === '' ? loadRecent().length : 0;
      const allCmds = [...(showRecent && input.value.trim() === '' ? loadRecent().map(id => COMMANDS.find(c => c.id === id)).filter(Boolean) : []), ...filtered];
      const enabledIndices = allCmds.map((cmd, i) => (!cmd.disabled ? i : -1)).filter(i => i >= 0);
      if (!enabledIndices.length) return;
      const currentPos = enabledIndices.indexOf(selectedIndex);
      const nextPos = (currentPos + delta + enabledIndices.length) % enabledIndices.length;
      selectedIndex = enabledIndices[nextPos];
      renderList();
      const sel = list.querySelector('.selected');
      if (sel) sel.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    }

    function jumpToFirst() {
      const recentCount = showRecent && input.value.trim() === '' ? loadRecent().length : 0;
      const allCmds = [...(showRecent && input.value.trim() === '' ? loadRecent().map(id => COMMANDS.find(c => c.id === id)).filter(Boolean) : []), ...filtered];
      const firstEnabled = allCmds.findIndex(cmd => !cmd.disabled);
      if (firstEnabled === -1) return;
      selectedIndex = firstEnabled;
      renderList();
      const sel = list.querySelector('.selected');
      if (sel) sel.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    }

    function jumpToLast() {
      const recentCount = showRecent && input.value.trim() === '' ? loadRecent().length : 0;
      const allCmds = [...(showRecent && input.value.trim() === '' ? loadRecent().map(id => COMMANDS.find(c => c.id === id)).filter(Boolean) : []), ...filtered];
      const lastEnabled = allCmds.findLastIndex(cmd => !cmd.disabled);
      if (lastEnabled === -1) return;
      selectedIndex = lastEnabled;
      renderList();
      const sel = list.querySelector('.selected');
      if (sel) sel.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    }

    function showShortcutsHelp() {
      const help = [
        `${MOD}K — Apri palette comandi`,
        `${MOD}Enter — Invia task`,
        `${MOD}N — Nuova conversazione`,
        `${MOD}H — Cronologia`,
        `${MOD}/ — Focus input`,
        `${MOD}${SHIFT}X — Pulisci contesto`,
        `${MOD}? — Mostra questo aiuto`,
        `↑↓ — Naviga messaggi/lista`,
        `Esc — Chiudi palette/annulla`
      ].join('\n');
      alert('Scorciatoie LIA:\n\n' + help);
    }

    // Hotkey parser helper (inspired by fponticelli/llui watchHotkey pattern)
    function parseHotkey(combo) {
      const parts = combo.toLowerCase().split('+');
      return {
        key: parts[parts.length - 1] ?? '',
        wantMod: parts.includes('mod'),
        wantShift: parts.includes('shift'),
        wantAlt: parts.includes('alt')
      };
    }

    function matchesHotkey(e, parsed) {
      if (e.key.toLowerCase() !== parsed.key) return false;
      if (parsed.wantMod && !(e.metaKey || e.ctrlKey)) return false;
      if (!parsed.wantMod && (e.metaKey || e.ctrlKey)) return false;
      if (parsed.wantShift !== e.shiftKey) return false;
      if (parsed.wantAlt !== e.altKey) return false;
      return true;
    }

    const TOGGLE_HOTKEY = parseHotkey('mod+k');
    const SLASH_HOTKEY = parseHotkey('/');

    // Event listeners
    input.addEventListener('input', () => debouncedFilter(input.value));
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); navigate(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); navigate(-1); }
      else if (e.key === 'Home') { e.preventDefault(); jumpToFirst(); }
      else if (e.key === 'End') { e.preventDefault(); jumpToLast(); }
      else if (e.key === 'PageUp') { e.preventDefault(); navigate(-10); }
      else if (e.key === 'PageDown') { e.preventDefault(); navigate(10); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        const recentCount = showRecent && input.value.trim() === '' ? loadRecent().length : 0;
        const cmd = selectedIndex < recentCount
          ? COMMANDS.find(c => c.id === loadRecent()[selectedIndex])
          : filtered[selectedIndex - recentCount];
        if (cmd) execute(cmd);
      }
      else if (e.key === 'Escape') {
        e.preventDefault();
        if (input.value.trim() !== '') {
          input.value = '';
          debouncedFilter('');
        } else {
          closePalette();
          taskInput.focus();
        }
      }
    });

    overlay.addEventListener('click', e => { if (e.target === overlay) closePalette(); });

    document.addEventListener('keydown', e => {
      // ⌘K / Ctrl+K — toggle palette
      if (matchesHotkey(e, TOGGLE_HOTKEY)) {
        e.preventDefault();
        if (overlay.classList.contains('open')) closePalette();
        else openPalette();
      }

      // Slash-to-open: '/' opens palette when not typing in an input/textarea/contenteditable
      // Inspired by next-cmdk (slashToOpen: true) and GitHub/Linear patterns
      if (matchesHotkey(e, SLASH_HOTKEY)) {
        const active = document.activeElement;
        const isTyping = active &&
          (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable);
        if (!isTyping) {
          e.preventDefault();
          if (!overlay.classList.contains('open')) openPalette();
        }
      }
    });

    // Focus trap with restoration (inspired by The-AI-Alliance/semiont & claude-rover/frontend)
    let lastFocusedElement = null;
    function trapFocus(container, previouslyFocused) {
      const focusables = container.querySelectorAll('input, [role="option"], button, a[href], [tabindex]:not([tabindex="-1"])');
      const first = focusables[0], last = focusables[focusables.length-1];
      if (previouslyFocused) lastFocusedElement = previouslyFocused;
      container.addEventListener('keydown', function trap(e) {
        if (e.key !== 'Tab') return;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      });
      return () => container.removeEventListener('keydown', trap);
    }
    function restoreFocus() { if (lastFocusedElement) lastFocusedElement.focus(); lastFocusedElement = null; }

    function openPalette() {
      const previouslyFocused = document.activeElement;
      overlay.classList.add('open');
      input.value = '';
      showRecent = true;
      filtered = COMMANDS;
      selectedIndex = 0;
      renderList();
      updateFooter();
      input.focus();
      document.body.style.overflow = 'hidden';
      trapFocus(overlay, previouslyFocused);
    }

    function closePalette() {
      overlay.classList.remove('open');
      document.body.style.overflow = '';
      restoreFocus();
    }
  })();


// Lightweight sparkline draw-in animation (inspired by neo-charts entry animations)
  function initSparklines() {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      document.querySelectorAll('.stat-spark polyline').forEach(p => p.style.strokeDashoffset = '0');
      return;
    }
    document.querySelectorAll('.stat-spark polyline').forEach((polyline, i) => {
      const length = polyline.getTotalLength();
      polyline.style.strokeDashoffset = length;
      polyline.style.strokeDasharray = length;
      setTimeout(() => {
        polyline.style.strokeDashoffset = '0';
      }, 150 + i * 80);
    });
  }

  // ---------------- UI ENHANCEMENTS ----------------
  const SIDEBAR_KEY = 'lia-sidebar-collapsed';

  const EMPTY_ILLUSTRATION = `
    <svg viewBox="0 0 160 112" aria-hidden="true" focusable="false">
      <g class="ill-float">
        <rect class="ill-window" x="18" y="8" width="124" height="96" rx="14"></rect>
        <path class="ill-titlebar" d="M18 22a14 14 0 0 1 14-14h96a14 14 0 0 1 14 14v4H18z"></path>
        <circle class="ill-dot" cx="32" cy="16" r="2.5"></circle>
        <circle class="ill-dot" cx="41" cy="16" r="2.5" opacity=".4"></circle>
        <circle class="ill-dot" cx="50" cy="16" r="2.5" opacity=".2"></circle>
        <line class="ill-bar" x1="34" y1="42" x2="84" y2="42"></line>
        <line class="ill-bar" x1="34" y1="52" x2="68" y2="52" opacity=".6"></line>
        <line class="ill-bar" x1="34" y1="62" x2="90" y2="62" opacity=".4"></line>
        <path class="ill-line" d="M90 70 L112 54 M90 72 L112 88"></path>
        <circle class="ill-ring" cx="80" cy="71" r="13"></circle>
        <circle class="ill-ring ill-ring--2" cx="80" cy="71" r="13"></circle>
        <circle class="ill-node-core" cx="80" cy="71" r="9"></circle>
        <path class="ill-glyph" d="M80 65l1.8 3.8 4.2.6-3 3 .7 4.2L80 74.6l-3.7 2 .7-4.2-3-3 4.2-.6z"></path>
        <g class="ill-node"><circle cx="116" cy="52" r="5"></circle></g>
        <g class="ill-node ill-node--2"><circle cx="116" cy="90" r="5"></circle></g>
        <g class="ill-node ill-node--3"><circle cx="44" cy="82" r="4"></circle></g>
        <path class="ill-spark" d="M132 30v8M128 34h8"></path>
        <path class="ill-spark ill-spark--2" d="M28 92v6M25 95h6"></path>
      </g>
    </svg>`;

  function initEmptyIllustration() {
    const icon = emptyState && emptyState.querySelector('.empty-state-icon');
    if (!icon || icon.dataset.illustrationReady) return;
    icon.classList.add('empty-illustration');
    icon.innerHTML = EMPTY_ILLUSTRATION;
    icon.dataset.illustrationReady = '1';
  }

  function applySidebarState(collapsed) {
    document.documentElement.dataset.sidebar = collapsed ? 'collapsed' : 'expanded';
    const btn = $('sidebarToggle');
    if (!btn) return;
    btn.setAttribute('aria-expanded', String(!collapsed));
    btn.setAttribute('aria-label', collapsed ? 'Espandi barra laterale' : 'Riduci barra laterale');
    btn.title = (collapsed ? 'Espandi' : 'Riduci') + ' sidebar (Ctrl+Shift+B)';
  }

  function initSidebarToggle() {
    const topbar = document.querySelector('.main-topbar');
    if (!topbar || $('sidebarToggle')) return;
    topbar.insertAdjacentHTML('afterbegin', `
      <button class="sidebar-toggle press-squish" id="sidebarToggle" type="button"
              aria-controls="historyList" aria-expanded="true"
              aria-label="Riduci barra laterale" title="Riduci sidebar (Ctrl+Shift+B)">
        <svg class="icon-collapse" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"></rect><path d="M9 4v16"></path><path d="M15 10l-2 2 2 2"></path></svg>
        <svg class="icon-expand" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"></rect><path d="M9 4v16"></path><path d="M6 10l2 2-2 2"></path></svg>
      </button>`);
    let collapsed = false;
    try { collapsed = localStorage.getItem(SIDEBAR_KEY) === '1'; } catch {}
    applySidebarState(collapsed);
    $('sidebarToggle').addEventListener('click', () => {
      collapsed = !collapsed;
      try { localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0'); } catch {}
      applySidebarState(collapsed);
    });
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'B' || e.key === 'b')) {
        e.preventDefault();
        $('sidebarToggle').click();
      }
    });
    window.addEventListener('storage', e => {
      if (e.key === SIDEBAR_KEY) {
        collapsed = e.newValue === '1';
        applySidebarState(collapsed);
      }
    });
  }

  // Keyboard ripple trigger for accessible click feedback
  function initKeyboardRipple() {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;
    const rippleSelectors = [
      '.new-task-btn',
      '.empty-state .cta-btn',
      '.send-btn:not(:disabled)',
      '.theme-toggle',
      '.stop',
      '.sidebar-toggle'
    ];
    rippleSelectors.forEach(sel => {
      document.querySelectorAll(sel).forEach(btn => {
        btn.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') {
            btn.classList.add('keyboard-ripple');
            setTimeout(() => btn.classList.remove('keyboard-ripple'), 200);
          }
        });
      });
    });
  }
  initSidebarToggle(); initEmptyIllustration(); initSparklines(); initKeyboardRipple();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLIAApp, { once: true });
  } else {
    initLIAApp();
  }
