/* دفاتر الصاغة — printable report (used for PDF export via the browser's "Save as PDF") */
(function (S) {
  'use strict';
  const esc = S.escapeHTML;

  function printDate(iso) {
    if (!S.isIsoDate(iso)) return iso || '';
    const parts = iso.split('-');
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  function todayPrint() {
    return printDate(S.daysAgo(0));
  }

  function countLabel(n) {
    if (n === 1) return 'قيد واحد';
    if (n === 2) return 'قيدان';
    if (n >= 3 && n <= 10) return n + ' قيود';
    return n + ' قيدًا';
  }

  function cellText(col, raw) {
    const value = raw == null ? '' : String(raw);
    if (!value.trim()) return '';
    if (S.isNumericType(col.type)) {
      const n = S.parseNumber(value);
      return Number.isFinite(n) ? S.formatNumber(n) : value;
    }
    if (col.type === 'date') return printDate(value);
    return value;
  }

  function renderStats(ledger) {
    const cards = [];
    cards.push({ label: 'إجمالي القيود', value: String(ledger.rows.length), unit: '', net: false });

    ledger.columns.forEach(function (col) {
      if (!(col.total && S.isNumericType(col.type))) return;
      cards.push({
        label: col.name,
        value: S.formatNumber(S.sumColumn(ledger, col.id)),
        unit: col.unit || (col.type === 'currency' ? 'ج.م' : ''),
        net: false
      });
    });

    const net = S.getNet(ledger);
    if (net) {
      cards.push({
        label: net.label,
        value: S.formatNumber(net.value),
        unit: net.unit || '',
        net: true,
        negative: net.value < 0
      });
    }

    return '<div class="print-stats">' + cards.map(function (c) {
      return '<div class="print-stat' + (c.net ? ' is-net' : '') + (c.negative ? ' is-negative' : '') + '">' +
        '<span class="print-stat-label">' + esc(c.label) + '</span>' +
        '<span class="print-stat-value">' + esc(c.value) + '</span>' +
        (c.unit ? '<span class="print-stat-unit">' + esc(c.unit) + '</span>' : '') +
      '</div>';
    }).join('') + '</div>';
  }

  function renderPrintLedger(ledger) {
    const cols = ledger.columns;
    const rows = ledger.rows;

    let html = '<section class="print-ledger" data-ledger-id="' + esc(ledger.id) + '">';
    html += '<div class="print-top">' +
      '<div class="print-brand"><svg class="icon"><use href="#i-logo"/></svg><span>دفاتر الصاغة</span></div>' +
      '<div class="print-date">تاريخ التصدير: ' + esc(todayPrint()) + ' &nbsp;•&nbsp; ' + esc(countLabel(rows.length)) + '</div>' +
    '</div>';
    html += '<h1 class="print-title">' + esc(ledger.name) + '</h1>';
    html += '<p class="print-desc">' + esc(ledger.desc) + '</p>';
    html += renderStats(ledger);

    if (!rows.length) {
      html += '<div class="print-empty">لا توجد قيود مسجّلة في هذا الدفتر.</div>';
    } else {
      html += '<table class="print-table"><thead><tr>';
      html += '<th class="print-idx">#</th>';
      cols.forEach(function (col) {
        const numeric = S.isNumericType(col.type);
        html += '<th' + (numeric ? ' class="num"' : '') + '>' + esc(col.name) +
          (col.unit ? '<span class="print-unit">' + esc(col.unit) + '</span>' : '') + '</th>';
      });
      html += '</tr></thead><tbody>';

      rows.forEach(function (row, index) {
        html += '<tr><td class="print-idx">' + (index + 1) + '</td>';
        cols.forEach(function (col) {
          const text = cellText(col, row.cells[col.id]);
          const classes = [];
          if (S.isNumericType(col.type)) classes.push('num');
          if (col.type === 'note') classes.push('print-note');
          html += '<td' + (classes.length ? ' class="' + classes.join(' ') + '"' : '') + '>' + esc(text) + '</td>';
        });
        html += '</tr>';
      });
      html += '</tbody>';

      const totalCols = cols.filter(function (c) { return c.total && S.isNumericType(c.type); });
      if (totalCols.length) {
        const labelIdx = cols.findIndex(function (c) { return !(c.total && S.isNumericType(c.type)); });
        html += '<tfoot><tr><td class="print-idx"></td>';
        cols.forEach(function (col, idx) {
          if (col.total && S.isNumericType(col.type)) {
            html += '<td class="num">' + esc(S.formatNumber(S.sumColumn(ledger, col.id))) + '</td>';
          } else if (idx === labelIdx) {
            html += '<td>الإجمالي</td>';
          } else {
            html += '<td></td>';
          }
        });
        html += '</tr></tfoot>';
      }
      html += '</table>';
    }

    html += '<div class="print-foot"><span>دفاتر الصاغة — ' + esc(ledger.name) + '</span>' +
      '<span>تم إنشاء هذا الملف محليًا من التطبيق • ' + esc(todayPrint()) + '</span></div>';
    html += '</section>';
    return html;
  }

  /* Builds the printable document (kept hidden on screen; shown only when printing). */
  S.createPrintDoc = function (ledgerIds) {
    const existing = document.getElementById('print-doc');
    if (existing) existing.remove();
    const root = document.createElement('div');
    root.id = 'print-doc';
    root.className = 'print-doc';
    root.setAttribute('dir', 'rtl');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = ledgerIds.map(function (id) {
      const ledger = S.state.ledgers[id];
      return ledger ? renderPrintLedger(ledger) : '';
    }).join('');
    document.body.appendChild(root);
    return root;
  };

  S.runPrint = function (ledgerIds, title, message) {
    if (!S.requirePerm('export')) return;
    S.closePopover(false);
    S.closeModal();
    const previousTitle = document.title;
    S.createPrintDoc(ledgerIds);
    document.body.classList.add('print-doc-mode');
    document.title = title;

    let cleaned = false;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      window.removeEventListener('afterprint', cleanup);
      document.body.classList.remove('print-doc-mode');
      const node = document.getElementById('print-doc');
      if (node) node.remove();
      document.title = previousTitle;
    }

    window.addEventListener('afterprint', cleanup);
    S.toast(message || 'اختر «حفظ بتنسيق PDF» من نافذة الطباعة لحفظ الملف كـ PDF.', 'info', { duration: 7000 });

    setTimeout(function () {
      try {
        window.print();
      } catch (err) {
        console.error('تعذّر فتح نافذة الطباعة', err);
        cleanup();
        S.toast('تعذّر فتح نافذة الطباعة في هذا المتصفح.', 'error');
        return;
      }
      /* Safety net for browsers that never fire afterprint (two minutes). */
      setTimeout(cleanup, 120000);
    }, 90);
  };

  S.printLedger = function () {
    if (!S.requirePerm('export')) return;
    const ledger = S.currentLedger();
    if (!ledger) return;
    S.runPrint(
      [ledger.id],
      S.sanitizeFilename(ledger.name) + ' - ' + S.daysAgo(0),
      'اختر «حفظ بتنسيق PDF» (Save as PDF) من نافذة الطباعة لتنزيل الدفتر كملف PDF.'
    );
  };

  S.printAllLedgers = function () {
    if (!S.requirePerm('export')) return;
    const ids = S.LEDGER_DEFS.map(function (d) { return d.id; });
    S.runPrint(
      ids,
      'دفاتر الصاغة - كل الدفاتر - ' + S.daysAgo(0),
      'اختر «حفظ بتنسيق PDF» (Save as PDF) من نافذة الطباعة لتنزيل كل الدفاتر في ملف PDF واحد.'
    );
  };
})(window.Sagha = window.Sagha || {});
