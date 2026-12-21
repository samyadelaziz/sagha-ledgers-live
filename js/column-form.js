/* دفاتر الصاغة — add/edit column dialog */
(function (S) {
  'use strict';
  const esc = S.escapeHTML;

  function setFieldError(field, message) {
    if (!field) return;
    const error = field.querySelector('.form-error');
    if (message) {
      field.classList.add('has-error');
      if (error) error.textContent = message;
    } else {
      field.classList.remove('has-error');
      if (error) error.textContent = '';
    }
  }

  S.openColumnModal = function (opts) {
    opts = opts || {};
    if (!S.requirePerm('manageColumns')) return;
    const mode = opts.mode === 'edit' ? 'edit' : 'add';
    const ledger = S.currentLedger();
    const table = S.getTable(opts.tableId);
    if (!table) return;
    const multi = S.isMultiLedger(ledger);
    const scopeLabel = multi ? 'جدول «' + table.name + '»' : 'جدول الدفتر';
    const editing = mode === 'edit' ? table.columns.find(function (c) { return c.id === opts.colId; }) : null;
    if (mode === 'edit' && !editing) return;

    const insertAfter = opts.insertAfter || null;
    const current = editing || { name: '', type: 'text', unit: '', options: [], total: true };
    const isComputed = !!(editing && S.isComputedColumn(editing));
    const isCurrency = current.type === 'currency';
    const typeCards = S.TYPE_ORDER.map(function (type) {
      const meta = S.COLUMN_TYPES[type];
      return '<label class="type-option"><input type="radio" name="col-type" value="' + type + '"' + (current.type === type ? ' checked' : '') + (isComputed ? ' disabled' : '') + '>' +
        '<span class="type-card"><svg class="icon"><use href="#' + meta.icon + '"/></svg><span>' + meta.label + '</span></span></label>';
    }).join('');

    const optionsText = (current.options || []).join('\n');
    const html =
      '<div class="modal-overlay" data-modal-overlay>' +
        '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="column-modal-title">' +
          '<button type="button" class="modal-close" data-modal-close aria-label="إغلاق"><svg class="icon"><use href="#i-x"/></svg></button>' +
          '<div class="modal-head">' +
            '<span class="modal-head-icon"><svg class="icon"><use href="#i-' + (editing ? 'edit' : 'columns') + '"/></svg></span>' +
            '<div><h2 id="column-modal-title">' + (editing ? 'تعديل العمود' : 'إضافة عمود جديد') + (multi ? ' — ' + esc(table.name) : '') + '</h2>' +
            '<p>' + (editing ? 'عدّل الاسم أو النوع أو الإعدادات، وستُحدَّث كل القيود تلقائيًا.' : 'اختر اسم العمود ونوع البيانات، وسيظهر فورًا في ' + esc(scopeLabel) + '.') + '</p></div>' +
          '</div>' +
          '<form id="column-form" novalidate>' +
            (isComputed
              ? '<div class="form-note" data-computed-note><svg class="icon"><use href="#i-lock"/></svg><span>هذا العمود <strong>محسوب تلقائيًا</strong>: ' + esc(S.formulaText(table, editing)) + '. يمكنك تغيير اسمه أو وحدته أو الإجمالي، وتُحدَّث قيمه تلقائيًا مع كل تعديل.</span></div>'
              : '') +
            '<div class="form-field" data-field="name">' +
              '<label class="form-label" for="col-name">اسم العمود <span class="req">*</span></label>' +
              '<input type="text" class="form-input" id="col-name" maxlength="40" placeholder="مثال: وزن القطعة، اسم العميل..." value="' + esc(current.name || '') + '" autocomplete="off">' +
              '<p class="form-error" data-error></p>' +
            '</div>' +
            '<div class="form-field">' +
              '<span class="form-label" id="col-type-label">نوع البيانات</span>' +
              '<div class="type-grid" role="radiogroup" aria-labelledby="col-type-label">' + typeCards + '</div>' +
            '</div>' +
            '<div class="form-field" data-field="unit" id="field-unit" hidden>' +
              '<label class="form-label" for="col-unit">الوحدة <span class="optional">تظهر بجانب الاسم وفي الملخص</span></label>' +
              '<input type="text" class="form-input" id="col-unit" maxlength="12" placeholder="مثال: جم" value="' + esc(current.unit || (isCurrency ? 'ج.م' : '')) + '" autocomplete="off">' +
            '</div>' +
            '<div class="form-field" data-field="options" id="field-options" hidden>' +
              '<label class="form-label" for="col-options">خيارات القائمة <span class="req">*</span></label>' +
              '<textarea class="form-textarea" id="col-options" placeholder="اكتب كل خيار في سطر منفصل، مثل:&#10;عيار 24&#10;عيار 21&#10;عيار 18">' + esc(optionsText) + '</textarea>' +
              '<p class="form-hint">كل سطر يمثل خيارًا يظهر في القائمة المنسدلة.</p>' +
              '<p class="form-error" data-error></p>' +
            '</div>' +
            '<label class="switch-row" id="field-total" for="col-total">' +
              '<span class="switch-copy"><strong>إظهار الإجمالي تلقائيًا</strong><span>يُجمع العمود في بطاقات الملخص أعلى الدفتر.</span></span>' +
              '<span class="switch"><input type="checkbox" id="col-total"' + (current.total !== false ? ' checked' : '') + '><span class="switch-track"></span></span>' +
            '</label>' +
            '<div class="modal-actions">' +
              '<button type="button" class="btn btn-ghost" data-modal-cancel>إلغاء</button>' +
              '<button type="submit" class="btn btn-primary" id="col-submit"><svg class="icon"><use href="#i-' + (editing ? 'check' : 'plus') + '"/></svg><span>' + (editing ? 'حفظ التعديلات' : 'إضافة العمود') + '</span></button>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';

    S.openModal({
      html: html,
      initialFocus: '#col-name',
      onMount: function (modal, close) {
        const form = modal.querySelector('#column-form');
        const nameField = form.querySelector('[data-field="name"]');
        const nameInput = form.querySelector('#col-name');
        const unitField = form.querySelector('#field-unit');
        const unitInput = form.querySelector('#col-unit');
        const optionsField = form.querySelector('#field-options');
        const optionsInput = form.querySelector('#col-options');
        const totalField = form.querySelector('#field-total');
        const totalInput = form.querySelector('#col-total');
        const radios = Array.from(form.querySelectorAll('input[name="col-type"]'));

        const effectiveType = function () {
          const checked = radios.find(function (r) { return r.checked; });
          return checked ? checked.value : 'text';
        };

        const syncTypeFields = function () {
          const type = effectiveType();
          const isNumeric = type === 'number' || type === 'currency';
          unitField.hidden = !isNumeric;
          totalField.hidden = !isNumeric;
          optionsField.hidden = type !== 'select';
          if (type === 'currency') {
            unitInput.placeholder = 'ج.م';
            if (!unitInput.value.trim()) unitInput.value = 'ج.م';
          } else if (type === 'number') {
            unitInput.placeholder = 'مثال: جم، قيراط، قطعة';
            if (unitInput.value.trim() === 'ج.م') unitInput.value = '';
          }
        };

        radios.forEach(function (radio) {
          radio.addEventListener('change', function () {
            syncTypeFields();
            setFieldError(optionsField, null);
          });
        });
        nameInput.addEventListener('input', function () { setFieldError(nameField, null); });
        optionsInput.addEventListener('input', function () { setFieldError(optionsField, null); });
        syncTypeFields();

        form.addEventListener('submit', function (e) {
          e.preventDefault();
          const type = effectiveType();
          const name = S.cleanInline(nameInput.value, 40);
          let firstInvalid = null;
          const showError = function (field, message) {
            setFieldError(field, message);
            if (!firstInvalid) firstInvalid = field;
          };

          if (!name) {
            showError(nameField, 'اكتب اسم العمود أولًا.');
          } else if (table.columns.some(function (c) {
            return (!editing || c.id !== editing.id) && c.name.trim().toLowerCase() === name.toLowerCase();
          })) {
            showError(nameField, multi ? 'يوجد عمود بهذا الاسم بالفعل في جدول «' + table.name + '».' : 'يوجد عمود بهذا الاسم بالفعل في هذا الدفتر.');
          }

          let colOptions = [];
          let unit = '';
          if (type === 'select') {
            const seen = new Set();
            optionsInput.value.split(/\r?\n/).forEach(function (line) {
              const v = S.cleanInline(line, 40);
              if (v && !seen.has(v)) { seen.add(v); colOptions.push(v); }
            });
            colOptions = colOptions.slice(0, 50);
            if (!colOptions.length) showError(optionsField, 'أضف خيارًا واحدًا على الأقل، كل خيار في سطر مستقل.');
          }
          if (type === 'number' || type === 'currency') {
            unit = S.cleanInline(unitInput.value, 12) || (type === 'currency' ? 'ج.م' : '');
          }
          if (firstInvalid) {
            const input = firstInvalid.querySelector('input:not([type="radio"]):not([type="checkbox"]), textarea');
            if (input) input.focus();
            return;
          }

          const wantsTotal = (type === 'number' || type === 'currency') && totalInput.checked;

          if (editing) {
            const oldType = editing.type;
            editing.name = name;
            editing.type = type;
            editing.unit = unit;
            editing.options = colOptions;
            editing.total = wantsTotal;

            if (oldType !== type) {
              table.rows.forEach(function (row) {
                const raw = row.cells[editing.id] == null ? '' : String(row.cells[editing.id]);
                let v = raw;
                if (type === 'number' || type === 'currency') {
                  const n = S.parseNumber(raw);
                  v = raw.trim() !== '' && Number.isFinite(n) ? String(n) : '';
                } else if (type === 'date') {
                  v = S.isIsoDate(raw) ? raw : '';
                } else if (type === 'select') {
                  v = colOptions.includes(raw) ? raw : '';
                } else if (type === 'text') {
                  v = S.cleanInline(raw, 500);
                } else if (type === 'note') {
                  v = raw.trim().slice(0, 2000);
                }
                row.cells[editing.id] = v;
              });
            } else if (type === 'select') {
              table.rows.forEach(function (row) {
                const v = row.cells[editing.id];
                if (v && !colOptions.includes(v)) row.cells[editing.id] = '';
              });
            }
            S.recalcTable(table);
            close();
            S.saveState();
            S.renderSummary(false);
            S.renderTable({});
            S.toast('تم تحديث العمود «' + name + '»' + (multi ? ' في ' + table.name : ''), 'success');
            return;
          }

          const newCol = {
            id: S.uid('col'), name: name, type: type, unit: unit,
            options: colOptions, total: wantsTotal
          };
          let insertIndex = table.columns.length;
          if (insertAfter) {
            const afterIndex = table.columns.findIndex(function (c) { return c.id === insertAfter; });
            if (afterIndex >= 0) insertIndex = afterIndex + 1;
          }
          table.columns.splice(insertIndex, 0, newCol);
          close();
          S.saveState();
          S.renderSummary(false);
          S.renderTable({});
          S.toast('تمت إضافة العمود «' + name + '»' + (multi ? ' إلى ' + table.name : ''), 'success');
          requestAnimationFrame(function () {
            const head = S.tableHeadFor(table.id);
            const th = head && head.querySelector('th[data-col-id="' + newCol.id + '"]');
            if (th) th.scrollIntoView({ block: 'nearest', inline: 'center' });
          });
        });
      }
    });
  };
})(window.Sagha = window.Sagha || {});
