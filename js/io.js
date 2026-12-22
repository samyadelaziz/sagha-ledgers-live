/* دفاتر الصاغة — CSV export, JSON backups, import and printing */
(function (S) {
  'use strict';

  function downloadFile(filename, content, mime) {
    const blob = (content instanceof Blob) ? content : new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  S.downloadFile = downloadFile;

  function csvCell(value) {
    const s = String(value == null ? '' : value);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  S.exportCSV = function () {
    if (!S.requirePerm('export')) return;
    const ledger = S.currentLedger();
    if (!ledger) return;
    const multi = S.isMultiLedger(ledger);
    const lines = [];
    let shown = 0;
    S.tablesOf(ledger).forEach(function (table, index) {
      if (multi) {
        if (index > 0) lines.push('');
        lines.push(csvCell(table.name));
      }
      const rows = S.getVisibleRows(table);
      shown += rows.length;
      const columns = table.columns;
      lines.push(columns.map(function (c) { return csvCell(c.name); }).join(','));
      rows.forEach(function (row) {
        lines.push(columns.map(function (c) { return csvCell(row.cells[c.id] == null ? '' : row.cells[c.id]); }).join(','));
      });
    });
    const csv = '\uFEFF' + lines.join('\r\n');
    const suffix = S.view.query.trim() ? '-نتائج-البحث' : (S.view.sortKey ? '-مرتب' : '');
    const filename = S.sanitizeFilename(ledger.name) + suffix + '-' + S.daysAgo(0) + '.csv';
    downloadFile(filename, csv, 'text/csv;charset=utf-8');
    S.toast('تم تجهيز ملف CSV (' + shown + ' صف)', 'success');
  };

  S.exportBackup = function () {
    if (!S.requirePerm('backup')) return;
    const payload = {
      app: S.APP_TAG,
      version: S.APP_VERSION,
      exportedAt: new Date().toISOString(),
      data: S.state
    };
    const filename = 'نسخة-احتياطية-دفاتر-الصاغة-' + S.daysAgo(0) + '.json';
    downloadFile(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    S.toast('تم تنزيل النسخة الاحتياطية لكل الدفاتر', 'success');
  };

  S.importFile = function (file) {
    if (!file) return;
    if (!S.requirePerm('backup')) return;
    if (file.size > 20 * 1024 * 1024) {
      S.toast('حجم الملف كبير جدًا (الحد الأقصى 20 ميجابايت).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      let parsed;
      try {
        parsed = JSON.parse(String(reader.result));
      } catch (err) {
        S.toast('تعذّر قراءة الملف: تأكد أنه ملف JSON صالح.', 'error');
        return;
      }
      S.handleImportPayload(parsed, file.name);
    };
    reader.onerror = function () { S.toast('تعذّر فتح الملف المحدد.', 'error'); };
    reader.readAsText(file, 'utf-8');
  };

  S.handleImportPayload = function (parsed, fileName) {
    if (!S.requirePerm('backup')) return;
    let raw = parsed;
    if (parsed && typeof parsed === 'object' && parsed.app === S.APP_TAG && parsed.data && typeof parsed.data === 'object') {
      raw = parsed.data;
    }
    const normalized = S.normalizeState(raw);
    if (!normalized) {
      S.toast('الملف لا يحتوي على نسخة احتياطية صالحة من دفاتر الصاغة.', 'error');
      return;
    }
    let totalRows = 0;
    Object.values(normalized.ledgers).forEach(function (ledger) { totalRows += S.ledgerRowCount(ledger); });

    S.openConfirm({
      title: 'استيراد نسخة احتياطية',
      message: 'سيتم استبدال جميع الدفاتر الحالية بمحتوى الملف <strong>«' + S.escapeHTML(fileName || 'نسخة احتياطية') + '»</strong> (' + totalRows + ' قيد في ' + S.LEDGER_DEFS.length + ' صفحات).',
      note: 'لا يمكن التراجع عن الاستيراد، لذا يُفضّل تنزيل نسخة احتياطية من بياناتك الحالية أولًا.',
      confirmText: 'استبدال البيانات',
      icon: 'i-upload',
      confirmIcon: 'i-upload',
      onConfirm: function () {
        S.state = normalized;
        S.state.meta.lastSaved = null;
        S.resetView();
        S.flashRowId = null;
        S.closePopover(false);
        S.saveState();
        const stillIn = S.authRecheck('تم استيراد النسخة الاحتياطية. سجّل الدخول بحساب موجود في النسخة المستوردة للمتابعة.');
        if (stillIn) S.toast('تم استيراد النسخة الاحتياطية بنجاح', 'success');
      }
    });
  };

})(window.Sagha = window.Sagha || {});
