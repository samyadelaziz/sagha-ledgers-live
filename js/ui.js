/* دفاتر الصاغة — UI primitives: toasts, popovers, modals, confirm dialog */
(function (S) {
  'use strict';

  const TOAST_ICONS = { success: 'i-check', error: 'i-alert', info: 'i-info' };

  S.toast = function (message, type, options) {
    if (!type) type = 'success';
    options = options || {};
    const root = S.els.toastRoot;
    if (!root) return;
    while (root.children.length >= 3) root.firstElementChild.remove();

    const toast = document.createElement('div');
    toast.className = 'toast ' + type;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

    const icon = document.createElement('span');
    icon.className = 'toast-icon';
    icon.innerHTML = '<svg class="icon"><use href="#' + (TOAST_ICONS[type] || 'i-check') + '"/></svg>';
    const msg = document.createElement('span');
    msg.className = 'toast-msg';
    msg.textContent = message;
    toast.append(icon, msg);

    let timer = null;
    let dismissed = false;
    const dismiss = function () {
      if (dismissed) return;
      dismissed = true;
      if (timer) clearTimeout(timer);
      toast.classList.add('is-leaving');
      setTimeout(function () { toast.remove(); }, 220);
    };

    if (options.actionLabel && typeof options.onAction === 'function') {
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'toast-action';
      action.textContent = options.actionLabel;
      action.addEventListener('click', function () {
        dismiss();
        try { options.onAction(); } catch (err) { console.error(err); }
      });
      toast.append(action);
    }

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'إغلاق');
    close.innerHTML = '<svg class="icon"><use href="#i-x"/></svg>';
    close.addEventListener('click', dismiss);
    toast.append(close);

    root.append(toast);
    const delay = options.duration || (type === 'error' ? 7000 : (options.actionLabel ? 6500 : 3600));
    timer = setTimeout(dismiss, delay);
  };

  /* ---------- Popover ---------- */
  S.closePopover = function (restoreFocus) {
    const el = S.els.popover;
    if (!el) return;
    const anchor = S.popoverState && S.popoverState.anchor;
    el.hidden = true;
    el.innerHTML = '';
    S.popoverState = null;
    if (restoreFocus && anchor && anchor.isConnected) {
      try { anchor.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
    }
  };

  S.openPopover = function (anchor, items) {
    const el = S.els.popover;
    if (!el || !anchor) return;
    el.hidden = true;
    el.innerHTML = '';

    let html = '';
    items.forEach(function (item, idx) {
      if (item.header) {
        html += '<div class="popover-title">' + S.escapeHTML(item.header) + '</div>';
        return;
      }
      if (item.separator) {
        html += '<div class="popover-sep" role="separator"></div>';
        return;
      }
      html += '<button type="button" class="popover-item' + (item.danger ? ' danger' : '') + '" role="menuitem" data-pop-idx="' + idx + '"' + (item.disabled ? ' disabled' : '') + '>' +
        '<svg class="icon"><use href="#i-' + (item.icon || 'check') + '"/></svg>' +
        '<span class="item-label">' + S.escapeHTML(item.label || '') + '</span></button>';
    });

    el.innerHTML = html;
    el.hidden = false;
    el.style.left = '0px';
    el.style.top = '0px';

    const rect = anchor.getBoundingClientRect();
    const pw = el.offsetWidth;
    const ph = el.offsetHeight;
    let left = rect.right - pw;
    left = Math.max(8, Math.min(left, window.innerWidth - pw - 8));
    let top = rect.bottom + 6;
    if (top + ph > window.innerHeight - 8) top = rect.top - ph - 6;
    top = Math.max(8, Math.min(top, window.innerHeight - ph - 8));
    el.style.left = left + 'px';
    el.style.top = top + 'px';

    S.popoverState = { anchor: anchor, openedAt: Date.now() };

    el.querySelectorAll('.popover-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const item = items[Number(btn.dataset.popIdx)];
        S.closePopover(false);
        if (item && typeof item.onClick === 'function') item.onClick();
      });
    });

    const first = el.querySelector('.popover-item:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
  };

  S.togglePopover = function (anchor, itemsFn) {
    if (S.popoverState && S.popoverState.anchor === anchor) {
      S.closePopover(true);
      return;
    }
    S.openPopover(anchor, itemsFn());
  };

  document.addEventListener('keydown', function (e) {
    const el = S.els.popover;
    if (!el || el.hidden) return;
    const items = Array.from(el.querySelectorAll('.popover-item:not(:disabled)'));
    if (!items.length) return;
    const current = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(current + 1 + items.length) % items.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(current - 1 + items.length) % items.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1].focus();
    }
  });

  /* ---------- Modal ---------- */
  S.getFocusable = function (container) {
    const selector = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(container.querySelectorAll(selector)).filter(function (el) {
      return !el.closest('[hidden]') && el.getClientRects().length > 0;
    });
  };

  S.closeModal = function () {
    const root = S.els.modalRoot;
    if (!root || !root.firstElementChild) return;
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    const prev = S.lastFocusBeforeModal;
    S.lastFocusBeforeModal = null;
    if (prev && prev.isConnected && typeof prev.focus === 'function') {
      try { prev.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
    }
    const onClose = S.modalOnClose;
    S.modalOnClose = null;
    if (typeof onClose === 'function') onClose();
  };

  S.openModal = function (options) {
    const root = S.els.modalRoot;
    if (!root) return;
    const active = document.activeElement;
    if (active && active !== document.body && !root.contains(active)) S.lastFocusBeforeModal = active;

    root.innerHTML = options.html;
    S.modalOnClose = typeof options.onClose === 'function' ? options.onClose : null;
    document.body.classList.add('modal-open');
    const overlay = root.querySelector('.modal-overlay');
    const modal = root.querySelector('.modal');
    if (!modal) return;

    const close = function () { S.closeModal(); };
    if (overlay) {
      overlay.addEventListener('mousedown', function (e) {
        if (e.target === overlay) close();
      });
    }
    root.querySelectorAll('[data-modal-close], [data-modal-cancel]').forEach(function (btn) {
      btn.addEventListener('click', close);
    });
    if (typeof options.onMount === 'function') options.onMount(modal, close);

    requestAnimationFrame(function () {
      if (!root.contains(modal)) return;
      const target = modal.querySelector(options.initialFocus || 'input:not([type="radio"]):not([type="checkbox"]), select, textarea, .modal-actions .btn-primary, .modal-actions .btn-danger');
      const fallback = target || modal.querySelector('button');
      if (fallback) fallback.focus({ preventScroll: true });
    });
  };

  S.openConfirm = function (options) {
    const danger = options.danger !== false;
    const icon = options.icon || (danger ? 'i-trash' : 'i-info');
    const confirmIcon = options.confirmIcon || (danger ? 'i-trash' : 'i-check');
    const html =
      '<div class="modal-overlay" data-modal-overlay>' +
        '<div class="modal modal-sm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">' +
          '<button type="button" class="modal-close" data-modal-close aria-label="إغلاق"><svg class="icon"><use href="#i-x"/></svg></button>' +
          '<div class="modal-head">' +
            '<span class="modal-head-icon' + (danger ? ' is-danger' : '') + '"><svg class="icon"><use href="#' + icon + '"/></svg></span>' +
            '<div><h2 id="confirm-title">' + S.escapeHTML(options.title || 'تأكيد الإجراء') + '</h2></div>' +
          '</div>' +
          '<p class="confirm-text">' + (options.message || '') + '</p>' +
          (options.note ? '<p class="confirm-note">' + S.escapeHTML(options.note) + '</p>' : '') +
          '<div class="modal-actions">' +
            '<button type="button" class="btn btn-ghost" data-modal-cancel>' + S.escapeHTML(options.cancelText || 'إلغاء') + '</button>' +
            '<button type="button" class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" data-confirm-ok>' +
              '<svg class="icon"><use href="#' + confirmIcon + '"/></svg><span>' + S.escapeHTML(options.confirmText || 'تأكيد') + '</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    S.openModal({
      html: html,
      initialFocus: '[data-modal-cancel]',
      onMount: function (modal, close) {
        const ok = modal.querySelector('[data-confirm-ok]');
        ok.addEventListener('click', function () {
          close();
          if (typeof options.onConfirm === 'function') options.onConfirm();
        });
      }
    });
  };
})(window.Sagha = window.Sagha || {});
