/* دفاتر الصاغة — table rendering (headers, editable cells, empty states) */
(function (S) {
  'use strict';
  const esc = S.escapeHTML;

  S.autoGrow = function (textarea) {
    if (!textarea || textarea.tagName !== 'TEXTAREA' || !textarea.isConnected) return;
    textarea.style.height = 'auto';
    const full = textarea.scrollHeight;
    const capped = Math.min(full, 132);
    textarea.style.height = Math.max(38, capped) + 'px';
    textarea.style.overflowY = full > 132 ? 'auto' : 'hidden';
  };

  S.autoGrowAll = function (root) {
    S.$$('textarea.cell-note', root || document).forEach(function (el) { S.autoGrow(el); });
  };

  /* ---------- DOM lookups for the active table ---------- */
  S.tableBodyFor = function (tableId) {
    const ledger = S.currentLedger();
    if (ledger && S.isMultiLedger(ledger)) {
      const card = S.els.multiTables && S.els.multiTables.querySelector('[data-sub-table="' + tableId + '"]');
      return card ? card.querySelector('[data-table-body]') : null;
    }
    return S.els.tableBody;
  };

  S.tableHeadFor = function (tableId) {
    const ledger = S.currentLedger();
    if (ledger && S.isMultiLedger(ledger)) {
      const card = S.els.multiTables && S.els.multiTables.querySelector('[data-sub-table="' + tableId + '"]');
      return card ? card.querySelector('[data-table-head]') : null;
    }
    return S.els.tableHead;
  };

  S.tableScrollFor = function (tableId) {
    const ledger = S.currentLedger();
    if (ledger && S.isMultiLedger(ledger)) {
      const card = S.els.multiTables && S.els.multiTables.querySelector('[data-sub-table="' + tableId + '"]');
      return card ? card.querySelector('[data-table-scroll]') : null;
    }
    return S.els.tableScroll;
  };

  function renderStaticCell(col, raw) {
    const text = raw == null ? '' : String(raw);
    if (text.trim() === '') return '<span class="cell-empty" aria-hidden="true">—</span>';
    switch (col.type) {
      case 'number':
      case 'currency':
        return '<span class="cell-static num" dir="ltr">' + esc(text.trim()) + '</span>';
      case 'date':
        return '<span class="cell-static num" dir="ltr">' + esc(text) + '</span>';
      case 'select':
        return '<span class="cell-pill">' + esc(text) + '</span>';
      case 'note':
        return '<span class="cell-static note">' + esc(text) + '</span>';
      default:
        return '<span class="cell-static">' + esc(text) + '</span>';
    }
  }

  function renderComputedCell(col, raw, table) {
    const text = raw == null ? '' : String(raw).trim();
    if (text === '') return '<span class="cell-empty" aria-hidden="true">—</span>';
    const n = S.parseNumber(text);
    const display = Number.isFinite(n) ? S.formatNumber(n) : text;
    const formula = table ? S.formulaText(table, col) : '';
    const title = 'محسوب تلقائيًا' + (formula ? ': ' + formula : '') + ' — لا يمكن تعديله يدويًا';
    return '<span class="cell-static num cell-computed" dir="ltr" title="' + S.escapeAttr(title) + '">' + esc(display) + '</span>';
  }

  S.renderCell = function (row, col, index, readOnly, table) {
    const raw = row.cells[col.id] == null ? '' : String(row.cells[col.id]);
    /* Computed columns are always read-only, for every role. */
    if (S.isComputedColumn(col)) return renderComputedCell(col, raw, table);
    if (readOnly) return renderStaticCell(col, raw);
    const label = S.escapeAttr(col.name + ' — صف ' + (index + 1));

    switch (col.type) {
      case 'number':
      case 'currency': {
        const invalid = raw.trim() !== '' && !Number.isFinite(S.parseNumber(raw));
        return '<input type="text" inputmode="decimal" class="cell-input num' + (invalid ? ' is-invalid' : '') + '" data-cell-input value="' +
          S.escapeAttr(raw) + '" placeholder="0" dir="ltr" autocomplete="off" spellcheck="false" aria-label="' + label + '"' +
          (invalid ? ' title="قيمة غير رقمية"' : '') + '>';
      }
      case 'date':
        return '<input type="date" class="cell-input" data-cell-input value="' + (S.isIsoDate(raw) ? raw : '') + '" aria-label="' + label + '">';
      case 'select': {
        const options = col.options.slice();
        if (raw && !options.includes(raw)) options.push(raw);
        const html = ['<option value="">—</option>'].concat(options.map(function (o) {
          return '<option value="' + S.escapeAttr(o) + '"' + (o === raw ? ' selected' : '') + '>' + esc(o) + '</option>';
        })).join('');
        return '<div class="select-wrap"><select class="cell-select' + (raw ? '' : ' is-empty') + '" data-cell-input aria-label="' + label + '">' +
          html + '</select><svg class="icon"><use href="#i-chevron-down"/></svg></div>';
      }
      case 'note':
        return '<textarea class="cell-input cell-note" data-cell-input rows="1" placeholder="أضف ملاحظة..." aria-label="' + label + '">' + esc(raw) + '</textarea>';
      default:
        return '<input type="text" class="cell-input" data-cell-input value="' + S.escapeAttr(raw) + '" placeholder="—" autocomplete="off" aria-label="' + label + '">';
    }
  };

  function renderEmptyState(colSpan, canEdit, table, showName) {
    const q = S.view.query.trim();
    const tableIdAttr = ' data-table-id="' + esc(table.id) + '"';
    if (q) {
      return '<tr class="empty-row"><td colspan="' + colSpan + '"><div class="empty-state">' +
        '<div class="empty-icon"><svg class="icon"><use href="#i-search"/></svg></div>' +
        '<h3>لا توجد نتائج مطابقة</h3>' +
        '<p>لم نعثر على قيود تطابق «' + esc(q) + '»' + (showName ? ' في «' + esc(table.name) + '»' : '') + '. جرّب كلمة أخرى أو امسح البحث لعرض كل القيود.</p>' +
        '<button type="button" class="btn btn-ghost" data-action="clear-search"><svg class="icon"><use href="#i-x"/></svg><span>مسح البحث</span></button>' +
        '</div></td></tr>';
    }
    if (!canEdit) {
      return '<tr class="empty-row"><td colspan="' + colSpan + '"><div class="empty-state">' +
        '<div class="empty-icon"><svg class="icon"><use href="#i-layers"/></svg></div>' +
        '<h3>' + (showName ? 'لا توجد قيود في «' + esc(table.name) + '»' : 'لا توجد قيود في هذا الدفتر') + '</h3>' +
        '<p>لم تُسجَّل أي قيود هنا بعد. ستظهر القيود تلقائيًا بمجرد إضافتها من مستخدم لديه صلاحية التعديل.</p>' +
        '</div></td></tr>';
    }
    return '<tr class="empty-row"><td colspan="' + colSpan + '"><div class="empty-state">' +
      '<div class="empty-icon"><svg class="icon"><use href="#i-book-plus"/></svg></div>' +
      '<h3>' + (showName ? 'جدول «' + esc(table.name) + '» فارغ حتى الآن' : 'هذا الدفتر فارغ حتى الآن') + '</h3>' +
      '<p>ابدأ بإضافة أول قيد، ثم عدّل الخانات مباشرة. يمكنك أيضًا إضافة أعمدة جديدة تناسب طريقة عملك.</p>' +
      '<button type="button" class="btn btn-primary" data-action="add-row-empty"' + tableIdAttr + '><svg class="icon"><use href="#i-plus"/></svg><span>إضافة أول قيد</span></button>' +
      '</div></td></tr>';
  }

  /* ---------- Header & body builders (shared by single and multi tables) ---------- */
  function buildHead(table, canCols, canEdit) {
    const columns = table.columns;
    const tid = esc(table.id);
    let head = '<tr><th class="col-index" scope="col"><div class="th-inner" title="رقم القيد">#</div></th>';
    columns.forEach(function (col) {
      const sorted = S.view.sortKey === col.id;
      const computed = S.isComputedColumn(col);
      const sortIcon = sorted ? (S.view.sortDir === 'asc' ? 'i-arrow-up' : 'i-arrow-down') : 'i-sort';
      const sortTitle = 'ترتيب حسب ' + col.name + (sorted ? (S.view.sortDir === 'asc' ? ' — تصاعدي' : ' — تنازلي') : '');
      const autoTitle = computed ? 'محسوب تلقائيًا: ' + S.formulaText(table, col) : '';
      const thClasses = [];
      if (sorted) thClasses.push('is-sorted');
      if (computed) thClasses.push('is-computed');
      head += '<th scope="col" data-col-id="' + col.id + '" data-type="' + col.type + '"' +
        (computed ? ' data-computed="true"' : '') +
        (thClasses.length ? ' class="' + thClasses.join(' ') + '"' : '') +
        (autoTitle ? ' title="' + S.escapeAttr(autoTitle) + '"' : '') + '>' +
        '<div class="th-inner">' +
          '<button type="button" class="th-sort" data-action="sort" data-col-id="' + col.id + '" data-table-id="' + tid + '" title="' + S.escapeAttr(sortTitle) + '" aria-label="' + S.escapeAttr(sortTitle) + '">' +
            '<span class="th-name">' + esc(col.name) + '</span>' +
            (col.unit ? '<span class="th-unit">' + esc(col.unit) + '</span>' : '') +
            (computed ? '<span class="th-auto" title="' + S.escapeAttr(autoTitle) + '">تلقائي</span>' : '') +
            '<svg class="icon"><use href="#' + sortIcon + '"/></svg>' +
          '</button>' +
          (canCols
            ? '<button type="button" class="th-menu-btn" data-action="col-menu" data-col-id="' + col.id + '" data-table-id="' + tid + '" aria-label="خيارات العمود ' + S.escapeAttr(col.name) + '" title="خيارات العمود" aria-haspopup="menu">' +
                '<svg class="icon"><use href="#i-more-v"/></svg>' +
              '</button>'
            : '') +
        '</div>' +
      '</th>';
    });
    if (canEdit) {
      head += '<th class="col-actions" scope="col"><div class="th-inner" title="إجراءات القيد"><svg class="icon"><use href="#i-more"/></svg></div></th>';
    }
    head += '</tr>';
    return head;
  }

  function buildBody(table, canEdit, flashId, showName) {
    const columns = table.columns;
    const rows = S.getVisibleRows(table);
    const colSpan = columns.length + 1 + (canEdit ? 1 : 0);
    if (!rows.length) {
      return renderEmptyState(colSpan, canEdit, table, showName);
    }
    const tid = esc(table.id);
    let body = '';
    rows.forEach(function (row, index) {
      body += '<tr data-row-id="' + row.id + '"' + (row.id === flashId ? ' class="is-new"' : '') + '>';
      body += '<td class="col-index"><span class="row-num">' + (index + 1) + '</span></td>';
      columns.forEach(function (col) {
        const computed = S.isComputedColumn(col);
        body += '<td data-col-id="' + col.id + '" data-type="' + col.type + '"' +
          (computed ? ' class="is-computed" data-computed="true"' : '') + '>' +
          S.renderCell(row, col, index, !canEdit, table) + '</td>';
      });
      if (canEdit) {
        body += '<td class="col-actions"><div class="row-actions">' +
          '<button type="button" class="row-btn row-copy" data-action="duplicate-row" data-table-id="' + tid + '" aria-label="نسخ القيد ' + (index + 1) + '" title="نسخ القيد"><svg class="icon"><use href="#i-copy"/></svg></button>' +
          '<button type="button" class="row-btn row-delete" data-action="delete-row" data-table-id="' + tid + '" aria-label="حذف القيد ' + (index + 1) + '" title="حذف القيد"><svg class="icon"><use href="#i-trash"/></svg></button>' +
          '</div></td>';
      }
      body += '</tr>';
    });
    return body;
  }

  function countPhrase(n) {
    if (n === 0) return 'لا قيود';
    if (n === 1) return 'قيد واحد';
    if (n === 2) return 'قيدان';
    if (n >= 3 && n <= 10) return n + ' قيود';
    return n + ' قيدًا';
  }

  /* ---------- Sub-table card for multi-table ledgers (شغل / كسر) ---------- */
  function renderSubTableCard(table, canEdit, canCols, flashId) {
    const tid = esc(table.id);
    const tname = esc(table.name);
    const bodyHtml = buildBody(table, canEdit, flashId, true);

    let html = '<section class="table-card sub-table-card" data-sub-table="' + tid + '" data-table-name="' + S.escapeAttr(table.name) + '" aria-label="جدول ' + S.escapeAttr(table.name) + '">';
    html += '<div class="sub-table-head">' +
      '<div class="sub-table-title">' +
        '<span class="sub-table-icon" aria-hidden="true"><svg class="icon"><use href="#i-' + esc(table.icon || 'layers') + '"/></svg></span>' +
        '<div class="sub-table-copy">' +
          '<h2 class="sub-table-name">' + tname + '</h2>' +
          '<p class="sub-table-meta">' + countPhrase(table.rows.length) + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="sub-table-tools">' +
        (canEdit ? '<button type="button" class="btn btn-primary btn-sm" data-action="add-row-table" data-table-id="' + tid + '"><svg class="icon"><use href="#i-plus"/></svg><span>إضافة قيد</span></button>' : '') +
        (canCols ? '<button type="button" class="btn btn-soft btn-sm" data-action="add-col-table" data-table-id="' + tid + '"><svg class="icon"><use href="#i-columns"/></svg><span>إضافة عمود</span></button>' : '') +
      '</div>' +
    '</div>';

    html += '<div class="table-scroll sub-table-scroll" data-table-scroll>' +
      '<table class="ledger-table' + (canEdit ? '' : ' is-readonly') + '" data-table-grid>' +
        '<thead data-table-head>' + buildHead(table, canCols, canEdit) + '</thead>' +
        '<tbody data-table-body>' + bodyHtml + '</tbody>' +
      '</table>' +
    '</div>';

    html += '<div class="table-foot sub-table-foot">' +
      (canEdit
        ? '<button type="button" class="add-row-inline" data-action="add-row-table" data-table-id="' + tid + '">' +
            '<span class="add-row-plus"><svg class="icon"><use href="#i-plus"/></svg></span>' +
            '<span>إضافة قيد في ' + tname + '</span>' +
          '</button>' +
          '<span class="foot-hint">اضغط <kbd>Enter</kbd> للانتقال للصف التالي</span>'
        : '<span class="foot-hint">وضع العرض فقط — التعديل يتطلب صلاحية «تعديل القيود»</span>') +
    '</div>';

    html += '</section>';
    return html;
  }

  S.renderTable = function (options) {
    options = options || {};
    const ledger = S.currentLedger();
    if (!ledger) return;
    const canEdit = S.hasPerm('editRows');
    const canCols = S.hasPerm('manageColumns');
    const flashId = S.flashRowId;
    S.flashRowId = null;
    const multi = S.isMultiLedger(ledger);

    if (S.els.ledgerCard) S.els.ledgerCard.classList.toggle('is-toolbar-only', multi);
    if (S.els.tableScroll) S.els.tableScroll.hidden = multi;
    if (S.els.singleFoot) S.els.singleFoot.hidden = multi;
    if (S.els.multiTables) S.els.multiTables.hidden = !multi;

    if (multi) {
      /* Remember each sub-table's scroll position across re-renders */
      const prev = {};
      if (S.els.multiTables) {
        S.$$('[data-sub-table]', S.els.multiTables).forEach(function (card) {
          const sc = card.querySelector('[data-table-scroll]');
          if (sc) prev[card.dataset.subTable] = { top: sc.scrollTop, left: sc.scrollLeft };
        });
      }
      /* Single table DOM is emptied so stale rows can never be picked up */
      S.els.tableHead.innerHTML = '';
      S.els.tableBody.innerHTML = '';
      S.els.table.classList.remove('is-readonly');

      S.els.multiTables.innerHTML = ledger.tables.map(function (table) {
        return renderSubTableCard(table, canEdit, canCols, flashId);
      }).join('');

      const q = S.view.query.trim();
      S.els.searchClear.hidden = !q;
      if (q) {
        let shown = 0;
        let total = 0;
        ledger.tables.forEach(function (table) {
          shown += S.getVisibleRows(table).length;
          total += table.rows.length;
        });
        S.els.filterInfo.hidden = false;
        S.els.filterInfo.textContent = 'عرض ' + shown + ' من ' + total + ' ' + (total === 1 ? 'قيد' : 'قيود');
      } else {
        S.els.filterInfo.hidden = true;
        S.els.filterInfo.textContent = '';
      }

      S.$$('[data-sub-table]', S.els.multiTables).forEach(function (card) {
        const sc = card.querySelector('[data-table-scroll]');
        if (!sc) return;
        if (options.resetScroll) {
          sc.scrollTop = 0;
          sc.scrollLeft = 0;
        } else {
          const saved = prev[card.dataset.subTable];
          if (saved) {
            sc.scrollTop = saved.top;
            sc.scrollLeft = saved.left;
          }
        }
      });
      S.autoGrowAll(S.els.multiTables);
      return;
    }

    /* ---------- Single-table ledger ---------- */
    if (S.els.multiTables) S.els.multiTables.innerHTML = '';
    const table = ledger;
    const scroll = S.els.tableScroll;
    const prevTop = scroll.scrollTop;
    const prevLeft = scroll.scrollLeft;
    S.els.table.classList.toggle('is-readonly', !canEdit);

    S.els.tableHead.innerHTML = buildHead(table, canCols, canEdit);
    S.els.tableBody.innerHTML = buildBody(table, canEdit, flashId, false);

    const rows = S.getVisibleRows(table);
    const q = S.view.query.trim();
    const total = table.rows.length;
    S.els.searchClear.hidden = !q;
    if (q) {
      S.els.filterInfo.hidden = false;
      S.els.filterInfo.textContent = 'عرض ' + rows.length + ' من ' + total + ' ' + (total === 1 ? 'قيد' : 'قيود');
    } else {
      S.els.filterInfo.hidden = true;
      S.els.filterInfo.textContent = '';
    }

    if (options.resetScroll) {
      scroll.scrollTop = 0;
      scroll.scrollLeft = 0;
    } else {
      scroll.scrollTop = prevTop;
      scroll.scrollLeft = prevLeft;
    }

    S.autoGrowAll(S.els.tableBody);
  };
})(window.Sagha = window.Sagha || {});
