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

  S.renderCell = function (row, col, index, readOnly) {
    const raw = row.cells[col.id] == null ? '' : String(row.cells[col.id]);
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

  function renderEmptyState(colSpan, canEdit) {
    const q = S.view.query.trim();
    if (q) {
      return '<tr class="empty-row"><td colspan="' + colSpan + '"><div class="empty-state">' +
        '<div class="empty-icon"><svg class="icon"><use href="#i-search"/></svg></div>' +
        '<h3>لا توجد نتائج مطابقة</h3>' +
        '<p>لم نعثر على قيود تطابق «' + esc(q) + '». جرّب كلمة أخرى أو امسح البحث لعرض كل القيود.</p>' +
        '<button type="button" class="btn btn-ghost" data-action="clear-search"><svg class="icon"><use href="#i-x"/></svg><span>مسح البحث</span></button>' +
        '</div></td></tr>';
    }
    if (!canEdit) {
      return '<tr class="empty-row"><td colspan="' + colSpan + '"><div class="empty-state">' +
        '<div class="empty-icon"><svg class="icon"><use href="#i-layers"/></svg></div>' +
        '<h3>لا توجد قيود في هذا الدفتر</h3>' +
        '<p>لم تُسجَّل أي قيود هنا بعد. ستظهر القيود تلقائيًا بمجرد إضافتها من مستخدم لديه صلاحية التعديل.</p>' +
        '</div></td></tr>';
    }
    return '<tr class="empty-row"><td colspan="' + colSpan + '"><div class="empty-state">' +
      '<div class="empty-icon"><svg class="icon"><use href="#i-book-plus"/></svg></div>' +
      '<h3>هذا الدفتر فارغ حتى الآن</h3>' +
      '<p>ابدأ بإضافة أول قيد، ثم عدّل الخانات مباشرة. يمكنك أيضًا إضافة أعمدة جديدة تناسب طريقة عملك.</p>' +
      '<button type="button" class="btn btn-primary" data-action="add-row-empty"><svg class="icon"><use href="#i-plus"/></svg><span>إضافة أول قيد</span></button>' +
      '</div></td></tr>';
  }

  S.renderTable = function (options) {
    options = options || {};
    const ledger = S.currentLedger();
    if (!ledger) return;
    const columns = ledger.columns;
    const canEdit = S.hasPerm('editRows');
    const canCols = S.hasPerm('manageColumns');
    const scroll = S.els.tableScroll;
    const prevTop = scroll.scrollTop;
    const prevLeft = scroll.scrollLeft;
    const flashId = S.flashRowId;
    S.flashRowId = null;
    S.els.table.classList.toggle('is-readonly', !canEdit);

    /* Header */
    let head = '<tr><th class="col-index" scope="col"><div class="th-inner" title="رقم القيد">#</div></th>';
    columns.forEach(function (col) {
      const sorted = S.view.sortKey === col.id;
      const sortIcon = sorted ? (S.view.sortDir === 'asc' ? 'i-arrow-up' : 'i-arrow-down') : 'i-sort';
      const sortTitle = 'ترتيب حسب ' + col.name + (sorted ? (S.view.sortDir === 'asc' ? ' — تصاعدي' : ' — تنازلي') : '');
      head += '<th scope="col" data-col-id="' + col.id + '" data-type="' + col.type + '"' + (sorted ? ' class="is-sorted"' : '') + '>' +
        '<div class="th-inner">' +
          '<button type="button" class="th-sort" data-action="sort" data-col-id="' + col.id + '" title="' + S.escapeAttr(sortTitle) + '" aria-label="' + S.escapeAttr(sortTitle) + '">' +
            '<span class="th-name">' + esc(col.name) + '</span>' +
            (col.unit ? '<span class="th-unit">' + esc(col.unit) + '</span>' : '') +
            '<svg class="icon"><use href="#' + sortIcon + '"/></svg>' +
          '</button>' +
          (canCols
            ? '<button type="button" class="th-menu-btn" data-action="col-menu" data-col-id="' + col.id + '" aria-label="خيارات العمود ' + S.escapeAttr(col.name) + '" title="خيارات العمود" aria-haspopup="menu">' +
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
    S.els.tableHead.innerHTML = head;

    /* Rows + filter info */
    const rows = S.getVisibleRows();
    const q = S.view.query.trim();
    const total = ledger.rows.length;
    S.els.searchClear.hidden = !q;
    if (q) {
      S.els.filterInfo.hidden = false;
      S.els.filterInfo.textContent = 'عرض ' + rows.length + ' من ' + total + ' ' + (total === 1 ? 'قيد' : 'قيود');
    } else {
      S.els.filterInfo.hidden = true;
      S.els.filterInfo.textContent = '';
    }

    const colSpan = columns.length + 1 + (canEdit ? 1 : 0);
    if (!rows.length) {
      S.els.tableBody.innerHTML = renderEmptyState(colSpan, canEdit);
    } else {
      let body = '';
      rows.forEach(function (row, index) {
        body += '<tr data-row-id="' + row.id + '"' + (row.id === flashId ? ' class="is-new"' : '') + '>';
        body += '<td class="col-index"><span class="row-num">' + (index + 1) + '</span></td>';
        columns.forEach(function (col) {
          body += '<td data-col-id="' + col.id + '" data-type="' + col.type + '">' + S.renderCell(row, col, index, !canEdit) + '</td>';
        });
        if (canEdit) {
          body += '<td class="col-actions"><div class="row-actions">' +
            '<button type="button" class="row-btn row-copy" data-action="duplicate-row" aria-label="نسخ القيد ' + (index + 1) + '" title="نسخ القيد"><svg class="icon"><use href="#i-copy"/></svg></button>' +
            '<button type="button" class="row-btn row-delete" data-action="delete-row" aria-label="حذف القيد ' + (index + 1) + '" title="حذف القيد"><svg class="icon"><use href="#i-trash"/></svg></button>' +
            '</div></td>';
        }
        body += '</tr>';
      });
      S.els.tableBody.innerHTML = body;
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
