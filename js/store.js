/* دفاتر الصاغة — state normalization (loading, merging and restoring backups) */
(function (S) {
  'use strict';

  function cloneFormula(formula) {
    if (!formula || typeof formula !== 'object') return null;
    if (formula.kind === 'traderWage') {
      return { kind: 'traderWage', item: formula.item, weight: formula.weight, karat: formula.karat, div: formula.div };
    }
    return { a: formula.a, b: formula.b, div: formula.div };
  }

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
      const col = { id, name, type, unit, options, total };
      const formula = cloneFormula(c.formula);
      if (formula) col.formula = formula;
      cols.push(col);
    });

    let list = cols;
    if (!list.length) {
      list = fallbackCols.map((c) => {
        const col = {
          id: c.id, name: c.name, type: c.type, unit: c.unit || '',
          options: (c.options || []).slice(), total: !!c.total
        };
        const formula = cloneFormula(c.formula);
        if (formula) col.formula = formula;
        return col;
      });
    }

    /* Auto-computed (formula) columns: keep a formula only when its column is
       numeric, both referenced columns exist, it does not point to itself, and
       its inputs are not themselves computed (single-step formulas only). */
    list.forEach((col) => {
      if (!col.formula) { delete col.formula; return; }
      const norm = S.isNumericType(col.type) ? S.normalizeFormula(col.formula, list, col.id) : null;
      if (norm) col.formula = norm; else delete col.formula;
    });
    let dropped = true;
    while (dropped) {
      dropped = false;
      list.forEach((col) => {
        if (!col.formula) return;
        const inputIsComputed = list.some((other) =>
          other !== col && other.formula && col.formula && S.formulaInputs(col.formula).indexOf(other.id) >= 0);
        if (inputIsComputed) { delete col.formula; dropped = true; }
      });
    }
    return list;
  }

  function squashName(value) {
    return String(value == null ? '' : value).replace(/[\s\u0640\u064B-\u0652]/g, '').toLowerCase();
  }

  /* The first table of دفتر التجار (id work, displayed as «كسر») has a
     built-in computed «القيمة» column: (العيار × الوزن) ÷ 875. Old backups created before this
     feature have no formula on the column, so it is attached here by column id,
     or — if the columns were rebuilt/reordered by name — by the Arabic names. */
  function ensureWorkFormula(columns, defTable) {
    const preset = defTable && defTable.computedPreset;
    if (!preset || columns.some((c) => c.formula)) return columns;
    const pick = (id, names, excluded) => {
      const free = (c) => excluded.indexOf(c) < 0;
      let col = columns.find((c) => free(c) && c.id === id);
      if (col) return col;
      const wanted = names.map(squashName);
      col = columns.find((c) => free(c) && wanted.indexOf(squashName(c.name)) >= 0);
      if (col) return col;
      return columns.find((c) => free(c) && wanted.some((n) => squashName(c.name).indexOf(n) >= 0)) || null;
    };
    const result = pick(preset.col, ['القيمة'], []);
    if (!result || !S.isNumericType(result.type)) return columns;
    const a = pick(preset.a, ['العيار'], [result]);
    if (!a) return columns;
    const b = pick(preset.b, ['وزن الذهب', 'الوزن'], [result, a]);
    if (!b || !S.isNumericType(b.type) || b.id === a.id) return columns;
    result.formula = { a: a.id, b: b.id, div: preset.div };
    return columns;
  }

  /* جدول «شغل» (id scrap) has a built-in computed «الأجرة» column whose value is
     wage(selected trader, الصنف) × (وزن × عيار) ÷ 21. The column depends on the
     traders page, so old backups/states without it get it appended here when its
     three input columns exist; existing saved wages are always re-derived. */
  function ensureWageColumn(columns, defTable) {
    const preset = defTable && defTable.wagePreset;
    if (!preset) return columns;
    const existing = columns.find((c) => c.id === preset.col);
    if (existing) {
      if (S.isNumericType(existing.type) && !existing.formula) {
        const norm = S.normalizeFormula({ kind: 'traderWage', item: preset.item, weight: preset.weight, karat: preset.karat, div: preset.div }, columns, existing.id);
        if (norm) existing.formula = norm;
      }
      return columns;
    }
    const hasAll = [preset.item, preset.weight, preset.karat].every((id) => columns.some((c) => c.id === id));
    if (!hasAll) return columns;
    const col = {
      id: preset.col, name: preset.name, type: 'currency', unit: preset.unit || 'ج.م', options: [], total: true,
      formula: { kind: 'traderWage', item: preset.item, weight: preset.weight, karat: preset.karat, div: preset.div }
    };
    const notesIdx = columns.findIndex((c) => c.id === 'k_notes');
    if (notesIdx >= 0) columns.splice(notesIdx, 0, col);
    else columns.push(col);
    return columns;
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

  function normalizeUsers(rawSecurity) {
    const users = [];
    const rawUsers = rawSecurity && Array.isArray(rawSecurity.users) ? rawSecurity.users : [];
    const usedIds = new Set();
    const usedNames = new Set();
    rawUsers.forEach(function (u) {
      if (!u || typeof u !== 'object') return;
      const username = String(u.username == null ? '' : u.username).trim().toLowerCase();
      const salt = typeof u.salt === 'string' ? u.salt : '';
      const hash = typeof u.hash === 'string' ? u.hash : '';
      if (!username || !salt || !hash || usedNames.has(username)) return;
      let id = S.safeId(u.id);
      if (!id || usedIds.has(id)) id = S.uid('usr');
      usedIds.add(id);
      usedNames.add(username);
      const name = S.cleanInline(u.name, 40) || username;
      let perms;
      if (typeof S.normalizePerms === 'function') {
        perms = S.normalizePerms(u.perms, 'viewer');
      } else {
        perms = u.perms && typeof u.perms === 'object' ? Object.assign({}, u.perms) : {};
      }
      const now = Date.now();
      users.push({
        id: id,
        name: name,
        username: username,
        perms: perms,
        active: u.active !== false,
        salt: salt,
        hash: hash,
        algo: typeof u.algo === 'string' && u.algo ? u.algo : 'pbkdf2-sha256-120000',
        createdAt: Number.isFinite(u.createdAt) ? u.createdAt : now,
        lastLoginAt: Number.isFinite(u.lastLoginAt) ? u.lastLoginAt : null
      });
    });
    return { users: users };
  }

  function netOf(defTable) {
    return defTable.net
      ? { plus: defTable.net.plus, minus: defTable.net.minus, label: defTable.net.label, unit: defTable.net.unit }
      : null;
  }

  /* Normalizes one table (either a standalone ledger or one sub-table of a
     multi-table ledger). Missing input falls back to the default columns;
     rows stay empty unless default sample rows are explicitly requested. */
  function normalizeTable(input, defTable, useSampleRows) {
    if (useSampleRows && !input) input = defTable;
    let columns = normalizeColumns(input && input.columns, defTable.columns);
    columns = ensureWorkFormula(columns, defTable);
    columns = ensureWageColumn(columns, defTable);
    const rows = normalizeRows(input && input.rows, columns);
    const table = {
      id: defTable.id, name: defTable.name, icon: defTable.icon || '',
      columns, rows, net: netOf(defTable)
    };
    /* Computed values are always derived from their inputs on load.
       (Wage formulas are re-derived again once the whole state is assembled,
       because they also depend on صفحة التجار and the selected trader.) */
    S.recalcTable(table);
    return table;
  }

  /* Re-derives all computed cells of every ledger with the given trader wages
     (used at the end of normalizeState, when the full state is available). */
  function recalcAll(ledgers, wages) {
    Object.values(ledgers).forEach(function (ledger) {
      if (Array.isArray(ledger.tables)) ledger.tables.forEach(function (t) { S.recalcTable(t, { wages: wages }); });
      else if (Array.isArray(ledger.rows)) S.recalcTable(ledger, { wages: wages });
    });
  }

  S.normalizeState = function (raw) {
    if (!raw || typeof raw !== 'object' || !raw.ledgers || typeof raw.ledgers !== 'object') return null;

    const ledgers = {};
    let validCount = 0;

    S.LEDGER_DEFS.forEach((def) => {
      const input = raw.ledgers[def.id];

      /* Multi-table ledger (دفتر التجار → الجدول الأول «كسر» ثم «شغل») */
      if (Array.isArray(def.tables)) {
        let tables = null;
        if (input && typeof input === 'object' && Array.isArray(input.tables)) {
          tables = def.tables.map(function (defTable) {
            const found = input.tables.find(function (t) {
              return t && typeof t === 'object' && t.id === defTable.id;
            }) || null;
            return normalizeTable(found, defTable, false);
          });
        } else if (input && typeof input === 'object' && Array.isArray(input.columns) && Array.isArray(input.rows)) {
          /* Legacy flat merchants backup: keep its columns/rows in the work
             table (id work, now named «كسر»). If it is the untouched old
             sample (exactly the five original sample rows), seed the scrap
             table (id scrap, named «شغل») with its sample data; otherwise
             start it with default columns + no rows. Order-independent:
             tables are matched by id, not by position. */
          const legacySampleIds = ['merchants_r1', 'merchants_r2', 'merchants_r3', 'merchants_r4', 'merchants_r5'];
          const legacyIds = input.rows.map(function (r) { return r && r.id; });
          const isLegacySample = legacyIds.length === legacySampleIds.length &&
            legacySampleIds.every(function (id) { return legacyIds.indexOf(id) >= 0; });
          tables = def.tables.map(function (defTable) {
            if (defTable.id === 'work') {
              /* In the old untouched sample, row r2 was the scrap record;
                 it now lives in the scrap table («شغل») instead. */
              const workRows = isLegacySample
                ? input.rows.filter(function (r) { return r.id !== 'merchants_r2'; })
                : input.rows;
              return normalizeTable({ columns: input.columns, rows: workRows }, defTable, false);
            }
            return normalizeTable(null, defTable, isLegacySample);
          });
        }

        if (tables) {
          ledgers[def.id] = {
            id: def.id, name: def.name, icon: def.icon, tag: def.tag, desc: def.desc,
            accent: def.accent, accentSoft: def.accentSoft, accentInk: def.accentInk,
            tables
          };
          validCount += 1;
        } else {
          ledgers[def.id] = S.deepClone(def);
        }
        return;
      }

      if (input && typeof input === 'object' && Array.isArray(input.columns) && Array.isArray(input.rows)) {
        const columns = normalizeColumns(input.columns, def.columns);
        const rows = normalizeRows(input.rows, columns);
        const net = netOf(def);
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

    /* Selected trader (gate for دفتر التجار + wage lookup). Kept only when it
       still exists in صفحة «التجار». */
    const wantedTrader = S.traderName(S.cleanInline(raw.activeTrader, 120));
    const activeTrader = S.traderRecords(ledgers).some(function (r) { return r.name === wantedTrader; }) ? wantedTrader : '';
    recalcAll(ledgers, S.wageMapFor(activeTrader, ledgers));

    return {
      app: S.APP_TAG,
      version: S.APP_VERSION,
      activeLedgerId: active,
      activeTrader: activeTrader,
      meta: {
        createdAt: Number.isFinite(rawMeta.createdAt) ? rawMeta.createdAt : now,
        updatedAt: Number.isFinite(rawMeta.updatedAt) ? rawMeta.updatedAt : now,
        lastSaved: Number.isFinite(rawMeta.lastSaved) ? rawMeta.lastSaved : null,
        sample: typeof rawMeta.sample === 'boolean' ? rawMeta.sample : false,
        noticeDismissed: typeof rawMeta.noticeDismissed === 'boolean' ? rawMeta.noticeDismissed : false
      },
      security: normalizeUsers(raw.security),
      ledgers
    };
  };
})(window.Sagha = window.Sagha || {});
