/* دفاتر الصاغة — core utilities, shared state and persistence */
(function (S) {
  'use strict';

  S.STORAGE_KEY = 'sagha_ledgers_state_v1';
  S.APP_TAG = 'sagha-ledgers';
  S.APP_VERSION = 1;

  S.TYPE_ORDER = ['text', 'number', 'currency', 'date', 'select', 'note'];
  S.COLUMN_TYPES = {
    text: { label: 'نص', icon: 'i-type', hint: 'اسم، بيان، جهة، هاتف...' },
    number: { label: 'رقم', icon: 'i-hash', hint: 'أوزان وكميات وأعداد' },
    currency: { label: 'مبلغ مالي', icon: 'i-coins', hint: 'مبالغ وأجور وأسعار' },
    date: { label: 'تاريخ', icon: 'i-calendar', hint: 'يوم التسجيل أو التسليم' },
    select: { label: 'قائمة اختيارات', icon: 'i-list', hint: 'خيارات جاهزة للاختيار' },
    note: { label: 'ملاحظات', icon: 'i-note', hint: 'نص طويل متعدد الأسطر' }
  };

  /* ---------- DOM & value helpers ---------- */
  S.$ = (selector, root) => (root || document).querySelector(selector);
  S.$$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  S.uid = function (prefix) {
    const rand = Math.random().toString(36).slice(2, 8) || 'x';
    return prefix + '_' + Date.now().toString(36) + '_' + rand;
  };

  const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  S.escapeHTML = function (value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
  };
  S.escapeAttr = function (value) {
    return S.escapeHTML(String(value == null ? '' : value).replace(/\r?\n/g, ' '));
  };

  S.toEnglishDigits = function (value) {
    return String(value)
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  };

  S.parseNumber = function (value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    if (value == null) return NaN;
    let s = S.toEnglishDigits(String(value)).trim().replace(/[\s_٬]/g, '').replace(/٫/g, '.');
    if (!s) return NaN;
    if (s.includes(',')) {
      if (s.includes('.')) s = s.replace(/,/g, '');
      else if (/^[-+]?\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
      else if (/^[-+]?\d+,\d+$/.test(s)) s = s.replace(',', '.');
      else s = s.replace(/,/g, '');
    }
    if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return NaN;
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  };

  const numberFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
  S.formatNumber = function (n) {
    if (!Number.isFinite(n)) return '0';
    return numberFormatter.format(Math.abs(n) < 1e-9 ? 0 : n);
  };

  S.isNumericType = (type) => type === 'number' || type === 'currency';

  S.isIsoDate = function (value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
    const parts = value.split('-').map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return dt.getFullYear() === parts[0] && dt.getMonth() === parts[1] - 1 && dt.getDate() === parts[2];
  };

  S.cleanInline = function (value, max) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max || 60);
  };

  S.safeId = function (value) {
    return typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value) ? value : null;
  };

  S.deepClone = function (value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  };

  /* ---------- Auto-computed columns (formulas) ----------
     Two kinds of computed columns are supported:
     1) Line formula — `formula: { a: '<colId>', b: '<colId>', div: <number> }`:
        value = (a × b) ÷ div.
     2) Trader-wage formula — `formula: { kind: 'traderWage', item, weight, karat, div }`:
        value = (wage of the row's item for the selected trader from صفحة التجار)
                × (weight × karat) ÷ div  (div = 21 → weight converted to 21k).
     Computed values are read-only in the table and update automatically
     whenever one of their inputs (or the selected trader) changes. */
  S.isLineFormula = function (formula) {
    return !!(formula && typeof formula === 'object' && !formula.kind &&
      S.safeId(formula.a) && S.safeId(formula.b) &&
      Number.isFinite(Number(formula.div)) && Number(formula.div) !== 0);
  };

  S.isWageFormula = function (formula) {
    return !!(formula && typeof formula === 'object' && formula.kind === 'traderWage' &&
      S.safeId(formula.item) && S.safeId(formula.weight) && S.safeId(formula.karat) &&
      Number.isFinite(Number(formula.div)) && Number(formula.div) > 0);
  };

  S.isComputedColumn = function (col) {
    return !!(col && (S.isLineFormula(col.formula) || S.isWageFormula(col.formula)));
  };

  /* Column ids a formula reads from (used to protect inputs / trigger recalcs). */
  S.formulaInputs = function (formula) {
    if (!formula || typeof formula !== 'object') return [];
    if (formula.kind === 'traderWage') return [formula.item, formula.weight, formula.karat];
    return [formula.a, formula.b];
  };

  /* Returns valid formula metadata that references existing columns. */
  S.normalizeFormula = function (formula, columns, selfId) {
    if (!formula || typeof formula !== 'object') return null;
    const has = function (id) { return columns.some(function (c) { return c.id === id; }); };
    if (formula.kind === 'traderWage') {
      const item = S.safeId(formula.item);
      const weight = S.safeId(formula.weight);
      const karat = S.safeId(formula.karat);
      const div = Number(formula.div);
      if (!item || !weight || !karat || !Number.isFinite(div) || div <= 0) return null;
      if (item === weight || item === karat || weight === karat) return null;
      if (selfId && (item === selfId || weight === selfId || karat === selfId)) return null;
      if (!has(item) || !has(weight) || !has(karat)) return null;
      return { kind: 'traderWage', item: item, weight: weight, karat: karat, div: div };
    }
    const a = S.safeId(formula.a);
    const b = S.safeId(formula.b);
    const div = Number(formula.div);
    if (!a || !b || a === b || (selfId && (a === selfId || b === selfId))) return null;
    if (!Number.isFinite(div) || div === 0) return null;
    if (!has(a) || !has(b)) return null;
    return { a: a, b: b, div: div };
  };

  /* Reads a number from a plain numeric cell or from labels such as «عيار 24». */
  S.formulaNumber = function (value) {
    if (value == null) return NaN;
    const direct = S.parseNumber(value);
    if (Number.isFinite(direct)) return direct;
    const match = S.toEnglishDigits(String(value)).match(/[-+]?(?:\d+(?:[.,]\d+)?|\.\d+)/);
    return match ? S.parseNumber(match[0]) : NaN;
  };

  S.roundComputed = function (n, type) {
    if (!Number.isFinite(n)) return NaN;
    return Number(n.toFixed(type === 'currency' ? 2 : 3));
  };

  /* ---------- Traders page lookups (for the trader-wage formula) ---------- */
  S.traderName = function (value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  };

  /* Normalized key used to match «نوع الصنف» / «الصنف» (ignores spacing,
     tatweel and diacritics). */
  S.itemKey = function (value) {
    return String(value == null ? '' : value)
      .replace(/[\u0640\u064B-\u0652]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  };

  /* Lists the distinct traders recorded in صفحة «التجار» in display order.
     Each record: { name, phones: [], items: [], wages: Map(itemKey → wage) }. */
  S.traderRecords = function (ledgers) {
    const src = ledgers || (S.state && S.state.ledgers) || {};
    const traders = src.traders;
    const order = [];
    const map = new Map();
    if (traders && Array.isArray(traders.rows)) {
      traders.rows.forEach(function (row) {
        const cells = (row && row.cells) || {};
        const name = S.traderName(cells.tr_name);
        if (!name) return;
        let rec = map.get(name);
        if (!rec) {
          rec = { name: name, phones: [], items: [], wages: new Map() };
          map.set(name, rec);
          order.push(rec);
        }
        const phone = String(cells.tr_phone == null ? '' : cells.tr_phone).trim();
        if (phone && rec.phones.indexOf(phone) < 0) rec.phones.push(phone);
        const item = S.traderName(cells.tr_item);
        if (!item) return;
        const key = S.itemKey(item);
        if (!key) return;
        if (rec.items.indexOf(item) < 0) rec.items.push(item);
        const wage = S.parseNumber(cells.tr_wage);
        if (Number.isFinite(wage)) rec.wages.set(key, wage);
      });
    }
    return order;
  };

  /* Item → wage map for one trader (null when the trader is not in صفحة التجار). */
  S.wageMapFor = function (traderName, ledgers) {
    const name = S.traderName(traderName);
    if (!name) return null;
    const rec = S.traderRecords(ledgers).find(function (r) { return r.name === name; });
    return rec ? rec.wages : null;
  };

  S.currentTraderWages = function () {
    if (!S.state) return null;
    return S.wageMapFor(S.state.activeTrader);
  };

  S.hasValidActiveTrader = function (ledgers) {
    const name = S.traderName(S.state && S.state.activeTrader);
    if (!name) return false;
    return S.traderRecords(ledgers).some(function (r) { return r.name === name; });
  };

  /* Computed value as a normalized numeric string, or '' when inputs are missing.
     ctx.wages (optional) overrides the selected trader's item→wage map
     (used while normalizing/importing a state before it becomes S.state). */
  S.computeCell = function (table, col, row, ctx) {
    if (!S.isComputedColumn(col) || !table || !row) return '';
    const f = col.formula;
    const findCol = function (id) { return table.columns.find(function (c) { return c.id === id; }); };

    if (S.isWageFormula(f)) {
      const itemCol = findCol(f.item);
      const weightCol = findCol(f.weight);
      const karatCol = findCol(f.karat);
      if (!itemCol || !weightCol || !karatCol) return '';
      const weight = S.formulaNumber(row.cells[weightCol.id]);
      const karat = S.formulaNumber(row.cells[karatCol.id]);
      if (!Number.isFinite(weight) || !Number.isFinite(karat)) return '';
      const itemText = S.traderName(row.cells[itemCol.id]);
      const itemKey = S.itemKey(itemText);
      if (!itemKey) return '';
      const wages = (ctx && ctx.wages !== undefined) ? ctx.wages : S.currentTraderWages();
      if (!wages || typeof wages.get !== 'function') return '';
      const wage = wages.get(itemKey);
      if (!Number.isFinite(wage)) return '';
      const result = S.roundComputed((wage * weight * karat) / Number(f.div), col.type);
      return Number.isFinite(result) ? String(result) : '';
    }

    const colA = findCol(f.a);
    const colB = findCol(f.b);
    if (!colA || !colB) return '';
    const a = S.formulaNumber(row.cells[colA.id]);
    const b = S.formulaNumber(row.cells[colB.id]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return '';
    const result = S.roundComputed((a * b) / Number(f.div), col.type);
    return Number.isFinite(result) ? String(result) : '';
  };

  S.recalcRow = function (table, row, ctx) {
    if (!table || !row) return false;
    let changed = false;
    table.columns.forEach(function (col) {
      if (!S.isComputedColumn(col)) return;
      const next = S.computeCell(table, col, row, ctx);
      if (row.cells[col.id] !== next) {
        row.cells[col.id] = next;
        changed = true;
      }
    });
    return changed;
  };

  S.recalcTable = function (table, ctx) {
    if (!table || !Array.isArray(table.rows)) return false;
    let changed = false;
    table.rows.forEach(function (row) { if (S.recalcRow(table, row, ctx)) changed = true; });
    return changed;
  };

  S.formulaUsesColumn = function (table, colId) {
    return !!(table && Array.isArray(table.columns) && table.columns.some(function (c) {
      return S.isComputedColumn(c) && S.formulaInputs(c.formula).indexOf(colId) >= 0;
    }));
  };

  /* Human-readable formula, e.g. «(العيار × وزن الذهب) ÷ 875» or
     «أجرة الصنف (صفحة التجار) × (وزن الكسر × العيار) ÷ 21». */
  S.formulaText = function (table, col) {
    if (!S.isComputedColumn(col) || !table) return '';
    const nameOf = function (id) {
      const c = table.columns.find(function (x) { return x.id === id; });
      return c ? c.name : id;
    };
    if (S.isWageFormula(col.formula)) {
      return 'أجرة الصنف (صفحة التجار) × (' + nameOf(col.formula.weight) + ' × ' + nameOf(col.formula.karat) + ') ÷ ' + S.formatNumber(Number(col.formula.div));
    }
    return '(' + nameOf(col.formula.a) + ' × ' + nameOf(col.formula.b) + ') ÷ ' + S.formatNumber(Number(col.formula.div));
  };

  S.sanitizeFilename = function (name) {
    return String(name == null ? '' : name).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || 'ملف';
  };

  const pad2 = (n) => String(n).padStart(2, '0');
  S.daysAgo = function (n) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - n);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  };

  S.formatTime = function (ts) {
    try {
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
    } catch (err) {
      return new Date(ts).toLocaleTimeString();
    }
  };

  /* ---------- Shared runtime state ---------- */
  S.state = null;
  S.view = { query: '', sortKey: null, sortDir: 'asc', tableId: null };
  S.els = {};
  S.flashRowId = null;
  S.popoverState = null;
  S.lastFocusBeforeModal = null;
  S.modalOnClose = null;
  S.saveTimer = null;
  S.summaryRaf = null;
  S.storageErrorShown = false;
  S.lastInvalidToastAt = 0;

  S.currentLedger = function () {
    if (!S.state) return null;
    return S.state.ledgers[S.state.activeLedgerId] || S.state.ledgers.daily || Object.values(S.state.ledgers)[0];
  };

  /* ---------- Multi-table ledgers (e.g. دفتر التجار: شغل / كسر) ---------- */
  S.isMultiLedger = function (ledger) {
    return !!(ledger && Array.isArray(ledger.tables) && ledger.tables.length > 0);
  };

  /* Returns the editable "table" objects of a ledger: the ledger itself for
     single-table ledgers, or its `tables` array for multi-table ledgers.
     Every table has { id, name, columns, rows, net }. */
  S.tablesOf = function (ledger) {
    if (!ledger) return [];
    return S.isMultiLedger(ledger) ? ledger.tables : [ledger];
  };

  S.ledgerRowCount = function (ledger) {
    return S.tablesOf(ledger).reduce(function (sum, table) { return sum + table.rows.length; }, 0);
  };

  /* Resolves a table of the CURRENT ledger (by id, or the active/first table). */
  S.getTable = function (tableId) {
    const ledger = S.currentLedger();
    if (!ledger) return null;
    if (!S.isMultiLedger(ledger)) return ledger;
    if (tableId) {
      const byId = ledger.tables.find(function (t) { return t.id === tableId; });
      if (byId) return byId;
    }
    if (S.view.tableId) {
      const active = ledger.tables.find(function (t) { return t.id === S.view.tableId; });
      if (active) return active;
    }
    return ledger.tables[0];
  };

  /* Resolves a table inside any ledger (used by undo actions). */
  S.findTable = function (ledgerId, tableId) {
    const ledger = S.state && S.state.ledgers ? S.state.ledgers[ledgerId] : null;
    if (!ledger) return null;
    if (!S.isMultiLedger(ledger)) return ledger;
    return ledger.tables.find(function (t) { return t.id === tableId; }) || null;
  };

  S.resetView = function () {
    S.view.query = '';
    S.view.sortKey = null;
    S.view.sortDir = 'asc';
    S.view.tableId = null;
  };

  /* ---------- Derived data: filtering, sorting, totals ---------- */
  S.getVisibleRows = function (table) {
    const ledger = S.currentLedger();
    if (!ledger) return [];
    if (typeof table === 'string') table = S.getTable(table);
    if (!table) table = S.getTable();
    if (!table) return [];
    const q = S.view.query.trim().toLowerCase();
    let rows = table.rows.slice();

    if (q) {
      rows = rows.filter((row) =>
        table.columns.some((col) => String(row.cells[col.id] == null ? '' : row.cells[col.id]).toLowerCase().includes(q))
      );
    }

    if (S.view.sortKey) {
      const col = table.columns.find((c) => c.id === S.view.sortKey);
      if (col) {
        const dir = S.view.sortDir === 'desc' ? -1 : 1;
        const valueOf = (row) => {
          const raw = row.cells[col.id] == null ? '' : row.cells[col.id];
          if (String(raw).trim() === '') return null;
          if (S.isNumericType(col.type)) {
            const n = S.parseNumber(raw);
            return Number.isFinite(n) ? n : null;
          }
          return String(raw).trim();
        };
        rows = rows
          .map((row, idx) => ({ row, idx, v: valueOf(row) }))
          .sort((a, b) => {
            if (a.v === null && b.v === null) return a.idx - b.idx;
            if (a.v === null) return 1;
            if (b.v === null) return -1;
            let cmp;
            if (typeof a.v === 'number' && typeof b.v === 'number') cmp = a.v - b.v;
            else if (col.type === 'date') cmp = String(a.v).localeCompare(String(b.v), 'en');
            else cmp = String(a.v).localeCompare(String(b.v), 'ar', { numeric: true, sensitivity: 'base' });
            return cmp !== 0 ? cmp * dir : a.idx - b.idx;
          })
          .map((item) => item.row);
      }
    }
    return rows;
  };

  S.sumColumn = function (ledger, colId) {
    let total = 0;
    ledger.rows.forEach((row) => {
      const n = S.parseNumber(row.cells[colId]);
      if (Number.isFinite(n)) total += n;
    });
    return total;
  };

  S.getNet = function (ledger) {
    if (!ledger || !ledger.net) return null;
    const plusCol = ledger.columns.find((c) => c.id === ledger.net.plus);
    const minusCol = ledger.columns.find((c) => c.id === ledger.net.minus);
    if (!plusCol || !minusCol) return null;
    if (!S.isNumericType(plusCol.type) || !S.isNumericType(minusCol.type)) return null;
    const value = S.sumColumn(ledger, plusCol.id) - S.sumColumn(ledger, minusCol.id);
    return {
      value: Math.abs(value) < 1e-9 ? 0 : value,
      label: ledger.net.label || 'الصافي',
      unit: ledger.net.unit || plusCol.unit || (plusCol.type === 'currency' ? 'ج.م' : '')
    };
  };

  S.getTotalRows = function () {
    if (!S.state) return 0;
    return Object.values(S.state.ledgers).reduce((sum, ledger) => sum + S.ledgerRowCount(ledger), 0);
  };

  S.maybeMarkSampleDone = function () {
    if (S.state.meta.sample && S.getTotalRows() === 0) {
      S.state.meta.sample = false;
      S.state.meta.noticeDismissed = true;
      return true;
    }
    return false;
  };

  /* ---------- Persistence ---------- */
  S.readStoredState = function () {
    try {
      const raw = window.localStorage.getItem(S.STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return S.normalizeState(parsed);
    } catch (err) {
      console.warn('تعذّر قراءة البيانات المحفوظة محليًا', err);
      return null;
    }
  };

  S.setSaveStatus = function (mode) {
    const { saveStatus, saveText } = S.els;
    if (!saveStatus || !saveText) return;
    saveStatus.classList.toggle('is-saving', mode === 'saving');
    saveStatus.classList.toggle('is-error', mode === 'error');
    if (mode === 'saving') saveText.textContent = 'جارٍ الحفظ...';
    else if (mode === 'error') saveText.textContent = 'تعذّر الحفظ على المتصفح';
    else {
      const ts = S.state && S.state.meta ? S.state.meta.lastSaved : null;
      saveText.textContent = ts ? 'محفوظ تلقائيًا • ' + S.formatTime(ts) : 'محفوظ تلقائيًا';
    }
  };

  S.saveState = function (options) {
    const silent = options && options.silent;
    if (S.saveTimer) { clearTimeout(S.saveTimer); S.saveTimer = null; }
    if (!S.state) return false;
    S.state.meta.lastSaved = Date.now();
    try {
      window.localStorage.setItem(S.STORAGE_KEY, JSON.stringify(S.state));
      S.setSaveStatus('saved');
      return true;
    } catch (err) {
      console.error('تعذّر الحفظ المحلي', err);
      S.setSaveStatus('error');
      if (!silent && !S.storageErrorShown) {
        S.storageErrorShown = true;
        S.toast('تعذّر الحفظ التلقائي في هذا المتصفح. نزّل نسخة احتياطية للاحتفاظ ببياناتك.', 'error', { duration: 7000 });
      }
      return false;
    }
  };

  S.scheduleSave = function () {
    S.setSaveStatus('saving');
    if (S.saveTimer) clearTimeout(S.saveTimer);
    S.saveTimer = setTimeout(() => { S.saveState(); }, 350);
  };

  S.scheduleSummary = function () {
    if (S.summaryRaf) return;
    S.summaryRaf = requestAnimationFrame(() => {
      S.summaryRaf = null;
      if (S.state) S.renderSummary(false);
    });
  };
})(window.Sagha = window.Sagha || {});
