/* دفاتر الصاغة — app bootstrap, DOM events and inline editing */
(function (S) {
  'use strict';

  function cacheEls() {
    const $ = S.$;
    S.els.app = $('.app');
    S.els.sidebar = $('#sidebar');
    S.els.btnSidebarClose = $('#btn-sidebar-close');
    S.els.btnSidebarOpen = $('#btn-sidebar-open');
    S.els.sidebarBackdrop = $('#sidebar-backdrop');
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
    S.els.ledgerCard = $('#ledger-card');
    S.els.tableScroll = $('#table-scroll');
    S.els.table = $('#ledger-table');
    S.els.tableHead = $('#table-head');
    S.els.tableBody = $('#table-body');
    S.els.singleFoot = $('#single-foot');
    S.els.multiTables = $('#multi-tables');
    S.els.multiAddActions = $('#multi-add-actions');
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

  /* ---------- Hideable sidebar ----------
     Desktop: docked sidebar that can be collapsed with its X button; the choice
     is remembered on this device. Narrow screens (<= 1080px): the sidebar is an
     off-canvas drawer, hidden by default, that auto-closes after picking a ledger,
     tapping the backdrop, or pressing Escape. */
  const SIDEBAR_PREF_KEY = 'sagha_ledgers_sidebar_v1';
  const SIDEBAR_MOBILE_QUERY = '(max-width: 1080px)';
  let lastSidebarMobile = false;

  function sidebarIsMobile() {
    return !!(window.matchMedia && window.matchMedia(SIDEBAR_MOBILE_QUERY).matches);
  }

  function readSidebarHiddenPref() {
    try { return window.localStorage.getItem(SIDEBAR_PREF_KEY) === 'hidden'; } catch (err) { return false; }
  }

  function writeSidebarHiddenPref(hidden) {
    try { window.localStorage.setItem(SIDEBAR_PREF_KEY, hidden ? 'hidden' : 'shown'); } catch (err) { /* ignore */ }
  }

  function sidebarIsHidden() {
    return S.els.app.classList.contains('is-sidebar-hidden');
  }

  function applySidebarState() {
    const hidden = sidebarIsHidden();
    const mobile = sidebarIsMobile();
    const drawerOpen = mobile && !hidden;
    if (S.els.sidebar) {
      S.els.sidebar.setAttribute('aria-hidden', hidden ? 'true' : 'false');
      if ('inert' in S.els.sidebar) S.els.sidebar.inert = hidden;
    }
    if (S.els.sidebarBackdrop) S.els.sidebarBackdrop.hidden = !drawerOpen;
    if (S.els.btnSidebarOpen) {
      S.els.btnSidebarOpen.setAttribute('aria-expanded', hidden ? 'false' : 'true');
      const label = mobile ? 'فتح القائمة الجانبية' : 'إظهار القائمة الجانبية';
      S.els.btnSidebarOpen.setAttribute('aria-label', label);
      S.els.btnSidebarOpen.title = label;
    }
    document.body.classList.toggle('sidebar-drawer-open', drawerOpen);
  }

  function setSidebarHidden(hidden, options) {
    options = options || {};
    const mobile = sidebarIsMobile();
    S.els.app.classList.toggle('is-sidebar-hidden', hidden);
    if (!mobile) writeSidebarHiddenPref(hidden);
    applySidebarState();

    if (!hidden) {
      const focusTarget = mobile
        ? (S.els.sidebar.querySelector('.nav-item.is-active') || S.els.btnSidebarClose)
        : S.els.btnSidebarClose;
      if (focusTarget) {
        try { focusTarget.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
    } else if (options.restoreFocus && S.els.btnSidebarOpen) {
      try { S.els.btnSidebarOpen.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
    }
  }

  function onSidebarBreakpointChange() {
    const mobile = sidebarIsMobile();
    if (mobile === lastSidebarMobile) return;
    lastSidebarMobile = mobile;
    if (S.popoverState) S.closePopover(false);
    /* Entering the narrow layout always starts with the drawer closed;
       returning to desktop restores the saved desktop preference. */
    const hidden = mobile ? true : readSidebarHiddenPref();
    S.els.app.classList.toggle('is-sidebar-hidden', hidden);
    applySidebarState();
  }

  function initSidebar() {
    lastSidebarMobile = sidebarIsMobile();
    const hidden = lastSidebarMobile ? true : readSidebarHiddenPref();
    S.els.app.classList.toggle('is-sidebar-hidden', hidden);
    applySidebarState();
    if (window.matchMedia) {
      const mq = window.matchMedia(SIDEBAR_MOBILE_QUERY);
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onSidebarBreakpointChange);
      else if (typeof mq.addListener === 'function') mq.addListener(onSidebarBreakpointChange);
    }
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
        items.push({ icon: 'eraser', label: 'تفريغ قيود هذا الدفتر', danger: true, disabled: S.ledgerRowCount(ledger) === 0, onClick: S.clearLedgerRows });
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
  function openColumnMenu(anchor, colId, tableId) {
    if (!S.requirePerm('manageColumns')) return;
    const ledger = S.currentLedger();
    const table = S.getTable(tableId);
    if (!table) return;
    const index = table.columns.findIndex(function (c) { return c.id === colId; });
    if (index < 0) return;
    const multi = S.isMultiLedger(ledger);
    const col = table.columns[index];
    const computed = S.isComputedColumn(col);
    const feedsFormula = !computed && S.formulaUsesColumn(table, colId);
    const items = [
      { header: col.name + (multi ? ' • ' + table.name : '') + (computed ? ' • محسوب تلقائيًا' : '') }
    ];
    if (computed) {
      items.push({ icon: 'lock', label: 'المعادلة: ' + S.formulaText(table, col), disabled: true });
      items.push({ separator: true });
    } else if (feedsFormula) {
      items.push({ icon: 'lock', label: 'مستخدم في معادلة عمود محسوب', disabled: true });
      items.push({ separator: true });
    }
    items.push(
      { icon: 'edit', label: 'تعديل العمود', onClick: function () { S.openColumnModal({ mode: 'edit', colId: colId, tableId: table.id }); } },
      { icon: 'plus', label: 'إضافة عمود بعده', onClick: function () { S.openColumnModal({ mode: 'add', insertAfter: colId, tableId: table.id }); } },
      { icon: 'arrow-right', label: 'تقديم العمود', disabled: index === 0, onClick: function () { S.moveColumn(table.id, colId, -1); } },
      { icon: 'arrow-left', label: 'تأخير العمود', disabled: index === table.columns.length - 1, onClick: function () { S.moveColumn(table.id, colId, 1); } },
      { separator: true },
      {
        icon: 'trash', label: 'حذف العمود', danger: true, disabled: computed || feedsFormula,
        onClick: function () { S.requestDeleteColumn(table.id, colId); }
      }
    );
    S.openPopover(anchor, items);
  }

  /* Toolbar "add column": on multi-table ledgers, pick which table first. */
  function openAddColumn() {
    if (!S.requirePerm('manageColumns')) return;
    const ledger = S.currentLedger();
    if (!ledger) return;
    if (S.isMultiLedger(ledger)) {
      S.togglePopover(S.els.btnAddCol, function () {
        const items = [{ header: 'إضافة عمود إلى' }];
        ledger.tables.forEach(function (table) {
          items.push({
            icon: 'columns', label: 'جدول ' + table.name,
            onClick: function () { S.openColumnModal({ mode: 'add', tableId: table.id }); }
          });
        });
        return items;
      });
      return;
    }
    S.openColumnModal({ mode: 'add' });
  }

  /* ---------- Table scoping helpers (single & multi-table ledgers) ---------- */
  function inTable(el) {
    return !!(el.closest('#table-body') || el.closest('#table-head') || el.closest('#multi-tables'));
  }

  function tableFromEl(el) {
    const ledger = S.currentLedger();
    if (!ledger) return null;
    if (!S.isMultiLedger(ledger)) return ledger;
    const card = el.closest('[data-sub-table]');
    return S.getTable(card ? card.dataset.subTable : null);
  }

  /* ---------- Inline editing ---------- */
  function cellContext(el) {
    const tr = el.closest('tr[data-row-id]');
    const td = el.closest('td[data-col-id]');
    if (!tr || !td) return null;
    const ledger = S.currentLedger();
    const table = tableFromEl(el);
    if (!table) return null;
    const row = table.rows.find(function (r) { return r.id === tr.dataset.rowId; });
    const col = table.columns.find(function (c) { return c.id === td.dataset.colId; });
    if (!row || !col) return null;
    return { row: row, col: col, table: table, ledger: ledger };
  }

  function invalidNumberNotice(el) {
    el.title = 'قيمة غير رقمية — صحّحها أو احذفها لتُحتسب في الإجمالي.';
    const now = Date.now();
    if (now - S.lastInvalidToastAt > 3000) {
      S.lastInvalidToastAt = now;
      S.toast('القيمة المدخلة ليست رقمًا صحيحًا، ولن تُحتسب في الإجمالي. صحّحها أو احذفها.', 'error', { duration: 4800 });
    }
  }

  /* After a formula input changes, recalculate the computed cells of that row
     in place (keeps focus and typing in the input untouched). */
  function syncComputedRow(table, row, tr) {
    if (!table || !row) return;
    S.recalcRow(table, row);
    if (!tr) return;
    table.columns.forEach(function (col) {
      if (!S.isComputedColumn(col)) return;
      const td = tr.querySelector('td[data-col-id="' + col.id + '"]');
      if (td) td.innerHTML = S.renderCell(row, col, 0, false, table);
    });
  }

  function handleCellEdit(e) {
    const el = e.target.closest && e.target.closest('[data-cell-input]');
    if (!el || !inTable(el)) return;
    if (!S.hasPerm('editRows')) return;
    const ctx = cellContext(el);
    if (!ctx) return;
    let value = el.value;
    if (ctx.col.type === 'note') {
      value = value.replace(/\r\n?/g, '\n');
      S.autoGrow(el);
    }
    ctx.row.cells[ctx.col.id] = value;
    if (S.formulaUsesColumn(ctx.table, ctx.col.id)) {
      syncComputedRow(ctx.table, ctx.row, el.closest('tr[data-row-id]'));
    }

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
    if (!el || !inTable(el)) return;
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
        if (S.formulaUsesColumn(ctx.table, ctx.col.id)) {
          syncComputedRow(ctx.table, ctx.row, el.closest('tr[data-row-id]'));
        }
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
        if (S.formulaUsesColumn(ctx.table, ctx.col.id)) {
          syncComputedRow(ctx.table, ctx.row, el.closest('tr[data-row-id]'));
        }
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
    const tbody = el.closest('tbody');
    const rows = S.getVisibleRows(tableFromEl(el));
    const index = rows.findIndex(function (r) { return r.id === tr.dataset.rowId; });
    const next = rows[index + 1];
    if (!next || !tbody) {
      el.blur();
      return;
    }
    const nextTr = tbody.querySelector('tr[data-row-id="' + next.id + '"]');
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

  function handleMainClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const isTableAction = action === 'sort' || action === 'col-menu' || action === 'clear-search' ||
      action === 'add-row-empty' || action === 'add-row-table' || action === 'add-col-table' ||
      action === 'delete-row' || action === 'duplicate-row';
    if (!isTableAction) return;
    if (!inTable(btn) && !btn.closest('#page-actions')) return;
    const tableId = btn.dataset.tableId || null;

    if (action === 'sort') {
      S.toggleSort(btn.dataset.colId, tableId);
    } else if (action === 'col-menu') {
      if (!S.requirePerm('manageColumns')) return;
      openColumnMenu(btn, btn.dataset.colId, tableId);
    } else if (action === 'clear-search') {
      S.clearSearch();
    } else if (action === 'add-row-empty' || action === 'add-row-table') {
      S.addRow({ tableId: tableId });
    } else if (action === 'add-col-table') {
      S.openColumnModal({ mode: 'add', tableId: tableId });
    } else if (action === 'delete-row') {
      if (!S.requirePerm('editRows')) return;
      const tr = btn.closest('tr[data-row-id]');
      if (tr) S.deleteRow(tr.dataset.rowId, tableId);
    } else if (action === 'duplicate-row') {
      if (!S.requirePerm('editRows')) return;
      const tr = btn.closest('tr[data-row-id]');
      if (tr) S.duplicateRow(tr.dataset.rowId, tableId);
    }
  }

  /* ---------- Popover outside click / scroll / keyboard ---------- */
  function onDocPointerDown(e) {
    const t = e.target;
    if (!(t instanceof Node)) return;
    /* On narrow screens, tapping anywhere outside the open drawer (backdrop,
       page content, or a popover attached to it) auto-hides the drawer. */
    if (sidebarIsMobile() && !sidebarIsHidden() &&
        !S.els.sidebar.contains(t) && !S.els.btnSidebarOpen.contains(t)) {
      setSidebarHidden(true);
    }
    if (!S.popoverState) return;
    const el = S.els.popover;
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
      if (sidebarIsMobile() && !sidebarIsHidden()) {
        e.preventDefault();
        setSidebarHidden(true, { restoreFocus: true });
        return;
      }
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
      if (!btn) return;
      const id = btn.dataset.ledger;
      /* دفتر التجار: يجب اختيار اسم التاجر أولًا قبل الدخول. */
      if (id === 'merchants' && S.state.activeLedgerId !== 'merchants' && typeof S.openTraderGate === 'function') {
        if (sidebarIsMobile() && !sidebarIsHidden()) setSidebarHidden(true);
        S.openTraderGate({ mode: 'enter' });
        return;
      }
      S.switchLedger(id);
      /* Auto-hide the mobile drawer once the ledger is chosen. */
      if (sidebarIsMobile() && !sidebarIsHidden()) setSidebarHidden(true);
    });

    S.els.btnSidebarOpen.addEventListener('click', function () { setSidebarHidden(false); });
    S.els.btnSidebarClose.addEventListener('click', function () { setSidebarHidden(true, { restoreFocus: true }); });
    S.els.sidebarBackdrop.addEventListener('click', function () { setSidebarHidden(true, { restoreFocus: true }); });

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
    S.els.btnAddCol.addEventListener('click', openAddColumn);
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

    /* One delegated set of listeners on <main> covers the single table and
       both sub-tables of multi-table ledgers. */
    S.els.main.addEventListener('click', handleMainClick);
    S.els.main.addEventListener('input', handleCellEdit);
    S.els.main.addEventListener('change', handleCellEdit);
    S.els.main.addEventListener('focusout', handleFocusOut);
    S.els.main.addEventListener('keydown', handleCellKeydown);

    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('keydown', onDocKeydown);
    window.addEventListener('scroll', onAnyScroll, true);
    window.addEventListener('resize', function () {
      S.closePopover(false);
      if (S.currentLedger()) {
        S.autoGrowAll(S.els.tableBody);
        S.autoGrowAll(S.els.multiTables);
      }
    });
    window.addEventListener('beforeunload', function () {
      if (S.saveTimer) S.saveState({ silent: true });
    });
  }

  function enterApp() {
    applySidebarState();
    S.initAccountUI();
    S.setSaveStatus('saved');
    S.renderAll({ animate: true, resetScroll: true });
    /* Opening directly on دفتر التجار requires a selected trader first. */
    if (typeof S.maybeGateMerchantsOnLoad === 'function') S.maybeGateMerchantsOnLoad();
  }

  function init() {
    cacheEls();
    renderToday();
    initSidebar();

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
