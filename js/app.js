/* دفاتر الصاغة — app bootstrap, DOM events and inline editing */
(function (S) {
  'use strict';

  function cacheEls() {
    const $ = S.$;
    S.els.nav = $('#ledger-nav');
    S.els.todayDate = $('#today-date');
    S.els.sampleBanner = $('#sample-banner');
    S.els.btnClearAllSample = $('#btn-clear-all-sample');
    S.els.btnDismissSample = $('#btn-dismiss-sample');
    S.els.main = $('#main');
    S.els.pageIcon = $('#page-icon');
    S.els.pageEyebrow = $('#page-eyebrow');
    S.els.pageTitle = $('#page-title');
    S.els.pageDesc = $('#page-desc');
    S.els.summaryGrid = $('#summary-grid');
    S.els.searchInput = $('#search-input');
    S.els.searchClear = $('#search-clear');
    S.els.filterInfo = $('#filter-info');
    S.els.btnAddCol = $('#btn-add-col');
    S.els.btnExport = $('#btn-export');
    S.els.btnPrint = $('#btn-print');
    S.els.btnLedgerMenu = $('#btn-ledger-menu');
    S.els.tableScroll = $('#table-scroll');
    S.els.table = $('#ledger-table');
    S.els.tableHead = $('#table-head');
    S.els.tableBody = $('#table-body');
    S.els.btnAddRow = $('#btn-add-row');
    S.els.btnAddRowBottom = $('#btn-add-row-bottom');
    S.els.saveStatus = $('#save-status');
    S.els.saveText = $('#save-text');
    S.els.btnBackup = $('#btn-backup');
    S.els.btnImport = $('#btn-import');
    S.els.btnFooterBackup = $('#btn-footer-backup');
    S.els.popover = $('#popover');
    S.els.modalRoot = $('#modal-root');
    S.els.toastRoot = $('#toast-root');
    S.els.fileImport = $('#file-import');
  }

  function renderToday() {
    const now = new Date();
    try {
      S.els.todayDate.textContent = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
      }).format(now);
    } catch (err) {
      S.els.todayDate.textContent = now.toLocaleDateString('ar-EG');
    }
  }

  /* ---------- Ledger menu ---------- */
  function openLedgerMenu(anchor) {
    if (!(S.hasPerm('export') || S.hasPerm('backup') || S.hasPerm('clear'))) return;
    S.togglePopover(anchor, function () {
      const ledger = S.currentLedger();
      const items = [{ header: ledger.name }];
      if (S.hasPerm('export')) {
        items.push({ icon: 'sheet', label: 'Excel — هذا الدفتر (.xlsx)', onClick: S.exportLedgerExcel });
        items.push({ icon: 'file-down', label: 'PDF — هذا الدفتر', onClick: S.printLedger });
        items.push({ icon: 'download', label: 'CSV — هذا الدفتر', onClick: S.exportCSV });
      }
      if (S.hasPerm('backup')) {
        items.push({ separator: true });
        items.push({ icon: 'layers', label: 'نسخة احتياطية شاملة (JSON)', onClick: S.exportBackup });
      }
      if (S.hasPerm('clear')) {
        items.push({ separator: true });
        items.push({ icon: 'eraser', label: 'تفريغ قيود هذا الدفتر', danger: true, disabled: ledger.rows.length === 0, onClick: S.clearLedgerRows });
        items.push({ icon: 'rotate', label: 'استعادة النموذج التجريبي', onClick: S.restoreSampleLedger });
      }
      return items;
    });
  }

  /* ---------- Export menu (current ledger) ---------- */
  function openExportMenu(anchor) {
    if (!S.requirePerm('export')) return;
    S.togglePopover(anchor, function () {
      const ledger = S.currentLedger();
      return [
        { header: 'تصدير ' + ledger.name },
        { icon: 'sheet', label: 'ملف Excel (.xlsx)', onClick: S.exportLedgerExcel },
        { icon: 'file-down', label: 'ملف PDF (طباعة / حفظ PDF)', onClick: S.printLedger },
        { icon: 'download', label: 'ملف CSV', onClick: S.exportCSV }
      ];
    });
  }

  /* ---------- Backup menu (all ledgers) ---------- */
  function openBackupMenu(anchor) {
    if (!S.requirePerm('backup')) return;
    S.togglePopover(anchor, function () {
      const total = S.getTotalRows();
      const items = [{ header: 'نسخة احتياطية لكل الدفاتر' }];
      items.push({ icon: 'download', label: 'JSON — للاستعادة داخل التطبيق', onClick: S.exportBackup });
      if (S.hasPerm('export')) {
        items.push({ icon: 'sheet', label: 'Excel — كل الدفاتر (' + total + ' قيد)', onClick: S.exportExcelAll });
        items.push({ icon: 'file-down', label: 'PDF — كل الدفاتر', onClick: S.printAllLedgers });
      }
      items.push({ separator: true });
      items.push({ icon: 'upload', label: 'استيراد نسخة JSON', onClick: function () { S.els.fileImport.click(); } });
      return items;
    });
  }

  /* ---------- Column header menu ---------- */
  function openColumnMenu(anchor, colId) {
    if (!S.requirePerm('manageColumns')) return;
    const ledger = S.currentLedger();
    const index = ledger.columns.findIndex(function (c) { return c.id === colId; });
    if (index < 0) return;
    S.openPopover(anchor, [
      { header: ledger.columns[index].name },
      { icon: 'edit', label: 'تعديل العمود', onClick: function () { S.openColumnModal({ mode: 'edit', colId: colId }); } },
      { icon: 'plus', label: 'إضافة عمود بعده', onClick: function () { S.openColumnModal({ mode: 'add', insertAfter: colId }); } },
      { icon: 'arrow-right', label: 'تقديم العمود', disabled: index === 0, onClick: function () { S.moveColumn(colId, -1); } },
      { icon: 'arrow-left', label: 'تأخير العمود', disabled: index === ledger.columns.length - 1, onClick: function () { S.moveColumn(colId, 1); } },
      { separator: true },
      { icon: 'trash', label: 'حذف العمود', danger: true, onClick: function () { S.requestDeleteColumn(colId); } }
    ]);
  }

  /* ---------- Inline editing ---------- */
  function cellContext(el) {
    const tr = el.closest('tr[data-row-id]');
    const td = el.closest('td[data-col-id]');
    if (!tr || !td) return null;
    const ledger = S.currentLedger();
    const row = ledger.rows.find(function (r) { return r.id === tr.dataset.rowId; });
    const col = ledger.columns.find(function (c) { return c.id === td.dataset.colId; });
    if (!row || !col) return null;
    return { row: row, col: col, ledger: ledger };
  }

  function invalidNumberNotice(el) {
    el.title = 'قيمة غير رقمية — صحّحها أو احذفها لتُحتسب في الإجمالي.';
    const now = Date.now();
    if (now - S.lastInvalidToastAt > 3000) {
      S.lastInvalidToastAt = now;
      S.toast('القيمة المدخلة ليست رقمًا صحيحًا، ولن تُحتسب في الإجمالي. صحّحها أو احذفها.', 'error', { duration: 4800 });
    }
  }

  function handleCellEdit(e) {
    const el = e.target.closest && e.target.closest('[data-cell-input]');
    if (!el || !S.els.tableBody.contains(el)) return;
    if (!S.hasPerm('editRows')) return;
    const ctx = cellContext(el);
    if (!ctx) return;
    let value = el.value;
    if (ctx.col.type === 'note') {
      value = value.replace(/\r\n?/g, '\n');
      S.autoGrow(el);
    }
    ctx.row.cells[ctx.col.id] = value;

    if (S.isNumericType(ctx.col.type)) {
      const invalid = value.trim() !== '' && !Number.isFinite(S.parseNumber(value));
      el.classList.toggle('is-invalid', invalid);
      if (invalid) invalidNumberNotice(el);
      else el.removeAttribute('title');
    } else if (el.tagName === 'SELECT') {
      el.classList.toggle('is-empty', !value);
    }

    S.scheduleSave();
    S.scheduleSummary();
  }

  function handleFocusOut(e) {
    const el = e.target.closest && e.target.closest('.cell-input.num');
    if (!el || !S.els.tableBody.contains(el)) return;
    if (!S.hasPerm('editRows')) return;
    const ctx = cellContext(el);
    if (!ctx) return;
    const raw = el.value;
    const trimmed = raw.trim();

    if (trimmed === '') {
      el.value = '';
      el.classList.remove('is-invalid');
      el.removeAttribute('title');
      if (ctx.row.cells[ctx.col.id] !== '') {
        ctx.row.cells[ctx.col.id] = '';
        S.scheduleSummary();
        S.scheduleSave();
      }
      return;
    }

    const n = S.parseNumber(raw);
    if (Number.isFinite(n)) {
      const normalized = String(n);
      el.value = normalized;
      el.classList.remove('is-invalid');
      el.removeAttribute('title');
      if (ctx.row.cells[ctx.col.id] !== normalized) {
        ctx.row.cells[ctx.col.id] = normalized;
        S.scheduleSummary();
        S.scheduleSave();
      }
    } else {
      el.classList.add('is-invalid');
      invalidNumberNotice(el);
    }
  }

  function handleCellKeydown(e) {
    const el = e.target.closest && e.target.closest('[data-cell-input]');
    if (!el) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      el.blur();
      return;
    }
    if (e.key !== 'Enter') return;

    if (el.tagName === 'TEXTAREA') {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        el.blur();
      }
      return;
    }
    if (e.isComposing || e.keyCode === 229) return;

    const tr = el.closest('tr[data-row-id]');
    const td = el.closest('td[data-col-id]');
    if (!tr || !td) return;
    e.preventDefault();
    const rows = S.getVisibleRows();
    const index = rows.findIndex(function (r) { return r.id === tr.dataset.rowId; });
    const next = rows[index + 1];
    if (!next) {
      el.blur();
      return;
    }
    const nextTr = S.els.tableBody.querySelector('tr[data-row-id="' + next.id + '"]');
    const target = nextTr && nextTr.querySelector('td[data-col-id="' + td.dataset.colId + '"] [data-cell-input]');
    if (!target) {
      el.blur();
      return;
    }
    target.focus({ preventScroll: true });
    if (target.tagName === 'INPUT' && target.type === 'text') {
      try { target.select(); } catch (err) { /* ignore */ }
    }
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function handleTableClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn || !S.els.tableBody.contains(btn)) return;
    const action = btn.dataset.action;
    if (action === 'clear-search') {
      S.clearSearch();
    } else if (action === 'add-row-empty') {
      S.addRow();
    } else if (action === 'delete-row') {
      if (!S.requirePerm('editRows')) return;
      const tr = btn.closest('tr[data-row-id]');
      if (tr) S.deleteRow(tr.dataset.rowId);
    } else if (action === 'duplicate-row') {
      if (!S.requirePerm('editRows')) return;
      const tr = btn.closest('tr[data-row-id]');
      if (tr) S.duplicateRow(tr.dataset.rowId);
    }
  }

  function handleHeadClick(e) {
    const sortBtn = e.target.closest('[data-action="sort"]');
    if (sortBtn) {
      S.toggleSort(sortBtn.dataset.colId);
      return;
    }
    const menuBtn = e.target.closest('[data-action="col-menu"]');
    if (menuBtn) {
      if (!S.requirePerm('manageColumns')) return;
      openColumnMenu(menuBtn, menuBtn.dataset.colId);
    }
  }

  /* ---------- Popover outside click / scroll / keyboard ---------- */
  function onDocPointerDown(e) {
    if (!S.popoverState) return;
    const el = S.els.popover;
    const t = e.target;
    if (!(t instanceof Node)) return;
    if (el.contains(t)) return;
    if (S.popoverState.anchor && S.popoverState.anchor.contains(t)) return;
    S.closePopover(false);
  }

  function onAnyScroll(e) {
    if (!S.popoverState) return;
    if (Date.now() - (S.popoverState.openedAt || 0) < 300) return;
    const pop = S.els.popover;
    const t = e.target;
    if (t instanceof Node && pop.contains(t)) return;
    S.closePopover(false);
  }

  function onDocKeydown(e) {
    if (e.key === 'Escape') {
      if (S.popoverState) { e.preventDefault(); S.closePopover(true); return; }
      if (S.els.modalRoot.firstElementChild) { e.preventDefault(); S.closeModal(); return; }
    }
    if (e.key === 'Tab' && S.els.modalRoot.firstElementChild) {
      const modal = S.els.modalRoot.querySelector('.modal');
      if (!modal) return;
      const items = S.getFocusable(modal);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!modal.contains(active)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    }
  }

  /* ---------- Bind all events once ---------- */
  function bindEvents() {
    S.els.nav.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-ledger]');
      if (btn) S.switchLedger(btn.dataset.ledger);
    });

    S.els.btnClearAllSample.addEventListener('click', S.clearAllSampleRows);
    S.els.btnDismissSample.addEventListener('click', function () {
      S.state.meta.noticeDismissed = true;
      S.saveState({ silent: true });
      S.renderBanner();
      S.toast('تم إخفاء التنبيه. يمكنك تفريغ القيود لاحقًا من قائمة الدفتر.', 'info');
    });

    S.els.searchInput.addEventListener('input', function (e) {
      S.view.query = e.target.value;
      S.els.searchClear.hidden = !e.target.value;
      S.renderTable({});
    });
    S.els.searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && e.target.value) {
        e.preventDefault();
        e.stopPropagation();
        S.clearSearch();
      }
    });
    S.els.searchClear.addEventListener('click', S.clearSearch);

    S.els.btnAddRow.addEventListener('click', function () { S.addRow(); });
    S.els.btnAddRowBottom.addEventListener('click', function () { S.addRow(); });
    S.els.btnAddCol.addEventListener('click', function () { S.openColumnModal({ mode: 'add' }); });
    S.els.btnExport.addEventListener('click', function () { openExportMenu(S.els.btnExport); });
    S.els.btnPrint.addEventListener('click', S.printLedger);
    S.els.btnLedgerMenu.addEventListener('click', function () { openLedgerMenu(S.els.btnLedgerMenu); });
    S.els.btnBackup.addEventListener('click', function () { openBackupMenu(S.els.btnBackup); });
    S.els.btnFooterBackup.addEventListener('click', function () { openBackupMenu(S.els.btnFooterBackup); });
    S.els.btnImport.addEventListener('click', function () {
      if (!S.requirePerm('backup')) return;
      S.els.fileImport.click();
    });
    S.els.fileImport.addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      if (file && S.hasPerm('backup')) S.importFile(file);
      e.target.value = '';
    });

    S.els.tableHead.addEventListener('click', handleHeadClick);
    S.els.tableBody.addEventListener('click', handleTableClick);
    S.els.tableBody.addEventListener('input', handleCellEdit);
    S.els.tableBody.addEventListener('change', handleCellEdit);
    S.els.tableBody.addEventListener('focusout', handleFocusOut);
    S.els.tableBody.addEventListener('keydown', handleCellKeydown);

    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('keydown', onDocKeydown);
    window.addEventListener('scroll', onAnyScroll, true);
    window.addEventListener('resize', function () {
      S.closePopover(false);
      if (S.currentLedger()) S.autoGrowAll(S.els.tableBody);
    });
    window.addEventListener('beforeunload', function () {
      if (S.saveTimer) S.saveState({ silent: true });
    });
  }

  function enterApp() {
    S.initAccountUI();
    S.setSaveStatus('saved');
    S.renderAll({ animate: true, resetScroll: true });
  }

  function init() {
    cacheEls();
    renderToday();

    const stored = S.readStoredState();
    if (stored) {
      S.state = stored;
    } else {
      S.state = S.createDefaultState();
    }

    bindEvents();
    /* The app stays hidden behind the auth gate until a user is set up and signed in. */
    S.authInit({ onEnter: enterApp });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.Sagha = window.Sagha || {});
