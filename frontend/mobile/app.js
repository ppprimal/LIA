(function () {
  'use strict';

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/mobile/sw.js').catch(function () {});
  }

  const BASE_URL_KEY = 'lia_mobile_base_url';
  const SESSION_ID_KEY = 'lia_mobile_session_id';

  const elSidebar = document.getElementById('sidebar');
  const elSidebarOverlay = document.getElementById('sidebarOverlay');
  const elStatusDot = document.getElementById('statusDot');
  const elPanelSettings = document.getElementById('panelSettings');
  const elPanelMain = document.getElementById('panelMain');
  const elInputBaseUrl = document.getElementById('inputBaseUrl');
  const elInputSession = document.getElementById('inputSessionId');
  const elInputTask = document.getElementById('inputTask');
  const elBtnSend = document.getElementById('btnSend');
  const elBtnMenu = document.getElementById('btnMenu');
  const elBtnPalette = document.getElementById('btnPalette');
  const elBtnSave = document.getElementById('btnSaveSettings');
  const elBtnClose = document.getElementById('btnCloseSettings');
  const elBtnClear = document.getElementById('btnClear');
  const elNavClose = document.getElementById('navClose');
  const elNavHome = document.getElementById('navHome');
  const elNavHistory = document.getElementById('navHistory');
  const elNavSettings = document.getElementById('navSettings');
  const elNavInfo = document.getElementById('navInfo');
  const elRisposta = document.getElementById('risposta');
  const elEventsList = document.getElementById('eventsList');
  const elPillConn = document.getElementById('pillConn');
  const tplEvent = document.getElementById('tplEvent');
  const elPalette = document.getElementById('palette');
  const elPaletteBackdrop = document.getElementById('paletteBackdrop');
  const elPaletteInput = document.getElementById('paletteInput');
  const elPaletteList = document.getElementById('paletteList');
  const elToastContainer = document.getElementById('toastContainer');

  let baseUrl = localStorage.getItem(BASE_URL_KEY) || '';
  if (baseUrl && window.location.protocol === 'https:' && baseUrl.startsWith('http://')) {
    localStorage.removeItem(BASE_URL_KEY);
    baseUrl = '';
  }
  let sessionId = localStorage.getItem(SESSION_ID_KEY) || '';
  let lastSeq = 0;
  let polling = false;
  let runningTaskId = null;
  let pollTimer = null;

  if (!baseUrl) baseUrl = window.location.origin + (window.location.pathname.startsWith('/mobile') ? '/mobile' : '');
  if (baseUrl === window.location.origin && window.location.pathname.startsWith('/mobile')) baseUrl += '/mobile';
  if (!sessionId) sessionId = 'mobile-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);

  elInputBaseUrl.value = baseUrl;
  elInputSession.value = sessionId;

  function nowStr() {
    const d = new Date();
    return d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function setConn(online) {
    if (online) {
      elStatusDot.classList.add('online');
      elPillConn.textContent = 'connesso';
      elPillConn.classList.add('online');
    } else {
      elStatusDot.classList.remove('online');
      elPillConn.textContent = 'disconnesso';
      elPillConn.classList.remove('online');
    }
  }

  function toast(msg, ms) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    elToastContainer.appendChild(el);
    const timeout = ms !== undefined ? ms : 2500;
    setTimeout(function () {
      el.style.opacity = '0';
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 300);
    }, timeout);
  }

  function addEvent(ev, data) {
    const clone = tplEvent.content.cloneNode(true);
    const div = clone.firstElementChild;
    const chip = div.querySelector('.chip');
    const time = div.querySelector('.time');
    const txt = div.querySelector('.txt');
    div.dataset.event = ev;
    chip.textContent = ev;
    chip.className = 'chip ' + ev;
    time.textContent = nowStr();
    let rendered = '';
    if (data && typeof data === 'object') {
      if (typeof data.text === 'string') rendered = data.text;
      else if (typeof data.delta === 'string') rendered = data.delta;
      else if (typeof data.message === 'string') rendered = data.message;
      else if (data.taskId) rendered = 'taskId=' + data.taskId + (data.tool ? ' tool=' + data.tool : '') + (data.status !== undefined ? ' status=' + data.status : '');
      else rendered = JSON.stringify(data).slice(0, 400);
    } else if (typeof data === 'string') {
      rendered = data;
    }
    txt.textContent = rendered;
    if (ev === 'error') txt.classList.add('err');
    elEventsList.appendChild(div);
    elEventsList.scrollTop = elEventsList.scrollHeight;
    return div;
  }

  function appendToken(delta) {
    if (!delta) return;
    if (elRisposta.querySelector('.empty')) elRisposta.querySelector('.empty').remove();
    const span = document.createElement('div');
    span.className = 'tok';
    span.textContent = delta;
    elRisposta.appendChild(span);
    elRisposta.scrollTop = elRisposta.scrollHeight;
  }

  function showFinal(text) {
    const d = document.createElement('div');
    d.className = 'final';
    d.textContent = (text || '').trim() || 'Task completato.';
    elRisposta.appendChild(d);
    elRisposta.scrollTop = elRisposta.scrollHeight;
  }

  function clearRisposta() {
    elRisposta.innerHTML = '<div class="empty">Nessuna risposta ancora.</div>';
  }

  function taskText() { return elInputTask.value.trim(); }

  async function fetchEvents() {
    if (polling) return;
    polling = true;
    try {
      const url = baseUrl + '/api/events?sessionId=' + encodeURIComponent(sessionId) + '&since=' + lastSeq;
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const events = json.events || [];
      if (json.lastSeq !== undefined) lastSeq = json.lastSeq;
      if (json.runningTaskId !== undefined) runningTaskId = json.runningTaskId;
      setConn(true);
      let hadToken = false;
      for (const e of events) {
        if (e.event === 'token' && e.data && e.data.delta) {
          appendToken(e.data.delta);
          hadToken = true;
        } else if (e.event === 'done') {
          addEvent('done', e.data || { text: 'Task completato.' });
          showFinal(e.data && e.data.text);
          toast('Task completato.');
        } else if (e.event === 'error') {
          addEvent('error', e.data || { text: 'Errore.' });
          toast("Errore durante l'esecuzione.", 4000);
        } else if (e.event === 'user') {
          addEvent('user', e.data || { text: taskText() });
        } else {
          addEvent(e.event || 'status', e.data || {});
        }
      }
      if (!hadToken && events.length === 0 && runningTaskId) {
        addEvent('status', { text: 'elaborazione in corso...' });
      }
      if (runningTaskId) { if (!pollTimer) startPolling(); } else { stopPolling(); }
    } catch (err) {
      const origineDefault = window.location.origin + '/mobile';
      if (baseUrl !== origineDefault) {
        baseUrl = origineDefault;
        localStorage.setItem(BASE_URL_KEY, baseUrl);
        elInputBaseUrl.value = baseUrl;
        addEvent('status', { text: 'Base URL irraggiungibile: ripiego su ' + baseUrl });
        polling = false;
        return fetchEvents();
      }
      setConn(false);
      addEvent('error', { text: 'Impossibile contattare ' + baseUrl + ': ' + String(err.message).slice(0, 200) });
    } finally {
      polling = false;
    }
  }

  async function sendTask() {
    const task = taskText();
    if (!task) { elInputTask.focus(); return; }
    if (!baseUrl) { addEvent('error', { text: 'Imposta prima l\'indirizzo del PC.' }); return; }
    elBtnSend.disabled = true;
    elBtnSend.textContent = 'Invio...';
    clearRisposta();
    elEventsList.innerHTML = '';
    addEvent('user', { text: task, taskId: 'invio' });
    try {
      const res = await fetch(baseUrl + '/api/task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task: task, sessionId: sessionId })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      runningTaskId = json.taskId || null;
      lastSeq = 0;
      addEvent('status', { text: 'Task inviato (taskId=' + runningTaskId + '). Attendo eventi...' });
      toast('Task inviato.');
      await fetchEvents();
    } catch (err) {
      addEvent('error', { text: 'Invio fallito: ' + String(err.message).slice(0, 200) });
      toast('Invio fallito.', 4000);
    } finally {
      elBtnSend.disabled = false;
      elBtnSend.textContent = 'Invia';
    }
  }

  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(function () {
      if (runningTaskId) fetchEvents();
    }, 2000);
  }

  function stopPolling() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  function saveSettings() {
    const b = elInputBaseUrl.value.trim();
    const s = elInputSession.value.trim();
    if (b) { baseUrl = b; localStorage.setItem(BASE_URL_KEY, baseUrl); }
    if (s) { sessionId = s; localStorage.setItem(SESSION_ID_KEY, sessionId); }
    lastSeq = 0;
    runningTaskId = null;
    elEventsList.innerHTML = '';
    clearRisposta();
    addEvent('status', { text: 'Impostazioni salvate. Base URL: ' + baseUrl });
    toast('Impostazioni salvate.');
    closeSettings();
  }

  function openSettings() { elPanelSettings.classList.add('open'); elPanelMain.style.display = 'none'; }
  function closeSettings() { elPanelSettings.classList.remove('open'); elPanelMain.style.display = 'flex'; }

  function openSidebar() { elSidebar.hidden = false; elSidebarOverlay.hidden = false; setTimeout(function () { elSidebar.classList.add('open'); }, 10); }
  function closeSidebar() { elSidebar.classList.remove('open'); setTimeout(function () { elSidebar.hidden = true; elSidebarOverlay.hidden = true; }, 200); }

  function openPalette() {
    elPalette.hidden = false;
    elPaletteBackdrop.hidden = false;
    elPaletteInput.value = '';
    elPaletteInput.focus();
    renderPalette('');
  }
  function closePalette() { elPalette.hidden = true; elPaletteBackdrop.hidden = true; }

  function renderPalette(filter) {
    const cmds = [
      { key: 'home', label: 'Conversazione', hint: 'Cmd+1' },
      { key: 'history', label: 'Cronologia', hint: 'Cmd+2' },
      { key: 'settings', label: 'Impostazioni', hint: 'Cmd+,' },
      { key: 'clear', label: 'Svuota eventi', hint: '' },
      { key: 'close', label: 'Chiudi palette', hint: 'Esc' }
    ];
    const f = filter.toLowerCase();
    elPaletteList.innerHTML = '';
    cmds.forEach(function (c) {
      if (c.label.toLowerCase().indexOf(f) === -1 && f !== '') return;
      const div = document.createElement('div');
      div.className = 'palette-item';
      div.innerHTML = '<span>' + c.label + '</span>' + (c.hint ? '<span class="kbd">' + c.hint + '</span>' : '');
      div.addEventListener('click', function () { executePalette(c.key); closePalette(); });
      elPaletteList.appendChild(div);
    });
  }

  function executePalette(key) {
    if (key === 'home') { closeSidebar(); }
    else if (key === 'history') { toast('Cronologia non ancora disponibile.'); }
    else if (key === 'settings') { openSettings(); closeSidebar(); closePalette(); return; }
    else if (key === 'clear') { elEventsList.innerHTML = ''; clearRisposta(); lastSeq = 0; addEvent('status', { text: 'Eventi svuotati.' }); toast('Eventi svuotati.'); }
    else if (key === 'close') { return; }
    closeSidebar();
  }

  elBtnSend.addEventListener('click', sendTask);
  elInputTask.addEventListener('keypress', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendTask(); }
  });
  elInputTask.addEventListener('input', function () { elInputTask.style.height = 'auto'; elInputTask.style.height = Math.min(elInputTask.scrollHeight, 120) + 'px'; });

  elBtnMenu.addEventListener('click', openSidebar);
  elNavClose.addEventListener('click', closeSidebar);
  elSidebarOverlay.addEventListener('click', closeSidebar);
  elNavHome.addEventListener('click', function () { closeSidebar(); });
  elNavHistory.addEventListener('click', function () { toast('Cronologia non ancora disponibile.'); closeSidebar(); });
  elNavSettings.addEventListener('click', function () { openSettings(); closeSidebar(); });
  elNavInfo.addEventListener('click', function () { toast('LIA Mobile - PWA per comandare LIA dal telefono.'); closeSidebar(); });

  elBtnSave.addEventListener('click', saveSettings);
  elBtnClose.addEventListener('click', closeSettings);
  elBtnClear.addEventListener('click', function () {
    elEventsList.innerHTML = '';
    clearRisposta();
    lastSeq = 0;
    addEvent('status', { text: 'Eventi svuotati.' });
  });

  elBtnPalette.addEventListener('click', openPalette);
  elPaletteBackdrop.addEventListener('click', closePalette);
  elPaletteInput.addEventListener('input', function (e) { renderPalette(e.target.value); });

  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); openPalette(); }
    if (e.key === 'Escape') { closePalette(); if (!elSidebar.hidden) closeSidebar(); if (elPanelSettings.classList.contains('open')) closeSettings(); }
  });

  window.addEventListener('beforeunload', stopPolling);

  renderSecurityNotice();
  setConn(false);
  startPolling();
  fetchEvents();

  function renderSecurityNotice() {
    const el = document.getElementById('noticeSecurity');
    if (!el) return;
    el.innerHTML = '<strong>Sicurezza fuori casa.</strong><br>' +
      '<span style="color:#10b981">OK</span> Tailscale: rete mesh privata WireGuard tra telefono e PC, niente porte aperte su internet, traffico cifrato end-to-end.<br>' +
      '<span style="color:#f59e0b">ATTENZIONE</span> Tunnel cloud (Cloudflare/ngrok): espone il PC su URL pubblico; usare solo con autenticazione.';
  }
})();
