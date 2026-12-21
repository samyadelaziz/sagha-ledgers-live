/* دفاتر الصاغة — row operations, ledger switching, sorting and clearing */
(function (S) {
  'use strict';

  S.switchLedger = function (id) {
    if (!S.state.ledgers[id] || id === S.state.activeLedgerId) return;
    S.state.activeLedgerId = id;
    S.resetView();
    S.flashRowId = null;
    S.closePopover(false);
    S.closeModal();
    S.saveState({ silent: true });
    S.renderAll({ animate: true, resetScroll: true });
  };

  S.clearSearch = function () {
    S.view.query = '';
    S.els.searchInput.value = '';
    S.els.searchClear.hidden = true;
    S.renderTable({});
    S.els.searchInput.focus({ preventScroll: true });
  };

  S.toggleSort = function (colId) {
    const col = S.currentLedger().columns.find(function (c) { return c.id === colId; });
    if (!col) return;
    if (S.view.sortKey !== colId) {
      S.view.sortKey = colId;
      S.view.sortDir = 'asc';
    } else if (S.view.sortDir === 'asc') {
      S.view.sortDir = 'desc';
    } else {
      S.view.sortKey = null;
      S.view.sortDir = 'asc';
    }
    S.renderTable({});
    S.els.tableScroll.scrollTop = 0;
  };

  S.addRow = function (options) {
    options = options || {};
    if (!S.requirePerm('editRows')) return;
    const ledger = S.currentLedger();
    if (!ledger) return;
    const row = { id: S.uid('row'), cells: {} };
    const today = S.daysAgo(0);
    ledger.columns.forEach(function (col) {
      row.cells[col.id] = col.type === 'date' ? today : '';
    });
    ledger.rows.push(row);

    if (S.view.query) {
      S.view.query = '';
      S.els.searchInput.value = '';
    }
    S.flashRowId = row.id;
    S.saveState();
    S.renderNav();
    S.renderSummary(false);
    S.renderTable({});

    if (options.focus !== false) {
      requestAnimationFrame(function () {
        const tr = S.els.tableBody.querySelector('tr[data-row-id="' + row.id + '"]');
        const target = tr && tr.querySelector('[data-cell-input]');
        if (target) {
          target.focus({ preventScroll: true });
          target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        } else if (tr) {
          tr.scrollIntoView({ block: 'nearest' });
        }
      });
    }
  };

  S.duplicateRow = function (rowId) {
    if (!S.requirePerm('editRows')) return;
    const ledger = S.currentLedger();
    const index = ledger.rows.findIndex(function (r) { return r.id === rowId; });
    if (index < 0) return;
    const source = ledger.rows[index];
    const copy = { id: S.uid('row'), cells: Object.assign({}, source.cells) };
    ledger.rows.splice(index + 1, 0, copy);
    S.flashRowId = copy.id;
    S.saveState();
    S.renderSummary(false);
    S.renderTable({});
    requestAnimationFrame(function () {
      const tr = S.els.tableBody.querySelector('tr[data-row-id="' + copy.id + '"]');
      if (tr) tr.scrollIntoView({ block: 'nearest' });
    });
  };

  S.deleteRow = function (rowId) {
    if (!S.requirePerm('editRows')) return;
    const ledger = S.currentLedger();
    const index = ledger.rows.findIndex(function (r) { return r.id === rowId; });
    if (index < 0) return;
    const ledgerId = ledger.id;
    const removed = ledger.rows[index];
    ledger.rows.splice(index, 1);
    S.maybeMarkSampleDone();
    S.saveState();
    S.renderNav();
    S.renderBanner();
    S.renderSummary(false);
    S.renderTable({});
    S.toast('تم حذف القيد', 'info', {
      actionLabel: 'تراجع',
      duration: 6500,
      onAction: function () { S.undoDeleteRow(ledgerId, removed, index); }
    });
  };

  S.undoDeleteRow = function (ledgerId, row, index) {
    if (!S.requirePerm('editRows')) return;
    const ledger = S.state.ledgers[ledgerId];
    if (!ledger || ledger.rows.some(function (r) { return r.id === row.id; })) return;
    ledger.rows.splice(Math.min(index, ledger.rows.length), 0, row);

    if (S.state.activeLedgerId !== ledgerId) {
      S.state.activeLedgerId = ledgerId;
      S.resetView();
    } else if (S.view.query.trim()) {
      S.view.query = '';
      S.els.searchInput.value = '';
    }
    S.flashRowId = row.id;
    S.saveState();
    S.renderAll({ animate: true });
    requestAnimationFrame(function () {
      const tr = S.els.tableBody.querySelector('tr[data-row-id="' + row.id + '"]');
      if (tr) tr.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    S.toast('تم استرجاع القيد', 'success');
  };

  S.undoClearLedger = function (ledgerId, backupRows) {
    if (!S.requirePerm('clear')) return;
    const ledger = S.state.ledgers[ledgerId];
    if (!ledger) return;
    const existing = new Set(ledger.rows.map(function (r) { return r.id; }));
    const restore = backupRows.filter(function (r) { return !existing.has(r.id); });
    if (!restore.length) return;
    ledger.rows = restore.concat(ledger.rows);
    if (S.state.activeLedgerId !== ledgerId) {
      S.state.activeLedgerId = ledgerId;
      S.resetView();
    }
    S.saveState();
    S.renderAll({ animate: true });
    S.toast('تم استرجاع قيود ' + ledger.name, 'success');
  };

  S.clearLedgerRows = function () {
    if (!S.requirePerm('clear')) return;
    const ledger = S.currentLedger();
    const ledgerId = ledger.id;
    if (!ledger.rows.length) {
      S.toast('لا توجد قيود لتفريغها في هذا الدفتر.', 'info');
      return;
    }
    const count = ledger.rows.length;
    S.openConfirm({
      title: 'تفريغ قيود الدفتر',
      message: 'سيتم حذف <strong>جميع القيود (' + count + ')</strong> من <strong>' + S.escapeHTML(ledger.name) + '</strong> مع الإبقاء على الأعمدة وإعداداتها كما هي.',
      note: 'يمكنك التراجع فورًا بعد التفريغ من خلال زر «تراجع» في الإشعار.',
      confirmText: 'تفريغ القيود',
      icon: 'i-eraser',
      onConfirm: function () {
        const current = S.state.ledgers[ledgerId];
        if (!current || !current.rows.length) return;
        const backupRows = current.rows.slice();
        current.rows = [];
        S.maybeMarkSampleDone();
        S.saveState();
        S.renderAll({ animate: false });
        S.toast('تم تفريغ ' + current.name + ' (' + backupRows.length + ' قيد)', 'info', {
          actionLabel: 'تراجع',
          duration: 7000,
          onAction: function () { S.undoClearLedger(ledgerId, backupRows); }
        });
      }
    });
  };

  S.clearAllSampleRows = function () {
    if (!S.requirePerm('clear')) return;
    const total = S.getTotalRows();
    if (!total) {
      S.toast('جميع الدفاتر فارغة بالفعل.', 'info');
      return;
    }
    S.openConfirm({
      title: 'تفريغ جميع القيود',
      message: 'سيتم حذف <strong>' + total + ' قيدًا</strong> من الدفاتر الستة مع الإبقاء على الأعمدة وإعداداتها كما هي.',
      note: 'تبقى الأعمدة جاهزة لإدخال بياناتك الحقيقية، ويمكنك التراجع فورًا من الإشعار.',
      confirmText: 'تفريغ كل القيود',
      icon: 'i-eraser',
      onConfirm: function () {
        const backup = {};
        const backupActive = S.state.activeLedgerId;
        const backupView = { query: S.view.query, sortKey: S.view.sortKey, sortDir: S.view.sortDir };
        const backupMeta = { sample: S.state.meta.sample, noticeDismissed: S.state.meta.noticeDismissed };
        let count = 0;
        Object.values(S.state.ledgers).forEach(function (ledger) {
          if (ledger.rows.length) {
            backup[ledger.id] = ledger.rows.slice();
            count += ledger.rows.length;
            ledger.rows = [];
          }
        });
        S.state.meta.sample = false;
        S.state.meta.noticeDismissed = true;
        S.resetView();
        S.flashRowId = null;
        S.saveState();
        S.renderAll({ animate: false, resetScroll: true });
        S.renderBanner();

        S.toast('تم تفريغ جميع القيود (' + count + ' قيد)', 'info', {
          actionLabel: 'تراجع',
          duration: 7500,
          onAction: function () {
            let restored = 0;
            Object.keys(backup).forEach(function (id) {
              const ledger = S.state.ledgers[id];
              if (!ledger) return;
              const existing = new Set(ledger.rows.map(function (r) { return r.id; }));
              const add = backup[id].filter(function (r) { return !existing.has(r.id); });
              ledger.rows = add.concat(ledger.rows);
              restored += add.length;
            });
            S.state.activeLedgerId = backupActive;
            S.view.query = backupView.query;
            S.view.sortKey = backupView.sortKey;
            S.view.sortDir = backupView.sortDir;
            if (backupMeta.sample && restored > 0) {
              S.state.meta.sample = true;
              S.state.meta.noticeDismissed = backupMeta.noticeDismissed;
            }
            S.saveState();
            S.renderAll({ animate: true, resetScroll: false });
            if (restored) S.toast('تم استرجاع جميع القيود', 'success');
          }
        });
      }
    });
  };

  S.restoreSampleLedger = function () {
    if (!S.requirePerm('clear')) return;
    const ledger = S.currentLedger();
    const ledgerId = ledger.id;
    S.openConfirm({
      title: 'استعادة النموذج التجريبي',
      message: 'سيتم استبدال أعمدة وقيود <strong>' + S.escapeHTML(ledger.name) + '</strong> بالنسخة التجريبية الأصلية.',
      note: 'أي تعديلات أجريتها على هذا الدفتر من تغيير للأعمدة أو إضافة وحذف للقيود سيتم استبدالها.',
      confirmText: 'استعادة النموذج',
      icon: 'i-rotate',
      confirmIcon: 'i-rotate',
      danger: false,
      onConfirm: function () {
        const def = S.LEDGER_DEFS.find(function (d) { return d.id === ledgerId; });
        if (!def) return;
        S.state.ledgers[ledgerId] = S.deepClone(def);
        S.state.activeLedgerId = ledgerId;
        S.state.meta.sample = true;
        S.state.meta.noticeDismissed = false;
        S.resetView();
        S.flashRowId = null;
        S.saveState();
        S.renderAll({ animate: true, resetScroll: true });
        S.toast('تمت استعادة النموذج التجريبي لـ ' + S.state.ledgers[ledgerId].name, 'success');
      }
    });
  };
})(window.Sagha = window.Sagha || {});
