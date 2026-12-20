/* دفاتر الصاغة — state normalization (loading, merging and restoring backups) */
(function (S) {
  'use strict';

  function normalizeColumns(inputCols, fallbackCols) {
    const cols = [];
    const used = new Set();
    (Array.isArray(inputCols) ? inputCols : []).forEach((c) => {
      if (!c || typeof c !== 'object') return;
      const type = S.TYPE_ORDER.includes(c.type) ? c.type : 'text';
      let id = S.safeId(c.id);
      if (!id || used.has(id)) id = S.uid('col');
      used.add(id);
      const name = S.cleanInline(c.name, 40) || ('عمود ' + (cols.length + 1));

      let unit = '';
      let options = [];
      if (type === 'number' || type === 'currency') {
        unit = S.cleanInline(c.unit, 12) || (type === 'currency' ? 'ج.م' : '');
      }
      if (type === 'select') {
        const seen = new Set();
        (Array.isArray(c.options) ? c.options : []).forEach((o) => {
          const v = S.cleanInline(o, 40);
          if (v && !seen.has(v)) { seen.add(v); options.push(v); }
        });
        options = options.slice(0, 50);
        if (!options.length) options = ['خيار 1'];
      }
      const total = (type === 'number' || type === 'currency') ? c.total !== false : false;
      cols.push({ id, name, type, unit, options, total });
    });

    if (!cols.length) {
      return fallbackCols.map((c) => ({
        id: c.id, name: c.name, type: c.type, unit: c.unit || '',
        options: (c.options || []).slice(), total: !!c.total
      }));
    }
    return cols;
  }

  function normalizeCellValue(col, raw) {
    const v = raw == null ? '' : String(raw).replace(/\r\n?/g, '\n');
    switch (col.type) {
      case 'number':
      case 'currency': {
        if (!v.trim()) return '';
        const n = S.parseNumber(v);
        return Number.isFinite(n) ? String(n) : '';
      }
      case 'date':
        return S.isIsoDate(v) ? v : '';
      case 'select':
        return col.options.includes(v) ? v : '';
      case 'note':
        return v.trim().slice(0, 2000);
      default:
        return S.cleanInline(v, 500);
    }
  }

  function normalizeRows(inputRows, columns) {
    const rows = [];
    const used = new Set();
    (Array.isArray(inputRows) ? inputRows : []).forEach((r) => {
      if (!r || typeof r !== 'object') return;
      let id = S.safeId(r.id);
      if (!id || used.has(id)) id = S.uid('row');
      used.add(id);
      const src = (r.cells && typeof r.cells === 'object') ? r.cells : {};
      const cells = {};
      columns.forEach((col) => {
        const raw = Object.prototype.hasOwnProperty.call(src, col.id) ? src[col.id] : '';
        cells[col.id] = normalizeCellValue(col, raw);
      });
      rows.push({ id, cells });
    });
    return rows;
  }

  S.normalizeState = function (raw) {
    if (!raw || typeof raw !== 'object' || !raw.ledgers || typeof raw.ledgers !== 'object') return null;

    const ledgers = {};
    let validCount = 0;

    S.LEDGER_DEFS.forEach((def) => {
      const input = raw.ledgers[def.id];
      if (input && typeof input === 'object' && Array.isArray(input.columns) && Array.isArray(input.rows)) {
        const columns = normalizeColumns(input.columns, def.columns);
        const rows = normalizeRows(input.rows, columns);
        const net = def.net ? { plus: def.net.plus, minus: def.net.minus, label: def.net.label, unit: def.net.unit } : null;
        ledgers[def.id] = {
          id: def.id, name: def.name, icon: def.icon, tag: def.tag, desc: def.desc,
          accent: def.accent, accentSoft: def.accentSoft, accentInk: def.accentInk,
          columns, rows, net
        };
        validCount += 1;
      } else {
        ledgers[def.id] = S.deepClone(def);
      }
    });

    if (validCount === 0) return null;

    const active = (typeof raw.activeLedgerId === 'string' && ledgers[raw.activeLedgerId])
      ? raw.activeLedgerId : 'daily';
    const rawMeta = (raw.meta && typeof raw.meta === 'object') ? raw.meta : {};
    const now = Date.now();

    return {
      app: S.APP_TAG,
      version: S.APP_VERSION,
      activeLedgerId: active,
      meta: {
        createdAt: Number.isFinite(rawMeta.createdAt) ? rawMeta.createdAt : now,
        updatedAt: Number.isFinite(rawMeta.updatedAt) ? rawMeta.updatedAt : now,
        lastSaved: Number.isFinite(rawMeta.lastSaved) ? rawMeta.lastSaved : null,
        sample: typeof rawMeta.sample === 'boolean' ? rawMeta.sample : false,
        noticeDismissed: typeof rawMeta.noticeDismissed === 'boolean' ? rawMeta.noticeDismissed : false
      },
      ledgers
    };
  };
})(window.Sagha = window.Sagha || {});
