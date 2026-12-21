/* دفاتر الصاغة — column ordering, deletion and undo */
(function (S) {
  'use strict';

  S.moveColumn = function (tableId, colId, direction) {
    if (!S.requirePerm('manageColumns')) return;
    const table = S.getTable(tableId);
    if (!table) return;
    const index = table.columns.findIndex(function (c) { return c.id === colId; });
    if (index < 0) return;
    const target = index + direction;
    if (target < 0 || target >= table.columns.length) return;
    const moved = table.columns.splice(index, 1)[0];
    table.columns.splice(target, 0, moved);
    S.saveState();
    S.renderSummary(false);
    S.renderTable({});
  };

  S.undoDeleteColumn = function (ledgerId, tableId, col, index, values) {
    if (!S.requirePerm('manageColumns')) return;
    const table = S.findTable(ledgerId, tableId);
    if (!table || table.columns.some(function (c) { return c.id === col.id; })) return;
    table.columns.splice(Math.min(index, table.columns.length), 0, col);
    table.rows.forEach(function (row) {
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

  S.requestDeleteColumn = function (tableId, colId) {
    if (!S.requirePerm('manageColumns')) return;
    const ledger = S.currentLedger();
    if (!ledger) return;
    const ledgerId = ledger.id;
    const table = S.getTable(tableId);
    if (!table) return;
    const resolvedTableId = table.id;
    const multi = S.isMultiLedger(ledger);
    const col = table.columns.find(function (c) { return c.id === colId; });
    if (!col) return;

    if (S.isComputedColumn(col)) {
      S.toast('العمود «' + col.name + '» محسوب تلقائيًا ولا يمكن حذفه.', 'info', { duration: 5500 });
      return;
    }
    if (S.formulaUsesColumn(table, colId)) {
      const computedNames = table.columns.filter(function (c) {
        return S.isComputedColumn(c) && (c.formula.a === colId || c.formula.b === colId);
      }).map(function (c) { return '«' + c.name + '»'; }).join(' و');
      S.toast('لا يمكن حذف العمود «' + col.name + '» لأنه مستخدم في معادلة العمود ' + computedNames + '.', 'info', { duration: 6000 });
      return;
    }

    if (table.columns.length <= 1) {
      S.toast('لا يمكن حذف العمود الوحيد في الجدول. أضف عمودًا آخر أولًا.', 'info');
      return;
    }

    const rowCount = table.rows.length;
    const where = multi
      ? 'جدول <strong>«' + S.escapeHTML(table.name) + '»</strong> ضمن ' + S.escapeHTML(ledger.name)
      : S.escapeHTML(ledger.name);
    S.openConfirm({
      title: 'حذف العمود',
      message: 'سيتم حذف العمود <strong>«' + S.escapeHTML(col.name) + '»</strong> وكل القيم الموجودة فيه من <strong>' +
        rowCount + ' ' + (rowCount === 1 ? 'قيد' : 'قيود') + '</strong> في ' + where + '.',
      note: 'يمكنك التراجع فورًا بعد الحذف من خلال زر «تراجع» في الإشعار.',
      confirmText: 'حذف العمود',
      icon: 'i-columns',
      onConfirm: function () {
        const current = S.findTable(ledgerId, resolvedTableId);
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
          onAction: function () { S.undoDeleteColumn(ledgerId, resolvedTableId, removedCol, idx, values); }
        });
      }
    });
  };
})(window.Sagha = window.Sagha || {});
