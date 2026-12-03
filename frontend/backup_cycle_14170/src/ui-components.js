(function () {
  'use strict';

  function toastContainer() {
    var c = document.getElementById('liaToastContainer');
    if (!c) {
      c = document.createElement('div');
      c.id = 'liaToastContainer';
      c.className = 'lia-toast-container';
      c.setAttribute('role', 'status');
      c.setAttribute('aria-live', 'polite');
      document.body.appendChild(c);
    }
    return c;
  }

  window.liaToast = function (message, type, duration) {
    type = type || 'info';
    duration = duration || 3000;
    var el = document.createElement('div');
    el.className = 'lia-toast lia-toast--' + type;
    el.setAttribute('role', 'status');
    el.textContent = message;
    var close = document.createElement('button');
    close.className = 'lia-toast__close';
    close.setAttribute('aria-label', 'Chiudi');
    close.textContent = 'chiudi';
    close.addEventListener('click', function () { if (el.isConnected) el.remove(); });
    el.appendChild(close);
    toastContainer().appendChild(el);
    setTimeout(function () { if (el.isConnected) el.remove(); }, duration);
    return el;
  };

  window.liaModal = function (title, bodyHtml, actions) {
    var overlay = document.createElement('div');
    overlay.className = 'lia-modal-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    var modal = document.createElement('div');
    modal.className = 'lia-modal';
    var h = document.createElement('h2');
    h.className = 'lia-modal__title';
    h.textContent = title;
    var b = document.createElement('div');
    b.className = 'lia-modal__body';
    b.innerHTML = bodyHtml;
    modal.appendChild(h);
    modal.appendChild(b);
    if (actions && actions.length) {
      var a = document.createElement('div');
      a.className = 'lia-modal__actions';
      actions.forEach(function (act) {
        var btn = document.createElement('button');
        btn.className = 'lia-modal__btn';
        btn.textContent = act.label;
        btn.addEventListener('click', function () { if (act.onClick) act.onClick(); overlay.remove(); });
        a.appendChild(btn);
      });
      modal.appendChild(a);
    }
    overlay.appendChild(modal);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
    var first = modal.querySelector('button');
    if (first) first.focus();
    return overlay;
  };

  window.liaConfirm = function (title, message, onConfirm, onCancel) {
    return window.liaModal(title, '<p class="lia-confirm-msg">' + message + '</p>', [
      { label: 'Annulla', onClick: onCancel },
      { label: 'Conferma', onClick: onConfirm }
    ]);
  };

  window.liaCopyToClipboard = function (text, btn) {
    navigator.clipboard.writeText(text).then(function () {
      if (btn) {
        var orig = btn.textContent;
        btn.textContent = 'Copiato';
        setTimeout(function () { btn.textContent = orig; }, 1200);
      }
      window.liaToast('Copiato negli appunti', 'success', 1500);
    }).catch(function () {
      window.liaToast('Copia fallita', 'error', 2000);
    });
  };

  // Tooltip delegation su [data-tooltip]
  var tip = null;
  document.addEventListener('mouseover', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-tooltip]') : null;
    if (!t) return;
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'liaTooltip';
      tip.className = 'lia-tooltip';
      document.body.appendChild(tip);
    }
    tip.textContent = t.getAttribute('data-tooltip');
    var r = t.getBoundingClientRect();
    tip.style.left = (r.left + r.width / 2 - tip.offsetWidth / 2) + 'px';
    tip.style.top = (r.top - tip.offsetHeight - 8) + 'px';
    tip.hidden = false;
  });
  document.addEventListener('mouseout', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-tooltip]') : null;
    if (t && tip) tip.hidden = true;
  });

  window.liaComponents = { toast: window.liaToast, modal: window.liaModal, confirm: window.liaConfirm, copy: window.liaCopyToClipboard };
})();
