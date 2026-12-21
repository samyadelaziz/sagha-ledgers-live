/* دفاتر الصاغة — column ordering, deletion and undo */
(function (S) {
  'use strict';

  S.moveColumn = function (colId, direction) {
    if (!S.requirePerm('manageColumns')) return;
    const ledger = S.currentLedger();
    const index = ledger.columns.findIndex(function (c) { return c.id === colId; });
    if (index < 0) return;
    const target = index + direction;
    if (target < 0 || target >= ledger.columns.length) return;
    const moved = ledger.columns.splice(index, 1)[0];
    ledger.columns.splice(target, 0, moved);
    S.saveState();
    S.renderSummary(false);
    S.renderTable({});
  };

  S.undoDeleteColumn = function (ledgerId, col, index, values) {
    if (!S.requirePerm('manageColumns')) return;
    const ledger = S.state.ledgers[ledgerId];
    if (!ledger || ledger.columns.some(function (c) { return c.id === col.id; })) return;
    ledger.columns.splice(Math.min(index, ledger.columns.length), 0, col);
    ledger.rows.forEach(function (row) {
      if (values.has(row.id)) row.cells[col.id] = values.get(row.id);
    });
    if (S.state.activeLedgerId !== ledgerId) {
      S.state.activeLedgerId = ledgerId;
      S.resetView();
    }
    S.saveState();
    S.renderAll({ animate: true });
    S.toast('تم استرجاع العمود «' + col.name + '»', 'success');
  };

  S.requestDeleteColumn = function (colId) {
    if (!S.requirePerm('manageColumns')) return;
    const ledger = S.currentLedger();
    const ledgerId = ledger.id;
    const col = ledger.columns.find(function (c) { return c.id === colId; });
    if (!col) return;

    if (ledger.columns.length <= 1) {
      S.toast('لا يمكن حذف العمود الوحيد في الجدول. أضف عمودًا آخر أولًا.', 'info');
      return;
    }

    const rowCount = ledger.rows.length;
    S.openConfirm({
      title: 'حذف العمود',
      message: 'سيتم حذف العمود <strong>«' + S.escapeHTML(col.name) + '»</strong> وكل القيم الموجودة فيه من <strong>' +
        rowCount + ' ' + (rowCount === 1 ? 'قيد' : 'قيود') + '</strong> في ' + S.escapeHTML(ledger.name) + '.',
      note: 'يمكنك التراجع فورًا بعد الحذف من خلال زر «تراجع» في الإشعار.',
      confirmText: 'حذف العمود',
      icon: 'i-columns',
      onConfirm: function () {
        const current = S.state.ledgers[ledgerId];
        if (!current) return;
        const idx = current.columns.findIndex(function (c) { return c.id === colId; });
        if (idx < 0) return;
        if (current.columns.length <= 1) {
          S.toast('لا يمكن حذف العمود الوحيد في الجدول.', 'info');
          return;
        }
        const removedCol = current.columns.splice(idx, 1)[0];
        const values = new Map();
        current.rows.forEach(function (row) {
          values.set(row.id, row.cells[colId] == null ? '' : row.cells[colId]);
          delete row.cells[colId];
        });
        if (S.view.sortKey === colId) {
          S.view.sortKey = null;
          S.view.sortDir = 'asc';
        }
        S.saveState();
        S.renderSummary(false);
        S.renderTable({});
        S.toast('تم حذف العمود «' + removedCol.name + '»', 'info', {
          actionLabel: 'تراجع',
          duration: 7000,
          onAction: function () { S.undoDeleteColumn(ledgerId, removedCol, idx, values); }
        });
      }
    });
  };
})(window.Sagha = window.Sagha || {});
