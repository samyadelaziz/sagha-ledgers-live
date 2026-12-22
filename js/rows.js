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

  S.toggleSort = function (colId, tableId) {
    const table = S.getTable(tableId);
    if (!table) return;
    const col = table.columns.find(function (c) { return c.id === colId; });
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
    const scroll = S.tableScrollFor(table.id);
    if (scroll) scroll.scrollTop = 0;
  };

  S.addRow = function (options) {
    options = options || {};
    if (!S.requirePerm('editRows')) return;
    const ledger = S.currentLedger();
    if (!ledger) return;
    const table = S.getTable(options.tableId);
    if (!table) return;
    const row = { id: S.uid('row'), cells: {} };
    const today = S.daysAgo(0);
    table.columns.forEach(function (col) {
      row.cells[col.id] = col.type === 'date' ? today : '';
    });
    table.rows.push(row);
    if (S.isMultiLedger(ledger)) S.view.tableId = table.id;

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
        const body = S.tableBodyFor(table.id);
        const tr = body && body.querySelector('tr[data-row-id="' + row.id + '"]');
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

  S.duplicateRow = function (rowId, tableId) {
    if (!S.requirePerm('editRows')) return;
    const table = S.getTable(tableId);
    if (!table) return;
    const index = table.rows.findIndex(function (r) { return r.id === rowId; });
    if (index < 0) return;
    const source = table.rows[index];
    const copy = { id: S.uid('row'), cells: Object.assign({}, source.cells) };
    S.recalcRow(table, copy);
    table.rows.splice(index + 1, 0, copy);
    S.flashRowId = copy.id;
    S.saveState();
    S.renderSummary(false);
    S.renderTable({});
    requestAnimationFrame(function () {
      const body = S.tableBodyFor(table.id);
      const tr = body && body.querySelector('tr[data-row-id="' + copy.id + '"]');
      if (tr) tr.scrollIntoView({ block: 'nearest' });
    });
  };

  S.deleteRow = function (rowId, tableId) {
    if (!S.requirePerm('editRows')) return;
    const ledger = S.currentLedger();
    if (!ledger) return;
    const table = S.getTable(tableId);
    if (!table) return;
    const index = table.rows.findIndex(function (r) { return r.id === rowId; });
    if (index < 0) return;
    const ledgerId = ledger.id;
    const resolvedTableId = table.id;
    const removed = table.rows[index];
    table.rows.splice(index, 1);
    S.maybeMarkSampleDone();
    S.saveState();
    S.renderNav();
    S.renderBanner();
    S.renderSummary(false);
    S.renderTable({});
    S.toast('تم حذف القيد', 'info', {
      actionLabel: 'تراجع',
      duration: 6500,
      onAction: function () { S.undoDeleteRow(ledgerId, resolvedTableId, removed, index); }
    });
  };

  S.undoDeleteRow = function (ledgerId, tableId, row, index) {
    if (!S.requirePerm('editRows')) return;
    const table = S.findTable(ledgerId, tableId);
    if (!table || table.rows.some(function (r) { return r.id === row.id; })) return;
    table.rows.splice(Math.min(index, table.rows.length), 0, row);
    S.recalcRow(table, row);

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
      const body = S.tableBodyFor(tableId);
      const tr = body && body.querySelector('tr[data-row-id="' + row.id + '"]');
      if (tr) tr.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    S.toast('تم استرجاع القيد', 'success');
  };

  /* backupByTable: { [tableId]: rows[] } */
  S.undoClearLedger = function (ledgerId, backupByTable) {
    if (!S.requirePerm('clear')) return;
    const ledger = S.state.ledgers[ledgerId];
    if (!ledger) return;
    let restored = 0;
    Object.keys(backupByTable).forEach(function (tableId) {
      const table = S.findTable(ledgerId, tableId);
      if (!table) return;
      const existing = new Set(table.rows.map(function (r) { return r.id; }));
      const restore = backupByTable[tableId].filter(function (r) { return !existing.has(r.id); });
      if (!restore.length) return;
      table.rows = restore.concat(table.rows);
      S.recalcTable(table);
      restored += restore.length;
    });
    if (!restored) return;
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
    const multi = S.isMultiLedger(ledger);
    const count = S.ledgerRowCount(ledger);
    if (!count) {
      S.toast('لا توجد قيود لتفريغها في هذا الدفتر.', 'info');
      return;
    }
    const tableNames = multi
      ? ' من جدولي ' + ledger.tables.map(function (t) { return '<strong>«' + S.escapeHTML(t.name) + '»</strong>'; }).join(' و')
      : '';
    S.openConfirm({
      title: 'تفريغ قيود الدفتر',
      message: 'سيتم حذف <strong>جميع القيود (' + count + ')</strong> من <strong>' + S.escapeHTML(ledger.name) + '</strong>' + tableNames + ' مع الإبقاء على الأعمدة وإعداداتها كما هي.',
      note: 'يمكنك التراجع فورًا بعد التفريغ من خلال زر «تراجع» في الإشعار.',
      confirmText: 'تفريغ القيود',
      icon: 'i-eraser',
      onConfirm: function () {
        const current = S.state.ledgers[ledgerId];
        if (!current) return;
        const backup = {};
        let removed = 0;
        S.tablesOf(current).forEach(function (table) {
          if (!table.rows.length) return;
          backup[table.id] = table.rows.slice();
          removed += table.rows.length;
          table.rows = [];
        });
        if (!removed) return;
        S.maybeMarkSampleDone();
        S.saveState();
        S.renderAll({ animate: false });
        S.toast('تم تفريغ ' + current.name + ' (' + removed + ' قيد)', 'info', {
          actionLabel: 'تراجع',
          duration: 7000,
          onAction: function () { S.undoClearLedger(ledgerId, backup); }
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
        const backupView = { query: S.view.query, sortKey: S.view.sortKey, sortDir: S.view.sortDir, tableId: S.view.tableId };
        const backupMeta = { sample: S.state.meta.sample, noticeDismissed: S.state.meta.noticeDismissed };
        let count = 0;
        Object.values(S.state.ledgers).forEach(function (ledger) {
          const perTable = {};
          let ledgerCount = 0;
          S.tablesOf(ledger).forEach(function (table) {
            if (table.rows.length) {
              perTable[table.id] = table.rows.slice();
              ledgerCount += table.rows.length;
              table.rows = [];
            }
          });
          if (ledgerCount) {
            backup[ledger.id] = perTable;
            count += ledgerCount;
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
              Object.keys(backup[id]).forEach(function (tableId) {
                const table = S.findTable(id, tableId);
                if (!table) return;
                const existing = new Set(table.rows.map(function (r) { return r.id; }));
                const add = backup[id][tableId].filter(function (r) { return !existing.has(r.id); });
                if (!add.length) return;
                table.rows = add.concat(table.rows);
                restored += add.length;
              });
            });
            S.state.activeLedgerId = backupActive;
            S.view.query = backupView.query;
            S.view.sortKey = backupView.sortKey;
            S.view.sortDir = backupView.sortDir;
            S.view.tableId = backupView.tableId;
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
    const multi = S.isMultiLedger(ledger);
    S.openConfirm({
      title: 'استعادة النموذج التجريبي',
      message: 'سيتم استبدال أعمدة وقيود <strong>' + S.escapeHTML(ledger.name) + '</strong>' + (multi ? ' (جدولي كسر وشغل)' : '') + ' بالنسخة التجريبية الأصلية.',
      note: 'أي تعديلات أجريتها على هذا الدفتر من تغيير للأعمدة أو إضافة وحذف للقيود سيتم استبدالها.',
      confirmText: 'استعادة النموذج',
      icon: 'i-rotate',
      confirmIcon: 'i-rotate',
      danger: false,
      onConfirm: function () {
        const def = S.LEDGER_DEFS.find(function (d) { return d.id === ledgerId; });
        if (!def) return;
        const fresh = S.deepClone(def);
        S.tablesOf(fresh).forEach(function (table) { S.recalcTable(table); });
        S.state.ledgers[ledgerId] = fresh;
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
