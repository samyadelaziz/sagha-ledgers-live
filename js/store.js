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
    const columns = normalizeColumns(input && input.columns, defTable.columns);
    const rows = normalizeRows(input && input.rows, columns);
    return {
      id: defTable.id, name: defTable.name, icon: defTable.icon || '',
      columns, rows, net: netOf(defTable)
    };
  }

  S.normalizeState = function (raw) {
    if (!raw || typeof raw !== 'object' || !raw.ledgers || typeof raw.ledgers !== 'object') return null;

    const ledgers = {};
    let validCount = 0;

    S.LEDGER_DEFS.forEach((def) => {
      const input = raw.ledgers[def.id];

      /* Multi-table ledger (دفتر التجار → شغل / كسر) */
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
          /* Legacy flat merchants backup: keep its columns/rows in the first
             table (شغل). If it is the untouched old sample (exactly the five
             original sample rows), seed كسر with its sample data; otherwise
             start كسر with default columns + no rows. */
          const legacySampleIds = ['merchants_r1', 'merchants_r2', 'merchants_r3', 'merchants_r4', 'merchants_r5'];
          const legacyIds = input.rows.map(function (r) { return r && r.id; });
          const isLegacySample = legacyIds.length === legacySampleIds.length &&
            legacySampleIds.every(function (id) { return legacyIds.indexOf(id) >= 0; });
          tables = def.tables.map(function (defTable, idx) {
            if (idx === 0) {
              /* In the old untouched sample, row r2 was the scrap record;
                 it now lives in the كسر table instead. */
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
      security: normalizeUsers(raw.security),
      ledgers
    };
  };
})(window.Sagha = window.Sagha || {});
